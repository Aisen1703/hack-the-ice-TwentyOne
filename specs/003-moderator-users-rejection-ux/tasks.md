# Tasks: Управление пользователями в панели модератора и информирование жителя о решениях по его инициативам

**Input**: Design documents from `/specs/003-moderator-users-rejection-ux/`
**Prerequisites**: [spec.md](./spec.md) (Clarified 16/16), [plan.md](./plan.md), [data-model.md](./data-model.md), [contracts/api.md](./contracts/api.md)

**Tests**: Используется строгий **TDD**: для каждой истории и логики сначала пишутся падающие тесты (`pytest` в `backend/tests/test_users_and_decisions.py`, а также unit-тесты в `app/src/lib/errors.test.ts` и `app/src/lib/storefront.test.ts`), затем минимальная реализация до прохождения.

**Organization**: Задачи сгруппированы по фазам и пользовательским историям для независимой проверки и инкрементальной поставки.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Может выполняться параллельно (разные файлы, без взаимных зависимостей)
- **[Story]**: Принадлежность к пользовательской истории (`US1`–`US4`)

---

## Phase 1: Setup & Foundational (БД, миграция и базовые схемы)

**Purpose**: Схема БД, Alembic-миграция `0002` и базовые Pydantic/TypeScript-типы, от которых зависят US1–US4.

- [x] T001 Добавить поля блокировки (`is_blocked`, `blocked_reason`, `blocked_at`) в `User` и поля решений (`decision_at`, `author_seen_at`) в `Idea` в `backend/app/models.py`
- [x] T002 Создать Alembic-миграцию `backend/alembic/versions/0002_user_blocking_and_idea_decisions.py` (`down_revision = "0001_initial"`, 5 колонок + индекс `ix_ideas_author_decision`, совместимо с SQLite и PostgreSQL)
- [x] T003 [P] Расширить схемы в `backend/app/schemas.py`: `UserOut` (`is_blocked`, `unread_decisions_count`), `IdeaOut` (`decision_at`, `decision_type`, `has_unread_decision`, `duplicate_of_title`, `duplicate_of_title_sah`, `duplicate_of_accessible`), а также добавить `ModeratorUserOut`, `ModeratorUserBlockIn`, `MarkDecisionsSeenIn`, `MarkDecisionsSeenOut`
- [x] T004 [P] Обновить TypeScript-типы и функции клиента в `app/src/lib/api.ts`: поля `UserOut` / `IdeaOut`, `ModeratorUserOut`, `fetchModeratorUsers`, `setModeratorUserBlocked`, `markDecisionsSeen`

**Checkpoint**: `alembic upgrade head` (в test-фикстуре SQLite) проходит без ошибок, схемы и типы готовы.

---

## Phase 2: User Story 1 — Управление пользователями в панели модератора и защита от блокировок (Priority: P1) 🎯 MVP

**Goal**: Модератор видит вкладку «Пользователи», ищет и фильтрует участников, блокирует/разблокирует жителей с необязательной причиной; модераторы и сам текущий модератор защищены от блокировки; заблокированный пользователь не может войти и выполнять новые действия при сохранении его прежних идей, комментариев и голосов.

**Independent Test**: `pytest backend/tests/test_users_and_decisions.py -k "user_block"` + ручной проход вкладки «Пользователи» в `/moderator`.

### Tests for User Story 1 (TDD — write FIRST, verify FAIL) ⚠️

- [x] T005 [P] [US1] Написать падающие тесты в `backend/tests/test_users_and_decisions.py`: список и поиск `GET /api/moderator/users` (без утечки сырых телефонов/`esia_oid` по 152-ФЗ), блокировка/разблокировка `PATCH /api/moderator/users/{id}`, запрет блокировки себя и любого модератора (`400`), отказ заблокированному пользователю на SMS/ЕСИА вход и на действия (`403` в `/api/auth/me`, подаче идеи, поддержке, комментарии, голосовании, `/api/cabinet`, `/api/ideas?mine=true`) при сохранении ранее учтённых голосов и идей
- [x] T006 [P] [US1] Добавить падающие проверки человекопонятной ошибки блокировки (`403` с текстом ограничения, без кодов и смешения с защищённым опросом №1) на `ru` и `sah` в `app/src/lib/errors.test.ts`

### Implementation for User Story 1

- [x] T007 [US1] Внедрить проверку `user.is_blocked` в `get_current_user` в `backend/app/security.py` и во все эндпоинты входа (`verify_sms_code`, `esia_callback_get`, `esia_callback_post`, `esia_direct_login`) в `backend/app/routers/auth.py` (возврат `403` без выдачи JWT), а также в `GET /api/ideas` при `mine=true` в `backend/app/routers/public.py`
- [x] T008 [US1] Реализовать `GET /api/moderator/users` (Unicode-поиск, фильтры `status`/`role`, счётчики `ideas_count`/`votes_count` без N+1 и без сырых телефонов/ЕСИА) и `PATCH /api/moderator/users/{user_id}` (идемпотентность, защита себя и любых модераторов) в `backend/app/routers/moderator.py`
- [x] T009 [P] [US1] Добавить контекстное распознавание блокировки (`accountBlocked` для `ru` и `sah`) в `app/src/lib/errors.ts` и глобальный перехват `403` блокировки в `app/src/providers/AppProvider.tsx` (`blockedNotice` + выход из сессии при `403` от `fetchMe`/`fetchCabinet`, с показом сообщения на `app/src/app/login/page.tsx` и блокировкой смены округа в закрытой сессии)
- [x] T010 [P] [US1] Добавить двуязычные ключи `RU / Саха тыла` для вкладки «Пользователи» и сообщений о блокировке в `app/src/lib/i18n.ts`
- [x] T011 [US1] Добавить 5-ю вкладку «Пользователи» (поиск, фильтры активные/заблокированные/модераторы, необязательное поле причины блокировки, кнопки блокировки/разблокировки с защитой модераторов, без переделки компоновки первых 4 вкладок) в `app/src/app/moderator/page.tsx`

**Checkpoint**: Все тесты US1 проходят (`pytest` + `errors.test.ts`), модератор управляет пользователями, заблокированный пользователь получает понятный отказ на `RU / Саха тыла`.

---

## Phase 3: User Story 2 — Заметное информирование жителя о 4 решениях модератора (Priority: P1)

**Goal**: При любом из 4 решений (`rejected`, `merged`, `published`/`voting`, `official_reply`) автор видит счётчик непросмотренных решений у «Профиля» в шапке, яркий баннер в `/profile` и `/votes` («Мои идеи») с переходом к карточке, и отметка снимается после просмотра; у `merged` исправлена подпись (без «Причина отклонения»).

**Independent Test**: `pytest backend/tests/test_users_and_decisions.py -k "decision"` + сквозная проверка от действия модератора до индикатора в `SiteHeader`, баннера в `/profile` и `/votes` и сброса после открытия карточки.

### Tests for User Story 2 (TDD — write FIRST, verify FAIL) ⚠️

- [x] T012 [P] [US2] Написать падающие тесты в `backend/tests/test_users_and_decisions.py`: обновление `decision_at` при всех 4 решениях (`publish`, `merge`, `reject`, `official-reply`), подсчёт `unread_decisions_count` в `/api/auth/me` и `/api/cabinet`, повторное появление непросмотренности после `official_reply` поверх `publish`, авто-сброс `author_seen_at` при `GET /api/ideas/{id}` автором (и отсутствие сброса при открытии модератором/чужим), `POST /api/ideas/decisions/mark-seen`, поля `duplicate_of_title`/`duplicate_of_accessible` и `rejection_reason is None` у новых слияний

### Implementation for User Story 2

- [x] T013 [US2] Обновить `publish_idea`, `merge_duplicate_idea` (`source.rejection_reason = None`), `reject_idea` и `set_official_reply` в `backend/app/routers/moderator.py` для записи `decision_at = utcnow()`
- [x] T014 [US2] Реализовать подсчёт `unread_decisions_count` в `user_to_out` (`backend/app/routers/auth.py`), вычисление `decision_type`, `has_unread_decision` (только для автора) и `duplicate_of_title`/`duplicate_of_title_sah`/`duplicate_of_accessible` в `build_idea_out` (`backend/app/routers/public.py`), авто-сброс `author_seen_at` в `GET /api/ideas/{idea_id}` и новый эндпоинт `POST /api/ideas/decisions/mark-seen` в `backend/app/routers/public.py`
- [x] T015 [P] [US2] Добавить ключи `RU / Саха тыла` в `app/src/lib/i18n.ts` для счётчика шапки, баннера решений (все 4 типа событий), кнопок перехода и подтверждения прочтения, а также корректной подписи слияния («Объединена с похожей инициативой»)
- [x] T016 [US2] Добавить заметный индикатор/счётчик непросмотренных решений у кнопки «Профиль» (десктоп и мобильное меню, с доступным `aria-label`) в `app/src/components/SiteHeader.tsx`
- [x] T017 [US2] Создать переиспользуемый компонент `app/src/components/DecisionNoticeBanner.tsx` (показывает список непросмотренных решений по 4 событиям, открывает нужную карточку идеи, поддерживает кнопку «Отметить прочитанным» с вызовом `markDecisionsSeen` и `refreshUser()`)
- [x] T018 [US2] Подключить `DecisionNoticeBanner` и `IdeaDetailDialog` в `app/src/app/profile/page.tsx`, исправить блок решений в карточках кабинета (разделить `status === "merged"` и `status === "rejected"`, никогда не выводить «Причина отклонения» для `merged`), при `403` блокировки от `fetchCabinet` переводить сессию в `logout` + `blockedNotice` (скрывая смену округа) и обновлять счётчик шапки после просмотра

**Checkpoint**: Все 4 события выставляют счётчик у «Профиля», показывают баннер в `/profile`, сбрасываются при просмотре, `merged` имеет нейтральную подпись.

---

## Phase 4: User Story 3 — Разделы «Мои идеи» (`/votes`) и окно подробностей (`IdeaDetailDialog`) (Priority: P2)

**Goal**: В `/votes` при выборе «Мои идеи» гость получает предложение войти, авторизованный житель видит свои идеи во всех статусах (включая `pending_moderation`, `rejected`, `merged`) с баннером решений и плашками прямо на карточках; в `IdeaDetailDialog` для `rejected` и `merged` отображается честный блок решения (без шкалы этапов и поддержки) с переходом к целевой инициативе.

**Independent Test**: Проверить гостя и автора в `/votes` («Мои идеи») и открыть `IdeaDetailDialog` для `rejected`, `merged` (с доступной и с недоступной целевой идеей) и чужой скрытой идеи (`404`).

### Implementation for User Story 3

- [x] T019 [US3] Обновить `app/src/app/votes/page.tsx`: подключить `DecisionNoticeBanner`, при нажатии «Мои идеи» неавторизованным пользователем показывать понятное предложение войти (`StateNotice` со ссылкой `/login?next=/votes?mine=true`), при включённом «Мои идеи» допускать фильтрацию по статусам автора (`pending_moderation`, `rejected`, `merged`) и обновлять `refreshUser()` после закрытия/просмотра `IdeaDetailDialog`
- [x] T020 [P] [US3] Обновить `app/src/components/IdeaVoteCard.tsx`: в списке показывать компактную плашку решения для `rejected` («Причина отклонения») и `merged` («Объединена с похожей инициативой» + название цели, без ярлыка отклонения), а для непубличных/закрытых статусов не провоцировать к поддержке
- [x] T021 [US3] Обновить `app/src/components/IdeaDetailDialog.tsx`: для `rejected` и `merged` показывать выделенный блок решения модератора вместо шкалы активных этапов, скрывать блок голосования «Поддержать» и форму комментариев с коротким пояснением, добавить кнопку перехода к основной инициативе (`duplicate_of_id`) при `duplicate_of_accessible` (или вежливое пояснение при её недоступности), а также синхронизировать `refreshUser()` при открытии автором идеи с `has_unread_decision`

**Checkpoint**: `/votes` («Мои идеи») и `IdeaDetailDialog` полностью закрывают все разрывы отображения для `rejected` и `merged`.

---

## Phase 5: User Story 4 & Polish — Двуязычие, доступность (ГОСТ), чистота витрины и финальная кросс-проверка (Priority: P2)

**Goal**: Гарантированный паритет `RU / Саха тыла`, 0 утечек техтерминов/HTTP-кодов, ГОСТ-эргономика (`>= 48×48 px`, `360–1440 px`, 3 контрастные схемы), прохождение всех автотестов и сборки.

- [x] T022 [P] [US4] Включить `components/DecisionNoticeBanner.tsx` в список `I18N_SCREENS` и добавить проверки новых ключей (`accountBlocked`, нейтральная подпись для `merged`, уведомления, вкладка пользователей) в `app/src/lib/storefront.test.ts`
- [x] T023 [US4] Проверить `app/src/app/globals.css` / компоненты на доступность (контраст бейджа/баннера в 3 схемах ГОСТ, `min-h-12` у интерактивных кнопок/ссылок, перенос длинных причин блокировки и отклонения на `360 px`)
- [x] T024 Запустить полный прогон верификации: `pytest` в `backend/`, `npm run typecheck`, `npm run build`, `npx --yes tsx app/src/lib/errors.test.ts`, `npx --yes tsx app/src/lib/storefront.test.ts`
- [x] T025 Обновить `specs/003-moderator-users-rejection-ux/checklists/requirements.md` при необходимости и зафиксировать результаты верификации перед итоговым отчётом

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Foundational)**: Нет зависимостей — старт немедленно; **блокирует** Phases 2–4.
- **Phase 2 (US1 — Пользователи и блокировка)**: Зависит от Phase 1; доставляет независимый MVP-инкремент (управление пользователями).
- **Phase 3 (US2 — Уведомления о 4 решениях)**: Зависит от Phase 1 (и использует `refreshUser`/`IdeaOut` из Phase 1); может разрабатываться параллельно с US1 после Phase 1.
- **Phase 4 (US3 — `/votes` «Мои идеи» и `IdeaDetailDialog`)**: Зависит от Phase 3 (`DecisionNoticeBanner`, расширенный `IdeaOut` и `refreshUser`).
- **Phase 5 (US4 & Polish)**: Зависит от завершения Phases 2–4.

### Within Each Story (TDD)

1. Сначала падающие тесты (`T005`–`T006` для US1; `T012` для US2).
2. Модели/схемы/миграция → серверная логика → клиентские типы/i18n/errors → UI-компоненты и страницы.
3. После каждого этапа — проверка прохождения тестов.

### Parallel Opportunities

- `T003` и `T004` (Pydantic-схемы и TS-типы) — параллельно после `T001`–`T002`.
- `T005` и `T006` (TDD-тесты бэкенда и `errors.test.ts`) — параллельно.
- `T009`, `T010` — параллельно с `T007`–`T008`.
- `T015` — параллельно с `T013`–`T014`.
- `T020` — параллельно с `T019`.
