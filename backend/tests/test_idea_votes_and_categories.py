import asyncio
from pathlib import Path

import pytest
from alembic import command
from sqlalchemy import select, text

from app.config import settings
from app.db import _make_alembic_config, make_engine
from app.llm_adapter import CANONICAL_CATEGORIES, CATEGORY_LABELS, infer_category, normalize_category
from app.models import IdeaSupport
from app.rate_limit import rate_limiter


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


async def _login_moderator(client) -> str:
    resp = await client.post(
        "/api/auth/moderator/login",
        json={"username": settings.moderator_username, "password": settings.moderator_password},
    )
    assert resp.status_code == 200, resp.text
    return resp.json()["access_token"]


@pytest.mark.asyncio
async def test_idea_vote_for_against_switch_and_idempotency(client):
    token_a, _ = await _login_sms(client, "+79145554001", "Голосующий А")
    headers_a = {"Authorization": f"Bearer {token_a}"}
    token_b, _ = await _login_sms(client, "+79145554002", "Голосующий Б")
    headers_b = {"Authorization": f"Bearer {token_b}"}

    # Initial state for guest and resident on Idea #1
    guest_idea = (await client.get("/api/ideas/1")).json()
    assert guest_idea["against_count"] == 0
    assert guest_idea["my_vote"] is None
    assert guest_idea["supported_by_me"] is False
    base_support = guest_idea["support_count"]

    # 1. User A votes "for" explicitly
    r1 = await client.post("/api/ideas/1/support", json={"vote_type": "for"}, headers=headers_a)
    assert r1.status_code == 200, r1.text
    d1 = r1.json()
    assert d1["idea_id"] == 1
    assert d1["support_count"] == base_support + 1
    assert d1["against_count"] == 0
    assert d1["my_vote"] == "for"
    assert d1["supported_by_me"] is True

    # 2. User B calls without request body -> backward compatibility defaults to "for"
    r_empty = await client.post("/api/ideas/1/support", headers=headers_b)
    assert r_empty.status_code == 200, r_empty.text
    d_empty = r_empty.json()
    assert d_empty["support_count"] == base_support + 2
    assert d_empty["against_count"] == 0
    assert d_empty["my_vote"] == "for"
    assert d_empty["supported_by_me"] is True

    # 3. Repeat "for" by User A -> idempotent
    r_repeat_for = await client.post("/api/ideas/1/support", json={"vote_type": "for"}, headers=headers_a)
    assert r_repeat_for.status_code == 200, r_repeat_for.text
    assert r_repeat_for.json() == {
        "idea_id": 1,
        "support_count": base_support + 2,
        "against_count": 0,
        "my_vote": "for",
        "supported_by_me": True,
    }

    # 4. Switch User A "for" -> "against" (total support_count + against_count stays constant)
    total_before_switch = r_repeat_for.json()["support_count"] + r_repeat_for.json()["against_count"]
    r_switch_against = await client.post(
        "/api/ideas/1/support", json={"vote_type": "against"}, headers=headers_a
    )
    assert r_switch_against.status_code == 200, r_switch_against.text
    d_against = r_switch_against.json()
    assert d_against["support_count"] == base_support + 1
    assert d_against["against_count"] == 1
    assert d_against["my_vote"] == "against"
    assert d_against["supported_by_me"] is False
    assert d_against["support_count"] + d_against["against_count"] == total_before_switch

    # Check GET /api/ideas/1 and GET /api/ideas reflect User A's vote
    detail_a = (await client.get("/api/ideas/1", headers=headers_a)).json()
    assert detail_a["against_count"] == 1
    assert detail_a["my_vote"] == "against"
    assert detail_a["supported_by_me"] is False

    list_a = (await client.get("/api/ideas", headers=headers_a)).json()
    item1_a = next(i for i in list_a if i["id"] == 1)
    assert item1_a["against_count"] == 1
    assert item1_a["my_vote"] == "against"
    assert item1_a["supported_by_me"] is False

    # 5. Repeat "against" by User A -> idempotent
    r_repeat_against = await client.post(
        "/api/ideas/1/support", json={"vote_type": "against"}, headers=headers_a
    )
    assert r_repeat_against.status_code == 200, r_repeat_against.text
    assert r_repeat_against.json() == d_against

    # 6. Reverse switch "against" -> "for"
    r_switch_for = await client.post(
        "/api/ideas/1/support", json={"vote_type": "for"}, headers=headers_a
    )
    assert r_switch_for.status_code == 200, r_switch_for.text
    d_back = r_switch_for.json()
    assert d_back["support_count"] == base_support + 2
    assert d_back["against_count"] == 0
    assert d_back["my_vote"] == "for"
    assert d_back["supported_by_me"] is True
    assert d_back["support_count"] + d_back["against_count"] == total_before_switch


@pytest.mark.asyncio
async def test_idea_vote_concurrent_requests_stay_consistent(client, monkeypatch):
    monkeypatch.setattr(settings, "rate_limit_ip_per_min", 100)
    rate_limiter.reset()

    token, _ = await _login_sms(client, "+79145554099", "Гонка Идея")
    headers = {"Authorization": f"Bearer {token}"}
    before = (await client.get("/api/ideas/3")).json()
    base_support = before["support_count"]

    responses = await asyncio.gather(
        *[
            client.post("/api/ideas/3/support", json={"vote_type": "for"}, headers=headers)
            for _ in range(5)
        ]
    )
    assert all(r.status_code == 200 for r in responses), [r.status_code for r in responses]
    after = (await client.get("/api/ideas/3", headers=headers)).json()
    assert after["support_count"] == base_support + 1
    assert after["against_count"] == 0
    assert after["my_vote"] == "for"
    rate_limiter.reset()


@pytest.mark.asyncio
async def test_idea_vote_auth_validation_and_zero_points_awarded(client):
    # Guest -> 401
    anon = await client.post("/api/ideas/1/support", json={"vote_type": "for"})
    assert anon.status_code == 401

    token, user = await _login_sms(client, "+79145554003", "Проверка Прав")
    headers = {"Authorization": f"Bearer {token}"}
    assert user["points"] == 0

    # Invalid vote_type -> 422
    bad_vote = await client.post("/api/ideas/1/support", json={"vote_type": "abstain"}, headers=headers)
    assert bad_vote.status_code == 422

    # Unpublished (pending_moderation) idea #10 -> 404; missing idea -> 404
    pending_vote = await client.post("/api/ideas/10/support", json={"vote_type": "for"}, headers=headers)
    assert pending_vote.status_code == 404
    missing_vote = await client.post("/api/ideas/999999/support", json={"vote_type": "for"}, headers=headers)
    assert missing_vote.status_code == 404

    # Voting "against" then switching to "for" MUST NOT increase user.points
    v1 = await client.post("/api/ideas/2/support", json={"vote_type": "against"}, headers=headers)
    assert v1.status_code == 200
    v2 = await client.post("/api/ideas/2/support", json={"vote_type": "for"}, headers=headers)
    assert v2.status_code == 200
    me_after = (await client.get("/api/auth/me", headers=headers)).json()
    assert me_after["points"] == 0

    # Blocked user -> 403
    mod_token = await _login_moderator(client)
    mod_headers = {"Authorization": f"Bearer {mod_token}"}
    blk = await client.patch(
        f"/api/moderator/users/{user['id']}",
        json={"is_blocked": True, "reason": "Тест блокировки"},
        headers=mod_headers,
    )
    assert blk.status_code == 200
    blocked_vote = await client.post("/api/ideas/1/support", json={"vote_type": "against"}, headers=headers)
    assert blocked_vote.status_code == 403


@pytest.mark.asyncio
async def test_merge_idea_transfers_for_and_against_without_duplicates(client, test_session_factory):
    mod_token = await _login_moderator(client)
    mod_headers = {"Authorization": f"Bearer {mod_token}"}

    # Create target and duplicate ideas by different authors
    t_tok, _ = await _login_sms(client, "+79145554010", "Автор Цели")
    s_tok, _ = await _login_sms(client, "+79145554011", "Автор Дубля")
    v1_tok, _ = await _login_sms(client, "+79145554012", "Сторонник За")
    v2_tok, _ = await _login_sms(client, "+79145554013", "Оппонент Против")
    v3_tok, _ = await _login_sms(client, "+79145554014", "Двойной Участник")

    t_resp = await client.post(
        "/api/ideas",
        data={
            "district_id": "1",
            "category": "business",
            "title": "Ярмарка выходного дня на площади Ленина",
            "description": "Организовать места для местных фермеров и ремесленников по выходным.",
        },
        headers={"Authorization": f"Bearer {t_tok}"},
    )
    assert t_resp.status_code == 201, t_resp.text
    target_id = t_resp.json()["id"]
    pub_t = await client.post(
        f"/api/moderator/ideas/{target_id}/publish",
        json={"create_survey": False},
        headers=mod_headers,
    )
    assert pub_t.status_code == 200

    s_resp = await client.post(
        "/api/ideas",
        data={
            "district_id": "1",
            "category": "business",
            "title": "Фермерская ярмарка на центральной площади",
            "description": "Выделить торговые павильоны для локальных производителей.",
        },
        headers={"Authorization": f"Bearer {s_tok}"},
    )
    assert s_resp.status_code == 201, s_resp.text
    source_id = s_resp.json()["id"]
    pub_s = await client.post(
        f"/api/moderator/ideas/{source_id}/publish",
        json={"create_survey": False},
        headers=mod_headers,
    )
    assert pub_s.status_code == 200

    # Target votes: v3 votes "against" on target
    assert (
        await client.post(
            f"/api/ideas/{target_id}/support",
            json={"vote_type": "against"},
            headers={"Authorization": f"Bearer {v3_tok}"},
        )
    ).status_code == 200

    # Source votes: v1 ("for"), v2 ("against"), v3 ("for" - duplicate user already on target!)
    assert (
        await client.post(
            f"/api/ideas/{source_id}/support",
            json={"vote_type": "for"},
            headers={"Authorization": f"Bearer {v1_tok}"},
        )
    ).status_code == 200
    assert (
        await client.post(
            f"/api/ideas/{source_id}/support",
            json={"vote_type": "against"},
            headers={"Authorization": f"Bearer {v2_tok}"},
        )
    ).status_code == 200
    assert (
        await client.post(
            f"/api/ideas/{source_id}/support",
            json={"vote_type": "for"},
            headers={"Authorization": f"Bearer {v3_tok}"},
        )
    ).status_code == 200

    merge_resp = await client.post(
        f"/api/moderator/ideas/{source_id}/merge",
        json={"target_idea_id": target_id},
        headers=mod_headers,
    )
    assert merge_resp.status_code == 200, merge_resp.text
    mdata = merge_resp.json()
    # Transferred "for": v1 + source author (implicit "for") = 2; v3 skipped as already voted on target
    # Transferred "against": v2 = 1
    assert mdata["merged_idea_id"] == source_id
    assert mdata["target_idea_id"] == target_id
    assert mdata["transferred_supports"] == 2
    assert mdata["transferred_against"] == 1
    assert mdata["target_support_count"] == 2
    assert mdata["target_against_count"] == 2
    assert mdata["status"] == "merged"

    # Verify DB rows on target have no duplicates and preserve vote_type
    async with test_session_factory() as db:
        rows = (
            await db.execute(select(IdeaSupport).where(IdeaSupport.idea_id == target_id))
        ).scalars().all()
        by_phone = {r.phone_normalized: r.vote_type for r in rows}
        assert len(by_phone) == 4
        assert by_phone["79145554011"] == "for"
        assert by_phone["79145554012"] == "for"
        assert by_phone["79145554013"] == "against"
        assert by_phone["79145554014"] == "against"


@pytest.mark.asyncio
async def test_twelve_categories_submission_filtering_inference_and_analytics(client):
    expected = (
        "roads",
        "transport",
        "housing",
        "improvement",
        "ecology",
        "accessibility",
        "education",
        "social",
        "culture",
        "sport",
        "business",
        "safety",
    )
    assert CANONICAL_CATEGORIES == expected
    assert len(CATEGORY_LABELS) == 12
    for code in expected:
        assert CATEGORY_LABELS[code]["ru"]
        assert CATEGORY_LABELS[code]["sah"]
        assert normalize_category(code) == code

    assert normalize_category("Предпринимательство") == "business"
    assert normalize_category("Спорт") == "sport"
    assert normalize_category("other") == "housing"
    assert normalize_category("Доступная среда") == "accessibility"
    assert normalize_category("Образование и молодёжь") == "education"
    assert normalize_category("Здравоохранение и социальная поддержка") == "social"
    assert normalize_category("Социальная сфера") == "social"
    assert normalize_category("Культура и досуг") == "culture"
    assert normalize_category("Городские сервисы и безопасность") == "safety"

    assert infer_category("Павильоны для фермеров и малого бизнеса", "Ярмарка местных мастеров") == "business"
    assert infer_category("Воркаут и беговая дорожка на стадионе", "Уличные тренажеры для спорта") == "sport"
    assert infer_category("Пологий пандус для колясок", "Безбарьерный вход и тактильная плитка") == "accessibility"
    assert infer_category("Молодёжный коворкинг для школьников и студентов", "Кружки при университете") == "education"
    assert infer_category("Выставка и фестиваль в Доме культуры", "Концерт и досуг жителей") == "culture"
    assert infer_category("Камеры видеонаблюдения на набережной", "Безопасность и кнопки вызова помощи") == "safety"
    assert infer_category("Тёплая зона ожидания в поликлинике", "Удобная запись к врачу для пенсионеров") == "social"

    token, _ = await _login_sms(client, "+79145554020", "Категория Тест")
    headers = {"Authorization": f"Bearer {token}"}
    mod_token = await _login_moderator(client)
    mod_headers = {"Authorization": f"Bearer {mod_token}"}

    # Submit and publish ideas across all 12 categories
    for idx, cat in enumerate(expected):
        rate_limiter.reset()
        resp = await client.post(
            "/api/ideas",
            data={
                "district_id": "8",
                "category": cat,
                "title": f"Тестовая инициатива #{idx + 1} для категории {cat}",
                "description": f"Подробное описание городской инициативы номер {idx + 1} в категории {cat}.",
                "latitude": f"{62.0300 + idx * 0.005:.4f}",
                "longitude": f"{129.7300 + idx * 0.005:.4f}",
            },
            headers=headers,
        )
        assert resp.status_code == 201, resp.text
        created = resp.json()
        assert created["category"] == cat
        pub = await client.post(
            f"/api/moderator/ideas/{created['id']}/publish",
            json={"create_survey": False},
            headers=mod_headers,
        )
        assert pub.status_code == 200

    # Filtering by every one of 12 categories returns matching ideas
    for cat in expected:
        filtered = (await client.get("/api/ideas", params={"category": cat})).json()
        assert len(filtered) >= 1, f"Expected at least 1 public idea in category {cat}"
        assert all(i["category"] == cat for i in filtered)

        pins = (await client.get("/api/ideas/map", params={"category": cat})).json()
        assert len(pins) >= 1, f"Expected at least 1 map pin in category {cat}"
        assert all(p["category"] == cat for p in pins)

    # Analytics returns all 12 categories in canonical order
    an = await client.get("/api/moderator/analytics", headers=mod_headers)
    assert an.status_code == 200, an.text
    by_cat = an.json()["by_category"]
    assert len(by_cat) == 12
    assert tuple(row["code"] for row in by_cat) == expected
    assert all(row["label_ru"] and row["label_sah"] for row in by_cat)
    assert sum(row["ideas_count"] for row in by_cat) == an.json()["total_ideas"]


@pytest.mark.asyncio
async def test_alembic_0004_roundtrip_preserves_existing_idea_supports(tmp_path: Path):
    db_file = tmp_path / "roundtrip_0004.db"
    db_url = f"sqlite+aiosqlite:///{db_file.as_posix()}"
    eng = make_engine(db_url)
    cfg = _make_alembic_config(db_url)

    try:
        async with eng.begin() as conn:
            await conn.run_sync(
                lambda sc: (
                    cfg.attributes.__setitem__("connection", sc),
                    command.upgrade(cfg, "0003_receipts_district_and_ai_settings"),
                )
            )

        # Insert legacy idea & support row at revision 0003
        async with eng.begin() as conn:
            await conn.execute(
                text("INSERT INTO districts (id, slug, label, label_sah) VALUES (1, 'd1', 'Округ 1', 'Уокурук 1')")
            )
            await conn.execute(
                text(
                    "INSERT INTO ideas (id, author_phone, district_id, category, title, description, status, support_count, created_at) "
                    "VALUES (1, '79141110001', 1, 'housing', 'Тест', 'Описание тестовой идеи', 'voting', 1, '2026-12-01T00:00:00Z')"
                )
            )
            await conn.execute(
                text(
                    "INSERT INTO idea_supports (id, idea_id, phone_normalized, created_at) "
                    "VALUES (1, 1, '79141110002', '2026-12-01T00:00:00Z')"
                )
            )

        # Upgrade 0003 -> 0004
        async with eng.begin() as conn:
            await conn.run_sync(
                lambda sc: (
                    cfg.attributes.__setitem__("connection", sc),
                    command.upgrade(cfg, "head"),
                )
            )

        async with eng.begin() as conn:
            against_cnt = (
                await conn.execute(text("SELECT against_count FROM ideas WHERE id = 1"))
            ).scalar_one()
            vote_type = (
                await conn.execute(text("SELECT vote_type FROM idea_supports WHERE id = 1"))
            ).scalar_one()
            assert against_cnt == 0
            assert vote_type == "for"

        # Downgrade 0004 -> 0003 and re-upgrade 0003 -> 0004
        async with eng.begin() as conn:
            await conn.run_sync(
                lambda sc: (
                    cfg.attributes.__setitem__("connection", sc),
                    command.downgrade(cfg, "0003_receipts_district_and_ai_settings"),
                )
            )
        async with eng.begin() as conn:
            await conn.run_sync(
                lambda sc: (
                    cfg.attributes.__setitem__("connection", sc),
                    command.upgrade(cfg, "head"),
                )
            )

        async with eng.begin() as conn:
            against_cnt2 = (
                await conn.execute(text("SELECT against_count FROM ideas WHERE id = 1"))
            ).scalar_one()
            vote_type2 = (
                await conn.execute(text("SELECT vote_type FROM idea_supports WHERE id = 1"))
            ).scalar_one()
            assert against_cnt2 == 0
            assert vote_type2 == "for"
    finally:
        await eng.dispose()
