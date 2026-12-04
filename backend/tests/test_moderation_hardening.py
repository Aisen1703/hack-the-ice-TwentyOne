import io
from datetime import datetime, timedelta, timezone
from pathlib import Path

import httpx
import pytest
from PIL import Image
from sqlalchemy import func, select

from app.config import settings
from app.llm_adapter import llm_adapter
from app.models import Comment, Idea, IdeaPhoto, PointEvent, Survey, User
from app.moderation import find_duplicate_ideas, run_layer1_text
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


def _make_jpeg_bytes(color=(20, 80, 140)) -> bytes:
    img = Image.new("RGB", (64, 64), color=color)
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()


@pytest.mark.asyncio
async def test_status_guard_prevents_double_publish_merge_reject(client, test_session_factory):
    token, user = await _login_sms(client, "+79143330001", "Айсен Гвардов")
    headers = {"Authorization": f"Bearer {token}"}
    mod_token = await _login_moderator(client)
    mod_headers = {"Authorization": f"Bearer {mod_token}"}

    # Create 3 pending ideas
    ideas = []
    for idx in range(3):
        resp = await client.post(
            "/api/ideas",
            data={
                "district_id": "1",
                "category": "improvement",
                "title": f"Тестовая инициатива для проверки статуса #{idx + 1}",
                "description": f"Подробное описание инициативы номер {idx + 1} для проверки защиты от повторной обработки.",
            },
            headers=headers,
        )
        assert resp.status_code == 201, resp.text
        ideas.append(resp.json()["id"])

    idea_pub, idea_rej, idea_mrg = ideas

    # 1. Publish idea_pub with survey -> 200; repeat publish / reject / merge -> 409
    pub1 = await client.post(
        f"/api/moderator/ideas/{idea_pub}/publish",
        json={"create_survey": True},
        headers=mod_headers,
    )
    assert pub1.status_code == 200, pub1.text

    pub2 = await client.post(
        f"/api/moderator/ideas/{idea_pub}/publish",
        json={"create_survey": True},
        headers=mod_headers,
    )
    assert pub2.status_code == 409, pub2.text

    rej_after_pub = await client.post(
        f"/api/moderator/ideas/{idea_pub}/reject",
        json={"reason": "Повторный тест отклонения"},
        headers=mod_headers,
    )
    assert rej_after_pub.status_code == 409, rej_after_pub.text

    mrg_after_pub = await client.post(
        f"/api/moderator/ideas/{idea_pub}/merge",
        json={"target_idea_id": 1},
        headers=mod_headers,
    )
    assert mrg_after_pub.status_code == 409, mrg_after_pub.text

    async with test_session_factory() as db:
        surveys_cnt = (
            await db.execute(select(func.count(Survey.id)).where(Survey.idea_id == idea_pub))
        ).scalar_one()
        assert surveys_cnt == 1
        point_events_cnt = (
            await db.execute(
                select(func.count(PointEvent.id)).where(
                    PointEvent.user_id == user["id"],
                    PointEvent.event_type == "idea_approved",
                    PointEvent.entity_id == idea_pub,
                )
            )
        ).scalar_one()
        assert point_events_cnt == 1
        u = (await db.execute(select(User).where(User.id == user["id"]))).scalar_one()
        assert u.points == 10

    # 2. Reject idea_rej -> 200; repeat reject / publish / merge -> 409
    rej1 = await client.post(
        f"/api/moderator/ideas/{idea_rej}/reject",
        json={"reason": "Не относится к полномочиям"},
        headers=mod_headers,
    )
    assert rej1.status_code == 200, rej1.text
    assert (
        await client.post(
            f"/api/moderator/ideas/{idea_rej}/reject",
            json={"reason": "Повтор"},
            headers=mod_headers,
        )
    ).status_code == 409
    assert (
        await client.post(
            f"/api/moderator/ideas/{idea_rej}/publish",
            json={"create_survey": False},
            headers=mod_headers,
        )
    ).status_code == 409
    assert (
        await client.post(
            f"/api/moderator/ideas/{idea_rej}/merge",
            json={"target_idea_id": 1},
            headers=mod_headers,
        )
    ).status_code == 409

    # 3. Merge idea_mrg -> 200; repeat merge / publish / reject -> 409
    mrg1 = await client.post(
        f"/api/moderator/ideas/{idea_mrg}/merge",
        json={"target_idea_id": 1},
        headers=mod_headers,
    )
    assert mrg1.status_code == 200, mrg1.text
    assert (
        await client.post(
            f"/api/moderator/ideas/{idea_mrg}/merge",
            json={"target_idea_id": 1},
            headers=mod_headers,
        )
    ).status_code == 409
    assert (
        await client.post(
            f"/api/moderator/ideas/{idea_mrg}/publish",
            json={"create_survey": False},
            headers=mod_headers,
        )
    ).status_code == 409
    assert (
        await client.post(
            f"/api/moderator/ideas/{idea_mrg}/reject",
            json={"reason": "Повтор"},
            headers=mod_headers,
        )
    ).status_code == 409


@pytest.mark.asyncio
async def test_resident_create_idea_hides_moderation_report_and_author_fields(client):
    token, user = await _login_sms(client, "+79143330002", "Сардана Скрытая")
    headers = {"Authorization": f"Bearer {token}"}
    mod_token = await _login_moderator(client)
    mod_headers = {"Authorization": f"Bearer {mod_token}"}

    resp = await client.post(
        "/api/ideas",
        data={
            "district_id": "2",
            "category": "roads",
            "title": "Ремонт пешеходного перехода на улице Ойунского",
            "description": "Необходимо обновить зебру и установить дополнительный светильник перед школой.",
        },
        headers=headers,
    )
    assert resp.status_code == 201, resp.text
    body = resp.json()
    assert body["moderation_report"] is None
    assert body["author_user_id"] is None
    assert body["author_name"] is None
    assert body["author_masked_phone"] is None

    # Author reading own pending idea does NOT see moderation_report or author_masked_phone
    detail_citizen = await client.get(f"/api/ideas/{body['id']}", headers=headers)
    assert detail_citizen.status_code == 200
    assert detail_citizen.json()["moderation_report"] is None
    assert detail_citizen.json()["author_masked_phone"] is None

    # Moderator sees moderation_report and author metadata
    pending = await client.get("/api/moderator/ideas/pending", headers=mod_headers)
    assert pending.status_code == 200
    item = next(i for i in pending.json() if i["id"] == body["id"])
    assert item["moderation_report"] is not None
    assert item["author_user_id"] == user["id"]
    assert item["author_name"] == "Сардана Скрытая"
    assert item["author_masked_phone"] == user["masked_phone"]


@pytest.mark.asyncio
async def test_nsfw_photo_blocks_publish_until_deleted_or_overridden(client):
    token, _ = await _login_sms(client, "+79143330003", "Нюргун Фото")
    headers = {"Authorization": f"Bearer {token}"}
    mod_token = await _login_moderator(client)
    mod_headers = {"Authorization": f"Bearer {mod_token}"}

    clean_bytes = _make_jpeg_bytes((10, 100, 50))
    nsfw_bytes = _make_jpeg_bytes((200, 20, 20))

    # Case A: Idea with clean + NSFW photo -> publish blocked (400) -> delete NSFW photo -> publish succeeds (200)
    r1 = await client.post(
        "/api/ideas",
        data={
            "district_id": "3",
            "category": "improvement",
            "title": "Обновление сквера и скамеек возле библиотеки",
            "description": "Прикрепляю фотографии текущего состояния территории и дорожек.",
        },
        files=[
            ("photos", ("clean_yard.jpg", clean_bytes, "image/jpeg")),
            ("photos", ("nsfw_test.jpg", nsfw_bytes, "image/jpeg")),
        ],
        headers=headers,
    )
    assert r1.status_code == 201, r1.text
    idea1_id = r1.json()["id"]
    photos = r1.json()["photos"]
    assert len(photos) == 2
    nsfw_photo = next(p for p in photos if p["nsfw_flagged"] is True)
    nsfw_file_path = Path(settings.upload_dir) / Path(nsfw_photo["url"]).name
    assert nsfw_file_path.exists()

    pub_blocked = await client.post(
        f"/api/moderator/ideas/{idea1_id}/publish",
        json={"create_survey": False},
        headers=mod_headers,
    )
    assert pub_blocked.status_code == 400, pub_blocked.text

    # Delete non-existent photo -> 404
    del_missing = await client.delete(
        f"/api/moderator/ideas/{idea1_id}/photos/999999",
        headers=mod_headers,
    )
    assert del_missing.status_code == 404

    # Delete NSFW photo -> 200, file deleted, report recalculated
    del_resp = await client.delete(
        f"/api/moderator/ideas/{idea1_id}/photos/{nsfw_photo['id']}",
        headers=mod_headers,
    )
    assert del_resp.status_code == 200, del_resp.text
    updated_idea = del_resp.json()
    assert len(updated_idea["photos"]) == 1
    assert not nsfw_file_path.exists()
    assert updated_idea["moderation_report"]["layer2"]["is_nsfw_flagged"] is False
    assert updated_idea["moderation_report"]["layer2"]["photos_checked"] == 1
    assert updated_idea["moderation_report"]["layer3"]["verdict"] != "reject"

    # Now publish succeeds without override
    pub_ok = await client.post(
        f"/api/moderator/ideas/{idea1_id}/publish",
        json={"create_survey": False},
        headers=mod_headers,
    )
    assert pub_ok.status_code == 200, pub_ok.text

    # Deleting remaining photo on already published idea -> 409
    remaining_photo_id = updated_idea["photos"][0]["id"]
    del_after_pub = await client.delete(
        f"/api/moderator/ideas/{idea1_id}/photos/{remaining_photo_id}",
        headers=mod_headers,
    )
    assert del_after_pub.status_code == 409

    # Case B: Idea with NSFW photo + confirm_nsfw_override=True -> 200
    r2 = await client.post(
        "/api/ideas",
        data={
            "district_id": "3",
            "category": "improvement",
            "title": "Ложное срабатывание фильтра на фото уличной клумбы",
            "description": "Полевые цветы на солнечной стороне двора нуждаются в ограждении.",
        },
        files=[("photos", ("nsfw_false_positive.jpg", nsfw_bytes, "image/jpeg"))],
        headers=headers,
    )
    assert r2.status_code == 201, r2.text
    idea2_id = r2.json()["id"]

    pub_override = await client.post(
        f"/api/moderator/ideas/{idea2_id}/publish",
        json={"create_survey": False, "confirm_nsfw_override": True},
        headers=mod_headers,
    )
    assert pub_override.status_code == 200, pub_override.text


@pytest.mark.asyncio
async def test_recheck_updates_report_and_returns_author_metadata(client, monkeypatch):
    token, user = await _login_sms(client, "+79143330004", "Туяра Перепроверка")
    headers = {"Authorization": f"Bearer {token}"}
    mod_token = await _login_moderator(client)
    mod_headers = {"Authorization": f"Bearer {mod_token}"}

    # Submit while local_only=True
    r = await client.post(
        "/api/ideas",
        data={
            "district_id": "4",
            "category": "safety",
            "title": "Установить камеру наблюдения на тёплой остановке",
            "description": "На остановке возле сквера часто портят лавочки и информационные стенды.",
        },
        headers=headers,
    )
    assert r.status_code == 201, r.text
    idea_id = r.json()["id"]

    # Switch to external_cloud with mocked LLM
    monkeypatch.setattr(settings, "llm_api_key", "test-cloud-key")
    captured_prompts: list[str] = []

    class FakeResp:
        def raise_for_status(self):
            return None

        def json(self):
            return {
                "choices": [
                    {
                        "message": {
                            "content": (
                                '{"suggested_category":"safety","summary":"Инициатива по установке камеры. Повысит безопасность.",'
                                '"verdict":"approve","reason":"Конструктивная городская инициатива.","survey_draft":{"question":"Нужна ли камера?",'
                                '"question_sah":"Камера наада дуо?","options":["Да","Нет"],"options_sah":["Ээх","Суох"]}}'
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

        async def post(self, url, *args, **kwargs):
            msgs = kwargs.get("json", {}).get("messages", [])
            if msgs:
                captured_prompts.append(msgs[0]["content"])
            return FakeResp()

    monkeypatch.setattr(httpx, "AsyncClient", FakeClient)
    tog = await client.put("/api/moderator/ai-settings", json={"local_only": False}, headers=mod_headers)
    assert tog.status_code == 200

    recheck = await client.post(f"/api/moderator/ideas/{idea_id}/recheck", headers=mod_headers)
    assert recheck.status_code == 200, recheck.text
    data = recheck.json()
    assert data["author_user_id"] == user["id"]
    assert data["author_name"] == "Туяра Перепроверка"
    assert data["author_masked_phone"] == user["masked_phone"]
    assert data["moderation_report"]["layer3"]["mode"] == "external_cloud"
    assert data["moderation_report"]["layer3"]["external_used"] is True
    assert captured_prompts and "Окружной администрации г. Якутска" in captured_prompts[0]

    # Publish idea, then recheck must fail with 409
    pub = await client.post(
        f"/api/moderator/ideas/{idea_id}/publish",
        json={"create_survey": False},
        headers=mod_headers,
    )
    assert pub.status_code == 200
    recheck_after_pub = await client.post(f"/api/moderator/ideas/{idea_id}/recheck", headers=mod_headers)
    assert recheck_after_pub.status_code == 409


@pytest.mark.asyncio
async def test_moderator_can_edit_idea_texts_and_sah_on_publish(client):
    token, _ = await _login_sms(client, "+79143330005", "Эрэл Редактор")
    headers = {"Authorization": f"Bearer {token}"}
    mod_token = await _login_moderator(client)
    mod_headers = {"Authorization": f"Bearer {mod_token}"}

    r = await client.post(
        "/api/ideas",
        data={
            "district_id": "5",
            "category": "roads",
            "title": "Очепятка в заглавии тратуара",
            "description": "Описание с апечаткой которое модератор поправит перед публикацией.",
        },
        headers=headers,
    )
    assert r.status_code == 201, r.text
    idea_id = r.json()["id"]

    pub = await client.post(
        f"/api/moderator/ideas/{idea_id}/publish",
        json={
            "title": "Ремонт тротуара на улице Дзержинского",
            "title_sah": "Дзержинскай уулуссатыгар сатыы суолу өрөмүөннээһин",
            "description": "Отремонтировать пешеходный тротуар и установить бордюры на всём участке.",
            "description_sah": "Сатыы сылдьар суолу уонна бордюрдары бары учаастакка саҥардыы.",
            "create_survey": False,
        },
        headers=mod_headers,
    )
    assert pub.status_code == 200, pub.text
    published = pub.json()
    assert published["title"] == "Ремонт тротуара на улице Дзержинского"
    assert published["title_sah"] == "Дзержинскай уулуссатыгар сатыы суолу өрөмүөннээһин"
    assert published["description"] == "Отремонтировать пешеходный тротуар и установить бордюры на всём участке."
    assert published["description_sah"] == "Сатыы сылдьар суолу уонна бордюрдары бары учаастакка саҥардыы."


@pytest.mark.asyncio
async def test_gibberish_detector_and_cross_district_duplicates(test_session_factory):
    # 1. Gibberish detection in run_layer1_text
    g1 = run_layer1_text("фывапролдж йцукен 12345", min_len=10)
    assert g1["passed"] is False and "gibberish" in g1["flags"]

    g2 = run_layer1_text("бвгджзклмнпрстфхцчшщ", min_len=10)
    assert g2["passed"] is False and "gibberish" in g2["flags"]

    g3 = run_layer1_text("тест тест тест тест тест", min_len=10)
    assert g3["passed"] is False and "gibberish" in g3["flags"]

    g4 = run_layer1_text("1234567890!@#$%^&*()", min_len=10)
    assert g4["passed"] is False and "gibberish" in g4["flags"]

    normal = run_layer1_text("Установить освещение возле детской площадки в 203 микрорайоне", min_len=10)
    assert normal["passed"] is True and normal["flags"] == []

    # local_fallback marks gibberish as verdict="review" with clear reason
    l3_gib = llm_adapter.local_fallback(
        "фывапролдж",
        "йцукенгшщз 12345",
        "improvement",
        g1,
        {"is_toxic": False, "is_nsfw_flagged": False},
        [],
    )
    assert l3_gib["verdict"] == "review"
    assert "символ" in l3_gib["reason"].lower() or "повтор" in l3_gib["reason"].lower()

    # 2. Cross-district duplicate detection
    async with test_session_factory() as db:
        seed_idea = Idea(
            author_phone="79140000099",
            district_id=1,
            category="improvement",
            title="Обустройство современной детской площадки около школы 17",
            description="Предлагаем установить безопасное покрытие и качели для детей во дворе школы 17.",
            status="published",
        )
        db.add(seed_idea)
        await db.commit()
        await db.refresh(seed_idea)

        dups = await find_duplicate_ideas(
            db,
            district_id=2,
            title="Обустройство современной детской площадки возле школы 17",
            description="Предлагаем установить безопасное покрытие и качели для детей рядом со школой 17.",
        )
        cross = [d for d in dups if d["idea_id"] == seed_idea.id]
        assert len(cross) == 1
        assert cross[0]["other_district"] is True
        assert cross[0]["district_label"]
        assert "text_other_district" in cross[0]["match_reasons"]
        assert cross[0]["similarity"] >= 0.55


@pytest.mark.asyncio
async def test_comments_anti_flood_duplicate_409_and_rate_limit_429(client, test_session_factory):
    token, _ = await _login_sms(client, "+79143330006", "Кэскил Комментатор")
    headers = {"Authorization": f"Bearer {token}"}

    # Duplicate comment within 5 minutes -> 409
    c1 = await client.post(
        "/api/ideas/1/comments",
        json={"body": "Полностью поддерживаю освещение двора!"},
        headers=headers,
    )
    assert c1.status_code == 201, c1.text

    c_dup = await client.post(
        "/api/ideas/1/comments",
        json={"body": "  полностью   поддерживаю освещение двора! "},
        headers=headers,
    )
    assert c_dup.status_code == 409, c_dup.text

    # Older duplicate (>5 min ago) is allowed, and user rate limit (>5 comments/min) triggers 429
    rate_limiter.reset()
    async with test_session_factory() as db:
        old_comment = Comment(
            idea_id=1,
            author_user_id=None,
            author_name="Old",
            body="Старый комментарий для теста",
            status="published",
            created_at=datetime.now(timezone.utc) - timedelta(minutes=6),
        )
        db.add(old_comment)
        await db.commit()

    statuses = []
    for i in range(6):
        resp = await client.post(
            "/api/ideas/1/comments",
            json={"body": f"Уникальный конструктивный комментарий номер {i + 1}"},
            headers=headers,
        )
        statuses.append(resp.status_code)

    assert statuses[:5] == [201, 201, 201, 201, 201]
    assert statuses[5] == 429


@pytest.mark.asyncio
async def test_geo_duplicate_filters_low_text_similarity_and_sorts_by_similarity(test_session_factory):
    async with test_session_factory() as db:
        unrelated = Idea(
            author_phone="79140000101",
            district_id=1,
            category="housing",
            title="Заменить теплотрассу во дворе",
            description="Необходимо заменить старые трубы теплотрассы у дома номер пять.",
            latitude=62.0118,
            longitude=129.7082,
            status="published",
        )
        moderate_dup = Idea(
            author_phone="79140000102",
            district_id=1,
            category="housing",
            title="Ремонт двора у дома на Автодорожной",
            description="Между домами вечером очень темно и не хватает фонарей.",
            latitude=62.0122,
            longitude=129.7082,
            status="published",
        )
        close_dup = Idea(
            author_phone="79140000103",
            district_id=1,
            category="housing",
            title="Освещение во дворе дома 12 по улице Автодорожная",
            description="Во дворе дома 12 темно вечером, просим поставить светодиодные фонари на опоры.",
            latitude=62.0118,
            longitude=129.7082,
            status="published",
        )
        db.add_all([unrelated, moderate_dup, close_dup])
        await db.commit()
        await db.refresh(unrelated)
        await db.refresh(moderate_dup)
        await db.refresh(close_dup)

        # 1. Unrelated idea at the exact same default district center (0 m) with 2%-6% similarity is NOT a duplicate
        cucumber_dups = await find_duplicate_ideas(
            db,
            district_id=1,
            title="Продам огуры",
            description="Свежие домашние огурцы недорого в любое время",
            latitude=62.0118,
            longitude=129.7082,
        )
        assert cucumber_dups == []

        # 2. Real geo/text duplicates (>= 20% similarity) ARE found and sorted by descending similarity
        lighting_dups = await find_duplicate_ideas(
            db,
            district_id=1,
            title="Освещение во дворе дома 12 на ул Автодорожная",
            description="Во дворе дома 12 очень темно вечером, нужны светодиодные фонари на опоры",
            latitude=62.0118,
            longitude=129.7082,
        )
        dup_ids = [d["idea_id"] for d in lighting_dups]
        assert unrelated.id not in dup_ids
        assert close_dup.id in dup_ids
        assert moderate_dup.id in dup_ids
        sims = [d["similarity"] for d in lighting_dups]
        assert sims == sorted(sims, reverse=True)
        assert dup_ids.index(close_dup.id) < dup_ids.index(moderate_dup.id)
        mod_hit = next(d for d in lighting_dups if d["idea_id"] == moderate_dup.id)
        assert mod_hit["similarity"] >= 0.20
        assert "geo_300m" in mod_hit["match_reasons"]
