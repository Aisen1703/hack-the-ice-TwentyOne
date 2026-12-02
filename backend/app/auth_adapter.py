import random
import secrets
import time
from dataclasses import dataclass

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import User
from app.security import ensure_user_not_blocked, mask_esia_oid, mask_phone, normalize_esia_oid, normalize_phone


@dataclass(frozen=True)
class DemoEsiaProfile:
    esia_oid: str
    full_name: str
    phone: str
    description: str


DEMO_ESIA_PROFILES: list[DemoEsiaProfile] = [
    DemoEsiaProfile(
        esia_oid="urn:esia:sbj_id:1000001001",
        full_name="Сардана Николаева",
        phone="+79141110001",
        description="Подтверждённая учётная запись ЕСИА (Автодорожный округ)",
    ),
    DemoEsiaProfile(
        esia_oid="urn:esia:sbj_id:1000001003",
        full_name="Айтал Егоров",
        phone="+79141110003",
        description="Подтверждённая учётная запись ЕСИА (Сайсарский округ)",
    ),
    DemoEsiaProfile(
        esia_oid="urn:esia:sbj_id:1000001007",
        full_name="Туяра Семёнова",
        phone="+79141110007",
        description="Подтверждённая учётная запись ЕСИА (Центральный округ)",
    ),
]


class DemoSmsAdapter:
    """SMS OTP demo adapter (in-memory TTL store; swap for Redis + SMS gateway in prod)."""

    def __init__(self, ttl_seconds: int = 300) -> None:
        self._ttl = ttl_seconds
        # shortcut: in-memory SMS OTP store for hackathon demo; replace with Redis + SMS gateway in prod
        self._codes: dict[str, tuple[str, float]] = {}

    def reset(self) -> None:
        self._codes.clear()

    def request_code(self, raw_phone: str) -> tuple[str, str, str]:
        phone_norm = normalize_phone(raw_phone)
        code = f"{random.randint(1000, 9999)}"
        self._codes[phone_norm] = (code, time.time() + self._ttl)
        return phone_norm, mask_phone(phone_norm), code

    def verify_code(self, raw_phone: str, code: str) -> str:
        phone_norm = normalize_phone(raw_phone)
        entry = self._codes.get(phone_norm)
        if not entry or entry[1] < time.time() or entry[0] != code.strip():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Неверный или просроченный SMS-код.",
            )
        self._codes.pop(phone_norm, None)
        return phone_norm


class MockEsiaOAuth2Adapter:
    """Mock ESIA OAuth2 (authorize -> callback?code=) returning depersonalized esia_oid without SNILS (152-FZ)."""

    def __init__(self, ttl_seconds: int = 300) -> None:
        self._ttl = ttl_seconds
        # shortcut: in-memory OAuth2 code/state store for hackathon demo; use Redis in multi-replica prod
        self._codes: dict[str, dict] = {}

    def reset(self) -> None:
        self._codes.clear()

    def build_authorize_payload(self, redirect_uri: str = "/api/auth/esia/callback") -> dict:
        state = secrets.token_urlsafe(16)
        expires_at = time.time() + self._ttl
        profiles_out = []
        for prof in DEMO_ESIA_PROFILES:
            code = f"esia_demo_{secrets.token_urlsafe(12)}"
            phone_norm = normalize_phone(prof.phone)
            self._codes[code] = {
                "esia_oid": prof.esia_oid,
                "phone": phone_norm,
                "full_name": prof.full_name,
                "state": state,
                "expires_at": expires_at,
            }
            profiles_out.append(
                {
                    "esia_oid": prof.esia_oid,
                    "masked_esia_oid": mask_esia_oid(prof.esia_oid),
                    "full_name": prof.full_name,
                    "phone": prof.phone,
                    "masked_phone": mask_phone(phone_norm),
                    "description": prof.description,
                    "code": code,
                    "state": state,
                    "callback_url": f"{redirect_uri}?code={code}&state={state}",
                }
            )
        return {
            "provider": "mock-esia-oauth2",
            "state": state,
            "redirect_uri": redirect_uri,
            "expires_in_seconds": self._ttl,
            "profiles": profiles_out,
        }

    def exchange_code(self, code: str, state: str | None = None) -> dict:
        entry = self._codes.get(code.strip())
        if not entry or entry["expires_at"] < time.time():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Код авторизации ЕСИА недействителен или истёк.",
            )
        if state and entry["state"] != state:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Несоответствие параметра state ЕСИА OAuth2.",
            )
        self._codes.pop(code.strip(), None)
        return entry


class AuthAdapter:
    """Unified auth facade isolating SMS-demo and Mock ESIA OAuth2 behind a single interface."""

    def __init__(self) -> None:
        self.sms = DemoSmsAdapter()
        self.esia = MockEsiaOAuth2Adapter()

    def reset(self) -> None:
        self.sms.reset()
        self.esia.reset()

    async def upsert_sms_user(
        self, db: AsyncSession, phone_norm: str, full_name: str | None = None
    ) -> User:
        user = (
            await db.execute(select(User).where(User.phone_normalized == phone_norm))
        ).scalar_one_or_none()
        if user is None:
            user = User(
                phone_normalized=phone_norm,
                masked_phone=mask_phone(phone_norm),
                full_name=(full_name or "").strip() or "Житель Якутска",
                auth_method="sms",
                is_esia_verified=False,
                is_moderator=False,
            )
            db.add(user)
            await db.commit()
            await db.refresh(user)
        else:
            ensure_user_not_blocked(user)
            if full_name and full_name.strip():
                user.full_name = full_name.strip()
                await db.commit()
                await db.refresh(user)
        return user

    async def upsert_esia_user(
        self,
        db: AsyncSession,
        raw_phone: str,
        raw_esia_oid: str,
        full_name: str | None = None,
    ) -> User:
        phone_norm = normalize_phone(raw_phone)
        esia_oid = normalize_esia_oid(raw_esia_oid)
        masked_oid = mask_esia_oid(esia_oid)

        user_by_oid = (
            await db.execute(select(User).where(User.esia_oid == esia_oid))
        ).scalar_one_or_none()
        user_by_phone = (
            await db.execute(select(User).where(User.phone_normalized == phone_norm))
        ).scalar_one_or_none()

        if user_by_oid is not None and user_by_phone is not None and user_by_oid.id != user_by_phone.id:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Этот идентификатор ЕСИА уже привязан к другой учётной записи.",
            )

        user = user_by_oid or user_by_phone
        if user is None:
            user = User(
                phone_normalized=phone_norm,
                masked_phone=mask_phone(phone_norm),
                esia_oid=esia_oid,
                masked_esia_oid=masked_oid,
                is_esia_verified=True,
                full_name=(full_name or "").strip() or "Житель Якутска (ЕСИА)",
                auth_method="esia",
                is_moderator=False,
            )
            db.add(user)
        else:
            ensure_user_not_blocked(user)
            # Keep 1 account per esia_oid; if citizen updated phone in ESIA, sync phone while preserving esia_oid
            user.phone_normalized = phone_norm
            user.masked_phone = mask_phone(phone_norm)
            user.esia_oid = esia_oid
            user.masked_esia_oid = masked_oid
            user.is_esia_verified = True
            user.auth_method = "esia"
            if full_name and full_name.strip():
                user.full_name = full_name.strip()

        await db.commit()
        await db.refresh(user)
        return user


auth_adapter = AuthAdapter()
