# Tasks: «Голос горожанина» («Якутск Решает»)

**Input**: [`specs/001-golos-gorozhanina/`](./) — `spec.md`, `plan.md`, `data-model.md`, `contracts/api.md`, `research.md`

**Prerequisites**: канонический скоуп v3 (2026-11-30) и аудит фронтенда (`docs/frontend-audit.md`) синхронизированы.

**Tests**: обязательны — покрывают измеримые критерии `SC-001…SC-008` (антинакрутка, БД, рейтинг, 3 слоя ИИ, модерация).

**Format**: `[ID] [P?] [Story] Description` (`[P]` — параллельно в разных файлах, `[Story]` — `US1…US5`).

---

## Phase 1: Setup (монорепо, инфраструктура и чистка legacy `app/`)

- [ ] T001 Создать структуру `backend/` по плану; перенести базовые модули (`app/`, `alembic/`, `seed_data/`, `tests/`) из `m1-prototype`
- [ ] T002 [P] Добавить `backend/requirements.txt` (вкл. `onnxruntime`, `Pillow`, `redis`) и `.env.example` (`DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `MODERATOR_*`, `DEEPSEEK_API_KEY`, `ENABLE_LOCAL_RUBERT`, `ENABLE_LOCAL_NSFW`, `YANDEX_MAPS_API_KEY`, `SEED_DEMO_DATA`)
- [ ] T003 [P] Добавить `docker-compose.yml`: `postgres` 16 + `pg_trgm`, `redis` 7, `backend`, `frontend`, `nginx`
- [ ] T004 [P] Обновить `.gitignore` для `backend/*.db`, `.venv/`, `node_modules/`, `.env`, загруженных медиафайлов
- [ ] T005 [P] Убрать `output: 'export'` в `app/next.config.mjs` (включить SSR и динамические маршруты)
- [ ] T006 [P] Удалить 6 legacy-страниц Москвы (`app/src/app/{about,archive,ideas,news,specialprojects,video}`) и неиспользуемые `MoscowResultsMap.tsx`, `FloatingWidgets.tsx`

---

## Phase 2: Foundational (блокирующий фундамент БД, API-клиент и rate-limit)

**⚠️ Ни одна история не начинается до завершения этой фазы**

- [ ] T007 Переписать `backend/alembic/versions/0001_initial.py` на явные DDL всех 11 таблиц (`data-model.md`), включая `CREATE EXTENSION IF NOT EXISTS pg_trgm` для Postgres
- [ ] T008 Убрать `Base.metadata.create_all` из `backend/app/db.py`; оставить только миграции `alembic upgrade head`
- [ ] T009 [P] Реализовать ограничения целостности: `UNIQUE(users.phone_normalized)`, частичный `UNIQUE(users.esia_oid) WHERE esia_oid IS NOT NULL`, `UNIQUE(votes.survey_id, phone_normalized)`, частичный `UNIQUE(votes.survey_id, esia_oid) WHERE esia_oid IS NOT NULL`, `point_events`, `ON DELETE CASCADE`
- [ ] T010 [P] Вынести идемпотентные сиды в `backend/app/seed.py` под флагом `SEED_DEMO_DATA`: 15 округов, защищённый опрос `id=1` (`is_protected=true`), 10–15 реалистичных инициатив Якутска с координатами `latitude`/`longitude`
- [ ] T011 [P] Вынести `DATABASE_URL`, JWT-секрет и учётку модератора в env без небезопасных dev-дефолтов + настроить CORS в `backend/app/main.py`
- [ ] T012 [P] Реализовать двухуровневый Redis rate-limit (`backend/app/rate_limit.py`, с in-memory fallback): мягкий `30/мин` с IP + жёсткий `5/мин` на `phone/user`
- [ ] T013 Написать `backend/tests/test_db.py`: дубль телефона, дубль `esia_oid`, каскадное удаление, `alembic upgrade head` на SQLite и Postgres
- [ ] T014 [P] Перевести `app/src/lib/api.ts` с синхронных `localStorage`-моков на асинхронный `apiFetch` к реальному REST API (JWT, `FormData`, обработка `409 Conflict` и `403`)

**Checkpoint**: БД, миграции, rate-limit и HTTP-клиент готовы.

---

## Phase 3: User Story 1 — Подача идеи с геометкой и 3-слойной ИИ-модерацией (P1) 🎯 MVP

**Goal**: подача идеи ≤30 сек с 6 каноническими категориями, геометкой и 1–3 фото → 3 слоя автопроверки → статус `pending_moderation`.

**Independent Test**: отправить идею с 4 полями, координатами и фото; проверить EXIF-strip, отчёт 3 слоёв (вкл. Haversine 300 м и NSFW), наличие в кабинете и отсутствие в публичной ленте до публикации.

- [ ] T015 [P] [US1] Тесты контракта и потока `POST /api/ideas` (валидация 6 категорий, фото ≤5 МБ, Haversine 300 м, fallback DeepSeek > 5 сек) в `backend/tests/test_ideas.py`
- [ ] T016 [US1] Реализовать Слой 1 в `backend/app/moderation.py`: правила, `pg_trgm` (≥35% в округе) + расчёт гео-радиуса **300 м формулой Haversine в SQL/Python без PostGIS**
- [ ] T017 [US1] Реализовать Слой 2 в `backend/app/moderation.py`: локальный `ruBERT-tiny2-toxic` ONNX (`<= 20 мс`), валидация фото (`JPEG/PNG/WebP`, `<= 5 МБ`), EXIF-strip (Pillow) и **локальный NSFW ONNX (`Falconsai/NudeNet`)**
- [ ] T018 [US1] Реализовать Слой 3 в `backend/app/llm_adapter.py`: `LLMAdapter` (`DeepSeek`) — 6 категорий (Дороги, Общественный транспорт, Благоустройство, ЖКХ, Социальная сфера, Экология), резюме 2 предложения, черновик опроса RU + Саха, таймаут/fallback `> 5 сек`
- [ ] T019 [US1] Реализовать `POST /api/ideas`, `GET /api/ideas` (вкл. поиск `q` и фильтр по 6 категориям), `GET /api/ideas/{id}`, `POST /api/ideas/{id}/support`, `POST /api/ideas/{id}/comments` в `backend/app/routers/public.py`
- [ ] T020 [US1] Оживить `app/src/app/propose/page.tsx`: 6 канонических категорий (заменить `Другое` на `ЖКХ`), геометка Yandex Maps с fallback на 15 округов, валидация/превью 1–3 фото (≤5 МБ), сохранение черновика в `localStorage` + offline-toast, убрать московские тексты и промо-баннер
- [ ] T021 [US1] Добавить текстовый поиск, канонические 6 категорий и реальные запросы API на `app/src/app/votes/page.tsx` + отображение официального ответа и статус-бара в карточке идеи

---

## Phase 4: User Story 2 — Вход (`AuthAdapter`) и голосование с антинакруткой (P1) 🎯 MVP

**Goal**: вход по телефону (SMS-демо) или Mock ЕСИА OAuth2 с `esia_oid` (без СНИЛС и без Email+пароль) + один окончательный голос на опрос.

**Independent Test**: проголосовать в опросе `id=1`, повторить с того же устройства и с новой сессии (по `phone_normalized` и по `esia_oid`) — получить `409 Conflict` и запись в `vote_audit_attempts`.

- [ ] T022 [P] [US2] Тесты авторизации и антинакрутки в `backend/tests/test_critical.py`: `duplicate_phone`, `duplicate_esia_oid`, другая сессия, закрытый опрос, rate-limit (`30/мин` IP, `5/мин` user)
- [ ] T023 [US2] Реализовать `AuthAdapter` в `backend/app/auth_adapter.py` и `backend/app/routers/auth.py`: SMS-демо (`request`/`verify`), **Mock ЕСИА OAuth2 (`GET /api/auth/esia/authorize` → `GET/POST /api/auth/esia/callback?code=`)** с `esia_oid` (`urn:esia:sbj_id`) и `is_esia_verified=true`, отдельный вход модератора, `GET /api/auth/me`
- [ ] T024 [US2] Реализовать `POST /api/surveys/{id}/vote` в `backend/app/routers/public.py`: проверка `UNIQUE`, отказ `409 Conflict`, запись `vote_audit_attempts` (`duplicate_phone | duplicate_esia_oid`)
- [ ] T025 [US2] Оживить `app/src/app/login/page.tsx`: убрать выбор округа на входе, подключить реальный SMS-демо и Mock ЕСИА OAuth2 (без СНИЛС и Email+пароль), добавить кнопку выхода в UI
- [ ] T026 [US2] Подключить реальное голосование, проценты итогов и обработку `409 Conflict` в виджете голосования (`app/src/app/votes/page.tsx` / `IdeaDetailDialog.tsx`)

---

## Phase 5: User Story 3 — Прозрачные итоги «Было / Стало» и рейтинг активных горожан (P2)

**Goal**: публичный экран `/results` («Было / Стало», официальное решение) и рейтинг горожан (`+10/+2/+25/+50`, кап `50/сут`).

**Independent Test**: проверить `/results` без авторизации; начислить баллы за одобренную идею, >25 голосов за сутки, перевод в план и реализацию — сверить формулу и лимит `50/сут`.

- [ ] T027 [P] [US3] Тесты рейтинга (`+10/+2/+25/+50`, суточный лимит `50/сут` за голоса) и публичных итогов (вкл. 0 голосов) в `backend/tests/test_points_and_results.py`
- [ ] T028 [US3] Реализовать сервис баллов `backend/app/points.py` и эндпоинты `GET /api/leaderboard`, `GET /api/cabinet`, `GET /api/results` в `backend/app/routers/public.py`
- [ ] T029 [US3] Защитить опрос `id=1` (`is_protected=true`, возврат `403 Forbidden` при закрытии/удалении/сбросе) в `backend/app/routers/moderator.py`
- [ ] T030 [US3] Оживить `app/src/app/results/page.tsx`: завершённые опросы из `/api/results`, графики/проценты, официальное решение, статус реализации, фото «Было / Стало»
- [ ] T031 [US3] Оживить `app/src/app/profile/page.tsx` (вкладки «Мои идеи» с причиной отказа и «Мои голоса», баланс баллов без сброса при входе) и `app/src/app/rating/page.tsx` (реальная таблица лидеров + фильтр по 15 округам)

---

## Phase 6: User Story 4 — Панель модератора на 4 вкладки (P2)

**Goal**: единая панель модератора из 4 рабочих вкладок с ИИ-подсказками и журналом аудита БД.

**Independent Test**: войти модератором, отклонить идею с причиной, объединить дубль, опубликовать и создать опрос из черновика `DeepSeek`, скрыть токсичный комментарий, открыть аудит `id=1`.

- [ ] T032 [P] [US4] Интеграционный тест всех 4 вкладок модерации и защиты `id=1` в `backend/tests/test_moderator.py`
- [ ] T033 [US4] Реализовать 11 эндпоинтов `/api/moderator/*` в `backend/app/routers/moderator.py` (вкл. `merge`, `official-reply`, `before_photo_url`/`after_photo_url`, начисление `+10/+25/+50` через `points.py`, аудит `duplicate_phone | duplicate_esia_oid`)
- [ ] T034 [US4] Перестроить `app/src/app/moderator/page.tsx` на **4 рабочие вкладки** (`Инициативы`, `Комментарии`, `Опросы и решения`, `Аудит БД`) с формой входа модератора, отчётом 3 слоёв ИИ (дубли 300 м, `ruBERT`, `NSFW`, черновик `DeepSeek`), кнопками действий и таблицей аудита
- [ ] T035 [US4] Добавить ссылку «Модератор» в `app/src/components/SiteHeader.tsx`

---

## Phase 7: User Story 5 — Карта Yandex Maps, доступность ГОСТ/WCAG и `RU / Саха тыла` (P3)

- [ ] T036 [P] [US5] Реализовать `GET /api/ideas/map` в `backend/app/routers/public.py` и подключить **Yandex Maps API** в `app/src/app/map/page.tsx` (цветные пины по статусам, кластеризация, попапы + автоматический fallback на 15 карточек округов при отсутствии ключа / сбое API)
- [ ] T037 [P] [US5] Перенести и расширить рабочий `i18n` (`app/src/lib/i18n.ts` + контекст + словари `RU / Саха тыла`: интерфейс, 15 округов, 6 категорий, статусы, поля `*_sah` из API), заменить 2-строчную заглушку в `SiteHeader.tsx`
- [ ] T038 [P] [US5] Доработать `app/src/providers/AccessibilityProvider.tsx` и `AccessibilityPanel.tsx` под ГОСТ/WCAG: добавить тему «Тёмно-синим по голубому» (3-я контрастная схема) и переключатель скрытия декоративных изображений к существующим `100/125/150%` и `>=48px`

---

## Phase 8: Polish, верификация и сдача

- [ ] T039 [P] Обновить `README.md` монорепозитория: описание, Mermaid-схема архитектуры и команды запуска из `quickstart.md`
- [ ] T040 Прогнать полный сквозной демо-путь из `quickstart.md` (вкл. повторный голос с 2 устройств и отключение DeepSeek)
- [ ] T041 Прогнать `pytest`, `npx tsc --noEmit` и `npm run build` на чистой копии; проверить, что сиды включаются только через `SEED_DEMO_DATA`
- [ ] T042 Развернуть сборку на VPS (Docker Compose + Nginx + HTTPS) и получить подтверждение владельца перед публикацией/пушем

---

## Dependencies & Execution Order

- **Phase 1** → **Phase 2 (блокирующий)** → `US1` + `US2` (P1, ядро MVP) → `US3` + `US4` (P2) → `US5` (P3) → **Phase 8**.
- Внутри каждой истории: сначала падающие тесты (TDD), затем бэкенд-логика/эндпоинты, затем оживление экранов `app/`.
- Задачи с `[P]` в разных файлах можно выполнять параллельно.
