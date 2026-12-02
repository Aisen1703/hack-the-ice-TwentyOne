# Путеводитель по архитектуре и коду («Якутск Решает» / «Голос горожанина»)

> Справочник для жюри и разработчиков по мотивам графа знаний проекта (актуальный снимок по ветке `main` после `003` + `004`): **9 архитектурных слоёв**, **10 шагов знакомства с кодом**, **584 узла** и **1185 связей** в кодовой базе.

---

## 1. Обзор проекта и масштаба

**«Якутск Решает» («Голос горожанина»)** — единая веб-платформа обратной связи между жителями Якутска и Окружной администрацией г. Якутска (Трек №3, команда **TwentyOne**).

- **Стек фронтенда:** Next.js 15 (App Router, SSR + динамические OG-маршруты `/ideas/[id]` и `/votes/[id]` с `NEXT_PUBLIC_SITE_URL`), React 19, TypeScript, Tailwind CSS v4 (`@layer components` + `@media print` + дизайн-система [`specs/002-ui-redesign/spec.md`](../specs/002-ui-redesign/spec.md)), shadcn/ui, живые Яндекс Карты JS API 2.1 ([`ymaps.ts`](../app/src/lib/ymaps.ts) с резервной SVG-схемой [`DistrictMap.tsx`](../app/src/components/DistrictMap.tsx)), кнопка шеринга [`ShareButton.tsx`](../app/src/components/ShareButton.tsx), печатный PDF-бланк протокола [`ProtocolPrintView.tsx`](../app/src/components/ProtocolPrintView.tsx), полный перевод `RU / Саха тыла` ([`i18n.ts`](../app/src/lib/i18n.ts)) и доступность ГОСТ Р 52872-2019 / WCAG.
- **Стек бэкенда:** FastAPI (`ProxyHeadersMiddleware` за Nginx), SQLAlchemy 2.0 (async), Alembic (миграции `0001–0003`, **12 таблиц**), Pydantic v2, PostgreSQL 16 + `pg_trgm` + [`sync_postgres_sequences`](../backend/app/seed.py) (локально SQLite), Redis 7 (с in-memory fallback), Pytest (**30 тестов** в 3 модулях).
- **ИИ и безопасность:** 152-ФЗ (авторизация через SMS-демо и Mock ЕСИА OAuth2 с обезличенным `esia_oid` без СНИЛС), `UNIQUE`-антинакрутка «1 житель = 1 голос» с выдачей обезличенной квитанции `YKT-XX-XXXXXX`, 3-слойная модерация (правила + Haversine 300 м + `pg_trgm` с фиксом `asyncpg` → локальные ONNX `ruBERT` `4.19 мс` ср. / `NSFW` + очистка EXIF → Слой 3 с дефолтным флагом `ai_local_only=true` в `system_settings` и переключением на `LLMAdapter`), блокировка нарушителей и воспроизводимый нагрузочный/антифрод-бенчмарк [`load_and_antifraud_bench.py`](../scripts/load_and_antifraud_bench.py).
- **Инфраструктура:** Docker Compose из 5 сервисов (`postgres`, `redis`, `backend`, `frontend`, `nginx`), Nginx reverse proxy с точечным `limit_req` на голосования (`^/api/surveys/[^/]+/vote$`) и `limit_req_status 429`, шаблон HTTPS Let's Encrypt и интерактивный bash-визард [`scripts/deploy-vps.sh`](../scripts/deploy-vps.sh).

---

## 2. Карта 9 слоёв архитектуры

На схеме показаны 9 слоёв проекта из графа `.ua/knowledge-graph.json` и фактические связи между ними (импорты кода, HTTP-проксирование `/api/*`, миграции, тестирование, деплой и документация):

```mermaid
flowchart LR
    DOCS["Спецификации, доки и схемы (31)"] --> FE_P["Страницы Next.js (13)"]
    DOCS --> BE_API["API FastAPI (5)"]
    DOCS --> INFRA["Инфраструктура и бенчмарк (32)"]

    FE_P --> FE_C["Клиентский слой и i18n (12)"]
    FE_P --> FE_UI["UI-компоненты и ГОСТ A11y (29)"]
    FE_UI --> FE_C

    FE_C -.->|"REST /api/* (43 + /health)"| BE_API

    BE_API --> BE_SVC["Сервисы и 3-слойный ИИ (6)"]
    BE_API --> BE_DATA["БД, модели 12 таблиц и 0001–0003 (11)"]
    BE_SVC --> BE_DATA

    TESTS["Тесты Pytest (4 файла · 30 тестов)"] -->|"проверяют"| BE_API
    TESTS -->|"проверяют"| BE_SVC
    TESTS -->|"проверяют"| BE_DATA

    INFRA -->|"деплой и роутинг"| FE_P
    INFRA -->|"деплой и бенчмарк"| BE_API
    INFRA -->|"конфигурация БД"| BE_DATA
```

---

## 3. Экскурсия по коду за 10 шагов

Рекомендуемый маршрут изучения платформы — от спецификаций `001–004` к бэкенду, ИИ-модерации, квитанциям `YKT-XX-XXXXXX`, 6-вкладочной панели модератора, шерингу с OG-метаданными и нагрузочному бенчмарку:

1. **Обзор платформы и спецификации (`001–004`)**
   Изучите цели платформы «Якутск Решает», требования 152-ФЗ, дизайн-систему `002-ui-redesign`, управление пользователями (`003`) и прозрачность голосования с квитанциями и аналитикой (`004`):
   - [README.md](../README.md) · [docs/ARCHITECTURE_TOUR.md](../docs/ARCHITECTURE_TOUR.md) · [specs/001-golos-gorozhanina/spec.md](../specs/001-golos-gorozhanina/spec.md) · [specs/004-civic-transparency-and-qa/spec.md](../specs/004-civic-transparency-and-qa/spec.md)
2. **Точка входа FastAPI и конфигурация**
   При старте поднимаются миграции Alembic (`0001–0003`), сидер 15 округов и роутеры, включён `ProxyHeadersMiddleware` для сохранения HTTPS за Nginx и строгий CORS (`resolve_cors_settings`):
   - [backend/app/main.py](../backend/app/main.py) · [backend/app/config.py](../backend/app/config.py)
3. **12 таблиц БД, миграции `0001–0003` и ER-схема**
   Модели 12 таблиц, обратимые миграции `0002` (блокировка пользователей + отметки решений) и `0003` (`system_settings`, `district_id`, `votes.receipt_code` с backfill), а также `sync_postgres_sequences`:
   - [backend/app/models.py](../backend/app/models.py) · [backend/alembic/versions/0003_receipts_district_and_ai_settings.py](../backend/alembic/versions/0003_receipts_district_and_ai_settings.py) · [backend/app/seed.py](../backend/app/seed.py) · [docs/diagrams/db-schema.excalidraw](diagrams/db-schema.excalidraw)
4. **Авторизация без СНИЛС, округ и блокировка (152-ФЗ)**
   Вход по SMS-коду и Mock ЕСИА OAuth2 с обезличенным `esia_oid`, привязка округа `PATCH /api/auth/me/district`, генератор квитанций `generate_receipt_code` и проверка блокировки `ensure_user_not_blocked`:
   - [backend/app/auth_adapter.py](../backend/app/auth_adapter.py) · [backend/app/security.py](../backend/app/security.py) · [backend/app/routers/auth.py](../backend/app/routers/auth.py)
5. **Голосования, квитанция `YKT-*` и трассировка**
   Сквозной путь голоса: rate-limit Redis, `UNIQUE`-замки, квитанция `YKT-XX-XXXXXX`, баллы `+2` (кап `50/сут` по `Asia/Yakutsk`), уведомления о решениях (`mark_decisions_seen`) и личный кабинет:
   - [backend/app/routers/public.py](../backend/app/routers/public.py) · [backend/app/rate_limit.py](../backend/app/rate_limit.py) · [backend/app/points.py](../backend/app/points.py) · [docs/VOTE_TRACE.md](VOTE_TRACE.md)
6. **3-слойный локальный ИИ и режим «Только локальный ИИ»**
   Слой 1 (Haversine `300 м` + `pg_trgm`), Слой 2 (локальные `ruBERT-tiny2-toxic` ONNX `4.19 мс` ср. и `NSFW` ONNX + удаление EXIF) и Слой 3 с дефолтным флагом `ai_local_only = true` в `system_settings`:
   - [backend/app/moderation.py](../backend/app/moderation.py) · [backend/app/llm_adapter.py](../backend/app/llm_adapter.py) · [backend/scripts/download_models.py](../backend/scripts/download_models.py)
7. **Панель модератора (6 вкладок), протоколы CSV/PDF и аналитика**
   Рабочее место ОА г. Якутска: 6 вкладок, официальные протоколы `protocol` / `protocol.csv` (`0 ПДн`) и печатный PDF [`ProtocolPrintView.tsx`](../app/src/components/ProtocolPrintView.tsx), поиск и трассировка квитанции без `option_id`, управление пользователями и аналитика с тумблером локального ИИ:
   - [backend/app/routers/moderator.py](../backend/app/routers/moderator.py) · [app/src/app/moderator/page.tsx](../app/src/app/moderator/page.tsx) · [app/src/components/ProtocolPrintView.tsx](../app/src/components/ProtocolPrintView.tsx)
8. **Дизайн-система, `RU / Саха тыла` и ГОСТ Р 52872-2019**
   Токены `--yak-*`, `@layer components`, печатные стили `@media print`, полный словарь `RU / Саха тыла`, баннер решений `DecisionNoticeBanner` и панель доступности ГОСТ 60+:
   - [app/src/app/globals.css](../app/src/app/globals.css) · [app/src/lib/i18n.ts](../app/src/lib/i18n.ts) · [app/src/providers/AppProvider.tsx](../app/src/providers/AppProvider.tsx) · [app/src/components/DecisionNoticeBanner.tsx](../app/src/components/DecisionNoticeBanner.tsx) · [app/src/components/accessibility/AccessibilityPanel.tsx](../app/src/components/accessibility/AccessibilityPanel.tsx)
9. **Витрина, карты, кнопка «Поделиться» и OG-страницы**
   Карточка голосования `SurveyCard` с квитанцией, кнопка `ShareButton`, SSR-страницы `/ideas/[id]` и `/votes/[id]` с `generateMetadata()` и `NEXT_PUBLIC_SITE_URL` для превью в мессенджерах, а также Яндекс Карты с SVG-резервом:
   - [app/src/components/SurveyCard.tsx](../app/src/components/SurveyCard.tsx) · [app/src/components/ShareButton.tsx](../app/src/components/ShareButton.tsx) · [app/src/components/DirectDetailViews.tsx](../app/src/components/DirectDetailViews.tsx) · [app/src/app/ideas/[id]/page.tsx](../app/src/app/ideas/%5Bid%5D/page.tsx) · [app/src/app/votes/[id]/page.tsx](../app/src/app/votes/%5Bid%5D/page.tsx) · [app/src/lib/api.ts](../app/src/lib/api.ts)
10. **38 автотестов, нагрузочный бенчмарк и VPS-деплой**
    30 тестов Pytest (`critical`, `users_and_decisions`, `transparency_and_qa`), 8 проверок `tsx`, воспроизводимый бенчмарк `load_and_antifraud_bench.py`, Nginx DDoS/TLS и мастер-доска проекта:
    - [backend/tests/test_critical.py](../backend/tests/test_critical.py) · [backend/tests/test_users_and_decisions.py](../backend/tests/test_users_and_decisions.py) · [backend/tests/test_transparency_and_qa.py](../backend/tests/test_transparency_and_qa.py) · [scripts/load_and_antifraud_bench.py](../scripts/load_and_antifraud_bench.py) · [docs/TEST_MATRIX.md](TEST_MATRIX.md) · [docs/diagrams/backend-roadmap.excalidraw](diagrams/backend-roadmap.excalidraw)

---

## 4. Карта ключевых файлов по слоям

### 4.1. Страницы портала (`layer:frontend-pages` — 13 файлов)
| Файл | Назначение |
|---|---|
| [app/src/app/layout.tsx](../app/src/app/layout.tsx) | Корневой layout App Router: шрифт Manrope, динамический `metadataBase` (`NEXT_PUBLIC_SITE_URL`), `AppProvider` и `AccessibilityProvider` |
| [app/src/app/globals.css](../app/src/app/globals.css) | Токены Tailwind v4 (`--yak-*`), классы `.yak-*`, маска [`ornament-yakut.svg`](../app/public/images/ornament-yakut.svg), темы ГОСТ и печатные стили `@media print` |
| [app/src/app/page.tsx](../app/src/app/page.tsx) | Главная страница (`/`), делегирует рендеринг `HomeClient` |
| [app/src/app/votes/page.tsx](../app/src/app/votes/page.tsx) | Лента инициатив и защищённых голосований (`/votes`, `SurveyCard`, `IdeaVoteCard`, фильтры) |
| [app/src/app/ideas/[id]/page.tsx](../app/src/app/ideas/%5Bid%5D/page.tsx) | SSR-страница прямой ссылки на идею с `generateMetadata()` (Open Graph / Twitter preview) |
| [app/src/app/votes/[id]/page.tsx](../app/src/app/votes/%5Bid%5D/page.tsx) | SSR-страница прямой ссылки на опрос с `generateMetadata()` (Open Graph / Twitter preview) |
| [app/src/app/propose/page.tsx](../app/src/app/propose/page.tsx) | Подача идеи за 30 секунд (`/propose`): округ, геометка на Яндекс Картах 2.1 или SVG-мини-карте, проверка дублей, до 3 фото |
| [app/src/app/map/page.tsx](../app/src/app/map/page.tsx) | Интерактивная карта 15 округов Якутска (`/map`): Яндекс Карты JS API 2.1 (`ymaps.ts`) с fallback на `DistrictMap` |
| [app/src/app/results/page.tsx](../app/src/app/results/page.tsx) | Публичные итоги (`/results`): завершённые опросы, официальные решения и фото «Было / Стало» |
| [app/src/app/rating/page.tsx](../app/src/app/rating/page.tsx) | Таблица лидеров активных жителей (`/rating`) по 15 округам и правила начисления баллов |
| [app/src/app/profile/page.tsx](../app/src/app/profile/page.tsx) | Личный кабинет (`/profile`): статус ЕСИА, сохранение округа на сервере, уведомления о решениях, квитанции `YKT-XX-XXXXXX` с копированием |
| [app/src/app/login/page.tsx](../app/src/app/login/page.tsx) | Авторизация (`/login`): SMS-код (`PhoneInput`), Mock ЕСИА OAuth2 (без СНИЛС) и вход модератора |
| [app/src/app/moderator/page.tsx](../app/src/app/moderator/page.tsx) | Рабочее место модератора (`/moderator`, **6 вкладок**): очередь ИИ, опросы + CSV/PDF протоколы, комментарии, аудит + трассировка квитанций, пользователи, аналитика + тумблер локального ИИ |

### 4.2. UI-компоненты и доступность (`layer:frontend-ui` — 29 файлов)
| Файл | Назначение |
|---|---|
| [app/src/components/PageShell.tsx](../app/src/components/PageShell.tsx) | Базовая рамка страниц: шапка `SiteHeader`, пропуск к контенту (ГОСТ A11y), основной блок и `SiteFooter` |
| [app/src/components/SiteHeader.tsx](../app/src/components/SiteHeader.tsx) | Адаптивная шапка с айдентикой Якутска, 5 разделами, счётчиком непрочитанных решений, мобильным `Sheet`, панелью ГОСТ и `RU / SA` |
| [app/src/components/SiteFooter.tsx](../app/src/components/SiteFooter.tsx) | Тёмно-синий подвал портала с информацией о 15 округах Якутска, переключением `RU / SA` и кнопкой ГОСТ |
| [app/src/components/HomeClient.tsx](../app/src/components/HomeClient.tsx) | Главная витрина `002-ui-redesign`: баннер с орнаментом, опрос `#1` (`SurveyCard`), 4 идеи, 4 показателя, 6 сфер, `DistrictMap`, 3 шага |
| [app/src/components/SurveyCard.tsx](../app/src/components/SurveyCard.tsx) | Карточка опроса с живыми процентами, защищённой плашкой `#1`, голосованием, блоком квитанции `YKT-XX-XXXXXX` и `ShareButton` |
| [app/src/components/ShareButton.tsx](../app/src/components/ShareButton.tsx) | Кнопка «Поделиться» (`>= 48px`): Web Share API + fallback-копирование ссылки в буфер обмена |
| [app/src/components/DirectDetailViews.tsx](../app/src/components/DirectDetailViews.tsx) | Клиентские обёртки прямых страниц `/ideas/[id]` и `/votes/[id]` с поддержкой, комментариями и возвратом в `/votes` |
| [app/src/components/ProtocolPrintView.tsx](../app/src/components/ProtocolPrintView.tsx) | Официальный печатный PDF-бланк протокола ОА г. Якутска (матрица 15 округов + «Округ не указан», отбитые попытки, `0 ПДн`) |
| [app/src/components/DecisionNoticeBanner.tsx](../app/src/components/DecisionNoticeBanner.tsx) | Баннер уведомлений жителя о новых решениях модератора по его инициативам |
| [app/src/components/DistrictMap.tsx](../app/src/components/DistrictMap.tsx) | Резервная SVG-карта 15 округов Якутска с рекой Лена, кликабельными пинами статусов и сеткой округов |
| [app/src/components/StatusBadge.tsx](../app/src/components/StatusBadge.tsx) | Доступный бейдж статуса инициативы (`RU / Саха тыла`) |
| [app/src/components/StateNotice.tsx](../app/src/components/StateNotice.tsx) | Единый блок состояний `empty / error / success` с ARIA-ролями |
| [app/src/components/IdeaVoteCard.tsx](../app/src/components/IdeaVoteCard.tsx) | Карточка инициативы в ленте: `StatusBadge`, категория, округ, поддержка и `ShareButton` |
| [app/src/components/IdeaDetailDialog.tsx](../app/src/components/IdeaDetailDialog.tsx) | Модальное окно/панель инициативы: жизненный цикл, галерея «Было / Стало», опрос, комментарии и `ShareButton` |
| [app/src/components/PhoneInput.tsx](../app/src/components/PhoneInput.tsx) | Поле российского телефона `+7 (XXX) XXX-XX-XX` с сохранением каретки |
| [app/src/providers/AccessibilityProvider.tsx](../app/src/providers/AccessibilityProvider.tsx) | Провайдер доступности ГОСТ/WCAG (`100/125/150%`, 4 цветовые схемы, скрытие фото) |
| [app/src/components/accessibility/AccessibilityPanel.tsx](../app/src/components/accessibility/AccessibilityPanel.tsx) | Панель настройки доступности ГОСТ на `RU` и `Саха тыла` |
| Примитивы `shadcn/ui` (12 файлов) | [badge.tsx](../app/src/components/ui/badge.tsx), [button.tsx](../app/src/components/ui/button.tsx), [card.tsx](../app/src/components/ui/card.tsx), [checkbox.tsx](../app/src/components/ui/checkbox.tsx), [dialog.tsx](../app/src/components/ui/dialog.tsx), [dropdown-menu.tsx](../app/src/components/ui/dropdown-menu.tsx), [input.tsx](../app/src/components/ui/input.tsx), [select.tsx](../app/src/components/ui/select.tsx), [sheet.tsx](../app/src/components/ui/sheet.tsx), [tabs.tsx](../app/src/components/ui/tabs.tsx), [textarea.tsx](../app/src/components/ui/textarea.tsx), [tooltip.tsx](../app/src/components/ui/tooltip.tsx) |

### 4.3. Клиентский слой данных и утилит (`layer:frontend-client` — 12 файлов)
| Файл | Назначение |
|---|---|
| [app/src/lib/api.ts](../app/src/lib/api.ts) | Типизированный HTTP-клиент к FastAPI (`apiFetch`, `ApiError`, все 44 операции, квитанции, протоколы, аналитика, управление пользователями и ИИ-настройки) |
| [app/src/providers/AppProvider.tsx](../app/src/providers/AppProvider.tsx) | Глобальный провайдер языка (`RU / Саха`), JWT-сессии и синхронизации `myDistrictId` с сервером |
| [app/src/lib/i18n.ts](../app/src/lib/i18n.ts) | Полный двуязычный словарь `RU / Саха тыла` (квитанции, шеринг, протоколы, аналитика, локальный ИИ, без `DEV_TOKENS`) |
| [app/src/lib/ymaps.ts](../app/src/lib/ymaps.ts) и [ymaps.test.ts](../app/src/lib/ymaps.test.ts) | Загрузчик Яндекс Карт JS API 2.1 с таймаутом 8 сек, кешированием и 5 автотестами |
| [app/src/lib/storefront.test.ts](../app/src/lib/storefront.test.ts) | Регрессионный тест витрины: паритет `DICT.ru/sah`, запрет `DEV_TOKENS` и сырых цветов, проверка `@layer components` |
| [app/src/lib/errors.ts](../app/src/lib/errors.ts) и [errors.test.ts](../app/src/lib/errors.test.ts) | Санитайзер ошибок: переводит HTTP-сбои (`409`, `403`, сетевые) в понятный жителю текст без техтерминов |
| [app/src/lib/phone.ts](../app/src/lib/phone.ts) и [phone.test.ts](../app/src/lib/phone.test.ts) | Нормализация и форматирование российских номеров `+7XXXXXXXXXX` |
| [app/src/lib/voting-dates.ts](../app/src/lib/voting-dates.ts) | Форматирование дат голосований по `Asia/Yakutsk` |
| [app/src/lib/utils.ts](../app/src/lib/utils.ts) | Хелпер `cn` и кросс-браузерный `copyTextToClipboard` |

### 4.4. API-слой бэкенда (`layer:backend-api` — 5 файлов)
| Файл | Назначение |
|---|---|
| [backend/app/main.py](../backend/app/main.py) | Точка входа FastAPI: `ProxyHeadersMiddleware`, lifespan (миграции + сидер), CORS, `/uploads`, роутеры, `/health` |
| [backend/app/routers/__init__.py](../backend/app/routers/__init__.py) | Инициализация пакета маршрутизаторов (`auth`, `public`, `moderator`) |
| [backend/app/routers/auth.py](../backend/app/routers/auth.py) | Роутер `/api/auth` (**9 операций**): SMS-код, Mock ЕСИА OAuth2, вход модератора, `/me`, `PATCH /me/district` |
| [backend/app/routers/public.py](../backend/app/routers/public.py) | Публичный роутер `/api` (**14 операций**): округа, идеи с фото, поддержка, комментарии, голосование с квитанцией `YKT-*`, `mark-seen`, итоги, рейтинг, `/cabinet` |
| [backend/app/routers/moderator.py](../backend/app/routers/moderator.py) | Роутер `/api/moderator` (**20 операций**): идеи/слияние, комментарии, опросы (защита `#1`), протоколы JSON/CSV, поиск/трассировка квитанции без `option_id`, пользователи, аналитика, `ai-settings`, `bench/cleanup` |

### 4.5. Сервисный слой и ИИ-модерация (`layer:backend-services` — 6 файлов)
| Файл | Назначение |
|---|---|
| [backend/app/auth_adapter.py](../backend/app/auth_adapter.py) | `AuthAdapter`: SMS-демо и Mock ЕСИА OAuth2 с обезличенным `esia_oid` без СНИЛС |
| [backend/app/security.py](../backend/app/security.py) | 152-ФЗ и JWT: `generate_receipt_code`, нормализация/маскирование телефонов и `esia_oid`, `ensure_user_not_blocked`, хеш IP, очистка EXIF |
| [backend/app/rate_limit.py](../backend/app/rate_limit.py) | Ограничитель частоты запросов (Redis + автоматический in-memory fallback) |
| [backend/app/points.py](../backend/app/points.py) | Движок баллов (`+10/+2/+25/+50`), идемпотентность и суточный лимит `50/сут` (`Asia/Yakutsk`) |
| [backend/app/moderation.py](../backend/app/moderation.py) | 3 слоя автопроверки: правила + Haversine 300 м + `pg_trgm`, ONNX `ruBERT` (`4.19 мс` ср.) / `NSFW`, чтение `get_ai_local_only` |
| [backend/app/llm_adapter.py](../backend/app/llm_adapter.py) | Адаптер Слоя 3: поддержка `local_only=True` без внешних запросов, `DeepSeek` / `Ollama` + мгновенный `local-fallback` |

### 4.6. Слой данных и миграций (`layer:backend-data` — 11 файлов)
| Файл | Назначение |
|---|---|
| [backend/app/db.py](../backend/app/db.py) и [backend/alembic/env.py](../backend/alembic/env.py) | Async SQLAlchemy 2.0, фабрика сессий и Alembic с фиксом Windows `C%3A` |
| [backend/alembic/versions/0001_initial.py](../backend/alembic/versions/0001_initial.py) | Миграция 0001: 11 базовых таблиц, внешние ключи, гео-индекс и `UNIQUE`-индексы антинакрутки |
| [backend/alembic/versions/0002_user_blocking_and_idea_decisions.py](../backend/alembic/versions/0002_user_blocking_and_idea_decisions.py) | Миграция 0002: `alembic_version` `VARCHAR(64)`, поля блокировки в `users`, `decision_at` и `author_seen_at` в `ideas` |
| [backend/alembic/versions/0003_receipts_district_and_ai_settings.py](../backend/alembic/versions/0003_receipts_district_and_ai_settings.py) | Обратимая миграция 0003: таблица `system_settings` (`ai_local_only='true'`), `district_id` в `users`/`votes`, `votes.receipt_code` с backfill |
| [backend/app/models.py](../backend/app/models.py) | ORM-модели **12 таблиц** (`District`, `User`, `Idea`, `IdeaPhoto`, `IdeaSupport`, `Comment`, `Survey`, `SurveyOption`, `Vote`, `VoteAuditAttempt`, `PointEvent`, `SystemSetting`) |
| [backend/app/schemas.py](../backend/app/schemas.py) | Pydantic v2 схемы всех 44 операций REST API |
| [backend/app/seed.py](../backend/app/seed.py) | Идемпотентный сидер: 15 округов Якутска, опрос `#1`, инициативы, профили, `sync_postgres_sequences` |
| Корневые JSON-фикстуры | [data_Yakutsk.json](../data_Yakutsk.json), [example_init_Yakutsk.json](../example_init_Yakutsk.json), [example_survey_Yakutsk.json](../example_survey_Yakutsk.json) |

### 4.7. Тестовый слой (`layer:backend-tests` — 4 файла, 30 тестов Pytest)
| Файл | Назначение |
|---|---|
| [backend/tests/conftest.py](../backend/tests/conftest.py) | Фикстуры Pytest для async FastAPI с изолированной SQLite БД и `HTTPX AsyncClient` |
| [backend/tests/test_critical.py](../backend/tests/test_critical.py) | 21 базовый и security-тест (`SC-001…SC-008`, ONNX NHWC, proxy headers, `asyncpg`, `DEEPSEEK_*`, RBAC/CORS/Nginx) |
| [backend/tests/test_users_and_decisions.py](../backend/tests/test_users_and_decisions.py) | 4 теста Spec 003: список/блокировка пользователей (152-ФЗ, сохранение истории) и 4 события уведомлений о решениях |
| [backend/tests/test_transparency_and_qa.py](../backend/tests/test_transparency_and_qa.py) | 5 тестов Spec 004: миграция `0003`, квитанции и трассировка, протокол CSV/JSON, аналитика + тумблер `local_only`, гонка 10 голосов + `bench/cleanup` |

### 4.8. Инфраструктура, бенчмарк и документация (`layer:infra-config` — 32 файла, `layer:specs-docs` — 31 документ)
- Инфраструктура: [docker-compose.yml](../docker-compose.yml), [scripts/deploy-vps.sh](../scripts/deploy-vps.sh), [scripts/load_and_antifraud_bench.py](../scripts/load_and_antifraud_bench.py), [nginx/nginx.conf](../nginx/nginx.conf), [nginx/https.conf.example](../nginx/https.conf.example), [backend/Dockerfile](../backend/Dockerfile), [app/Dockerfile](../app/Dockerfile), [app/next.config.mjs](../app/next.config.mjs), [.env.example](../.env.example).
- Документация и схемы: [README.md](../README.md), [docs/VOTE_TRACE.md](VOTE_TRACE.md), [docs/TEST_MATRIX.md](TEST_MATRIX.md), [docs/diagrams/db-schema.excalidraw](diagrams/db-schema.excalidraw), [docs/diagrams/backend-roadmap.excalidraw](diagrams/backend-roadmap.excalidraw) и комплекты спецификаций `specs/001-*` … `specs/004-*`.

---

## 5. На что обратить внимание при проверке (Hotspots)

Файлы с наибольшей связностью в графе знаний, которые несут ключевую бизнес-логику:

1. **[app/src/lib/api.ts](../app/src/lib/api.ts)** *(108 связей · самый высокий degree в графе)* — единый типизированный мост между всеми 13 страницами/компонентами Next.js и 44 операциями FastAPI.
2. **[backend/app/schemas.py](../backend/app/schemas.py)** *(107 связей)* — все контракты Pydantic v2 для опросов, квитанций `YKT-*`, протоколов, аналитики, пользователей и настроек локального ИИ.
3. **[backend/app/routers/moderator.py](../backend/app/routers/moderator.py)** *(66 связей · 20 эндпоинтов)* — серверная логика 6 вкладок `/moderator`: модерация идей, защита `#1` (`403`), протоколы JSON/CSV, трассировка квитанции без `option_id`, управление пользователями, аналитика, `ai-settings` и `bench/cleanup`.
4. **[backend/tests/test_critical.py](../backend/tests/test_critical.py)** *(61 связь · 21 тест)* + **[test_transparency_and_qa.py](../backend/tests/test_transparency_and_qa.py)** + **[test_users_and_decisions.py](../backend/tests/test_users_and_decisions.py)** — суммарно 30 автотестов Pytest.
5. **[backend/app/routers/public.py](../backend/app/routers/public.py)** *(59 связей)* — загрузка фото, 3-слойная ИИ-модерация, генерация квитанции `YKT-XX-XXXXXX`, `UNIQUE`-защита (`409` + аудит), баллы и `mark-seen`.
6. **[backend/app/models.py](../backend/app/models.py)** *(42 связи)* — 12 таблиц БД, включая `votes.receipt_code`, `district_id`, `is_blocked`, `decision_at` и `system_settings`.
7. **[backend/app/security.py](../backend/app/security.py)** *(35 связей)* — 152-ФЗ: нормализация и маскирование телефонов/`esia_oid`, `generate_receipt_code`, хеширование IP, `ensure_user_not_blocked` и удаление EXIF.
8. **[backend/app/routers/auth.py](../backend/app/routers/auth.py)** *(34 связи)* и **[app/src/lib/i18n.ts](../app/src/lib/i18n.ts)** *(34 связи)* — вход SMS / ЕСИА без СНИЛС, привязка округа `PATCH /me/district` и полный двуязычный словарь `RU / Саха тыла`.
