# Путеводитель по архитектуре и коду («Якутск Решает» / «Голос горожанина»)

> Справочник для жюри и разработчиков по мотивам графа знаний проекта (снимок по коммиту `2aac628` + мастер VPS-деплоя [`scripts/deploy-vps.sh`](../scripts/deploy-vps.sh) из коммита `3603610`): **9 архитектурных слоёв**, **10 шагов знакомства с кодом**, **422 узла** и **869 связей** в кодовой базе.

---

## 1. Обзор проекта и масштаба

**«Якутск Решает» («Голос горожанина»)** — единая веб-платформа обратной связи между жителями Якутска и Окружной администрацией г. Якутска (Трек №3, команда **TwentyOne**).

- **Стек фронтенда:** Next.js 15 (App Router, SSR), React 19, TypeScript, Tailwind CSS v4, shadcn/ui, Yandex Maps JS API (с fallback-схемой 15 округов), двуязычие `RU / Саха тыла`, доступность ГОСТ / WCAG.
- **Стек бэкенда:** FastAPI, SQLAlchemy 2.0 (async), Alembic (11 таблиц), Pydantic v2, PostgreSQL 16 + `pg_trgm` (локально SQLite), Redis 7 (с in-memory fallback), Pytest.
- **ИИ и безопасность:** 152-ФЗ (авторизация через SMS-демо и Mock ЕСИА OAuth2 с обезличенным `esia_oid` без СНИЛС), `UNIQUE`-антинакрутка «1 житель = 1 голос», 3-слойная модерация (правила + Haversine 300 м → локальные ONNX `ruBERT` / `NSFW` + очистка EXIF → `DeepSeek` LLM с fallback 5 сек).
- **Инфраструктура:** Docker Compose из 5 сервисов (`postgres`, `redis`, `backend`, `frontend`, `nginx`), Nginx reverse proxy + rate-limit `5r/s`, шаблон HTTPS Let's Encrypt и интерактивный bash-визард [`scripts/deploy-vps.sh`](../scripts/deploy-vps.sh).

---

## 2. Карта 9 слоёв архитектуры

На схеме показаны 9 слоёв проекта и реальные направления зависимостей между ними (импорты кода, HTTP-проксирование `/api/*`, тестирование, деплой и документация):

```mermaid
flowchart LR
    DOCS["Спецификации и доки (9 файлов)"] --> FE_P["Страницы Next.js (11)"]
    DOCS --> BE_API["API FastAPI (5)"]
    DOCS --> INFRA["Инфраструктура и конфиги (28)"]

    FE_P -->|"37 импортов"| FE_C["Клиентский слой и i18n (9)"]
    FE_P -->|"16 импортов"| FE_UI["UI-компоненты и ГОСТ A11y (23)"]
    FE_UI -->|"28 импортов"| FE_C

    FE_C -.->|"REST /api/* через Next rewrite"| BE_API

    BE_API -->|"11 импортов"| BE_SVC["Сервисы и 3-слойный ИИ (6)"]
    BE_API -->|"11 импортов"| BE_DATA["БД, модели и миграции (9)"]
    BE_SVC -->|"5 импортов"| BE_DATA

    TESTS["Тесты Pytest (2)"] -->|"проверяют"| BE_API
    TESTS -->|"проверяют"| BE_SVC
    TESTS -->|"проверяют"| BE_DATA

    INFRA -->|"деплой и роутинг"| FE_P
    INFRA -->|"деплой и роутинг"| BE_API
    INFRA -->|"конфигурация БД"| BE_DATA
```

---

## 3. Экскурсия по коду за 10 шагов

Рекомендуемый маршрут изучения платформы — от продуктовой постановки к БД, безопасности, ИИ-модерации, интерфейсу и продакшн-деплою:

1. **Обзор проекта и спецификации v3**
   Изучите цели платформы «Якутск Решает», требования 152-ФЗ, 3-слойную ИИ-модерацию и архитектуру 5 сервисов:
   - [README.md](../README.md) · [specs/001-golos-gorozhanina/spec.md](../specs/001-golos-gorozhanina/spec.md) · [specs/001-golos-gorozhanina/plan.md](../specs/001-golos-gorozhanina/plan.md)
2. **Точка входа FastAPI и конфигурация**
   При старте поднимаются миграции Alembic, сидер 15 округов Якутска и все роутеры API; настройки считываются через Pydantic Settings (совместимость SQLite ↔ PostgreSQL/Redis):
   - [backend/app/main.py](../backend/app/main.py) · [backend/app/config.py](../backend/app/config.py)
3. **Слой данных, миграции и фикс Windows**
   Миграция задаёт 11 таблиц и `UNIQUE`-индексы против накрутки; в движке и `env.py` экранируется `%` (фикс URL `C%3A` на Windows для `ConfigParser` Alembic):
   - [backend/app/db.py](../backend/app/db.py) · [backend/alembic/env.py](../backend/alembic/env.py) · [backend/app/models.py](../backend/app/models.py) · [backend/alembic/versions/0001_initial.py](../backend/alembic/versions/0001_initial.py)
4. **Авторизация без СНИЛС (152-ФЗ)**
   Вход по SMS-коду и Mock ЕСИА OAuth2 с обезличенным `esia_oid`, нормализация российских номеров и выпуск JWT-токенов:
   - [backend/app/auth_adapter.py](../backend/app/auth_adapter.py) · [backend/app/security.py](../backend/app/security.py) · [backend/app/routers/auth.py](../backend/app/routers/auth.py)
5. **Публичное API, антинакрутка и баллы**
   Подача инициатив, поддержка и голосования «1 житель = 1 голос» с записью дублей в аудит БД, rate-limit (Redis + in-memory fallback) и суточный лимит `50 баллов/день` по `Asia/Yakutsk`:
   - [backend/app/routers/public.py](../backend/app/routers/public.py) · [backend/app/rate_limit.py](../backend/app/rate_limit.py) · [backend/app/points.py](../backend/app/points.py)
6. **3-слойная ИИ-модерация и DeepSeek LLM**
   Прогон каждой идеи через правила и гео-дубли (Haversine `300 м`), локальные ONNX-модели `ruBERT`/`NSFW` с удалением EXIF и `DeepSeek` (таймаут 5 сек + быстрый локальный fallback):
   - [backend/app/moderation.py](../backend/app/moderation.py) · [backend/app/llm_adapter.py](../backend/app/llm_adapter.py)
7. **Панель модератора и аудит БД**
   Рабочее место ОА г. Якутска: очередь модерации с отчётами 3 слоёв ИИ, опросы (защита системного опроса `#1`), фото «Было / Стало», премодерация комментариев и вкладка аудита попыток накрутки:
   - [backend/app/routers/moderator.py](../backend/app/routers/moderator.py) · [app/src/app/moderator/page.tsx](../app/src/app/moderator/page.tsx) · [specs/001-golos-gorozhanina/contracts/api.md](../specs/001-golos-gorozhanina/contracts/api.md)
8. **Каркас Next.js, AppProvider, i18n и ГОСТ A11y**
   Корневой layout связывает JWT-сессию и переключатель `RU / Саха тыла` с провайдером доступности ГОСТ/WCAG (масштаб до 150%, контрастные темы, скрытие фото):
   - [app/src/app/layout.tsx](../app/src/app/layout.tsx) · [app/src/providers/AppProvider.tsx](../app/src/providers/AppProvider.tsx) · [app/src/lib/i18n.ts](../app/src/lib/i18n.ts) · [app/src/providers/AccessibilityProvider.tsx](../app/src/providers/AccessibilityProvider.tsx)
9. **Клиентский слой FastAPI, PhoneInput и экраны портала**
   Прокси `/api/*` на бэкенд, типизированный клиент, санитайзер ошибок без технических кодов, маска телефона `+7 (XXX) XXX-XX-XX` и центральный экран голосований:
   - [app/next.config.mjs](../app/next.config.mjs) · [app/src/lib/api.ts](../app/src/lib/api.ts) · [app/src/lib/errors.ts](../app/src/lib/errors.ts) · [app/src/components/PhoneInput.tsx](../app/src/components/PhoneInput.tsx) · [app/src/app/votes/page.tsx](../app/src/app/votes/page.tsx)
10. **Тесты и продакшн-деплой (Docker + Nginx)**
    Интеграционные тесты Pytest (`SC-001…SC-008`), модульные проверки утилит фронтенда, Docker Compose (5 сервисов), Nginx `limit_req` и интерактивный визард деплоя на Ubuntu 24.04:
    - [backend/tests/test_critical.py](../backend/tests/test_critical.py) · [docker-compose.yml](../docker-compose.yml) · [app/Dockerfile](../app/Dockerfile) · [backend/Dockerfile](../backend/Dockerfile) · [nginx/nginx.conf](../nginx/nginx.conf) · [scripts/deploy-vps.sh](../scripts/deploy-vps.sh)

---

## 4. Карта ключевых файлов по слоям

### 4.1. Страницы портала (`layer:frontend-pages`)
| Файл | Назначение |
|---|---|
| [app/src/app/layout.tsx](../app/src/app/layout.tsx) | Корневой layout App Router: шрифт Manrope, глобальные стили, `AppProvider` и `AccessibilityProvider` |
| [app/src/app/globals.css](../app/src/app/globals.css) | Токены Tailwind v4, контрастные схемы ГОСТ/WCAG и крупные цели `>= 48px` |
| [app/src/app/page.tsx](../app/src/app/page.tsx) | Главная страница (`/`), делегирует рендеринг `HomeClient` |
| [app/src/app/votes/page.tsx](../app/src/app/votes/page.tsx) | Лента инициатив и защищённых голосований (`/votes`, опрос `#1`, поиск, фильтры) |
| [app/src/app/propose/page.tsx](../app/src/app/propose/page.tsx) | Подача идеи за 30 секунд (`/propose`): округ, геометка, проверка дублей, до 3 фото, черновик |
| [app/src/app/map/page.tsx](../app/src/app/map/page.tsx) | Интерактивная карта 15 округов Якутска (`/map`): Yandex Maps API или SVG-схема |
| [app/src/app/results/page.tsx](../app/src/app/results/page.tsx) | Публичные итоги (`/results`): завершённые опросы, официальные решения и фото «Было / Стало» |
| [app/src/app/rating/page.tsx](../app/src/app/rating/page.tsx) | Таблица лидеров активных жителей (`/rating`) по 15 округам и правила начисления баллов |
| [app/src/app/profile/page.tsx](../app/src/app/profile/page.tsx) | Личный кабинет (`/profile`): статус ЕСИА, баллы, вкладки идей, голосов и истории начислений |
| [app/src/app/login/page.tsx](../app/src/app/login/page.tsx) | Авторизация (`/login`): SMS-код (`PhoneInput`), Mock ЕСИА OAuth2 (без СНИЛС) и вход модератора |
| [app/src/app/moderator/page.tsx](../app/src/app/moderator/page.tsx) | Рабочее место модератора (`/moderator`): очередь ИИ-отчётов, опросы, «Было / Стало», аудит БД |

### 4.2. UI-компоненты и доступность (`layer:frontend-ui`)
| Файл | Назначение |
|---|---|
| [app/src/components/PageShell.tsx](../app/src/components/PageShell.tsx) | Базовая рамка страниц: шапка, контент, подвал и плавающие виджеты |
| [app/src/components/SiteHeader.tsx](../app/src/components/SiteHeader.tsx) | Шапка: герб, 5 разделов, кнопка ГОСТ, переключатель `RU / SA` и статус сессии |
| [app/src/components/SiteFooter.tsx](../app/src/components/SiteFooter.tsx) | Подвал с информацией о 15 округах Якутска и двуязычии |
| [app/src/components/HomeClient.tsx](../app/src/components/HomeClient.tsx) | Клиентский hero-блок главной страницы с переходами на `/propose` и `/votes` |
| [app/src/components/IdeaVoteCard.tsx](../app/src/components/IdeaVoteCard.tsx) | Карточка инициативы в ленте: статус, категория, округ, миниатюры и кнопка поддержки |
| [app/src/components/IdeaDetailDialog.tsx](../app/src/components/IdeaDetailDialog.tsx) | Модальное окно инициативы: жизненный цикл, галерея, опрос, комментарии с ИИ-премодерацией |
| [app/src/components/PhoneInput.tsx](../app/src/components/PhoneInput.tsx) | Поле российского телефона `+7 (XXX) XXX-XX-XX` с сохранением каретки при удалении и вставке |
| [app/src/providers/AccessibilityProvider.tsx](../app/src/providers/AccessibilityProvider.tsx) | Провайдер доступности ГОСТ/WCAG: масштаб, цветовые схемы и скрытие фото в `localStorage` |
| [app/src/components/accessibility/AccessibilityPanel.tsx](../app/src/components/accessibility/AccessibilityPanel.tsx) | Панель настройки доступности (`100/125/150%`, 4 темы, скрытие фото) на RU и Саха тыла |
| [app/src/components/icons/CrowdIcons.tsx](../app/src/components/icons/CrowdIcons.tsx) | Векторные SVG-иконки и логотип портала для навигации и карточек статистики |
| [app/src/components/icons/SphereArtwork.tsx](../app/src/components/icons/SphereArtwork.tsx) | Тематические SVG-иллюстрации городских сфер инициатив |
| Примитивы `shadcn/ui` | [badge.tsx](../app/src/components/ui/badge.tsx), [button.tsx](../app/src/components/ui/button.tsx), [card.tsx](../app/src/components/ui/card.tsx), [checkbox.tsx](../app/src/components/ui/checkbox.tsx), [dialog.tsx](../app/src/components/ui/dialog.tsx), [dropdown-menu.tsx](../app/src/components/ui/dropdown-menu.tsx), [input.tsx](../app/src/components/ui/input.tsx), [select.tsx](../app/src/components/ui/select.tsx), [sheet.tsx](../app/src/components/ui/sheet.tsx), [tabs.tsx](../app/src/components/ui/tabs.tsx), [textarea.tsx](../app/src/components/ui/textarea.tsx), [tooltip.tsx](../app/src/components/ui/tooltip.tsx) |

### 4.3. Клиентский слой данных и утилит (`layer:frontend-client`)
| Файл | Назначение |
|---|---|
| [app/src/lib/api.ts](../app/src/lib/api.ts) | Типизированный HTTP-клиент к FastAPI (`apiFetch` с Bearer JWT, `ApiError`, все эндпоинты) |
| [app/src/providers/AppProvider.tsx](../app/src/providers/AppProvider.tsx) | Глобальный провайдер языка (`RU / Саха`), JWT-сессии и проверки `/api/auth/me` |
| [app/src/lib/i18n.ts](../app/src/lib/i18n.ts) | Двуязычный словарь `RU / Саха тыла` (6 категорий, статусы, UI-строки, `pickLang`) |
| [app/src/lib/errors.ts](../app/src/lib/errors.ts) | Санитайзер ошибок: переводит HTTP-сбои в понятный жителю текст без технических кодов |
| [app/src/lib/errors.test.ts](../app/src/lib/errors.test.ts) | Модульные проверки `formatUserError` (отсутствие HTTP-кодов и технических токенов) |
| [app/src/lib/phone.ts](../app/src/lib/phone.ts) | Нормализация, извлечение 10 цифр и форматирование российских номеров `+7XXXXXXXXXX` |
| [app/src/lib/phone.test.ts](../app/src/lib/phone.test.ts) | Модульные проверки форматирования, вставки и нормализации телефонов |
| [app/src/lib/voting-dates.ts](../app/src/lib/voting-dates.ts) | Форматирование дат голосований по `Asia/Yakutsk` и расчёт оставшихся дней |
| [app/src/lib/utils.ts](../app/src/lib/utils.ts) | Хелпер `cn` для объединения классов Tailwind (`clsx` + `tailwind-merge`) |

### 4.4. API-слой бэкенда (`layer:backend-api`)
| Файл | Назначение |
|---|---|
| [backend/app/main.py](../backend/app/main.py) | Точка входа FastAPI: lifespan (миграции + сидер), CORS, `/uploads`, роутеры, `/health` |
| [backend/app/routers/__init__.py](../backend/app/routers/__init__.py) | Инициализация пакета маршрутизаторов (`auth`, `public`, `moderator`) |
| [backend/app/routers/auth.py](../backend/app/routers/auth.py) | Роутер `/api/auth`: SMS-код, Mock ЕСИА OAuth2 (`authorize/callback/direct`), вход модератора, `/me` |
| [backend/app/routers/public.py](../backend/app/routers/public.py) | Публичный роутер `/api`: округа, идеи с фото, поддержка, комментарии, голосование, итоги, рейтинг |
| [backend/app/routers/moderator.py](../backend/app/routers/moderator.py) | Роутер `/api/moderator`: очередь ИИ, слияние/публикация, ответы, опросы (защита `#1`), аудит БД |

### 4.5. Сервисный слой и ИИ-модерация (`layer:backend-services`)
| Файл | Назначение |
|---|---|
| [backend/app/auth_adapter.py](../backend/app/auth_adapter.py) | `AuthAdapter`: SMS-демо и Mock ЕСИА OAuth2 с обезличенным `esia_oid` без СНИЛС |
| [backend/app/security.py](../backend/app/security.py) | 152-ФЗ и JWT: нормализация/маскирование телефонов и `esia_oid`, хеш IP, dependencies |
| [backend/app/rate_limit.py](../backend/app/rate_limit.py) | Ограничитель частоты запросов (Redis + автоматический in-memory fallback) |
| [backend/app/points.py](../backend/app/points.py) | Движок баллов (`+10/+2/+25/+50`), идемпотентность и суточный лимит `50/сут` (`Asia/Yakutsk`) |
| [backend/app/moderation.py](../backend/app/moderation.py) | 3 слоя автопроверки: правила + Haversine 300 м, локальный `ruBERT`/`NSFW` ONNX, очистка EXIF |
| [backend/app/llm_adapter.py](../backend/app/llm_adapter.py) | Адаптер `DeepSeek` LLM (OpenAI-совместимый + локальный fallback): категория, резюме, RU/Саха опрос |

### 4.6. Слой данных и миграций (`layer:backend-data`)
| Файл | Назначение |
|---|---|
| [backend/app/db.py](../backend/app/db.py) | Async SQLAlchemy 2.0, фабрика сессий и программный запуск Alembic с фиксом Windows `C%3A` |
| [backend/alembic/env.py](../backend/alembic/env.py) | Среда Alembic (offline / async online) с экранированием `%` в URL для `ConfigParser` |
| [backend/alembic/versions/0001_initial.py](../backend/alembic/versions/0001_initial.py) | Начальная миграция: 11 таблиц, внешние ключи, гео-индекс и `UNIQUE`-индексы антинакрутки |
| [backend/app/models.py](../backend/app/models.py) | ORM-модели 11 таблиц (округа, жители без СНИЛС, идеи, фото, голоса, аудит, баллы и др.) |
| [backend/app/schemas.py](../backend/app/schemas.py) | Pydantic v2 схемы запросов и ответов REST API |
| [backend/app/seed.py](../backend/app/seed.py) | Идемпотентный сидер: 15 округов Якутска (`RU + Саха`), защищённый опрос `#1`, идеи и профили |
| Корневые JSON-фикстуры | [data_Yakutsk.json](../data_Yakutsk.json), [example_init_Yakutsk.json](../example_init_Yakutsk.json), [example_survey_Yakutsk.json](../example_survey_Yakutsk.json) |

### 4.7. Тестовый слой (`layer:backend-tests`)
| Файл | Назначение |
|---|---|
| [backend/tests/conftest.py](../backend/tests/conftest.py) | Фикстуры Pytest для async FastAPI с изолированной SQLite БД и `HTTPX AsyncClient` |
| [backend/tests/test_critical.py](../backend/tests/test_critical.py) | Критические проверки `SC-001…SC-008`: Mock ЕСИА, `409` + аудит, защита `#1` (`403`), 3 слоя ИИ, EXIF, баллы, rate-limit, Windows `C%3A` |

*(Модульные тесты фронтенда [errors.test.ts](../app/src/lib/errors.test.ts) и [phone.test.ts](../app/src/lib/phone.test.ts) размещены рядом с кодом в клиентском слое.)*

### 4.8. Инфраструктура и конфигурация (`layer:infra-config`)
| Файл | Назначение |
|---|---|
| [docker-compose.yml](../docker-compose.yml) | Оркестрация 5 сервисов: `postgres`, `redis`, `backend`, `frontend`, `nginx` |
| [scripts/deploy-vps.sh](../scripts/deploy-vps.sh) | Интерактивный bash-визард деплоя на Ubuntu 24.04 (swap, Docker, `.env`, ONNX, Let's Encrypt, smoke-test) |
| [nginx/nginx.conf](../nginx/nginx.conf) | Reverse proxy (порт 80), ACME-challenge для Certbot, `limit_req 5r/s` на `/api/surveys/` |
| [nginx/https.conf.example](../nginx/https.conf.example) | Шаблон HTTPS-конфига Nginx с TLS 1.2/1.3 (Certbot) и редиректом HTTP→HTTPS |
| [backend/Dockerfile](../backend/Dockerfile) | Образ Python 3.12 Slim: зависимости, каталоги `uploads`/`onnx_models`, `alembic upgrade head` + Uvicorn |
| [app/Dockerfile](../app/Dockerfile) | Multi-stage сборка Node 22 Alpine с проксированием `BACKEND_INTERNAL_URL` |
| [backend/app/config.py](../backend/app/config.py) | Типизированные настройки бэкенда (`DATABASE_URL`, `REDIS_URL`, JWT, ONNX, LLM) |
| [backend/scripts/download_models.py](../backend/scripts/download_models.py) | Загрузка локальных ONNX-весов (`ruBERT-tiny2-toxic` и NSFW-классификатор) |
| [app/next.config.mjs](../app/next.config.mjs) | Rewrites `/api/*` и `/uploads/*` на `BACKEND_INTERNAL_URL`, отключение image optimization |
| Конфиги и шаблоны | [.env.example](../.env.example), [backend/.env.example](../backend/.env.example), [backend/requirements.txt](../backend/requirements.txt), [backend/alembic.ini](../backend/alembic.ini), [backend/pytest.ini](../backend/pytest.ini), [backend/.dockerignore](../backend/.dockerignore), [app/package.json](../app/package.json), [app/tsconfig.json](../app/tsconfig.json), [app/postcss.config.mjs](../app/postcss.config.mjs), [app/components.json](../app/components.json), [app/next-env.d.ts](../app/next-env.d.ts), [app/.dockerignore](../app/.dockerignore) |
| Справочники сидера/клиента | [backend/seed_data/data_Yakutsk.json](../backend/seed_data/data_Yakutsk.json), [backend/seed_data/example_init_Yakutsk.json](../backend/seed_data/example_init_Yakutsk.json), [backend/seed_data/example_survey_Yakutsk.json](../backend/seed_data/example_survey_Yakutsk.json), [app/src/constants/data_Yakutsk.json](../app/src/constants/data_Yakutsk.json), [app/src/constants/example_init_Yakutsk.json](../app/src/constants/example_init_Yakutsk.json), [app/src/constants/example_survey_Yakutsk.json](../app/src/constants/example_survey_Yakutsk.json) |

### 4.9. Спецификации и документация (`layer:specs-docs`)
| Файл | Назначение |
|---|---|
| [README.md](../README.md) | Главное руководство: возможности, локальный и VPS-запуск, сценарий проверки для жюри |
| [specs/001-golos-gorozhanina/spec.md](../specs/001-golos-gorozhanina/spec.md) | Продуктовая спецификация v3: 5 сценариев, `FR-001…FR-020`, критерии успеха `SC-001…SC-008` |
| [specs/001-golos-gorozhanina/plan.md](../specs/001-golos-gorozhanina/plan.md) | Архитектурный план реализации v3 |
| [specs/001-golos-gorozhanina/data-model.md](../specs/001-golos-gorozhanina/data-model.md) | ER-диаграмма 11 таблиц, уникальные индексы антинакрутки и формула баллов |
| [specs/001-golos-gorozhanina/contracts/api.md](../specs/001-golos-gorozhanina/contracts/api.md) | Контракт REST API v3 (30 эндпоинтов и коды ошибок) |
| [specs/001-golos-gorozhanina/research.md](../specs/001-golos-gorozhanina/research.md) | Журнал архитектурных решений (Haversine 300 м без PostGIS, Redis fallback, Mock ЕСИА без СНИЛС) |
| [specs/001-golos-gorozhanina/quickstart.md](../specs/001-golos-gorozhanina/quickstart.md) | Инструкция быстрого запуска локально и в Docker |
| [specs/001-golos-gorozhanina/tasks.md](../specs/001-golos-gorozhanina/tasks.md) | Декомпозиция задач по пользовательским историям `US1…US5` |
| [specs/001-golos-gorozhanina/checklists/requirements.md](../specs/001-golos-gorozhanina/checklists/requirements.md) | Чеклист качества спецификации v3 |

---

## 5. На что обратить внимание при проверке (Hotspots)

Файлы с наибольшей связностью и/или критической бизнес-логикой, которые стоит проверить в первую очередь:

1. **[backend/app/security.py](../backend/app/security.py)** *(32 связи · 152-ФЗ и JWT)* — нормализация российских телефонов (`+7XXXXXXXXXX`), маскирование контактов и `esia_oid`, хеширование IP-адресов для аудита, генерация и проверка JWT для жителя и модератора.
2. **[backend/app/routers/public.py](../backend/app/routers/public.py)** *(44 связи · complex)* — ключевой пользовательский поток: загрузка фото, запуск 3-слойной ИИ-модерации при подаче идеи, проверка уникальности голоса в опросе (`409 Conflict` + запись в `vote_audit_attempts`) и начисление баллов.
3. **[backend/app/moderation.py](../backend/app/moderation.py)** *(28 связей · complex)* — сердце 3-слойной ИИ-модерации: текстовые/гео-дубли (формула Haversine `300 м` без PostGIS), локальные ONNX `ruBERT` + `NSFW` (с fallback при отсутствии весов), удаление EXIF через Pillow и оркестрация `DeepSeek`.
4. **[backend/app/routers/moderator.py](../backend/app/routers/moderator.py)** *(33 связи · complex)* — серверная логика 4 вкладок ОА г. Якутска: одобрение/слияние дублей, защита системного опроса `id=1` (`403 Forbidden` при попытке закрыть или удалить), загрузка фото «Было / Стало» и выдача журнала аудита накруток.
5. **[backend/app/db.py](../backend/app/db.py)** *(21 связь)* — единая async-точка работы с SQLite и PostgreSQL; содержит программный запуск миграций Alembic с экранированием `%` (`%%`), устраняющий падение `ConfigParser` на путях Windows вида `C%3A`.
6. **[app/src/lib/api.ts](../app/src/lib/api.ts)** *(84 связи · самый высокий degree в графе)* — единый типизированный мост между всеми 11 страницами/компонентами Next.js и 30 эндпоинтами FastAPI; хранит контракты типов и пробрасывает `ApiError` в `errors.ts`.
7. **[app/src/app/votes/page.tsx](../app/src/app/votes/page.tsx)** *(complex)* и **[app/src/app/moderator/page.tsx](../app/src/app/moderator/page.tsx)** *(complex)* — самые насыщенные интерактивные экраны портала: первый объединяет опросы (включая защищённый `#1`), ленту идей, фильтры и голосование; второй — весь цикл модерации с отчётами ИИ и аудитом БД.
