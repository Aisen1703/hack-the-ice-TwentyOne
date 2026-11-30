# Implementation Plan: «Голос горожанина» («Якутск Решает»)

**Branch**: `001-golos-gorozhanina` | **Date**: 2026-11-30 (v3) | **Spec**: [spec.md](./spec.md)

**Input**: [`specs/001-golos-gorozhanina/spec.md`](./spec.md), аудит фронтенда (`docs/frontend-audit.md`), ТЗ v1.0 (`docs/tz-golos-gorozhanina.txt`), канонические решения v3 (Item #127).

## Summary

Объединение и доработка монорепозитория `hack-the-ice-TwentyOne` до канонического скоупа v3: перенос и расширение FastAPI-бэкенда (`backend/`) с базой из `m1-prototype` + перевод существующего Next.js-портала (`app/`) с `localStorage`-моков на реальный REST API, SSR (снятие `output: 'export'`), рабочий `i18n` (`RU / Саха тыла`), Yandex Maps API (с fallback на 15 округов), 4-вкладочную панель модератора, рейтинг активных горожан и экран «Было / Стало». Главные приоритеты — антинакрутка (`phone_normalized` + `esia_oid`, без СНИЛС и без Email+пароля), 3-слойная ИИ-модерация с локальным NSFW ONNX и целостность БД.

```mermaid
flowchart LR
    U["Житель / Модератор"] --> FE["app/ (Next.js SSR + Yandex Maps)"]
    FE --> API["backend/ (FastAPI REST)"]
    API --> AUTH["AuthAdapter (SMS + Mock ЕСИА OAuth2)"]
    API --> RL["Redis 7 (30/мин IP, 5/мин user)"]
    API --> L1["Слой 1 (правила + pg_trgm + Haversine 300м)"]
    L1 --> L2["Слой 2 (ruBERT + NSFW ONNX + EXIF)"]
    L2 --> L3["Слой 3 (DeepSeek LLMAdapter, fallback 5с)"]
    API --> DB["PostgreSQL 16 + pg_trgm (11 таблиц)"]
    AUTH --> DB
    L3 --> DB
```

## Technical Context

**Language/Version**: Python 3.11+ (бэкенд), TypeScript 5 / Node 20+ (фронтенд)

**Primary Dependencies**:
- **Backend**: FastAPI, SQLAlchemy 2.0 async, Alembic, Pydantic v2, PyJWT, httpx, Pillow (EXIF-strip), `onnxruntime` (`ruBERT-tiny2-toxic` ≤20 мс + локальный NSFW ONNX `Falconsai/NudeNet`), pytest + pytest-asyncio.
- **Frontend**: Next.js 15 (App Router, **SSR без `output: 'export'`**), React 19, Tailwind CSS 4, `@base-ui/react` / shadcn, Lucide Icons, Yandex Maps API (с fallback на 15 карточек округов), словарь `i18n` (`RU / Саха тыла`).

**Storage**: PostgreSQL 16 с расширением `pg_trgm` (гео-радиус 300 м через формулу **Haversine без PostGIS**), SQLite + `aiosqlite` (локальное демо), Redis 7 (rate-limit `30/мин` с IP + `5/мин` на `phone/user`, с in-memory fallback).

**Testing**: `pytest` + `pytest-asyncio` (БД, антинакрутка, рейтинг, 3 слоя ИИ, модерация), `tsc --noEmit` + `npm run build` (фронтенд), сквозной демо-прогон.

**Target Platform**: Linux VPS (РФ) + Docker Compose (5 сервисов: `frontend`, `backend`, `postgres`, `redis`, `nginx`) + HTTPS (Let's Encrypt).

**Project Type**: веб-приложение (монорепо: `app/` + `backend/`).

**Performance Goals**: подача идеи ≤30 сек; инференс `ruBERT-tiny2-toxic` ≤20 мс; API P95 ≤300 мс (без LLM); таймаут `DeepSeek` 5 сек с локальным fallback; LCP ≤2.0 сек.

**Constraints**: один голос на `phone_normalized` и на `esia_oid` (`urn:esia:sbj_id`) без СНИЛС (152-ФЗ) и без Email+пароля; суточный лимит рейтинга `50 баллов/сут` за голосование; кнопки ≥48 px, шрифт ≥18 px, ГОСТ/WCAG A11y (100/125/150%, 3 темы); опрос `id=1` защищён (`403`).

**Scale/Scope**: 8 экранов (`E1–E8`), 15 округов, 6 категорий, 10–15 демо-инициатив, 30 эндпоинтов, 11 таблиц.

## Constitution Check

Проектная конституция (`.specify/memory/constitution.md`) остаётся в шаблонном виде. Все канонические решения v3 (Item #127: `AuthAdapter` с `esia_oid` без СНИЛС и без Email+пароль, Yandex Maps + Haversine 300 м без PostGIS, локальный NSFW ONNX, рейтинг горожан, «Было / Стало») утверждены владельцем. Работа ведётся локально в ветках/worktree; пуш в `origin/main` выполняется только после прохождения проверок и подтверждения владельца.

## Project Structure

```text
specs/001-golos-gorozhanina/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── api.md
├── checklists/
│   └── requirements.md
└── tasks.md

app/                                # Next.js 15 (SSR: убрать output: 'export')
├── next.config.mjs                 # убрать output: 'export', проксировать/читать NEXT_PUBLIC_API_URL
└── src/
    ├── app/
    │   ├── page.tsx                # E1: Главная
    │   ├── votes/page.tsx          # E1/E4: Лента, фильтры, поиск, голосование, карточка
    │   ├── map/page.tsx            # E2: Yandex Maps API + fallback 15 округов
    │   ├── propose/page.tsx        # E3: Форма <=30с + геометка + 1-3 фото + localStorage-черновик
    │   ├── results/page.tsx        # E5: Итоги, решения, «Было / Стало»
    │   ├── profile/page.tsx        # E6: Личный кабинет (мои идеи, мои голоса, баланс)
    │   ├── rating/page.tsx         # E6: Рейтинг активных горожан (общий и по округам)
    │   ├── login/page.tsx          # E7: SMS-демо + Mock ЕСИА OAuth2 (без СНИЛС и Email+пароль)
    │   └── moderator/page.tsx      # E8: 4 вкладки (Инициативы, Комментарии, Опросы, Аудит БД)
    │   # УДАЛИТЬ 6 legacy-страниц Москвы: about, archive, ideas, news, specialprojects, video
    ├── components/                 # SiteHeader (+ ссылка «Модератор»), AccessibilityPanel, YandexMap
    │                               # УДАЛИТЬ неиспользуемые MoscowResultsMap.tsx, FloatingWidgets.tsx
    ├── lib/
    │   ├── api.ts                  # перевести с localStorage-моков на реальный async apiFetch
    │   └── i18n.ts                 # рабочий словарь RU / Саха тыла + 15 округов + 6 категорий
    └── providers/
        └── AccessibilityProvider.tsx # 100/125/150%, 3 темы (+ синяя на голубом), скрытие фото

backend/                            # FastAPI (база из m1-prototype + доработки v3)
├── alembic/versions/0001_initial.py
├── app/
│   ├── models.py, schemas.py, db.py, config.py, security.py
│   ├── auth_adapter.py             # AuthAdapter: SMS-демо + Mock ЕСИА OAuth2 (esia_oid)
│   ├── llm_adapter.py              # LLMAdapter: DeepSeek (6 категорий, резюме, RU+Саха, fallback 5с)
│   ├── moderation.py               # 3 слоя: правила+pg_trgm+Haversine 300м, ruBERT+NSFW ONNX+EXIF, LLM
│   ├── points.py                   # расчёт рейтинга (+10/+2/+25/+50, кап 50/сут)
│   ├── rate_limit.py               # Redis 30/мин IP + 5/мин phone/user (in-memory fallback)
│   ├── seed.py                     # идемпотентные сиды (15 округов, id=1, 10-15 идей) под SEED_DEMO_DATA
│   └── routers/{auth,public,moderator}.py
├── tests/
└── requirements.txt

docker-compose.yml                  # postgres + redis + backend + frontend + nginx
```

**Structure Decision**: единый монорепозиторий. Существующий UI-каркас `app/` (Manrope, Tailwind 4, Base UI, `AccessibilityProvider`) сохраняется, очищается от 6 legacy-страниц Москвы (`crowd.mos.ru`) и подключается к реальному FastAPI-бэкенду `backend/`.

## Implementation Phases

1. **Setup**: создать `backend/` на базе `m1-prototype`, добавить `requirements.txt`, `.env.example`, `docker-compose.yml`; в `app/` убрать `output: 'export'` в `app/next.config.mjs` и удалить 6 legacy-страниц Москвы (`about`, `archive`, `ideas`, `news`, `specialprojects`, `video`) + `MoscowResultsMap.tsx` / `FloatingWidgets.tsx`.
2. **Foundational (блокирующий)**: явные Alembic DDL для 11 таблиц без `create_all`, `UNIQUE(survey_id, phone_normalized)` + частичный `UNIQUE(survey_id, esia_oid) WHERE esia_oid IS NOT NULL`, `point_events`, идемпотентные сиды (15 округов, `id=1`, 10–15 идей с координатами), env-конфиг, Redis rate-limit (`30/мин` IP + `5/мин` user), `test_db.py`; перевод `app/src/lib/api.ts` на реальный REST `apiFetch`.
3. **US1 (P1)**: подача идеи (4 поля + 6 канонических категорий с `ЖКХ` + 1–3 фото ≤5 МБ + EXIF-strip + `latitude`/`longitude`), 3-слойная ИИ-модерация (`pg_trgm` + Haversine 300 м, `ruBERT-tiny2-toxic` ONNX + локальный NSFW ONNX `Falconsai/NudeNet`, `DeepSeek` с fallback 5 сек); оживить `/propose` (геометка Yandex Maps + fallback на 15 округов, черновик `localStorage`, чистка московских текстов) и поиск на `/votes`.
4. **US2 (P1)**: `AuthAdapter` (SMS-демо + Mock ЕСИА OAuth2 `authorize -> callback?code=` с `esia_oid` и `is_esia_verified`, без СНИЛС и без Email+пароля), голосование с `409 Conflict` и `vote_audit_attempts` (`duplicate_phone | duplicate_esia_oid`); оживить `/login` (убрать выбор округа, добавить выход) и голосование на `/votes`.
5. **US3 (P2)**: рейтинг активных горожан (`+10/+2/+25/+50`, кап `50/сут`, `GET /api/leaderboard`, баланс в `/api/cabinet`), публичные итоги `GET /api/results` («Было / Стало», официальное решение), защита `id=1` (`403`); оживить `/results`, `/profile` (добавить «Мои голоса») и `/rating`.
6. **US4 (P2)**: API 4 вкладок модератора (вкл. `merge` дубля, `official-reply`, фото «Было / Стало», аудит); перестроить `/moderator` на **4 рабочие вкладки** (`Инициативы`, `Комментарии`, `Опросы и решения`, `Аудит БД`) и добавить ссылку «Модератор» в `SiteHeader`.
7. **US5 (P3)**: Yandex Maps API в `/map` (`GET /api/ideas/map`, пины по статусам, кластеры, fallback на 15 карточек округов); рабочий `i18n` (`RU / Саха тыла` в `app/src/lib/i18n.ts` вместо 2-строчной заглушки); доработка `AccessibilityProvider` (добавить синюю тему на голубом и скрытие фото).
8. **Polish**: README с Mermaid-схемой, полный демо-прогон (вкл. антинакрутку с 2 устройств и fallback DeepSeek), `pytest` + `tsc --noEmit` + `npm run build`, деплой VPS (Docker Compose + Nginx + HTTPS).

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| Монорепо с двумя стеками (Next.js + FastAPI) | ТЗ требует единый публичный репозиторий и полный демо-путь | Разделение на два репо усложнит деплой и проверку жюри |
| Локальные ONNX-модели (`ruBERT` + `NSFW`) в бэкенде | ТЗ требует ≤20 мс, 0 ₽ и проверку фото строго на VPS без Vision API | Облачный Vision API добавляет задержки, зависимость от ключей и сбои на защите |
| Haversine в SQL/Python вместо PostGIS | Нужен гео-радиус 300 м при простом Docker-образе и совместимости с SQLite-демо | PostGIS утяжеляет образ БД и ломает локальный SQLite без Docker |
| Redis 7 + in-memory fallback | Двухуровневый rate-limit (`30/мин` IP + `5/мин` user) на проде и простой старт локально | Только in-memory не работает при нескольких воркерах; жёсткая привязка к Redis замедляет локальные тесты |
