import json
import re
import time
from typing import Any

import httpx

from app.config import settings

CANONICAL_CATEGORIES: tuple[str, ...] = (
    "housing",
    "transport",
    "roads",
    "improvement",
    "social",
    "business",
    "ecology",
    "sport",
)

CATEGORY_LABELS: dict[str, dict[str, str]] = {
    "housing": {"ru": "ЖКХ и энергетика", "sah": "Дьиэ-уот, коммунальнай хаһаайыстыба уонна энергетика"},
    "transport": {"ru": "Транспорт", "sah": "Тырааныспар"},
    "roads": {"ru": "Передвижение по городу", "sah": "Куорат иһигэр сылдьыы"},
    "improvement": {"ru": "Благоустройство", "sah": "Тупсаран оҥоруу"},
    "social": {"ru": "Социальная сфера", "sah": "Социальнай эйгэ"},
    "business": {"ru": "Предпринимательство", "sah": "Урбаан"},
    "ecology": {"ru": "Экология", "sah": "Экология"},
    "sport": {"ru": "Спорт", "sah": "Спорт"},
}

CATEGORY_ALIASES: dict[str, str] = {
    "housing": "housing",
    "utilities": "housing",
    "lighting": "housing",
    "жкх": "housing",
    "жкх и энергетика": "housing",
    "энергетика": "housing",
    "освещение": "housing",
    "other": "housing",
    "другое": "housing",
    "transport": "transport",
    "транспорт": "transport",
    "общественный транспорт": "transport",
    "roads": "roads",
    "дороги": "roads",
    "передвижение по городу": "roads",
    "improvement": "improvement",
    "beautification": "improvement",
    "благоустройство": "improvement",
    "social": "social",
    "социальная сфера": "social",
    "business": "business",
    "entrepreneurship": "business",
    "предпринимательство": "business",
    "бизнес": "business",
    "урбаан": "business",
    "ecology": "ecology",
    "экология": "ecology",
    "sport": "sport",
    "sports": "sport",
    "спорт": "sport",
}

CATEGORY_KEYWORDS: dict[str, list[str]] = {
    "housing": ["жкх", "фонар", "освещ", "свет", "темно", "снег", "расчист", "водопровод", "теплотрасс", "подъезд", "труб", "ливнев"],
    "transport": ["останов", "автобус", "маршрут", "транспорт", "тёплая остановка", "теплая остановка", "расписан"],
    "roads": ["дорог", "яма", "асфальт", "переход", "светофор", "тротуар", "зебр", "лежач", "разметк", "велодорожк"],
    "improvement": ["площадк", "скамейк", "парк", "сквер", "двор", "детск", "набережн", "благоустр"],
    "social": ["школ", "садик", "поликлиник", "библиотек", "клуб", "врач", "пенсионер", "доступн", "пандус", "инвалид"],
    "business": ["предпринимат", "бизнес", "ярмарк", "павильон", "торговл", "фермер", "малый бизнес", "рынок", "мастер", "ремеслен"],
    "ecology": ["эколог", "озелен", "дерев", "саженц", "берёз", "берез", "мусор", "свалк", "озер", "река", "воздух", "раздельн"],
    "sport": ["спорт", "спортив", "воркаут", "стадион", "каток", "лыж", "бегов", "тренажер", "футбол", "баскетбол", "секци", "физкультур"],
}


def normalize_category(raw: str | None) -> str | None:
    if not raw:
        return None
    return CATEGORY_ALIASES.get(raw.strip().lower())


def infer_category(title: str, description: str, fallback: str = "improvement") -> str:
    combined = f"{title} {description}".lower()
    best_cat = normalize_category(fallback) or "improvement"
    best_hits = 0
    for cat, kws in CATEGORY_KEYWORDS.items():
        hits = sum(1 for kw in kws if kw in combined)
        if hits > best_hits:
            best_hits = hits
            best_cat = cat
    return best_cat


def _make_local_summary(title: str, description: str) -> str:
    clean_title = title.strip().rstrip(".!?")
    clean_desc = " ".join(description.strip().split())
    first_sentence = clean_desc.split(".")[0].strip() if clean_desc else clean_title
    if len(first_sentence) > 160:
        first_sentence = first_sentence[:157].rstrip() + "..."
    return f"Предлагается инициатива «{clean_title}». {first_sentence}."


def _build_chat_completions_url(base_url: str) -> str:
    clean = (base_url or "https://api.deepseek.com/v1").strip().rstrip("/")
    if not clean:
        clean = "https://api.deepseek.com/v1"
    if clean.endswith("/chat/completions"):
        return clean
    return f"{clean}/chat/completions"


def _parse_llm_json(raw: str) -> dict[str, Any]:
    text = (raw or "").strip()
    fence = re.match(r"^```(?:json)?\s*(.*?)\s*```$", text, flags=re.IGNORECASE | re.DOTALL)
    if fence:
        text = fence.group(1).strip()
    try:
        parsed = json.loads(text)
    except json.JSONDecodeError:
        start, end = text.find("{"), text.rfind("}")
        if start == -1 or end <= start:
            raise
        parsed = json.loads(text[start : end + 1])
    if not isinstance(parsed, dict):
        raise ValueError("LLM response JSON must be an object")
    return parsed


class LLMAdapter:
    """Layer 3 adapter for DeepSeek API (5s timeout) with instant deterministic local fallback."""

    def local_fallback(
        self,
        title: str,
        description: str,
        selected_category: str,
        l1: dict[str, Any],
        l2: dict[str, Any],
        duplicates: list[dict[str, Any]],
        ai_draft_unavailable: bool = True,
        mode: str = "local_fallback",
    ) -> dict[str, Any]:
        suggested = infer_category(title, description, selected_category)
        if l2.get("is_toxic") or l2.get("is_nsfw_flagged") or not l1.get("passed", True):
            verdict = "reject"
            reason = (
                l2.get("reason")
                or ("Обнаружен недопустимый контент на фото." if l2.get("is_nsfw_flagged") else None)
                or "Не прошло базовую проверку текста (длина/спам/лексика)."
            )
        elif duplicates:
            verdict = "review"
            top = duplicates[0]
            if top.get("distance_m") is not None:
                reason = f"Найдена похожая инициатива #{top['idea_id']} на расстоянии {int(top['distance_m'])} м."
            else:
                reason = f"Найдена похожая инициатива #{top['idea_id']} (сходство {int(top['similarity'] * 100)}%)."
        elif suggested != selected_category:
            verdict = "review"
            reason = f"Рекомендуется уточнить категорию на «{CATEGORY_LABELS[suggested]['ru']}»."
        else:
            verdict = "approve"
            reason = "Инициатива корректно оформлена, дублей, токсичности и нарушений не выявлено."

        clean_title = title.strip().rstrip(".!?")
        return {
            "engine": "local-fallback",
            "mode": mode,
            "external_used": False,
            "ai_draft_unavailable": ai_draft_unavailable,
            "suggested_category": suggested,
            "summary": _make_local_summary(title, description),
            "verdict": verdict,
            "reason": reason,
            "survey_draft": {
                "question": f"Поддерживаете ли вы инициативу: «{clean_title}»?",
                "question_sah": f"Бу көҕүлээһини өйүүгүт дуо: «{clean_title}»?",
                "options": ["Поддерживаю", "Не поддерживаю", "Воздержался"],
                "options_sah": ["Өйүүбүн", "Өйөөбөппүн", "Туттуннум"],
            },
        }

    async def analyze(
        self,
        title: str,
        description: str,
        selected_category: str,
        l1: dict[str, Any],
        l2: dict[str, Any],
        duplicates: list[dict[str, Any]],
        local_only: bool = False,
    ) -> dict[str, Any]:
        if local_only or not settings.llm_api_key:
            return self.local_fallback(
                title,
                description,
                selected_category,
                l1,
                l2,
                duplicates,
                ai_draft_unavailable=True,
                mode="local_only",
            )

        system_prompt = (
            "Ты ИИ-помощник модератора портала «Голос горожанина» г. Якутска. "
            "Верни СТРОГО JSON без markdown:\n"
            '{"suggested_category":"housing|transport|roads|improvement|social|business|ecology|sport",'
            '"summary":"резюме строго 2 предложения на русском",'
            '"verdict":"approve|review|reject",'
            '"reason":"1 строка на русском",'
            '"survey_draft":{"question":"вопрос на русском","question_sah":"вопрос на якутском (Саха тыла)",'
            '"options":["Поддерживаю","Не поддерживаю","Воздержался"],'
            '"options_sah":["Өйүүбүн","Өйөөбөппүн","Туттуннум"]}}'
        )
        user_payload = {
            "selected_category": selected_category,
            "title": title,
            "description": description,
            "layer1_flags": l1.get("flags", []),
            "toxicity_score": l2.get("toxicity_score", 0.0),
            "is_nsfw_flagged": l2.get("is_nsfw_flagged", False),
            "duplicates": duplicates,
        }
        url = _build_chat_completions_url(settings.llm_base_url)
        t0 = time.perf_counter()
        try:
            async with httpx.AsyncClient(timeout=settings.llm_timeout_seconds) as client:
                resp = await client.post(
                    url,
                    headers={"Authorization": f"Bearer {settings.llm_api_key}"},
                    json={
                        "model": settings.llm_model,
                        "temperature": 0.1,
                        "response_format": {"type": "json_object"},
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": json.dumps(user_payload, ensure_ascii=False)},
                        ],
                    },
                )
                resp.raise_for_status()
                content = resp.json()["choices"][0]["message"]["content"]
                parsed = _parse_llm_json(content)

                suggested = normalize_category(parsed.get("suggested_category")) or selected_category
                verdict = parsed.get("verdict", "review")
                if verdict not in {"approve", "review", "reject"}:
                    verdict = "review"
                draft = parsed.get("survey_draft") or {}
                options = draft.get("options") if isinstance(draft.get("options"), list) else []
                if len(options) < 2:
                    options = ["Поддерживаю", "Не поддерживаю", "Воздержался"]
                options_sah = draft.get("options_sah") if isinstance(draft.get("options_sah"), list) else []
                if len(options_sah) != len(options):
                    options_sah = ["Өйүүбүн", "Өйөөбөппүн", "Туттуннум"][: len(options)]

                clean_title = title.strip().rstrip(".!?")
                return {
                    "engine": settings.llm_model,
                    "mode": "external_cloud",
                    "external_used": True,
                    "ai_draft_unavailable": False,
                    "latency_ms": round((time.perf_counter() - t0) * 1000, 1),
                    "suggested_category": suggested,
                    "summary": str(parsed.get("summary") or _make_local_summary(title, description))[:400],
                    "verdict": verdict,
                    "reason": str(parsed.get("reason") or "Проверено ИИ-модератором")[:240],
                    "survey_draft": {
                        "question": str(
                            draft.get("question") or f"Поддерживаете ли вы инициативу: «{clean_title}»?"
                        )[:280],
                        "question_sah": str(
                            draft.get("question_sah") or f"Бу көҕүлээһини өйүүгүт дуо: «{clean_title}»?"
                        )[:280],
                        "options": [str(o)[:120] for o in options],
                        "options_sah": [str(o)[:120] for o in options_sah],
                    },
                }
        except Exception:
            return self.local_fallback(
                title,
                description,
                selected_category,
                l1,
                l2,
                duplicates,
                ai_draft_unavailable=True,
                mode="local_fallback",
            )


llm_adapter = LLMAdapter()
