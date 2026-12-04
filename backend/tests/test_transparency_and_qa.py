import asyncio
import csv
import io
import re
from pathlib import Path

import httpx
import openpyxl
import pytest
from alembic import command
from sqlalchemy import func, select, text

from app.config import settings
from app.db import _make_alembic_config, make_engine
from app.models import District, Idea, Survey, SystemSetting, User, Vote, VoteAuditAttempt
from app.rate_limit import rate_limiter

RECEIPT_RE = re.compile(r"^YKT-\d{2,}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$")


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


async def _login_esia_direct(client, phone: str, esia_oid: str, full_name: str = "Тест ЕСИА") -> tuple[str, dict]:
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
async def test_alembic_0003_roundtrip_and_backfill(tmp_path: Path):
    db_file = tmp_path / "roundtrip_0003.db"
    db_url = f"sqlite+aiosqlite:///{db_file.as_posix()}"
    eng = make_engine(db_url)
    cfg = _make_alembic_config(db_url)

    try:
        async with eng.begin() as conn:
            await conn.run_sync(
                lambda sc: (
                    cfg.attributes.__setitem__("connection", sc),
                    command.upgrade(cfg, "0002_user_blocking_and_idea_decisions"),
                )
            )

        # Insert legacy vote at revision 0002 without receipt_code
        async with eng.begin() as conn:
            await conn.execute(
                text("INSERT INTO districts (id, slug, label, label_sah) VALUES (1, 'd1', 'Округ 1', 'Уокурук 1')")
            )
            await conn.execute(
                text(
                    "INSERT INTO users (id, full_name, phone_normalized, masked_phone, auth_method, points, is_moderator, is_blocked, created_at) "
                    "VALUES (1, 'Тест', '79141110001', '+7 914 ***-**-01', 'sms', 0, 0, 0, '2026-12-01T00:00:00Z')"
                )
            )
            await conn.execute(
                text(
                    "INSERT INTO surveys (id, category, question, description, is_protected, status, starts_at, ends_at, created_at) "
                    "VALUES (1, 'roads', 'Вопрос', 'Описание', 1, 'active', '2026-12-01T00:00:00Z', '2026-12-10T00:00:00Z', '2026-12-01T00:00:00Z')"
                )
            )
            await conn.execute(text("INSERT INTO survey_options (id, survey_id, text) VALUES (1, 1, 'Да')"))
            await conn.execute(
                text(
                    "INSERT INTO votes (id, survey_id, option_id, user_id, phone_normalized, masked_phone, created_at) "
                    "VALUES (1, 1, 1, 1, '79141110001', '+7 914 ***-**-01', '2026-12-01T00:00:00Z')"
                )
            )

        # Upgrade 0002 -> 0003: backfill + system_settings
        async with eng.begin() as conn:
            await conn.run_sync(
                lambda sc: (
                    cfg.attributes.__setitem__("connection", sc),
                    command.upgrade(cfg, "head"),
                )
            )

        async with eng.begin() as conn:
            vote_row = (await conn.execute(text("SELECT receipt_code, district_id FROM votes WHERE id = 1"))).first()
            assert vote_row is not None
            assert RECEIPT_RE.match(vote_row.receipt_code)
            assert vote_row.district_id is None
            ai_val = (
                await conn.execute(text("SELECT value FROM system_settings WHERE key = 'ai_local_only'"))
            ).scalar_one()
            assert ai_val == "true"

        # Downgrade 0003 -> 0002 and re-upgrade 0002 -> 0003
        async with eng.begin() as conn:
            await conn.run_sync(
                lambda sc: (
                    cfg.attributes.__setitem__("connection", sc),
                    command.downgrade(cfg, "0002_user_blocking_and_idea_decisions"),
                )
            )
        async with eng.begin() as conn:
            await conn.run_sync(
                lambda sc: (
                    cfg.attributes.__setitem__("connection", sc),
                    command.upgrade(cfg, "head"),
                )
            )
    finally:
        await eng.dispose()


@pytest.mark.asyncio
async def test_vote_receipt_cabinet_and_moderator_audit_trace_152fz(client):
    token, user = await _login_sms(client, "+79145550101", "Айыына Протопопова")
    headers = {"Authorization": f"Bearer {token}"}
    assert user["district_id"] is None

    # Save resident district on server
    bad_d = await client.patch("/api/auth/me/district", json={"district_id": 999}, headers=headers)
    assert bad_d.status_code == 404

    set_d = await client.patch("/api/auth/me/district", json={"district_id": 3}, headers=headers)
    assert set_d.status_code == 200, set_d.text
    assert set_d.json()["district_id"] == 3
    assert set_d.json()["district_label"] == "Губинский округ"
    assert set_d.json()["district_label_sah"]

    # Cast vote on Survey #2
    survey2 = (await client.get("/api/surveys/2")).json()
    opt_id = survey2["options"][0]["id"]
    vote_resp = await client.post(
        "/api/surveys/2/vote",
        json={"option_id": opt_id},
        headers=headers,
    )
    assert vote_resp.status_code == 200, vote_resp.text
    vdata = vote_resp.json()
    receipt = vdata["receipt_code"]
    assert RECEIPT_RE.match(receipt)
    assert receipt.startswith("YKT-02-")
    assert vdata["voted_at"]
    assert vdata["district_id"] == 3
    assert vdata["district_label"] == "Губинский округ"
    assert vdata["district_label_sah"]

    # Cabinet my_votes contains receipt_code and district
    cab = (await client.get("/api/cabinet", headers=headers)).json()
    assert len(cab["my_votes"]) == 1
    mv = cab["my_votes"][0]
    assert mv["receipt_code"] == receipt
    assert mv["district_id"] == 3
    assert mv["district_label"] == "Губинский округ"

    # Duplicate vote attempt via ESIA with same phone -> 409 and linked in audit
    esia_tok, _ = await _login_esia_direct(client, "+79145550101", "urn:esia:sbj_id:7770101", "Айыына")
    dup_resp = await client.post(
        "/api/surveys/2/vote",
        json={"option_id": opt_id},
        headers={"Authorization": f"Bearer {esia_tok}"},
    )
    assert dup_resp.status_code == 409

    # Public/resident receipt lookup MUST NOT be accessible
    assert (await client.get(f"/api/moderator/audit/receipt/{receipt}")).status_code == 401
    assert (await client.get(f"/api/moderator/audit/receipt/{receipt}", headers=headers)).status_code == 403
    assert (await client.get(f"/api/receipts/{receipt}")).status_code == 404

    # Moderator audit search ?q= (case-insensitive partial match)
    mod_token = await _login_moderator(client)
    mod_headers = {"Authorization": f"Bearer {mod_token}"}
    partial = receipt.split("-")[-1][:4].lower()
    audit_q = await client.get(f"/api/moderator/audit/2?q={partial}", headers=mod_headers)
    assert audit_q.status_code == 200, audit_q.text
    adata = audit_q.json()
    assert len(adata["votes"]) == 1
    vrow = adata["votes"][0]
    assert vrow["receipt_code"] == receipt
    assert vrow["auth_method"] in ("sms", "esia")
    assert vrow["district_label"] == "Губинский округ"

    # Moderator trace by receipt code (normalized strip+upper, no option_id/option_text!)
    trace = await client.get(f"/api/moderator/audit/receipt/{receipt.lower()}", headers=mod_headers)
    assert trace.status_code == 200, trace.text
    tdata = trace.json()
    assert tdata["receipt_code"] == receipt
    assert tdata["survey_id"] == 2
    assert tdata["district_id"] == 3
    assert tdata["district_label"] == "Губинский округ"
    assert "option_id" not in tdata
    assert "option_text" not in tdata
    assert "79145550101" not in trace.text
    assert "urn:esia:sbj_id:7770101" not in trace.text
    assert len(tdata["related_attempts"]) == 1
    assert tdata["related_attempts"][0]["reason"] == "duplicate_phone"

    # Unknown receipt code -> 404
    missing = await client.get("/api/moderator/audit/receipt/YKT-02-ZZZZZZ", headers=mod_headers)
    assert missing.status_code == 404


@pytest.mark.asyncio
async def test_survey_protocol_json_and_csv_zero_pii_and_edge_cases(client):
    mod_token = await _login_moderator(client)
    mod_headers = {"Authorization": f"Bearer {mod_token}"}

    # 1. Create empty survey with CSV formula-injection characters and semicolon in option
    create_s = await client.post(
        "/api/moderator/surveys",
        json={
            "question": "=SUM(A1:A2) Тест протокола; с точкой с запятой",
            "options": ["+Вариант; первый", "-Второй @вариант"],
        },
        headers=mod_headers,
    )
    assert create_s.status_code == 201, create_s.text
    empty_id = create_s.json()["id"]

    p_empty = await client.get(f"/api/moderator/surveys/{empty_id}/protocol", headers=mod_headers)
    assert p_empty.status_code == 200, p_empty.text
    pe = p_empty.json()
    assert pe["total_votes"] == 0
    assert pe["blocked_attempts_total"] == 0
    assert all(o["percent"] == 0.0 for o in pe["options"])
    assert len(pe["district_breakdown"]) == 16
    assert sum(d["votes_count"] for d in pe["district_breakdown"]) == 0

    csv_empty = await client.get(f"/api/moderator/surveys/{empty_id}/protocol.csv", headers=mod_headers)
    assert csv_empty.status_code == 200
    assert csv_empty.content.startswith(b"\xef\xbb\xbf")
    text_empty = csv_empty.content.decode("utf-8-sig")
    assert "'=SUM(A1:A2)" in text_empty
    assert "'+Вариант; первый" in text_empty
    assert "'-Второй @вариант" in text_empty

    # 2. Protocol for Survey #1 (4 seeded votes, >= 1 blocked attempt, 0 PII)
    p1 = await client.get("/api/moderator/surveys/1/protocol", headers=mod_headers)
    assert p1.status_code == 200, p1.text
    d1 = p1.json()
    assert d1["total_votes"] == 4
    assert len(d1["district_breakdown"]) == 16
    assert sum(x["votes_count"] for x in d1["district_breakdown"]) == d1["total_votes"]
    assert round(sum(o["percent"] for o in d1["options"]), 1) == 100.0
    assert d1["blocked_attempts_total"] >= 1
    assert "7914" not in p1.text
    assert "***" not in p1.text
    assert "YKT-" not in p1.text

    csv1 = await client.get("/api/moderator/surveys/1/protocol.csv", headers=mod_headers)
    assert csv1.status_code == 200
    assert f"protocol_survey_1.csv" in csv1.headers["content-disposition"]
    assert csv1.content.startswith(b"\xef\xbb\xbf")
    csv1_text = csv1.content.decode("utf-8-sig")
    assert "Активен" in csv1_text
    assert ";active" not in csv1_text
    assert "____" not in csv1_text
    assert "%" in csv1_text
    assert "Округ не указан" in csv1_text
    assert "7914" not in csv1_text
    assert "***" not in csv1_text
    assert "YKT-" not in csv1_text
    rows = list(csv.reader(io.StringIO(csv1_text), delimiter=";"))
    assert len(rows) > 20


@pytest.mark.asyncio
async def test_survey_protocol_xlsx_rbac_formatting_districts_and_zero_pii(client):
    res_token, _ = await _login_sms(client, "+79145550333", "Айыына Протокол")
    res_headers = {"Authorization": f"Bearer {res_token}"}
    mod_token = await _login_moderator(client)
    mod_headers = {"Authorization": f"Bearer {mod_token}"}

    # RBAC: 401 anonymous, 403 resident, 404 unknown survey
    assert (await client.get("/api/moderator/surveys/1/protocol.xlsx")).status_code == 401
    assert (await client.get("/api/moderator/surveys/1/protocol.xlsx", headers=res_headers)).status_code == 403
    assert (await client.get("/api/moderator/surveys/999999/protocol.xlsx", headers=mod_headers)).status_code == 404

    # Survey #1 (active, seeded with realistic Yakutsk districts -> 0 unspecified)
    resp = await client.get("/api/moderator/surveys/1/protocol.xlsx", headers=mod_headers)
    assert resp.status_code == 200
    assert resp.headers["content-type"].startswith(
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )
    assert 'filename="protocol_survey_1.xlsx"' in resp.headers["content-disposition"]

    wb = openpyxl.load_workbook(io.BytesIO(resp.content))
    assert "Протокол" in wb.sheetnames
    ws = wb["Протокол"]

    # Header banner A1:C1
    assert "A1:C1" in {str(rng) for rng in ws.merged_cells.ranges}
    assert "Официальный протокол голосования" in str(ws["A1"].value)
    assert ws["A1"].fill.fgColor.rgb.endswith("1E3A5F")
    assert ws["A1"].font.bold is True
    assert ws["A1"].font.size == 13
    assert ws["A1"].font.color.rgb.endswith("FFFFFF")
    assert ws.row_dimensions[1].height == 30

    # Column widths & print setup
    assert ws.column_dimensions["A"].width == 52
    assert ws.column_dimensions["B"].width == 18
    assert ws.column_dimensions["C"].width == 18
    assert ws.sheet_properties.pageSetUpPr.fitToPage is True
    assert ws.page_setup.fitToWidth == 1
    assert ws.page_setup.fitToHeight == 0

    all_values = [cell.value for row in ws.iter_rows() for cell in row if cell.value is not None]
    all_text = "\n".join(str(v) for v in all_values)

    # Russian status only (never raw active/closed)
    assert "Активен" in all_text
    assert "active" not in all_text.lower()
    assert "closed" not in all_text.lower()

    # Zero PII & no raw underscore crutches
    for forbidden in ("7914", "***", "YKT-", "urn:esia", "Сардана", "Николай", "Айтал", "Туяра", "____"):
        assert forbidden not in all_text, f"Forbidden token {forbidden!r} leaked into protocol.xlsx"
    assert "Сформировано автоматически без персональных данных граждан (152-ФЗ)" in all_text

    # Seeded districts must be live (not 15 zeros / 100% unspecified); unspecified omitted when 0
    assert "Автодорожный округ" in all_text
    assert "Округ не указан" not in all_text

    # Real numeric percentages (0..1 float/int with 0.0% number format) and Итого rows
    pct_cells = [
        cell
        for row in ws.iter_rows()
        for cell in row
        if cell.column == 3
        and isinstance(cell.value, (int, float))
        and not isinstance(cell.value, bool)
        and cell.number_format == "0.0%"
    ]
    assert len(pct_cells) >= 4
    assert any(c.value == pytest.approx(0.75) for c in pct_cells)
    assert any(c.value == pytest.approx(0.25) for c in pct_cells)
    assert any(c.value == pytest.approx(1.0) for c in pct_cells)

    # District rows sorted descending by votes_count
    district_header_row = next(
        r for r in range(1, ws.max_row + 1) if ws.cell(r, 1).value == "Округ"
    )
    district_votes = []
    r_idx = district_header_row + 1
    while r_idx <= ws.max_row and ws.cell(r_idx, 1).value not in (None, "Итого"):
        district_votes.append(int(ws.cell(r_idx, 2).value))
        r_idx += 1
    assert len(district_votes) == 15
    assert district_votes == sorted(district_votes, reverse=True)
    assert district_votes[0] > 0

    # Closed Survey #4 -> status "Завершён"
    resp4 = await client.get("/api/moderator/surveys/4/protocol.xlsx", headers=mod_headers)
    assert resp4.status_code == 200
    wb4 = openpyxl.load_workbook(io.BytesIO(resp4.content))
    ws4 = wb4["Протокол"]
    text4 = "\n".join(str(c.value) for row in ws4.iter_rows() for c in row if c.value is not None)
    assert "Завершён" in text4
    assert "closed" not in text4.lower()

    # Survey #2 with a vote from user without district_id -> "Округ не указан" IS shown (> 0)
    s2 = (await client.get("/api/surveys/2")).json()
    v2 = await client.post(
        "/api/surveys/2/vote",
        json={"option_id": s2["options"][0]["id"]},
        headers=res_headers,
    )
    assert v2.status_code == 200
    resp2 = await client.get("/api/moderator/surveys/2/protocol.xlsx", headers=mod_headers)
    assert resp2.status_code == 200
    wb2 = openpyxl.load_workbook(io.BytesIO(resp2.content))
    ws2 = wb2["Протокол"]
    text2 = "\n".join(str(c.value) for row in ws2.iter_rows() for c in row if c.value is not None)
    assert "Округ не указан" in text2


@pytest.mark.asyncio
async def test_moderator_analytics_and_local_ai_settings_toggle(client, monkeypatch):
    res_token, _ = await _login_sms(client, "+79145550202", "Ньургун Тест")
    res_headers = {"Authorization": f"Bearer {res_token}"}
    mod_token = await _login_moderator(client)
    mod_headers = {"Authorization": f"Bearer {mod_token}"}

    # Resident cannot access analytics or ai-settings
    assert (await client.get("/api/moderator/analytics", headers=res_headers)).status_code == 403
    assert (await client.get("/api/moderator/ai-settings", headers=res_headers)).status_code == 403
    assert (await client.put("/api/moderator/ai-settings", json={"local_only": False}, headers=res_headers)).status_code == 403

    # Default AI setting is local_only=True
    ai_def = await client.get("/api/moderator/ai-settings", headers=mod_headers)
    assert ai_def.status_code == 200, ai_def.text
    assert ai_def.json()["local_only"] is True
    assert ai_def.json()["effective_layer3_mode"] == "local_only"

    # Even with llm_api_key configured, local_only=True MUST NOT call httpx.AsyncClient
    monkeypatch.setattr(settings, "llm_api_key", "fake-key-for-test")
    external_calls = []

    class RecordingResponse:
        def raise_for_status(self):
            return None

        def json(self):
            return {
                "choices": [
                    {
                        "message": {
                            "content": (
                                '{"suggested_category":"roads","summary":"Тестовое резюме от облака. Проверка работы.",'
                                '"verdict":"approve","reason":"Ок","survey_draft":{"question":"Q?","question_sah":"Q?",'
                                '"options":["Да","Нет"],"options_sah":["Ээх","Суох"]}}'
                            )
                        }
                    }
                ]
            }

    class RecordingClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def post(self, url, *args, **kwargs):
            external_calls.append(url)
            return RecordingResponse()

    monkeypatch.setattr(httpx, "AsyncClient", RecordingClient)

    r_local = await client.post(
        "/api/ideas",
        data={
            "district_id": "4",
            "category": "roads",
            "title": "Локальная проверка дороги на Кулаковского",
            "description": "Проверка, что при local_only=True внешний облачный стенд не вызывается.",
        },
        headers=res_headers,
    )
    assert r_local.status_code == 201, r_local.text
    assert r_local.json()["moderation_report"] is None
    assert external_calls == []
    mod_local = (await client.get(f"/api/ideas/{r_local.json()['id']}", headers=mod_headers)).json()
    l3_local = mod_local["moderation_report"]["layer3"]
    assert l3_local["mode"] == "local_only"
    assert l3_local["external_used"] is False
    assert l3_local["engine"] == "local-fallback"
    assert l3_local["ai_draft_unavailable"] is True

    # Toggle local_only -> False -> external cloud is called
    tog_off = await client.put("/api/moderator/ai-settings", json={"local_only": False}, headers=mod_headers)
    assert tog_off.status_code == 200
    assert tog_off.json()["local_only"] is False
    assert tog_off.json()["external_configured"] is True
    assert tog_off.json()["effective_layer3_mode"] == "external_cloud"

    r_cloud = await client.post(
        "/api/ideas",
        data={
            "district_id": "4",
            "category": "roads",
            "title": "Облачная проверка перекрёстка на Ленина",
            "description": "Проверка переключения тумблера в режим внешнего облачного стенда.",
        },
        headers=res_headers,
    )
    assert r_cloud.status_code == 201, r_cloud.text
    assert r_cloud.json()["moderation_report"] is None
    assert len(external_calls) == 1
    mod_cloud = (await client.get(f"/api/ideas/{r_cloud.json()['id']}", headers=mod_headers)).json()
    l3_cloud = mod_cloud["moderation_report"]["layer3"]
    assert l3_cloud["mode"] == "external_cloud"
    assert l3_cloud["external_used"] is True
    assert l3_cloud["ai_draft_unavailable"] is False

    # Toggle back to True
    tog_on = await client.put("/api/moderator/ai-settings", json={"local_only": True}, headers=mod_headers)
    assert tog_on.status_code == 200
    assert tog_on.json()["local_only"] is True

    # Analytics endpoint
    an = await client.get("/api/moderator/analytics", headers=mod_headers)
    assert an.status_code == 200, an.text
    an_data = an.json()
    assert an_data["total_ideas"] >= 20
    assert an_data["total_votes"] == 10
    assert an_data["total_surveys"] == 5
    assert len(an_data["by_district"]) == 15
    assert len(an_data["by_category"]) == 12
    assert sum(c["ideas_count"] for c in an_data["by_category"]) == an_data["total_ideas"]
    funnel = an_data["moderation_funnel"]
    for key in (
        "clean_approved",
        "flagged_by_local_ai",
        "flagged_toxicity",
        "flagged_nsfw",
        "flagged_duplicates",
        "flagged_rules",
        "rejected_by_moderator",
        "merged_by_moderator",
        "pending_moderation",
    ):
        assert key in funnel and isinstance(funnel[key], int)


@pytest.mark.asyncio
async def test_concurrent_vote_race_and_bench_cleanup(client, test_session_factory, monkeypatch):
    mod_token = await _login_moderator(client)
    mod_headers = {"Authorization": f"Bearer {mod_token}"}

    # Create isolated [BENCH] survey and [BENCH] idea
    s_resp = await client.post(
        "/api/moderator/surveys",
        json={"question": "[BENCH] Гонка параллельных голосов", "options": ["За", "Против"]},
        headers=mod_headers,
    )
    assert s_resp.status_code == 201, s_resp.text
    bench_survey_id = s_resp.json()["id"]
    opt_id = s_resp.json()["options"][0]["id"]

    u_token, u_data = await _login_sms(client, "+79999990001", "Бенч Житель")
    u_headers = {"Authorization": f"Bearer {u_token}"}
    i_resp = await client.post(
        "/api/ideas",
        data={
            "district_id": "1",
            "category": "roads",
            "title": "[BENCH] Тестовая инициатива для уборки",
            "description": "Эта тестовая заявка должна быть удалена после завершения бенчмарка.",
        },
        headers=u_headers,
    )
    assert i_resp.status_code == 201, i_resp.text
    bench_idea_id = i_resp.json()["id"]

    # Bypass vote per-min rate limit to force all 10 parallel requests down to DB race guard
    monkeypatch.setattr(settings, "rate_limit_vote_user_per_min", 100)
    monkeypatch.setattr(settings, "rate_limit_ip_per_min", 100)
    rate_limiter.reset()

    results = await asyncio.gather(
        *[
            client.post(
                f"/api/surveys/{bench_survey_id}/vote",
                json={"option_id": opt_id},
                headers=u_headers,
            )
            for _ in range(10)
        ]
    )
    statuses = [r.status_code for r in results]
    assert statuses.count(200) == 1, statuses
    assert statuses.count(409) == 9, statuses

    audit = (await client.get(f"/api/moderator/audit/{bench_survey_id}", headers=mod_headers)).json()
    assert audit["total_votes"] == 1
    assert audit["unique_in_db"] == 1
    assert audit["blocked_attempts"] == 9

    # Cleanup MUST protect Survey #1 and delete only [BENCH] items + 7999999... users
    cleanup = await client.post(
        "/api/moderator/bench/cleanup",
        json={
            "survey_ids": [1, bench_survey_id],
            "idea_ids": [1, bench_idea_id],
            "test_phones": ["+79141110001", "+79999990001"],
        },
        headers=mod_headers,
    )
    assert cleanup.status_code == 200, cleanup.text
    cdata = cleanup.json()
    assert cdata["deleted_surveys"] == 1
    assert cdata["deleted_ideas"] == 1
    assert cdata["deleted_users"] == 1

    # Verify Survey #1 and real citizen +79141110001 are untouched
    s1 = await client.get("/api/surveys/1")
    assert s1.status_code == 200
    assert s1.json()["total_votes"] == 4
    async with test_session_factory() as db:
        assert (await db.execute(select(Survey).where(Survey.id == bench_survey_id))).scalar_one_or_none() is None
        assert (await db.execute(select(Idea).where(Idea.id == bench_idea_id))).scalar_one_or_none() is None
        assert (await db.execute(select(User).where(User.id == u_data["id"]))).scalar_one_or_none() is None
        assert (await db.execute(select(Idea).where(Idea.id == 1))).scalar_one_or_none() is not None
