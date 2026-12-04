from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Body, Depends, File, Form, HTTPException, Query, Request, UploadFile, status
from sqlalchemy import case, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db import get_db
from app.llm_adapter import normalize_category
from app.models import (
    Comment,
    District,
    Idea,
    IdeaPhoto,
    IdeaSupport,
    PointEvent,
    Survey,
    SurveyOption,
    User,
    Vote,
    VoteAuditAttempt,
)
from app.moderation import compute_is_quarantined, moderate_comment, moderate_idea, nsfw_adapter
from app.points import award_points
from app.rate_limit import (
    enforce_comment_rate_limit,
    enforce_idea_rate_limit,
    enforce_ip_rate_limit,
    enforce_vote_rate_limit,
)
from app.routers.auth import count_unread_decisions, user_to_out
from app.schemas import (
    CabinetOut,
    CommentCreateIn,
    CommentOut,
    DistrictOut,
    IdeaDetailOut,
    IdeaMapPinOut,
    IdeaOut,
    IdeaPhotoOut,
    IdeaVoteIn,
    IdeaVoteOut,
    IdeaVoteType,
    LeaderboardRowOut,
    MarkDecisionsSeenIn,
    MarkDecisionsSeenOut,
    PointEventOut,
    SurveyOptionOut,
    SurveyOut,
    VoteIn,
    VoteOut,
)
from app.security import (
    MAX_PHOTOS_PER_IDEA,
    ensure_user_not_blocked,
    generate_receipt_code,
    get_current_user,
    get_optional_user,
    hash_ip,
    mask_phone,
    save_sanitized_photo,
)

router = APIRouter(prefix="/api", tags=["public"])

PUBLIC_IDEA_STATUSES = ("published", "voting", "planned", "in_progress", "completed")


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


def _is_author(idea: Idea, user: User | None) -> bool:
    return user is not None and (
        idea.author_user_id == user.id or idea.author_phone == user.phone_normalized
    )


def _has_unread_decision(idea: Idea) -> bool:
    decision_utc = _as_utc(idea.decision_at)
    if decision_utc is None:
        return False
    seen_utc = _as_utc(idea.author_seen_at)
    return seen_utc is None or seen_utc < decision_utc


def _compute_decision_type(idea: Idea):
    if idea.status == "rejected":
        return "rejected"
    if idea.status == "merged":
        return "merged"
    if idea.official_reply:
        return "official_reply"
    if idea.status in PUBLIC_IDEA_STATUSES:
        return "published"
    return None


async def build_idea_out(
    db: AsyncSession,
    idea: Idea,
    current_user: User | None = None,
    include_report: bool = False,
) -> IdeaOut:
    my_vote: str | None = None
    if current_user and not current_user.is_blocked:
        sup = await db.execute(
            select(IdeaSupport.vote_type).where(
                IdeaSupport.idea_id == idea.id,
                IdeaSupport.phone_normalized == current_user.phone_normalized,
            )
        )
        raw_vote = sup.scalar_one_or_none()
        if raw_vote in ("for", "against"):
            my_vote = raw_vote

    linked_survey_id = (
        await db.execute(select(Survey.id).where(Survey.idea_id == idea.id).order_by(Survey.id))
    ).scalars().first()

    comments_count = (
        await db.execute(
            select(func.count(Comment.id)).where(
                Comment.idea_id == idea.id, Comment.status == "published"
            )
        )
    ).scalar_one()

    dup_title: str | None = None
    dup_title_sah: str | None = None
    dup_accessible = False
    if idea.duplicate_of_id:
        dup_row = (
            await db.execute(
                select(Idea.title, Idea.title_sah, Idea.status).where(Idea.id == idea.duplicate_of_id)
            )
        ).first()
        if dup_row:
            dup_title = dup_row.title
            dup_title_sah = dup_row.title_sah
            dup_accessible = dup_row.status in PUBLIC_IDEA_STATUSES

    unread_for_author = (
        _is_author(idea, current_user)
        and not bool(current_user and current_user.is_blocked)
        and _has_unread_decision(idea)
    )

    author_user_id: int | None = None
    author_name: str | None = None
    author_masked_phone: str | None = None
    if include_report:
        author_user_id = idea.author_user_id
        if idea.author_user_id is not None:
            author_row = (
                await db.execute(
                    select(User.full_name, User.masked_phone).where(User.id == idea.author_user_id)
                )
            ).first()
            if author_row is not None:
                author_name = author_row.full_name
                author_masked_phone = author_row.masked_phone
        elif idea.author_phone:
            author_row = (
                await db.execute(
                    select(User.id, User.full_name, User.masked_phone).where(
                        User.phone_normalized == idea.author_phone
                    )
                )
            ).first()
            if author_row is not None:
                author_user_id = author_row.id
                author_name = author_row.full_name
                author_masked_phone = author_row.masked_phone
        if author_masked_phone is None and idea.author_phone:
            try:
                author_masked_phone = mask_phone(idea.author_phone)
            except ValueError:
                author_masked_phone = idea.author_phone

    return IdeaOut(
        id=idea.id,
        district_id=idea.district_id,
        district_label=idea.district.label if idea.district else "",
        district_label_sah=idea.district.label_sah if idea.district else "",
        category=idea.category,
        title=idea.title,
        title_sah=idea.title_sah,
        description=idea.description,
        description_sah=idea.description_sah,
        latitude=float(idea.latitude) if idea.latitude is not None else None,
        longitude=float(idea.longitude) if idea.longitude is not None else None,
        status=idea.status,
        duplicate_of_id=idea.duplicate_of_id,
        duplicate_of_title=dup_title,
        duplicate_of_title_sah=dup_title_sah,
        duplicate_of_accessible=dup_accessible,
        rejection_reason=idea.rejection_reason,
        official_reply=idea.official_reply,
        official_reply_sah=idea.official_reply_sah,
        official_reply_at=idea.official_reply_at,
        decision_at=idea.decision_at,
        decision_type=_compute_decision_type(idea),
        has_unread_decision=unread_for_author,
        before_photo_url=idea.before_photo_url,
        after_photo_url=idea.after_photo_url,
        support_count=idea.support_count,
        against_count=idea.against_count or 0,
        supported_by_me=(my_vote == "for"),
        my_vote=my_vote,
        linked_survey_id=linked_survey_id,
        photos=[
            IdeaPhotoOut(
                id=p.id,
                url=p.url,
                content_type=p.content_type,
                size_bytes=p.size_bytes,
                nsfw_score=p.nsfw_score,
                nsfw_flagged=p.nsfw_flagged,
            )
            for p in idea.photos
        ],
        comments_count=comments_count,
        author_user_id=author_user_id,
        author_name=author_name,
        author_masked_phone=author_masked_phone,
        moderation_report=idea.moderation_report if include_report else None,
        is_quarantined=compute_is_quarantined(idea.moderation_report) if include_report else False,
        created_at=idea.created_at,
    )


def compute_percents(counts: list[int]) -> list[float]:
    total = sum(counts)
    if total <= 0:
        return [0.0 for _ in counts]
    percents = [round((cnt / total) * 100.0, 1) for cnt in counts]
    diff = round(100.0 - sum(percents), 1)
    if diff != 0.0 and counts:
        max_idx = max(range(len(counts)), key=lambda i: counts[i])
        percents[max_idx] = round(percents[max_idx] + diff, 1)
    return percents


async def build_survey_out(
    db: AsyncSession, survey: Survey, current_user: User | None = None
) -> SurveyOut:
    counts_rows = (
        await db.execute(
            select(Vote.option_id, func.count(Vote.id))
            .where(Vote.survey_id == survey.id)
            .group_by(Vote.option_id)
        )
    ).all()
    counts_map = {opt_id: int(cnt) for opt_id, cnt in counts_rows}
    total_votes = sum(counts_map.values())

    user_voted_option_id: int | None = None
    if current_user:
        cond = Vote.phone_normalized == current_user.phone_normalized
        if current_user.esia_oid:
            cond = or_(cond, Vote.esia_oid == current_user.esia_oid)
        stmt = select(Vote.option_id).where(Vote.survey_id == survey.id, cond)
        user_voted_option_id = (await db.execute(stmt)).scalars().first()

    raw_counts = [counts_map.get(opt.id, 0) for opt in survey.options]
    percents = compute_percents(raw_counts)

    options_out = [
        SurveyOptionOut(
            id=opt.id,
            text=opt.text,
            text_sah=opt.text_sah,
            votes_count=cnt,
            percent=pct,
        )
        for opt, cnt, pct in zip(survey.options, raw_counts, percents)
    ]

    return SurveyOut(
        id=survey.id,
        idea_id=survey.idea_id,
        district_id=survey.district_id,
        district_label=survey.district.label if survey.district else None,
        district_label_sah=survey.district.label_sah if survey.district else None,
        category=survey.category,
        question=survey.question,
        question_sah=survey.question_sah,
        description=survey.description,
        description_sah=survey.description_sah,
        status=survey.status,
        is_protected=bool(survey.is_protected or survey.id == 1),
        implementation_status=survey.implementation_status,
        decision_text=survey.decision_text,
        decision_text_sah=survey.decision_text_sah,
        before_photo_url=survey.before_photo_url,
        after_photo_url=survey.after_photo_url,
        starts_at=survey.starts_at,
        ends_at=survey.ends_at,
        total_votes=total_votes,
        already_voted=user_voted_option_id is not None,
        user_voted_option_id=user_voted_option_id,
        options=options_out,
    )


@router.get("/districts", response_model=list[DistrictOut])
async def list_districts(db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(District).order_by(District.id))).scalars().all()
    return [DistrictOut(id=d.id, slug=d.slug, label=d.label, label_sah=d.label_sah) for d in rows]


@router.get("/ideas", response_model=list[IdeaOut])
async def list_ideas(
    district_id: int | None = Query(default=None),
    category: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    q: str | None = Query(default=None),
    mine: bool = Query(default=False),
    db: AsyncSession = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
):
    stmt = (
        select(Idea)
        .options(selectinload(Idea.district), selectinload(Idea.photos))
        .order_by(Idea.created_at.desc())
    )
    if mine:
        if not current_user:
            raise HTTPException(status_code=401, detail="Требуется авторизация для просмотра своих идей.")
        ensure_user_not_blocked(current_user)
        stmt = stmt.where(
            or_(
                Idea.author_user_id == current_user.id,
                Idea.author_phone == current_user.phone_normalized,
            )
        )
    else:
        stmt = stmt.where(Idea.status.in_(PUBLIC_IDEA_STATUSES))

    if district_id:
        stmt = stmt.where(Idea.district_id == district_id)
    if category:
        norm_cat = normalize_category(category) or category
        stmt = stmt.where(Idea.category == norm_cat)
    if status_filter:
        stmt = stmt.where(Idea.status == status_filter)

    ideas = (await db.execute(stmt)).scalars().all()

    # Unicode-safe case-insensitive search (SQLite LIKE is ASCII-only for Cyrillic)
    if q and q.strip():
        needle = q.strip().lower()
        ideas = [
            idea
            for idea in ideas
            if needle in idea.title.lower()
            or needle in idea.description.lower()
            or needle in idea.title_sah.lower()
            or needle in idea.description_sah.lower()
        ]

    return [await build_idea_out(db, idea, current_user) for idea in ideas]


@router.get("/ideas/map", response_model=list[IdeaMapPinOut])
async def list_ideas_map(
    district_id: int | None = Query(default=None),
    category: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(Idea)
        .options(selectinload(Idea.district))
        .where(Idea.status.in_(PUBLIC_IDEA_STATUSES))
        .order_by(Idea.id.asc())
    )
    if district_id:
        stmt = stmt.where(Idea.district_id == district_id)
    if category:
        norm_cat = normalize_category(category) or category
        stmt = stmt.where(Idea.category == norm_cat)
    if status_filter:
        stmt = stmt.where(Idea.status == status_filter)

    ideas = (await db.execute(stmt)).scalars().all()
    survey_map_rows = (
        await db.execute(select(Survey.idea_id, Survey.id).where(Survey.idea_id.is_not(None)))
    ).all()
    survey_by_idea = {idea_id: survey_id for idea_id, survey_id in survey_map_rows}

    return [
        IdeaMapPinOut(
            id=idea.id,
            district_id=idea.district_id,
            district_label=idea.district.label if idea.district else "",
            district_label_sah=idea.district.label_sah if idea.district else "",
            category=idea.category,
            title=idea.title,
            title_sah=idea.title_sah,
            status=idea.status,
            latitude=float(idea.latitude) if idea.latitude is not None else None,
            longitude=float(idea.longitude) if idea.longitude is not None else None,
            support_count=idea.support_count,
            linked_survey_id=survey_by_idea.get(idea.id),
        )
        for idea in ideas
    ]


@router.post("/ideas", response_model=IdeaOut, status_code=status.HTTP_201_CREATED)
async def create_idea(
    request: Request,
    district_id: int = Form(...),
    category: str = Form(...),
    title: str = Form(...),
    description: str = Form(...),
    latitude: float | None = Form(default=None),
    longitude: float | None = Form(default=None),
    photos: list[UploadFile] = File(default=[]),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await enforce_idea_rate_limit(request, current_user.phone_normalized)

    norm_cat = normalize_category(category)
    if norm_cat is None:
        raise HTTPException(status_code=400, detail="Недопустимая категория инициативы.")
    if len(title.strip()) < 5 or len(description.strip()) < 10:
        raise HTTPException(
            status_code=400,
            detail="Заголовок (от 5 символов) и описание (от 10 символов) обязательны.",
        )
    if (latitude is None) != (longitude is None):
        raise HTTPException(status_code=400, detail="Укажите обе координаты (latitude и longitude) или оставьте пустыми.")
    if latitude is not None and not (-90.0 <= latitude <= 90.0 and -180.0 <= longitude <= 180.0):
        raise HTTPException(status_code=400, detail="Некорректные географические координаты.")

    district = (await db.execute(select(District).where(District.id == district_id))).scalar_one_or_none()
    if district is None:
        raise HTTPException(status_code=400, detail="Выбранный округ не найден.")

    valid_files = [f for f in photos if f and f.filename]
    if len(valid_files) > MAX_PHOTOS_PER_IDEA:
        raise HTTPException(
            status_code=400,
            detail=f"Можно прикрепить не более {MAX_PHOTOS_PER_IDEA} фотографий.",
        )

    saved_photos = []
    nsfw_results = []
    for f in valid_files:
        orig_name = f.filename or ""
        filename, url, ctype, size_bytes, clean_bytes = await save_sanitized_photo(f)
        nsfw = nsfw_adapter.score_image(clean_bytes, filename=orig_name)
        saved_photos.append((filename, url, ctype, size_bytes, nsfw["nsfw_score"], nsfw["is_nsfw_flagged"]))
        nsfw_results.append(nsfw)

    report = await moderate_idea(
        db,
        district_id=district_id,
        category=norm_cat,
        title=title.strip(),
        description=description.strip(),
        latitude=latitude,
        longitude=longitude,
        photo_results=nsfw_results,
    )

    idea = Idea(
        author_user_id=current_user.id,
        author_phone=current_user.phone_normalized,
        district_id=district_id,
        category=norm_cat,
        title=title.strip(),
        description=description.strip(),
        latitude=latitude,
        longitude=longitude,
        status="pending_moderation",
        moderation_report=report,
    )
    db.add(idea)
    await db.flush()

    for filename, url, ctype, size_bytes, nsfw_score, nsfw_flagged in saved_photos:
        db.add(
            IdeaPhoto(
                idea_id=idea.id,
                filename=filename,
                url=url,
                content_type=ctype,
                size_bytes=size_bytes,
                nsfw_score=nsfw_score,
                nsfw_flagged=nsfw_flagged,
            )
        )

    await db.commit()
    loaded = (
        await db.execute(
            select(Idea)
            .options(selectinload(Idea.district), selectinload(Idea.photos))
            .where(Idea.id == idea.id)
        )
    ).scalar_one()
    return await build_idea_out(
        db, loaded, current_user, include_report=bool(current_user.is_moderator)
    )


@router.get("/ideas/{idea_id}", response_model=IdeaDetailOut)
async def get_idea_detail(
    idea_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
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

    viewer = None if (current_user and current_user.is_blocked) else current_user
    is_author = _is_author(idea, viewer)
    if idea.status in ("pending_moderation", "rejected", "merged") and not (
        is_author or (viewer and viewer.is_moderator)
    ):
        raise HTTPException(status_code=404, detail="Инициатива находится на модерации.")

    if is_author and _has_unread_decision(idea):
        idea.author_seen_at = datetime.now(timezone.utc)
        await db.commit()

    base = await build_idea_out(
        db, idea, viewer, include_report=bool(viewer and viewer.is_moderator)
    )
    comments = (
        await db.execute(
            select(Comment)
            .where(Comment.idea_id == idea.id, Comment.status == "published")
            .order_by(Comment.created_at.asc())
        )
    ).scalars().all()

    return IdeaDetailOut(
        **base.model_dump(),
        comments=[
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
            for c in comments
        ],
    )


def _apply_idea_vote_transition(
    idea: Idea,
    existing: IdeaSupport | None,
    phone_normalized: str,
    desired_vote: IdeaVoteType,
    db: AsyncSession,
) -> bool:
    if existing is None:
        db.add(
            IdeaSupport(
                idea_id=idea.id,
                phone_normalized=phone_normalized,
                vote_type=desired_vote,
            )
        )
        if desired_vote == "for":
            idea.support_count = (idea.support_count or 0) + 1
        else:
            idea.against_count = (idea.against_count or 0) + 1
        return True
    if existing.vote_type == desired_vote:
        return False
    if existing.vote_type == "for":
        idea.support_count = max(0, (idea.support_count or 0) - 1)
        idea.against_count = (idea.against_count or 0) + 1
    else:
        idea.against_count = max(0, (idea.against_count or 0) - 1)
        idea.support_count = (idea.support_count or 0) + 1
    existing.vote_type = desired_vote
    return True


@router.post(
    "/ideas/{idea_id}/support",
    response_model=IdeaVoteOut,
    dependencies=[Depends(enforce_ip_rate_limit)],
)
async def support_idea(
    idea_id: int,
    payload: IdeaVoteIn | None = Body(default=None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    desired_vote: IdeaVoteType = payload.vote_type if payload is not None else "for"
    user_phone = current_user.phone_normalized
    idea: Idea | None = None

    for attempt in range(2):
        idea = (await db.execute(select(Idea).where(Idea.id == idea_id))).scalar_one_or_none()
        if idea is None or idea.status not in PUBLIC_IDEA_STATUSES:
            raise HTTPException(status_code=404, detail="Инициатива не найдена.")

        existing = (
            await db.execute(
                select(IdeaSupport).where(
                    IdeaSupport.idea_id == idea_id,
                    IdeaSupport.phone_normalized == user_phone,
                )
            )
        ).scalar_one_or_none()

        if not _apply_idea_vote_transition(idea, existing, user_phone, desired_vote, db):
            break
        try:
            await db.commit()
            break
        except IntegrityError:
            await db.rollback()
            if attempt == 1:
                raise

    assert idea is not None
    return IdeaVoteOut(
        idea_id=idea_id,
        support_count=idea.support_count or 0,
        against_count=idea.against_count or 0,
        supported_by_me=(desired_vote == "for"),
        my_vote=desired_vote,
    )


@router.post(
    "/ideas/{idea_id}/comments",
    response_model=CommentOut,
    status_code=status.HTTP_201_CREATED,
)
async def create_comment(
    idea_id: int,
    payload: CommentCreateIn,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await enforce_comment_rate_limit(request, current_user.phone_normalized)

    idea = (await db.execute(select(Idea).where(Idea.id == idea_id))).scalar_one_or_none()
    if idea is None or idea.status not in PUBLIC_IDEA_STATUSES:
        raise HTTPException(status_code=404, detail="Инициатива недоступна для комментариев.")

    clean_body = payload.body.strip()
    normalized_body = " ".join(clean_body.split()).lower()
    cutoff = datetime.now(timezone.utc) - timedelta(minutes=5)
    recent_comments = (
        await db.execute(
            select(Comment.body, Comment.created_at)
            .where(Comment.idea_id == idea_id, Comment.author_user_id == current_user.id)
            .order_by(Comment.created_at.desc())
            .limit(20)
        )
    ).all()
    for prev_body, prev_dt in recent_comments:
        prev_aware = _as_utc(prev_dt)
        if prev_aware is not None and prev_aware >= cutoff:
            if " ".join((prev_body or "").strip().split()).lower() == normalized_body:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Вы уже отправили такой же комментарий.",
                )

    mod = moderate_comment(clean_body)
    comment = Comment(
        idea_id=idea_id,
        author_user_id=current_user.id,
        author_name=current_user.full_name,
        body=clean_body,
        status=mod["status"],
        toxicity_score=mod["toxicity_score"],
        moderation_reason=mod["reason"],
    )
    db.add(comment)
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


@router.get("/surveys", response_model=list[SurveyOut])
async def list_surveys(
    district_id: int | None = Query(default=None),
    category: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    db: AsyncSession = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
):
    pinned_first = case((Survey.id == 1, 0), else_=1)
    active_first = case((Survey.status == "active", 0), else_=1)
    stmt = (
        select(Survey)
        .options(selectinload(Survey.options), selectinload(Survey.district))
        .order_by(pinned_first, active_first, Survey.id.asc())
    )
    if district_id:
        stmt = stmt.where(Survey.district_id == district_id)
    if category:
        norm_cat = normalize_category(category) or category
        stmt = stmt.where(Survey.category == norm_cat)
    if status_filter:
        stmt = stmt.where(Survey.status == status_filter)

    surveys = (await db.execute(stmt)).scalars().all()
    return [await build_survey_out(db, s, current_user) for s in surveys]


@router.get("/surveys/{survey_id}", response_model=SurveyOut)
async def get_survey(
    survey_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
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
    return await build_survey_out(db, survey, current_user)


@router.post("/surveys/{survey_id}/vote", response_model=VoteOut)
async def cast_vote(
    survey_id: int,
    payload: VoteIn,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # Strictly derive user_id, phone_normalized, esia_oid from JWT/session (current_user)
    await enforce_vote_rate_limit(request, current_user.phone_normalized)

    survey = (
        await db.execute(
            select(Survey)
            .options(selectinload(Survey.options), selectinload(Survey.district))
            .where(Survey.id == survey_id)
        )
    ).scalar_one_or_none()
    if survey is None:
        raise HTTPException(status_code=404, detail="Опрос не найден.")
    if survey.status != "active":
        raise HTTPException(status_code=400, detail="Голосование по этому опросу уже завершено.")

    valid_opt_ids = {opt.id for opt in survey.options}
    if payload.option_id not in valid_opt_ids:
        raise HTTPException(status_code=400, detail="Выбран неверный вариант ответа.")

    ip_digest = hash_ip(request)
    # Snapshot user scalar fields before any potential rollback (which expires ORM objects)
    user_id = current_user.id
    user_phone_norm = current_user.phone_normalized
    user_masked_phone = current_user.masked_phone
    user_esia_oid = current_user.esia_oid
    user_masked_esia_oid = current_user.masked_esia_oid
    user_district_id = current_user.district_id

    # Pre-check for accurate audit reason (DB UNIQUE constraints still enforce race-condition safety)
    dup_phone = (
        await db.execute(
            select(Vote.id).where(
                Vote.survey_id == survey_id,
                Vote.phone_normalized == user_phone_norm,
            )
        )
    ).scalar_one_or_none()

    dup_esia = None
    if user_esia_oid:
        dup_esia = (
            await db.execute(
                select(Vote.id).where(
                    Vote.survey_id == survey_id,
                    Vote.esia_oid == user_esia_oid,
                )
            )
        ).scalar_one_or_none()

    if dup_phone is not None or dup_esia is not None:
        reason = "duplicate_phone" if dup_phone is not None else "duplicate_esia_oid"
        db.add(
            VoteAuditAttempt(
                survey_id=survey_id,
                masked_phone=user_masked_phone,
                masked_esia_oid=user_masked_esia_oid,
                reason=reason,
                ip_hash=ip_digest,
            )
        )
        await db.commit()
        msg = (
            "Вы уже проголосовали в этом опросе (повтор по номеру телефона запрещён)."
            if reason == "duplicate_phone"
            else "Вы уже проголосовали в этом опросе (повтор по идентификатору ЕСИА запрещён)."
        )
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=msg)

    vote: Vote | None = None
    rolled_back = False
    for attempt in range(5):
        candidate_code = generate_receipt_code(survey_id)
        vote = Vote(
            survey_id=survey_id,
            option_id=payload.option_id,
            user_id=user_id,
            district_id=user_district_id,
            receipt_code=candidate_code,
            phone_normalized=user_phone_norm,
            masked_phone=user_masked_phone,
            esia_oid=user_esia_oid,
            masked_esia_oid=user_masked_esia_oid,
            ip_hash=ip_digest,
        )
        db.add(vote)
        try:
            await db.flush()
            break
        except IntegrityError as exc:
            await db.rollback()
            rolled_back = True
            err_text = str(exc).lower()
            if "receipt_code" in err_text and attempt < 4:
                continue
            reason = "duplicate_esia_oid" if "esia_oid" in err_text else "duplicate_phone"
            db.add(
                VoteAuditAttempt(
                    survey_id=survey_id,
                    masked_phone=user_masked_phone,
                    masked_esia_oid=user_masked_esia_oid,
                    reason=reason,
                    ip_hash=ip_digest,
                )
            )
            await db.commit()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Повторное голосование заблокировано системой защиты.",
            )

    assert vote is not None
    receipt_code = vote.receipt_code
    voted_at = vote.created_at
    points_awarded = await award_points(db, user_id, "vote_cast", survey_id)
    await db.commit()

    if rolled_back:
        survey = (
            await db.execute(
                select(Survey)
                .options(selectinload(Survey.options), selectinload(Survey.district))
                .where(Survey.id == survey_id)
            )
        ).scalar_one()
        current_user = (await db.execute(select(User).where(User.id == user_id))).scalar_one()

    district = None
    if user_district_id is not None:
        district = (
            await db.execute(select(District).where(District.id == user_district_id))
        ).scalar_one_or_none()

    updated = await build_survey_out(db, survey, current_user)
    return VoteOut(
        survey_id=survey_id,
        option_id=payload.option_id,
        points_awarded=points_awarded,
        message="Ваш голос учтён!",
        receipt_code=receipt_code,
        voted_at=voted_at,
        district_id=district.id if district else None,
        district_label=district.label if district else None,
        district_label_sah=district.label_sah if district else None,
        survey=updated,
    )


@router.get("/results", response_model=list[SurveyOut])
async def list_public_results(
    district_id: int | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
):
    """Public outcomes & decisions screen (no auth required), including Before/After photos."""
    stmt = (
        select(Survey)
        .options(selectinload(Survey.options), selectinload(Survey.district))
        .where(or_(Survey.status == "closed", Survey.implementation_status == "completed"))
        .order_by(Survey.ends_at.desc(), Survey.id.desc())
    )
    if district_id:
        stmt = stmt.where(Survey.district_id == district_id)
    surveys = (await db.execute(stmt)).scalars().all()
    return [await build_survey_out(db, s, None) for s in surveys]


@router.get("/leaderboard", response_model=list[LeaderboardRowOut])
async def get_leaderboard(
    district_id: int | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(User).where(User.is_moderator.is_(False))

    if district_id is not None:
        idea_authors = select(Idea.author_user_id).where(
            Idea.district_id == district_id, Idea.author_user_id.is_not(None)
        )
        survey_voters = (
            select(Vote.user_id)
            .join(Survey, Vote.survey_id == Survey.id)
            .where(Survey.district_id == district_id, Vote.user_id.is_not(None))
        )
        stmt = stmt.where(or_(User.id.in_(idea_authors), User.id.in_(survey_voters)))

    users = (
        await db.execute(stmt.order_by(User.points.desc(), User.id.asc()).limit(limit))
    ).scalars().all()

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
        LeaderboardRowOut(
            rank=idx,
            user_id=u.id,
            full_name=u.full_name,
            masked_phone=u.masked_phone,
            is_esia_verified=u.is_esia_verified,
            points=u.points or 0,
            ideas_count=ideas_counts.get(u.id, 0),
            votes_count=votes_counts.get(u.id, 0),
        )
        for idx, u in enumerate(users, start=1)
    ]


@router.post("/ideas/decisions/mark-seen", response_model=MarkDecisionsSeenOut)
async def mark_decisions_seen(
    payload: MarkDecisionsSeenIn | None = Body(default=None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    stmt = select(Idea).where(
        or_(
            Idea.author_user_id == current_user.id,
            Idea.author_phone == current_user.phone_normalized,
        ),
        Idea.decision_at.is_not(None),
        or_(
            Idea.author_seen_at.is_(None),
            Idea.author_seen_at < Idea.decision_at,
        ),
    )
    if payload and payload.idea_ids is not None:
        if not payload.idea_ids:
            remaining = await count_unread_decisions(db, current_user)
            return MarkDecisionsSeenOut(marked_count=0, unread_decisions_count=remaining)
        stmt = stmt.where(Idea.id.in_(payload.idea_ids))

    ideas = (await db.execute(stmt)).scalars().all()
    now = datetime.now(timezone.utc)
    for idea in ideas:
        idea.author_seen_at = now
    if ideas:
        await db.commit()

    remaining = await count_unread_decisions(db, current_user)
    return MarkDecisionsSeenOut(marked_count=len(ideas), unread_decisions_count=remaining)


@router.get("/cabinet", response_model=CabinetOut)
async def get_cabinet(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ideas = (
        await db.execute(
            select(Idea)
            .options(selectinload(Idea.district), selectinload(Idea.photos))
            .where(
                or_(
                    Idea.author_user_id == current_user.id,
                    Idea.author_phone == current_user.phone_normalized,
                )
            )
            .order_by(Idea.created_at.desc())
        )
    ).scalars().all()

    vote_cond = Vote.phone_normalized == current_user.phone_normalized
    if current_user.esia_oid:
        vote_cond = or_(vote_cond, Vote.esia_oid == current_user.esia_oid)

    votes_rows = (
        await db.execute(
            select(Vote, Survey, SurveyOption, District)
            .join(Survey, Vote.survey_id == Survey.id)
            .join(SurveyOption, Vote.option_id == SurveyOption.id)
            .outerjoin(District, Vote.district_id == District.id)
            .where(vote_cond)
            .order_by(Vote.created_at.desc())
        )
    ).all()

    my_votes = [
        {
            "survey_id": survey.id,
            "question": survey.question,
            "question_sah": survey.question_sah,
            "status": survey.status,
            "implementation_status": survey.implementation_status,
            "chosen_option": opt.text,
            "chosen_option_sah": opt.text_sah,
            "voted_at": vote.created_at.isoformat(),
            "receipt_code": vote.receipt_code,
            "district_id": vote.district_id,
            "district_label": district.label if district else None,
            "district_label_sah": district.label_sah if district else None,
        }
        for vote, survey, opt, district in votes_rows
    ]

    events = (
        await db.execute(
            select(PointEvent)
            .where(PointEvent.user_id == current_user.id)
            .order_by(PointEvent.created_at.desc())
        )
    ).scalars().all()

    return CabinetOut(
        user=await user_to_out(db, current_user),
        my_ideas=[await build_idea_out(db, i, current_user) for i in ideas],
        my_votes=my_votes,
        point_events=[
            PointEventOut(
                id=e.id,
                event_type=e.event_type,
                points=e.points,
                entity_id=e.entity_id,
                created_at=e.created_at,
            )
            for e in events
        ],
    )
