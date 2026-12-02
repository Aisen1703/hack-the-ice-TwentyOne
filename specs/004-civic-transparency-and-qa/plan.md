# Implementation Plan: Прозрачность голосования, аналитика мэрии, шеринг инициатив и проверка устойчивости

**Branch**: `004-civic-transparency-and-qa` (git: `Vladimir2400/feat-004-transparency-qa`) | **Date**: 2026-12-02 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/004-civic-transparency-and-qa/spec.md` (Clarified 2026-12-02: 3/3 вопроса закрыты вариантом A-A-A, чеклист 16/16).

## Summary

Минимальная полная реализация (**Ponytail `full`**, **0 новых npm/pip зависимостей**) шести взаимосвязанных направлений:
1. **Квитанция голоса (`YKT-XX-XXXXXX`) и трассировка в аудите (`US1`)**: при голосовании формируется уникальный короткий код `YKT-XX-XXXXXX` и сохраняется в `votes.receipt_code` (с `backfill` существующих голосов в миграции `0003`); житель видит код сразу после голоса и в `/profile` («Мои голоса»), а модератор ищет и трассирует голос по коду в `/moderator` → «Аудит» (время, способ входа, округ, маскированный контакт по 152-ФЗ, связанные отбитые попытки — без раскрытия выбора при трассировке и без публичного поиска чужих кодов).
2. **Официальный протокол голосования в CSV и PDF (`US2`)**: в `/moderator` → «Опросы и решения» выгружается CSV на базе stdlib `csv` (UTF-8 BOM + `;` для корректного открытия кириллицы в Excel, защита от CSV-инъекций) и чистая печатная форма протокола ОА г. Якутска для сохранения в PDF через `@media print` (итоги по вариантам, матрица по 15 округам + «Округ не указан», сводка отбитых попыток по причинам, место подписи, **0 ПДн** по 152-ФЗ). Дополнительно выбор округа в `/profile` сохраняется в `users.district_id` и фиксируется в `votes.district_id`.
3. **Кнопка «Поделиться» и OG-превью для мессенджеров (`US3`)**: универсальный `ShareButton` (Web Share API на смартфоне / буфер обмена + подтверждение на компьютере) на карточках идей, в диалоге деталей и на опросах; минимальные серверные страницы `/ideas/[id]` и `/votes/[id]` с `generateMetadata` (Open Graph: заголовок, округ, описание, фото при наличии; закрытые/отклонённые идеи не раскрываются посторонним) и переиспользованием существующих UI-компонентов без дублирования больших экранов.
4. **6-я вкладка «Аналитика» и режим «Только локальный ИИ» (`US4`)**: закрытая вкладка только в `/moderator` на чистых CSS-полосах (0 chart-библиотек): 15 округов, 6 категорий, воронка 3-слойной модерации. Режим «Только локальный ИИ» хранится в таблице `system_settings` (`ai_local_only = true` по умолчанию, безопасно при рестартах и нескольких воркерах, работает в SQLite и PostgreSQL) с тумблером в `/moderator` и явным разделением локальных проверок без интернета (Слои 1–2) и Слоя 3 (автономный локальный режим vs внешний стенд, заменяемый на локальную модель в контуре мэрии).
5. **Двуязычие и ГОСТ-доступность (`US5`)**: 100% новых строк жителя в `i18n.ts` (`RU / Саха тыла`), кнопки `>= 48×48 px`, `360–1440 px`, 3 контрастные схемы (`yak-*` токены), 0 HTTP-кодов и техтерминов на экране жителя (и прохождение `storefront.test.ts` даже для `/moderator`).
6. **Воспроизводимый бенчмарк антифрода и нагрузки (`US6`)**: скрипт `scripts/load_and_antifraud_bench.py` на установленном `httpx` + `asyncio`: изолированный тестовый опрос `[BENCH]`, гонка параллельных голосов (1 принят, остальные в аудит), повтор телефон ↔ ЕСИА, burst на rate-limit без деградации остальных, замер времени локальных проверок Слоёв 1–2 и обязательная уборка через `POST /api/moderator/bench/cleanup` (с жёсткой защитой опроса №1).

## Technical Context

**Language/Version**: Backend — Python 3.11+ / FastAPI / SQLAlchemy 2 (async) / Alembic; Frontend — TypeScript 5.8 / React 19.1 / Next.js 15.3 (App Router).

**Primary Dependencies**: Существующий стек (`fastapi`, `sqlalchemy`, `alembic`, `pydantic`, `pyjwt`, `httpx`, stdlib `csv`, `secrets`; `tailwindcss` v4, `lucide-react`, `i18n.ts`, `errors.ts`). **0 новых npm/pip зависимостей**.

**Storage**: PostgreSQL 16 (прод/Docker) и SQLite `aiosqlite` (локальное демо и `pytest`). Миграция `0003_receipts_district_and_ai_settings`: +1 колонка в `users` (`district_id`), +2 колонки и +1 уникальный индекс в `votes` (`receipt_code`, `district_id`), +1 таблица `system_settings` (`key`, `value`, `updated_at`).

**Testing**:
- Backend: `pytest` (`backend/tests/test_critical.py`, `backend/tests/test_users_and_decisions.py`, новый `backend/tests/test_transparency_and_qa.py` через реальные миграции `0001 -> 0002 -> 0003`).
- Frontend: `npm run typecheck`, `npm run build`, `npx --yes tsx app/src/lib/errors.test.ts`, `npx --yes tsx app/src/lib/storefront.test.ts`.
- Q&A Benchmark: `python scripts/load_and_antifraud_bench.py --base-url ...`.

**Target Platform**: Linux/Docker (FastAPI + Redis + PostgreSQL 16 + Next.js + Nginx) и браузеры от 360 px до 1440 px + печать в PDF (`@media print`).

**Project Type**: Web application (`backend/` + `app/` + `scripts/`).

**Performance Goals**: Локальные проверки Слоёв 1–2 выполняются без внешнего сети и не блокируются таймаутами LLM; аналитика и протоколы строятся SQL-агрегациями без N+1 запросов; нагрузочный бенчмарк проверяет гонку >= 10 параллельных голосов и rate-limit burst без падения `/health` и `/api/surveys`.

**Constraints**:
- Конституция v1.0.0: 0 HTTP-кодов и техтерминов на экране жителя (`formatUserError` + `storefront.test.ts`), а также отсутствие `DEV_TOKENS` и сырых цветов в `moderator/page.tsx` (проверяется `ALIGNED_SCREENS` в `storefront.test.ts`).
- 152-ФЗ: 0 ПДн в CSV/PDF протоколах и в публичных OG-тегах `/ideas/[id]` и `/votes/[id]`; тайна выбора при трассировке квитанции; отсутствие публичного поиска по коду квитанции.
- 0 новых зависимостей; защита опроса №1 (`PROTECTED_SURVEY_ID = 1`) во всех новых операциях и очистке бенчмарка.
- Непересекающиеся файлы между Треком A (`backend/`, `scripts/`), Треком B (`app/`) и Треком C (`docs/`, `README.md`).

**Scale/Scope**: 1 Alembic-миграция + 7 backend-файлов + 1 тест-файл + 1 скрипт бенчмарка (Трек A); ~14 frontend-файлов (Трек B); пост-деплой синхронизация документации (Трек C).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| # | Гейт (Конституция v1.0.0) | Как соблюдаем | До | После дизайна |
|---|---|---|---|---|
| I | **Human-Readable User Errors**: 0 HTTP-кодов и техтерминов в UI жителя (`RU / Саха тыла`) | Квитанция, копирование ссылки и экраны `/ideas/[id]`, `/votes/[id]` используют только `i18n.ts` и `formatUserError`; в `/moderator` для ИИ-слоёв используются чистые подписи без `DeepSeek`/`ONNX`/`ruBERT`/`БД`/`API` (под требование `storefront.test.ts`) | ✅ | ✅ |
| II | **One Citizen — One Vote & 152-ФЗ**: без СНИЛС, тайна голосования, без лишних ПДн | В CSV и PDF-протоколах нет даже маскированных телефонов; при трассировке квитанции в аудите выбор не раскрывается; публичный поиск по чужим квитанциям запрещён; OG-теги закрытых идей не отдаются | ✅ | ✅ |
| III | **Bilingual & Accessible (RU / Саха тыла + ГОСТ Р 52872-2019)**: перевод всех строк, `>= 48×48 px`, 3 темы | Все новые ключи добавляются в `DICT.ru` и `DICT.sah`; `ShareButton` и кнопки новых страниц имеют `min-h-12`; все цвета строго на `yak-*` токенах; проверено на 360 px и 1440 px | ✅ | ✅ |
| IV | **Simplicity & Verification (Ponytail)**: минимум кода, 0 новых библиотек, TDD + проверки | 0 новых pip/npm пакетов; CSV через stdlib `csv`, PDF через `@media print`, аналитика на CSS-полосах, тумблер ИИ в `system_settings`; строгий TDD по трекам + `pytest`, `typecheck`, `build`, `storefront.test.ts` | ✅ | ✅ |

**Итог гейта**: PASS. Нарушений, требующих `Complexity Tracking`, нет.

## Архитектура потоков (Mermaid)

```mermaid
flowchart LR
    U["Житель / Гость"] -->|Голос| VAPI["POST /surveys/id/vote"]
    VAPI -->|receipt_code + district_id| VDB[("votes + system_settings")]
    VAPI -->|YKT-XX-XXXXXX| RCP["Квитанция + /profile"]
    U -->|Поделиться / превью| OG["/ideas/id и /votes/id (OG)"]

    M["Модератор (/moderator)"] -->|Поиск кода| AUD["Аудит: трассировка 152-ФЗ"]
    M -->|Протокол| PRT["CSV (BOM) и PDF (@media print)"]
    M -->|Вкладка 6| ANL["Аналитика: 15 округов, 3 слоя"]
    M -->|Тумблер ИИ| AI["ai_local_only=true по умолч."]
    AI --> L3["Слои 1-2 локально / Слой 3"]

    QA["bench-скрипт (Q&A)"] -->|Гонка + burst + замер| VAPI
    QA -->|Изолированная уборка| CLN["POST /moderator/bench/cleanup"]
```

## Project Structure

### Documentation (this feature)

```text
specs/004-civic-transparency-and-qa/
├── spec.md                  # Clarified 2026-12-02 (16/16)
├── checklists/
│   └── requirements.md      # Spec Quality Checklist (16/16 PASS)
├── plan.md                  # Этот файл
├── data-model.md            # Миграция 0003: users.district_id, votes.receipt_code/district_id, system_settings
├── contracts/
│   └── api.md               # Замороженный контракт для Треков A и B
└── tasks.md                 # Разделение на непересекающиеся Треки A / B / C (TDD)
```

### Source Code (Disjoint Tracks)

```text
# Трек A — Backend + миграция + pytest + бенчмарк (без app/ и docs/)
backend/
├── alembic/versions/
│   └── 0003_receipts_district_and_ai_settings.py
├── app/
│   ├── models.py            # User.district_id, Vote.receipt_code/district_id, SystemSetting
│   ├── schemas.py           # VoteOut, UserOut, AuditVoteRow, ReceiptTraceOut, SurveyProtocolOut, ModeratorAnalyticsOut, AiSettings*, BenchCleanup*
│   ├── llm_adapter.py       # local_only режим по умолчанию (mode="local_only", без внешнего вызова) vs внешний стенд
│   ├── moderation.py        # передача ai_local_only из БД в llm_adapter
│   └── routers/
│       ├── auth.py          # district_* в user_to_out + PATCH /api/auth/me/district
│       ├── public.py        # генерация receipt_code, запись district_id, my_votes.receipt_code
│       └── moderator.py     # audit ?q=, audit/receipt/{code}, protocol, protocol.csv, analytics, ai-settings, bench/cleanup
└── tests/
    └── test_transparency_and_qa.py
scripts/
└── load_and_antifraud_bench.py

# Трек B — Frontend UI + OG-страницы + тесты (без backend/, scripts/, docs/)
app/src/
├── lib/
│   ├── api.ts               # Новые типы и вызовы строго по contracts/api.md
│   ├── i18n.ts              # Ключи RU / Саха тыла для квитанции, протокола, аналитики, локального ИИ, шеринга
│   ├── errors.ts            # (при необходимости уточнение сообщений для новых действий)
│   ├── errors.test.ts       # Тесты ошибок
│   └── storefront.test.ts   # Добавить прямые компоненты в I18N_SCREENS и проверки новых ключей
├── providers/
│   └── AppProvider.tsx      # Синхронизация myDistrictId с user.district_id и PATCH /api/auth/me/district
├── components/
│   ├── ShareButton.tsx      # НОВЫЙ: Web Share API + fallback в буфер обмена (RU/SA, >=48px)
│   ├── ProtocolPrintView.tsx# НОВЫЙ: Официальный печатный бланк ОА г. Якутска (PDF через @media print)
│   ├── SurveyCard.tsx       # Показ квитанции после голоса + ShareButton
│   ├── IdeaVoteCard.tsx     # ShareButton на карточке
│   ├── IdeaDetailDialog.tsx # Переиспользуемый контент деталей + ShareButton
│   └── DirectDetailViews.tsx# НОВЫЙ: клиентские обёртки для /ideas/[id] и /votes/[id]
└── app/
    ├── layout.tsx           # metadataBase для абсолютных OG-изображений
    ├── globals.css          # Стили @media print для чистого PDF-бланка протокола
    ├── ideas/[id]/page.tsx  # НОВЫЙ: Server Component + generateMetadata (OG)
    ├── votes/[id]/page.tsx  # НОВЫЙ: Server Component + generateMetadata (OG)
    ├── profile/page.tsx     # Коды квитанций в «Мои голоса» + серверное сохранение округа
    └── moderator/page.tsx   # Поиск квитанций в Ауд., CSV/PDF протокол, 6-я вкладка «Аналитика», тумблер ИИ + бейджи 3 слоёв

# Трек C — Пост-деплой Q&A на VPS и синхронизация документации (после выкатки A + B)
docs/
├── VOTE_TRACE.md
├── TEST_MATRIX.md
├── ARCHITECTURE_TOUR.md
└── diagrams/*.excalidraw
README.md
```

## Phase 0 & Phase 1 Design Decisions

1. **Хранение тумблера «Только локальный ИИ» в таблице `system_settings` (вместо Redis-only)**:
   - В тестовой среде (`pytest` / SQLite) и локально без Docker `REDIS_URL` пуст (`""`), а в продакшене Docker может перезапускаться или работать в несколько воркеров.
   - Таблица `system_settings` (`key`, `value`, `updated_at`) занимает ~10 строк в `models.py`, инициализируется значением `ai_local_only = "true"` в миграции `0003` и читается одним первичным ключом перед вызовом Слоя 3 (с безопасным дефолтом `True`, если записи нет).
2. **Округ голосующего (`users.district_id` -> `votes.district_id`)**:
   - Ранее округ в профиле хранился только в браузере (`localStorage`), поэтому сервер не знал округ участника при голосовании в общегородском опросе №1.
   - `PATCH /api/auth/me/district` сохраняет выбор в `users.district_id`, `cast_vote` переносит его в `votes.district_id`, а если житель ещё не выбирал округ — голос не блокируется и попадает в «Округ не указан».
3. **Печатный бланк PDF и CSV без зависимостей**:
   - Для CSV используется стандартный модуль Python `csv` с кодировкой `utf-8-sig` (BOM) и разделителем `;` — Excel в русской локали сразу открывает кириллицу в отдельных столбцах без искажения символов; ведущие символы формул (`=`, `+`, `-`, `@`) экранируются.
   - Для PDF используется чистая печатная разметка `ProtocolPrintView` с CSS `@media print` (скрывает навигацию/кнопки, оставляет бланк ОА г. Якутска, итоги, 15 округов, сводку антифрода и блок подписи — экономия десятков МБ Docker-образа без WeasyPrint/Chromium).
4. **Прямые ссылки и OG-превью без дублирования UI**:
   - `/ideas/[id]` и `/votes/[id]` — тонкие серверные обёртки Next.js App Router для `generateMetadata()` (Telegram/WhatsApp получают мета-теги без JavaScript) и рендера существующих `IdeaDetailDialog`-содержимого / `SurveyCard` с кнопкой возврата в `/votes`.
   - Для непубличных идей (`pending_moderation`, `rejected`, `merged`) сервер при анонимном запросе `generateMetadata` получает `404`, поэтому в OG-тегах никогда не утекают закрытые заявки.
5. **Совместимость `/moderator` с `storefront.test.ts`**:
   - Так как `storefront.test.ts` проверяет `app/moderator/page.tsx` по списку `ALIGNED_SCREENS` (`DEV_TOKENS` и `RAW_COLOUR`), все тексты тумблера локального ИИ, 3 слоёв и 6-й вкладки «Аналитика» формулируются чистым русским/якутским языком (без `DeepSeek`, `ONNX`, `ruBERT`, `БД`, `API`, `fallback`) и с цветами только через `yak-*` токены.

## Верификация и приёмка

1. **Трек A**: `pytest` в `backend/` (`test_critical.py`, `test_users_and_decisions.py`, `test_transparency_and_qa.py`) + прогон `python scripts/load_and_antifraud_bench.py` против локального тестового инстанса.
2. **Трек B**: `npm run typecheck`, `npm run build`, `npx --yes tsx app/src/lib/errors.test.ts`, `npx --yes tsx app/src/lib/storefront.test.ts` + проверка адаптивности 360/1440 px, `RU / Саха тыла`, ГОСТ-тем и печати PDF.
3. **Трек C (после деплоя на VPS)**: живой прогон `scripts/load_and_antifraud_bench.py` против VPS с автоуборкой и проверкой чистоты витрины + однократная синхронизация документации и карт проекта.
