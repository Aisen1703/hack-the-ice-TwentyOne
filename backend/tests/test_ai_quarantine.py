import io
from pathlib import Path

import httpx
import pytest
from PIL import Image
from sqlalchemy import select

from app.config import settings
from app.models import Comment, Idea, IdeaPhoto, IdeaSupport, PointEvent
from app.rate_limit import rate_limiter


async def _login_sms(client, phone: str, full_name: str = "Тестовый Житель") -> tuple[str, dict]:
    req = await client.post("/api/auth/sms/request", json={"phone": phone})
    assert req.status_code == 200, req.text
    code = req.json()["demo_code"]
    ver = await client.post(
        "/api/auth/sms/verify",
        json={"phone": phone, "code": code, "full_name": full_name},
    )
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


def _make_jpeg_bytes(color=(30, 90, 150)) -> bytes:
    img = Image.new("RGB", (64, 64), color=color)
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()


@pytest.mark.asyncio
async def test_pending_ideas_auto_quarantine_flags(client, monkeypatch):
    token, _ = await _login_sms(client, "+79147770001", "Айаал Карантин")
    headers = {"Authorization": f"Bearer {token}"}
    mod_token = await _login_moderator(client)
    mod_headers = {"Authorization": f"Bearer {mod_token}"}

    clean_bytes = _make_jpeg_bytes((20, 120, 40))
    nsfw_bytes = _make_jpeg_bytes((210, 20, 20))

    # 1. Clean constructive idea -> is_quarantined=False
    r_clean = await client.post(
        "/api/ideas",
        data={
            "district_id": "1",
            "category": "transport",
            "title": "Установить тёплую остановку возле поликлиники №1",
            "description": "Зимой пассажиры долго ждут автобус на морозе, нужна тёплая остановка с табло.",
        },
        headers=headers,
    )
    assert r_clean.status_code == 201, r_clean.text
    clean_id = r_clean.json()["id"]
    # Resident view never exposes quarantine/moderation details
    assert r_clean.json()["is_quarantined"] is False

    # 2. Duplicate without red flags (similar to seeded idea #1) -> is_quarantined=False
    r_dup = await client.post(
        "/api/ideas",
        data={
            "district_id": "1",
            "category": "housing",
            "title": "Освещение дворов на ул. Автодорожная 14",
            "description": "Нужно добавить уличные фонари и осветить двор возле дома 14 по Автодорожной.",
        },
        headers=headers,
    )
    assert r_dup.status_code == 201, r_dup.text
    dup_id = r_dup.json()["id"]

    # 3. Gibberish L1 fail -> is_quarantined=True
    r_gib = await client.post(
        "/api/ideas",
        data={
            "district_id": "2",
            "category": "improvement",
            "title": "фывапролдж йцукен",
            "description": "qwerty asdfgh zxcvbn 1234567890",
        },
        headers=headers,
    )
    assert r_gib.status_code == 201, r_gib.text
    gib_id = r_gib.json()["id"]

    # 4. Profanity / spam link -> is_quarantined=True
    rate_limiter.reset()
    r_spam = await client.post(
        "/api/ideas",
        data={
            "district_id": "2",
            "category": "improvement",
            "title": "Быстрый заработок казино https://spam.example.com",
            "description": "Подписывайся на телеграм канал и делай ставки каждый день без перерыва.",
        },
        headers=headers,
    )
    assert r_spam.status_code == 201, r_spam.text
    spam_id = r_spam.json()["id"]

    # 5. NSFW photo on normal text -> is_quarantined=True
    r_nsfw = await client.post(
        "/api/ideas",
        data={
            "district_id": "3",
            "category": "improvement",
            "title": "Озеленение сквера в центре квартала",
            "description": "Предлагаем высадить саженцы берёзы вдоль пешеходной дорожки.",
        },
        files=[("photos", ("nsfw_sample.jpg", nsfw_bytes, "image/jpeg"))],
        headers=headers,
    )
    assert r_nsfw.status_code == 201, r_nsfw.text
    nsfw_id = r_nsfw.json()["id"]

    # 6. External LLM verdict="reject" on joke idea -> is_quarantined=True
    monkeypatch.setattr(settings, "llm_api_key", "test-cloud-key")

    class FakeRejectResp:
        def raise_for_status(self):
            return None

        def json(self):
            return {
                "choices": [
                    {
                        "message": {
                            "content": (
                                '{"suggested_category":"improvement","summary":"Шуточное предложение о космодроме. Не относится к мэрии.",'
                                '"verdict":"reject","reason":"Шуточная заявка вне полномочий администрации.",'
                                '"survey_draft":{"question":"Тест?","question_sah":"Тест?","options":["Да","Нет"],"options_sah":["Ээх","Суох"]}}'
                            )
                        }
                    }
                ]
            }

    class FakeClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def post(self, *args, **kwargs):
            return FakeRejectResp()

    monkeypatch.setattr(httpx, "AsyncClient", FakeClient)
    await client.put("/api/moderator/ai-settings", json={"local_only": False}, headers=mod_headers)

    r_joke = await client.post(
        "/api/ideas",
        data={
            "district_id": "4",
            "category": "improvement",
            "title": "Построить космодром для телепортации на Марс",
            "description": "Предлагаю запустить бесплатные ракеты прямо с площади Ленина по выходным.",
        },
        files=[("photos", ("clean_photo.jpg", clean_bytes, "image/jpeg"))],
        headers=headers,
    )
    assert r_joke.status_code == 201, r_joke.text
    joke_id = r_joke.json()["id"]

    pending = await client.get("/api/moderator/ideas/pending", headers=mod_headers)
    assert pending.status_code == 200, pending.text
    by_id = {item["id"]: item for item in pending.json()}

    assert by_id[clean_id]["is_quarantined"] is False
    assert by_id[dup_id]["is_quarantined"] is False
    assert by_id[gib_id]["is_quarantined"] is True
    assert by_id[spam_id]["is_quarantined"] is True
    assert by_id[nsfw_id]["is_quarantined"] is True
    assert by_id[joke_id]["is_quarantined"] is True


@pytest.mark.asyncio
async def test_restore_queue_persists_override_and_rejects_non_pending(client):
    token, _ = await _login_sms(client, "+79147770002", "Сардана Восстановление")
    headers = {"Authorization": f"Bearer {token}"}
    mod_token = await _login_moderator(client)
    mod_headers = {"Authorization": f"Bearer {mod_token}"}

    r_gib = await client.post(
        "/api/ideas",
        data={
            "district_id": "1",
            "category": "improvement",
            "title": "йцукен фывапролдж",
            "description": "Ошибочно попавшая в карантин заявка с набором букв тест тест.",
        },
        headers=headers,
    )
    assert r_gib.status_code == 201, r_gib.text
    idea_id = r_gib.json()["id"]

    pending_before = await client.get("/api/moderator/ideas/pending", headers=mod_headers)
    item_before = next(i for i in pending_before.json() if i["id"] == idea_id)
    assert item_before["is_quarantined"] is True

    restored = await client.post(
        f"/api/moderator/ideas/{idea_id}/restore-queue",
        headers=mod_headers,
    )
    assert restored.status_code == 200, restored.text
    restored_data = restored.json()
    assert restored_data["is_quarantined"] is False
    assert restored_data["moderation_report"]["quarantine_overridden"] is True

    # Persisted across subsequent fetches
    pending_after = await client.get("/api/moderator/ideas/pending", headers=mod_headers)
    item_after = next(i for i in pending_after.json() if i["id"] == idea_id)
    assert item_after["is_quarantined"] is False

    # Non-pending idea -> 409; missing idea -> 404
    pub_restore = await client.post("/api/moderator/ideas/1/restore-queue", headers=mod_headers)
    assert pub_restore.status_code == 409
    missing_restore = await client.post("/api/moderator/ideas/999999/restore-queue", headers=mod_headers)
    assert missing_restore.status_code == 404


@pytest.mark.asyncio
async def test_recheck_reject_clears_override_and_re_quarantines(client, monkeypatch):
    token, _ = await _login_sms(client, "+79147770003", "Нюргун Перепроверка")
    headers = {"Authorization": f"Bearer {token}"}
    mod_token = await _login_moderator(client)
    mod_headers = {"Authorization": f"Bearer {mod_token}"}

    # Submit gibberish idea, manually restore it to main queue
    r = await client.post(
        "/api/ideas",
        data={
            "district_id": "2",
            "category": "improvement",
            "title": "фывапролдж тест",
            "description": "йцукенгшщз заявка с шуточным содержанием про космос.",
        },
        headers=headers,
    )
    assert r.status_code == 201, r.text
    idea_id = r.json()["id"]

    restored = await client.post(f"/api/moderator/ideas/{idea_id}/restore-queue", headers=mod_headers)
    assert restored.status_code == 200
    assert restored.json()["is_quarantined"] is False

    # Enable external cloud returning verdict="reject" and recheck
    monkeypatch.setattr(settings, "llm_api_key", "test-cloud-key")

    class FakeRejectResp:
        def raise_for_status(self):
            return None

        def json(self):
            return {
                "choices": [
                    {
                        "message": {
                            "content": (
                                '{"suggested_category":"improvement","summary":"Неконструктивная заявка.",'
                                '"verdict":"reject","reason":"Заявка не содержит конструктивного предложения.",'
                                '"survey_draft":{"question":"Тест?","question_sah":"Тест?","options":["Да","Нет"],"options_sah":["Ээх","Суох"]}}'
                            )
                        }
                    }
                ]
            }

    class FakeClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def post(self, *args, **kwargs):
            return FakeRejectResp()

    monkeypatch.setattr(httpx, "AsyncClient", FakeClient)
    await client.put("/api/moderator/ai-settings", json={"local_only": False}, headers=mod_headers)

    recheck = await client.post(f"/api/moderator/ideas/{idea_id}/recheck", headers=mod_headers)
    assert recheck.status_code == 200, recheck.text
    recheck_data = recheck.json()
    assert recheck_data["is_quarantined"] is True
    assert not recheck_data["moderation_report"].get("quarantine_overridden")

    pending = await client.get("/api/moderator/ideas/pending", headers=mod_headers)
    item = next(i for i in pending.json() if i["id"] == idea_id)
    assert item["is_quarantined"] is True


@pytest.mark.asyncio
async def test_delete_unapproved_idea_removes_photos_and_protects_public_ideas(client, test_session_factory):
    token, user = await _login_sms(client, "+79147770004", "Туяра Удаление")
    headers = {"Authorization": f"Bearer {token}"}
    mod_token = await _login_moderator(client)
    mod_headers = {"Authorization": f"Bearer {mod_token}"}

    spam_photo = _make_jpeg_bytes((150, 30, 30))
    r_spam = await client.post(
        "/api/ideas",
        data={
            "district_id": "1",
            "category": "improvement",
            "title": "Казино реклама https://spam.test",
            "description": "Спам-заявка с приложенной картинкой для проверки полной очистки.",
        },
        files=[("photos", ("spam_img.jpg", spam_photo, "image/jpeg"))],
        headers=headers,
    )
    assert r_spam.status_code == 201, r_spam.text
    spam_id = r_spam.json()["id"]
    photo_url = r_spam.json()["photos"][0]["url"]
    photo_file = Path(settings.upload_dir) / Path(photo_url).name
    assert photo_file.exists()

    # Add related IdeaSupport, Comment, and PointEvent rows to verify clean cascade deletion
    async with test_session_factory() as db:
        db.add(IdeaSupport(idea_id=spam_id, phone_normalized="79147770099", vote_type="for"))
        db.add(
            Comment(
                idea_id=spam_id,
                author_user_id=user["id"],
                author_name="Тест",
                body="Комментарий к спаму",
                status="pending_moderation",
            )
        )
        db.add(
            PointEvent(
                user_id=user["id"],
                event_type="idea_approved",
                points=10,
                entity_id=spam_id,
            )
        )
        await db.commit()

    del_resp = await client.delete(f"/api/moderator/ideas/{spam_id}", headers=mod_headers)
    assert del_resp.status_code == 204, del_resp.text
    assert not photo_file.exists()

    async with test_session_factory() as db:
        assert (await db.execute(select(Idea).where(Idea.id == spam_id))).scalar_one_or_none() is None
        assert (await db.execute(select(IdeaPhoto).where(IdeaPhoto.idea_id == spam_id))).scalars().all() == []
        assert (await db.execute(select(IdeaSupport).where(IdeaSupport.idea_id == spam_id))).scalars().all() == []
        assert (await db.execute(select(Comment).where(Comment.idea_id == spam_id))).scalars().all() == []
        assert (
            await db.execute(
                select(PointEvent).where(
                    PointEvent.entity_id == spam_id,
                    PointEvent.event_type == "idea_approved",
                )
            )
        ).scalars().all() == []

    # Rejected idea can also be hard-deleted
    r_rej = await client.post(
        "/api/ideas",
        data={
            "district_id": "1",
            "category": "improvement",
            "title": "Отклоняемая тестовая заявка",
            "description": "Описание отклоняемой заявки, которую модератор потом удалит.",
        },
        headers=headers,
    )
    assert r_rej.status_code == 201
    rej_id = r_rej.json()["id"]
    assert (
        await client.post(
            f"/api/moderator/ideas/{rej_id}/reject",
            json={"reason": "Тестовая запись"},
            headers=mod_headers,
        )
    ).status_code == 200
    assert (await client.delete(f"/api/moderator/ideas/{rej_id}", headers=mod_headers)).status_code == 204

    # Published / voting / survey-linked ideas are strictly protected with 409
    assert (await client.delete("/api/moderator/ideas/1", headers=mod_headers)).status_code == 409

    r_pub = await client.post(
        "/api/ideas",
        data={
            "district_id": "2",
            "category": "roads",
            "title": "Опубликованная идея с опросом для проверки защиты",
            "description": "Полезная городская инициатива по ремонту перехода возле школы №5.",
        },
        headers=headers,
    )
    assert r_pub.status_code == 201
    pub_id = r_pub.json()["id"]
    pub_res = await client.post(
        f"/api/moderator/ideas/{pub_id}/publish",
        json={"create_survey": True},
        headers=mod_headers,
    )
    assert pub_res.status_code == 200
    assert (await client.delete(f"/api/moderator/ideas/{pub_id}", headers=mod_headers)).status_code == 409
    assert (await client.delete("/api/moderator/ideas/999999", headers=mod_headers)).status_code == 404


@pytest.mark.asyncio
async def test_purge_quarantine_deletes_only_quarantined_pending_ideas(client, test_session_factory):
    token, _ = await _login_sms(client, "+79147770005", "Кэскил Очистка")
    headers = {"Authorization": f"Bearer {token}"}
    mod_token = await _login_moderator(client)
    mod_headers = {"Authorization": f"Bearer {mod_token}"}

    # 1. Clean pending idea -> stays
    r_clean = await client.post(
        "/api/ideas",
        data={
            "district_id": "1",
            "category": "improvement",
            "title": "Посадка деревьев вдоль улицы Петра Алексеева",
            "description": "Предлагаем высадить декоративные кустарники и деревья вдоль тротуара.",
        },
        headers=headers,
    )
    assert r_clean.status_code == 201
    clean_id = r_clean.json()["id"]

    # 2. Quarantined idea manually restored -> stays
    r_restored = await client.post(
        "/api/ideas",
        data={
            "district_id": "1",
            "category": "improvement",
            "title": "фывапролдж восстановленная",
            "description": "йцукенгшщз заявка которую модератор вернул в основную очередь.",
        },
        headers=headers,
    )
    assert r_restored.status_code == 201
    restored_id = r_restored.json()["id"]
    assert (
        await client.post(f"/api/moderator/ideas/{restored_id}/restore-queue", headers=mod_headers)
    ).status_code == 200

    # 3. Quarantined gibberish with photo -> deleted by purge
    gib_photo = _make_jpeg_bytes((100, 100, 100))
    r_q1 = await client.post(
        "/api/ideas",
        data={
            "district_id": "2",
            "category": "improvement",
            "title": "asdfghjkl qwertyuiop",
            "description": "zxcvbnm 1234567890 мусорный текст для массовой очистки.",
        },
        files=[("photos", ("trash.jpg", gib_photo, "image/jpeg"))],
        headers=headers,
    )
    assert r_q1.status_code == 201
    q1_id = r_q1.json()["id"]
    q1_photo_file = Path(settings.upload_dir) / Path(r_q1.json()["photos"][0]["url"]).name
    assert q1_photo_file.exists()

    # 4. Quarantined spam -> deleted by purge
    rate_limiter.reset()
    r_q2 = await client.post(
        "/api/ideas",
        data={
            "district_id": "3",
            "category": "improvement",
            "title": "Продам гараж https://spam.yakutsk.test",
            "description": "Подписывайся на наш канал, казино и ставки каждый день.",
        },
        headers=headers,
    )
    assert r_q2.status_code == 201
    q2_id = r_q2.json()["id"]

    purge_res = await client.post("/api/moderator/ideas/quarantine/purge", headers=mod_headers)
    assert purge_res.status_code == 200, purge_res.text
    assert purge_res.json()["deleted_count"] == 2

    assert not q1_photo_file.exists()

    pending_after = await client.get("/api/moderator/ideas/pending", headers=mod_headers)
    assert pending_after.status_code == 200
    remaining_ids = {item["id"] for item in pending_after.json()}
    assert clean_id in remaining_ids
    assert restored_id in remaining_ids
    assert q1_id not in remaining_ids
    assert q2_id not in remaining_ids

    # Published idea #1 untouched
    async with test_session_factory() as db:
        assert (await db.execute(select(Idea).where(Idea.id == 1))).scalar_one_or_none() is not None

    # Second purge on empty quarantine returns 0
    purge_empty = await client.post("/api/moderator/ideas/quarantine/purge", headers=mod_headers)
    assert purge_empty.status_code == 200
    assert purge_empty.json()["deleted_count"] == 0
