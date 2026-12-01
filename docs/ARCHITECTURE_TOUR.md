# Путеводитель по архитектуре и коду («Якутск Решает» / «Голос горожанина»)

> Справочник для жюри и разработчиков по мотивам графа знаний проекта (актуальный снимок по коммиту `2aa4150` в ветке `main`): **9 архитектурных слоёв**, **10 шагов знакомства с кодом**, **443 узла** и **955 связей** в кодовой базе.

---

## 1. Обзор проекта и масштаба

**«Якутск Решает» («Голос горожанина»)** — единая веб-платформа обратной связи между жителями Якутска и Окружной администрацией г. Якутска (Трек №3, команда **TwentyOne**).

- **Стек фронтенда:** Next.js 15 (App Router, SSR), React 19, TypeScript, Tailwind CSS v4 (`@layer components` + дизайн-система [`specs/002-ui-redesign/spec.md`](../specs/002-ui-redesign/spec.md)), shadcn/ui, живые Яндекс Карты JS API 2.1 ([`ymaps.ts`](../app/src/lib/ymaps.ts) с резервной SVG-схемой [`DistrictMap.tsx`](../app/src/components/DistrictMap.tsx)), полный перевод `RU / Саха тыла` ([`i18n.ts`](../app/src/lib/i18n.ts)) и доступность ГОСТ Р 52872-2019 / WCAG.
- **Стек бэкенда:** FastAPI (`ProxyHeadersMiddleware` за Nginx), SQLAlchemy 2.0 (async), Alembic (11 таблиц), Pydantic v2, PostgreSQL 16 + `pg_trgm` + [`sync_postgres_sequences`](../backend/app/seed.py) (локально SQLite), Redis 7 (с in-memory fallback), Pytest (`20` тестов).
- **ИИ и безопасность:** 152-ФЗ (авторизация через SMS-демо и Mock ЕСИА OAuth2 с обезличенным `esia_oid` без СНИЛС), `UNIQUE`-антинакрутка «1 житель = 1 голос», 3-слойная модерация (правила + Haversine 300 м + `pg_trgm` с фиксом `asyncpg` → локальные ONNX `ruBERT` / `NSFW` с квантованными весами и NHWC-проверкой + очистка EXIF → живой `DeepSeek` / `polza.ai` через [`llm_adapter.py`](../backend/app/llm_adapter.py) с таймаутом 5 сек и fallback).
- **Инфраструктура:** Docker Compose из 5 сервисов (`postgres`, `redis`, `backend`, `frontend`, `nginx`), Nginx reverse proxy с точечным `limit_req` на голосования (`^/api/surveys/[^/]+/vote$`) без петли редиректов, шаблон HTTPS Let's Encrypt и интерактивный bash-визард [`scripts/deploy-vps.sh`](../scripts/deploy-vps.sh).

---

## 2. Карта 9 слоёв архитектуры

На схеме показаны 9 слоёв проекта из графа `.ua/knowledge-graph.json` и фактические связи между ними (импорты кода, HTTP-проксирование `/api/*`, тестирование, деплой и документация):

```mermaid
flowchart LR
    DOCS["Спецификации и доки (15)"] --> FE_P["Страницы Next.js (11)"]
    DOCS --> BE_API["API FastAPI (5)"]
    DOCS --> INFRA["Инфраструктура и конфиги (31)"]

    FE_P -->|"39 импортов"| FE_C["Клиентский слой и i18n (12)"]
    FE_P -->|"30 импортов"| FE_UI["UI-компоненты и ГОСТ A11y (25)"]
    FE_UI -->|"31 импорт"| FE_C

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

Рекомендуемый маршрут изучения платформы — от продуктовых спецификаций к бэкенду, ИИ-модерации, обновлённой дизайн-системе `002-ui-redesign`, живым Яндекс Картам и продакшн-деплою:

1. **Обзор проекта и спецификации (`v3` + `002-ui-redesign`)**
   Изучите цели платформы «Якутск Решает», требования 152-ФЗ, 3-слойную ИИ-модерацию и спецификацию альтернативного редизайна `002-ui-redesign`:
   - [README.md](../README.md) · [docs/ARCHITECTURE_TOUR.md](../docs/ARCHITECTURE_TOUR.md) · [specs/001-golos-gorozhanina/spec.md](../specs/001-golos-gorozhanina/spec.md) · [specs/002-ui-redesign/spec.md](../specs/002-ui-redesign/spec.md)
2. **Точка входа FastAPI и конфигурация `DEEPSEEK_*`**
   При старте поднимаются миграции Alembic, сидер 15 округов и роутеры, включён `ProxyHeadersMiddleware` для сохранения HTTPS за Nginx; настройки считываются через Pydantic Settings с алиасами `DEEPSEEK_*` (поддержка `polza.ai` / DeepSeek):
   - [backend/app/main.py](../backend/app/main.py) · [backend/app/config.py](../backend/app/config.py)
3. **Слой данных, миграции PostgreSQL и `sync_postgres_sequences`**
   Миграция задаёт 11 таблиц и `UNIQUE`-индексы против накрутки; в `db.py` и `env.py` экранируется `%` (фикс Windows `C%3A`), а в `seed.py` добавлена функция `sync_postgres_sequences` для сдвига `SERIAL`-последовательностей PostgreSQL после сидинга:
   - [backend/app/db.py](../backend/app/db.py) · [backend/alembic/env.py](../backend/alembic/env.py) · [backend/app/models.py](../backend/app/models.py) · [backend/app/seed.py](../backend/app/seed.py)
4. **Авторизация без СНИЛС (152-ФЗ)**
   Вход по SMS-коду и Mock ЕСИА OAuth2 с обезличенным `esia_oid`, нормализация российских номеров и выпуск JWT-токенов:
   - [backend/app/auth_adapter.py](../backend/app/auth_adapter.py) · [backend/app/security.py](../backend/app/security.py) · [backend/app/routers/auth.py](../backend/app/routers/auth.py)
5. **Публичное API, антинакрутка и баллы**
   Подача инициатив, поддержка и голосования «1 житель = 1 голос» с записью дублей в аудит БД, rate-limit (Redis + in-memory fallback) и суточный лимит `50 баллов/день` по `Asia/Yakutsk`:
   - [backend/app/routers/public.py](../backend/app/routers/public.py) · [backend/app/rate_limit.py](../backend/app/rate_limit.py) · [backend/app/points.py](../backend/app/points.py)
6. **3-слойная ИИ-модерация: ONNX, `asyncpg` и DeepSeek / `polza.ai`**
   Поиск дублей (Haversine `300 м` + `pg_trgm` без неоднозначного `NULL`-параметра в `asyncpg`), локальные ONNX `ruBERT`/`NSFW` с квантованными весами и автотранспонированием NHWC, удаление EXIF и живой `LLMAdapter` с разбором fenced JSON:
   - [backend/app/moderation.py](../backend/app/moderation.py) · [backend/app/llm_adapter.py](../backend/app/llm_adapter.py) · [backend/scripts/download_models.py](../backend/scripts/download_models.py)
7. **Панель модератора и аудит БД**
   Рабочее место ОА г. Якутска, выровненное под общую палитру `002-ui-redesign`: очередь ИИ-отчётов, опросы с защитой `#1`, фото «Было / Стало», премодерация комментариев и вкладка аудита попыток накрутки:
   - [backend/app/routers/moderator.py](../backend/app/routers/moderator.py) · [app/src/app/moderator/page.tsx](../app/src/app/moderator/page.tsx) · [specs/001-golos-gorozhanina/contracts/api.md](../specs/001-golos-gorozhanina/contracts/api.md)
8. **Дизайн-система `002-ui-redesign`, `i18n` и ГОСТ A11y**
   Токены `--yak-*`, `@layer components` и маска якутского орнамента `ornament-yakut.svg` в `globals.css`, полный двуязычный словарь `RU / Саха тыла`, провайдер сессии `AppProvider` и доступность ГОСТ Р 52872-2019:
   - [app/src/app/globals.css](../app/src/app/globals.css) · [app/src/app/layout.tsx](../app/src/app/layout.tsx) · [app/src/lib/i18n.ts](../app/src/lib/i18n.ts) · [app/src/providers/AppProvider.tsx](../app/src/providers/AppProvider.tsx) · [app/src/providers/AccessibilityProvider.tsx](../app/src/providers/AccessibilityProvider.tsx)
9. **Компоненты витрины и живые Яндекс Карты JS API 2.1**
   Компоненты `HomeClient`, `SurveyCard`, `DistrictMap`, `StatusBadge`, `StateNotice`, клиентский загрузчик Яндекс Карт `ymaps.ts` для `/map` и `/propose` с автоматическим SVG-резервом, а также клиент API:
   - [app/src/components/HomeClient.tsx](../app/src/components/HomeClient.tsx) · [app/src/components/SurveyCard.tsx](../app/src/components/SurveyCard.tsx) · [app/src/components/DistrictMap.tsx](../app/src/components/DistrictMap.tsx) · [app/src/components/StatusBadge.tsx](../app/src/components/StatusBadge.tsx) · [app/src/components/StateNotice.tsx](../app/src/components/StateNotice.tsx) · [app/src/lib/ymaps.ts](../app/src/lib/ymaps.ts) · [app/src/app/map/page.tsx](../app/src/app/map/page.tsx) · [app/src/app/votes/page.tsx](../app/src/app/votes/page.tsx) · [app/src/lib/api.ts](../app/src/lib/api.ts)
10. **Регрессионные тесты и продакшн-деплой на VPS**
    20 тестов Pytest (`SC-001…SC-008` + регрессии ONNX, `asyncpg`, `sequences`, Nginx, `DEEPSEEK_*`), тесты витрины и карт (`storefront.test.ts`, `ymaps.test.ts`), Docker Compose (5 сервисов), точечный Nginx `limit_req` и интерактивный визард на Ubuntu 24.04:
    - [backend/tests/test_critical.py](../backend/tests/test_critical.py) · [app/src/lib/storefront.test.ts](../app/src/lib/storefront.test.ts) · [app/src/lib/ymaps.test.ts](../app/src/lib/ymaps.test.ts) · [docker-compose.yml](../docker-compose.yml) · [nginx/nginx.conf](../nginx/nginx.conf) · [scripts/deploy-vps.sh](../scripts/deploy-vps.sh)

---

## 4. Карта ключевых файлов по слоям

### 4.1. Страницы портала (`layer:frontend-pages` — 11 файлов)
| Файл | Назначение |
|---|---|
| [app/src/app/layout.tsx](../app/src/app/layout.tsx) | Корневой layout App Router: шрифт Manrope, глобальные стили, `AppProvider` и `AccessibilityProvider` |
| [app/src/app/globals.css](../app/src/app/globals.css) | Токены Tailwind v4 (`--yak-*`), классы `.yak-*` в `@layer components`, маска [`ornament-yakut.svg`](../app/public/images/ornament-yakut.svg) и темы ГОСТ/WCAG |
| [app/src/app/page.tsx](../app/src/app/page.tsx) | Главная страница (`/`), делегирует рендеринг `HomeClient` |
| [app/src/app/votes/page.tsx](../app/src/app/votes/page.tsx) | Лента инициатив и защищённых голосований (`/votes`, `SurveyCard`, `IdeaVoteCard`, поиск без наложения иконки, фильтры) |
| [app/src/app/propose/page.tsx](../app/src/app/propose/page.tsx) | Подача идеи за 30 секунд (`/propose`): округ, геометка на Яндекс Картах 2.1 или SVG-мини-карте, проверка дублей, до 3 фото, черновик |
| [app/src/app/map/page.tsx](../app/src/app/map/page.tsx) | Интерактивная карта 15 округов Якутска (`/map`): живые Яндекс Карты JS API 2.1 (`ymaps.ts`) с автоматическим переключением на `DistrictMap` |
| [app/src/app/results/page.tsx](../app/src/app/results/page.tsx) | Публичные итоги (`/results`): завершённые опросы, официальные решения и фото «Было / Стало» с адаптацией под ГОСТ |
| [app/src/app/rating/page.tsx](../app/src/app/rating/page.tsx) | Таблица лидеров активных жителей (`/rating`) по 15 округам, правила начисления баллов и состояния `StateNotice` |
| [app/src/app/profile/page.tsx](../app/src/app/profile/page.tsx) | Личный кабинет (`/profile`): статус ЕСИА, баллы, вкладки идей, голосов и истории начислений |
| [app/src/app/login/page.tsx](../app/src/app/login/page.tsx) | Авторизация (`/login`): SMS-код (`PhoneInput`), Mock ЕСИА OAuth2 (без СНИЛС) и вход модератора |
| [app/src/app/moderator/page.tsx](../app/src/app/moderator/page.tsx) | Рабочее место модератора (`/moderator`) с выровненной палитрой `002-ui-redesign`: очередь ИИ-отчётов, опросы, «Было / Стало», аудит БД |

### 4.2. UI-компоненты и доступность (`layer:frontend-ui` — 25 файлов)
| Файл | Назначение |
|---|---|
| [app/src/components/PageShell.tsx](../app/src/components/PageShell.tsx) | Базовая рамка страниц: шапка `SiteHeader`, пропуск к контенту (ГОСТ A11y), основной блок и `SiteFooter` |
| [app/src/components/SiteHeader.tsx](../app/src/components/SiteHeader.tsx) | Адаптивная шапка с айдентикой Якутска, 5 разделами, мобильным `Sheet`, панелью ГОСТ, `RU / SA` и статусом сессии |
| [app/src/components/SiteFooter.tsx](../app/src/components/SiteFooter.tsx) | Тёмно-синий подвал портала с информацией о 15 округах Якутска, переключением `RU / SA` и кнопкой ГОСТ |
| [app/src/components/HomeClient.tsx](../app/src/components/HomeClient.tsx) | Главная витрина `002-ui-redesign` из 8 блоков: баннер с орнаментом, опрос `#1` (`SurveyCard`), 4 идеи, 4 показателя, 6 сфер, `DistrictMap`, 3 шага |
| [app/src/components/SurveyCard.tsx](../app/src/components/SurveyCard.tsx) | Карточка официального опроса с живыми процентами, защищённой плашкой `#1`, голосованием и обработкой `409` |
| [app/src/components/DistrictMap.tsx](../app/src/components/DistrictMap.tsx) | Резервная SVG-карта 15 округов Якутска с рекой Лена, кликабельными пинами статусов и сеткой округов |
| [app/src/components/StatusBadge.tsx](../app/src/components/StatusBadge.tsx) | Доступный бейдж статуса инициативы (`RU / Саха тыла`) и функция `statusColor` с цветовым маркером и текстом |
| [app/src/components/StateNotice.tsx](../app/src/components/StateNotice.tsx) | Единый блок состояний `empty / error / success` с ARIA-ролями (`status` / `alert`) и кнопкой действия |
| [app/src/components/IdeaVoteCard.tsx](../app/src/components/IdeaVoteCard.tsx) | Карточка инициативы в ленте: `StatusBadge`, категория, округ, миниатюры с учётом ГОСТ и кнопка поддержки |
| [app/src/components/IdeaDetailDialog.tsx](../app/src/components/IdeaDetailDialog.tsx) | Модальное окно инициативы: жизненный цикл, галерея «Было / Стало», опрос, комментарии с ИИ-премодерацией |
| [app/src/components/PhoneInput.tsx](../app/src/components/PhoneInput.tsx) | Поле российского телефона `+7 (XXX) XXX-XX-XX` с сохранением каретки при удалении и вставке |
| [app/src/providers/AccessibilityProvider.tsx](../app/src/providers/AccessibilityProvider.tsx) | Провайдер доступности ГОСТ/WCAG: масштаб, цветовые схемы и скрытие фото в `localStorage` |
| [app/src/components/accessibility/AccessibilityPanel.tsx](../app/src/components/accessibility/AccessibilityPanel.tsx) | Панель настройки доступности (`100/125/150%`, 4 темы, скрытие фото) на `RU` и `Саха тыла` |
| Примитивы `shadcn/ui` (12 файлов) | [badge.tsx](../app/src/components/ui/badge.tsx), [button.tsx](../app/src/components/ui/button.tsx), [card.tsx](../app/src/components/ui/card.tsx), [checkbox.tsx](../app/src/components/ui/checkbox.tsx), [dialog.tsx](../app/src/components/ui/dialog.tsx), [dropdown-menu.tsx](../app/src/components/ui/dropdown-menu.tsx), [input.tsx](../app/src/components/ui/input.tsx), [select.tsx](../app/src/components/ui/select.tsx), [sheet.tsx](../app/src/components/ui/sheet.tsx), [tabs.tsx](../app/src/components/ui/tabs.tsx), [textarea.tsx](../app/src/components/ui/textarea.tsx), [tooltip.tsx](../app/src/components/ui/tooltip.tsx) |

*(Вспомогательная графика якутского орнамента размещена в [app/public/images/ornament-yakut.svg](../app/public/images/ornament-yakut.svg) и подключается через CSS-маску в `globals.css`.)*

### 4.3. Клиентский слой данных и утилит (`layer:frontend-client` — 12 файлов)
| Файл | Назначение |
|---|---|
| [app/src/lib/api.ts](../app/src/lib/api.ts) | Типизированный HTTP-клиент к FastAPI (`apiFetch` с Bearer JWT, `ApiError`, все эндпоинты и координаты 15 округов) |
| [app/src/providers/AppProvider.tsx](../app/src/providers/AppProvider.tsx) | Глобальный провайдер языка (`RU / Саха`), JWT-сессии и проверки `/api/auth/me` |
| [app/src/lib/i18n.ts](../app/src/lib/i18n.ts) | Полный двуязычный словарь `RU / Саха тыла` (паритет ключей, 6 категорий, статусы, подписи модератора, `pickLang`) |
| [app/src/lib/ymaps.ts](../app/src/lib/ymaps.ts) | Загрузчик Яндекс Карт JS API 2.1 с таймаутом 8 сек, кешированием промиса по ключу и сбросом кеша при ошибке |
| [app/src/lib/ymaps.test.ts](../app/src/lib/ymaps.test.ts) | Модульные тесты `ymaps.ts`: ключ, кеш успешной загрузки, таймаут/ошибка скрипта и повторный вызов |
| [app/src/lib/storefront.test.ts](../app/src/lib/storefront.test.ts) | Регрессионный тест витрины `002-ui-redesign`: паритет `DICT.ru/sah`, запрет dev-терминов на экранах жителя, проверка `@layer components` |
| [app/src/lib/errors.ts](../app/src/lib/errors.ts) | Санитайзер ошибок: переводит HTTP-сбои в понятный жителю текст без технических кодов |
| [app/src/lib/errors.test.ts](../app/src/lib/errors.test.ts) | Модульные проверки `formatUserError` (отсутствие HTTP-кодов и технических токенов) |
| [app/src/lib/phone.ts](../app/src/lib/phone.ts) | Нормализация, извлечение 10 цифр и форматирование российских номеров `+7XXXXXXXXXX` |
| [app/src/lib/phone.test.ts](../app/src/lib/phone.test.ts) | Модульные проверки форматирования, вставки и нормализации телефонов |
| [app/src/lib/voting-dates.ts](../app/src/lib/voting-dates.ts) | Форматирование дат голосований по `Asia/Yakutsk` и расчёт оставшихся дней |
| [app/src/lib/utils.ts](../app/src/lib/utils.ts) | Хелпер `cn` для объединения классов Tailwind (`clsx` + `tailwind-merge`) |

### 4.4. API-слой бэкенда (`layer:backend-api` — 5 файлов)
| Файл | Назначение |
|---|---|
| [backend/app/main.py](../backend/app/main.py) | Точка входа FastAPI: `ProxyHeadersMiddleware`, lifespan (миграции + сидер), CORS, `/uploads`, роутеры, `/health` |
| [backend/app/routers/__init__.py](../backend/app/routers/__init__.py) | Инициализация пакета маршрутизаторов (`auth`, `public`, `moderator`) |
| [backend/app/routers/auth.py](../backend/app/routers/auth.py) | Роутер `/api/auth`: SMS-код, Mock ЕСИА OAuth2 (`authorize/callback/direct`), вход модератора, `/me` |
| [backend/app/routers/public.py](../backend/app/routers/public.py) | Публичный роутер `/api`: округа, идеи с фото, поддержка, комментарии, голосование, итоги, рейтинг |
| [backend/app/routers/moderator.py](../backend/app/routers/moderator.py) | Роутер `/api/moderator`: очередь ИИ, слияние/публикация, ответы, опросы (защита `#1`), аудит БД |

### 4.5. Сервисный слой и ИИ-модерация (`layer:backend-services` — 6 файлов)
| Файл | Назначение |
|---|---|
| [backend/app/auth_adapter.py](../backend/app/auth_adapter.py) | `AuthAdapter`: SMS-демо и Mock ЕСИА OAuth2 с обезличенным `esia_oid` без СНИЛС |
| [backend/app/security.py](../backend/app/security.py) | 152-ФЗ и JWT: нормализация/маскирование телефонов и `esia_oid`, хеш IP, dependencies |
| [backend/app/rate_limit.py](../backend/app/rate_limit.py) | Ограничитель частоты запросов (Redis + автоматический in-memory fallback) |
| [backend/app/points.py](../backend/app/points.py) | Движок баллов (`+10/+2/+25/+50`), идемпотентность и суточный лимит `50/сут` (`Asia/Yakutsk`) |
| [backend/app/moderation.py](../backend/app/moderation.py) | 3 слоя автопроверки: правила + Haversine 300 м + `pg_trgm` (фикс `asyncpg`), ONNX `ruBERT`/`NSFW` (NHWC + symbolic shape), очистка EXIF |
| [backend/app/llm_adapter.py](../backend/app/llm_adapter.py) | Адаптер `DeepSeek` / `polza.ai` (`_build_chat_completions_url`, `_parse_llm_json` для fenced JSON + локальный fallback 5 сек) |

### 4.6. Слой данных и миграций (`layer:backend-data` — 9 файлов)
| Файл | Назначение |
|---|---|
| [backend/app/db.py](../backend/app/db.py) | Async SQLAlchemy 2.0, фабрика сессий и программный запуск Alembic с фиксом Windows `C%3A` |
| [backend/alembic/env.py](../backend/alembic/env.py) | Среда Alembic (offline / async online) с экранированием `%` в URL для `ConfigParser` |
| [backend/alembic/versions/0001_initial.py](../backend/alembic/versions/0001_initial.py) | Начальная миграция: 11 таблиц, внешние ключи, гео-индекс и `UNIQUE`-индексы антинакрутки |
| [backend/app/models.py](../backend/app/models.py) | ORM-модели 11 таблиц (округа, жители без СНИЛС, идеи, фото, голоса, аудит, баллы и др.) |
| [backend/app/schemas.py](../backend/app/schemas.py) | Pydantic v2 схемы запросов и ответов REST API |
| [backend/app/seed.py](../backend/app/seed.py) | Идемпотентный сидер: 15 округов Якутска (`RU + Саха`), опрос `#1`, идеи, профили и `sync_postgres_sequences` |
| Корневые JSON-фикстуры | [data_Yakutsk.json](../data_Yakutsk.json), [example_init_Yakutsk.json](../example_init_Yakutsk.json), [example_survey_Yakutsk.json](../example_survey_Yakutsk.json) |

### 4.7. Тестовый слой (`layer:backend-tests` — 2 файла)
| Файл | Назначение |
|---|---|
| [backend/tests/conftest.py](../backend/tests/conftest.py) | Фикстуры Pytest для async FastAPI с изолированной SQLite БД и `HTTPX AsyncClient` |
| [backend/tests/test_critical.py](../backend/tests/test_critical.py) | 20 тестов Pytest: `SC-001…SC-008`, ONNX NHWC/symbolic shape, proxy headers, `asyncpg` duplicate check, `sync_postgres_sequences`, `DEEPSEEK_*` и fenced JSON |

*(Модульные тесты фронтенда [errors.test.ts](../app/src/lib/errors.test.ts), [phone.test.ts](../app/src/lib/phone.test.ts), [ymaps.test.ts](../app/src/lib/ymaps.test.ts) и [storefront.test.ts](../app/src/lib/storefront.test.ts) размещены в клиентском слое рядом с кодом.)*

### 4.8. Инфраструктура и конфигурация (`layer:infra-config` — 31 узел графа)
| Файл | Назначение |
|---|---|
| [docker-compose.yml](../docker-compose.yml) | Оркестрация 5 сервисов: `postgres`, `redis`, `backend` (`DEEPSEEK_*`), `frontend` (Яндекс Карты), `nginx` |
| [scripts/deploy-vps.sh](../scripts/deploy-vps.sh) | Интерактивный bash-визард деплоя на Ubuntu 24.04 (swap, Docker, `.env`, ONNX, Let's Encrypt, smoke-test) |
| [nginx/nginx.conf](../nginx/nginx.conf) | Reverse proxy (порт 80), ACME-challenge, точечный `limit_req 5r/s` на `^/api/surveys/[^/]+/vote$`, маршрутизация без redirect loop |
| [nginx/https.conf.example](../nginx/https.conf.example) | Шаблон HTTPS-конфига Nginx с TLS 1.2/1.3 (Certbot), `X-Forwarded-Proto` и редиректом HTTP→HTTPS |
| [backend/Dockerfile](../backend/Dockerfile) | Образ Python 3.12 Slim: зависимости, `uploads`/`onnx_models`, `alembic upgrade head` и Uvicorn с `--proxy-headers` |
| [app/Dockerfile](../app/Dockerfile) | Multi-stage сборка Node 22 Alpine (`builder` и `runner`) с проксированием `BACKEND_INTERNAL_URL` |
| [backend/app/config.py](../backend/app/config.py) | Типизированные настройки бэкенда (`DATABASE_URL`, `REDIS_URL`, JWT, ONNX, `DEEPSEEK_*` / `LLM_*` с валидаторами) |
| [backend/scripts/download_models.py](../backend/scripts/download_models.py) | Загрузка квантованных ONNX-весов с HuggingFace (`aafoninsky/rubert-tiny-toxicity-onnx` и `onnx-community/nsfw_image_detection-ONNX`) |
| [app/next.config.mjs](../app/next.config.mjs) | Rewrites `/api/*` и `/uploads/*` на `BACKEND_INTERNAL_URL`, отключение image optimization |
| Конфиги и шаблоны | [.env.example](../.env.example), [backend/.env.example](../backend/.env.example), [backend/requirements.txt](../backend/requirements.txt), [backend/alembic.ini](../backend/alembic.ini), [backend/pytest.ini](../backend/pytest.ini), [backend/.dockerignore](../backend/.dockerignore), [app/package.json](../app/package.json), [app/tsconfig.json](../app/tsconfig.json), [app/postcss.config.mjs](../app/postcss.config.mjs), [app/components.json](../app/components.json), [app/next-env.d.ts](../app/next-env.d.ts), [app/.dockerignore](../app/.dockerignore) |
| Справочники сидера/клиента | [backend/seed_data/data_Yakutsk.json](../backend/seed_data/data_Yakutsk.json), [backend/seed_data/example_init_Yakutsk.json](../backend/seed_data/example_init_Yakutsk.json), [backend/seed_data/example_survey_Yakutsk.json](../backend/seed_data/example_survey_Yakutsk.json), [app/src/constants/data_Yakutsk.json](../app/src/constants/data_Yakutsk.json), [app/src/constants/example_init_Yakutsk.json](../app/src/constants/example_init_Yakutsk.json), [app/src/constants/example_survey_Yakutsk.json](../app/src/constants/example_survey_Yakutsk.json) |

### 4.9. Спецификации и документация (`layer:specs-docs` — 15 документов)
| Файл | Назначение |
|---|---|
| [README.md](../README.md) | Главное руководство: возможности, локальный и VPS-запуск, сценарий проверки для жюри |
| [docs/ARCHITECTURE_TOUR.md](../docs/ARCHITECTURE_TOUR.md) | Путеводитель по архитектуре и коду на основе графа знаний Understand Anything |
| [specs/001-golos-gorozhanina/spec.md](../specs/001-golos-gorozhanina/spec.md) | Продуктовая спецификация v3: 5 сценариев, `FR-001…FR-020`, критерии успеха `SC-001…SC-008` |
| [specs/001-golos-gorozhanina/plan.md](../specs/001-golos-gorozhanina/plan.md) | Архитектурный план реализации v3 |
| [specs/001-golos-gorozhanina/data-model.md](../specs/001-golos-gorozhanina/data-model.md) | ER-диаграмма 11 таблиц, уникальные индексы антинакрутки и формула баллов |
| [specs/001-golos-gorozhanina/contracts/api.md](../specs/001-golos-gorozhanina/contracts/api.md) | Контракт REST API v3 (30 эндпоинтов и коды ошибок) |
| [specs/001-golos-gorozhanina/research.md](../specs/001-golos-gorozhanina/research.md) | Журнал архитектурных решений (Haversine 300 м без PostGIS, Redis fallback, Mock ЕСИА без СНИЛС) |
| [specs/001-golos-gorozhanina/quickstart.md](../specs/001-golos-gorozhanina/quickstart.md) | Инструкция быстрого запуска локально и в Docker |
| [specs/001-golos-gorozhanina/tasks.md](../specs/001-golos-gorozhanina/tasks.md) | Декомпозиция задач по пользовательским историям `US1…US5` |
| [specs/001-golos-gorozhanina/checklists/requirements.md](../specs/001-golos-gorozhanina/checklists/requirements.md) | Чеклист качества спецификации v3 |
| [specs/002-ui-redesign/spec.md](../specs/002-ui-redesign/spec.md) | Спецификация редизайна `002-ui-redesign`: 8 блоков главной, карта, ГОСТ A11y и инварианты v1.0 |
| [specs/002-ui-redesign/plan.md](../specs/002-ui-redesign/plan.md) | Технический план и компонентная модель `002-ui-redesign` |
| [specs/002-ui-redesign/research.md](../specs/002-ui-redesign/research.md) | Решения по токенам статусов, двуязычию, fallback-карте и панели модератора |
| [specs/002-ui-redesign/tasks.md](../specs/002-ui-redesign/tasks.md) | План задач по фазам реализации и регрессионной проверке витрины |
| [specs/002-ui-redesign/checklists/requirements.md](../specs/002-ui-redesign/checklists/requirements.md) | Чеклист качества спецификации `002-ui-redesign` |

---

## 5. На что обратить внимание при проверке (Hotspots)

Файлы с наибольшей связностью и критической бизнес-логикой, которые стоит проверить в первую очередь:

1. **[app/src/lib/api.ts](../app/src/lib/api.ts)** *(88 связей · самый высокий degree в графе)* — единый типизированный мост между всеми 11 страницами/компонентами Next.js и 30 эндпоинтами FastAPI; хранит контракты типов, координаты 15 округов и пробрасывает `ApiError` в `errors.ts`.
2. **[backend/tests/test_critical.py](../backend/tests/test_critical.py)** *(53 связи · 20 автотестов)* — покрывает как базовые сценарии `SC-001…SC-008`, так и все последние регрессии: ONNX NHWC/symbolic shapes, proxy headers, `asyncpg` duplicate check, `sync_postgres_sequences` и `DEEPSEEK_*`.
3. **[backend/app/routers/public.py](../backend/app/routers/public.py)** *(43 связи · complex)* — ключевой пользовательский поток: загрузка фото, запуск 3-слойной ИИ-модерации, проверка уникальности голоса (`409 Conflict` + запись в `vote_audit_attempts`) и начисление баллов.
4. **[app/src/lib/i18n.ts](../app/src/lib/i18n.ts)** *(34 связи · 736 строк)* — полный словарь `RU / Саха тыла`, защищённый автотестом [`storefront.test.ts`](../app/src/lib/storefront.test.ts) от неполных переводов и утечки технических терминов на витрину.
5. **[backend/app/routers/moderator.py](../backend/app/routers/moderator.py)** *(32 связи · complex)* — серверная логика 4 вкладок ОА г. Якутска: одобрение/слияние дублей, защита системного опроса `id=1` (`403 Forbidden`), фото «Было / Стало» и аудит накруток.
6. **[backend/app/security.py](../backend/app/security.py)** *(31 связь · 152-ФЗ и JWT)* — нормализация российских телефонов (`+7XXXXXXXXXX`), маскирование контактов и `esia_oid`, хеширование IP-адресов и JWT для жителя/модератора.
7. **[backend/app/moderation.py](../backend/app/moderation.py)** *(28 связей · complex)* — 3-слойная модерация: Haversine `300 м`, SQL `pg_trgm` без неоднозначного `NULL`-параметра в `asyncpg`, ONNX `ruBERT` + `NSFW` с NHWC-транспонированием, удаление EXIF и оркестрация [`llm_adapter.py`](../backend/app/llm_adapter.py) (`DeepSeek` / `polza.ai`).
8. **[backend/app/seed.py](../backend/app/seed.py)** *(complex)* и **[app/src/lib/ymaps.ts](../app/src/lib/ymaps.ts)** *(moderate)* — первые точки для проверки продакшн-устойчивости: `sync_postgres_sequences` исключает ошибки дублирования ID в PostgreSQL после сидинга, а `loadYandexMaps` гарантирует безопасный fallback на [`DistrictMap.tsx`](../app/src/components/DistrictMap.tsx).
