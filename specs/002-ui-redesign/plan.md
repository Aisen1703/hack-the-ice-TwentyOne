# Implementation Plan: Альтернативный редизайн интерфейса портала «Якутск Решает»

**Branch**: `002-ui-redesign` (git: `Vladimir2400/ui-redesign-spec`, база `origin/main` @ `d305f47`) | **Date**: 2026-12-01 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/002-ui-redesign/spec.md` (Clarified 2026-12-01: Q1 = лёгкое выравнивание `/moderator`, Q2 = на базе Figma `Foundations` + `MVP`, Q3 = общий чеклист + голосование команды)

**Note**: This template is filled in by the `/speckit.plan` command; its definition describes the execution workflow.

## Summary

Довести 8 экранов жителя до уровня готового городского сервиса по макету Figma (`MVP / Голос горожанина – / Light`, `Web / Предложить идею`, `Foundations / UI Kit`, `Орнаменты`) и выровнять `/moderator` (шапка, палитра, понятные подписи проверок, без смены компоновки). Подход Ponytail `full`: **только фронтенд `app/src/**`**, 0 изменений API/бэкенда, **0 новых npm-зависимостей**. Дизайн-система — токены и классы `.yak-*` в `globals.css` строго внутри `@layer components`; 4 новых маленьких переиспользуемых компонента появляются только там, где один и тот же UI нужен на 2+ экранах (опрос №1 на главной и в `/votes`, карта на главной и в `/map`, бейдж статуса, блок состояния). Все видимые строки экранов жителя уходят в `i18n.ts` (RU/SA), dev-метки (`Mock ЕСИА OAuth2`, `esia_oid`, `pg_trgm`, `ruBERT`, `DeepSeek`, `NSFW ONNX`, `БД`, `UNIQUE constraint`, сырые координаты, `TwentyOne`) заменяются продуктовыми формулировками; чистоту витрины стережёт новый тест.

## Technical Context

**Language/Version**: TypeScript 5.8, React 19.1, Next.js 15.3 (App Router, клиентские страницы)

**Primary Dependencies**: Tailwind CSS v4.1 (`@tailwindcss/postcss`, `@theme`, `@layer`), `lucide-react` (иконки), `@base-ui/react` + house-компоненты `components/ui/{dialog,sheet,tooltip,button}` (shadcn), `next/font` Manrope. Новых зависимостей нет.

**Storage**: N/A для фичи (бэкенд FastAPI + PostgreSQL без изменений); на клиенте — существующие `localStorage`-ключи (язык, a11y, черновик идеи, токен) без изменений формата.

**Testing**: `npm run typecheck` (`tsc --noEmit`), `npm run build`; модульные `node:assert`-скрипты `app/src/lib/{phone,errors}.test.ts` + новый `app/src/lib/storefront.test.ts`. Запуск: `npx --yes tsx <file>` (проверено: чистый `node` их не запускает — импорты без расширения, `ERR_MODULE_NOT_FOUND`; `tsx` в `package.json` не добавляем). Визуальная проверка — браузер на 360 / 768 / 1440 px.

**Target Platform**: современные мобильные и десктопные браузеры (Chrome/Яндекс/Safari/Firefox), от 360 px до 1440 px.

**Project Type**: web application (`app/` фронтенд + `backend/` API + `nginx/`); фича затрагивает только `app/src/**` и `app/public/images/`.

**Performance Goals**: SC-007 — содержимое или оформленное состояние загрузки ≤ 1 с после перехода; главная грузит 4 запроса параллельно (`Promise.allSettled`), каждый блок деградирует независимо.

**Constraints**: 0 изменений контрактов `/api/**`; 0 новых npm-пакетов; все кастомные классы — в `@layer components`; базовый текст 18 px, интерактивные зоны ≥ 48×48 px; RU/SA без перезагрузки; рабочий `main` не трогается до голосования команды (FR-001, SC-008).

**Scale/Scope**: 8 экранов жителя + `IdeaDetailDialog` + лёгкое выравнивание `/moderator`; ~20 файлов `app/src/**`, ~155 захардкоженных RU-строк → ключи `i18n.ts`; демо-данные: 15 округов, защищённый опрос №1, 10–15 инициатив.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| # | Гейт (Конституция v1.0.0 + инварианты 001) | Как соблюдаем | До | После дизайна |
|---|---|---|---|---|
| G1 | **0 поломок API-контрактов FastAPI** | `app/src/lib/api.ts` (типы и функции) не меняется; главная собирается из существующих `fetchSurveys`, `fetchIdeas`, `fetchResults`, `fetchLeaderboard`, `fetchIdeasMap`, `castVote`; `backend/`, `nginx/` вне охвата | ✅ | ✅ |
| G2 | **152-ФЗ / `AuthAdapter` 100%**: телефон с маской `+7` (`PhoneInput`, `phone.ts`) + имитация ЕСИА без СНИЛС, без email+пароля, отдельный вход модератора | Меняются только подписи и раскладка `login/page.tsx`; вызовы `smsRequest`/`smsVerify`/`esiaAuthorize`/`esiaCallback`/`moderatorLogin` и `backend/app/auth_adapter.py` не трогаем; демо-вход вторым профилем Госуслуг сохраняется как пометка «Демо-режим» | ✅ | ✅ |
| G3 | **Принцип I — человекопонятные ошибки** | Все `catch` продолжают идти через `formatUserError(err, lang, context)` (`errors.ts`), включая новые блоки главной; новый `StateNotice` показывает только его вывод; `storefront.test.ts` запрещает тех-токены в словаре | ✅ | ✅ |
| G4 | **Принцип III — RU / Саха тыла** | Все новые и перенесённые строки — ключи `DICT.ru` + `DICT.sah` в `i18n.ts`; паритет ключей проверяет `tsc` (`DictKey = keyof typeof DICT.ru`) и тест | ⚠️ сейчас ~155 RU-only строк | ✅ после T-задач i18n |
| G5 | **ГОСТ Р 52872-2019**: масштаб 100/125/150 %, 3 схемы (чёрно-белая, жёлтая на чёрном, **синяя на голубом**), скрытие изображений, 18 px / 48×48, фокус | `AccessibilityProvider` (атрибуты `data-accessibility`, `data-color-scheme`, `data-hide-images`, `font-size` на `<html>`) не меняется; явные a11y-overrides в `globals.css` переписываются под новые токены; орнамент помечен `data-decorative-media="true"`, герб `data-keep-visible="true"` | ✅ | ✅ |
| G6 | **Защита опроса №1** | Бейдж «Защищённый опрос №1» и отказ модератору — тексты через `formatUserError`; бэкенд-защита (`403`) не трогается | ✅ | ✅ |
| G7 | **«1 опрос = 1 голос», дубли в радиусе 300 м, рейтинг `+10/+2/+25/+50`, лимит 50/сут** | Логика только на сервере; UI показывает формулу на `/rating` и `/profile` из ключей `i18n.ts`; повторный голос → вежливое сообщение | ✅ | ✅ |
| G8 | **Принцип IV — Ponytail + проверка** | 0 зависимостей, 4 компонента только для реального переиспользования, `typecheck` + `build` + 3 теста перед коммитом | ✅ | ✅ |

**Итог гейта**: PASS. Единственный ⚠️ (G4) — существующий долг кода, который эта фича закрывает; нарушений, требующих Complexity Tracking, нет.

## Project Structure

### Documentation (this feature)

```text
specs/002-ui-redesign/
├── spec.md              # /speckit.specify + /speckit.clarify (заморожена, 16/16)
├── checklists/
│   └── requirements.md  # Spec Quality Checklist 16/16
├── research.md          # Phase 0: сверка с Figma + технические решения R1–R8
├── plan.md              # Этот файл (/speckit.plan)
└── tasks.md             # Phase 2 (/speckit.tasks)
```

`data-model.md` и `contracts/` **не создаются**: новых сущностей и интерфейсов нет (сущности и API — из `specs/001-golos-gorozhanina/{data-model.md,contracts/api.md}` без изменений). `quickstart.md` не дублируем: сценарии проверки — в разделе [Верификация](#верификация-и-приёмка) ниже.

### Source Code (repository root)

```text
app/
├── public/images/
│   └── ornament-yakut.svg            # НОВЫЙ: SVG-тайл орнамента из Figma «Орнаменты»
└── src/
    ├── app/
    │   ├── globals.css               # токены @theme, .yak-* в @layer components, a11y-overrides, чистка мёртвого CSS
    │   ├── layout.tsx                # metadata без изменений смысла (проверка), <html lang> по языку
    │   ├── page.tsx                  # без изменений (рендерит HomeClient)
    │   ├── login/page.tsx            # продуктовые подписи, «Демо-режим», i18n
    │   ├── propose/page.tsx          # баннер «Есть идея?», без полей широта/долгота, i18n
    │   ├── votes/page.tsx            # SurveyCard, StatusBadge, StateNotice, ?category=, i18n
    │   ├── map/page.tsx              # DistrictMap, легенда, без сырых координат, i18n
    │   ├── results/page.tsx          # шкалы, «Было / Стало», StateNotice, i18n
    │   ├── rating/page.tsx           # формула баллов, позиция жителя, i18n
    │   ├── profile/page.tsx          # без «ЕСИА OID», пустые состояния, i18n
    │   └── moderator/page.tsx        # P3: только подписи проверок + токены (компоновка та же)
    ├── components/
    │   ├── HomeClient.tsx            # 8 смысловых блоков главной
    │   ├── SiteHeader.tsx            # шапка + мобильное меню (ui/sheet)
    │   ├── SiteFooter.tsx            # тёмно-синий футер, 4 колонки
    │   ├── PageShell.tsx             # фон/ленты орнамента (минимально)
    │   ├── IdeaVoteCard.tsx          # карточка инициативы (2×2 на главной, лента)
    │   ├── IdeaDetailDialog.tsx      # без сырых координат, выделенный ответ ОА, i18n
    │   ├── SurveyCard.tsx            # НОВЫЙ: опрос + шкалы + голос (из votes/page.tsx; главная и /votes)
    │   ├── DistrictMap.tsx           # НОВЫЙ: SVG-карта 15 округов + резервная сетка (из map/page.tsx; главная и /map)
    │   ├── StatusBadge.tsx           # НОВЫЙ: единый бейдж статуса (сейчас дублируется в IdeaVoteCard и votes)
    │   ├── StateNotice.tsx           # НОВЫЙ: пусто / ошибка + «Повторить» / успех (FR-006)
    │   └── accessibility/AccessibilityPanel.tsx  # стили под токены (логика без изменений)
    └── lib/
        ├── i18n.ts                   # +ключи RU/SA (главная, футер, состояния, экраны, подписи проверок)
        └── storefront.test.ts        # НОВЫЙ: тест чистоты витрины
```

**Structure Decision**: Web application; работа только в `app/src/**` + один ассет в `app/public/images/`. Структура слоёв (`app/` страницы → `components/` → `lib/` + `providers/`) сохраняется. Удаляются мёртвые `components/icons/CrowdIcons.tsx` и `components/icons/SphereArtwork.tsx` (0 импортов) и неиспользуемый CSS `crowd.mos.ru` (`.mos-topbar-bg`, `.sphere-*`, `.no-scrollbar`, `.archive-staggered-item`, токены `--color-mos-*`, `--base-*`) — после повторной проверки `git grep` в T004.

## Phase 0: Research

См. [research.md](./research.md): источники (13 скриншотов Figma и прода), зафиксированные визуальные ориентиры (палитра ОА г. Якутска, типографика Manrope 18 px base, сетка 8pt, радиусы 4/8/12/16/24/pill, 2 уровня теней, орнамент, 9 блоков главной, экран «Предложить идею») и решения R1–R8. Провизорные HEX (`navy`, `success`, `warning`, `danger`) сверяются в Figma Inspect в T002.

## Phase 1: Design

### 1. Дизайн-система и CSS-дисциплина Tailwind v4

Правило (урок хотфикса `d305f47`: unlayered `.yak-field { padding }` перебивал утилиту `pl-11`): **в Tailwind v4 любой стиль вне `@layer` побеждает все утилиты**. Поэтому:

```text
globals.css
├── @import "tailwindcss" / tw-animate-css / shadcn       (как сейчас)
├── @theme inline { --color-yak-*, --radius-*, --shadow-yak-*, --font-* }   токены → утилиты bg-yak-primary, text-yak-text …
├── :root { --background, --primary … }                    shadcn-переменные → значения токенов (1 место, без дублей строк 267–268)
├── @layer base       { html/body: 18px base, фон --yak-bg, :focus-visible }
├── @layer components { .yak-container .yak-card .yak-button(+--primary/--secondary/--ghost) .yak-field
│                        .yak-badge .yak-chip .yak-section-title .yak-hero .yak-ornament(-band)
│                        .yak-skeleton .yak-demo .yak-access-panel … }   ВСЕ кастомные классы — только здесь
└── a11y-overrides (вне слоёв, осознанно, с !important как сейчас):
      html[data-accessibility=true] …   — пол 18 px для meta-текста, 48 px, подчёркнутые ссылки, видимый фокус
      html[data-color-scheme=mono|yellow|blue] …  — переопределяют и --yak-* токены, и фоновые картинки
      html[data-hide-images=true] img:not([data-keep-visible=true]), [data-decorative-media=true], .yak-ornament { display:none }
```

- Компонентные классы задают только «тело» (цвет, радиус, рамка, min-height 48 px); отступы/ширина на месте — утилитами (`pl-11`, `p-6`, `w-full`), и они гарантированно побеждают, потому что слой `utilities` идёт после `components`.
- Атрибуты a11y — **реальные из `AccessibilityProvider`**: `data-accessibility`, `data-color-scheme`, `data-hide-images` + inline `font-size` на `<html>` (в задаче владельца они названы условно `data-a11y-theme` / `data-a11y-hide-images` / `data-a11y-font`; переименование не делаем — лишний риск без пользы).
- Произвольные значения `bg-[#0052CC]`, `text-[#4B5563]` и т. п. в изменяемых файлах заменяются токенами (`bg-yak-primary`, `text-yak-text-2`), иначе синяя/жёлтая a11y-схема их не перекрасит.

### 2. Переиспользуемые компоненты (минимальный набор)

| Компонент | Откуда | Где используется | Почему не инлайн |
|---|---|---|---|
| `SurveyCard` | вынести обработчик голоса (~строки 105–150) и JSX опроса (~295–425) из `votes/page.tsx` | главная (опрос №1 + «Итоги и решения»), `/votes` | один и тот же голос + шкалы на 2 экранах; логика голоса (`castVote`, `formatUserError`, `refreshUser`) не дублируется |
| `DistrictMap` | вынести SVG-проекцию и сетку 15 округов из `map/page.tsx` | главная (превью), `/map` | 2 экрана; Яндекс-карта остаётся опциональной только на `/map` |
| `StatusBadge` | `STATUS_STYLE` из `IdeaVoteCard.tsx` + дубль в `votes/page.tsx:316` | лента, главная, карта, кабинет, модератор | сейчас продублировано |
| `StateNotice` | новое | все 8 экранов: пусто / ошибка + «Повторить» / успех | FR-006 × 8 экранов |

Загрузка — CSS-класс `.yak-skeleton` с фиксированной высотой блоков (без скачков макета), не компонент. Орнамент — CSS-класс `.yak-ornament` на `<div aria-hidden data-decorative-media="true">`, не компонент.

### 3. Главная (`HomeClient.tsx`) — данные без новых эндпоинтов

| Блок | Источник | Пустое / ошибка |
|---|---|---|
| Герой + орнамент | `i18n` | — |
| Опрос №1 + «Итоги и решения» (2 колонки → 1 на 360 px) | `fetchSurveys()` → `is_protected`/`id === 1`; `castVote` через `SurveyCard`; не вошёл → `/login?next=/` | `StateNotice` + «Повторить» |
| 4 популярные инициативы 2×2 | `fetchIdeas()` → опубликованные, сорт. по `support_count` desc, `slice(0, 4)` | «Предложите первую идею» |
| 4 счётчика «Вместе меняем Якутск» | инициативы = `ideas.length`, голоса = Σ `total_votes` (`fetchSurveys`), реализовано = `fetchResults()` c `implementation_status === "completed"`, участники = `fetchLeaderboard(undefined, 1000).length` | 0 выглядит штатно |
| 6 сфер 3×2 | `CATEGORIES` (`i18n.ts`, уже с картинками) → `/votes?category=<code>` (в `/votes` добавить чтение `?category=`) | — |
| Карта (превью) | `fetchIdeasMap()` → `DistrictMap` → клик `/map` | резервная сетка 15 округов |
| Шаги `01 / 02 / 03` | `i18n` → `/propose`, `/votes`, `/results` | — |
| Футер | `SiteFooter` | — |

`shortcut:` счётчик «участники» = строки рейтинга (жители с баллами), без отдельного эндпоинта; при появлении `/api/stats` — заменить.

### 4. Шапка и навигация (FR-011)

- ≥ 1024 px: герб + «ЯКУТСК РЕШАЕТ» / «Окружная администрация г. Якутска», навигация (Инициативы, Карта, Итоги, Рейтинг), справа «Для слабовидящих», RU/SA, «Предложить идею», «Войти»/кабинет.
- < 1024 px: герб + бренд, RU/SA, кнопка «Меню» (48×48) → `components/ui/sheet` со всеми разделами, «Профиль», «Модератор», «Для слабовидящих» — любой раздел за 2 нажатия; переключатели языка и a11y всегда видимы. Ссылка «Модератор» из основной навигации переезжает в футер и в меню (служебный вход).

### 5. Инвентаризация dev-меток на очистку (FR-008)

Найдено `git grep` по `app/src/**` на `d305f47`. Замена — ключи `i18n.ts` (RU / SA).

| # | Файл:строка | Сейчас на экране | Станет (RU) |
|---|---|---|---|
| D1 | `app/login/page.tsx:169` | «…через Госуслуги (Mock ЕСИА OAuth2 без СНИЛС).» | «Войдите по номеру телефона или через Госуслуги. СНИЛС не нужен.» |
| D2 | `app/login/page.tsx:293–296` | «**Mock ЕСИА OAuth2 (152-ФЗ):** СНИЛС не запрашивается. В БД сохраняется … `esia_oid` (`urn:esia:sbj_id`) и номер телефона.» | «Мы не запрашиваем СНИЛС. Сохраняются только подтверждённый номер телефона и обезличенный идентификатор Госуслуг (152-ФЗ).» |
| D3 | `app/login/page.tsx:320` | `{masked_phone} · esia_oid` в карточке профиля | `{masked_phone}` + описание профиля |
| D4 | `app/login/page.tsx:334` | «Ручной вход по esia_oid + телефону (для проверки антинакрутки со 2-го телефона)» | пометка **«Демо-режим»**: «Вход вторым профилем Госуслуг — проверка защиты от повторного голоса» |
| D5 | `app/login/page.tsx:343, 363` | placeholder `urn:esia:sbj_id:1000001001`, кнопка «Войти с указанным esia_oid» | «Номер профиля Госуслуг (демо), например 1000001001» (префикс `urn:esia:sbj_id:` добавляет код), «Войти через Госуслуги» |
| D6 | `app/login/page.tsx:380, 408`; `app/moderator/page.tsx:385` | «Быстрый демо-вход модератора (admin / yakutsk2026)», placeholder `yakutsk2026` | `.yak-demo` «Демо-режим · логин admin, пароль yakutsk2026» + кнопка «Войти как модератор (демо)»; placeholder «Пароль» |
| D7 | `app/moderator/page.tsx:375` | «…управлению опросами и аудиту БД.» | «…управлению опросами и журналу голосований.» |
| D8 | `app/profile/page.tsx:77–80` | «ЕСИА OID: `{masked_esia_oid}`» | бейдж «Подтверждено через Госуслуги» (без идентификатора) |
| D9 | `app/map/page.tsx:406` | «**Координаты:** 62.03390, 129.73310» | округ + «Отмечено на карте» |
| D10 | `components/IdeaDetailDialog.tsx:289` | «Координаты: {lat}, {lon}» | округ + ссылка «Показать на карте» (`/map`) |
| D11 | `app/propose/page.tsx:525, 535` | поля «Широта (latitude)», «Долгота (longitude)» | убрать поля; строка «Точка: центр округа / отмечена на карте» + «Вернуть центр округа» (состояние `latitude/longitude` и отправка не меняются) |
| D12 | `app/propose/page.tsx:608` | «Отправка и проверка ИИ...» | «Отправляем идею…» |
| D13 | `components/SiteFooter.tsx:12` | «TwentyOne · 15 округов · RU / Саха тыла» | колонки футера; © «Окружная администрация г. Якутска», «Портал соответствует 152-ФЗ» |
| D14 | `lib/i18n.ts:110–115` (+ SA) | эмодзи «⚡ 🛡 👁» в заголовках, «геометкой», «ЕСИА без СНИЛС» | иконки `lucide-react`; «точкой на карте»; «телефон или Госуслуги, без СНИЛС» |
| D15 | `app/rating/page.tsx:131` | бейдж «SMS» | «Телефон» (и «Госуслуги» для подтверждённых) |
| D16 | `app/moderator/page.tsx:474, 459–469` | вкладки «Очередь модерации», «Опросы и статусы», «Комментарии и жалобы», «Аудит БД и Антинакрутка» | «Инициативы», «Опросы и решения», «Комментарии», «Аудит» (как в спецификации; счётчики сохраняются) |
| D17 | `app/moderator/page.tsx:564–565` | «NSFW: N% ⚠ ФЛАГ / OK» | «Проверка фото: требует внимания / без замечаний» |
| D18 | `app/moderator/page.tsx:576, 582, 598, 623` | «Карточка 3 слоёв ИИ-модерации», «Слой 1 · Правила + Дубли», «Слой 2 · ruBERT + NSFW ONNX», «Слой 3 · DeepSeek (fallback)» | «Автоматическая проверка», «Правила и похожие идеи», «Тональность и проверка фото», «Подсказка помощника» |
| D19 | `app/moderator/page.tsx:591, 601, 609, 616` | «Дублей (pg_trgm / 300 м)», «Токсичность (ruBERT)», «NSFW фото (N шт.)», «ФЛАГ/Чисто» | «Похожие идеи (текст и 300 м)», «Тональность», «Проверка фото (N шт.)», «Требует внимания / Без замечаний» |
| D20 | `app/moderator/page.tsx:641, 649, 664, 757` | «Категория ИИ», «Резюме ИИ», «Найдены возможные дубли (pg_trgm + Haversine 300 м)», «Черновик опроса ИИ (RU + Саха тыла)» | «Предложенная сфера», «Краткое резюме», «Похожие идеи рядом (до 300 м)», «Черновик опроса от помощника (RU + Саха тыла)» |
| D21 | `app/moderator/page.tsx:1131, 1145` | «…скрытых фильтром ruBERT», «ruBERT токсичность: N%» | «…скрытых автоматической проверкой», «Тональность: N%» |
| D22 | `app/moderator/page.tsx:1181, 1221` | «Опрос для аудита БД:», «Уникальных в БД (UNIQUE constraint)» | «Опрос:», «Уникальных участников» |

Не трогаем (Конституция I разрешает): маскированные идентификаторы и причины `duplicate_phone`/`duplicate_esia_oid` **внутри таблицы «Аудит»** модератора; идентификаторы в коде (`p.esia_oid` как `key`, переменные `latitude`).

### 6. Карта изменений по файлам

| Файл | Изменение | US / FR |
|---|---|---|
| `app/src/app/globals.css` | токены `@theme` (`--color-yak-*`, `--shadow-yak-*`); все `.yak-*` в `@layer components`; удалить дубль `:root`/`body` (стр. 267–268) и мёртвый CSS `crowd.mos.ru`; a11y-overrides под токены + `.yak-ornament` в `data-hide-images` | FR-005, FR-013 |
| `app/public/images/ornament-yakut.svg` | новый ассет из Figma | FR-003, FR-004 |
| `app/src/components/SiteHeader.tsx` | бренд-блок, адаптивная шапка, мобильное меню `ui/sheet`, CTA «Предложить идею» | FR-011 |
| `app/src/components/SiteFooter.tsx` | тёмно-синий футер, 4 колонки, без `TwentyOne` | FR-004, FR-008 |
| `app/src/components/PageShell.tsx` | фон `--yak-bg`, лента орнамента под шапкой | FR-005 |
| `app/src/components/HomeClient.tsx` | 8 блоков главной (§3) | US1, FR-004 |
| `app/src/components/{SurveyCard,DistrictMap,StatusBadge,StateNotice}.tsx` | новые (§2) | FR-006, FR-007 |
| `app/src/components/IdeaVoteCard.tsx` | вид карточки по Figma, `StatusBadge` | FR-007 |
| `app/src/components/IdeaDetailDialog.tsx` | D10, ответ ОА выделен, i18n (14 строк) | US3, FR-008 |
| `app/src/app/login/page.tsx` | D1–D6, i18n (29 строк), «Вы уже вошли» | US2, FR-009 |
| `app/src/app/propose/page.tsx` | баннер «Есть идея?» + 4 преимущества, D11–D12, ошибки у полей, i18n (38 строк) | US2 |
| `app/src/app/votes/page.tsx` | `SurveyCard`, `StatusBadge`, `StateNotice` (вместо «записей не найдено» и `.catch(() => {})`), `?category=`, i18n (15 строк) | US2, US3 |
| `app/src/app/map/page.tsx` | `DistrictMap`, легенда статусов, D9, i18n (30 строк) | US3 |
| `app/src/app/results/page.tsx` | шкалы, даты по Якутску (`voting-dates.ts`), «Было / Стало» с заглушкой, i18n (7 строк) | US3 |
| `app/src/app/rating/page.tsx` | формула `+10 / +2 / +25 / +50`, лимит 50/сут, позиция жителя, таблица → карточки на 360 px, D15, i18n (12 строк) | US3 |
| `app/src/app/profile/page.tsx` | D8, пустые состояния с действием, причина отклонения, i18n (24 строки) | US3 |
| `app/src/app/moderator/page.tsx` | P3: D7, D16–D22, токены вместо `#hex`, `StatusBadge`; **компоновка вкладок и действий не меняется** | US5, FR-002 |
| `app/src/components/accessibility/AccessibilityPanel.tsx` | стили под токены | FR-013 |
| `app/src/lib/i18n.ts` | ключи RU+SA: `home*`, `footer*`, `state*`, `demo*`, `login*`, `propose*`, `map*`, `results*`, `rating*`, `profile*`, `modCheck*`; правка D14 | FR-012 |
| `app/src/lib/storefront.test.ts` | новый тест (§Верификация) | FR-008, SC-006 |
| `app/src/components/icons/{CrowdIcons,SphereArtwork}.tsx` | удалить (0 импортов) | Ponytail |

Не меняются: `lib/api.ts`, `lib/errors.ts` (только используется), `lib/phone.ts`, `components/PhoneInput.tsx`, `providers/*`, `backend/**`, `nginx/**`.

### 7. Архитектура UI-слоя

```mermaid
flowchart TD
  Layout["layout.tsx: AppProvider + AccessibilityProvider"] --> Shell["PageShell"]
  Shell --> Header["SiteHeader + меню (ui/sheet)"]
  Shell --> Footer["SiteFooter (тёмно-синий)"]
  Shell --> Pages["8 экранов жителя + /moderator"]
  Pages --> Home["HomeClient: 8 блоков"]
  Home --> Survey["SurveyCard"]
  Home --> Card["IdeaVoteCard"]
  Home --> Map["DistrictMap"]
  Pages --> Badge["StatusBadge"]
  Pages --> Notice["StateNotice"]
  Pages --> Lib["lib: api.ts / errors.ts / i18n.ts"]
  CSS["globals.css: @theme + @layer components + a11y"] -.-> Shell
  Lib --> API["FastAPI /api/** (без изменений)"]
```

14 узлов.

## Верификация и приёмка

### Автоматические проверки (после последней правки, с реальным выводом — `verification-before-completion`)

```text
cd app
npm run typecheck                       # tsc --noEmit: 0 ошибок (в т.ч. паритет ключей DICT.ru / DICT.sah)
npm run build                           # next build: успешно, без новых предупреждений
npx --yes tsx src/lib/phone.test.ts     # маска +7 без регрессий
npx --yes tsx src/lib/errors.test.ts    # formatUserError без кодов и тех-терминов
npx --yes tsx src/lib/storefront.test.ts
```

`storefront.test.ts` (`node:assert`, `node:fs`, без зависимостей), пишется **первым и падает** на текущем коде (TDD):
1. Все значения `DICT.ru` и `DICT.sah` (+ `CATEGORIES`, `STATUS_LABELS`) не содержат: `Mock`, `OAuth`, `esia_oid`, `urn:esia`, `pg_trgm`, `Haversine`, `ruBERT`, `DeepSeek`, `ONNX`, `NSFW`, `EXIF`, `JWT`, `API`, `БД`, `UNIQUE`, `fallback`, `latitude`, `longitude`, `TwentyOne`, HTTP-коды.
2. Файлы экранов жителя (`app/{login,propose,votes,map,results,rating,profile}/page.tsx`, `components/{HomeClient,SiteHeader,SiteFooter,IdeaVoteCard,IdeaDetailDialog,SurveyCard,DistrictMap,StatusBadge,StateNotice}.tsx`) не содержат кириллических строк вне комментариев → весь видимый текст идёт через `i18n.ts` (гарантия RU/SA) и попадает под проверку п. 1.
3. Те же файлы не содержат токенов из п. 1 в строковых литералах (защита от латинских меток).

### Ручная визуальная проверка

Матрица на одних демо-данных (15 округов, опрос №1, 10–15 инициатив): **9 экранов** (главная, `/votes` + карточка идеи, `/propose`, `/map`, `/results`, `/rating`, `/login`, `/profile`, `/moderator`) × **360 / 768 / 1440 px** × **RU / SA** + режим для слабовидящих (150 %, 3 схемы, скрытие изображений) на 360 и 1440 px. Для каждого экрана: загрузка (throttling «Slow 4G»), пустой фильтр, ошибка (бэкенд выключен), успех. Сквозной сценарий SC-003: телефон → идея с фото → модерация (дубль 300 м, отказ удалить опрос №1) → голос → повтор из 2-й сессии отклонён → итоги и рейтинг, < 5 мин. Только клавиатура: главная, вход, подача, голос.

### Чеклист сравнения вариантов для команды (FR-015, Q3)

Оценка «альтернативный вариант» vs «макет дизайнеров (Figma)» на одних демо-данных; каждый участник ставит ✅ / ❌ по пунктам, затем голосование, итог фиксируется в PR.

| # | Критерий | Вариант A (реализация) | Вариант B (Figma) |
|---|---|---|---|
| 1 | Главная выглядит как готовый городской сервис (8 блоков заполнены, нет пустых зон) | ✅ 8 блоков с живыми данными, 4-й счётчик «15 округов Якутска» | |
| 2 | Айдентика ОА г. Якутска + орнамент уместны, не перегружают | ✅ герб, `#0052CC` + `#073B6B`, лента и узор `.yak-ornament` | |
| 3 | Как предложить идею и как проголосовать — понятно ≤ 10 с (SC-002) | ✅ CTA в шапке и герое, опрос №1 сразу под героем | |
| 4 | 4 состояния (загрузка / пусто / успех / ошибка) оформлены на всех экранах | ✅ `.yak-skeleton` + `StateNotice` без HTTP-кодов | |
| 5 | 360 / 768 / 1440 px без горизонтальной прокрутки и наложений | ✅ `0` переполнений на 9 экранах × 3 ширинах (CDP-проверка) | |
| 6 | RU / Саха тыла — 0 непереведённых фрагментов | ✅ `DICT.ru` = `DICT.sah` + `storefront.test.ts` green | |
| 7 | Режим для слабовидящих: 150 %, 3 схемы, скрытие изображений — вёрстка цела | ✅ `mono`/`yellow`/`blue`, `150%`, орнамент скрывается, герб виден | |
| 8 | На витрине 0 dev-меток и тех-терминов | ✅ проверено `storefront.test.ts` и визуально | |
| 9 | Сценарий SC-003 проходит < 5 мин без регрессий | ✅ телефон → голос №1 → повтор отклонён (`409`) → отказ №1 у модератора | |
| 10 | Панель модератора читаема, подписи проверок понятны | ✅ 4 вкладки в прежней компоновке, `modCheck*` из `i18n.ts` | |
| **Итог** | голоса команды: A ___ / B ___ → выбран ___ | (ожидает голосования команды) | (ожидает голосования команды) |

## Complexity Tracking

Нарушений Конституции нет — таблица не заполняется.
