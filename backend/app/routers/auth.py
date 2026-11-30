from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth_adapter import auth_adapter
from app.config import settings
from app.db import get_db
from app.models import User
from app.rate_limit import enforce_ip_rate_limit
from app.schemas import (
    AuthTokenOut,
    EsiaAuthorizeOut,
    EsiaCallbackIn,
    EsiaLoginIn,
    ModeratorLoginIn,
    SmsRequestIn,
    SmsRequestOut,
    SmsVerifyIn,
    UserOut,
)
from app.security import (
    create_access_token,
    get_current_user,
    mask_phone,
    normalize_phone,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])


def user_to_out(user: User) -> UserOut:
    return UserOut(
        id=user.id,
        full_name=user.full_name,
        masked_phone=user.masked_phone,
        masked_esia_oid=user.masked_esia_oid,
        is_esia_verified=user.is_esia_verified,
        auth_method=user.auth_method,
        points=user.points or 0,
        is_moderator=user.is_moderator,
    )


@router.post("/sms/request", response_model=SmsRequestOut, dependencies=[Depends(enforce_ip_rate_limit)])
async def request_sms_code(payload: SmsRequestIn):
    try:
        _, masked, code = auth_adapter.sms.request_code(payload.phone)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return SmsRequestOut(masked_phone=masked, demo_code=code, expires_in_seconds=300)


@router.post("/sms/verify", response_model=AuthTokenOut, dependencies=[Depends(enforce_ip_rate_limit)])
async def verify_sms_code(payload: SmsVerifyIn, db: AsyncSession = Depends(get_db)):
    try:
        phone_norm = auth_adapter.sms.verify_code(payload.phone, payload.code)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    user = await auth_adapter.upsert_sms_user(db, phone_norm, payload.full_name)
    token = create_access_token(user)
    return AuthTokenOut(access_token=token, user=user_to_out(user))


@router.get("/esia/authorize", response_model=EsiaAuthorizeOut, dependencies=[Depends(enforce_ip_rate_limit)])
async def esia_authorize(redirect_uri: str = Query(default="/api/auth/esia/callback")):
    return EsiaAuthorizeOut(**auth_adapter.esia.build_authorize_payload(redirect_uri=redirect_uri))


@router.get("/esia/callback", response_model=AuthTokenOut, dependencies=[Depends(enforce_ip_rate_limit)])
async def esia_callback_get(
    code: str = Query(..., min_length=4),
    state: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
):
    entry = auth_adapter.esia.exchange_code(code=code, state=state)
    user = await auth_adapter.upsert_esia_user(
        db,
        raw_phone=entry["phone"],
        raw_esia_oid=entry["esia_oid"],
        full_name=entry["full_name"],
    )
    return AuthTokenOut(access_token=create_access_token(user), user=user_to_out(user))


@router.post("/esia/callback", response_model=AuthTokenOut, dependencies=[Depends(enforce_ip_rate_limit)])
async def esia_callback_post(payload: EsiaCallbackIn, db: AsyncSession = Depends(get_db)):
    if payload.code:
        entry = auth_adapter.esia.exchange_code(code=payload.code, state=payload.state)
        raw_phone = entry["phone"]
        raw_oid = entry["esia_oid"]
        full_name = payload.full_name or entry["full_name"]
    elif payload.esia_oid and payload.phone:
        raw_phone = payload.phone
        raw_oid = payload.esia_oid
        full_name = payload.full_name
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Передайте code из /api/auth/esia/authorize либо пару esia_oid + phone.",
        )

    try:
        user = await auth_adapter.upsert_esia_user(
            db, raw_phone=raw_phone, raw_esia_oid=raw_oid, full_name=full_name
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    return AuthTokenOut(access_token=create_access_token(user), user=user_to_out(user))


@router.post("/esia/login", response_model=AuthTokenOut, dependencies=[Depends(enforce_ip_rate_limit)])
async def esia_direct_login(payload: EsiaLoginIn, db: AsyncSession = Depends(get_db)):
    """Compatibility ESIA endpoint accepting esia_oid + phone (no SNILS, 152-FZ compliant)."""
    try:
        user = await auth_adapter.upsert_esia_user(
            db,
            raw_phone=payload.phone,
            raw_esia_oid=payload.esia_oid,
            full_name=payload.full_name,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    return AuthTokenOut(access_token=create_access_token(user), user=user_to_out(user))


@router.post("/moderator/login", response_model=AuthTokenOut, dependencies=[Depends(enforce_ip_rate_limit)])
async def moderator_login(payload: ModeratorLoginIn, db: AsyncSession = Depends(get_db)):
    if payload.username != settings.moderator_username or payload.password != settings.moderator_password:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Неверный логин или пароль модератора.",
        )
    res = await db.execute(select(User).where(User.is_moderator.is_(True)).order_by(User.id))
    mod = res.scalars().first()
    if mod is None:
        phone_norm = normalize_phone("+79140000001")
        mod = User(
            phone_normalized=phone_norm,
            masked_phone=mask_phone(phone_norm),
            full_name="Модератор ОА г. Якутска",
            auth_method="sms",
            is_esia_verified=False,
            is_moderator=True,
        )
        db.add(mod)
        await db.commit()
        await db.refresh(mod)

    return AuthTokenOut(access_token=create_access_token(mod), user=user_to_out(mod))


@router.get("/me", response_model=UserOut)
async def get_me(user: User = Depends(get_current_user)):
    return user_to_out(user)
