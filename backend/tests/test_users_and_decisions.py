import asyncio
import json

import pytest
from sqlalchemy import select

from app.config import settings
from app.models import Idea, User, Vote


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
async def test_moderator_users_list_search_filter_and_152fz(client):
    resident_token, _ = await _login_sms(client, "+79145551100", "Мария Яковлева")
    res_headers = {"Authorization": f"Bearer {resident_token}"}

    # Resident cannot access moderator users endpoints
    forbidden_list = await client.get("/api/moderator/users", headers=res_headers)
    assert forbidden_list.status_code == 403
    forbidden_patch = await client.patch(
        "/api/moderator/users/2", json={"is_blocked": True}, headers=res_headers
    )
    assert forbidden_patch.status_code == 403

    mod_token = await _login_moderator(client)
    mod_headers = {"Authorization": f"Bearer {mod_token}"}

    # Full list
    all_resp = await client.get("/api/moderator/users", headers=mod_headers)
    assert all_resp.status_code == 200, all_resp.text
    users = all_resp.json()
    assert len(users) >= 6

    # 152-FZ: no raw phone_normalized or raw esia_oid in serialized output
    serialized = json.dumps(users, ensure_ascii=False)
    assert "79141110001" not in serialized
    assert "79145551100" not in serialized
    assert "urn:esia:sbj_id:" not in serialized

    # Verify fields
    sample = next(u for u in users if u["full_name"] == "Сардана Николаева")
    assert sample["masked_phone"].endswith("01")
    assert sample["masked_esia_oid"] == "esia:***1001"
    assert sample["is_blocked"] is False
    assert "ideas_count" in sample and "votes_count" in sample

    # Unicode case-insensitive search by full_name
    by_name = await client.get("/api/moderator/users", params={"q": "сард"}, headers=mod_headers)
    assert by_name.status_code == 200
    assert any(u["full_name"] == "Сардана Николаева" for u in by_name.json())

    # Search by last digits of phone
    by_digits = await client.get("/api/moderator/users", params={"q": "1100"}, headers=mod_headers)
    assert by_digits.status_code == 200
    assert any(u["full_name"] == "Мария Яковлева" for u in by_digits.json())

    # Role filter
    mods_only = await client.get("/api/moderator/users", params={"role": "moderator"}, headers=mod_headers)
    assert mods_only.status_code == 200
    assert all(u["is_moderator"] is True for u in mods_only.json())

    residents_only = await client.get("/api/moderator/users", params={"role": "resident"}, headers=mod_headers)
    assert residents_only.status_code == 200
    assert all(u["is_moderator"] is False for u in residents_only.json())


@pytest.mark.asyncio
async def test_moderator_user_block_self_and_mod_protection(client, test_session_factory):
    mod_token = await _login_moderator(client)
    mod_headers = {"Authorization": f"Bearer {mod_token}"}

    # 1. Cannot block self (id=1)
    self_block = await client.patch(
        "/api/moderator/users/1",
        json={"is_blocked": True, "reason": "Тест"},
        headers=mod_headers,
    )
    assert self_block.status_code == 400
    assert "собственн" in self_block.json()["detail"].lower()

    # 2. Cannot block another moderator
    async with test_session_factory() as db:
        other_mod = User(
            full_name="Второй Модератор",
            phone_normalized="79140000099",
            masked_phone="+7 914 ***-**-99",
            auth_method="sms",
            is_moderator=True,
        )
        db.add(other_mod)
        await db.commit()
        await db.refresh(other_mod)
        other_mod_id = other_mod.id

    mod_block = await client.patch(
        f"/api/moderator/users/{other_mod_id}",
        json={"is_blocked": True, "reason": "Тест"},
        headers=mod_headers,
    )
    assert mod_block.status_code == 400
    assert "модератор" in mod_block.json()["detail"].lower()

    # 3. Unknown user -> 404
    missing = await client.patch(
        "/api/moderator/users/999999",
        json={"is_blocked": True},
        headers=mod_headers,
    )
    assert missing.status_code == 404

    # 4. Block & unblock resident (id=3, Николай Петров) idempotently
    b1 = await client.patch(
        "/api/moderator/users/3",
        json={"is_blocked": True, "reason": "Спам в комментариях"},
        headers=mod_headers,
    )
    assert b1.status_code == 200, b1.text
    assert b1.json()["is_blocked"] is True
    assert b1.json()["blocked_reason"] == "Спам в комментариях"
    assert b1.json()["blocked_at"] is not None

    # Idempotent re-block
    b2 = await client.patch(
        "/api/moderator/users/3",
        json={"is_blocked": True, "reason": "Повторный спам"},
        headers=mod_headers,
    )
    assert b2.status_code == 200
    assert b2.json()["is_blocked"] is True
    assert b2.json()["blocked_reason"] == "Повторный спам"

    # Status filter & search by blocked_reason
    blocked_list = await client.get(
        "/api/moderator/users",
        params={"status": "blocked", "q": "повторный"},
        headers=mod_headers,
    )
    assert blocked_list.status_code == 200
    assert [u["id"] for u in blocked_list.json()] == [3]

    # Unblock clears reason & blocked_at
    u1 = await client.patch(
        "/api/moderator/users/3",
        json={"is_blocked": False},
        headers=mod_headers,
    )
    assert u1.status_code == 200
    assert u1.json()["is_blocked"] is False
    assert u1.json()["blocked_reason"] is None
    assert u1.json()["blocked_at"] is None


@pytest.mark.asyncio
async def test_user_block_denies_login_and_actions_preserving_history(client, test_session_factory):
    phone = "+79145552233"
    token, user = await _login_sms(client, phone, "Айсен Семёнов")
    headers = {"Authorization": f"Bearer {token}"}
    mod_token = await _login_moderator(client)
    mod_headers = {"Authorization": f"Bearer {mod_token}"}

    # Resident submits idea, gets it published, supports idea #1, comments on #1, votes in survey #2
    idea_resp = await client.post(
        "/api/ideas",
        data={
            "district_id": "1",
            "category": "roads",
            "title": "Светофор на перекрёстке у школы",
            "description": "Просим установить пешеходный светофор возле входа в школу для безопасности детей.",
        },
        headers=headers,
    )
    assert idea_resp.status_code == 201, idea_resp.text
    idea_id = idea_resp.json()["id"]

    pub = await client.post(
        f"/api/moderator/ideas/{idea_id}/publish",
        json={"create_survey": False},
        headers=mod_headers,
    )
    assert pub.status_code == 200

    sup = await client.post("/api/ideas/1/support", headers=headers)
    assert sup.status_code == 200
    com = await client.post(
        "/api/ideas/1/comments",
        json={"body": "Поддерживаю установку светильников во дворе."},
        headers=headers,
    )
    assert com.status_code == 201

    survey2 = (await client.get("/api/surveys/2")).json()
    opt_id = survey2["options"][0]["id"]
    vote_resp = await client.post(
        "/api/surveys/2/vote",
        json={"option_id": opt_id},
        headers=headers,
    )
    assert vote_resp.status_code == 200
    votes_before_block = vote_resp.json()["survey"]["total_votes"]

    # Now moderator blocks this user
    blk = await client.patch(
        f"/api/moderator/users/{user['id']}",
        json={"is_blocked": True, "reason": "Нарушение правил портала"},
        headers=mod_headers,
    )
    assert blk.status_code == 200

    # Prior data MUST remain intact
    survey2_after = (await client.get("/api/surveys/2")).json()
    assert survey2_after["total_votes"] == votes_before_block
    idea_after = await client.get(f"/api/ideas/{idea_id}")
    assert idea_after.status_code == 200
    async with test_session_factory() as db:
        vote_cnt = len(
            (await db.execute(select(Vote).where(Vote.user_id == user["id"]))).scalars().all()
        )
        assert vote_cnt == 1

    # Existing JWT token is blocked on all protected actions with 403 and human-readable detail
    for method, url, kwargs in [
        ("GET", "/api/auth/me", {}),
        ("GET", "/api/cabinet", {}),
        ("GET", "/api/ideas?mine=true", {}),
        ("POST", "/api/ideas/decisions/mark-seen", {"json": {}}),
        ("POST", "/api/ideas/2/support", {}),
        ("POST", "/api/ideas/1/comments", {"json": {"body": "Новая попытка комментария"}}),
        ("POST", "/api/surveys/1/vote", {"json": {"option_id": 1}}),
        (
            "POST",
            "/api/ideas",
            {
                "data": {
                    "district_id": "1",
                    "category": "roads",
                    "title": "Попытка заблокированного пользователя",
                    "description": "Описание попытки подачи идеи заблокированным пользователем.",
                }
            },
        ),
    ]:
        r = await client.request(method, url, headers=headers, **kwargs)
        assert r.status_code == 403, f"{method} {url} -> {r.status_code}: {r.text}"
        detail = r.json()["detail"]
        assert "ограничен" in detail.lower()
        assert "403" not in detail

    # Public endpoints without mine=true still return 200 even with stale blocked token
    assert (await client.get("/api/ideas", headers=headers)).status_code == 200
    assert (await client.get("/api/surveys", headers=headers)).status_code == 200
    assert (await client.get("/api/results", headers=headers)).status_code == 200
    assert (await client.get("/api/leaderboard", headers=headers)).status_code == 200

    # Blocked user cannot log in via SMS or ESIA
    req = await client.post("/api/auth/sms/request", json={"phone": phone})
    assert req.status_code == 200
    sms_login = await client.post(
        "/api/auth/sms/verify", json={"phone": phone, "code": req.json()["demo_code"]}
    )
    assert sms_login.status_code == 403
    assert "access_token" not in sms_login.json()

    esia_direct = await client.post(
        "/api/auth/esia/login",
        json={"phone": phone, "esia_oid": "urn:esia:sbj_id:8880001", "full_name": "Айсен Семёнов"},
    )
    assert esia_direct.status_code == 403
    assert "access_token" not in esia_direct.json()

    esia_cb_post = await client.post(
        "/api/auth/esia/callback",
        json={"phone": phone, "esia_oid": "urn:esia:sbj_id:8880001"},
    )
    assert esia_cb_post.status_code == 403

    # Block one of the mock ESIA demo profiles (id=2, +79141110001) and verify authorize->callback fails with 403
    await client.patch("/api/moderator/users/2", json={"is_blocked": True}, headers=mod_headers)
    auth_payload = (await client.get("/api/auth/esia/authorize")).json()
    prof = next(p for p in auth_payload["profiles"] if p["esia_oid"] == "urn:esia:sbj_id:1000001001")
    cb_blocked = await client.post(
        "/api/auth/esia/callback",
        json={"code": prof["code"], "state": auth_payload["state"]},
    )
    assert cb_blocked.status_code == 403

    # Unblock resident -> login and /api/auth/me work again
    await client.patch(f"/api/moderator/users/{user['id']}", json={"is_blocked": False}, headers=mod_headers)
    new_token, new_user = await _login_sms(client, phone)
    assert new_user["is_blocked"] is False
    me = await client.get("/api/auth/me", headers={"Authorization": f"Bearer {new_token}"})
    assert me.status_code == 200


@pytest.mark.asyncio
async def test_decisions_four_events_unread_count_and_mark_seen(client):
    author_token, author = await _login_sms(client, "+79145553344", "Кюннэй Алексеева")
    other_token, _ = await _login_sms(client, "+79145553399", "Другой Житель")
    author_headers = {"Authorization": f"Bearer {author_token}"}
    other_headers = {"Authorization": f"Bearer {other_token}"}

    mod_token = await _login_moderator(client)
    mod_headers = {"Authorization": f"Bearer {mod_token}"}

    assert author["unread_decisions_count"] == 0

    async def submit_idea(idx: int) -> int:
        r = await client.post(
            "/api/ideas",
            data={
                "district_id": "3",
                "category": "improvement",
                "title": f"Тестовая инициатива жителя #{idx}",
                "description": f"Подробное описание тестовой инициативы номер {idx} для проверки уведомлений.",
            },
            headers=author_headers,
        )
        assert r.status_code == 201, r.text
        return r.json()["id"]

    idea_a = await submit_idea(1)
    idea_b = await submit_idea(2)
    idea_c = await submit_idea(3)

    # 1. Publish Idea A
    pub_a = await client.post(
        f"/api/moderator/ideas/{idea_a}/publish",
        json={"create_survey": False},
        headers=mod_headers,
    )
    assert pub_a.status_code == 200
    assert pub_a.json()["decision_at"] is not None
    assert pub_a.json()["decision_type"] == "published"
    assert pub_a.json()["has_unread_decision"] is False  # moderator is not author

    # 2. Reject Idea B
    rej_b = await client.post(
        f"/api/moderator/ideas/{idea_b}/reject",
        json={"reason": "Участок относится к федеральной трассе."},
        headers=mod_headers,
    )
    assert rej_b.status_code == 200
    assert rej_b.json()["decision_at"] is not None
    assert rej_b.json()["decision_type"] == "rejected"

    # 3. Merge Idea C into Idea A
    merge_c = await client.post(
        f"/api/moderator/ideas/{idea_c}/merge",
        json={"target_idea_id": idea_a},
        headers=mod_headers,
    )
    assert merge_c.status_code == 200, merge_c.text

    # Check author unread count = 3 in /api/auth/me and /api/cabinet
    me = (await client.get("/api/auth/me", headers=author_headers)).json()
    assert me["unread_decisions_count"] == 3

    cab = (await client.get("/api/cabinet", headers=author_headers)).json()
    assert cab["user"]["unread_decisions_count"] == 3
    by_id = {i["id"]: i for i in cab["my_ideas"]}
    assert by_id[idea_a]["decision_type"] == "published"
    assert by_id[idea_a]["has_unread_decision"] is True
    assert by_id[idea_b]["decision_type"] == "rejected"
    assert by_id[idea_b]["has_unread_decision"] is True
    assert by_id[idea_c]["decision_type"] == "merged"
    assert by_id[idea_c]["has_unread_decision"] is True
    assert by_id[idea_c]["rejection_reason"] is None
    assert by_id[idea_c]["duplicate_of_title"] == "Тестовая инициатива жителя #1"
    assert by_id[idea_c]["duplicate_of_accessible"] is True

    # Non-author cannot view rejected or merged idea (404), and moderator viewing does NOT clear author's unread flag
    assert (await client.get(f"/api/ideas/{idea_b}", headers=other_headers)).status_code == 404
    assert (await client.get(f"/api/ideas/{idea_c}", headers=other_headers)).status_code == 404
    mod_view_b = await client.get(f"/api/ideas/{idea_b}", headers=mod_headers)
    assert mod_view_b.status_code == 200
    assert (await client.get("/api/auth/me", headers=author_headers)).json()["unread_decisions_count"] == 3

    # Author views Idea B -> auto-marks Idea B as seen (unread_decisions_count drops to 2)
    author_view_b = await client.get(f"/api/ideas/{idea_b}", headers=author_headers)
    assert author_view_b.status_code == 200
    assert author_view_b.json()["has_unread_decision"] is False
    assert (await client.get("/api/auth/me", headers=author_headers)).json()["unread_decisions_count"] == 2

    # Author views Idea A -> auto-marks Idea A as seen (unread_decisions_count drops to 1)
    assert (await client.get(f"/api/ideas/{idea_a}", headers=author_headers)).status_code == 200
    assert (await client.get("/api/auth/me", headers=author_headers)).json()["unread_decisions_count"] == 1

    # Ensure distinct timestamp before official reply
    await asyncio.sleep(0.02)

    # 4. Official reply on Idea A -> makes Idea A unread AGAIN!
    rep_a = await client.post(
        f"/api/moderator/ideas/{idea_a}/official-reply",
        json={"reply": "Работы включены в план благоустройства на летний сезон."},
        headers=mod_headers,
    )
    assert rep_a.status_code == 200
    assert rep_a.json()["decision_type"] == "official_reply"
    assert (await client.get("/api/auth/me", headers=author_headers)).json()["unread_decisions_count"] == 2

    # GET /api/ideas?mine=true returns all statuses (published, rejected, merged) with decision metadata
    mine_list = (await client.get("/api/ideas?mine=true", headers=author_headers)).json()
    assert {i["id"] for i in mine_list} == {idea_a, idea_b, idea_c}

    # Mark single idea seen via POST /api/ideas/decisions/mark-seen
    ms1 = await client.post(
        "/api/ideas/decisions/mark-seen",
        json={"idea_ids": [idea_a]},
        headers=author_headers,
    )
    assert ms1.status_code == 200
    assert ms1.json() == {"marked_count": 1, "unread_decisions_count": 1}

    # Mark all remaining seen
    ms_all = await client.post(
        "/api/ideas/decisions/mark-seen",
        json={},
        headers=author_headers,
    )
    assert ms_all.status_code == 200
    assert ms_all.json() == {"marked_count": 1, "unread_decisions_count": 0}

    # If a pending target idea D is rejected after E was merged into D, merged Idea E reports duplicate_of_accessible = False
    async def submit_other_idea(idx: int) -> int:
        r = await client.post(
            "/api/ideas",
            data={
                "district_id": "3",
                "category": "improvement",
                "title": f"Тестовая инициатива другого жителя #{idx}",
                "description": f"Подробное описание тестовой инициативы номер {idx} для проверки доступа к цели слияния.",
            },
            headers=other_headers,
        )
        assert r.status_code == 201, r.text
        return r.json()["id"]

    idea_d = await submit_other_idea(4)
    idea_e = await submit_other_idea(5)
    merge_e = await client.post(
        f"/api/moderator/ideas/{idea_e}/merge",
        json={"target_idea_id": idea_d},
        headers=mod_headers,
    )
    assert merge_e.status_code == 200, merge_e.text
    rej_d = await client.post(
        f"/api/moderator/ideas/{idea_d}/reject",
        json={"reason": "Отозвано по итогам выезда"},
        headers=mod_headers,
    )
    assert rej_d.status_code == 200, rej_d.text
    detail_e = (await client.get(f"/api/ideas/{idea_e}", headers=other_headers)).json()
    assert detail_e["duplicate_of_accessible"] is False
