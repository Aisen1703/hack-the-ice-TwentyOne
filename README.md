# «Якутск Решает» — портал городских инициатив и голосований

> Кейс **«Голос Горожанина»** · Трек №3 Окружной администрации города Якутска · Команда **TwentyOne**

Единая цифровая платформа обратной связи между жителями Якутска и Окружной администрацией: подача инициатив с геометкой за 30 секунд, 3-слойная ИИ-модерация без автоцензуры (финальное решение за человеком), честные опросы «1 житель = 1 голос» и прозрачный контроль реализации («Было / Стало»).

> **Навигация для жюри и разработчиков:**
> - **Живой HTTPS-стенд:** [https://87-239-110-171.sslip.io](https://87-239-110-171.sslip.io) · страница обзора и проверки [`/understand/`](https://87-239-110-171.sslip.io/understand/)
> - [Путеводитель по архитектуре и коду](docs/ARCHITECTURE_TOUR.md) (9 слоёв, карта ключевых файлов и hotspots)
> - [Трассировка одного голоса](docs/VOTE_TRACE.md) (квитанция `YKT-XX-XXXXXX`, `UNIQUE` в PostgreSQL, `point_events`, `vote_audit_attempts` и трассировка без раскрытия выбора)
> - [Сводная матрица тестов](docs/TEST_MATRIX.md) (`38` автотестов: `30` Pytest + `8` Frontend `tsx`, живой E2E и нагрузочный бенчмарк на VPS)
> - [Единая мастер-доска проекта в Excalidraw](docs/diagrams/backend-roadmap.excalidraw) (архитектура VPS, 12 таблиц БД, трассировка голоса, 3-слойный ИИ, ИБ/DDoS, 44 API, 6 вкладок модератора и 38 тестов)
> - [ER-схема 12 таблиц БД в Excalidraw](docs/diagrams/db-schema.excalidraw)
> - [Чекпоинт 02.12 — обзор улучшений 003 + 004 и бенчмарка в Excalidraw](docs/diagrams/checkpoint-2026-12-02-updates.excalidraw) *(файлы `.excalidraw` открываются в `excalidraw.com` или расширении Excalidraw)*

---

## Архитектура

Подробнее о связях между 9 слоями, 10 шагах изучения кодовой базы и критических модулях — в [docs/ARCHITECTURE_TOUR.md](docs/ARCHITECTURE_TOUR.md).

```mermaid
flowchart LR
    U["Житель / Модератор"] --> NGX["Nginx (HTTPS, rate-limit 5r/s)"]
    NGX --> FE["app/ (Next.js 15 SSR + Yandex Maps)"]
    NGX --> API["backend/ (FastAPI + Alembic)"]
    FE --> API
    API --> AUTH["AuthAdapter (SMS + Mock ЕСИА OAuth2)"]
    API --> RL["Redis 7 (rate-limit + fallback)"]
    API --> L1["Слой 1 (правила + pg_trgm + 300 м)"]
    L1 --> L2["Слой 2 (ruBERT + NSFW ONNX + EXIF)"]
    L2 --> L3["Слой 3 (LLMAdapter, режим local_only + fallback 5с)"]
    API --> DB["PostgreSQL 16 + pg_trgm (12 таблиц)"]
```

### Схема базы данных (12 таблиц, 152-ФЗ и антинакрутка)

Модели описаны в [`backend/app/models.py`](backend/app/models.py), миграции — [`0001_initial.py`](backend/alembic/versions/0001_initial.py), [`0002_user_blocking_and_idea_decisions.py`](backend/alembic/versions/0002_user_blocking_and_idea_decisions.py) и [`0003_receipts_district_and_ai_settings.py`](backend/alembic/versions/0003_receipts_district_and_ai_settings.py). В `users` и `votes` хранится только обезличенный `esia_oid` (`urn:esia:sbj_id:...`) **без СНИЛС**.

Для интерактивного просмотра в `excalidraw.com` или расширении Excalidraw доступны [ER-схема 12 таблиц БД](docs/diagrams/db-schema.excalidraw) и [единая мастер-доска проекта](docs/diagrams/backend-roadmap.excalidraw).

```mermaid
erDiagram
    districts ||--o{ users : "district_id"
    districts ||--o{ ideas : "district_id"
    districts ||--o{ surveys : "district_id"
    districts ||--o{ votes : "district_id"
    users ||--o{ ideas : "author_user_id"
    users ||--o{ comments : "author_user_id"
    users ||--o{ votes : "user_id"
    users ||--o{ point_events : "user_id"
    ideas |o--o{ ideas : "duplicate_of_id"
    ideas ||--o{ idea_photos : "idea_id"
    ideas ||--o{ idea_supports : "idea_id"
    ideas ||--o{ comments : "idea_id"
    ideas |o--o{ surveys : "idea_id"
    surveys ||--o{ survey_options : "survey_id"
    surveys ||--o{ votes : "survey_id"
    survey_options ||--o{ votes : "option_id"
    surveys ||--o{ vote_audit_attempts : "survey_id"

    districts {
        int id PK
        string slug UK
        string label
        string label_sah
    }
    users {
        int id PK
        string phone_normalized UK
        string masked_phone
        string esia_oid UK "uq_users_esia_oid NOT NULL"
        bool is_esia_verified
        string auth_method
        int points
        bool is_moderator
        bool is_blocked
        string blocked_reason
        datetime blocked_at
        int district_id FK
    }
    ideas {
        int id PK
        int author_user_id FK
        int district_id FK
        int duplicate_of_id FK
        string category
        string title
        string status
        float latitude
        float longitude
        datetime decision_at
        datetime author_seen_at
        int support_count
    }
    idea_photos {
        int id PK
        int idea_id FK
        string url
        float nsfw_score
        bool nsfw_flagged
    }
    idea_supports {
        int id PK
        int idea_id FK "uq_idea_supports_idea_phone"
        string phone_normalized UK
    }
    comments {
        int id PK
        int idea_id FK
        int author_user_id FK
        string status
        float toxicity_score
    }
    surveys {
        int id PK
        int idea_id FK
        int district_id FK
        string question
        bool is_protected
        string status
        string implementation_status
    }
    survey_options {
        int id PK
        int survey_id FK
        string text
    }
    votes {
        int id PK
        int survey_id FK "uq_votes_survey_phone"
        int option_id FK
        int user_id FK
        int district_id FK
        string receipt_code UK "uq_votes_receipt_code"
        string phone_normalized UK
        string esia_oid UK "uq_votes_survey_esia_oid NOT NULL"
    }
    vote_audit_attempts {
        int id PK
        int survey_id FK
        string masked_phone
        string masked_esia_oid
        string reason
    }
    point_events {
        int id PK
        int user_id FK "uq_point_events_user_type_entity"
        string event_type UK
        int points
        int entity_id
    }
    system_settings {
        string key PK "ai_local_only"
        string value
        datetime updated_at
    }
```

### Локальный ИИ и требования мэрии

Платформа спроектирована для работы в закрытом контуре Окружной администрации без передачи персональных данных во внешние облака:

- **Слой 1 — детерминированные правила и гео-дубли (100% локально):** проверка длины, стоп-слов и спама, текстовое сходство (`pg_trgm` в PostgreSQL / триграммы в SQLite) и гео-дубли в радиусе **300 м** по формуле `Haversine` (без PostGIS) в [`backend/app/moderation.py`](backend/app/moderation.py).
- **Слой 2 — локальные ONNX-модели на сервере (100% без внешних API):**
  - оценка токсичности текста на `ruBERT-tiny2-toxic` ONNX (`3.45–5.05 мс`, среднее `4.19 мс` warm на CPU VPS);
  - детекция недопустимого контента на фото на `NSFW` ONNX (`Falconsai/nsfw_image_detection`, `0.006–0.009` на штатном фото) + обязательная очистка EXIF/GPS в Pillow ([`save_sanitized_photo`](backend/app/security.py));
  - веса скачиваются на VPS один раз через [`backend/scripts/download_models.py`](backend/scripts/download_models.py), при их отсутствии работает локальный fallback.
- **Слой 3 — черновик опроса через `LLMAdapter` и тумблер «Только локальный ИИ»:**
  - по умолчанию в `system_settings` включён режим `ai_local_only = true`: ни один текст инициативы не покидает сервер (`mode = "local_only"`, `external_used = false`), мгновенно формируется локальный двуязычный черновик `RU / Саха тыла`;
  - модератор может переключить режим на вкладке **«Аналитика»** в `/moderator` (`GET/PUT /api/moderator/ai-settings`) или одной правкой `.env` подключить локальный **Ollama** / **vLLM** (`DEEPSEEK_BASE_URL=http://ollama:11434/v1`).

---

## Ключевые возможности и соответствие критериям Трека №3

- **География Якутска (15 округов + 15 инициатив):** 8 городских округов и 7 пригородных микрорайонов/сёл на русском и якутском языках, 15 предзаполненных инициатив с реальными координатами на карте (`/map`) и защищённый системный опрос `id=1` (попытка закрыть или удалить через API возвращает `403 Forbidden`).
- **Антинакрутка «1 житель = 1 голос»:**
  - `AuthAdapter`: вход по номеру телефона (SMS-код в демо-режиме) и Mock ЕСИА OAuth2 (`authorize -> callback?code=`) с обезличенным идентификатором `esia_oid` (`urn:esia:sbj_id:...`) **без хранения СНИЛС** (152-ФЗ) и без Email+пароля.
  - Уникальные ограничения на уровне БД: `UNIQUE(survey_id, phone_normalized)` и частичный `UNIQUE(survey_id, esia_oid) WHERE esia_oid IS NOT NULL`.
  - Повторная попытка голоса с другого устройства или при другом формате номера (`+7...` vs `8...`, либо другой телефон с тем же `esia_oid`) блокируется с `409 Conflict` и записывается в `vote_audit_attempts` (вкладка **«Аудит БД»** в `/moderator`).
  - Многоуровневый rate-limit: Nginx (`5r/s`, `burst=10` на `/api/surveys/`) + Redis (`30/мин` с IP, `5/мин` на голосование, `3/10 мин` на подачу идеи) с автоматическим in-memory fallback.
  - **Обезличенная квитанция `YKT-XX-XXXXXX` и протоколы ОА:** каждый голос получает уникальный код квитанции (отображается сразу после голосования и в `/profile`), трассируется в `/moderator` без раскрытия выбранного варианта (`option_id`/`option_text`), а по любому опросу формируются официальный **CSV** (UTF-8 BOM, `;`) и печатный **PDF-бланк** (`0 ПДн`, матрица 15 округов + «Округ не указан»).
- **Шеринг и прямые ссылки (`/ideas/[id]`, `/votes/[id]`):** кнопка «Поделиться» (Web Share API + буфер обмена) и SSR-страницы с `Open Graph` / `Twitter` метаданными и абсолютными `og:image` (`NEXT_PUBLIC_SITE_URL`) для превью в WhatsApp и Telegram.
- **Уведомления о решениях и управление пользователями:** счётчик непрочитанных решений по идеям автора (одобрение, отклонение, слияние, официальный ответ) в шапке и ЛК; блокировка нарушителей модератором с сохранением истории голосов.
- **3-слойная ИИ-модерация + решение человека:**
  1. **Слой 1 (детерминированный):** проверка правил, поиск текстовых дублей (`pg_trgm` / сходство) и гео-дублей в радиусе **300 м** по формуле Haversine (без тяжёлого PostGIS), в том числе при разном тексте заголовка.
  2. **Слой 2 (локальные ONNX-модели на VPS):** оценка токсичности текста (`ruBERT-tiny2-toxic`), детекция недопустимого контента на фото (`Falconsai/nsfw_image_detection`) и автоматическое удаление EXIF-метаданных (Pillow). При отсутствии скачанных весов работает локальный fallback.
  3. **Слой 3 (`DeepSeek LLMAdapter`):** резюме, предложение категории и черновик опроса сразу на двух языках (`RU / Саха тыла`) с таймаутом **5 сек** и мгновенным локальным fallback. ИИ лишь помогает модератору — статус меняет человек.
- **Рейтинг активных горожан и прозрачные итоги:**
  - Баллы активности (`+10` одобрение идеи, `+2` голос с суточным лимитом `50 баллов/сут` по `Asia/Yakutsk`, `+25` «В плане работ», `+50` «Реализовано»), таблица лидеров `/rating` (общая и по округам) и личный кабинет `/profile`.
  - Публичный экран `/results` с официальными решениями ОА г. Якутска и визуализацией **«Было / Стало»**.
- **Инклюзивность ГОСТ / WCAG и двуязычие:**
  - Панель доступности: масштаб `100% / 125% / 150%`, 3 контрастные темы (светлая, тёмная, синяя на голубом), скрытие фото, интерактивные элементы `>= 48px`.
  - Мгновенное переключение интерфейса, округов, категорий и контента **`RU / Саха тыла`**.

---

## 1. Быстрый локальный запуск (без Docker, за 2 минуты)

По умолчанию бэкенд использует локальную **SQLite** (`backend/golos.db`), in-memory rate-limit и автоматические локальные fallback-движки ИИ — внешний Postgres, Redis и API-ключи не требуются.

### Бэкенд (FastAPI, порт `8000`)

**Windows (PowerShell):**
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
```

**Linux / macOS:**
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### Фронтенд (Next.js 15 SSR, порт `3000`)

Во втором терминале:
```bash
cd app
npm ci
npm run dev
```

Открыть в браузере:
- Портал: `http://localhost:3000`
- Swagger / OpenAPI: `http://localhost:8000/docs`

> Опционально: для отображения интерактивной карты Yandex Maps в `.env` (или `app/.env.local`) укажите `NEXT_PUBLIC_YANDEX_MAPS_KEY`. Если ключ пустой, экраны `/map` и `/propose` автоматически работают через интерактивную схему 15 округов Якутска.

---

## 2. Продакшн-запуск на VPS (Ubuntu 24.04 + Docker Compose + Nginx + HTTPS)

В корневом `docker-compose.yml` настроены ровно **5 сервисов**: `postgres` (`postgres:16-alpine` + `pg_trgm`), `redis` (`redis:7-alpine`), `backend`, `frontend` и `nginx` (`nginx:1.27-alpine`).

### Быстрый пошаговый деплой (интерактивный визард)

```bash
bash scripts/deploy-vps.sh
```

Визард проверит Ubuntu 24.04, при необходимости настроит `2 ГБ swap` и установит Docker, сгенерирует `.env` (секреты и `CORS_ORIGINS`), поднимет 5 контейнеров, скачает локальные ONNX-веса, выпустит HTTPS-сертификат Let's Encrypt и проверит все маршруты smoke-тестом.

### Шаг 1. Подготовка `.env` и запуск контейнеров (вручную)

```bash
cp .env.example .env
# Отредактируйте .env: задайте надёжные POSTGRES_PASSWORD, JWT_SECRET, MODERATOR_PASSWORD
# и при необходимости DEEPSEEK_API_KEY / NEXT_PUBLIC_YANDEX_MAPS_KEY

docker compose up -d --build
```

Портал доступен на порту `80` (`http://<IP-сервера>/`), Swagger — на `http://<IP-сервера>/docs`.

### Шаг 2. Загрузка локальных ONNX-весов (Слой 2 ИИ-модерации)

Веса исключены из git (`.gitignore`), чтобы репозиторий оставался лёгким. Загрузите их в том `onnx_models`:

```bash
docker compose exec backend python scripts/download_models.py
```

### Шаг 3. Настройка бесплатного HTTPS (Let's Encrypt / Certbot)

1. В `docker-compose.yml` раскомментируйте volume-монтирования для `/etc/letsencrypt` и `/var/www/certbot` в сервисе `nginx` (и убедитесь, что домен направлен A-записью на IP вашего VPS).
2. Выпустите сертификат через `certbot --webroot -w /var/www/certbot -d your-domain.ru` (эндпоинт `/.well-known/acme-challenge/` уже настроен в [`nginx/nginx.conf`](nginx/nginx.conf)).
3. Скопируйте [`nginx/https.conf.example`](nginx/https.conf.example) в `nginx/https.conf`, подставьте ваш домен вместо `YOUR_DOMAIN`, подключите его в `docker-compose.yml` вместо `nginx.conf` и выполните `docker compose restart nginx`.

---

## 3. Демо-доступы и 5-минутный сценарий проверки для жюри

Живой HTTPS-стенд: [https://87-239-110-171.sslip.io](https://87-239-110-171.sslip.io) · обзор архитектуры и сценариев: [https://87-239-110-171.sslip.io/understand/](https://87-239-110-171.sslip.io/understand/).

### Демо-аккаунты

| Роль | Способ входа (`/login`) | Данные |
|---|---|---|
| **Модератор ОА г. Якутска** | Вкладка «Модератор» | Логин: `admin`, пароль: `yakutsk2026` |
| **Житель (ЕСИА OAuth2 Mock)** | Вкладка «ЕСИА (Госуслуги)» | Выбор любого из 3 демо-профилей в 1 клик (выдаётся `esia_oid` без СНИЛС) |
| **Житель (SMS-демо)** | Вкладка «По телефону» | Любой российский номер `+7 (914) ...` — одноразовый код показывается прямо в демо-плашке |

### Сценарий проверки (5 минут)

1. **Защищённый опрос `id=1` и голосование с 2 устройств (`/votes`):**
   - Войдите через SMS-демо (например, `+7 914 555-12-34`) и проголосуйте в опросе `id=1` (или `id=2`) → получите `+2` балла.
   - Откройте второе окно/инкогнито (или перелогиньтесь с тем же номером в формате `8 914 555 12 34` или через тот же `esia_oid`) и попробуйте проголосовать повторно → система вернёт **`409 Conflict`** и зафиксирует попытку накрутки.
2. **Подача инициативы и 3 слоя ИИ (`/propose`):**
   - Выберите округ (например, Автодорожный), категорию, введите заголовок/описание, укажите точку рядом с ул. Автодорожная, 12 (`62.0127, 129.7082`), прикрепите 1–3 фото (EXIF удаляется автоматически) и отправьте инициативу.
   - Слой 1 автоматически обнаружит гео-дубль в радиусе **300 м** даже при другом тексте.
3. **Панель модератора (`/moderator`, 6 вкладок):**
   - Войдите как `admin` / `yakutsk2026`.
   - Во вкладке **«Инициативы»** изучите отчёт 3 слоёв ИИ (чётко разделены локальные проверки без интернета и Слой 3), объедините дубль или опубликуйте идею (`+10` баллов автору) и создайте опрос.
   - Во вкладке **«Опросы и решения»** переведите свой опрос в «В плане работ» (`+25`) и «Реализовано» (`+50`) с фото «Было / Стало», скачайте **протокол (CSV)** или откройте **печатный бланк (PDF)**. Попробуйте закрыть/удалить системный опрос `id=1` — бэкенд заблокирует действие с **`403 Forbidden`**.
   - Во вкладке **«Аудит БД»** найдите квитанцию `YKT-XX-XXXXXX` и откройте её трассировку (время, способ входа, округ, маскированный контакт и связанные попытки накрутки — без раскрытия выбранного варианта).
   - Во вкладке **«Пользователи»** проверьте поиск/фильтрацию и управление доступом (блокировка жителя без удаления прошлых голосов).
   - Во вкладке **«Аналитика»** оцените распределение идей и голосов по 15 округам, 6 категориям, воронку 3-слойной модерации и тумблер режима **«Только локальный ИИ»**.
4. **Прямые ссылки, итоги, рейтинг, карта, ГОСТ A11y и Саха тыла:**
   - Проверьте `/ideas/1` и `/votes/1` (кнопка «Поделиться» и превью Open Graph), `/results` (без входа, «Было / Стало» + официальные решения), `/rating` (таблица лидеров), `/map` (пины 15 инициатив), переключатель **`RU / Саха тыла`** и панель для слабовидящих (`100/125/150%`, 4 цветовые темы).

---

## Структура репозитория и проверки качества

```text
├── app/                     # Next.js 15 (App Router, SSR + OG, Tailwind 4, WCAG A11y, RU/Саха)
│   └── Dockerfile           # Multi-stage сборка Node 22 Alpine
├── backend/                 # FastAPI + SQLAlchemy 2.0 async + Alembic + 3-слойный ИИ
│   ├── alembic/             # Явные миграции 0001–0003 (12 таблиц, pg_trgm, UNIQUE антинакрутка)
│   ├── scripts/             # download_models.py — загрузка ONNX-весов ruBERT и NSFW
│   ├── tests/               # 30 тестов pytest (critical + users/decisions + transparency/QA)
│   └── Dockerfile           # Python 3.12 Slim + Alembic + Uvicorn
├── docs/                    # ARCHITECTURE_TOUR.md, VOTE_TRACE.md, TEST_MATRIX.md, diagrams/*.excalidraw
├── nginx/                   # nginx.conf + https.conf.example (Certbot / Let's Encrypt)
├── scripts/                 # deploy-vps.sh + load_and_antifraud_bench.py
├── specs/                   # Спецификации 001–004, модель данных и API-контракты
├── docker-compose.yml       # 5 сервисов: postgres, redis, backend, frontend, nginx
└── .env.example             # Шаблон переменных окружения с комментариями
```

Запуск автотестов, сборки и нагрузочного бенчмарка (подробная таблица — в [docs/TEST_MATRIX.md](docs/TEST_MATRIX.md)):

```powershell
# Бэкенд (30 тестов Pytest)
cd backend; .\.venv\Scripts\pytest.exe -v

# Фронтенд (8 проверок tsx + TypeScript + production build)
cd ..\app
npx tsx src/lib/phone.test.ts; npx tsx src/lib/errors.test.ts; npx tsx src/lib/storefront.test.ts; npx tsx src/lib/ymaps.test.ts
npx tsc --noEmit; npm run build

# Живой нагрузочный и антифрод-бенчмарк против VPS (с автоочисткой [BENCH])
cd ..
python scripts/load_and_antifraud_bench.py --base-url https://87-239-110-171.sslip.io
```
