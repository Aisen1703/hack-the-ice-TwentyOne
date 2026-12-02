# Tasks: Прозрачность голосования, аналитика мэрии, шеринг инициатив и проверка устойчивости

**Input**: Design documents from `/specs/004-civic-transparency-and-qa/`
**Prerequisites**: [spec.md](./spec.md) (Clarified 16/16), [plan.md](./plan.md), [data-model.md](./data-model.md), [contracts/api.md](./contracts/api.md)

**Tests**: Используется строгий **TDD**: в Треке A и Треке B сначала пишутся падающие тесты (`backend/tests/test_transparency_and_qa.py`, `app/src/lib/storefront.test.ts` / `errors.test.ts`), затем минимальная реализация до прохождения и финальная верификация (`pytest`, `typecheck`, `build`).

**Organization**: Задачи разделены на **3 независимых трека с непересекающимися файлами** для параллельной/последовательной работы отдельных воркеров Superpowers:
- **Трек A (Backend + миграция `0003` + `pytest` + бенчмарк)** — 11 задач (`T001`–`T011`), только `backend/` и `scripts/`.
- **Трек B (Frontend UI + OG-маршруты + `RU/Саха` + ГОСТ A11y + фронт-тесты)** — 13 задач (`T012`–`T024`), только `app/`, строго по замороженному [contracts/api.md](./contracts/api.md).
- **Трек C (Пост-деплой Q&A на VPS + синхронизация документации)** — 4 задачи (`T025`–`T028`), только после выкатки Треков A + B.

## Таблица непересекающегося владения файлами

| Трек | Разрешённые директории / файлы | Запрещено трогать |
|---|---|---|
| **Трек A** | `backend/alembic/versions/0003_*.py`, `backend/app/**`, `backend/tests/test_transparency_and_qa.py`, `scripts/load_and_antifraud_bench.py` | `app/**`, `docs/**`, `README.md`, `nginx/**` |
| **Трек B** | `app/src/**` | `backend/**`, `scripts/**`, `docs/**`, `README.md`, `nginx/**` |
| **Трек C** | `docs/VOTE_TRACE.md`, `docs/TEST_MATRIX.md`, `docs/ARCHITECTURE_TOUR.md`, `docs/diagrams/*.excalidraw`, `README.md`, `/understand/` (и живой запуск `scripts/load_and_antifraud_bench.py`) | `backend/app/**`, `app/src/**` |

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Может выполняться параллельно (разные файлы, нет незавершённых зависимостей)
- **[Story]**: Принадлежность к пользовательской истории (`US1`–`US6`); задачи Setup/Foundational/Verification/Polish — без метки истории

---

## Трек A: Backend, миграция 0003, pytest и скрипт бенчмарка (`backend/`, `scripts/`)

**Goal**: Схема БД, миграция `0003`, все серверные эндпоинты по [contracts/api.md](./contracts/api.md), режим «Только локальный ИИ» по умолчанию, автотесты `pytest` и скрипт нагрузочного/антифрод-бенчмарка.

**Independent Test**: `pytest` в `backend/` (`test_critical.py`, `test_users_and_decisions.py`, `test_transparency_and_qa.py`) + прогон `python scripts/load_and_antifraud_bench.py` на локальном сервере.

### Phase A1: Foundational (БД, миграция 0003, схемы)

- [x] T001 Добавить `User.district_id` (`Integer`, FK `districts.id`, `ondelete="SET NULL"`, `nullable=True`), `Vote.receipt_code` (`String(24)`, `nullable=False`, `unique=True`), `Vote.district_id` (`Integer`, FK `districts.id`, `ondelete="SET NULL"`, `nullable=True`) и модель `SystemSetting` (`key: String(64) PK`, `value: String(255) NOT NULL`, `updated_at: DateTime(timezone=True) NOT NULL`) в `backend/app/models.py`
- [x] T002 Создать обратимую Alembic-миграцию `backend/alembic/versions/0003_receipts_district_and_ai_settings.py` (`down_revision = "0002_user_blocking_and_idea_decisions"`): создание `system_settings` с начальной строкой `("ai_local_only", "true")`, добавление `users.district_id`, `votes.district_id`, `votes.receipt_code` (с `backfill` существующих голосов форматом `YKT-XX-XXXXXX`, переводом в `NOT NULL` через `batch_alter_table`, уникальным индексом `uq_votes_receipt_code` и `ix_votes_district_id`) и полным `downgrade()`, совместимым с SQLite и PostgreSQL 16
- [x] T003 [P] Расширить и добавить Pydantic-схемы в `backend/app/schemas.py` строго по `contracts/api.md`: `UserOut` (`district_id`, `district_label`, `district_label_sah`), `UserDistrictIn` (`district_id: int | None`), `VoteOut` (`receipt_code`, `voted_at`, `district_id`, `district_label`, `district_label_sah`), `AuditVoteRow` (`receipt_code`, `auth_method`, `district_label`, `district_label_sah`), `ReceiptTraceOut`, `SurveyProtocolOut`, `ProtocolDistrictRow`, `ProtocolBlockedReasonRow`, `ModeratorAnalyticsOut`, `AnalyticsDistrictRow`, `AnalyticsCategoryRow`, `ModerationFunnelOut`, `AiSettingsIn`, `AiSettingsOut`, `BenchCleanupIn`, `BenchCleanupOut`

### Phase A2: TDD-тесты Трека A (написать ПЕРВЫМИ, убедиться, что падают) ⚠️

- [x] T004 [US1] [US2] [US4] [US6] Написать падающие интеграционные тесты в `backend/tests/test_transparency_and_qa.py`: (US1) выдача уникального `YKT-XX-XXXXXX` в `VoteOut` и `cabinet.my_votes`, поиск `?q=` в аудите, трассировка `GET /api/moderator/audit/receipt/{code}` (маска контакта, связанные повторы, отсутствие `option_id`/`option_text`, `404` при неверном коде, отсутствие публичного поиска); (US2) сохранение округа `PATCH /api/auth/me/district`, протоколы `GET /api/moderator/surveys/{id}/protocol` и `protocol.csv` (UTF-8 BOM, `;`, кириллица, сумма 15 округов + «Округ не указан» равна `total_votes`, экранирование `=+-@`, 0 ПДн, опрос с 0 голосов); (US4) `GET /api/moderator/analytics` и `GET/PUT /api/moderator/ai-settings` (дефолт `local_only=True` без внешнего запроса, ручное переключение, явные поля `layer3.mode`/`external_used`); (US6) параллельная гонка 10 голосов одного пользователя (ровно 1 принят, 9 в аудите) и `POST /api/moderator/bench/cleanup` (защита опроса №1, удаление только `[BENCH]`-данных)

### Phase A3: Реализация Трека A

- [x] T005 [US1] [US2] Обновить `user_to_out` (поля `district_id`, `district_label`, `district_label_sah`) и реализовать `PATCH /api/auth/me/district` (`get_current_user`, проверка существования округа в `districts`, `404` при несуществующем) в `backend/app/routers/auth.py`
- [x] T006 [US1] [US2] Реализовать в `backend/app/routers/public.py` генератор уникального кода квитанции `YKT-{survey_id:02d}-{6_CHARS}` (алфавит `23456789ABCDEFGHJKLMNPQRSTUVWXYZ` через `secrets.choice`, ретрай при коллизии), сохранение `receipt_code` и `district_id = current_user.district_id` в `cast_vote`, возврат `receipt_code`/`voted_at`/`district_*` в `VoteOut`, а также отдачу `receipt_code` и `district_*` в `get_cabinet` (`my_votes`)
- [x] T007 [US1] [US2] Реализовать в `backend/app/routers/moderator.py`: фильтрацию `?q=` и поля `receipt_code`/`auth_method`/`district_*` в `GET /api/moderator/audit/{survey_id}`, трассировку `GET /api/moderator/audit/receipt/{receipt_code}` (без раскрытия `option_id`/`option_text`, со связанными `VoteAuditAttempt`), а также `GET /api/moderator/surveys/{survey_id}/protocol` и `GET /api/moderator/surveys/{survey_id}/protocol.csv` (stdlib `csv`, `utf-8-sig`, `;`, защита от формульных инъекций, 15 округов + «Округ не указан», 0 ПДн)
- [x] T008 [US4] Обновить `backend/app/llm_adapter.py` (`analyze(..., local_only: bool = False)` для совместимости с прямыми юнит-тестами, возврат `mode: "local_only" | "external_cloud" | "local_fallback"` и `external_used: bool` при сохранении `engine="local-fallback"` и `ai_draft_unavailable=True` без внешнего вызова), `backend/app/moderation.py` (чтение `ai_local_only` из `system_settings` с дефолтом `True`) и `backend/app/routers/moderator.py` (`GET/PUT /api/moderator/ai-settings` и агрегирующая аналитика `GET /api/moderator/analytics`)
- [x] T009 [US6] Реализовать в `backend/app/routers/moderator.py` защищённый эндпоинт `POST /api/moderator/bench/cleanup` (запрет удаления опроса `#1` / `is_protected`, удаление только опросов с префиксом `"[BENCH] "`, идей с префиксом `"[BENCH] "` и тестовых пользователей `+7999999...`)
- [x] T010 [P] [US6] Создать воспроизводимый скрипт `scripts/load_and_antifraud_bench.py` (stdlib + `httpx`): создание изолированного опроса `[BENCH]`, параллельная гонка 10 голосов одного пользователя, повтор телефон ↔ ЕСИА, burst-проверка rate-limit с параллельным контролем `/health` и `/api/surveys`, замер среднего и p95 времени локальной проверки текста и фото Слоёв 1–2 и обязательный `finally`-вызов `POST /api/moderator/bench/cleanup`
- [x] T011 Запустить верификацию Трека A: `pytest` в `backend/` (`test_critical.py`, `test_users_and_decisions.py`, `test_transparency_and_qa.py`) и пробный локальный прогон `scripts/load_and_antifraud_bench.py`

**Checkpoint Трека A**: Все `pytest`-тесты зелёные, миграция `0003` обратима на SQLite и PostgreSQL, контракт [contracts/api.md](./contracts/api.md) полностью соблюдён.

---

## Трек B: Frontend UI, OG-страницы, RU/Саха, ГОСТ A11y и фронт-тесты (`app/`)

**Goal**: Пользовательский и модераторский интерфейс строго по [contracts/api.md](./contracts/api.md), с полным двуязычием `RU / Саха тыла`, ГОСТ Р 52872-2019 (`360–1440 px`, кнопки `>= 48×48 px`, 3 темы), 0 HTTP-кодов и техтерминов на экране жителя и прохождением `storefront.test.ts`.

**Independent Test**: `npm run typecheck`, `npm run build`, `npx --yes tsx app/src/lib/errors.test.ts`, `npx --yes tsx app/src/lib/storefront.test.ts` в `app/`.

### Phase B1: Foundational & TDD-тесты Трека B

- [x] T012 [P] Обновить TypeScript-интерфейсы и функции клиента в `app/src/lib/api.ts` строго по `contracts/api.md`: `UserOut` (`district_*`), `VoteOut` (`receipt_code`, `voted_at`, `district_*`), `ModerationReport["layer3"]` (`mode`, `external_used`), `CabinetVoteRow`, `AuditVoteRow`, `ReceiptTraceOut`, `SurveyProtocolOut`, `ModeratorAnalyticsOut`, `AiSettingsOut`, а также `updateMyDistrict`, `fetchSurveyAudit`, `fetchReceiptTrace`, `fetchSurveyProtocol`, `downloadSurveyProtocolCsv`, `fetchModeratorAnalytics`, `fetchModeratorAiSettings`, `updateModeratorAiSettings`
- [x] T013 [P] Добавить все новые ключи `RU / Саха тыла` в `DICT.ru` и `DICT.sah` в `app/src/lib/i18n.ts` (квитанция голоса, копирование кода и ссылки, кнопка «Поделиться», прямые страницы идеи/опроса, заголовки протокола, аналитика 6-й вкладки, тумблер «Только локальный ИИ» и статусы 3 слоёв — без `DEV_TOKENS`, HTTP-кодов и слова «БД»)
- [x] T014 [US1] [US3] [US5] Расширить падающие тесты в `app/src/lib/storefront.test.ts` (добавить `components/ShareButton.tsx` и `components/DirectDetailViews.tsx` в `I18N_SCREENS`, а `app/ideas/[id]/page.tsx`, `app/votes/[id]/page.tsx` и `components/ProtocolPrintView.tsx` в `ALIGNED_SCREENS`, проверить наличие новых ключей `RU/Саха` и отсутствие `DEV_TOKENS` в витрине и `/moderator`) и при необходимости дополнить `app/src/lib/errors.test.ts`

### Phase B2: Реализация Трека B по пользовательским историям

- [x] T015 [US1] [US2] Обновить `app/src/providers/AppProvider.tsx` (синхронизация `myDistrictId` с `user.district_id` после `fetchMe`, вызов `updateMyDistrict` для авторизованного жителя) и `app/src/app/profile/page.tsx` (сохранение округа на сервере, показ `receipt_code` формата `YKT-XX-XXXXXX`, времени учёта и кнопки копирования `>= 48×48 px` в «Моих голосах»)
- [x] T016 [US1] Обновить `app/src/components/SurveyCard.tsx`: показывать блок «Квитанция голоса» (`receipt_code`, время учёта, кнопка копирования `>= 48×48 px`) сразу после голосования и встроить `ShareButton`
- [x] T017 [P] [US3] Создать компонент `app/src/components/ShareButton.tsx` (Web Share API на мобильных устройствах + fallback в буфер обмена с понятным уведомлением «Ссылка скопирована» на `RU / Саха тыла`, размер `>= 48×48 px`, токены `yak-*`) и подключить его в `app/src/components/IdeaVoteCard.tsx` и `app/src/components/IdeaDetailDialog.tsx`
- [x] T018 [US3] Вынести переиспользуемую клиентскую обёртку просмотра прямой идеи и опроса в `app/src/components/DirectDetailViews.tsx` (на базе `IdeaDetailDialog`/`SurveyCard`, с поддержкой, комментариями и возвратом в `/votes`), обновить `app/src/components/IdeaDetailDialog.tsx` и добавить `metadataBase` в `app/src/app/layout.tsx` для абсолютных OG-изображений
- [x] T019 [P] [US3] Создать серверные страницы `app/src/app/ideas/[id]/page.tsx` и `app/src/app/votes/[id]/page.tsx` с `generateMetadata()` (Open Graph + Twitter preview для мессенджеров: заголовок, округ, краткое описание, фото инициативы при наличии; при `404`/закрытом статусе — нейтральные метаданные портала без раскрытия закрытой заявки)
- [x] T020 [P] [US2] Добавить печатные стили `@media print` в `app/src/app/globals.css` и создать компонент официального печатного бланка протокола ОА г. Якутска `app/src/components/ProtocolPrintView.tsx` (номер и вопрос опроса, итоги по вариантам, матрица 15 округов + «Округ не указан», сводка отбитых попыток по причинам, дата/время формирования, место подписи модератора, кнопка печати/PDF, **0 ПДн**)
- [x] T021 [US1] [US2] Обновить вкладки «Опросы и решения» и «Аудит» в `app/src/app/moderator/page.tsx`: кнопки «Скачать протокол (CSV)» и «Печатный бланк (PDF)» (`ProtocolPrintView`) в «Опросы и решения»; строка поиска по коду квитанции `YKT-XX-XXXXXX`, вывод кода/способа входа/округа в таблице аудита и панель трассировки голоса с маскированным контактом и связанными отбитыми попытками (без раскрытия выбранного варианта)
- [x] T022 [US4] Добавить в `app/src/app/moderator/page.tsx`: 6-ю вкладку «Аналитика» на чистых CSS-полосах с `yak-*` токенами (15 округов — идеи и голоса, 6 категорий, воронка 3-слойной модерации), тумблер режима «Только локальный ИИ» (`GET/PUT /api/moderator/ai-settings`) и чёткое разделение на карточке заявки локальных проверок без интернета (Слои 1–2) и Слоя 3 (чистыми формулировками без `DEV_TOKENS`)
- [x] T023 [US5] Провести проверку адаптивности (`360 px` и `1440 px`), двуязычия (`RU / Саха тыла`), режима для слабовидящих (`100% / 125% / 150%`, 3 контрастные схемы ГОСТ, кнопки `>= 48×48 px`) на всех новых/обновлённых компонентах
- [x] T024 Запустить полный прогон верификации Трека B в `app/`: `npm run typecheck`, `npm run build`, `npx --yes tsx src/lib/errors.test.ts`, `npx --yes tsx src/lib/storefront.test.ts`

**Checkpoint Трека B**: Сборка Next.js, проверка типов и оба фронтенд-теста проходят без ошибок; на портале жителя и в `/moderator` 0 `DEV_TOKENS` и сырых цветов.

---

## Трек C: Пост-деплой Q&A на VPS и синхронизация документации (после выкатки A + B)

**Goal**: Подтверждённый живой нагрузочный/антифрод-прогон на VPS с чистой витриной и актуальная проектная документация.

**Independent Test**: Повторный `GET /api/surveys` и `GET /api/leaderboard` на VPS без тестовых записей + актуальные схемы и таблицы в `docs/`.

- [ ] T025 [US6] Выполнить живой прогон `python scripts/load_and_antifraud_bench.py --base-url <VPS_URL>` против развёрнутого стенда, сохранить фактические замеры гонки голосов, повтора телефон ↔ ЕСИА, ограничения частоты и задержек локальных проверок Слоёв 1–2 и убедиться в полной автоочистке тестовых данных
- [ ] T026 [P] Обновить `docs/VOTE_TRACE.md` (трассировка `YKT-XX-XXXXXX`, привязка округа, протоколы CSV/PDF) и `docs/TEST_MATRIX.md` (реальные результаты прогона с VPS и новых тестов `004`)
- [ ] T027 [P] Синхронизировать `docs/diagrams/*.excalidraw`, `docs/ARCHITECTURE_TOUR.md`, `README.md` и материалы `/understand/` с реализованной архитектурой фичи `004`
- [ ] T028 Провести финальную проверку живого стенда перед защитой: превью прямых ссылок `/ideas/[id]` и `/votes/[id]`, печать бланка протокола в PDF, поиск квитанции в аудите, 6-я вкладка «Аналитика» и тумблер локального ИИ

---

## Dependencies & Execution Order

### Зависимости между треками и задачами

- **Трек A и Трек B стартуют полностью параллельно** после утверждения `spec.md` и замороженного `contracts/api.md` (файлы не пересекаются).
- Внутри **Трека A**: `T001 -> T002` (и параллельно `T003`), затем TDD `T004`, затем `T005`–`T009`, параллельно `T010`, затем верификация `T011`.
- Внутри **Трека B**: `T012`, `T013` параллельно -> TDD `T014` -> `T015`–`T022` (`T017`, `T019`, `T020` могут выполняться параллельно после `T012`/`T013`) -> `T023` -> `T024`.
- **Трек C (`T025`–`T028`)** запускается строго **после** завершения и деплоя Треков A и B на VPS (`T026` и `T027` параллельны после `T025`).

## Итоговая сводка по трекам

| Трек | Диапазон | Количество задач | Основные результаты |
|---|---|---:|---|
| **Трек A (Backend + QA Bench)** | `T001`–`T011` | **11** | Миграция `0003`, квитанция, протокол CSV/JSON, аналитика, локальный ИИ, cleanup, `pytest`, бенчмарк |
| **Трек B (Frontend UI + OG)** | `T012`–`T024` | **13** | Квитанция в кабинете/голосовании, печатный PDF-бланк, поиск в аудите, 6-я вкладка «Аналитика», тумблер ИИ, «Поделиться» + `/ideas/[id]` & `/votes/[id]`, `RU/Саха`, ГОСТ A11y |
| **Трек C (Пост-деплой Q&A и Docs)** | `T025`–`T028` | **4** | Живой прогон на VPS с уборкой + синхронизация `docs/`, диаграмм, `README.md` и `/understand/` |
| **Всего** | `T001`–`T028` | **28** | Полный цикл от БД до пост-деплой Q&A |
