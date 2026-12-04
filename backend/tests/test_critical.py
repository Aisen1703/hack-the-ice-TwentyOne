import io
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from PIL import Image
from sqlalchemy import func, select

from app.config import settings
from app.llm_adapter import CANONICAL_CATEGORIES
from app.models import Comment, District, Idea, IdeaPhoto, IdeaSupport, Survey, SurveyOption, User, Vote, VoteAuditAttempt
from app.moderation import haversine_meters
from app.points import award_points
from app.rate_limit import rate_limiter
from app.security import decode_access_token, normalize_phone


def test_phone_normalization_equivalence():
    assert normalize_phone("+79141110001") == "79141110001"
    assert normalize_phone("8 (914) 111-00-01") == "79141110001"
    assert normalize_phone("79141110001") == "79141110001"
    assert normalize_phone("914-111-00-01") == "79141110001"
    with pytest.raises(ValueError):
        normalize_phone("12345")


def test_haversine_distance_accuracy():
    # ~111m per 0.001 deg latitude
    dist_near = haversine_meters(62.0118, 129.7082, 62.0128, 129.7082)
    assert 100.0 <= dist_near <= 125.0
    dist_far = haversine_meters(62.0118, 129.7082, 62.0200, 129.7082)
    assert dist_far > 800.0


async def _login_sms(client, phone: str, full_name: str | None = None) -> tuple[str, dict]:
    req = await client.post("/api/auth/sms/request", json={"phone": phone})
    assert req.status_code == 200, req.text
    code = req.json()["demo_code"]
    body = {"phone": phone, "code": code}
    if full_name:
        body["full_name"] = full_name
    ver = await client.post("/api/auth/sms/verify", json=body)
    assert ver.status_code == 200, ver.text
    data = ver.json()
    return data["access_token"], data["user"]


async def _login_esia_direct(client, phone: str, esia_oid: str, full_name: str = "Тест Житель") -> tuple[str, dict]:
    resp = await client.post(
        "/api/auth/esia/login",
        json={"phone": phone, "esia_oid": esia_oid, "full_name": full_name},
    )
    assert resp.status_code == 200, resp.text
    data = resp.json()
    return data["access_token"], data["user"]


async def _login_moderator(client) -> str:
    resp = await client.post(
        "/api/auth/moderator/login",
        json={"username": settings.moderator_username, "password": settings.moderator_password},
    )
    assert resp.status_code == 200, resp.text
    return resp.json()["access_token"]


@pytest.mark.asyncio
async def test_mock_esia_oauth2_flow_without_snils(client):
    auth_resp = await client.get("/api/auth/esia/authorize")
    assert auth_resp.status_code == 200, auth_resp.text
    payload = auth_resp.json()
    assert payload["provider"] == "mock-esia-oauth2"
    assert len(payload["profiles"]) >= 2

    prof = payload["profiles"][0]
    assert prof["esia_oid"].startswith("urn:esia:sbj_id:")
    assert "snils" not in str(prof).lower()

    cb_resp = await client.post(
        "/api/auth/esia/callback",
        json={"code": prof["code"], "state": payload["state"]},
    )
    assert cb_resp.status_code == 200, cb_resp.text
    token = cb_resp.json()["access_token"]
    user = cb_resp.json()["user"]
    assert user["is_esia_verified"] is True
    assert user["auth_method"] == "esia"
    assert user["masked_esia_oid"] is not None
    assert "snils" not in user

    # Verify JWT claims carry esia_oid & phone_normalized
    claims = decode_access_token(token)
    assert claims["esia_oid"] == prof["esia_oid"]
    assert claims["is_esia_verified"] is True

    # Verify /api/auth/me works
    me_resp = await client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me_resp.status_code == 200
    assert me_resp.json()["is_esia_verified"] is True

    # Reusing same one-time OAuth2 code must fail
    reuse = await client.post("/api/auth/esia/callback", json={"code": prof["code"]})
    assert reuse.status_code == 400


@pytest.mark.asyncio
async def test_duplicate_vote_by_phone_and_esia_oid_returns_409_and_audits(client, test_session_factory):
    # Survey #2 is active and has 0 pre-seeded votes
    token_phone_1, _ = await _login_sms(client, "+7 (914) 555-12-34")
    survey_resp = await client.get("/api/surveys/2")
    assert survey_resp.status_code == 200
    opt_id = survey_resp.json()["options"][0]["id"]

    # First vote succeeds (+2 points)
    v1 = await client.post(
        "/api/surveys/2/vote",
        json={"option_id": opt_id},
        headers={"Authorization": f"Bearer {token_phone_1}"},
    )
    assert v1.status_code == 200, v1.text
    assert v1.json()["points_awarded"] == 2
    assert v1.json()["survey"]["already_voted"] is True

    # Second vote from a fresh session using another format of SAME phone -> 409 duplicate_phone
    token_phone_2, _ = await _login_sms(client, "8 914 555 12 34")
    v2 = await client.post(
        "/api/surveys/2/vote",
        json={"option_id": opt_id},
        headers={"Authorization": f"Bearer {token_phone_2}"},
    )
    assert v2.status_code == 409, v2.text

    # Now test esia_oid uniqueness: vote with phone A + esia_oid X, then re-login with phone B + SAME esia_oid X -> 409 duplicate_esia_oid
    token_esia_a, _ = await _login_esia_direct(client, "+79145552001", "urn:esia:sbj_id:990001", "Иван А")
    v3 = await client.post(
        "/api/surveys/2/vote",
        json={"option_id": opt_id},
        headers={"Authorization": f"Bearer {token_esia_a}"},
    )
    assert v3.status_code == 200, v3.text

    token_esia_b, _ = await _login_esia_direct(client, "+79145552002", "urn:esia:sbj_id:990001", "Иван А")
    v4 = await client.post(
        "/api/surveys/2/vote",
        json={"option_id": opt_id},
        headers={"Authorization": f"Bearer {token_esia_b}"},
    )
    assert v4.status_code == 409, v4.text

    # Check Moderator Audit DB tab for survey #1 (seeded) and survey #2 (just tested)
    mod_token = await _login_moderator(client)
    mod_headers = {"Authorization": f"Bearer {mod_token}"}

    audit1 = await client.get("/api/moderator/audit/1", headers=mod_headers)
    assert audit1.status_code == 200, audit1.text
    a1_data = audit1.json()
    assert a1_data["total_votes"] == 4
    assert a1_data["unique_in_db"] == 4
    assert a1_data["blocked_attempts"] >= 1

    audit2 = await client.get("/api/moderator/audit/2", headers=mod_headers)
    assert audit2.status_code == 200, audit2.text
    a2_data = audit2.json()
    assert a2_data["total_votes"] == 2
    assert a2_data["unique_in_db"] == 2
    assert a2_data["blocked_attempts"] == 2
    reasons = {a["reason"] for a in a2_data["attempts"]}
    assert reasons == {"duplicate_phone", "duplicate_esia_oid"}

    async with test_session_factory() as db:
        total_db_votes = (
            await db.execute(select(func.count(Vote.id)).where(Vote.survey_id == 2))
        ).scalar_one()
        assert total_db_votes == 2


@pytest.mark.asyncio
async def test_survey_id_1_is_protected_from_close_and_delete(client):
    mod_token = await _login_moderator(client)
    headers = {"Authorization": f"Bearer {mod_token}"}

    close_resp = await client.patch("/api/moderator/surveys/1", json={"status": "closed"}, headers=headers)
    assert close_resp.status_code == 403

    del_resp = await client.delete("/api/moderator/surveys/1", headers=headers)
    assert del_resp.status_code == 403

    s1 = await client.get("/api/surveys/1")
    assert s1.status_code == 200
    assert s1.json()["status"] == "active"
    assert s1.json()["is_protected"] is True


@pytest.mark.asyncio
async def test_three_layers_haversine_300m_and_merge_duplicates(client, test_session_factory):
    token, _ = await _login_sms(client, "+79147778899", "Дмитрий Тестов")
    headers = {"Authorization": f"Bearer {token}"}

    # 1. Geo duplicate within 300m of Idea #1 (62.0118, 129.7082) in district 1 even with DIFFERENT text!
    geo_resp = await client.post(
        "/api/ideas",
        data={
            "district_id": "1",
            "category": "other",  # frontend alias -> normalized to housing
            "title": "Проблема с проездом возле трансформаторной подстанции",
            "description": "Вечером на этом участке постоянно скользко и не хватает предупреждающих знаков для водителей.",
            "latitude": "62.0127",
            "longitude": "129.7082",
        },
        headers=headers,
    )
    assert geo_resp.status_code == 201, geo_resp.text
    geo_idea = geo_resp.json()
    assert geo_idea["category"] == "housing"
    assert geo_idea["status"] == "pending_moderation"
    assert geo_idea["moderation_report"] is None

    mod_token = await _login_moderator(client)
    mod_headers = {"Authorization": f"Bearer {mod_token}"}
    mod_geo = (await client.get(f"/api/ideas/{geo_idea['id']}", headers=mod_headers)).json()
    report = mod_geo["moderation_report"]
    assert report["layer1"]["is_possible_duplicate"] is True
    assert report["layer1"]["geo_radius_m"] == 300
    dup_hit = next(d for d in report["layer1"]["duplicates"] if d["idea_id"] == 1)
    assert dup_hit["distance_m"] is not None and dup_hit["distance_m"] <= 300.0
    assert "geo_300m" in dup_hit["match_reasons"]

    # Layer 3 fallback check: summary + RU/Sakha survey draft
    l3 = report["layer3"]
    assert l3["engine"] == "local-fallback"
    assert l3["ai_draft_unavailable"] is True
    assert len(l3["summary"]) >= 20
    assert l3["survey_draft"]["question_sah"]
    assert len(l3["survey_draft"]["options"]) == 3
    assert len(l3["survey_draft"]["options_sah"]) == 3

    # 2. Merge duplicate into Idea #1 via moderator endpoint

    before_target = (await client.get("/api/ideas/1")).json()
    before_supports = before_target["support_count"]

    merge_resp = await client.post(
        f"/api/moderator/ideas/{geo_idea['id']}/merge",
        json={"target_idea_id": 1},
        headers=mod_headers,
    )
    assert merge_resp.status_code == 200, merge_resp.text
    mdata = merge_resp.json()
    assert mdata["merged_idea_id"] == geo_idea["id"]
    assert mdata["target_idea_id"] == 1
    assert mdata["status"] == "merged"
    assert mdata["transferred_supports"] == 1
    assert mdata["target_support_count"] == before_supports + 1

    async with test_session_factory() as db:
        merged_row = (await db.execute(select(Idea).where(Idea.id == geo_idea["id"]))).scalar_one()
        assert merged_row.duplicate_of_id == 1
        assert merged_row.status == "merged"
        assert "merge_audit" in (merged_row.moderation_report or {})

    # 3. Clean vs toxic comment moderation
    c_clean = await client.post(
        "/api/ideas/1/comments",
        json={"body": "Отличная идея, очень ждём освещение в этом дворе!"},
        headers=headers,
    )
    assert c_clean.status_code == 201
    assert c_clean.json()["status"] == "published"

    c_toxic = await client.post(
        "/api/ideas/1/comments",
        json={"body": "Вы все идиоты, быстрый заработок https://spam.test"},
        headers=headers,
    )
    assert c_toxic.status_code == 201
    assert c_toxic.json()["status"] == "pending_moderation"
    assert c_toxic.json()["toxicity_score"] >= 0.75

    mod_q = await client.get("/api/moderator/comments/pending", headers=mod_headers)
    assert mod_q.status_code == 200
    assert any("spam.test" in c["body"] for c in mod_q.json())


@pytest.mark.asyncio
async def test_photo_upload_strips_exif_and_reports_nsfw(client):
    token, _ = await _login_sms(client, "+79147779900")
    headers = {"Authorization": f"Bearer {token}"}
    mod_token = await _login_moderator(client)
    mod_headers = {"Authorization": f"Bearer {mod_token}"}

    # Create JPEG with embedded EXIF Artist/Make metadata
    img = Image.new("RGB", (64, 64), color=(14, 59, 117))
    exif = img.getexif()
    exif[0x010F] = "SecretCameraMake"
    exif[0x013B] = "PrivateAuthorGPS"
    buf = io.BytesIO()
    img.save(buf, format="JPEG", exif=exif)
    raw_with_exif = buf.getvalue()
    assert b"SecretCameraMake" in raw_with_exif

    # 1. Normal photo -> EXIF stripped, nsfw_flagged=False
    resp = await client.post(
        "/api/ideas",
        data={
            "district_id": "8",
            "category": "improvement",
            "title": "Новая клумба на проспекте Ленина",
            "description": "Предлагаем высадить многолетние цветы вдоль пешеходной зоны.",
        },
        files=[("photos", ("yard.jpg", raw_with_exif, "image/jpeg"))],
        headers=headers,
    )
    assert resp.status_code == 201, resp.text
    idea = resp.json()
    assert idea["moderation_report"] is None
    photos = idea["photos"]
    assert len(photos) == 1
    assert photos[0]["nsfw_flagged"] is False
    mod_idea = (await client.get(f"/api/ideas/{idea['id']}", headers=mod_headers)).json()
    assert mod_idea["moderation_report"]["layer2"]["is_nsfw_flagged"] is False
    assert mod_idea["moderation_report"]["layer2"]["photos_checked"] == 1

    saved_path = Path(settings.upload_dir) / Path(photos[0]["url"]).name
    assert saved_path.exists()
    saved_bytes = saved_path.read_bytes()
    assert b"SecretCameraMake" not in saved_bytes
    assert b"PrivateAuthorGPS" not in saved_bytes
    with Image.open(saved_path) as clean_img:
        assert len(clean_img.getexif()) == 0

    # 2. Flagged NSFW demo photo -> is_nsfw_flagged=True in moderation_report & layer3 reject
    resp_nsfw = await client.post(
        "/api/ideas",
        data={
            "district_id": "8",
            "category": "improvement",
            "title": "Тест проверки недопустимого фото на модерации",
            "description": "Проверка срабатывания детектора недопустимого контента в слое 2.",
        },
        files=[("photos", ("nsfw_sample.jpg", raw_with_exif, "image/jpeg"))],
        headers=headers,
    )
    assert resp_nsfw.status_code == 201, resp_nsfw.text
    nsfw_idea = resp_nsfw.json()
    assert nsfw_idea["moderation_report"] is None
    assert nsfw_idea["photos"][0]["nsfw_flagged"] is True
    mod_nsfw = (await client.get(f"/api/ideas/{nsfw_idea['id']}", headers=mod_headers)).json()
    assert mod_nsfw["moderation_report"]["layer2"]["is_nsfw_flagged"] is True
    assert mod_nsfw["moderation_report"]["layer3"]["verdict"] == "reject"


@pytest.mark.asyncio
async def test_points_formula_daily_cap_leaderboard_and_before_after_results(client, test_session_factory):
    token, user = await _login_sms(client, "+79148881122", "Айаал Новичок")
    headers = {"Authorization": f"Bearer {token}"}
    mod_token = await _login_moderator(client)
    mod_headers = {"Authorization": f"Bearer {mod_token}"}

    # 1. Submit idea -> publish with survey (+10) -> set planned (+25) -> set completed with Before/After (+50)
    create_resp = await client.post(
        "/api/ideas",
        data={
            "district_id": "7",
            "category": "improvement",
            "title": "Обустройство лыжной дорожки в Строительном округе",
            "description": "Просим проложить освещённую лыжную трассу для жителей округа в зимний сезон.",
            "latitude": "62.0550",
            "longitude": "129.7200",
        },
        headers=headers,
    )
    assert create_resp.status_code == 201, create_resp.text
    idea_id = create_resp.json()["id"]

    pub_resp = await client.post(
        f"/api/moderator/ideas/{idea_id}/publish",
        json={"create_survey": True},
        headers=mod_headers,
    )
    assert pub_resp.status_code == 200, pub_resp.text
    survey_id = pub_resp.json()["linked_survey_id"]
    assert survey_id is not None

    # Vote on that survey -> +2
    s_data = (await client.get(f"/api/surveys/{survey_id}")).json()
    v_resp = await client.post(
        f"/api/surveys/{survey_id}/vote",
        json={"option_id": s_data["options"][0]["id"]},
        headers=headers,
    )
    assert v_resp.status_code == 200, v_resp.text
    assert v_resp.json()["points_awarded"] == 2

    # Transition survey to planned (+25) then completed (+50) with Before/After photos
    p_resp = await client.patch(
        f"/api/moderator/surveys/{survey_id}",
        json={"implementation_status": "planned"},
        headers=mod_headers,
    )
    assert p_resp.status_code == 200

    c_resp = await client.patch(
        f"/api/moderator/surveys/{survey_id}",
        json={
            "status": "closed",
            "implementation_status": "completed",
            "decision_text": "Лыжная дорожка обустроена и открыта для жителей.",
            "before_photo_url": "/images/before_ski.jpg",
            "after_photo_url": "/images/after_ski.jpg",
        },
        headers=mod_headers,
    )
    assert c_resp.status_code == 200

    # Check total points: +10 (approved) +2 (vote) +25 (planned) +50 (completed) = 87
    cab = await client.get("/api/cabinet", headers=headers)
    assert cab.status_code == 200
    assert cab.json()["user"]["points"] == 87

    # Check public /api/results WITHOUT auth includes Before/After and sums to 100%
    results = await client.get("/api/results")
    assert results.status_code == 200
    res_list = results.json()
    found = next(r for r in res_list if r["id"] == survey_id)
    assert found["before_photo_url"] == "/images/before_ski.jpg"
    assert found["after_photo_url"] == "/images/after_ski.jpg"
    assert round(sum(o["percent"] for o in found["options"]), 1) == 100.0

    # Check leaderboard overall & filtered by district 7
    lb_all = await client.get("/api/leaderboard")
    assert lb_all.status_code == 200
    assert any(row["user_id"] == user["id"] and row["points"] == 87 for row in lb_all.json())

    lb_d7 = await client.get("/api/leaderboard?district_id=7")
    assert lb_d7.status_code == 200
    assert any(row["user_id"] == user["id"] for row in lb_d7.json())

    # 2. Verify daily vote cap = 50 points/day (Asia/Yakutsk): 26 votes -> max 50 points
    async with test_session_factory() as db:
        cap_user = User(
            full_name="Активный Избиратель",
            phone_normalized="79149990011",
            masked_phone="+7 914 ***-**-11",
            auth_method="sms",
            points=0,
            is_moderator=False,
        )
        db.add(cap_user)
        await db.flush()

        fixed_now = datetime(2026, 11, 30, 5, 0, tzinfo=timezone.utc)  # 14:00 Asia/Yakutsk
        awarded_list = []
        for idx in range(1, 28):
            pts = await award_points(db, cap_user.id, "vote_cast", entity_id=1000 + idx, now_utc=fixed_now)
            awarded_list.append(pts)
        await db.commit()
        await db.refresh(cap_user)

        assert sum(awarded_list) == 50
        assert awarded_list[:25] == [2] * 25
        assert awarded_list[25:] == [0, 0]
        assert cap_user.points == 50


@pytest.mark.asyncio
async def test_seed_15_districts_15_initiatives_map_and_cascade(client, test_session_factory):
    # 15 districts RU + Sakha
    d_resp = await client.get("/api/districts")
    assert d_resp.status_code == 200
    districts = d_resp.json()
    assert len(districts) == 15
    assert all(d["label"] and d["label_sah"] for d in districts)

    # 19 seeded initiatives spanning ALL 15 districts and ALL 12 categories with real Yakutsk coordinates
    async with test_session_factory() as db:
        all_ideas = (await db.execute(select(Idea).order_by(Idea.id))).scalars().all()
        assert len(all_ideas) == 19
        assert len(CANONICAL_CATEGORIES) == 12
        covered_districts = {i.district_id for i in all_ideas}
        assert covered_districts == set(range(1, 16))
        covered_categories = {i.category for i in all_ideas}
        assert covered_categories == set(CANONICAL_CATEGORIES)
        assert all(i.latitude is not None and i.longitude is not None for i in all_ideas)
        assert all(61.5 <= float(i.latitude) <= 62.6 and 129.0 <= float(i.longitude) <= 130.5 for i in all_ideas)
        assert all(i.title_sah and i.description_sah for i in all_ideas)

        completed_with_photos = [
            i for i in all_ideas if i.status == "completed" and i.before_photo_url and i.after_photo_url
        ]
        assert len(completed_with_photos) >= 2

    # Map endpoint returns public pins with coordinates
    map_resp = await client.get("/api/ideas/map")
    assert map_resp.status_code == 200
    pins = map_resp.json()
    assert len(pins) == 18  # 19 seeded minus 1 pending_moderation
    assert all(p["latitude"] is not None and p["longitude"] is not None for p in pins)

    # Unicode search works on Cyrillic
    search_resp = await client.get("/api/ideas", params={"q": "автодорож"})
    assert search_resp.status_code == 200
    assert any(i["id"] == 1 for i in search_resp.json())

    # Cascade delete check (SC-008): deleting an idea removes its photos, supports, comments
    async with test_session_factory() as db:
        temp_idea = Idea(
            author_phone="79140001122",
            district_id=1,
            category="roads",
            title="Временная идея для теста каскада",
            description="Проверка каскадного удаления фото, комментариев и поддержки.",
            status="published",
        )
        db.add(temp_idea)
        await db.flush()
        tid = temp_idea.id
        db.add(IdeaPhoto(idea_id=tid, filename="x.jpg", url="/uploads/x.jpg", content_type="image/jpeg", size_bytes=10))
        db.add(IdeaSupport(idea_id=tid, phone_normalized="79140001122"))
        db.add(Comment(idea_id=tid, author_name="Тест", body="Тест комментарий", status="published"))
        await db.commit()

        await db.delete(temp_idea)
        await db.commit()

        assert (await db.execute(select(func.count(IdeaPhoto.id)).where(IdeaPhoto.idea_id == tid))).scalar_one() == 0
        assert (await db.execute(select(func.count(IdeaSupport.id)).where(IdeaSupport.idea_id == tid))).scalar_one() == 0
        assert (await db.execute(select(func.count(Comment.id)).where(Comment.idea_id == tid))).scalar_one() == 0


@pytest.mark.asyncio
async def test_rate_limit_for_ideas_and_votes(client):
    token, _ = await _login_sms(client, "+79143334455")
    headers = {"Authorization": f"Bearer {token}"}

    # 3 ideas allowed in 10 min; 4th must return 429
    for idx in range(3):
        r = await client.post(
            "/api/ideas",
            data={
                "district_id": "2",
                "category": "roads",
                "title": f"Тестовая инициатива #{idx + 1} по ремонту проезда",
                "description": f"Подробное описание тестовой инициативы номер {idx + 1} в Гагаринском округе.",
            },
            headers=headers,
        )
        assert r.status_code == 201, r.text

    r4 = await client.post(
        "/api/ideas",
        data={
            "district_id": "2",
            "category": "roads",
            "title": "Четвёртая идея должна быть ограничена лимитом",
            "description": "Проверка срабатывания rate-limit 3 идеи за 10 минут на пользователя.",
        },
        headers=headers,
    )
    assert r4.status_code == 429

    # 5 vote requests allowed per min per phone; 6th must return 429
    opt_id = (await client.get("/api/surveys/2")).json()["options"][0]["id"]
    statuses = []
    for _ in range(6):
        vr = await client.post(
            "/api/surveys/2/vote",
            json={"option_id": opt_id},
            headers=headers,
        )
        statuses.append(vr.status_code)
    assert statuses[0] == 200
    assert all(s == 409 for s in statuses[1:5])
    assert statuses[5] == 429
    rate_limiter.reset()


@pytest.mark.asyncio
async def test_alembic_handles_percent_encoded_windows_drive_url(tmp_path: Path):
    from app.db import _make_alembic_config, make_engine, run_migrations

    encoded_url = "sqlite+aiosqlite:///C%3A/Users/test/golos.db"
    cfg = _make_alembic_config(encoded_url)
    assert cfg.get_main_option("sqlalchemy.url") == encoded_url
    assert cfg.attributes["database_url"] == encoded_url

    db_file = tmp_path / "win_c3a_test.db"
    raw_win_url = f"sqlite+aiosqlite:///{db_file.as_posix()}"
    real_encoded_url = f"sqlite+aiosqlite:///{db_file.as_posix().replace(':', '%3A')}"
    eng = make_engine(raw_win_url)
    try:
        # Simulate default lifespan call without explicit database_url (eng.url renders C%3A on Windows)
        await run_migrations(target_engine=eng)
        await run_migrations(target_engine=eng, database_url=real_encoded_url)
    finally:
        await eng.dispose()


def test_nsfw_onnx_symbolic_and_nhwc_shape_transpose():
    from types import SimpleNamespace

    import numpy as np

    from app.moderation import NsfwImageAdapter

    img = Image.new("RGB", (32, 32), color=(100, 120, 140))
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    image_bytes = buf.getvalue()

    class FakeSession:
        def __init__(self, shape):
            self._shape = shape
            self.seen_shapes = []

        def get_inputs(self):
            return [SimpleNamespace(name="pixel_values", shape=self._shape)]

        def run(self, _outputs, feeds):
            tensor = feeds["pixel_values"]
            self.seen_shapes.append(tensor.shape)
            return [np.array([[2.0, -2.0]], dtype=np.float32)]

    for nchw_shape in (["batch_size", "num_channels", "height", "width"], ["batch", 3, 224, 224]):
        adapter = NsfwImageAdapter()
        sess = FakeSession(nchw_shape)
        adapter._session = sess
        score = adapter._infer_onnx(image_bytes)
        assert score is not None
        assert sess.seen_shapes == [(1, 3, 224, 224)]

    adapter_nhwc = NsfwImageAdapter()
    sess_nhwc = FakeSession([1, 224, 224, 3])
    adapter_nhwc._session = sess_nhwc
    score_nhwc = adapter_nhwc._infer_onnx(image_bytes)
    assert score_nhwc is not None
    assert sess_nhwc.seen_shapes == [(1, 224, 224, 3)]


def test_nginx_and_dockerfile_proxy_headers_prevent_redirect_loop():
    repo_root = Path(__file__).resolve().parents[2]
    for name in ("nginx.conf", "https.conf.example"):
        text = (repo_root / "nginx" / name).read_text(encoding="utf-8")
        assert "location /api/surveys/" not in text, f"{name} must not have trailing-slash /api/surveys/ trap"
        assert "location ~ ^/api/surveys/[^/]+/vote$" in text
        assert "limit_req zone=votes_limit" in text
        assert "proxy_set_header X-Forwarded-Proto $scheme;" in text
        assert "proxy_set_header Host $host;" in text

    dockerfile = (repo_root / "backend" / "Dockerfile").read_text(encoding="utf-8")
    assert "--proxy-headers" in dockerfile
    assert "--forwarded-allow-ips" in dockerfile


@pytest.mark.asyncio
async def test_surveys_no_redirect_and_trailing_slash_preserves_https_scheme(client):
    r = await client.get("/api/surveys", follow_redirects=False)
    assert r.status_code == 200
    assert len(r.json()) >= 1

    r_slash = await client.get(
        "/api/surveys/",
        headers={"X-Forwarded-Proto": "https", "Host": "87-239-110-171.sslip.io"},
        follow_redirects=False,
    )
    assert r_slash.status_code == 307
    assert r_slash.headers["location"] == "https://87-239-110-171.sslip.io/api/surveys"


@pytest.mark.asyncio
async def test_find_duplicate_ideas_postgresql_avoids_ambiguous_null_param():
    from types import SimpleNamespace
    from app.moderation import find_duplicate_ideas

    executed: list[tuple[str, dict]] = []

    class FakeResult:
        def fetchall(self):
            return []

        def all(self):
            return []

    class FakePgSession:
        bind = SimpleNamespace(dialect=SimpleNamespace(name="postgresql"))

        async def execute(self, stmt, params=None):
            executed.append((str(stmt), dict(params or {})))
            return FakeResult()

    await find_duplicate_ideas(
        FakePgSession(),  # type: ignore[arg-type]
        district_id=1,
        title="test123",
        description="Хочу протестировать функционал",
        exclude_idea_id=None,
    )
    sql_no_excl, params_no_excl = executed[0]
    assert ":exclude_id" not in sql_no_excl
    assert "IS NULL" not in sql_no_excl.upper()
    assert "exclude_id" not in params_no_excl

    executed.clear()
    await find_duplicate_ideas(
        FakePgSession(),  # type: ignore[arg-type]
        district_id=1,
        title="test123",
        description="Хочу протестировать функционал",
        exclude_idea_id=7,
    )
    sql_with_excl, params_with_excl = executed[0]
    assert "id != :exclude_id" in sql_with_excl
    assert params_with_excl["exclude_id"] == 7


@pytest.mark.asyncio
async def test_seed_syncs_postgresql_sequences():
    from types import SimpleNamespace
    from app.seed import sync_postgres_sequences

    executed_sql: list[str] = []

    class FakeSession:
        def __init__(self, dialect_name: str):
            self.bind = SimpleNamespace(dialect=SimpleNamespace(name=dialect_name))

        async def execute(self, stmt, params=None):
            executed_sql.append(str(stmt))
            return SimpleNamespace()

    await sync_postgres_sequences(FakeSession("sqlite"))  # type: ignore[arg-type]
    assert executed_sql == []

    await sync_postgres_sequences(FakeSession("postgresql"))  # type: ignore[arg-type]
    joined = "\n".join(executed_sql)
    for table in ("districts", "users", "ideas", "surveys"):
        assert f"pg_get_serial_sequence('{table}', 'id')" in joined


@pytest.mark.asyncio
async def test_llm_adapter_reads_deepseek_env_and_parses_markdown_json(monkeypatch):
    import httpx
    from app.config import Settings
    from app.llm_adapter import LLMAdapter

    monkeypatch.setenv("DEEPSEEK_API_KEY", "test-key-not-real")
    monkeypatch.setenv("DEEPSEEK_BASE_URL", "https://polza.ai/api/v1/")
    monkeypatch.setenv("DEEPSEEK_MODEL", "deepseek/deepseek-v4.1-flash-1017")
    monkeypatch.setenv("DEEPSEEK_TIMEOUT", "12.5")

    env_settings = Settings(_env_file=None)
    assert env_settings.llm_api_key == "test-key-not-real"
    assert env_settings.llm_base_url == "https://polza.ai/api/v1/"
    assert env_settings.llm_model == "deepseek/deepseek-v4.1-flash-1017"
    assert env_settings.llm_timeout_seconds == 12.5

    captured: dict = {}

    class FakeResponse:
        def raise_for_status(self):
            return None

        def json(self):
            return {
                "choices": [
                    {
                        "message": {
                            "content": (
                                "```json\n"
                                '{"suggested_category":"roads",'
                                '"summary":"Просят заасфальтировать яму на улице Кальвица. Заявка оформлена корректно.",'
                                '"verdict":"approve",'
                                '"reason":"Конкретное обращение по дорожному ремонту.",'
                                '"survey_draft":{"question":"Нужен ли ремонт участка на Кальвица?",'
                                '"question_sah":"Кальвица уулуссатын өрөмүөнүгэр сөбүлэһэҕит дуо?",'
                                '"options":["Поддерживаю","Не поддерживаю","Воздержался"],'
                                '"options_sah":["Өйүүбүн","Өйөөбөппүн","Туттуннум"]}}\n'
                                "```"
                            )
                        }
                    }
                ]
            }

    class FakeAsyncClient:
        def __init__(self, timeout):
            captured["timeout"] = timeout

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def post(self, url, headers=None, json=None):
            captured["url"] = url
            captured["headers"] = headers
            captured["json"] = json
            return FakeResponse()

    monkeypatch.setattr(settings, "llm_api_key", env_settings.llm_api_key)
    monkeypatch.setattr(settings, "llm_base_url", env_settings.llm_base_url)
    monkeypatch.setattr(settings, "llm_model", env_settings.llm_model)
    monkeypatch.setattr(settings, "llm_timeout_seconds", env_settings.llm_timeout_seconds)
    monkeypatch.setattr(httpx, "AsyncClient", FakeAsyncClient)

    adapter = LLMAdapter()
    res = await adapter.analyze(
        title="Яма на Кальвица",
        description="Большая яма на проезжей части возле дома 12.",
        selected_category="improvement",
        l1={"passed": True, "flags": []},
        l2={"toxicity_score": 0.01, "is_nsfw_flagged": False},
        duplicates=[],
    )
    assert captured["url"] == "https://polza.ai/api/v1/chat/completions"
    assert captured["timeout"] == 12.5
    assert captured["json"]["model"] == "deepseek/deepseek-v4.1-flash-1017"
    assert res["engine"] == "deepseek/deepseek-v4.1-flash-1017"
    assert res["ai_draft_unavailable"] is False
    assert res["suggested_category"] == "roads"
    assert res["verdict"] == "approve"
    assert res["survey_draft"]["question_sah"].startswith("Кальвица")

    # Also verify /chat/completions suffix is not duplicated and invalid JSON falls back safely
    monkeypatch.setattr(settings, "llm_base_url", "https://polza.ai/api/v1/chat/completions")

    class BadJsonResponse(FakeResponse):
        def json(self):
            return {"choices": [{"message": {"content": "not valid json"}}]}

    class BadAsyncClient(FakeAsyncClient):
        async def post(self, url, headers=None, json=None):
            captured["url2"] = url
            return BadJsonResponse()

    monkeypatch.setattr(httpx, "AsyncClient", BadAsyncClient)
    fb = await adapter.analyze(
        title="Яма на Кальвица",
        description="Большая яма на проезжей части возле дома 12.",
        selected_category="roads",
        l1={"passed": True, "flags": []},
        l2={"toxicity_score": 0.01, "is_nsfw_flagged": False},
        duplicates=[],
    )
    assert captured["url2"] == "https://polza.ai/api/v1/chat/completions"
    assert fb["engine"] == "local-fallback"
    assert fb["ai_draft_unavailable"] is True


def test_nginx_security_headers_and_ddos_hardening():
    repo_root = Path(__file__).resolve().parents[2]
    required_common = [
        "limit_conn_zone $binary_remote_addr zone=conn_limit:10m;",
        "limit_conn conn_limit 30;",
        "limit_req_status 429;",
        "limit_conn_status 429;",
        "client_header_timeout 10s;",
        "client_body_timeout 15s;",
        "send_timeout 15s;",
        "keepalive_timeout 30s;",
        "server_tokens off;",
        'add_header X-Content-Type-Options "nosniff" always;',
        'add_header X-Frame-Options "SAMEORIGIN" always;',
        'add_header Referrer-Policy "strict-origin-when-cross-origin" always;',
        'add_header Permissions-Policy "camera=(), microphone=(), geolocation=(self)" always;',
    ]
    for name in ("nginx.conf", "https.conf.example"):
        text = (repo_root / "nginx" / name).read_text(encoding="utf-8")
        for directive in required_common:
            assert directive in text, f"{name} missing required directive: {directive}"

    https_text = (repo_root / "nginx" / "https.conf.example").read_text(encoding="utf-8")
    assert 'add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;' in https_text


@pytest.mark.asyncio
async def test_moderator_endpoints_reject_anonymous_and_resident_tokens(client):
    resident_token, _ = await _login_sms(client, "+79145550199", "Обычный Житель")
    resident_headers = {"Authorization": f"Bearer {resident_token}"}

    endpoints = [
        ("GET", "/api/moderator/ideas/pending", None),
        ("GET", "/api/moderator/audit/1", None),
        ("POST", "/api/moderator/ideas/1/publish", {"create_survey": False}),
        ("POST", "/api/moderator/ideas/1/reject", {"reason": "Проверка доступа"}),
        (
            "POST",
            "/api/moderator/surveys",
            {"question": "Тест опроса доступа", "options": ["Да", "Нет"]},
        ),
        ("PATCH", "/api/moderator/surveys/1", {"decision_text": "Тест"}),
        ("GET", "/api/moderator/comments/pending", None),
    ]
    for method, url, body in endpoints:
        anon_resp = await client.request(method, url, json=body)
        assert anon_resp.status_code == 401, f"{method} {url} anon returned {anon_resp.status_code}"

        res_resp = await client.request(method, url, json=body, headers=resident_headers)
        assert res_resp.status_code == 403, f"{method} {url} resident returned {res_resp.status_code}"


def test_cors_origins_env_and_no_wildcard_with_credentials(monkeypatch):
    from app.config import Settings, resolve_cors_settings

    # Default includes local dev and prod origin without wildcard
    default_cfg = Settings(_env_file=None)
    origins, allow_creds = resolve_cors_settings(default_cfg.cors_origins)
    assert "http://localhost:3000" in origins
    assert "https://87-239-110-171.sslip.io" in origins
    assert "*" not in origins
    assert allow_creds is True

    # Supports ALLOWED_ORIGINS alias
    monkeypatch.setenv("ALLOWED_ORIGINS", "https://example.org, http://localhost:3000")
    alias_cfg = Settings(_env_file=None)
    origins2, allow_creds2 = resolve_cors_settings(alias_cfg.cors_origins)
    assert origins2 == ["https://example.org", "http://localhost:3000"]
    assert allow_creds2 is True

    # Never combines allow_origins=["*"] with allow_credentials=True
    wildcard_origins, wildcard_creds = resolve_cors_settings("*")
    assert wildcard_origins == ["*"]
    assert wildcard_creds is False


@pytest.mark.asyncio
async def test_photo_upload_validation_path_traversal_and_size_limit(client):
    token, _ = await _login_sms(client, "+79145550288", "Тест Фото")
    headers = {"Authorization": f"Bearer {token}"}
    base_data = {
        "district_id": "1",
        "category": "roads",
        "title": "Проверка безопасности загрузки фото",
        "description": "Тестирование фильтрации имени файла, расширения, размера и содержимого.",
    }

    img = Image.new("RGB", (16, 16), color=(10, 20, 30))
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    valid_jpg = buf.getvalue()

    bad_files = [
        ("../../evil.jpg", valid_jpg, "image/jpeg"),
        ("shell.php", valid_jpg, "image/jpeg"),
        ("fake.jpg", b"not-an-image-payload", "image/jpeg"),
        ("huge.jpg", b"x" * (5 * 1024 * 1024 + 1), "image/jpeg"),
    ]
    for fname, content, ctype in bad_files:
        rate_limiter.reset()
        resp = await client.post(
            "/api/ideas",
            data=base_data,
            files=[("photos", (fname, content, ctype))],
            headers=headers,
        )
        assert resp.status_code == 400, f"{fname} should be rejected with 400, got {resp.status_code}"



