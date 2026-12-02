import hashlib
import io
import re
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import jwt
from fastapi import Depends, HTTPException, Request, UploadFile, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from PIL import Image, ImageOps
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.db import get_db
from app.models import User

bearer_scheme = HTTPBearer(auto_error=False)

ALLOWED_IMAGE_TYPES = {
    "image/jpeg": ("JPEG", ".jpg"),
    "image/png": ("PNG", ".png"),
    "image/webp": ("WEBP", ".webp"),
}
ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
MAX_PHOTO_SIZE = 5 * 1024 * 1024  # 5 MB
MAX_PHOTOS_PER_IDEA = 3
RECEIPT_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"


def generate_receipt_code(survey_id: int) -> str:
    """Generate short depersonalized vote receipt code YKT-XX-XXXXXX."""
    suffix = "".join(secrets.choice(RECEIPT_ALPHABET) for _ in range(6))
    return f"YKT-{survey_id:02d}-{suffix}"


def normalize_phone(raw: str) -> str:
    """Normalize Russian phone formats (+7, 8, 7, spaces, parens, dashes) to 7XXXXXXXXXX."""
    digits = re.sub(r"\D", "", raw or "")
    if len(digits) == 10 and digits.startswith("9"):
        digits = "7" + digits
    elif len(digits) == 11 and digits.startswith("8"):
        digits = "7" + digits[1:]
    if len(digits) != 11 or not digits.startswith("7"):
        raise ValueError("Некорректный номер телефона. Укажите российский номер (+7 / 8).")
    return digits


def mask_phone(normalized_phone: str) -> str:
    p = normalize_phone(normalized_phone)
    return f"+7 {p[1:4]} ***-**-{p[9:11]}"


def normalize_esia_oid(raw: str) -> str:
    """Normalize depersonalized ESIA subject identifier (152-FZ compliant, no SNILS)."""
    cleaned = (raw or "").strip()
    if not cleaned:
        raise ValueError("Идентификатор ЕСИА (esia_oid) обязателен.")
    if not cleaned.startswith("urn:esia:sbj_id:"):
        cleaned = f"urn:esia:sbj_id:{re.sub(r'[^a-zA-Z0-9_-]', '', cleaned)}"
    suffix = cleaned.removeprefix("urn:esia:sbj_id:")
    if len(suffix) < 4:
        raise ValueError("Некорректный формат идентификатора ЕСИА (esia_oid).")
    return cleaned


def mask_esia_oid(esia_oid: str | None) -> str | None:
    if not esia_oid:
        return None
    suffix = esia_oid.split(":")[-1]
    if len(suffix) <= 4:
        return f"esia:****{suffix}"
    return f"esia:***{suffix[-4:]}"


def hash_ip(request: Request | None) -> str | None:
    if not request or not request.client or not request.client.host:
        return None
    return hashlib.sha256(f"{settings.jwt_secret}:{request.client.host}".encode("utf-8")).hexdigest()


def create_access_token(user: User) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user.id),
        "phone_normalized": user.phone_normalized,
        "esia_oid": user.esia_oid,
        "is_esia_verified": user.is_esia_verified,
        "mod": user.is_moderator,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(days=7)).timestamp()),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm="HS256")


def decode_access_token(token: str) -> dict[str, Any]:
    try:
        return jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Сессия недействительна или истекла. Войдите снова.",
        ) from exc


BLOCKED_USER_DETAIL = "Доступ к порталу ограничен модератором."


def ensure_user_not_blocked(user: User) -> None:
    if user.is_blocked:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=BLOCKED_USER_DETAIL,
        )


async def get_optional_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
) -> User | None:
    if not creds:
        return None
    payload = decode_access_token(creds.credentials)
    user_id = int(payload["sub"])
    res = await db.execute(select(User).where(User.id == user_id))
    return res.scalar_one_or_none()


async def get_current_user(user: User | None = Depends(get_optional_user)) -> User:
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Требуется авторизация по телефону или через ЕСИА.",
        )
    ensure_user_not_blocked(user)
    return user


async def get_current_moderator(user: User = Depends(get_current_user)) -> User:
    if not user.is_moderator:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Доступ только для модераторов портала.",
        )
    return user


async def save_sanitized_photo(
    file: UploadFile,
    upload_dir: Path | None = None,
) -> tuple[str, str, str, int, bytes]:
    """Validate JPEG/PNG/WebP <=5MB, strip EXIF/metadata via Pillow, save to disk."""
    orig_name = file.filename or ""
    if orig_name:
        if ".." in orig_name or "/" in orig_name or "\\" in orig_name or "\x00" in orig_name:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Недопустимое имя файла изображения.",
            )
        if Path(orig_name).suffix.lower() not in ALLOWED_IMAGE_EXTENSIONS:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Допустимы только изображения JPEG, PNG или WebP.",
            )

    content_type = (file.content_type or "").lower()
    if content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Допустимы только изображения JPEG, PNG или WebP.",
        )

    raw_bytes = await file.read(MAX_PHOTO_SIZE + 1)
    if not raw_bytes:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Файл изображения пуст.")
    if len(raw_bytes) > MAX_PHOTO_SIZE:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Размер одного фото не должен превышать 5 МБ.",
        )

    pil_format, ext = ALLOWED_IMAGE_TYPES[content_type]
    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            if img.format not in {"JPEG", "PNG", "WEBP"}:
                raise ValueError("Unsupported image format")
            img = ImageOps.exif_transpose(img)
            # Rebuild pixel buffer from scratch so no EXIF, GPS, or ancillary metadata survives
            target_mode = "RGB" if pil_format == "JPEG" else ("RGBA" if img.mode in ("RGBA", "LA", "P") else "RGB")
            converted = img.convert(target_mode)
            clean = Image.frombytes(target_mode, converted.size, converted.tobytes())
            out = io.BytesIO()
            save_kwargs: dict[str, Any] = {"quality": 88} if pil_format in ("JPEG", "WEBP") else {"optimize": True}
            clean.save(out, format=pil_format, **save_kwargs)
            clean_bytes = out.getvalue()
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Не удалось обработать изображение. Проверьте формат файла.",
        ) from exc

    target_dir = upload_dir or Path(settings.upload_dir)
    target_dir.mkdir(parents=True, exist_ok=True)
    filename = f"{uuid.uuid4().hex}{ext}"
    dest = target_dir / filename
    dest.write_bytes(clean_bytes)
    return filename, f"/uploads/{filename}", content_type, len(clean_bytes), clean_bytes
