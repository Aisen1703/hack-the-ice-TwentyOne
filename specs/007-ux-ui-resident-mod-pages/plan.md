# Implementation Plan: Spec Kit 007 — Плотная UX/UI-проработка `/login`, `/profile`, `/moderator`, `/ideas/[id]` и `/votes/[id]`

**Branch**: `Vladimir2400/feat-007-ux-ui-polish` | **Date**: 2026-12-03 | **Spec**: [spec.md](file:///C:/Users/PC/orca/workspaces/hack-the-ice-TwentyOne/feat-007-ux-ui-polish/specs/007-ux-ui-resident-mod-pages/spec.md)

## Summary

Фронтенд-задача без изменений в `backend/` и без новых npm-зависимостей: приводим 5 экранов, которые не рисовал дизайнер (`/login`, `/profile`, `/moderator`, `/ideas/[id]`, `/votes/[id]`), к единому уровню визуального языка финальной Sidebar-версии (Spec Kit 006) с опорой на UX/UI-стандарты `ui-ux-pro-max`, Конституцию проекта и ГОСТ Р 52872-2019 (60+).

## Architecture & UX/UI System Map

```mermaid
flowchart LR
  Tokens["globals.css (@layer components)<br/>.yak-demo, .yak-receipt-ticket,<br/>.yak-tabs-scroll, .yak-wave-ornament"]
  Dict["i18n.ts (RU + Саха тыла)<br/>новые ключи без техтерминов"]
  Shell["PageShell<br/>(AppSidebar + MobileBottomBar)"]

  Tokens --> Login["/login<br/>орнамент + 2-шаг SMS +<br/>ЕСИА-карточки + eye toggle"]
  Tokens --> Profile["/profile<br/>орнамент + 3 KPI +<br/>квитанция-чек YKT-*"]
  Tokens --> Mod["/moderator<br/>4 KPI + 6-tab bar +<br/>3-layer AI + scroll tables"]
  Tokens --> Direct["/ideas/[id] & /votes/[id]<br/>breadcrumbs + ритм карточки"]

  Dict --> Login
  Dict --> Profile
  Dict --> Mod
  Dict --> Direct
  Shell --> Login
  Shell --> Profile
  Shell --> Mod
  Shell --> Direct

  Login & Profile & Mod & Direct --> Gate["Checks: storefront.test + tsc +<br/>next build + CDP 1440px/1280px/360px"]
```

## Constitution & Invariant Check

| Правило | Проверка в Spec Kit 007 |
|---|---|
| **I. Human-Readable User Errors** | Все ошибки на `/login`, `/profile`, `/ideas/[id]`, `/votes/[id]` и действия модератора идут через `formatUserError(err, lang, context)`; 0 HTTP-кодов и техтерминов в UI жителя (`storefront.test.ts`). |
| **II. One Citizen — One Vote & 152-FZ** | Логика авторизации (SMS + Mock ЕСИА без СНИЛС) не меняется; на `/login` добавляется спокойный trust-footer «152-ФЗ · Без СНИЛС · 1 житель = 1 голос». |
| **III. Bilingual (RU/Саха) & ГОСТ 60+** | 100% новых строк в `I18N_SCREENS` — через `i18n.ts` с полноценными переводами на Саха (`ru.length >= 20` не может быть копией RU). Только `--yak-*` токены (0 raw Tailwind цветов), `data-decorative-media="true"` на `.yak-wave-ornament`, кнопки/поля `>= 48px`. |
| **IV. Simplicity & Verification (Ponytail)** | 0 изменений в `backend/`, 0 новых пакетов, 0 лишних обёрток; правятся ровно 7 существующих файлов + проверка `storefront.test.ts`, `tsc`, `next build` и живые CDP-скриншоты `1440px` / `1280px` / `360px`. |

## Concrete UX/UI Design Blueprint (file by file)

### 1. `app/src/app/globals.css` (строго внутри `@layer components`)
- **Спокойный `.yak-demo`** (FR-003): заменить кричащую жёлтую рамку (`--yak-warning` / `--yak-warning-bg` / `#7a3a06`) на спокойный институциональный блок портала:
  - `border: 1px solid var(--yak-border-blue); border-radius: 12px; background: var(--yak-primary-50); color: var(--yak-text);`
  - Автоматически корректно перекрашивается во всех 3 контрастных схемах ГОСТ (`mono`, `yellow`, `blue`).
- **`.yak-receipt-ticket`** (FR-002, FR-005): структурированная карточка официальной квитанции `YKT-*` с чёткой рамкой `var(--yak-border-blue)`, мягким фоном `var(--yak-surface)` и перфорированным/пунктирным разделителем (`border-dashed border-yak-border-blue`) между шапкой квитанции и метаданными опроса.
- **`.yak-tabs-scroll`** (FR-006): аккуратный горизонтально прокручиваемый контейнер для 6 вкладок модератора (`overflow-x: auto; scrollbar-width: thin; -webkit-overflow-scrolling: touch;`) без обрезания подписей и без вызова скролла всей страницы.
- **Строго не трогать**: `overflow-x: clip` на `html, body` и `.yak-wave-ornament` (`background-position: left top`) — фикс прилипания сайдбара из `955cf8e`.

### 2. `app/src/lib/i18n.ts` + `app/src/lib/storefront.test.ts`
- Добавить парные ключи `ru` и полноценные переводы `sah` (без DEV_TOKENS и без копирования RU-строк длиной `>= 20`):
  - **Вход (`/login` и форма модератора)**:
    - `loginStep1Label`, `loginStep2Label`, `loginSmsChangePhone`, `loginSmsResendCode`, `loginPasswordShowAria`, `loginPasswordHideAria`, `loginTrustFooter`, `loginEsiaSelectBtn`, `loginEsiaVerifiedLabel`, `loginModSubtitle`.
  - **Личный кабинет (`/profile`)**:
    - `profileKpiPoints`, `profileKpiIdeas`, `profileKpiReceipts`, `profileReceiptsHint`, `profileReceiptIssuedAt`, `profileReceiptOpenSurvey`, `profileDistrictSavedPill`, `profileIdeasEmptyCta`, `profilePointsToRating`.
  - **Прямые страницы (`/ideas/[id]`, `/votes/[id]`)**:
    - `breadcrumbHome`, `breadcrumbAria`, `directIdeaCrumb` (`Идея #{id}`), `directVoteCrumb` (`Опрос #{id}`).
  - **Панель модератора (`/moderator`)**:
    - `modKpiQueue`, `modKpiActiveSurveys`, `modKpiComments`, `modKpiCitizens`, `modDangerZoneLabel`.
- В `storefront.test.ts` расширить список обязательных ключей (проверка RU/SAH наличия новых ключей + существующие проверки 0 кириллицы в `I18N_SCREENS`, 0 raw Tailwind цветов в `ALIGNED_SCREENS`, `@layer components`).

### 3. `app/src/app/login/page.tsx` (US1 — P1)
- **Обрамление**: та же структура `flex min-h-full flex-col justify-between` с верхним и нижним `<div aria-hidden="true" data-decorative-media="true" className="yak-wave-ornament" />` (единообразно с `HomeClient` и `RatingPage`).
- **Шапка карточки входа**: фирменный `YakutskShieldLogo` (compact) + заголовок `loginTitle` + краткий подзаголовок.
- **Переключатель 3 способов входа**: аккуратный сегментированный `role="tablist"` (`bg-yak-surface-soft border border-yak-border rounded-xl p-1`, активная вкладка `bg-yak-surface text-yak-primary shadow-yak-1 font-semibold`, высота `>= 48px`, `aria-selected`).
- **Вкладка ЕСИА**:
  - Спокойный блок `.yak-demo` сверху (иконка `ShieldCheck` + пояснение).
  - Карточки 4 тестовых профилей: аватар-кружок с инициалами (`bg-yak-primary-50 text-yak-primary`), имя + округ + компактный бейдж подтверждения (`CheckCircle2`), а справа/снизу спокойная кнопка `yak-button--secondary` (НЕ 4 конкурирующих `yak-button--primary`!).
- **Вкладка Телефон (SMS)**:
  - Явный визуальный индикатор шагов (`1. Номер телефона` → `2. Код подтверждения`), где завершённый шаг отмечен галочкой, а активный подсвечен `bg-yak-primary text-white`.
  - На шаге 2: отображение введённого номера + кнопка «Изменить номер» (сброс шага 2 с возвратом фокуса к телефону) + кнопка «Отправить код ещё раз» + спокойная `.yak-demo` плашка с демо-кодом.
- **Вкладка Сотрудник мэрии**:
  - Спокойная `.yak-demo` карточка быстрого входа + разделитель.
  - Поле пароля с кнопкой-глазком (`Eye` / `EyeOff`, `min-h-12 min-w-12`, `aria-label`, `aria-pressed`) для показа/скрытия пароля.
- **Футер карточки**: спокойная полоса доверия `152-ФЗ · Без СНИЛС · 1 житель = 1 голос` (`Lock` / `ShieldCheck`, `text-yak-text-2`).

### 4. `app/src/app/profile/page.tsx` (US2 — P1)
- **Обрамление**: верхний и нижний `.yak-wave-ornament` (`data-decorative-media="true"`), внутри `relative z-10 mx-auto -mt-4 max-w-5xl space-y-6 px-4 pb-10 sm:-mt-5 sm:px-8`.
- **Шапка профиля + 3 KPI карточки** (разгрузка перегруженной шапки):
  - **Identity card**: слева аватар-инициалы + имя + статус подтверждения (`authEsia` с галочкой или `authPhone`) + телефон + текущий округ; справа компактные кнопки «Рейтинг» (`yak-button--secondary`) и «Выйти» (`yak-button--ghost`).
  - **3 KPI карточки (`grid-cols-3 gap-2.5 sm:gap-5`)**: «Баллы», «Мои идеи», «Квитанции голосов» — крупные `tabular-nums` цифры (`text-2xl sm:text-3xl font-bold text-yak-primary`), как на `/rating`.
- **Блок «Мой округ»**: аккуратная карточка с иконкой `MapPin`, выпадающим списком округов (`yak-field`), кнопкой сохранения и явным зелёным бейджем-подтверждением (`bg-yak-success-bg text-yak-success`, `CheckCircle2`) после сохранения.
- **Сегментированные вкладки разделов**: `role="tablist"` (`Мои идеи (N)`, `История голосов (N)`, `История баллов (N)`) с `aria-selected`, `tabular-nums`, `min-h-12`, мягким переключением без тяжёлых `.yak-button--primary`.
- **Раздел «История голосов» — «Квитанция голоса» (`.yak-receipt-ticket`)**:
  - Верхняя часть: бейдж «Официальная квитанция» (`ReceiptText` / `ShieldCheck`), название опроса и выбранный вариант ответа.
  - Пунктирный разделитель.
  - Блок кода квитанции: крупный моноширинный `tabular-nums` код `YKT-...` на мягкой плашке `bg-yak-primary-50 border border-yak-border-blue` + кнопка «Скопировать» (`Copy` → зелёная `Check` + «Скопировано» на 2.5 сек).
  - Нижняя строка: округ, дата и время по Якутску (`formatYakutskDate`) и ссылка «Перейти к опросу →» (`/votes/{survey_id}`).
- **Раздел «Мои идеи»**:
  - Карточки в едином визуальном языке портала (белая `yak-card`, `StatusBadge`, чип направления и округа, дата, аккуратные цветные/иконочные callout-блоки для официального решения, объединения с дубликатом или причины отклонения, ссылка «Открыть идею»).
  - Пустое состояние: дружелюбный `StateNotice` с кнопкой сразу открыть модалку предложения идеи через `useOpenProposeModal()`.
- **Раздел «История баллов»**:
  - Строки с иконкой/значком типа начисления, описанием, датой и выровненным зелёным бейджем `+N` (`tabular-nums`), плюс компактная ссылка внизу на `/rating` («Посмотреть правила и общий рейтинг»).

### 5. `app/src/app/moderator/page.tsx` (US3 — P2)
- **Неприкосновенные инварианты**: не ломать НИ ОДНУ функцию из 6 вкладок, `ProtocolPrintView`, `handleDownloadXlsx`, `handleOpenProtocolPrint`, `handleSaveSurvey`, `handleDeleteSurvey`, `is_protected`, `loadAudit`, `loadUsers`, `handleSetAiMode`, `handleApprove`, `handleMerge`, `handleReject`, `data-no-print`.
- **Экран входа модератора (`!isMod`)**:
  - Выровнять с `/login`: `YakutskShieldLogo`, спокойный `.yak-demo` блок, поле пароля с кнопкой-глазком (`Eye`/`EyeOff`, `aria-label`, `aria-pressed`), понятная кнопка входа.
- **Шапка + Сводная полоса 4 KPI (`data-no-print`)**:
  - Компактная шапка (`ShieldCheck`, заголовок, кнопка «Обновить»).
  - Полоса `grid grid-cols-2 lg:grid-cols-4 gap-3`:
    1. Очередь на проверку (`pendingIdeas.length`)
    2. Активные опросы (`activeSurveysCount`)
    3. Спорные комментарии (`pendingComments.length`)
    4. Жители в системе (`users.length`)
    — крупные `tabular-nums` цифры + быстрый клик для перехода на соответствующую вкладку!
- **Адаптивная панель 6 вкладок (`data-no-print`)**:
  - Заменить тесную `grid-cols-2 sm:grid-cols-3 lg:grid-cols-6` на чистую `.yak-tabs-scroll` с `role="tablist"` и `flex items-center gap-1.5 rounded-xl border border-yak-border bg-yak-surface-soft p-1.5` — каждая кнопка `shrink-0 whitespace-nowrap min-h-12 px-3.5 rounded-lg` с `tabular-nums` счётчиком-пилюлей. На `1440px` и `1280px` (с открытым сайдбаром) подписи не ломаются и не сжимаются, на `360px` вкладки удобно листаются пальцем внутри полосы при `0 px` прокрутки страницы!
- **Карточки премодерации с 3-слойным отчётом ИИ (Tab 1)**:
  - Повысить визуальную читаемость: карточка `yak-card p-5 sm:p-6 space-y-4`, аккуратная сетка 3 слоёв (Текст / Фото / Дубли) с явными иконками статуса (`CheckCircle2`, `AlertTriangle`, `ShieldAlert`) + текстом + мягким фоном (`bg-yak-success-bg` / `bg-yak-warning-bg` / `bg-yak-danger-bg`), никогда не «только цветом».
  - Чёткое смысловое разделение действий в нижней панели:
    - Левая/основная группа: `Одобрить / Опубликовать` (`yak-button--primary`), `Редактировать` / `Объединить дубль` (`yak-button--secondary` / `yak-button--ghost`).
    - Правая/отделённая опасная зона (`sm:ml-auto` + тонкий разделитель на мобильном): `Отклонить` (`border-yak-danger/40 bg-yak-danger-bg text-yak-danger`).
- **Опросы (Tab 2) — кнопки действий**:
  - Сохранить все 5 действий (`Сохранить`, `Закрыть/Открыть`, `Удалить`, `Скачать Excel`, `Печать протокола`), но визуально развести: основное сохранение и экспорт протоколов вместе, а «Закрыть/Удалить» отделить в правую группу.
- **Таблицы «Аудит голосов» (Tab 4) и «Жители» (Tab 5)**:
  - Гарантировать контейнер `overflow-x-auto rounded-xl border border-yak-border bg-yak-surface` с `min-w-0`, читаемыми заголовками (`bg-yak-surface-soft text-yak-text-2 text-xs font-semibold uppercase tracking-wide`), `tabular-nums` для кодов квитанций `YKT-*` и счётчиков, комфортным паддингом ячеек (`px-4 py-3`).

### 6. `app/src/components/DirectDetailViews.tsx` и `app/src/components/IdeaDetailDialog.tsx` (US4 — P3)
- В `DirectDetailViews.tsx`:
  - Заменить одинокую кнопку `BackToVotesLink` на компактную верхнюю панель: семантический `<nav aria-label={t(lang, "breadcrumbAria")}>` с цепочкой `Главная / Оценить идею / Идея #{id}` (или `Главная / Голосования / Опрос #{id}`) + удобная кнопка возврата `min-h-12`.
  - Выровнять отступы контейнера (`yak-container max-w-4xl space-y-5 py-6 sm:py-8`) и скелетон загрузки.
- В `IdeaDetailDialog.tsx` (только при `variant === "page"` и общих мелких отступах):
  - Добавить `tabular-nums` на счётчики голосов и комментариев, слегка улучшить визуальное разделение между описанием/фото, таймлайном статуса, официальным ответом и блоком комментариев (тонкий `border-t border-yak-border pt-5`), не меняя ни одной логической ветки.

## Verification Strategy

1. **Automated checks (`app/`)**:
   - `npx tsx src/lib/storefront.test.ts` (RU/SAH паритет, 0 кириллицы в `I18N_SCREENS`, 0 dev tokens, 0 raw Tailwind цветов, CSS `@layer components`, ГОСТ атрибуты)
   - `npx tsx src/lib/errors.test.ts`
   - `npx tsx src/lib/phone.test.ts`
   - `npx tsx src/lib/ymaps.test.ts`
   - `npx tsc --noEmit` (0 ошибок)
   - `npm run build` (12/12 маршрутов собираются чисто)
2. **Live visual & overflow CDP verification (orchestrator after worker reports)**:
   - Поднять локально `backend` (fresh SQLite `127.0.0.1:8000`) + `frontend` (`localhost:3000`).
   - Снять CDP-скриншоты и замерить `scrollWidth <= innerWidth` (`0 px` overflow) на **1440px**, **1280px** (с открытым сайдбаром) и **360px** (мобильный) для:
     - `/login` (вкладки ЕСИА, SMS шаг 1 + шаг 2, Сотрудник мэрии с eye toggle)
     - `/profile` (залогиненный житель с голосами/квитанцией `YKT-*`, сменой округа, вкладками)
     - `/moderator` (экран входа + залогиненный модератор: 4 KPI, 6 вкладок, 3-слойная карточка ИИ, таблица аудита)
     - `/ideas/1` и `/votes/1` (хлебные крошки, карточка, мобильная верстка)
   - Дополнительно проверить ГОСТ 60+ (переключение схемы + `150%` масштаб) и переключение языка `Саха тыла` на `/login` и `/profile`.

## Complexity Tracking

Отклонений от Конституции и принципа Ponytail нет: 0 новых зависимостей, 0 изменений в `backend/`, 0 новых роутов или лишних абстракций — правятся ровно 7 существующих файлов интерфейса + 1 тестовый файл.
