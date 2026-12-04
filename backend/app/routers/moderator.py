import csv
import io
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Literal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Body, Depends, HTTPException, Query, Response, status
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from sqlalchemy import delete, func, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.config import settings
from app.db import get_db
from app.llm_adapter import CANONICAL_CATEGORIES, CATEGORY_LABELS, llm_adapter, normalize_category
from app.models import (
    Comment,
    District,
    Idea,
    IdeaPhoto,
    IdeaSupport,
    PointEvent,
    Survey,
    SurveyOption,
    SystemSetting,
    User,
    Vote,
    VoteAuditAttempt,
)
from app.moderation import compute_is_quarantined, get_ai_local_only, moderate_idea, run_layer1_text
from app.points import award_points
from app.routers.public import PUBLIC_IDEA_STATUSES, build_idea_out, build_survey_out, compute_percents
from app.schemas import (
    AiSettingsIn,
    AiSettingsOut,
    AnalyticsCategoryRow,
    AnalyticsDistrictRow,
    AuditAttemptRow,
    AuditVoteRow,
    BenchCleanupIn,
    BenchCleanupOut,
    CommentOut,
    IdeaOut,
    ModerationFunnelOut,
    ModeratorAnalyticsOut,
    ModeratorCommentActionIn,
    ModeratorMergeIn,
    ModeratorMergeOut,
    ModeratorPublishIn,
    ModeratorPurgeOut,
    ModeratorRejectIn,
    ModeratorUserBlockIn,
    ModeratorUserOut,
    OfficialReplyIn,
    ProtocolBlockedReasonRow,
    ProtocolDistrictRow,
    ReceiptTraceOut,
    SurveyAuditOut,
    SurveyCreateIn,
    SurveyOptionOut,
    SurveyOut,
    SurveyProtocolOut,
    SurveyUpdateIn,
)
from app.security import get_current_moderator, normalize_phone

router = APIRouter(
    prefix="/api/moderator",
    tags=["moderator"],
    dependencies=[Depends(get_current_moderator)],
)

PROTECTED_SURVEY_ID = 1
YAKUTSK_TZ = ZoneInfo("Asia/Yakutsk")
BLOCKED_REASON_LABELS: dict[str, str] = {
    "duplicate_phone": "Повтор по номеру телефона",
    "duplicate_esia_oid": "Повтор по идентификатору ЕСИА",
}


def _resolve_auth_method(user_auth_method: str | None, esia_oid: str | None) -> str:
    return user_auth_method or ("esia" if esia_oid else "sms")


def _csv_safe(value: Any) -> str:
    text_val = str(value if value is not None else "")
    if text_val and text_val[0] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + text_val
    return text_val


def _fmt_ykt(dt: datetime) -> str:
    aware = dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)
    return aware.astimezone(YAKUTSK_TZ).strftime("%d.%m.%Y %H:%M (UTC+9)")


def _protocol_status_ru(status_val: str) -> str:
    return "Активен" if status_val == "active" else "Завершён"


_XLSX_THIN = Side(style="thin", color="CBD5E1")
_XLSX_SIGN_LINE = Side(style="thin", color="1E3A5F")
_XLSX_BORDER = Border(left=_XLSX_THIN, right=_XLSX_THIN, top=_XLSX_THIN, bottom=_XLSX_THIN)
_XLSX_BANNER_FILL = PatternFill("solid", fgColor="1E3A5F")
_XLSX_SECTION_FILL = PatternFill("solid", fgColor="EFF4F9")
_XLSX_HEADER_FILL = PatternFill("solid", fgColor="D9E4F0")
_XLSX_TOTAL_FILL = PatternFill("solid", fgColor="F1F5F9")
_XLSX_BANNER_FONT = Font(name="Calibri", size=13, bold=True, color="FFFFFF")
_XLSX_SECTION_FONT = Font(name="Calibri", size=11, bold=True, color="1E3A5F")
_XLSX_HEADER_FONT = Font(name="Calibri", size=10, bold=True, color="1E3A5F")
_XLSX_LABEL_FONT = Font(name="Calibri", size=10, bold=True, color="1E293B")
_XLSX_BODY_FONT = Font(name="Calibri", size=10, bold=False, color="0F172A")
_XLSX_TOTAL_FONT = Font(name="Calibri", size=10, bold=True, color="0F172A")
_XLSX_MUTED_FONT = Font(name="Calibri", size=9, italic=True, color="475569")
_XLSX_ALIGN_LEFT = Alignment(horizontal="left", vertical="center", wrap_text=True)
_XLSX_ALIGN_RIGHT = Alignment(horizontal="right", vertical="center")
_XLSX_ALIGN_CENTER = Alignment(horizontal="center", vertical="center")


def _xlsx_row_height(text_val: str, chars_per_line: int = 46, min_height: int = 20) -> int:
    lines = max(1, (len(text_val) + chars_per_line - 1) // chars_per_line)
    return max(min_height, lines * 15 + 6)


def _write_xlsx_section_title(ws: Any, row: int, title: str, end_col: int = 3) -> int:
    ws.merge_cells(start_row=row, start_column=1, end_row=row, end_column=end_col)
    for col in range(1, end_col + 1):
        cell = ws.cell(row=row, column=col)
        cell.fill = _XLSX_SECTION_FILL
        cell.border = _XLSX_BORDER
    head = ws.cell(row=row, column=1, value=title)
    head.font = _XLSX_SECTION_FONT
    head.alignment = _XLSX_ALIGN_LEFT
    ws.row_dimensions[row].height = 22
    return row + 1


def _write_xlsx_pct_block(
    ws: Any,
    row: int,
    section_title: str,
    col1_title: str,
    rows_data: list[tuple[str, int, float]],
    total_votes: int,
) -> int:
    row = _write_xlsx_section_title(ws, row, section_title, end_col=3)
    for col, title, align in (
        (1, col1_title, _XLSX_ALIGN_LEFT),
        (2, "Голосов", _XLSX_ALIGN_RIGHT),
        (3, "Доля", _XLSX_ALIGN_RIGHT),
    ):
        c = ws.cell(row=row, column=col, value=title)
        c.fill = _XLSX_HEADER_FILL
        c.font = _XLSX_HEADER_FONT
        c.border = _XLSX_BORDER
        c.alignment = align
    ws.row_dimensions[row].height = 20
    row += 1

    for label, cnt, pct in rows_data:
        safe_label = _csv_safe(label)
        c1 = ws.cell(row=row, column=1, value=safe_label)
        c1.font = _XLSX_BODY_FONT
        c1.alignment = _XLSX_ALIGN_LEFT
        c1.border = _XLSX_BORDER

        c2 = ws.cell(row=row, column=2, value=int(cnt))
        c2.font = _XLSX_BODY_FONT
        c2.alignment = _XLSX_ALIGN_RIGHT
        c2.number_format = "#,##0"
        c2.border = _XLSX_BORDER

        c3 = ws.cell(row=row, column=3, value=round(float(pct) / 100.0, 6))
        c3.font = _XLSX_BODY_FONT
        c3.alignment = _XLSX_ALIGN_RIGHT
        c3.number_format = "0.0%"
        c3.border = _XLSX_BORDER

        ws.row_dimensions[row].height = _xlsx_row_height(safe_label)
        row += 1

    for col, val, fmt, align in (
        (1, "Итого", None, _XLSX_ALIGN_LEFT),
        (2, int(total_votes), "#,##0", _XLSX_ALIGN_RIGHT),
        (3, 1.0 if total_votes > 0 else 0.0, "0.0%", _XLSX_ALIGN_RIGHT),
    ):
        c = ws.cell(row=row, column=col, value=val)
        c.fill = _XLSX_TOTAL_FILL
        c.font = _XLSX_TOTAL_FONT
        c.alignment = align
        c.border = _XLSX_BORDER
        if fmt:
            c.number_format = fmt
    ws.row_dimensions[row].height = 21
    return row + 2


def _build_protocol_xlsx(proto: SurveyProtocolOut) -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = "Протокол"

    # Branded header A1:C1
    ws.merge_cells("A1:C1")
    for col in range(1, 4):
        ws.cell(row=1, column=col).fill = _XLSX_BANNER_FILL
    banner = ws.cell(
        row=1,
        column=1,
        value="Официальный протокол голосования — Окружная администрация г. Якутска",
    )
    banner.font = _XLSX_BANNER_FONT
    banner.alignment = _XLSX_ALIGN_LEFT
    ws.row_dimensions[1].height = 30
    ws.row_dimensions[2].height = 8

    # Block 1: Survey metadata
    row = _write_xlsx_section_title(ws, 3, "Сведения об опросе", end_col=3)
    meta_rows: list[tuple[str, Any, bool]] = [
        ("Номер опроса", int(proto.survey_id), True),
        ("Вопрос опроса", _csv_safe(proto.question), False),
        ("Статус", _protocol_status_ru(proto.status), False),
        ("Период", f"{_fmt_ykt(proto.starts_at)} — {_fmt_ykt(proto.ends_at)}", False),
        ("Дата формирования", _fmt_ykt(proto.generated_at), False),
        ("Всего учтённых голосов", int(proto.total_votes), True),
        ("Уникальных участников", int(proto.unique_voters), True),
        ("Отбито попыток накрутки", int(proto.blocked_attempts_total), True),
    ]
    for label, val, is_int in meta_rows:
        ws.merge_cells(start_row=row, start_column=2, end_row=row, end_column=3)
        c_lbl = ws.cell(row=row, column=1, value=label)
        c_lbl.font = _XLSX_LABEL_FONT
        c_lbl.alignment = _XLSX_ALIGN_LEFT
        c_lbl.border = _XLSX_BORDER

        c_val = ws.cell(row=row, column=2, value=val)
        c_val.font = _XLSX_BODY_FONT
        c_val.alignment = _XLSX_ALIGN_RIGHT if is_int else _XLSX_ALIGN_LEFT
        if is_int:
            c_val.number_format = "#,##0"
        c_val.border = _XLSX_BORDER
        ws.cell(row=row, column=3).border = _XLSX_BORDER

        ws.row_dimensions[row].height = _xlsx_row_height(str(val), chars_per_line=34, min_height=20)
        row += 1
    row += 1

    # Block 2: Options breakdown
    row = _write_xlsx_pct_block(
        ws,
        row,
        "Итоги по вариантам",
        "Вариант",
        [(opt.text, opt.votes_count, opt.percent) for opt in proto.options],
        proto.total_votes,
    )

    # Block 3: District breakdown (sorted descending; "Округ не указан" only if > 0)
    district_rows = [
        (d.district_label, d.votes_count, d.percent)
        for d in proto.district_breakdown
        if d.district_id is not None or d.votes_count > 0
    ]
    row = _write_xlsx_pct_block(
        ws,
        row,
        "Разбивка по округам Якутска",
        "Округ",
        district_rows,
        proto.total_votes,
    )

    # Block 4: Blocked attempts summary
    row = _write_xlsx_section_title(ws, row, "Сводка отбитых попыток накрутки", end_col=2)
    for col, title, align in ((1, "Причина", _XLSX_ALIGN_LEFT), (2, "Количество", _XLSX_ALIGN_RIGHT)):
        c = ws.cell(row=row, column=col, value=title)
        c.fill = _XLSX_HEADER_FILL
        c.font = _XLSX_HEADER_FONT
        c.border = _XLSX_BORDER
        c.alignment = align
    ws.row_dimensions[row].height = 20
    row += 1

    for b in proto.blocked_by_reason:
        safe_reason = _csv_safe(b.label_ru)
        c1 = ws.cell(row=row, column=1, value=safe_reason)
        c1.font = _XLSX_BODY_FONT
        c1.alignment = _XLSX_ALIGN_LEFT
        c1.border = _XLSX_BORDER

        c2 = ws.cell(row=row, column=2, value=int(b.count))
        c2.font = _XLSX_BODY_FONT
        c2.alignment = _XLSX_ALIGN_RIGHT
        c2.number_format = "#,##0"
        c2.border = _XLSX_BORDER
        ws.row_dimensions[row].height = _xlsx_row_height(safe_reason)
        row += 1

    for col, val, fmt, align in (
        (1, "Итого", None, _XLSX_ALIGN_LEFT),
        (2, int(proto.blocked_attempts_total), "#,##0", _XLSX_ALIGN_RIGHT),
    ):
        c = ws.cell(row=row, column=col, value=val)
        c.fill = _XLSX_TOTAL_FILL
        c.font = _XLSX_TOTAL_FONT
        c.alignment = align
        c.border = _XLSX_BORDER
        if fmt:
            c.number_format = fmt
    ws.row_dimensions[row].height = 21
    row += 2

    # Footer: 152-FZ note and clean moderator signature line
    ws.merge_cells(start_row=row, start_column=1, end_row=row, end_column=3)
    note_cell = ws.cell(
        row=row,
        column=1,
        value="Сформировано автоматически без персональных данных граждан (152-ФЗ)",
    )
    note_cell.font = _XLSX_MUTED_FONT
    note_cell.alignment = _XLSX_ALIGN_LEFT
    ws.row_dimensions[row].height = 20
    row += 2

    ws.merge_cells(start_row=row, start_column=2, end_row=row, end_column=3)
    sig_role = ws.cell(row=row, column=1, value="Ответственный модератор ОА г. Якутска")
    sig_role.font = _XLSX_LABEL_FONT
    sig_role.alignment = _XLSX_ALIGN_LEFT
    for col in (2, 3):
        ws.cell(row=row, column=col).border = Border(bottom=_XLSX_SIGN_LINE)
    ws.row_dimensions[row].height = 22
    row += 1

    ws.merge_cells(start_row=row, start_column=2, end_row=row, end_column=3)
    sig_hint = ws.cell(row=row, column=2, value="Подпись / расшифровка / дата")
    sig_hint.font = _XLSX_MUTED_FONT
    sig_hint.alignment = _XLSX_ALIGN_CENTER
    ws.row_dimensions[row].height = 16

    ws.column_dimensions["A"].width = 52
    ws.column_dimensions["B"].width = 18
    ws.column_dimensions["C"].width = 18
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0

    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()


@router.get("/ideas/pending", response_model=list[IdeaOut])
async def list_pending_ideas(
    db: AsyncSession = Depends(get_db),
    mod: User = Depends(get_current_moderator),
):
    rows = (
        await db.execute(
            select(Idea)
            .options(selectinload(Idea.district), selectinload(Idea.photos))
            .where(Idea.status == "pending_moderation")
            .order_by(Idea.created_at.desc())
        )
    ).scalars().all()
    return [await build_idea_out(db, i, mod, include_report=True) for i in rows]


@router.post("/ideas/{idea_id}/publish", response_model=IdeaOut)
async def publish_idea(
    idea_id: int,
    payload: ModeratorPublishIn,
    db: AsyncSession = Depends(get_db),
    mod: User = Depends(get_current_moderator),
):
    idea = (
        await db.execute(
            select(Idea)
            .options(selectinload(Idea.district), selectinload(Idea.photos))
            .where(Idea.id == idea_id)
        )
    ).scalar_one_or_none()
    if idea is None:
        raise HTTPException(status_code=404, detail="Инициатива не найдена.")
    if idea.status != "pending_moderation":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Инициатива уже обработана и не находится на модерации.",
        )

    if any(bool(p.nsfw_flagged) for p in idea.photos) and not payload.confirm_nsfw_override:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="В заявке есть фото с флагом 18+. Удалите его или подтвердите, что это ложное срабатывание.",
        )

    if payload.title is not None:
        clean_title = payload.title.strip()
        if len(clean_title) < 5:
            raise HTTPException(status_code=400, detail="Заголовок должен содержать не менее 5 символов.")
        idea.title = clean_title
    if payload.title_sah is not None:
        idea.title_sah = payload.title_sah.strip()
    if payload.description is not None:
        clean_desc = payload.description.strip()
        if len(clean_desc) < 10:
            raise HTTPException(status_code=400, detail="Описание должно содержать не менее 10 символов.")
        idea.description = clean_desc
    if payload.description_sah is not None:
        idea.description_sah = payload.description_sah.strip()

    if payload.category:
        norm_cat = normalize_category(payload.category)
        if norm_cat is None:
            raise HTTPException(status_code=400, detail="Недопустимая категория инициативы.")
        idea.category = norm_cat
    idea.rejection_reason = None

    if payload.create_survey:
        idea.status = "voting"
        now = datetime.now(timezone.utc)
        draft = (idea.moderation_report or {}).get("layer3", {}).get("survey_draft", {})
        question = (
            payload.survey_question
            or draft.get("question")
            or f"Поддерживаете ли вы инициативу: «{idea.title}»?"
        ).strip()
        question_sah = (payload.survey_question_sah or draft.get("question_sah") or "").strip()
        desc = (payload.survey_description or idea.description).strip()
        opts = [
            o.strip()
            for o in (payload.survey_options or draft.get("options") or ["Поддерживаю", "Не поддерживаю", "Воздержался"])
            if o.strip()
        ]
        if len(opts) < 2:
            opts = ["Поддерживаю", "Не поддерживаю", "Воздержался"]
        opts_sah = payload.survey_options_sah or draft.get("options_sah") or ["Өйүүбүн", "Өйөөбөппүн", "Туттуннум"]
        survey = Survey(
            idea_id=idea.id,
            district_id=idea.district_id,
            category=idea.category,
            question=question,
            question_sah=question_sah,
            description=desc,
            description_sah=idea.description_sah,
            is_protected=False,
            status="active",
            implementation_status="planned",
            starts_at=now,
            ends_at=now + timedelta(days=14),
            options=[
                SurveyOption(
                    text=text_val,
                    text_sah=opts_sah[idx] if idx < len(opts_sah) else "",
                )
                for idx, text_val in enumerate(opts)
            ],
        )
        db.add(survey)
    else:
        idea.status = "published"

    idea.decision_at = datetime.now(timezone.utc)
    await award_points(db, idea.author_user_id, "idea_approved", idea.id)

    await db.commit()
    await db.refresh(idea)
    return await build_idea_out(db, idea, mod, include_report=True)


@router.post("/ideas/{idea_id}/merge", response_model=ModeratorMergeOut)
async def merge_duplicate_idea(
    idea_id: int,
    payload: ModeratorMergeIn,
    db: AsyncSession = Depends(get_db),
    mod: User = Depends(get_current_moderator),
):
    if idea_id == payload.target_idea_id:
        raise HTTPException(status_code=400, detail="Нельзя объединить инициативу саму с собой.")

    source = (await db.execute(select(Idea).where(Idea.id == idea_id))).scalar_one_or_none()
    target = (await db.execute(select(Idea).where(Idea.id == payload.target_idea_id))).scalar_one_or_none()
    if source is None or target is None:
        raise HTTPException(status_code=404, detail="Исходная или целевая инициатива не найдена.")
    if source.status != "pending_moderation":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Инициатива уже обработана и не находится на модерации.",
        )
    if target.status in ("rejected", "merged"):
        raise HTTPException(status_code=400, detail="Целевая инициатива недоступна для объединения.")

    # Transfer unique IdeaSupport rows from source to target
    source_supports = (
        await db.execute(select(IdeaSupport).where(IdeaSupport.idea_id == source.id))
    ).scalars().all()
    existing_target_phones = set(
        (
            await db.execute(
                select(IdeaSupport.phone_normalized).where(IdeaSupport.idea_id == target.id)
            )
        ).scalars().all()
    )

    transferred_for = 0
    transferred_against = 0
    for sup in source_supports:
        vtype = sup.vote_type if sup.vote_type in ("for", "against") else "for"
        if sup.phone_normalized not in existing_target_phones:
            db.add(
                IdeaSupport(
                    idea_id=target.id,
                    phone_normalized=sup.phone_normalized,
                    vote_type=vtype,
                )
            )
            existing_target_phones.add(sup.phone_normalized)
            if vtype == "against":
                transferred_against += 1
            else:
                transferred_for += 1
        await db.delete(sup)

    # Also add author's implicit support ("for") if not already counted on target
    if source.author_phone and source.author_phone not in existing_target_phones:
        db.add(IdeaSupport(idea_id=target.id, phone_normalized=source.author_phone, vote_type="for"))
        existing_target_phones.add(source.author_phone)
        transferred_for += 1

    target.support_count = (target.support_count or 0) + transferred_for
    target.against_count = (target.against_count or 0) + transferred_against
    source.duplicate_of_id = target.id
    source.status = "merged"
    source.rejection_reason = None
    source.decision_at = datetime.now(timezone.utc)

    report = dict(source.moderation_report or {})
    report["merge_audit"] = {
        "merged_by_user_id": mod.id,
        "target_idea_id": target.id,
        "transferred_supports": transferred_for,
        "transferred_against": transferred_against,
        "merged_at": datetime.now(timezone.utc).isoformat(),
    }
    source.moderation_report = report

    await db.commit()
    return ModeratorMergeOut(
        merged_idea_id=source.id,
        target_idea_id=target.id,
        transferred_supports=transferred_for,
        transferred_against=transferred_against,
        target_support_count=target.support_count,
        target_against_count=target.against_count,
        status=source.status,
    )


@router.post("/ideas/{idea_id}/reject", response_model=IdeaOut)
async def reject_idea(
    idea_id: int,
    payload: ModeratorRejectIn,
    db: AsyncSession = Depends(get_db),
    mod: User = Depends(get_current_moderator),
):
    idea = (
        await db.execute(
            select(Idea)
            .options(selectinload(Idea.district), selectinload(Idea.photos))
            .where(Idea.id == idea_id)
        )
    ).scalar_one_or_none()
    if idea is None:
        raise HTTPException(status_code=404, detail="Инициатива не найдена.")
    if idea.status != "pending_moderation":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Инициатива уже обработана и не находится на модерации.",
        )

    idea.status = "rejected"
    idea.rejection_reason = payload.reason.strip()
    idea.decision_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(idea)
    return await build_idea_out(db, idea, mod, include_report=True)


@router.post("/ideas/{idea_id}/recheck", response_model=IdeaOut)
async def recheck_idea(
    idea_id: int,
    db: AsyncSession = Depends(get_db),
    mod: User = Depends(get_current_moderator),
):
    idea = (
        await db.execute(
            select(Idea)
            .options(selectinload(Idea.district), selectinload(Idea.photos))
            .where(Idea.id == idea_id)
        )
    ).scalar_one_or_none()
    if idea is None:
        raise HTTPException(status_code=404, detail="Инициатива не найдена.")
    if idea.status != "pending_moderation":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Инициатива уже обработана и не находится на модерации.",
        )

    prev_l2 = (idea.moderation_report or {}).get("layer2") or {}
    nsfw_engine = prev_l2.get("nsfw_engine") or "nsfw-local-fallback"
    photo_results = [
        {
            "engine": nsfw_engine,
            "nsfw_score": float(p.nsfw_score or 0.0),
            "is_nsfw_flagged": bool(p.nsfw_flagged),
        }
        for p in idea.photos
    ]
    idea.moderation_report = await moderate_idea(
        db,
        district_id=idea.district_id,
        category=idea.category,
        title=idea.title,
        description=idea.description,
        latitude=float(idea.latitude) if idea.latitude is not None else None,
        longitude=float(idea.longitude) if idea.longitude is not None else None,
        photo_results=photo_results,
        exclude_idea_id=idea.id,
    )
    await db.commit()
    await db.refresh(idea)
    return await build_idea_out(db, idea, mod, include_report=True)


UNAPPROVED_DELETABLE_STATUSES = ("pending_moderation", "rejected", "merged")


async def _hard_delete_unapproved_idea(db: AsyncSession, idea: Idea) -> None:
    linked_survey = (
        await db.execute(select(Survey.id).where(Survey.idea_id == idea.id))
    ).first()
    if idea.status not in UNAPPROVED_DELETABLE_STATUSES or linked_survey is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Нельзя удалить уже опубликованную инициативу или заявку, связанную с опросом.",
        )

    upload_root = Path(settings.upload_dir).resolve()
    for photo in idea.photos:
        if photo.filename:
            candidate = (upload_root / Path(photo.filename).name).resolve()
            if candidate.parent == upload_root and candidate.is_file():
                candidate.unlink(missing_ok=True)

    await db.execute(
        update(Idea).where(Idea.duplicate_of_id == idea.id).values(duplicate_of_id=None)
    )
    await db.execute(delete(IdeaSupport).where(IdeaSupport.idea_id == idea.id))
    await db.execute(
        delete(PointEvent).where(
            PointEvent.entity_id == idea.id,
            PointEvent.event_type != "vote_cast",
        )
    )
    await db.delete(idea)


@router.post("/ideas/quarantine/purge", response_model=ModeratorPurgeOut)
async def purge_quarantine_ideas(db: AsyncSession = Depends(get_db)):
    rows = (
        await db.execute(
            select(Idea)
            .options(selectinload(Idea.photos), selectinload(Idea.comments))
            .where(Idea.status == "pending_moderation")
        )
    ).scalars().all()
    quarantined = [item for item in rows if compute_is_quarantined(item.moderation_report)]
    for item in quarantined:
        await _hard_delete_unapproved_idea(db, item)
    await db.commit()
    return ModeratorPurgeOut(deleted_count=len(quarantined))


@router.post("/ideas/{idea_id}/restore-queue", response_model=IdeaOut)
async def restore_idea_to_queue(
    idea_id: int,
    db: AsyncSession = Depends(get_db),
    mod: User = Depends(get_current_moderator),
):
    idea = (
        await db.execute(
            select(Idea)
            .options(selectinload(Idea.district), selectinload(Idea.photos))
            .where(Idea.id == idea_id)
        )
    ).scalar_one_or_none()
    if idea is None:
        raise HTTPException(status_code=404, detail="Инициатива не найдена.")
    if idea.status != "pending_moderation":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Инициатива уже обработана и не находится на модерации.",
        )

    report = dict(idea.moderation_report or {})
    report["quarantine_overridden"] = True
    idea.moderation_report = report
    await db.commit()
    await db.refresh(idea)
    return await build_idea_out(db, idea, mod, include_report=True)


@router.delete("/ideas/{idea_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_unapproved_idea(
    idea_id: int,
    db: AsyncSession = Depends(get_db),
):
    idea = (
        await db.execute(
            select(Idea)
            .options(selectinload(Idea.photos), selectinload(Idea.comments))
            .where(Idea.id == idea_id)
        )
    ).scalar_one_or_none()
    if idea is None:
        raise HTTPException(status_code=404, detail="Инициатива не найдена.")

    await _hard_delete_unapproved_idea(db, idea)
    await db.commit()


@router.delete("/ideas/{idea_id}/photos/{photo_id}", response_model=IdeaOut)
async def delete_idea_photo(
    idea_id: int,
    photo_id: int,
    db: AsyncSession = Depends(get_db),
    mod: User = Depends(get_current_moderator),
):
    idea = (
        await db.execute(
            select(Idea)
            .options(selectinload(Idea.district), selectinload(Idea.photos))
            .where(Idea.id == idea_id)
        )
    ).scalar_one_or_none()
    if idea is None:
        raise HTTPException(status_code=404, detail="Инициатива не найдена.")
    if idea.status != "pending_moderation":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Инициатива уже обработана и не находится на модерации.",
        )

    target_photo = next((p for p in idea.photos if p.id == photo_id), None)
    if target_photo is None:
        raise HTTPException(status_code=404, detail="Фотография не найдена.")

    upload_root = Path(settings.upload_dir).resolve()
    if target_photo.filename:
        candidate = (upload_root / Path(target_photo.filename).name).resolve()
        if candidate.parent == upload_root and candidate.is_file():
            candidate.unlink(missing_ok=True)

    remaining_photos = [p for p in idea.photos if p.id != photo_id]
    await db.delete(target_photo)
    await db.flush()

    report = dict(idea.moderation_report or {})
    l1 = dict(report.get("layer1") or run_layer1_text(f"{idea.title} {idea.description}", min_len=10))
    l2 = dict(report.get("layer2") or {})
    l2["photos_checked"] = len(remaining_photos)
    l2["nsfw_score"] = round(max((float(p.nsfw_score or 0.0) for p in remaining_photos), default=0.0), 3)
    l2["is_nsfw_flagged"] = any(bool(p.nsfw_flagged) for p in remaining_photos)
    report["layer2"] = l2

    l3 = dict(report.get("layer3") or {})
    if not l2["is_nsfw_flagged"] and l3.get("verdict") == "reject":
        report["layer3"] = llm_adapter.local_fallback(
            idea.title,
            idea.description,
            idea.category,
            l1,
            l2,
            l1.get("duplicates") or [],
            ai_draft_unavailable=bool(l3.get("ai_draft_unavailable", True)),
            mode=str(l3.get("mode") or "local_only"),
        )
    idea.moderation_report = report

    await db.commit()
    loaded = (
        await db.execute(
            select(Idea)
            .options(selectinload(Idea.district), selectinload(Idea.photos))
            .where(Idea.id == idea.id)
            .execution_options(populate_existing=True)
        )
    ).scalar_one()
    return await build_idea_out(db, loaded, mod, include_report=True)


@router.post("/ideas/{idea_id}/official-reply", response_model=IdeaOut)
async def set_official_reply(
    idea_id: int,
    payload: OfficialReplyIn,
    db: AsyncSession = Depends(get_db),
    mod: User = Depends(get_current_moderator),
):
    idea = (
        await db.execute(
            select(Idea)
            .options(selectinload(Idea.district), selectinload(Idea.photos))
            .where(Idea.id == idea_id)
        )
    ).scalar_one_or_none()
    if idea is None:
        raise HTTPException(status_code=404, detail="Инициатива не найдена.")

    idea.official_reply = payload.reply.strip()
    if payload.reply_sah:
        idea.official_reply_sah = payload.reply_sah.strip()
    now = datetime.now(timezone.utc)
    idea.official_reply_at = now
    idea.decision_at = now
    await db.commit()
    await db.refresh(idea)
    return await build_idea_out(db, idea, mod, include_report=True)


@router.get("/comments/pending", response_model=list[CommentOut])
async def list_pending_comments(db: AsyncSession = Depends(get_db)):
    rows = (
        await db.execute(
            select(Comment)
            .where(Comment.status == "pending_moderation")
            .order_by(Comment.created_at.desc())
        )
    ).scalars().all()
    return [
        CommentOut(
            id=c.id,
            idea_id=c.idea_id,
            author_name=c.author_name,
            body=c.body,
            body_sah=c.body_sah,
            status=c.status,
            toxicity_score=c.toxicity_score,
            moderation_reason=c.moderation_reason,
            created_at=c.created_at,
        )
        for c in rows
    ]


@router.post("/comments/{comment_id}/action", response_model=CommentOut)
async def moderate_pending_comment(
    comment_id: int,
    payload: ModeratorCommentActionIn,
    db: AsyncSession = Depends(get_db),
):
    comment = (await db.execute(select(Comment).where(Comment.id == comment_id))).scalar_one_or_none()
    if comment is None:
        raise HTTPException(status_code=404, detail="Комментарий не найден.")

    comment.status = "published" if payload.action == "publish" else "hidden"
    await db.commit()
    await db.refresh(comment)
    return CommentOut(
        id=comment.id,
        idea_id=comment.idea_id,
        author_name=comment.author_name,
        body=comment.body,
        body_sah=comment.body_sah,
        status=comment.status,
        toxicity_score=comment.toxicity_score,
        moderation_reason=comment.moderation_reason,
        created_at=comment.created_at,
    )


@router.post("/surveys", response_model=SurveyOut, status_code=status.HTTP_201_CREATED)
async def create_survey(
    payload: SurveyCreateIn,
    db: AsyncSession = Depends(get_db),
    mod: User = Depends(get_current_moderator),
):
    now = datetime.now(timezone.utc)
    district_id = payload.district_id
    norm_cat = normalize_category(payload.category) or "improvement"

    if payload.idea_id:
        idea = (await db.execute(select(Idea).where(Idea.id == payload.idea_id))).scalar_one_or_none()
        if idea is None:
            raise HTTPException(status_code=404, detail="Связанная инициатива не найдена.")
        idea.status = "voting"
        idea.decision_at = now
        district_id = district_id or idea.district_id
        norm_cat = idea.category

    clean_opts = [o.strip() for o in payload.options if o.strip()]
    if len(clean_opts) < 2:
        raise HTTPException(status_code=400, detail="Нужно минимум 2 варианта ответа.")
    opts_sah = payload.options_sah or []

    survey = Survey(
        idea_id=payload.idea_id,
        district_id=district_id,
        category=norm_cat,
        question=payload.question.strip(),
        question_sah=payload.question_sah.strip(),
        description=payload.description.strip(),
        description_sah=payload.description_sah.strip(),
        is_protected=False,
        status="active",
        implementation_status="planned",
        starts_at=now,
        ends_at=now + timedelta(days=payload.days_open),
        options=[
            SurveyOption(
                text=o,
                text_sah=opts_sah[idx].strip() if idx < len(opts_sah) else "",
            )
            for idx, o in enumerate(clean_opts)
        ],
    )
    db.add(survey)
    await db.commit()
    loaded = (
        await db.execute(
            select(Survey)
            .options(selectinload(Survey.options), selectinload(Survey.district))
            .where(Survey.id == survey.id)
        )
    ).scalar_one()
    return await build_survey_out(db, loaded, mod)


@router.patch("/surveys/{survey_id}", response_model=SurveyOut)
async def update_survey(
    survey_id: int,
    payload: SurveyUpdateIn,
    db: AsyncSession = Depends(get_db),
    mod: User = Depends(get_current_moderator),
):
    survey = (
        await db.execute(
            select(Survey)
            .options(selectinload(Survey.options), selectinload(Survey.district))
            .where(Survey.id == survey_id)
        )
    ).scalar_one_or_none()
    if survey is None:
        raise HTTPException(status_code=404, detail="Опрос не найден.")

    if (survey.is_protected or survey.id == PROTECTED_SURVEY_ID) and payload.status == "closed":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Обязательный опрос #1 защищён от закрытия на время демонстрации.",
        )

    if payload.status is not None:
        survey.status = payload.status
    if payload.implementation_status is not None:
        survey.implementation_status = payload.implementation_status
    if payload.decision_text is not None:
        survey.decision_text = payload.decision_text.strip()
    if payload.decision_text_sah is not None:
        survey.decision_text_sah = payload.decision_text_sah.strip()
    if payload.before_photo_url is not None:
        survey.before_photo_url = payload.before_photo_url.strip() or None
    if payload.after_photo_url is not None:
        survey.after_photo_url = payload.after_photo_url.strip() or None

    # Sync lifecycle status, Before/After photos, and citizen points (+25 planned / +50 completed)
    if survey.idea_id:
        idea = (await db.execute(select(Idea).where(Idea.id == survey.idea_id))).scalar_one_or_none()
        if idea is not None:
            if payload.before_photo_url is not None:
                idea.before_photo_url = survey.before_photo_url
            if payload.after_photo_url is not None:
                idea.after_photo_url = survey.after_photo_url
            if payload.implementation_status in ("planned", "in_progress", "completed"):
                idea.status = payload.implementation_status
                if payload.implementation_status == "planned":
                    await award_points(db, idea.author_user_id, "idea_planned", idea.id)
                elif payload.implementation_status == "completed":
                    await award_points(db, idea.author_user_id, "idea_completed", idea.id)

    await db.commit()
    await db.refresh(survey)
    return await build_survey_out(db, survey, mod)


@router.delete("/surveys/{survey_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_survey(survey_id: int, db: AsyncSession = Depends(get_db)):
    survey = (await db.execute(select(Survey).where(Survey.id == survey_id))).scalar_one_or_none()
    if survey_id == PROTECTED_SURVEY_ID or (survey is not None and survey.is_protected):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Обязательный опрос #1 защищён от удаления на время демонстрации.",
        )
    if survey is None:
        raise HTTPException(status_code=404, detail="Опрос не найден.")
    await db.delete(survey)
    await db.commit()


@router.get("/audit/receipt/{receipt_code}", response_model=ReceiptTraceOut)
async def trace_vote_by_receipt(receipt_code: str, db: AsyncSession = Depends(get_db)):
    normalized_code = receipt_code.strip().upper()
    row = (
        await db.execute(
            select(Vote, Survey.question, User.auth_method, District.label, District.label_sah)
            .join(Survey, Vote.survey_id == Survey.id)
            .outerjoin(User, Vote.user_id == User.id)
            .outerjoin(District, Vote.district_id == District.id)
            .where(Vote.receipt_code == normalized_code)
        )
    ).first()
    if row is None:
        raise HTTPException(status_code=404, detail="Голос с таким кодом квитанции не найден.")

    vote, survey_question, user_auth_method, d_label, d_label_sah = row
    attempt_cond = VoteAuditAttempt.masked_phone == vote.masked_phone
    if vote.masked_esia_oid:
        attempt_cond = or_(attempt_cond, VoteAuditAttempt.masked_esia_oid == vote.masked_esia_oid)

    attempts = (
        await db.execute(
            select(VoteAuditAttempt)
            .where(VoteAuditAttempt.survey_id == vote.survey_id, attempt_cond)
            .order_by(VoteAuditAttempt.created_at.desc())
        )
    ).scalars().all()

    return ReceiptTraceOut(
        receipt_code=vote.receipt_code,
        survey_id=vote.survey_id,
        survey_question=survey_question,
        voted_at=vote.created_at,
        auth_method=_resolve_auth_method(user_auth_method, vote.esia_oid),
        district_id=vote.district_id,
        district_label=d_label,
        district_label_sah=d_label_sah,
        masked_phone=vote.masked_phone,
        masked_esia_oid=vote.masked_esia_oid,
        related_attempts=[
            AuditAttemptRow(
                id=a.id,
                masked_phone=a.masked_phone,
                masked_esia_oid=a.masked_esia_oid,
                reason=a.reason,
                created_at=a.created_at,
            )
            for a in attempts
        ],
    )


@router.get("/audit/{survey_id}", response_model=SurveyAuditOut)
async def get_survey_audit(
    survey_id: int,
    q: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
):
    survey = (await db.execute(select(Survey).where(Survey.id == survey_id))).scalar_one_or_none()
    if survey is None:
        raise HTTPException(status_code=404, detail="Опрос не найден.")

    vote_rows = (
        await db.execute(
            select(Vote, SurveyOption.text, User.auth_method, District.label, District.label_sah)
            .join(SurveyOption, Vote.option_id == SurveyOption.id)
            .outerjoin(User, Vote.user_id == User.id)
            .outerjoin(District, Vote.district_id == District.id)
            .where(Vote.survey_id == survey_id)
            .order_by(Vote.created_at.desc())
        )
    ).all()

    total_votes = len(vote_rows)
    if q and q.strip():
        needle = q.strip().upper()
        filtered_rows = [row for row in vote_rows if needle in (row[0].receipt_code or "").upper()]
    else:
        filtered_rows = vote_rows

    unique_phones = (
        await db.execute(
            select(func.count(func.distinct(Vote.phone_normalized))).where(Vote.survey_id == survey_id)
        )
    ).scalar_one()

    attempts = (
        await db.execute(
            select(VoteAuditAttempt)
            .where(VoteAuditAttempt.survey_id == survey_id)
            .order_by(VoteAuditAttempt.created_at.desc())
        )
    ).scalars().all()

    return SurveyAuditOut(
        survey_id=survey.id,
        survey_question=survey.question,
        total_votes=total_votes,
        unique_in_db=int(unique_phones),
        blocked_attempts=len(attempts),
        votes=[
            AuditVoteRow(
                id=v.id,
                receipt_code=v.receipt_code,
                auth_method=_resolve_auth_method(user_auth_method, v.esia_oid),
                masked_phone=v.masked_phone,
                masked_esia_oid=v.masked_esia_oid,
                option_text=opt_text,
                district_label=d_label,
                district_label_sah=d_label_sah,
                created_at=v.created_at,
            )
            for v, opt_text, user_auth_method, d_label, d_label_sah in filtered_rows
        ],
        attempts=[
            AuditAttemptRow(
                id=a.id,
                masked_phone=a.masked_phone,
                masked_esia_oid=a.masked_esia_oid,
                reason=a.reason,
                created_at=a.created_at,
            )
            for a in attempts
        ],
    )


async def _build_survey_protocol(db: AsyncSession, survey_id: int) -> SurveyProtocolOut:
    survey = (
        await db.execute(
            select(Survey)
            .options(selectinload(Survey.options))
            .where(Survey.id == survey_id)
        )
    ).scalar_one_or_none()
    if survey is None:
        raise HTTPException(status_code=404, detail="Опрос не найден.")

    opt_rows = (
        await db.execute(
            select(Vote.option_id, func.count(Vote.id))
            .where(Vote.survey_id == survey_id)
            .group_by(Vote.option_id)
        )
    ).all()
    opt_map = {opt_id: int(cnt) for opt_id, cnt in opt_rows}
    opt_counts = [opt_map.get(opt.id, 0) for opt in survey.options]
    opt_percents = compute_percents(opt_counts)
    total_votes = sum(opt_counts)

    unique_voters = int(
        (
            await db.execute(
                select(func.count(func.distinct(Vote.phone_normalized))).where(Vote.survey_id == survey_id)
            )
        ).scalar_one()
        or 0
    )

    districts = (await db.execute(select(District).order_by(District.id))).scalars().all()
    d_rows = (
        await db.execute(
            select(Vote.district_id, func.count(Vote.id))
            .where(Vote.survey_id == survey_id)
            .group_by(Vote.district_id)
        )
    ).all()
    d_map = {d_id: int(cnt) for d_id, cnt in d_rows}

    district_counts = [d_map.get(d.id, 0) for d in districts] + [d_map.get(None, 0)]
    district_percents = compute_percents(district_counts)
    district_breakdown = [
        ProtocolDistrictRow(
            district_id=d.id,
            district_label=d.label,
            district_label_sah=d.label_sah,
            votes_count=cnt,
            percent=pct,
        )
        for d, cnt, pct in zip(districts, district_counts[:-1], district_percents[:-1])
    ]
    district_breakdown.append(
        ProtocolDistrictRow(
            district_id=None,
            district_label="Округ не указан",
            district_label_sah="Уокурук ыйыллыбатах",
            votes_count=district_counts[-1],
            percent=district_percents[-1],
        )
    )
    district_breakdown.sort(key=lambda r: (-r.votes_count, r.district_id is None, r.district_id or 0))

    reason_rows = (
        await db.execute(
            select(VoteAuditAttempt.reason, func.count(VoteAuditAttempt.id))
            .where(VoteAuditAttempt.survey_id == survey_id)
            .group_by(VoteAuditAttempt.reason)
        )
    ).all()
    reason_map = {r: int(cnt) for r, cnt in reason_rows}
    ordered_reasons = list(BLOCKED_REASON_LABELS.keys()) + [
        r for r in reason_map if r not in BLOCKED_REASON_LABELS
    ]
    blocked_by_reason = [
        ProtocolBlockedReasonRow(
            reason=r,
            label_ru=BLOCKED_REASON_LABELS.get(r, r),
            count=reason_map.get(r, 0),
        )
        for r in ordered_reasons
    ]
    blocked_attempts_total = sum(reason_map.values())

    return SurveyProtocolOut(
        survey_id=survey.id,
        question=survey.question,
        question_sah=survey.question_sah,
        status=survey.status,
        is_protected=bool(survey.is_protected or survey.id == PROTECTED_SURVEY_ID),
        starts_at=survey.starts_at,
        ends_at=survey.ends_at,
        generated_at=datetime.now(timezone.utc),
        total_votes=total_votes,
        unique_voters=unique_voters,
        blocked_attempts_total=blocked_attempts_total,
        options=[
            SurveyOptionOut(
                id=opt.id,
                text=opt.text,
                text_sah=opt.text_sah,
                votes_count=cnt,
                percent=pct,
            )
            for opt, cnt, pct in zip(survey.options, opt_counts, opt_percents)
        ],
        district_breakdown=district_breakdown,
        blocked_by_reason=blocked_by_reason,
    )


@router.get("/surveys/{survey_id}/protocol", response_model=SurveyProtocolOut)
async def get_survey_protocol(survey_id: int, db: AsyncSession = Depends(get_db)):
    return await _build_survey_protocol(db, survey_id)


@router.get("/surveys/{survey_id}/protocol.csv")
async def download_survey_protocol_csv(survey_id: int, db: AsyncSession = Depends(get_db)):
    proto = await _build_survey_protocol(db, survey_id)

    buf = io.StringIO()
    writer = csv.writer(buf, delimiter=";", lineterminator="\r\n", quoting=csv.QUOTE_MINIMAL)
    writer.writerow(["Официальный протокол голосования — ОА г. Якутска"])
    writer.writerow(["Номер опроса", proto.survey_id])
    writer.writerow(["Вопрос опроса", _csv_safe(proto.question)])
    writer.writerow(["Статус", _protocol_status_ru(proto.status)])
    writer.writerow(["Период", f"{_fmt_ykt(proto.starts_at)} — {_fmt_ykt(proto.ends_at)}"])
    writer.writerow(["Дата формирования", _fmt_ykt(proto.generated_at)])
    writer.writerow(["Всего учтённых голосов", proto.total_votes])
    writer.writerow(["Уникальных участников", proto.unique_voters])
    writer.writerow(["Отбито попыток накрутки", proto.blocked_attempts_total])
    writer.writerow([])

    writer.writerow(["Итоги по вариантам"])
    writer.writerow(["Вариант", "Голосов", "Доля (%)"])
    for opt in proto.options:
        writer.writerow([_csv_safe(opt.text), opt.votes_count, f"{opt.percent:.1f}%"])
    writer.writerow([])

    writer.writerow(["Разбивка по округам"])
    writer.writerow(["Округ", "Голосов", "Доля (%)"])
    for row in proto.district_breakdown:
        writer.writerow([_csv_safe(row.district_label), row.votes_count, f"{row.percent:.1f}%"])
    writer.writerow([])

    writer.writerow(["Сводка отбитых попыток накрутки"])
    writer.writerow(["Причина", "Количество"])
    for b in proto.blocked_by_reason:
        writer.writerow([_csv_safe(b.label_ru), b.count])
    writer.writerow([])

    writer.writerow(["Сформировано автоматически без персональных данных граждан (152-ФЗ)"])
    writer.writerow(["Ответственный модератор", "Подпись / расшифровка / дата"])

    payload = ("\ufeff" + buf.getvalue()).encode("utf-8")
    return Response(
        content=payload,
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="protocol_survey_{survey_id}.csv"'
        },
    )


@router.get("/surveys/{survey_id}/protocol.xlsx")
async def download_survey_protocol_xlsx(survey_id: int, db: AsyncSession = Depends(get_db)):
    proto = await _build_survey_protocol(db, survey_id)
    payload = _build_protocol_xlsx(proto)
    return Response(
        content=payload,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={
            "Content-Disposition": f'attachment; filename="protocol_survey_{survey_id}.xlsx"'
        },
    )


@router.get("/analytics", response_model=ModeratorAnalyticsOut)
async def get_moderator_analytics(db: AsyncSession = Depends(get_db)):
    districts = (await db.execute(select(District).order_by(District.id))).scalars().all()
    ideas = (
        await db.execute(select(Idea.district_id, Idea.category, Idea.status, Idea.moderation_report))
    ).all()

    idea_district_counts: dict[int, int] = {}
    cat_counts: dict[str, int] = {code: 0 for code in CANONICAL_CATEGORIES}
    clean_approved = 0
    flagged_by_local_ai = 0
    flagged_toxicity = 0
    flagged_nsfw = 0
    flagged_duplicates = 0
    flagged_rules = 0
    rejected_by_moderator = 0
    merged_by_moderator = 0
    pending_moderation = 0

    for d_id, cat, st, report in ideas:
        idea_district_counts[d_id] = idea_district_counts.get(d_id, 0) + 1
        norm_cat = normalize_category(cat) or "improvement"
        cat_counts[norm_cat] = cat_counts.get(norm_cat, 0) + 1

        rep = report if isinstance(report, dict) else {}
        l1 = rep.get("layer1") or {}
        l2 = rep.get("layer2") or {}
        is_tox = bool(l2.get("is_toxic"))
        is_nsfw = bool(l2.get("is_nsfw_flagged"))
        is_dup = bool(l1.get("is_possible_duplicate"))
        is_rule = l1.get("passed") is False

        if is_tox:
            flagged_toxicity += 1
        if is_nsfw:
            flagged_nsfw += 1
        if is_dup:
            flagged_duplicates += 1
        if is_rule:
            flagged_rules += 1
        any_flag = is_tox or is_nsfw or is_dup or is_rule
        if any_flag:
            flagged_by_local_ai += 1

        if st == "rejected":
            rejected_by_moderator += 1
        elif st == "merged":
            merged_by_moderator += 1
        elif st == "pending_moderation":
            pending_moderation += 1
        elif st in PUBLIC_IDEA_STATUSES and not any_flag:
            clean_approved += 1

    vote_rows = (
        await db.execute(select(Vote.district_id, func.count(Vote.id)).group_by(Vote.district_id))
    ).all()
    vote_district_counts = {d_id: int(cnt) for d_id, cnt in vote_rows}
    total_votes = sum(vote_district_counts.values())
    unspecified_district_votes = vote_district_counts.get(None, 0)

    total_surveys = int((await db.execute(select(func.count(Survey.id)))).scalar_one() or 0)
    total_blocked_attempts = int(
        (await db.execute(select(func.count(VoteAuditAttempt.id)))).scalar_one() or 0
    )

    return ModeratorAnalyticsOut(
        total_ideas=len(ideas),
        total_votes=total_votes,
        total_surveys=total_surveys,
        total_blocked_attempts=total_blocked_attempts,
        unspecified_district_votes=unspecified_district_votes,
        by_district=[
            AnalyticsDistrictRow(
                district_id=d.id,
                label=d.label,
                label_sah=d.label_sah,
                ideas_count=idea_district_counts.get(d.id, 0),
                votes_count=vote_district_counts.get(d.id, 0),
            )
            for d in districts
        ],
        by_category=[
            AnalyticsCategoryRow(
                code=code,
                label_ru=CATEGORY_LABELS[code]["ru"],
                label_sah=CATEGORY_LABELS[code]["sah"],
                ideas_count=cat_counts.get(code, 0),
            )
            for code in CANONICAL_CATEGORIES
        ],
        moderation_funnel=ModerationFunnelOut(
            clean_approved=clean_approved,
            flagged_by_local_ai=flagged_by_local_ai,
            flagged_toxicity=flagged_toxicity,
            flagged_nsfw=flagged_nsfw,
            flagged_duplicates=flagged_duplicates,
            flagged_rules=flagged_rules,
            rejected_by_moderator=rejected_by_moderator,
            merged_by_moderator=merged_by_moderator,
            pending_moderation=pending_moderation,
        ),
    )


def _build_ai_settings_out(local_only: bool, updated_at: datetime) -> AiSettingsOut:
    external_configured = bool((settings.llm_api_key or "").strip())
    effective_mode = "local_only" if (local_only or not external_configured) else "external_cloud"
    return AiSettingsOut(
        local_only=local_only,
        external_configured=external_configured,
        effective_layer3_mode=effective_mode,
        updated_at=updated_at,
    )


@router.get("/ai-settings", response_model=AiSettingsOut)
async def get_ai_settings(db: AsyncSession = Depends(get_db)):
    row = (
        await db.execute(select(SystemSetting).where(SystemSetting.key == "ai_local_only"))
    ).scalar_one_or_none()
    if row is None:
        local_only = await get_ai_local_only(db)
        return _build_ai_settings_out(local_only, datetime.now(timezone.utc))
    local_only = str(row.value).strip().lower() != "false"
    return _build_ai_settings_out(local_only, row.updated_at)


@router.put("/ai-settings", response_model=AiSettingsOut)
async def update_ai_settings(payload: AiSettingsIn, db: AsyncSession = Depends(get_db)):
    now = datetime.now(timezone.utc)
    row = (
        await db.execute(select(SystemSetting).where(SystemSetting.key == "ai_local_only"))
    ).scalar_one_or_none()
    val = "true" if payload.local_only else "false"
    if row is None:
        row = SystemSetting(key="ai_local_only", value=val, updated_at=now)
        db.add(row)
    else:
        row.value = val
        row.updated_at = now
    await db.commit()
    await db.refresh(row)
    return _build_ai_settings_out(payload.local_only, row.updated_at)


@router.post("/bench/cleanup", response_model=BenchCleanupOut)
async def cleanup_bench_artifacts(
    payload: BenchCleanupIn | None = Body(default=None),
    db: AsyncSession = Depends(get_db),
):
    survey_stmt = select(Survey).where(
        Survey.id != PROTECTED_SURVEY_ID,
        Survey.is_protected.is_(False),
        Survey.question.startswith("[BENCH] "),
    )
    if payload and payload.survey_ids is not None:
        safe_s_ids = [sid for sid in payload.survey_ids if sid != PROTECTED_SURVEY_ID]
        survey_stmt = survey_stmt.where(Survey.id.in_(safe_s_ids)) if safe_s_ids else survey_stmt.where(False)
    surveys_to_delete = (await db.execute(survey_stmt)).scalars().all()
    for s in surveys_to_delete:
        await db.delete(s)

    idea_stmt = select(Idea).where(Idea.title.startswith("[BENCH] "))
    if payload and payload.idea_ids is not None:
        idea_stmt = idea_stmt.where(Idea.id.in_(payload.idea_ids)) if payload.idea_ids else idea_stmt.where(False)
    ideas_to_delete = (await db.execute(idea_stmt)).scalars().all()
    for idea in ideas_to_delete:
        await db.delete(idea)

    user_stmt = select(User).where(
        User.is_moderator.is_(False),
        User.phone_normalized.startswith("7999999"),
    )
    if payload and payload.test_phones is not None:
        bench_phones: list[str] = []
        for raw_phone in payload.test_phones:
            try:
                norm = normalize_phone(raw_phone)
                if norm.startswith("7999999"):
                    bench_phones.append(norm)
            except ValueError:
                continue
        user_stmt = (
            user_stmt.where(User.phone_normalized.in_(bench_phones))
            if bench_phones
            else user_stmt.where(False)
        )
    users_to_delete = (await db.execute(user_stmt)).scalars().all()
    del_user_ids = [u.id for u in users_to_delete]
    if del_user_ids:
        await db.execute(delete(Vote).where(Vote.user_id.in_(del_user_ids)))
        await db.execute(delete(Comment).where(Comment.author_user_id.in_(del_user_ids)))
        await db.execute(delete(Idea).where(Idea.author_user_id.in_(del_user_ids)))
        await db.execute(delete(PointEvent).where(PointEvent.user_id.in_(del_user_ids)))
        for u in users_to_delete:
            await db.delete(u)

    await db.commit()
    return BenchCleanupOut(
        deleted_surveys=len(surveys_to_delete),
        deleted_ideas=len(ideas_to_delete),
        deleted_users=len(users_to_delete),
    )


async def _build_moderator_users_out(db: AsyncSession, users: list[User]) -> list[ModeratorUserOut]:
    user_ids = [u.id for u in users]
    ideas_counts: dict[int, int] = {}
    votes_counts: dict[int, int] = {}
    if user_ids:
        idea_rows = (
            await db.execute(
                select(Idea.author_user_id, func.count(Idea.id))
                .where(Idea.author_user_id.in_(user_ids))
                .group_by(Idea.author_user_id)
            )
        ).all()
        ideas_counts = {uid: int(cnt) for uid, cnt in idea_rows if uid is not None}

        vote_rows = (
            await db.execute(
                select(Vote.user_id, func.count(Vote.id))
                .where(Vote.user_id.in_(user_ids))
                .group_by(Vote.user_id)
            )
        ).all()
        votes_counts = {uid: int(cnt) for uid, cnt in vote_rows if uid is not None}

    return [
        ModeratorUserOut(
            id=u.id,
            full_name=u.full_name,
            masked_phone=u.masked_phone,
            masked_esia_oid=u.masked_esia_oid,
            is_esia_verified=u.is_esia_verified,
            auth_method=u.auth_method,
            points=u.points or 0,
            is_moderator=u.is_moderator,
            is_blocked=bool(u.is_blocked),
            blocked_reason=u.blocked_reason,
            blocked_at=u.blocked_at,
            created_at=u.created_at,
            ideas_count=ideas_counts.get(u.id, 0),
            votes_count=votes_counts.get(u.id, 0),
        )
        for u in users
    ]


@router.get("/users", response_model=list[ModeratorUserOut])
async def list_moderator_users(
    q: str | None = Query(default=None),
    status_filter: Literal["all", "active", "blocked"] = Query(default="all", alias="status"),
    role: Literal["all", "resident", "moderator"] = Query(default="all"),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(User).order_by(User.created_at.desc(), User.id.desc())
    if status_filter == "active":
        stmt = stmt.where(User.is_blocked.is_(False))
    elif status_filter == "blocked":
        stmt = stmt.where(User.is_blocked.is_(True))

    if role == "resident":
        stmt = stmt.where(User.is_moderator.is_(False))
    elif role == "moderator":
        stmt = stmt.where(User.is_moderator.is_(True))

    users = (await db.execute(stmt)).scalars().all()
    if q and q.strip():
        needle = q.strip().lower()
        users = [
            u
            for u in users
            if needle in (u.full_name or "").lower()
            or needle in (u.masked_phone or "").lower()
            or (needle.isdigit() and len(needle) <= 4 and (u.phone_normalized or "").endswith(needle))
            or needle in (u.blocked_reason or "").lower()
        ]

    return await _build_moderator_users_out(db, users)


@router.patch("/users/{user_id}", response_model=ModeratorUserOut)
async def set_moderator_user_blocked(
    user_id: int,
    payload: ModeratorUserBlockIn,
    db: AsyncSession = Depends(get_db),
    mod: User = Depends(get_current_moderator),
):
    target = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if target is None:
        raise HTTPException(status_code=404, detail="Пользователь не найден.")

    if payload.is_blocked:
        if target.id == mod.id:
            raise HTTPException(
                status_code=400, detail="Нельзя заблокировать собственную учётную запись."
            )
        if target.is_moderator:
            raise HTTPException(
                status_code=400, detail="Нельзя заблокировать учётную запись модератора."
            )
        target.is_blocked = True
        clean_reason = (payload.reason or "").strip()
        target.blocked_reason = clean_reason or None
        if target.blocked_at is None:
            target.blocked_at = datetime.now(timezone.utc)
    else:
        target.is_blocked = False
        target.blocked_reason = None
        target.blocked_at = None

    await db.commit()
    await db.refresh(target)
    return (await _build_moderator_users_out(db, [target]))[0]
