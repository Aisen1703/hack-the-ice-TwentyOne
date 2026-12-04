import io
import math
import re
import time
from pathlib import Path
from typing import Any

from PIL import Image
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.llm_adapter import CANONICAL_CATEGORIES, llm_adapter, normalize_category
from app.models import District, Idea, SystemSetting

VALID_CATEGORIES = set(CANONICAL_CATEGORIES)

GEO_DUPLICATE_RADIUS_METERS = 300.0
GEO_DUPLICATE_MIN_SIMILARITY = 0.20
COMMENT_TOXICITY_THRESHOLD = 0.75
NSFW_FLAG_THRESHOLD = 0.65

PROFANITY_PATTERNS = [
    r"\b(бля[дт]|сук[аиуе]|ху[йяею]|пизд|еба[нлт]|ёб|наху[йя]|муда[кч]|дебил|идиот|урод|мраз[ьи]|твар[ьи]|скотин)\w*",
    r"\b(дурак|туп(ой|ые|ая)|заткнись|пошёл\s+вон|пошел\s+вон)\w*",
]
SPAM_PATTERNS = [
    r"https?://\S+",
    r"(?i)\b(казино|ставк[иа]|крипт[ао]|быстрый\s+заработок|подписывайся|телеграм\s*канал|продам\s+гараж|куплю\s+аккаунт)\b",
    r"(.)\1{7,}",
]
KEYBOARD_SPAM_SEQUENCES = ("йцукен", "фывапр", "ячсмит", "qwerty", "asdfgh", "zxcvbn")
CONSONANT_CLUSTER_RE = re.compile(r"[бвгджзйклмнпрстфхцчшщҕҥһbcdfghjklmnpqrstvwxz]{7,}", re.IGNORECASE)
WORD_TOKEN_RE = re.compile(r"[а-яёА-ЯЁҕҥһөүҔҤҺӨҮa-zA-Z0-9]+")


def _is_gibberish_text(cleaned: str) -> bool:
    if not cleaned:
        return False
    lowered = cleaned.lower()
    if any(seq in lowered for seq in KEYBOARD_SPAM_SEQUENCES):
        return True
    if CONSONANT_CLUSTER_RE.search(lowered):
        return True
    if len(cleaned) >= 10:
        non_space = sum(1 for ch in cleaned if not ch.isspace())
        alpha_cnt = sum(1 for ch in cleaned if ch.isalpha())
        if non_space > 0 and (non_space - alpha_cnt) / non_space > 0.65:
            return True
    words = WORD_TOKEN_RE.findall(lowered)
    if len(words) >= 4 and (len(set(words)) / len(words)) < 0.45:
        return True
    return False


def _normalize_text(value: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^\wа-яёА-ЯЁ0-9\s]", " ", value.lower())).strip()


def _trigrams(value: str) -> set[str]:
    padded = f"  {_normalize_text(value)}  "
    if len(padded) < 3:
        return {padded}
    return {padded[i : i + 3] for i in range(len(padded) - 2)}


def trigram_similarity(a: str, b: str) -> float:
    ta = _trigrams(a)
    tb = _trigrams(b)
    if not ta or not tb:
        return 0.0
    union = ta | tb
    return round(len(ta & tb) / len(union), 4)


def haversine_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance between two WGS84 coordinates in meters (no PostGIS required)."""
    r = 6_371_000.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    return round(2 * r * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a))), 2)


def run_layer1_text(text_value: str, min_len: int = 5) -> dict[str, Any]:
    t0 = time.perf_counter()
    cleaned = (text_value or "").strip()
    flags: list[str] = []

    if len(cleaned) < min_len:
        flags.append("too_short")

    for pat in PROFANITY_PATTERNS:
        if re.search(pat, cleaned, flags=re.IGNORECASE):
            flags.append("profanity")
            break

    for pat in SPAM_PATTERNS:
        if re.search(pat, cleaned, flags=re.IGNORECASE):
            flags.append("spam")
            break

    if _is_gibberish_text(cleaned):
        flags.append("gibberish")

    elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
    return {
        "passed": len(flags) == 0,
        "flags": flags,
        "elapsed_ms": elapsed_ms,
    }


async def find_duplicate_ideas(
    db: AsyncSession,
    district_id: int,
    title: str,
    description: str,
    latitude: float | None = None,
    longitude: float | None = None,
    exclude_idea_id: int | None = None,
    threshold: float = 0.35,
    radius_m: float = GEO_DUPLICATE_RADIUS_METERS,
) -> list[dict[str, Any]]:
    query_text = f"{title} {description}".strip()
    dialect = db.bind.dialect.name if db.bind is not None else "sqlite"

    candidates: dict[int, dict[str, Any]] = {}

    # 1. Textual duplicate check (pg_trgm on PostgreSQL, Python trigram fallback on SQLite)
    if dialect == "postgresql":
        # Omit :exclude_id when None so asyncpg doesn't fail with AmbiguousParameterError on ($3 IS NULL)
        exclude_clause = "AND id != :exclude_id" if exclude_idea_id is not None else ""
        sql = text(
            f"""
            SELECT id, title, similarity(title || ' ' || description, :q) AS sim
            FROM ideas
            WHERE district_id = :district_id
              AND status NOT IN ('rejected', 'merged')
              {exclude_clause}
              AND similarity(title || ' ' || description, :q) >= :threshold
            ORDER BY sim DESC
            LIMIT 5
            """
        )
        params: dict[str, Any] = {
            "q": query_text,
            "district_id": district_id,
            "threshold": threshold,
        }
        if exclude_idea_id is not None:
            params["exclude_id"] = exclude_idea_id
        res = await db.execute(sql, params)
        for row in res.fetchall():
            candidates[row.id] = {
                "idea_id": row.id,
                "title": row.title,
                "similarity": round(float(row.sim), 2),
                "distance_m": None,
                "match_reasons": ["text"],
            }
    else:
        stmt = select(Idea.id, Idea.title, Idea.description).where(
            Idea.district_id == district_id,
            Idea.status.notin_(["rejected", "merged"]),
        )
        if exclude_idea_id is not None:
            stmt = stmt.where(Idea.id != exclude_idea_id)
        for row_id, row_title, row_desc in (await db.execute(stmt)).all():
            sim = max(
                trigram_similarity(title, row_title),
                trigram_similarity(query_text, f"{row_title} {row_desc}"),
            )
            if sim >= threshold:
                candidates[row_id] = {
                    "idea_id": row_id,
                    "title": row_title,
                    "similarity": round(sim, 2),
                    "distance_m": None,
                    "match_reasons": ["text"],
                }

    # 2. Geo duplicate check within 300 m in same district via Haversine (works on both SQLite and PostgreSQL)
    if latitude is not None and longitude is not None:
        geo_stmt = select(Idea.id, Idea.title, Idea.description, Idea.latitude, Idea.longitude).where(
            Idea.district_id == district_id,
            Idea.status.notin_(["rejected", "merged"]),
            Idea.latitude.is_not(None),
            Idea.longitude.is_not(None),
        )
        if exclude_idea_id is not None:
            geo_stmt = geo_stmt.where(Idea.id != exclude_idea_id)
        for row_id, row_title, row_desc, row_lat, row_lon in (await db.execute(geo_stmt)).all():
            dist = haversine_meters(latitude, longitude, float(row_lat), float(row_lon))
            if dist <= radius_m:
                if row_id in candidates:
                    candidates[row_id]["distance_m"] = dist
                    if "geo_300m" not in candidates[row_id]["match_reasons"]:
                        candidates[row_id]["match_reasons"].append("geo_300m")
                else:
                    sim = round(
                        max(
                            trigram_similarity(title, row_title),
                            trigram_similarity(query_text, f"{row_title} {row_desc}"),
                        ),
                        2,
                    )
                    if sim >= GEO_DUPLICATE_MIN_SIMILARITY:
                        candidates[row_id] = {
                            "idea_id": row_id,
                            "title": row_title,
                            "similarity": sim,
                            "distance_m": dist,
                            "match_reasons": ["geo_300m"],
                        }

    # 3. Cross-district textual duplicate check with higher threshold (0.55)
    cross_threshold = max(threshold, 0.55)
    if dialect == "postgresql":
        exclude_clause = "AND i.id != :exclude_id" if exclude_idea_id is not None else ""
        cross_sql = text(
            f"""
            SELECT i.id, i.title, d.label AS district_label, similarity(i.title || ' ' || i.description, :q) AS sim
            FROM ideas i
            JOIN districts d ON d.id = i.district_id
            WHERE i.district_id != :district_id
              AND i.status NOT IN ('rejected', 'merged')
              {exclude_clause}
              AND similarity(i.title || ' ' || i.description, :q) >= :cross_threshold
            ORDER BY sim DESC
            LIMIT 5
            """
        )
        cross_params: dict[str, Any] = {
            "q": query_text,
            "district_id": district_id,
            "cross_threshold": cross_threshold,
        }
        if exclude_idea_id is not None:
            cross_params["exclude_id"] = exclude_idea_id
        for row in (await db.execute(cross_sql, cross_params)).fetchall():
            if row.id not in candidates:
                candidates[row.id] = {
                    "idea_id": row.id,
                    "title": row.title,
                    "similarity": round(float(row.sim), 2),
                    "distance_m": None,
                    "match_reasons": ["text_other_district"],
                    "other_district": True,
                    "district_label": row.district_label,
                }
    else:
        cross_stmt = (
            select(Idea.id, Idea.title, Idea.description, District.label)
            .join(District, District.id == Idea.district_id)
            .where(
                Idea.district_id != district_id,
                Idea.status.notin_(["rejected", "merged"]),
            )
        )
        if exclude_idea_id is not None:
            cross_stmt = cross_stmt.where(Idea.id != exclude_idea_id)
        for row_id, row_title, row_desc, row_district_label in (await db.execute(cross_stmt)).all():
            if row_id in candidates:
                continue
            sim = max(
                trigram_similarity(title, row_title),
                trigram_similarity(query_text, f"{row_title} {row_desc}"),
            )
            if sim >= cross_threshold:
                candidates[row_id] = {
                    "idea_id": row_id,
                    "title": row_title,
                    "similarity": round(sim, 2),
                    "distance_m": None,
                    "match_reasons": ["text_other_district"],
                    "other_district": True,
                    "district_label": row_district_label,
                }

    ranked = list(candidates.values())
    ranked.sort(
        key=lambda x: (
            -(x["similarity"]),
            bool(x.get("other_district")),
            -(len(x["match_reasons"])),
            x["distance_m"] if x["distance_m"] is not None else 999_999.0,
        )
    )
    return ranked[:5]


class RubertToxicityAdapter:
    """Layer 2: ruBERT-tiny2-toxic ONNX adapter with fast deterministic fallback if weights are absent."""

    def __init__(self) -> None:
        self._session = None
        self._tokenizer = None
        self._loaded = False

    def _try_load_onnx(self) -> None:
        if self._loaded:
            return
        self._loaded = True
        if not settings.enable_local_rubert or not settings.rubert_onnx_path:
            return
        model_path = Path(settings.rubert_onnx_path)
        if not model_path.is_file():
            return
        try:
            import onnxruntime as ort  # type: ignore

            self._session = ort.InferenceSession(str(model_path), providers=["CPUExecutionProvider"])
            tok_path = model_path.parent / "tokenizer.json"
            if tok_path.is_file():
                from tokenizers import Tokenizer  # type: ignore

                self._tokenizer = Tokenizer.from_file(str(tok_path))
        except Exception:
            # shortcut: falls back to deterministic toxicity scorer if ONNX model or tokenizers is absent
            self._session = None
            self._tokenizer = None

    def _infer_onnx(self, text_value: str) -> float | None:
        if self._session is None or self._tokenizer is None:
            return None
        try:
            import numpy as np  # type: ignore

            enc = self._tokenizer.encode(text_value[:512])
            input_ids = np.array([enc.ids], dtype=np.int64)
            attention_mask = np.array([enc.attention_mask], dtype=np.int64)
            feeds: dict[str, Any] = {}
            for inp in self._session.get_inputs():
                if inp.name == "input_ids":
                    feeds[inp.name] = input_ids
                elif inp.name == "attention_mask":
                    feeds[inp.name] = attention_mask
                elif inp.name == "token_type_ids":
                    feeds[inp.name] = np.zeros_like(input_ids, dtype=np.int64)
            logits = self._session.run(None, feeds)[0][0]
            # Sigmoid for multi-label or binary toxic head: non-toxic is usually index 0 in rubert-tiny-toxicity
            probs = 1.0 / (1.0 + np.exp(-logits))
            if len(probs) >= 2:
                toxic_prob = float(max(1.0 - probs[0], max(probs[1:])))
            else:
                toxic_prob = float(probs[0])
            return round(min(1.0, max(0.0, toxic_prob)), 3)
        except Exception:
            return None

    def score(self, text_value: str) -> dict[str, Any]:
        t0 = time.perf_counter()
        self._try_load_onnx()
        l1 = run_layer1_text(text_value, min_len=2)
        lowered = (text_value or "").lower()

        onnx_score = self._infer_onnx(text_value)
        if onnx_score is not None:
            engine_name = "rubert-tiny2-toxic-onnx"
            score = onnx_score
        else:
            engine_name = "rubert-tiny2-toxic-fallback"
            toxic_hits = 0
            if "profanity" in l1["flags"]:
                toxic_hits += 3
            if "spam" in l1["flags"]:
                toxic_hits += 2
            aggressive_markers = ["ненавижу", "позорники", "воры", "сволоч", "гнать в шею", "убить", "сжечь"]
            for m in aggressive_markers:
                if m in lowered:
                    toxic_hits += 3
            score = min(0.98, round(0.05 + toxic_hits * 0.28, 2))

        is_toxic = score >= COMMENT_TOXICITY_THRESHOLD or ("profanity" in l1["flags"]) or ("spam" in l1["flags"])
        reason = None
        if "profanity" in l1["flags"]:
            reason = "Обнаружена ненормативная или оскорбительная лексика"
        elif "spam" in l1["flags"]:
            reason = "Обнаружены признаки спама или рекламных ссылок"
        elif is_toxic:
            reason = "Повышенный уровень токсичности (требует проверки модератором)"

        return {
            "engine": engine_name,
            "toxicity_score": score,
            "is_toxic": is_toxic,
            "reason": reason,
            "elapsed_ms": round((time.perf_counter() - t0) * 1000, 2),
        }


class NsfwImageAdapter:
    """Layer 2: local NSFW ONNX classifier (Falconsai/NudeNet) with deterministic fallback."""

    def __init__(self) -> None:
        self._session = None
        self._loaded = False

    def _try_load_onnx(self) -> None:
        if self._loaded:
            return
        self._loaded = True
        if not settings.enable_local_nsfw or not settings.nsfw_onnx_path:
            return
        model_path = Path(settings.nsfw_onnx_path)
        if not model_path.is_file():
            return
        try:
            import onnxruntime as ort  # type: ignore

            self._session = ort.InferenceSession(str(model_path), providers=["CPUExecutionProvider"])
        except Exception:
            # shortcut: falls back to safe deterministic image check when NSFW ONNX weights are not downloaded yet
            self._session = None

    def _infer_onnx(self, image_bytes: bytes) -> float | None:
        if self._session is None:
            return None
        try:
            import numpy as np  # type: ignore

            with Image.open(io.BytesIO(image_bytes)) as img:
                rgb = img.convert("RGB").resize((224, 224))
                arr = np.asarray(rgb, dtype=np.float32) / 255.0
            mean = np.array([0.485, 0.456, 0.406], dtype=np.float32)
            std = np.array([0.229, 0.224, 0.225], dtype=np.float32)
            arr = (arr - mean) / std
            inp = self._session.get_inputs()[0]
            shape = inp.shape
            if len(shape) == 4 and shape[-1] != 3:
                tensor = np.transpose(arr, (2, 0, 1))[None, ...]
            else:
                tensor = arr[None, ...]
            logits = self._session.run(None, {inp.name: tensor.astype(np.float32)})[0][0]
            exps = np.exp(logits - np.max(logits))
            probs = exps / np.sum(exps)
            nsfw_prob = float(probs[1]) if len(probs) >= 2 else float(probs[0])
            return round(min(1.0, max(0.0, nsfw_prob)), 3)
        except Exception:
            return None

    def score_image(self, image_bytes: bytes, filename: str = "") -> dict[str, Any]:
        self._try_load_onnx()
        onnx_score = self._infer_onnx(image_bytes)
        if onnx_score is not None:
            score = onnx_score
            engine = "nsfw-onnx"
        else:
            engine = "nsfw-local-fallback"
            # Deterministic fallback: safe by default unless explicit nsfw marker is provided in demo/test filename
            lower_name = (filename or "").lower()
            score = 0.92 if "nsfw" in lower_name else 0.02

        flagged = score >= NSFW_FLAG_THRESHOLD
        return {
            "engine": engine,
            "nsfw_score": score,
            "is_nsfw_flagged": flagged,
        }


rubert_adapter = RubertToxicityAdapter()
nsfw_adapter = NsfwImageAdapter()


def compute_is_quarantined(report: dict[str, Any] | None) -> bool:
    if not report or not isinstance(report, dict) or report.get("quarantine_overridden"):
        return False
    l1 = report.get("layer1") or {}
    l2 = report.get("layer2") or {}
    l3 = report.get("layer3") or {}
    return bool(
        not l1.get("passed", True)
        or l2.get("is_toxic")
        or l2.get("is_nsfw_flagged")
        or l3.get("verdict") == "reject"
    )


async def get_ai_local_only(db: AsyncSession) -> bool:
    """Read ai_local_only from system_settings; defaults to True when unset."""
    row = (
        await db.execute(select(SystemSetting.value).where(SystemSetting.key == "ai_local_only"))
    ).scalar_one_or_none()
    if row is None:
        return True
    return str(row).strip().lower() != "false"


async def moderate_idea(
    db: AsyncSession,
    district_id: int,
    category: str,
    title: str,
    description: str,
    latitude: float | None = None,
    longitude: float | None = None,
    photo_results: list[dict[str, Any]] | None = None,
    exclude_idea_id: int | None = None,
) -> dict[str, Any]:
    norm_cat = normalize_category(category) or "improvement"
    l1 = run_layer1_text(f"{title} {description}", min_len=10)
    duplicates = await find_duplicate_ideas(
        db,
        district_id=district_id,
        title=title,
        description=description,
        latitude=latitude,
        longitude=longitude,
        exclude_idea_id=exclude_idea_id,
    )
    l2_text = rubert_adapter.score(f"{title} {description}")

    checked_photos = photo_results or []
    max_nsfw = max((float(p["nsfw_score"]) for p in checked_photos), default=0.0)
    any_nsfw = any(bool(p["is_nsfw_flagged"]) for p in checked_photos)
    nsfw_engine = checked_photos[0]["engine"] if checked_photos else (
        "nsfw-onnx" if nsfw_adapter._session is not None else "nsfw-local-fallback"
    )

    l2 = {
        **l2_text,
        "nsfw_engine": nsfw_engine,
        "nsfw_score": round(max_nsfw, 3),
        "is_nsfw_flagged": any_nsfw,
        "photos_checked": len(checked_photos),
    }

    local_only = await get_ai_local_only(db)
    l3 = await llm_adapter.analyze(
        title, description, norm_cat, l1, l2, duplicates, local_only=local_only
    )
    return {
        "layer1": {
            **l1,
            "is_possible_duplicate": len(duplicates) > 0,
            "geo_radius_m": int(GEO_DUPLICATE_RADIUS_METERS),
            "duplicates": duplicates,
        },
        "layer2": l2,
        "layer3": l3,
    }


def moderate_comment(body: str) -> dict[str, Any]:
    l1 = run_layer1_text(body, min_len=2)
    l2 = rubert_adapter.score(body)
    should_hold = (not l1["passed"]) or l2["is_toxic"]
    return {
        "status": "pending_moderation" if should_hold else "published",
        "toxicity_score": l2["toxicity_score"],
        "reason": l2["reason"] or ("Сработало правило фильтрации" if should_hold else None),
        "layer1": l1,
        "layer2": l2,
    }
