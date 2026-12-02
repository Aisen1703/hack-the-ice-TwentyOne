from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db import get_db
from app.llm_adapter import normalize_category
from app.models import (
    Comment,
    Idea,
    IdeaSupport,
    Survey,
    SurveyOption,
    User,
    Vote,
    VoteAuditAttempt,
)
from app.points import award_points
from app.routers.public import build_idea_out, build_survey_out
from app.schemas import (
    AuditAttemptRow,
    AuditVoteRow,
    CommentOut,
    IdeaOut,
    ModeratorCommentActionIn,
    ModeratorMergeIn,
    ModeratorMergeOut,
    ModeratorPublishIn,
    ModeratorRejectIn,
    ModeratorUserBlockIn,
    ModeratorUserOut,
    OfficialReplyIn,
    SurveyAuditOut,
    SurveyCreateIn,
    SurveyOut,
    SurveyUpdateIn,
)
from app.security import get_current_moderator

router = APIRouter(
    prefix="/api/moderator",
    tags=["moderator"],
    dependencies=[Depends(get_current_moderator)],
)

PROTECTED_SURVEY_ID = 1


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

    transferred = 0
    for sup in source_supports:
        if sup.phone_normalized not in existing_target_phones:
            db.add(IdeaSupport(idea_id=target.id, phone_normalized=sup.phone_normalized))
            existing_target_phones.add(sup.phone_normalized)
            transferred += 1
        await db.delete(sup)

    # Also add author's implicit support if not already counted on target
    if source.author_phone and source.author_phone not in existing_target_phones:
        db.add(IdeaSupport(idea_id=target.id, phone_normalized=source.author_phone))
        existing_target_phones.add(source.author_phone)
        transferred += 1

    target.support_count = (target.support_count or 0) + transferred
    source.duplicate_of_id = target.id
    source.status = "merged"
    source.rejection_reason = None
    source.decision_at = datetime.now(timezone.utc)

    report = dict(source.moderation_report or {})
    report["merge_audit"] = {
        "merged_by_user_id": mod.id,
        "target_idea_id": target.id,
        "transferred_supports": transferred,
        "merged_at": datetime.now(timezone.utc).isoformat(),
    }
    source.moderation_report = report

    await db.commit()
    return ModeratorMergeOut(
        merged_idea_id=source.id,
        target_idea_id=target.id,
        transferred_supports=transferred,
        target_support_count=target.support_count,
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

    idea.status = "rejected"
    idea.rejection_reason = payload.reason.strip()
    idea.decision_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(idea)
    return await build_idea_out(db, idea, mod, include_report=True)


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


@router.get("/audit/{survey_id}", response_model=SurveyAuditOut)
async def get_survey_audit(survey_id: int, db: AsyncSession = Depends(get_db)):
    survey = (await db.execute(select(Survey).where(Survey.id == survey_id))).scalar_one_or_none()
    if survey is None:
        raise HTTPException(status_code=404, detail="Опрос не найден.")

    vote_rows = (
        await db.execute(
            select(Vote, SurveyOption.text)
            .join(SurveyOption, Vote.option_id == SurveyOption.id)
            .where(Vote.survey_id == survey_id)
            .order_by(Vote.created_at.desc())
        )
    ).all()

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
        total_votes=len(vote_rows),
        unique_in_db=int(unique_phones),
        blocked_attempts=len(attempts),
        votes=[
            AuditVoteRow(
                id=v.id,
                masked_phone=v.masked_phone,
                masked_esia_oid=v.masked_esia_oid,
                option_text=opt_text,
                created_at=v.created_at,
            )
            for v, opt_text in vote_rows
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
