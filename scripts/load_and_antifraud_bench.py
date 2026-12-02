#!/usr/bin/env python3
"""Reproducible anti-fraud, concurrency, rate-limit, and Layer 1-2 latency benchmark.

Works against any live instance (--base-url) or an isolated in-memory/temp ASGI run (--local-asgi),
creates only [BENCH]-prefixed artifacts and +7999999xxxx test users, and always cleans up in finally.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import math
import struct
import sys
import tempfile
import time
import zlib
from pathlib import Path
from typing import Any

import httpx


def make_minimal_png() -> bytes:
    """Create a valid 2x2 RGB PNG in pure stdlib (no Pillow required)."""

    def _chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack("!I", len(data)) + tag + data + struct.pack("!I", crc)

    ihdr = struct.pack("!IIBBBBB", 2, 2, 8, 2, 0, 0, 0)
    raw_scanlines = b"\x00" + b"\x0e\x3b\x75" * 2 + b"\x00" + b"\x0e\x3b\x75" * 2
    idat = zlib.compress(raw_scanlines)
    return b"\x89PNG\r\n\x1a\n" + _chunk(b"IHDR", ihdr) + _chunk(b"IDAT", idat) + _chunk(b"IEND", b"")


def percentile_95(values: list[float]) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    idx = min(len(ordered) - 1, max(0, math.ceil(0.95 * len(ordered)) - 1))
    return round(ordered[idx], 2)


async def _login_sms(client: httpx.AsyncClient, phone: str, full_name: str) -> str:
    req = await client.post("/api/auth/sms/request", json={"phone": phone})
    req.raise_for_status()
    code = req.json()["demo_code"]
    ver = await client.post("/api/auth/sms/verify", json={"phone": phone, "code": code, "full_name": full_name})
    ver.raise_for_status()
    return ver.json()["access_token"]


async def _login_esia(client: httpx.AsyncClient, phone: str, esia_oid: str, full_name: str) -> str:
    resp = await client.post(
        "/api/auth/esia/login",
        json={"phone": phone, "esia_oid": esia_oid, "full_name": full_name},
    )
    resp.raise_for_status()
    return resp.json()["access_token"]


async def run_benchmark(
    client: httpx.AsyncClient,
    mod_username: str,
    mod_password: str,
) -> dict[str, Any]:
    mod_resp = await client.post(
        "/api/auth/moderator/login",
        json={"username": mod_username, "password": mod_password},
    )
    mod_resp.raise_for_status()
    mod_headers = {"Authorization": f"Bearer {mod_resp.json()['access_token']}"}

    baseline_surveys = (await client.get("/api/surveys")).json()
    s1_before = next((s for s in baseline_surveys if s["id"] == 1), None)
    s1_votes_before = s1_before["total_votes"] if s1_before else None

    created_survey_ids: list[int] = []
    created_idea_ids: list[int] = []
    test_phones: list[str] = []
    report: dict[str, Any] = {}

    try:
        # Create isolated [BENCH] survey
        cs = await client.post(
            "/api/moderator/surveys",
            json={
                "question": "[BENCH] Тестовый опрос антифрода и нагрузки",
                "description": "Изолированный опрос для автоматической проверки, подлежит удалению.",
                "options": ["Вариант А", "Вариант Б"],
            },
            headers=mod_headers,
        )
        cs.raise_for_status()
        bench_survey = cs.json()
        bench_survey_id = bench_survey["id"]
        opt_id = bench_survey["options"][0]["id"]
        created_survey_ids.append(bench_survey_id)

        # 1. Parallel vote race (10 concurrent requests from 1 citizen)
        p_race = "+79999990001"
        test_phones.append(p_race)
        tok_race = await _login_sms(client, p_race, "[BENCH] Участник Гонки")
        race_responses = await asyncio.gather(
            *[
                client.post(
                    f"/api/surveys/{bench_survey_id}/vote",
                    json={"option_id": opt_id},
                    headers={"Authorization": f"Bearer {tok_race}"},
                )
                for _ in range(10)
            ]
        )
        race_statuses = [r.status_code for r in race_responses]
        accepted_race = race_statuses.count(200)
        rejected_409 = race_statuses.count(409)
        limited_429 = race_statuses.count(429)
        assert accepted_race == 1, f"Expected exactly 1 accepted vote in race, got {race_statuses}"
        assert accepted_race + rejected_409 + limited_429 == 10, f"Unexpected status codes: {race_statuses}"

        race_audit = (
            await client.get(f"/api/moderator/audit/{bench_survey_id}", headers=mod_headers)
        ).json()
        assert race_audit["total_votes"] == 1
        assert race_audit["unique_in_db"] == 1
        assert race_audit["blocked_attempts"] == rejected_409

        # 2. Cross-channel Phone <-> ESIA duplicate check
        p_esia_a = "+79999990002"
        p_esia_b = "+79999990003"
        test_phones.extend([p_esia_a, p_esia_b])
        shared_oid = "urn:esia:sbj_id:99999002"

        tok_ea = await _login_esia(client, p_esia_a, shared_oid, "[BENCH] ЕСИА А")
        v_ea = await client.post(
            f"/api/surveys/{bench_survey_id}/vote",
            json={"option_id": opt_id},
            headers={"Authorization": f"Bearer {tok_ea}"},
        )
        assert v_ea.status_code == 200, v_ea.text

        tok_eb = await _login_esia(client, p_esia_b, shared_oid, "[BENCH] ЕСИА Б")
        v_eb = await client.post(
            f"/api/surveys/{bench_survey_id}/vote",
            json={"option_id": opt_id},
            headers={"Authorization": f"Bearer {tok_eb}"},
        )
        assert v_eb.status_code == 409, f"Expected 409 for duplicate esia_oid, got {v_eb.status_code}"

        tok_sms_a = await _login_sms(client, p_esia_a, "[BENCH] SMS того же номера")
        v_sms_a = await client.post(
            f"/api/surveys/{bench_survey_id}/vote",
            json={"option_id": opt_id},
            headers={"Authorization": f"Bearer {tok_sms_a}"},
        )
        assert v_sms_a.status_code == 409, f"Expected 409 for duplicate phone, got {v_sms_a.status_code}"

        audit_data = (
            await client.get(f"/api/moderator/audit/{bench_survey_id}", headers=mod_headers)
        ).json()
        assert audit_data["total_votes"] == 2
        assert audit_data["unique_in_db"] == 2
        assert audit_data["blocked_attempts"] >= 3

        report["race_10_parallel"] = {
            "accepted": accepted_race,
            "rejected_409": rejected_409,
            "rate_limited_429": limited_429,
            "audit_total_votes": race_audit["total_votes"],
            "audit_blocked_attempts": race_audit["blocked_attempts"],
        }
        report["cross_channel_esia_phone"] = {
            "esia_duplicate_status": v_eb.status_code,
            "phone_duplicate_status": v_sms_a.status_code,
            "audit_total_votes": audit_data["total_votes"],
            "audit_blocked_attempts": audit_data["blocked_attempts"],
        }

        # 3. Rate-limit burst + concurrent /health and /api/surveys availability
        p_burst = "+79999990004"
        test_phones.append(p_burst)
        tok_burst = await _login_sms(client, p_burst, "[BENCH] Burst")

        async def _burst_votes() -> list[int]:
            codes = []
            for _ in range(8):
                r = await client.post(
                    f"/api/surveys/{bench_survey_id}/vote",
                    json={"option_id": opt_id},
                    headers={"Authorization": f"Bearer {tok_burst}"},
                )
                codes.append(r.status_code)
            return codes

        async def _clean_reads() -> list[int]:
            res = await asyncio.gather(
                *[client.get("/health") for _ in range(5)],
                *[client.get("/api/surveys") for _ in range(5)],
            )
            return [r.status_code for r in res]

        burst_codes, read_codes = await asyncio.gather(_burst_votes(), _clean_reads())
        assert 429 in burst_codes, f"Expected rate-limit 429 during burst, got {burst_codes}"
        assert all(c == 200 for c in read_codes), f"Clean reads degraded during burst: {read_codes}"
        report["rate_limit_burst"] = {
            "burst_429_count": burst_codes.count(429),
            "clean_reads_200_count": read_codes.count(200),
            "clean_reads_total": len(read_codes),
        }

        # 4. Layer 1-2 local moderation latency (text + PNG photo)
        png_bytes = make_minimal_png()
        latencies_ms: list[float] = []
        layer3_modes: list[str] = []
        for idx in range(3):
            p_idea = f"+7999999001{idx + 1}"
            test_phones.append(p_idea)
            tok_idea = await _login_sms(client, p_idea, f"[BENCH] Идея {idx + 1}")
            t0 = time.perf_counter()
            ir = await client.post(
                "/api/ideas",
                data={
                    "district_id": "1",
                    "category": "roads",
                    "title": f"[BENCH] Тест локальной модерации #{idx + 1}",
                    "description": "Проверка времени локального анализа текста и изображения без внешнего облака.",
                },
                files=[("photos", (f"bench_{idx + 1}.png", png_bytes, "image/png"))],
                headers={"Authorization": f"Bearer {tok_idea}"},
            )
            elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
            ir.raise_for_status()
            idata = ir.json()
            created_idea_ids.append(idata["id"])
            latencies_ms.append(elapsed_ms)
            l3 = (idata.get("moderation_report") or {}).get("layer3") or {}
            layer3_modes.append(l3.get("mode", "unknown"))

        report["local_moderation_latency_ms"] = {
            "samples": latencies_ms,
            "avg_ms": round(sum(latencies_ms) / len(latencies_ms), 2),
            "p95_ms": percentile_95(latencies_ms),
            "layer3_modes": layer3_modes,
        }
    finally:
        cleanup_resp = await client.post(
            "/api/moderator/bench/cleanup",
            json={
                "survey_ids": created_survey_ids,
                "idea_ids": created_idea_ids,
                "test_phones": test_phones,
            },
            headers=mod_headers,
        )
        cleanup_resp.raise_for_status()
        report["cleanup"] = cleanup_resp.json()

        after_surveys = (await client.get("/api/surveys")).json()
        assert not any(s["question"].startswith("[BENCH] ") for s in after_surveys), "Leftover [BENCH] survey!"
        if s1_votes_before is not None:
            s1_after = next(s for s in after_surveys if s["id"] == 1)
            assert s1_after["total_votes"] == s1_votes_before, "Protected Survey #1 modified!"

    return report


async def _run_local_asgi(mod_user: str, mod_pass: str) -> dict[str, Any]:
    repo_root = Path(__file__).resolve().parents[1]
    backend_dir = repo_root / "backend"
    if str(backend_dir) not in sys.path:
        sys.path.insert(0, str(backend_dir))

    from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker
    from app.auth_adapter import auth_adapter
    from app.config import settings
    from app.db import get_db, make_engine, run_migrations
    from app.main import app
    from app.rate_limit import rate_limiter
    from app.seed import seed_database

    with tempfile.TemporaryDirectory() as td:
        tmp = Path(td)
        db_url = f"sqlite+aiosqlite:///{(tmp / 'bench_local.db').as_posix()}"
        engine = make_engine(db_url)
        await run_migrations(target_engine=engine, database_url=db_url)
        factory = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)
        async with factory() as session:
            await seed_database(session, force=True)

        old_upload = settings.upload_dir
        settings.upload_dir = str(tmp / "uploads")
        rate_limiter.reset()
        auth_adapter.reset()

        async def _override_get_db():
            async with factory() as session:
                yield session

        app.dependency_overrides[get_db] = _override_get_db
        try:
            transport = httpx.ASGITransport(app=app)
            async with httpx.AsyncClient(transport=transport, base_url="http://bench.local") as client:
                return await run_benchmark(client, mod_user, mod_pass)
        finally:
            app.dependency_overrides.clear()
            settings.upload_dir = old_upload
            rate_limiter.reset()
            auth_adapter.reset()
            await engine.dispose()


def main() -> int:
    parser = argparse.ArgumentParser(description="Golos Yakutsk anti-fraud and load benchmark")
    parser.add_argument("--base-url", default="http://127.0.0.1:8000", help="Target backend base URL")
    parser.add_argument("--moderator-username", default="admin", help="Moderator username")
    parser.add_argument("--moderator-password", default="yakutsk2026", help="Moderator password")
    parser.add_argument("--dry-run", action="store_true", help="Run local syntax/payload self-check only")
    parser.add_argument("--local-asgi", action="store_true", help="Run in-process ASGI benchmark with temp SQLite")
    args = parser.parse_args()

    if args.dry_run:
        png = make_minimal_png()
        assert png.startswith(b"\x89PNG\r\n\x1a\n") and len(png) > 30
        assert percentile_95([10.0, 20.0, 30.0]) == 30.0
        print(json.dumps({"status": "dry_run_ok", "png_bytes": len(png), "base_url": args.base_url}, ensure_ascii=False))
        return 0

    if args.local_asgi:
        result = asyncio.run(_run_local_asgi(args.moderator_username, args.moderator_password))
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 0

    async def _run_remote() -> dict[str, Any]:
        async with httpx.AsyncClient(base_url=args.base_url.rstrip("/"), timeout=15.0) as client:
            return await run_benchmark(client, args.moderator_username, args.moderator_password)

    result = asyncio.run(_run_remote())
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
