# Сводная матрица тестирования проекта

Единый реестр всех **38 автотестов** (`30` Pytest + `8` Frontend `tsx`), **живых E2E-проверок** и **живого нагрузочного/антифрод-бенчмарка** (`scripts/load_and_antifraud_bench.py`) на боевом HTTPS-стенде `https://87-239-110-171.sslip.io`, а также чеклиста ручной проверки мобильной версии `360px` / доступности ГОСТ 60+.

## 1. Команды запуска автотестов и бенчмарка

| Контур | Команда (из корня репозитория) | Покрытие |
|---|---|---|
| **Backend (Pytest)** | `cd backend && .\.venv\Scripts\pytest.exe -v` *(Windows)* / `cd backend && pytest -v` *(Linux/macOS)* | `30` тестов (`21` в [`test_critical.py`](../backend/tests/test_critical.py) + `4` в [`test_users_and_decisions.py`](../backend/tests/test_users_and_decisions.py) + `5` в [`test_transparency_and_qa.py`](../backend/tests/test_transparency_and_qa.py)) |
| **Frontend (tsx)** | `cd app && npx tsx src/lib/phone.test.ts && npx tsx src/lib/errors.test.ts && npx tsx src/lib/storefront.test.ts && npx tsx src/lib/ymaps.test.ts` | `8` проверок (`3` скрипта + `5` субтестов `node:test`) |
| **Typecheck + Build** | `cd app && npm run typecheck && npm run build` | Типы TypeScript и production-сборка Next.js 15 |
| **Нагрузочный / антифрод-бенчмарк** | `python scripts/load_and_antifraud_bench.py --base-url https://87-239-110-171.sslip.io` | Гонка `10` параллельных голосов, повтор телефон ↔ ЕСИА, burst `429`, latency Слоёв 1–2 и автоочистка `[BENCH]` |

---

## 2. Backend-тесты (`pytest` — 30 тестов)

### 2.1. Базовые критические сценарии и безопасность (`test_critical.py` — 21 тест)

| ID | Слой | Тест и ссылка | Что проверяет | Ожидаемый результат | Команда запуска |
|---|---|---|---|---|---|
| BE-01 | Backend | [`test_phone_normalization_equivalence`](../backend/tests/test_critical.py#L17-L23) | Приведение `+7`, `8`, `7`, `9...` к `7XXXXXXXXXX` и отклонение коротких номеров | Единый формат `79141110001`, `ValueError` на `"12345"` | `pytest -v -k test_phone_normalization_equivalence` |
| BE-02 | Backend | [`test_haversine_distance_accuracy`](../backend/tests/test_critical.py#L26-L31) | Точность гео-формулы `haversine_meters` для координат Якутска | `100–125 м` для сдвига `0.001°` и `> 800 м` для дальних точек | `pytest -v -k test_haversine_distance_accuracy` |
| BE-03 | Backend | [`test_mock_esia_oauth2_flow_without_snils`](../backend/tests/test_critical.py#L67-L102) | Mock ЕСИА OAuth2 (`authorize -> callback -> /me`), JWT-клеймы и одноразовость `code` | Выдан `esia_oid`, нет поля `snils`, повторный `callback` → `400` | `pytest -v -k test_mock_esia_oauth2_flow_without_snils` |
| BE-04 | Backend | [`test_duplicate_vote_by_phone_and_esia_oid_returns_409_and_audits`](../backend/tests/test_critical.py#L106-L173) | Антинакрутка «1 житель = 1 голос» по телефону (`+7`/`8`) и `esia_oid` + аудит БД | Первый голос `200 (+2 балла)`, дубли → `409`, в аудите причины `duplicate_phone` и `duplicate_esia_oid` | `pytest -v -k test_duplicate_vote_by_phone_and_esia_oid_returns_409_and_audits` |
| BE-05 | Backend | [`test_survey_id_1_is_protected_from_close_and_delete`](../backend/tests/test_critical.py#L177-L190) | Защита системного опроса `id=1` от `PATCH status=closed` и `DELETE` | Оба запроса возвращают `403 Forbidden`, опрос остаётся `active` (`is_protected=True`) | `pytest -v -k test_survey_id_1_is_protected_from_close_and_delete` |
| BE-06 | Backend | [`test_three_layers_haversine_300m_and_merge_duplicates`](../backend/tests/test_critical.py#L194-L277) | Гео-дубль в радиусе `300 м` при разном тексте, Слой 3 RU/Саха fallback, слияние, токсичность комментариев | `geo_300m` найден, слияние переносит поддержку (`status='merged'`), спам/мат уходят в `pending_moderation` | `pytest -v -k test_three_layers_haversine_300m_and_merge_duplicates` |
| BE-07 | Backend | [`test_photo_upload_strips_exif_and_reports_nsfw`](../backend/tests/test_critical.py#L281-L339) | Удаление EXIF/GPS-тегов через Pillow и детекция NSFW-фото в Слое 2/3 | `getexif()` пуст, `SecretCameraMake` вырезан, NSFW-файл получает `is_nsfw_flagged=True` и `verdict='reject'` | `pytest -v -k test_photo_upload_strips_exif_and_reports_nsfw` |
| BE-08 | Backend | [`test_points_formula_daily_cap_leaderboard_and_before_after_results`](../backend/tests/test_critical.py#L343-L452) | Формула баллов (`+10/+2/+25/+50`), лимит `50/сут` по `Asia/Yakutsk`, `/results` «Было / Стало» и `/leaderboard` | Сумма `87` баллов, `27` голосов за день дают ровно `50`, проценты на `/results` суммируются в `100.0%` | `pytest -v -k test_points_formula_daily_cap_leaderboard_and_before_after_results` |
| BE-09 | Backend | [`test_seed_15_districts_15_initiatives_map_and_cascade`](../backend/tests/test_critical.py#L456-L514) | Сидер 15 округов (`RU + Саха`), 15 инициатив с координатами Якутска, кириллический поиск и каскадное удаление | `15` округов, `14` пинов на карте, поиск `"автодорож"` находит `#1`, удаление идеи чистит фото/поддержки/комментарии | `pytest -v -k test_seed_15_districts_15_initiatives_map_and_cascade` |
| BE-10 | Backend | [`test_rate_limit_for_ideas_and_votes`](../backend/tests/test_critical.py#L518-L561) | Лимиты `3 идеи / 10 мин` и `5 запросов голоса / мин` на пользователя | `4-я` идея → `429`, в голосах: `[200, 409, 409, 409, 409, 429]` | `pytest -v -k test_rate_limit_for_ideas_and_votes` |
| BE-11 | Backend | [`test_alembic_handles_percent_encoded_windows_drive_url`](../backend/tests/test_critical.py#L565-L582) | Экранирование `C%3A` в URL SQLite при запуске Alembic на Windows | Миграции `run_migrations` проходят без `ConfigParser` `ValueError` | `pytest -v -k test_alembic_handles_percent_encoded_windows_drive_url` |
| BE-12 | Backend | [`test_nsfw_onnx_symbolic_and_nhwc_shape_transpose`](../backend/tests/test_critical.py#L585-L623) | Автовыбор формата входного тензора NCHW (`(1, 3, 224, 224)`) vs NHWC (`(1, 224, 224, 3)`) в ONNX NSFW | Корректная форма тензора для символьных и явных осей, возврат вероятности | `pytest -v -k test_nsfw_onnx_symbolic_and_nhwc_shape_transpose` |
| BE-13 | Backend | [`test_nginx_and_dockerfile_proxy_headers_prevent_redirect_loop`](../backend/tests/test_critical.py#L626-L638) | Конфиги [`nginx.conf`](../nginx/nginx.conf), [`https.conf.example`](../nginx/https.conf.example) и [`backend/Dockerfile`](../backend/Dockerfile) | Точечный `location ~ ^/api/surveys/[^/]+/vote$`, нет ловушки `/api/surveys/`, есть `--proxy-headers` | `pytest -v -k test_nginx_and_dockerfile_proxy_headers_prevent_redirect_loop` |
| BE-14 | Backend | [`test_surveys_no_redirect_and_trailing_slash_preserves_https_scheme`](../backend/tests/test_critical.py#L642-L653) | `/api/surveys` без редиректа и сохранение `https://` при `307` с заголовком `X-Forwarded-Proto: https` | `200` на `/api/surveys`, `307` с `Location: https://...` на `/api/surveys/` | `pytest -v -k test_surveys_no_redirect_and_trailing_slash_preserves_https_scheme` |
| BE-15 | Backend | [`test_find_duplicate_ideas_postgresql_avoids_ambiguous_null_param`](../backend/tests/test_critical.py#L657-L699) | SQL-запрос `pg_trgm` при `exclude_idea_id=None` и заданном `id` (защита от `asyncpg AmbiguousParameterError`) | При `None` отсутствует `:exclude_id` и `IS NULL`; при `7` передаётся `exclude_id=7` | `pytest -v -k test_find_duplicate_ideas_postgresql_avoids_ambiguous_null_param` |
| BE-16 | Backend | [`test_seed_syncs_postgresql_sequences`](../backend/tests/test_critical.py#L703-L723) | Сдвиг `SERIAL`-последовательностей PostgreSQL через `sync_postgres_sequences` после сидинга | Для `sqlite` ничего не выполняется, для `postgresql` вызывается `pg_get_serial_sequence` | `pytest -v -k test_seed_syncs_postgresql_sequences` |
| BE-17 | Backend | [`test_llm_adapter_reads_deepseek_env_and_parses_markdown_json`](../backend/tests/test_critical.py#L727-L834) | Поддержка `DEEPSEEK_*` env-переменных, разбор ` ```json ` и откат в `local-fallback` при невалидном JSON | Разбор `RU/Саха` черновика при `polza.ai`/`deepseek`, при битом JSON — `local-fallback` | `pytest -v -k test_llm_adapter_reads_deepseek_env_and_parses_markdown_json` |
| BE-18 | Backend | [`test_nginx_security_headers_and_ddos_hardening`](../backend/tests/test_critical.py#L837-L860) | Заголовки безопасности (`HSTS`, `nosniff`, `SAMEORIGIN`, `Referrer-Policy`, `Permissions-Policy`), `server_tokens off`, `limit_conn` и таймауты в `nginx.conf` / `https.conf.example` | Все обязательные директивы DDoS и security-заголовки присутствуют | `pytest -v -k test_nginx_security_headers_and_ddos_hardening` |
| BE-19 | Backend | [`test_moderator_endpoints_reject_anonymous_and_resident_tokens`](../backend/tests/test_critical.py#L864-L886) | RBAC-защита всех модераторских эндпоинтов (`/api/moderator/*`) от анонимных запросов и токенов обычного жителя | Анонимный запрос → `401`, токен жителя → `403` | `pytest -v -k test_moderator_endpoints_reject_anonymous_and_resident_tokens` |
| BE-20 | Backend | [`test_cors_origins_env_and_no_wildcard_with_credentials`](../backend/tests/test_critical.py#L889-L910) | Парсинг `CORS_ORIGINS` / `ALLOWED_ORIGINS` и запрет сочетания `allow_origins=["*"]` с `allow_credentials=True` | Дефолтные/env origins без `*`, при `*` флаг `allow_credentials=False` | `pytest -v -k test_cors_origins_env_and_no_wildcard_with_credentials` |
| BE-21 | Backend | [`test_photo_upload_validation_path_traversal_and_size_limit`](../backend/tests/test_critical.py#L914-L943) | Валидация загружаемых фото: path traversal (`../../evil.jpg`), расширение (`shell.php`), поддельный payload и лимит `5 МБ` | Все 4 некорректных файла отклоняются с `400 Bad Request` | `pytest -v -k test_photo_upload_validation_path_traversal_and_size_limit` |

### 2.2. Управление пользователями и уведомления о решениях (`test_users_and_decisions.py` — 4 теста)

| ID | Слой | Тест и ссылка | Что проверяет | Ожидаемый результат | Команда запуска |
|---|---|---|---|---|---|
| BE-22 | Backend | [`test_moderator_users_list_search_filter_and_152fz`](../backend/tests/test_users_and_decisions.py#L34-L86) | Список пользователей `/api/moderator/users`, RBAC, фильтр ролей, поиск `?q=` и маскирование ПДн по 152-ФЗ | Житель получает `403`, в ответе модератора нет сырых телефонов и `urn:esia:sbj_id:` | `pytest -v -k test_moderator_users_list_search_filter_and_152fz` |
| BE-23 | Backend | [`test_moderator_user_block_self_and_mod_protection`](../backend/tests/test_users_and_decisions.py#L89-L172) | Защита от самоблокировки и блокировки другого модератора; корректная блокировка/разблокировка жителя | Самоблокировка → `400`, другой модератор → `403`, житель блокируется/разблокируется с аудитом | `pytest -v -k test_moderator_user_block_self_and_mod_protection` |
| BE-24 | Backend | [`test_user_block_denies_login_and_actions_preserving_history`](../backend/tests/test_users_and_decisions.py#L175-L313) | Блокировка активного JWT, SMS и ЕСИА входа при сохранении прошлых голосов и идей | Защита всех приватных эндпоинтов (`403` без HTTP-кодов в тексте), история голосов не удаляется | `pytest -v -k test_user_block_denies_login_and_actions_preserving_history` |
| BE-25 | Backend | [`test_decisions_four_events_unread_count_and_mark_seen`](../backend/tests/test_users_and_decisions.py#L316-L450) | 4 события решений (`published`, `rejected`, `merged`, `official_reply`), счётчик непрочитанных и `mark-seen` | Автосброс при открытии автором, повторный unread при официальном ответе, изоляция чужих отклонённых идей (`404`) | `pytest -v -k test_decisions_four_events_unread_count_and_mark_seen` |

### 2.3. Прозрачность, протоколы, аналитика, локальный ИИ и антифрод-бенчмарк (`test_transparency_and_qa.py` — 5 тестов)

| ID | Слой | Тест и ссылка | Что проверяет | Ожидаемый результат | Команда запуска |
|---|---|---|---|---|---|
| BE-26 | Backend | [`test_alembic_0003_roundtrip_and_backfill`](../backend/tests/test_transparency_and_qa.py#L53-L130) | Обратимость миграции `0003` (`upgrade 0002 -> head`, `downgrade -> 0002`, повторный `upgrade`), backfill `receipt_code` и `system_settings` | Существующие голоса получают `YKT-XX-XXXXXX`, `ai_local_only = "true"` создаётся автоматически | `pytest -v -k test_alembic_0003_roundtrip_and_backfill` |
| BE-27 | Backend | [`test_vote_receipt_cabinet_and_moderator_audit_trace_152fz`](../backend/tests/test_transparency_and_qa.py#L132-L218) | Округ `PATCH /api/auth/me/district`, квитанция `YKT-02-*` в `VoteOut`/`cabinet`, поиск `?q=` и трассировка `/audit/receipt/{code}` | Нет публичного поиска (`401/403/404`), трассировка не раскрывает `option_id`/`option_text` и сырые ПДн | `pytest -v -k test_vote_receipt_cabinet_and_moderator_audit_trace_152fz` |
| BE-28 | Backend | [`test_survey_protocol_json_and_csv_zero_pii_and_edge_cases`](../backend/tests/test_transparency_and_qa.py#L221-L278) | Протокол JSON и `protocol.csv` (UTF-8 BOM, `;`, 15 округов + «Округ не указан», формульная защита `=+-@`, 0 голосов) | `0` ПДн и `0` квитанций в протоколе, сумма округов равна `total_votes`, префиксы `'=`, `'+`, `'-` экранированы | `pytest -v -k test_survey_protocol_json_and_csv_zero_pii_and_edge_cases` |
| BE-29 | Backend | [`test_moderator_analytics_and_local_ai_settings_toggle`](../backend/tests/test_transparency_and_qa.py#L281-L407) | Сводка `/api/moderator/analytics` и тумблер `/api/moderator/ai-settings` (`local_only=True` по умолчанию vs внешний шлюз) | При `local_only=True` 0 внешних HTTP-запросов (`mode="local_only"`, `external_used=False`), при `False` вызывается LLM | `pytest -v -k test_moderator_analytics_and_local_ai_settings_toggle` |
| BE-30 | Backend | [`test_concurrent_vote_race_and_bench_cleanup`](../backend/tests/test_transparency_and_qa.py#L410-L487) | Параллельная гонка 10 голосов одного жителя + защищённый `POST /api/moderator/bench/cleanup` | Ровно `1` голос `200`, `9` отбиты `409` в аудит, cleanup удаляет только `[BENCH]`-данные и не трогает опрос `#1` | `pytest -v -k test_concurrent_vote_race_and_bench_cleanup` |

---

## 3. Frontend-тесты (`tsx` — 8 проверок)

| ID | Слой | Тест и ссылка | Что проверяет | Ожидаемый результат | Команда запуска |
|---|---|---|---|---|---|
| FE-01 | Frontend | [`phone.test.ts`](../app/src/lib/phone.test.ts#L1-L38) | `formatRuPhone`, `normalizeRuPhone`, `extractRuPhoneDigits`, `isCompleteRuPhone` (вкл. вставку `+7 +7 ...` и `8...`) | Все `assert.equal` проходят, вывод `phone self-check passed` | `cd app && npx tsx src/lib/phone.test.ts` |
| FE-02 | Frontend | [`errors.test.ts`](../app/src/lib/errors.test.ts#L1-L115) | `formatUserError` на `RU` и `Саха` для статусов `400–500`, сетевых ошибок, `409` и `403` | `0` утечек HTTP-кодов и тех. слов (`Conflict`, `esia_oid`, `UNIQUE`, `Аудит БД`) | `cd app && npx tsx src/lib/errors.test.ts` |
| FE-03 | Frontend | [`storefront.test.ts`](../app/src/lib/storefront.test.ts#L1-L210) | Паритет `DICT.ru`/`DICT.sah` (вкл. квитанции, шаринг, протоколы, аналитику, ИИ-тумблер), `ShareButton.tsx`, `DirectDetailViews.tsx`, `/ideas/[id]`, `/votes/[id]`, `ProtocolPrintView.tsx`, запрет `DEV_TOKENS` и сырых цветов, проверка `@layer components` | Вывод `storefront self-check passed`, `0` ошибок | `cd app && npx tsx src/lib/storefront.test.ts` |
| FE-04 | Frontend | [`ymaps.test.ts`: `getYandexMapsKey trims env value...`](../app/src/lib/ymaps.test.ts#L67-L82) | Чтение и обрезка пробелов у `NEXT_PUBLIC_YANDEX_MAPS_KEY` | Пустая строка при отсутствии/пробелах, очищенный ключ при наличии | `cd app && npx tsx src/lib/ymaps.test.ts` |
| FE-05 | Frontend | [`ymaps.test.ts`: `loadYandexMaps rejects empty key...`](../app/src/lib/ymaps.test.ts#L84-L92) | Отказ загрузки Яндекс Карт при пустом ключе | Отклонение промиса, `<script>` не добавляется в DOM | `cd app && npx tsx src/lib/ymaps.test.ts` |
| FE-06 | Frontend | [`ymaps.test.ts`: `loadYandexMaps encodes key...`](../app/src/lib/ymaps.test.ts#L94-L122) | Кодирование ключа в URL, кеширование singleton-промиса и вызов `ymaps.ready` | Один `<script>` на повторные вызовы, возвращается `YMapsApi` | `cd app && npx tsx src/lib/ymaps.test.ts` |
| FE-07 | Frontend | [`ymaps.test.ts`: `loadYandexMaps resets cache on script error...`](../app/src/lib/ymaps.test.ts#L124-L150) | Сброс кеша и удаление тега при `onerror` или таймауте загрузки скрипта | Повторный вызов создаёт новый `<script>` и успешно резолвится | `cd app && npx tsx src/lib/ymaps.test.ts` |
| FE-08 | Frontend | [`ymaps.test.ts`: `loadYandexMaps uses existing window.ymaps...`](../app/src/lib/ymaps.test.ts#L152-L162) | Повторное использование уже загруженного `window.ymaps` | Возвращается существующий API без создания `<script>` | `cd app && npx tsx src/lib/ymaps.test.ts` |

---

## 4. Живые E2E-сценарии на боевом HTTPS-стенде

Проверено на продакшн-стенде **`https://87-239-110-171.sslip.io`** (Ubuntu 24.04 + Docker Compose: PostgreSQL 16 + Redis 7 + FastAPI + Next.js 15 + Nginx TLS):

| ID | Слой | Сценарий | Проверяемый узел | Наблюдаемый результат (реальный замер) | Команда / способ проверки |
|---|---|---|---|---|---|
| E2E-01 | E2E | Локальная токсичность текста (Слой 2) | `RubertToxicityAdapter` ONNX CPU | `engine="rubert-tiny2-toxic-onnx"`, время **3.45–5.05 мс** (среднее **4.19 мс** на CPU VPS, warm), без внешних API | `POST /api/ideas` → `moderation_report.layer2.elapsed_ms` |
| E2E-02 | E2E | Локальная проверка фото и очистка EXIF (Слой 2) | `NsfwImageAdapter` ONNX + Pillow | `engine="nsfw-onnx"`, `nsfw_score=0.006–0.009` на чистом фото, EXIF удалён | `POST /api/ideas` с `multipart/form-data` фото |
| E2E-03 | E2E | Поиск гео-дубля в радиусе 300 м (Слой 1) | `find_duplicate_ideas` (`haversine_meters` + `pg_trgm`) | `match_reasons: ["geo_300m"]`, `distance_m=100.08 м` (при разном тексте) | `POST /api/ideas` с точкой рядом с идеей `#1` |
| E2E-04 | E2E | Режим «Только локальный ИИ» по умолчанию (Слой 3) | `SystemSetting` + `LLMAdapter` | `GET /api/moderator/ai-settings` → `local_only=true`, `effective_layer3_mode="local_only"`, `external_used=false` | `GET /api/moderator/ai-settings`, `POST /api/ideas` |
| E2E-05 | E2E | Блокировка повторного голоса (152-ФЗ, «1 житель = 1 голос») | `cast_vote` + `UNIQUE` в PostgreSQL | Повтор с тем же телефоном / `esia_oid` → **HTTP `409 Conflict`**, запись в `vote_audit_attempts` | Два `POST /api/surveys/*/vote` с разных сессий |
| E2E-06 | E2E | Защита системного опроса `#1` | `DELETE /api/moderator/surveys/1` | **HTTP `403 Forbidden`**, опрос `#1` остаётся активным на главной и `/votes` | Запрос с JWT модератора `DELETE /api/moderator/surveys/1` |
| E2E-07 | E2E | Превью мессенджеров (Open Graph) на `/ideas/1` и `/votes/1` | `generateMetadata()` + `NEXT_PUBLIC_SITE_URL` | `og:image` и `twitter:image` отдают `https://87-239-110-171.sslip.io/images/hero-dream-city.jpg` (`200 OK`) | `curl -s https://87-239-110-171.sslip.io/ideas/1` и `/votes/1` |
| E2E-08 | E2E | Трассировка квитанции `YKT-*` и протокол `protocol.csv` | `/api/moderator/audit/receipt/{code}` и `/protocol.csv` | Квитанция `YKT-01-YN8259` трассируется без `option_id`/`option_text`; `protocol.csv` (`1775` байт) с UTF-8 BOM и `0` ПДн | Запросы с JWT модератора на боевом VPS |
| E2E-09 | E2E | Граф архитектуры `/understand/` | Nginx static alias `understand-dist/` | `https://87-239-110-171.sslip.io/understand/` отдаёт `200 OK` (read-only без исходников) | `curl -sI https://87-239-110-171.sslip.io/understand/` |

---

## 5. Живой нагрузочный и антифрод-бенчмарк на VPS (`T025`)

Запуск выполнен против боевого HTTPS-стенда **`https://87-239-110-171.sslip.io`** на изолированном тестовом опросе `[BENCH]` с обязательной автоочисткой через `POST /api/moderator/bench/cleanup`:

```bash
python scripts/load_and_antifraud_bench.py --base-url https://87-239-110-171.sslip.io
```

| Проверка | Сценарий на боевом VPS | Реально измеренный результат |
|---|---|---|
| **1. Параллельная гонка голосов (`10` одновременных `POST /vote`)** | `10` параллельных запросов от одного жителя (`+79999990001`) на `[BENCH]`-опрос | Принят ровно **`1`** голос (**`200 OK`** с квитанцией формата `YKT-XX-XXXXXX`), **`4`** отбиты **`409 Conflict`** и записаны в `vote_audit_attempts` (`audit_total_votes=1`, `audit_blocked_attempts=4`), **`5`** остановлены rate-limit **`429 Too Many Requests`**. Сетевая задержка HTTPS (извне по TLS на 10 параллельных запросов): медиана **`2877.02 мс`**, p95 **`2884.01 мс`** |
| **2. Кросс-канальный антифрод (телефон ↔ ЕСИА)** | Голос через `esia_oid`, повтор с другим телефоном на тот же `esia_oid`, затем повтор через SMS на тот же телефон | Оба дубля заблокированы с **`409 Conflict`**, в БД ровно `2` уникальных голоса и `6` записей заблокированных попыток |
| **3. Мини-DDoS / флуд и доступность портала** | Серия из `8` последовательных `POST /vote` с одного IP + одновременные `5 × GET /health` и `5 × GET /api/surveys` | Запросы #1–#5 проходят пользовательский порог (`5/мин`), начиная с **6-го запроса** (#6, #7, #8) возвращается **`429 Too Many Requests`** (`burst_429_count=3`); все **`10 / 10`** фоновых чтений (`/health` и `/api/surveys`) ответили **`200 OK`** без деградации |
| **4. Локальный ИИ на CPU VPS (`ruBERT-tiny2-toxic` + `NSFW` ONNX)** | `3` подачи инициатив `[BENCH]` с PNG-фото при включённом `local_only=true` | Серверное время `rubert-tiny2-toxic-onnx` на CPU VPS (`layer2.elapsed_ms`): **`3.45 / 4.07 / 5.05 мс`** (среднее **`4.19 мс`**), `nsfw-onnx` (`nsfw_score=0.006`), `layer3.mode="local_only"` (`external_used=false`). Полный HTTPS round-trip `POST /api/ideas` с загрузкой фото: `[1346.94, 415.83, 466.99]` мс (среднее **`743.25 мс`**, p95 **`1346.94 мс`**) |
| **5. Автоочистка и контроль чистоты БД** | `finally`-вызов `POST /api/moderator/bench/cleanup` + прямая SQL-сверка в PostgreSQL и `GET /api/{surveys,ideas,leaderboard}` | Удалено `1` тестовый опрос, `3` тестовые идеи и `7` тестовых пользователей (`+7999999*`). Повторная проверка в PostgreSQL и API: **`0` тестовых опросов, `0` тестовых идей, `0` тестовых пользователей** (в витрине ровно `5` опросов, `15` публичных идей из `20` в БД, `13` голосов, `8` пользователей) |

### Готовые 3 цифры для слайда и Дневника разработчика

- **1 из 10** — при параллельной атаке 10 одновременными голосами одного аккаунта на боевом VPS принимается ровно **1** голос с квитанцией `YKT-*` (`4` отбиты с `409` в аудит БД, `5` отсечены `429`).
- **4.19 мс** — среднее время локального анализа токсичности текста `ruBERT-tiny2-toxic` ONNX на CPU VPS (`3.45–5.05 мс`, `nsfw-onnx` на фото `0.006`, **0** обращений во внешние облака в режиме «Только локальный ИИ»).
- **С 6-го запроса (`429`) и 10/10 (`200 OK`)** — при флуд-всплеске с одного IP ограничение `429` срабатывает с 6-го запроса голосования, при этом портал на 100% сохраняет доступность (`10/10` ответов `200 OK` на `/health` и `/api/surveys`).

---

## 6. Чеклист ручной проверки мобильной версии (`360px`) и ГОСТ 60+

- [x] **Адаптивность `360px` (DevTools `360×800`):** нет горизонтального скролла (`scrollWidth <= innerWidth`) на `/`, `/votes`, `/propose`, `/map`, `/results`, `/rating`, `/profile`, `/login`, `/moderator`, `/ideas/[id]`, `/votes/[id]`; бургер-меню `Sheet` открывается и не обрезает пункты.
- [x] **Зона нажатия и читаемость:** интерактивные кнопки, копирование квитанции, кнопка «Поделиться» и радиокнопки опроса имеют высоту/область нажатия `>= 48px` (`.yak-button`, элементы фильтров и форм); иконка поиска не перекрывает вводимый текст (`pl-11`).
- [x] **Панель ГОСТ Р 52872-2019 (`AccessibilityPanel.tsx`):**
  - масштаб текста переключается между **`100%` / `125%` / `150%`** без наезда заголовков и карточек;
  - все 4 цветовые схемы (**обычная `default`**, **чёрно-белая `mono`**, **жёлтая на чёрном `yellow`**, **синяя на голубом `blue`**) перекрашивают карточки, бейджи, бланки протоколов и формы без «невидимых» элементов;
  - переключатель **скрытия изображений** (`data-hide-images`) скрывает декоративные фото, сохраняя логотип/контент с `data-keep-visible="true"`.
- [x] **Двуязычие `RU / Саха тыла`:** переключение языка в шапке и подвале мгновенно переводит интерфейс, 15 округов, 6 категорий, квитанции, протоколы и карточки опросов/идей без перезагрузки страницы.
