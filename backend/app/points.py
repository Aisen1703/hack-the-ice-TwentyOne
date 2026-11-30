from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import PointEvent, User

YAKUTSK_TZ = ZoneInfo("Asia/Yakutsk")

POINTS_BY_EVENT: dict[str, int] = {
    "idea_approved": 10,
    "vote_cast": 2,
    "idea_planned": 25,
    "idea_completed": 50,
}

DAILY_VOTE_POINTS_CAP = 50


def yakutsk_day_bounds_utc(now_utc: datetime | None = None) -> tuple[datetime, datetime]:
    now = now_utc or datetime.now(timezone.utc)
    if now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)
    local_now = now.astimezone(YAKUTSK_TZ)
    day_start_local = local_now.replace(hour=0, minute=0, second=0, microsecond=0)
    day_end_local = day_start_local + timedelta(days=1)
    return day_start_local.astimezone(timezone.utc), day_end_local.astimezone(timezone.utc)


async def award_points(
    db: AsyncSession,
    user_id: int | None,
    event_type: str,
    entity_id: int,
    now_utc: datetime | None = None,
) -> int:
    """Award citizen activity points according to +10/+2/+25/+50 and 50/day vote cap (Asia/Yakutsk)."""
    if user_id is None or event_type not in POINTS_BY_EVENT:
        return 0

    user = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if user is None or user.is_moderator:
        return 0

    existing = (
        await db.execute(
            select(PointEvent.id).where(
                PointEvent.user_id == user_id,
                PointEvent.event_type == event_type,
                PointEvent.entity_id == entity_id,
            )
        )
    ).scalar_one_or_none()
    if existing is not None:
        return 0

    base_points = POINTS_BY_EVENT[event_type]
    award = base_points

    if event_type == "vote_cast":
        day_start, day_end = yakutsk_day_bounds_utc(now_utc)
        today_sum = (
            await db.execute(
                select(func.coalesce(func.sum(PointEvent.points), 0)).where(
                    PointEvent.user_id == user_id,
                    PointEvent.event_type == "vote_cast",
                    PointEvent.created_at >= day_start,
                    PointEvent.created_at < day_end,
                )
            )
        ).scalar_one()
        remaining = max(0, DAILY_VOTE_POINTS_CAP - int(today_sum))
        award = min(base_points, remaining)
        if award <= 0:
            return 0

    event_row = PointEvent(
        user_id=user_id,
        event_type=event_type,
        points=award,
        entity_id=entity_id,
        created_at=now_utc or datetime.now(timezone.utc),
    )
    db.add(event_row)
    user.points = (user.points or 0) + award
    await db.flush()
    return award
