import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request, status

from app.config import settings


class RateLimiter:
    """Two-tier rate limiter: Redis 7 when REDIS_URL is reachable, otherwise in-memory sliding window."""

    def __init__(self) -> None:
        self._buckets: dict[str, deque[float]] = defaultdict(deque)
        self._redis = None
        self._redis_checked = False

    async def _get_redis(self):
        if not settings.redis_url:
            return None
        if not self._redis_checked:
            self._redis_checked = True
            try:
                import redis.asyncio as aioredis

                client = aioredis.from_url(settings.redis_url, decode_responses=True)
                await client.ping()
                self._redis = client
            except Exception:
                # shortcut: falls back to in-memory limiter if Redis is unavailable locally; require Redis in multi-replica prod
                self._redis = None
        return self._redis

    def reset(self) -> None:
        self._buckets.clear()

    async def check(
        self,
        key: str,
        limit: int | None = None,
        window_seconds: int = 60,
        detail: str = "Слишком много запросов. Подождите немного и повторите.",
    ) -> None:
        max_req = limit if limit is not None else settings.rate_limit_ip_per_min
        if max_req <= 0:
            return
        client = await self._get_redis()
        if client is not None:
            redis_key = f"rl:{key}:{int(time.time() // window_seconds)}"
            try:
                count = await client.incr(redis_key)
                if count == 1:
                    await client.expire(redis_key, window_seconds)
                if count > max_req:
                    raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=detail)
                return
            except HTTPException:
                raise
            except Exception:
                pass

        now = time.monotonic()
        bucket = self._buckets[key]
        while bucket and now - bucket[0] > window_seconds:
            bucket.popleft()
        if len(bucket) >= max_req:
            raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=detail)
        bucket.append(now)


rate_limiter = RateLimiter()


async def enforce_ip_rate_limit(request: Request) -> None:
    """Soft IP limit: 30 req/min so shared jury Wi-Fi is not blocked."""
    ip = request.client.host if request.client else "unknown"
    await rate_limiter.check(
        f"ip:{ip}:{request.url.path}",
        limit=settings.rate_limit_ip_per_min,
        window_seconds=60,
    )


async def enforce_vote_rate_limit(request: Request, phone_normalized: str) -> None:
    """30/min per IP + 5/min per user/phone for voting."""
    ip = request.client.host if request.client else "unknown"
    await rate_limiter.check(
        f"vote:ip:{ip}",
        limit=settings.rate_limit_ip_per_min,
        window_seconds=60,
    )
    await rate_limiter.check(
        f"vote:phone:{phone_normalized}",
        limit=settings.rate_limit_vote_user_per_min,
        window_seconds=60,
        detail="Превышен лимит голосований (не более 5 запросов в минуту).",
    )


async def enforce_idea_rate_limit(request: Request, phone_normalized: str) -> None:
    """30/min per IP + 3 per 10 min per user/phone for idea submissions."""
    ip = request.client.host if request.client else "unknown"
    await rate_limiter.check(
        f"idea:ip:{ip}",
        limit=settings.rate_limit_ip_per_min,
        window_seconds=60,
    )
    await rate_limiter.check(
        f"idea:phone:{phone_normalized}",
        limit=settings.rate_limit_idea_user_per_10min,
        window_seconds=600,
        detail="Превышен лимит подачи идей (не более 3 идей за 10 минут).",
    )


async def enforce_comment_rate_limit(request: Request, phone_normalized: str) -> None:
    """30/min per IP + 5/min per user/phone for comments."""
    ip = request.client.host if request.client else "unknown"
    await rate_limiter.check(
        f"comment:ip:{ip}",
        limit=settings.rate_limit_ip_per_min,
        window_seconds=60,
    )
    await rate_limiter.check(
        f"comment:phone:{phone_normalized}",
        limit=settings.rate_limit_comment_user_per_min,
        window_seconds=60,
        detail="Превышен лимит комментариев (не более 5 комментариев в минуту).",
    )
