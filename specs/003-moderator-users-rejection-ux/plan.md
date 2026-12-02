# Implementation Plan: Управление пользователями в панели модератора и прозрачное информирование жителя о решениях по его инициативам

**Branch**: `003-moderator-users-rejection-ux` (git: `Vladimir2400/feat-003-users-rejection`, база `origin/main`) | **Date**: 2026-12-02 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/003-moderator-users-rejection-ux/spec.md` (Clarified 2026-12-02: 4/4 вопроса закрыты владельцем, чеклист 16/16).

## Summary

Реализация двух взаимосвязанных направлений фидбэка по минимальному полному подходу **Ponytail (`full`)** и **0 новых npm/pip зависимостей**:
1. **Управление пользователями (`/moderator` → 5-я вкладка «Пользователи»)**: к существующим 4 вкладкам панели модератора без изменения их компоновки добавляется вкладка просмотра, поиска/фильтрации и блокировки/разблокировки жителей с необязательной короткой причиной (с серверной и UI-защитой от блокировки самого себя и любого модератора). Заблокированные пользователи не могут повторно войти и выполнять новые действия, при этом их прежние идеи, комментарии и голоса полностью сохраняются.
2. **Заметное информирование жителя о 4 решениях модератора (`rejected`, `merged`, `published`/`voting`, `official_reply`) и исправление разрывов UX**: вместо отдельной таблицы уведомлений используются 2 timestamp-колонки на `ideas` (`decision_at`, `author_seen_at`). Индикатор/счётчик непросмотренных решений отображается у кнопки «Профиль» в `SiteHeader`, яркий баннер-уведомление выводится вверху `/profile` и `/votes` («Мои идеи») с прямым переходом к карточке и авто-сбросом при просмотре, в `IdeaDetailDialog` и `/votes` («Мои идеи») отображаются полные блоки отклонения/слияния с переходом к целевой инициативе, а у `merged`-идей убирается ошибочный заголовок «Причина отклонения».

## Technical Context

**Language/Version**: Backend — Python 3.11+ / FastAPI / SQLAlchemy 2 (async) / Alembic; Frontend — TypeScript 5.8 / React 19.1 / Next.js 15.3 (App Router).

**Primary Dependencies**: Существующий стек (`fastapi`, `sqlalchemy`, `alembic`, `pydantic`, `pyjwt`; `tailwindcss` v4, `lucide-react`, `@base-ui/react`, `i18n.ts`, `errors.ts`). **0 новых npm/pip зависимостей**.

**Storage**: PostgreSQL 16 (прод/Docker) и SQLite `aiosqlite` (локальное демо и `pytest`). Новые таблицы не создаются: добавляются 3 колонки в `users` и 2 колонки + 1 индекс в `ideas` через Alembic-миграцию `0002_user_blocking_and_idea_decisions`.

**Testing**:
- Backend: `pytest` (`backend/tests/test_critical.py` и новый набор тестов `backend/tests/test_users_and_decisions.py` через реальную миграцию `0001` → `0002` на SQLite).
- Frontend: `npm run typecheck` (`tsc --noEmit`), `npm run build`, `npx --yes tsx app/src/lib/errors.test.ts` и `npx --yes tsx app/src/lib/storefront.test.ts`.

**Target Platform**: Linux/Docker (FastAPI + Nginx + Next.js) и браузеры от 360 px до 1440 px.

**Project Type**: web application (`backend/` + `app/`).

**Performance Goals**: Подсчёт `unread_decisions_count` — один индексный SQL-запрос (`ix_ideas_author_decision`), списки пользователей у модератора и идей автора загружаются без N+1 циклов (batch/aggregation запросы).

**Constraints**:
- Конституция v1.0.0: 0 HTTP-кодов и техтерминов на экране жителя (`formatUserError` + `storefront.test.ts`); 152-ФЗ (никаких сырых телефонов/СНИЛС в ответах модератору); `RU / Саха тыла` паритет во всех жительских компонентах и словаре; ГОСТ Р 52872-2019 (кнопки/ссылки `>= 48×48 px`, `aria-label`, корректный контраст в 3 схемах).
- `0` новых зависимостей; компоновка существующих 4 вкладок `/moderator` не меняется.

**Scale/Scope**: ~5 backend-файлов + 1 Alembic-миграция + ~8 frontend-файлов (`api.ts`, `errors.ts`, `i18n.ts`, `AppProvider.tsx`, `SiteHeader.tsx`, `IdeaVoteCard.tsx`, `IdeaDetailDialog.tsx`, `votes/page.tsx`, `profile/page.tsx`, `moderator/page.tsx`, плюс 1 компактный компонент баннера уведомлений при переиспользовании в `/profile` и `/votes`).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| # | Гейт (Конституция v1.0.0) | Как соблюдаем | До | После дизайна |
|---|---|---|---|---|
| I | **Human-Readable User Errors**: 0 HTTP-кодов и техтерминов в UI жителя, всё через `formatUserError(err, lang, context)` | `403` при блокировке возвращает понятный русский текст; в `errors.ts` добавляется контекстный разбор блокировки с отдельными переводами `accountBlocked` для `RU` и `Саха тыла`; `errors.test.ts` и `storefront.test.ts` проверяют отсутствие кодов/терминов | ✅ | ✅ |
| II | **One Citizen — One Vote & 152-ФЗ**: без СНИЛС, только маскированные телефон/`esia_oid` | `GET /api/moderator/users` возвращает только `masked_phone` и `masked_esia_oid`; блокировка не меняет `votes` и не удаляет прошлые голоса | ✅ | ✅ |
| III | **Bilingual & Accessible (RU / Саха тыла + ГОСТ Р 52872-2019)**: перевод всех строк, `>= 48×48 px`, 3 контрастные схемы | Все новые строки экранов жителя (индикатор шапки, баннер решений, плашки в `IdeaVoteCard`/`IdeaDetailDialog`/`profile`/`votes`, сообщение о блокировке) добавляются в `DICT.ru` и `DICT.sah`; ссылки/кнопки используют `.yak-button` (`min-height: 48px`) и токены `yak-*`; у индикатора шапки задаётся `aria-label` | ✅ | ✅ |
| IV | **Simplicity & Verification (Ponytail)**: минимальное решение без лишних таблиц/абстракций, тесты и `typecheck`/`build` | 0 новых таблиц, 0 новых зависимостей, 1 общий компонент `DecisionNoticeBanner` только для `/profile` + `/votes`; TDD (`pytest` + `errors.test.ts` + `storefront.test.ts`) + `tsc` + `build` | ✅ | ✅ |

**Итог гейта**: PASS. Нарушений, требующих `Complexity Tracking`, нет.

## Архитектура потоков (Mermaid)

```mermaid
flowchart LR
    M["Модератор (/moderator)"] -->|1. Блокировка user_id| BAPI["PATCH /moderator/users/id"]
    BAPI -->|не себя и не mod| UDB[("users.is_blocked")]
    UDB -->|403 при входе/действии| ERR["formatUserError RU/SA"]

    M -->|2. Решение: reject/merge/publish/reply| MAPI["POST /moderator/ideas/id/*"]
    MAPI -->|decision_at = now| IDB[("ideas.decision_at / author_seen_at")]
    IDB -->|unread count| HDR["SiteHeader: значок у Профиля"]
    IDB -->|список новых решений| BAN["Баннер в /profile и /votes"]
    BAN -->|открытие карточки или Прочитано| SEEN["GET /ideas/id или mark-seen"]
    SEEN -->|author_seen_at = now| IDB
```

## Project Structure

### Documentation (this feature)

```text
specs/003-moderator-users-rejection-ux/
├── spec.md              # Clarified 2026-12-02 (16/16)
├── checklists/
│   └── requirements.md  # Spec Quality Checklist (16/16 PASS)
├── plan.md              # Этот файл
├── data-model.md        # 5 новых колонок (users +3, ideas +2) + Alembic 0002
├── contracts/
│   └── api.md           # 3 новых эндпоинта + обновления UserOut/IdeaOut + 403 при блокировке
└── tasks.md             # Пошаговый TDD-план реализации
```

### Source Code (repository root)

```text
backend/
├── alembic/versions/
│   └── 0002_user_blocking_and_idea_decisions.py  # НОВЫЙ: миграция + индекс
├── app/
│   ├── models.py                                 # +is_blocked, blocked_reason, blocked_at; +decision_at, author_seen_at
│   ├── schemas.py                                # +ModeratorUserOut, ModeratorUserBlockIn, MarkDecisionsSeen*, поля UserOut/IdeaOut
│   ├── security.py                               # get_current_user проверяет user.is_blocked -> 403
│   └── routers/
│       ├── auth.py                               # проверка is_blocked при sms/esia входе + unread_decisions_count в user_to_out
│       ├── public.py                             # build_idea_out (+decision_type, has_unread_decision, duplicate_of_title*), GET /ideas/{id} авто-seen, POST /ideas/decisions/mark-seen, GET /ideas?mine=true блок-чек
│       └── moderator.py                          # GET /users, PATCH /users/{id}, проставление decision_at в publish/merge/reject/official-reply
└── tests/
    └── test_users_and_decisions.py               # НОВЫЙ: pytest-тесты блокировки, защит, 4 решений, unread/seen, merge-данных

app/src/
├── lib/
│   ├── api.ts                                    # новые поля UserOut/IdeaOut, ModeratorUserOut, fetchModeratorUsers, toggleUserBlock, markDecisionsSeen
│   ├── errors.ts                                 # accountBlocked (RU/SA) + распознавание блокировки на 403
│   ├── errors.test.ts                            # расширение тестов ошибок (403 blocked RU/SA)
│   ├── i18n.ts                                   # ключи RU/SA для уведомлений, merged/rejected, блокировки, вкладки «Пользователи»
│   └── storefront.test.ts                        # проверка новых ключей RU/SA и чистоты витрины
├── providers/
│   └── AppProvider.tsx                           # blockedNotice при 403 от fetchMe + синхронизация unread_decisions_count
├── components/
│   ├── SiteHeader.tsx                            # индикатор/счётчик непросмотренных решений у «Профиля» (десктоп + мобильное меню)
│   ├── DecisionNoticeBanner.tsx                  # НОВЫЙ: общий баннер уведомлений для /profile и /votes («Мои идеи»)
│   ├── IdeaVoteCard.tsx                          # плашка решения (rejected/merged) с корректной подписью в ленте «Мои идеи»
│   └── IdeaDetailDialog.tsx                      # блок решения для rejected/merged (переход к целевой идее), скрытие шкалы этапов и поддержки
└── app/
    ├── login/page.tsx                            # показ blockedNotice после принудительного выхода при блокировке
    ├── profile/page.tsx                          # DecisionNoticeBanner, исправленная подпись для merged, переход к карточке/деталям
    ├── votes/page.tsx                            # DecisionNoticeBanner, подсказка входа для гостя при «Мои идеи», фильтры статусов автора
    └── moderator/page.tsx                        # 5-я вкладка «Пользователи» (поиск, фильтр, блокировка/разблокировка с причиной, защита себя/модераторов)
```

## Phase 0 & Phase 1 Design Decisions

1. **Простейшая серверная модель уведомлений (без отдельной таблицы)**:
   - Вместо новой таблицы `notifications` и фоновых очередей используются `ideas.decision_at` и `ideas.author_seen_at`.
   - Причина (Ponytail `full`): в MVP существует ровно 1 объект уведомлений (решение модератора по идее автора), поэтому 2 timestamp-колонки на `ideas` полностью решают кросс-девайсную синхронизацию, повторные уведомления (например, `official_reply` после `published`) и точечное снятие отметки при просмотре одной карточки.
2. **Единая проверка блокировки в `security.py` + `auth.py`**:
   - Проверка `user.is_blocked` выполняется при выдаче токена (SMS, Mock ESIA, direct ESIA) и в `get_current_user` (который покрывает подачу идей, поддержку, комментарии, голосование, `/api/auth/me`, `/api/cabinet`, `/api/ideas/decisions/mark-seen`), плюс в `GET /api/ideas?mine=true`.
   - Публичные GET-эндпоинты (`get_optional_user`) не падают с `403`, если в заголовке остался старый токен заблокированного пользователя, а `AppProvider` при `403` от `fetchMe` очищает токен и сохраняет `blockedNotice` для понятного показа пользователю.
3. **Разделение подписей `rejected` и `merged` (legacy-совместимость)**:
   - Новые слияния в `moderator.py` не записывают текст «Объединено с инициативой…» в `rejection_reason` (`rejection_reason = None`), а связывают через `duplicate_of_id`.
   - Для уже существующих в БД `merged`-записей, где `rejection_reason` был заполнен ранее, UI проверяет `idea.status === "merged"` **первым** и рендерит нейтральный заголовок «Объединена с похожей инициативой» (RU/SA) + `duplicate_of_title` + кнопку перехода, никогда не показывая «Причина отклонения».
4. **Охват уведомлений (4 события)** и переход к карточке из `/profile` и `/votes`:
   - В `/votes` клик по уведомлению в баннере сразу открывает `IdeaDetailDialog` (`setSelectedIdeaId(id)`) и обновляет счётчик в шапке через `refreshUser()`.
   - В `/profile` клик по уведомлению в баннере (или по карточке своей идеи) также открывает `IdeaDetailDialog` прямо на месте (либо ведёт на `/votes?idea={id}` — открытие `IdeaDetailDialog` на месте ещё удобнее и быстрее в 1 клик, при этом ссылка на целевую идею в `merged` тоже работает!).
5. **Защита от регрессий**:
   - `storefront.test.ts` гарантирует отсутствие `DEV_TOKENS`, паритет `DICT.ru`/`DICT.sah` и отсутствие кириллических литералов в жительских компонентах (включая новый `DecisionNoticeBanner.tsx`).
   - `errors.test.ts` проверяет, что `formatUserError` на `403` с блокировкой возвращает чистый человекопонятный текст без «403»/«Forbidden» на `ru` и `sah` и не путает его с «защищённым опросом №1».
   - При наличии `403` в ответе от `fetchMe`, `AppProvider` не маскирует ошибку под молчаливый разлогин.

## Верификация и приёмка

После реализации всех задач из [tasks.md](./tasks.md) обязательны:
1. `pytest` в `backend/` (все существующие `test_critical.py` + новый `test_users_and_decisions.py`).
2. `npm run typecheck` и `npm run build` в `app/`.
3. `npx --yes tsx app/src/lib/errors.test.ts` и `npx --yes tsx app/src/lib/storefront.test.ts`.
4. Ручная/браузерная проверка на 360 px и 1440 px, `RU / Саха тыла`, в 3 контрастных схемах ГОСТ: сценарии US1 (блокировка/разблокировка + отказ заблокированному), US2 (индикатор в шапке + баннер + сброс), US3 («Мои идеи» + `IdeaDetailDialog` для `rejected` и `merged`), US4 (a11y и перевод).
