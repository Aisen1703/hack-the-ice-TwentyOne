---

description: "Task list for 002-ui-redesign implementation"
---

# Tasks: Альтернативный редизайн интерфейса портала «Якутск Решает»

**Input**: Design documents from `/specs/002-ui-redesign/`

**Prerequisites**: [plan.md](./plan.md) (required), [spec.md](./spec.md) (required for user stories), [research.md](./research.md). `data-model.md` и `contracts/` не создаются — новых сущностей и API нет.

**Tests**: Запрошены владельцем: новый тест чистоты витрины `app/src/lib/storefront.test.ts` (пишется первым, red → green) + регресс существующих `phone.test.ts`, `errors.test.ts`, `typecheck`, `build` и визуальная проверка.

**Organization**: 4 вертикальные фазы по решению владельца: Phase 1 — дизайн-система, орнамент, шапка, футер, очистка dev-меток (блокирует всё); Phase 2 — P1 (US1 Главная, US2 Вход / Подача идеи / Голосование); Phase 3 — P2 (US3 экраны участия, US4 состояния / RU-SA / ГОСТ / 360 px); Phase 4 — P3 (US5 `/moderator`) + тесты, билд, визуальная верификация.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1–US5)
- Пути — от корня репозитория; все правки только в `app/src/**` и `app/public/images/`

## Path Conventions

- **Web app**: фронтенд `app/src/`, бэкенд `backend/` (не меняется), `nginx/` (не меняется)

---

## Phase 1: Дизайн-система, орнамент, шапка, футер + очистка dev-меток (Setup & Foundational)

**Purpose**: общая основа всех экранов. Через `PageShell` шапка и футер сразу применяются ко всем 9 страницам, включая `/moderator`.

**⚠️ CRITICAL**: работа по историям не начинается, пока фаза не завершена.

### Setup

- [X] T001 Зафиксировать базу: в `app/` выполнить `npm ci`, `npm run typecheck`, `npm run build`, `npx --yes tsx src/lib/phone.test.ts`, `npx --yes tsx src/lib/errors.test.ts`; записать вывод как baseline в описание PR (ветка `Vladimir2400/ui-redesign-spec`, `main` не трогать — FR-001) — baseline 01.12.2026 до правок: `npm ci` ок, `tsc --noEmit` 0 ошибок, `phone.test.ts` и `errors.test.ts` passed (PR не открывался: коммит/PR — после превью владельца)
- [X] T002 [P] Сверить провизорные токены в Figma Inspect (`Foundations / UI Kit`: navy, success, warning, danger, тени, шкала типографики) и обновить таблицы §2.1–2.3 в `specs/002-ui-redesign/research.md` — сверено пипеткой (PIL) по `79d83e2f…`: navy `#073B6B`, success `#177A3D`/`#EAF7EF`, warning `#B45309`/`#FFF8E7`, danger `#C22A1F`/`#FDEDEB`
- [X] T003 [P] Экспортировать SVG-тайл якутского орнамента из Figma `MVP / Орнаменты` в `app/public/images/ornament-yakut.svg` (монохром, ≤ 5 КБ, бесшовный по горизонтали) — Figma в режиме просмотра (экспорт недоступен): тайл нарисован вручную по мотиву «Орнаменты» (ромб + «рога»), 48×24, < 1 КБ

### Tests first (TDD)

- [X] T004 [P] Написать `app/src/lib/storefront.test.ts` (`node:assert`, `node:fs`): (1) значения `DICT.ru`/`DICT.sah`/`CATEGORIES`/`STATUS_LABELS` без `Mock`, `OAuth`, `esia_oid`, `urn:esia`, `pg_trgm`, `Haversine`, `ruBERT`, `DeepSeek`, `ONNX`, `NSFW`, `EXIF`, `JWT`, `API`, `БД`, `UNIQUE`, `fallback`, `latitude`, `longitude`, `TwentyOne`, HTTP-кодов; (2) экраны жителя (список в plan.md §Верификация) без кириллических литералов вне комментариев; (3) без токенов п. 1 в строковых литералах. Запустить `npx --yes tsx src/lib/storefront.test.ts` и убедиться, что он **падает** на текущем коде — RED подтверждён: 103 нарушения на исходном коде; GREEN после Фаз 1–2

### Foundational: дизайн-система

- [X] T005 Переписать токены в `app/src/app/globals.css`: `@theme inline` → `--color-yak-*` (primary, primary-hover, primary-dark, primary-50, navy, bg, surface, border, text, text-2, success/-bg, warning/-bg, danger/-bg), `--shadow-yak-1/2`; `:root` shadcn-переменные (`--primary`, `--background`, `--foreground`, `--border`, `--ring` …) ссылаются на токены; удалить дубль `:root`/`body` (стр. 267–268); в `@layer base` — `body` 18 px, фон `--yak-bg`, видимый `:focus-visible`
- [X] T006 Удалить мёртвый CSS `crowd.mos.ru` из `app/src/app/globals.css` (`.mos-topbar-bg`, `.sphere-pill-*`, `.sphere-mobile-card`, `.no-scrollbar`, `.archive-staggered-item`, `--color-mos-*`, `--base-*`) после повторной проверки `git grep` (0 использований вне `globals.css`)
- [X] T007 Перенести все кастомные классы в `@layer components` в `app/src/app/globals.css`: `.yak-container`, `.yak-card`, `.yak-button` (+ модификаторы `--primary`, `--secondary`, `--ghost`, `--on-dark`), `.yak-field`, `.yak-access-panel`; добавить `.yak-badge`, `.yak-chip`, `.yak-section-title`, `.yak-hero`, `.yak-ornament`, `.yak-ornament-band`, `.yak-skeleton`, `.yak-demo` (пометка «Демо-режим»); классы задают только «тело» (цвет, радиус, рамка, min-height 48 px), отступы — утилитами
- [X] T008 Переписать a11y-overrides в `app/src/app/globals.css` под токены: схемы `data-color-scheme=mono|yellow|blue` переопределяют `--color-yak-*` и убирают фоновые изображения; `data-hide-images=true` скрывает `.yak-ornament`, `.yak-ornament-band`, `[data-decorative-media=true]`, но не `[data-keep-visible=true]`; при `data-accessibility=true` пол meta-текста 18 px, 48 px зоны, подчёркнутые ссылки
- [X] T009 [P] Удалить неиспользуемые `app/src/components/icons/CrowdIcons.tsx` и `app/src/components/icons/SphereArtwork.tsx` (повторно проверить `git grep` — 0 импортов)

### Foundational: общие компоненты и тексты

- [X] T010 Добавить общие ключи RU+SA в `app/src/lib/i18n.ts`: `brandSubtitle`, `navMenu`, `navProposeShort`, `state*` (loading, emptyTitle, emptyAction, errorRetry, success), `demoBadge`, `footer*` (разделы, помощь, контакты, ©, 152-ФЗ); правка D14: эмодзи из `card1–3Title` убрать, «геометкой» → «точкой на карте», «ЕСИА без СНИЛС» → «телефон или Госуслуги, без СНИЛС» (и SA-эквиваленты)
- [X] T011 [P] Создать `app/src/components/StatusBadge.tsx` (точка + подпись `statusLabel(lang, status)`, цвета-токены по research.md §2.1) и заменить `STATUS_STYLE` в `app/src/components/IdeaVoteCard.tsx` и дубль в `app/src/app/votes/page.tsx:316`
- [X] T012 [P] Создать `app/src/components/StateNotice.tsx` (`variant: "empty" | "error" | "success"`, заголовок, текст, необязательное действие; `role="status"` / `role="alert"`; тексты только через пропсы из `i18n.ts`)
- [X] T013 Переделать `app/src/components/SiteHeader.tsx`: герб (`data-keep-visible`) + «ЯКУТСК РЕШАЕТ» + `brandSubtitle`; ≥ 1024 px — навигация (Инициативы, Карта, Итоги, Рейтинг), «Для слабовидящих», RU/SA, «Предложить идею», «Войти»/кабинет; < 1024 px — RU/SA + кнопка «Меню» 48×48 → `components/ui/sheet` со всеми разделами, «Профиль», «Модератор», a11y; ссылку «Модератор» убрать из основной навигации
- [X] T014 [P] Переделать `app/src/components/SiteFooter.tsx`: тёмно-синий (`--color-yak-navy`) футер в 4 колонки (бренд + ОА г. Якутска; Разделы; Помощь: для слабовидящих, RU/SA, вход модератора; Контакты), нижняя строка ©/152-ФЗ; убрать «TwentyOne» (D13); на 360 px — колонки стопкой
- [X] T015 Обновить `app/src/components/PageShell.tsx`: фон `bg-yak-bg`, лента орнамента `.yak-ornament-band` под шапкой (`aria-hidden`, `data-decorative-media="true"`)
- [X] T016 [P] Обновить стили `app/src/components/accessibility/AccessibilityPanel.tsx` под токены (логика и атрибуты без изменений)

### Foundational: очистка dev-меток на витрине жителя (FR-008, plan.md §5)

- [X] T017 [P] `app/src/app/login/page.tsx`: D1–D6 — убрать «Mock ЕСИА OAuth2», `esia_oid`, `urn:esia:sbj_id`, «В БД»; демо-код, второй профиль Госуслуг и демо-вход модератора — в `.yak-demo` «Демо-режим»; ручное поле принимает «1000001001» и добавляет префикс `urn:esia:sbj_id:` в коде (вызов `esiaCallback` без изменений)
- [X] T018 [P] `app/src/app/profile/page.tsx`: D8 — вместо «ЕСИА OID: …» бейдж «Подтверждено через Госуслуги»
- [X] T019 [P] `app/src/app/map/page.tsx`: D9 — вместо «Координаты: …» округ + «Отмечено на карте»
- [X] T020 [P] `app/src/components/IdeaDetailDialog.tsx`: D10 — вместо «Координаты: …» округ + ссылка «Показать на карте» (`/map`)
- [X] T021 [P] `app/src/app/propose/page.tsx`: D11–D12 — убрать поля «Широта (latitude)» / «Долгота (longitude)», показать «Точка: центр округа / отмечена на карте» + «Вернуть центр округа» (состояние и `FormData` без изменений); «Отправка и проверка ИИ...» → «Отправляем идею…»
- [X] T022 [P] `app/src/app/rating/page.tsx`: D15 — бейдж «SMS» → «Телефон» / «Госуслуги»

**Checkpoint**: `npm run typecheck` и `npm run build` зелёные; новая шапка, лента орнамента и тёмно-синий футер видны на всех 9 страницах; пункт (1) `storefront.test.ts` зелёный; утилиты (`pl-11`, `p-6`) не перебиваются `.yak-*`.

---

## Phase 2: P1 — Главная (US1) + Вход, подача идеи, голосование (US2) 🎯 MVP

**Goal**: главная из 8 смысловых блоков по `MVP / Голос горожанина – / Light` и понятный основной путь жителя без изменения правил v1.0.

**Independent Test (US1)**: главная без входа на 360 и 1440 px — все 8 блоков заполнены демо-данными, нет пустых зон и горизонтальной прокрутки; голос в опросе №1 с главной засчитывается один раз. **(US2)**: вход по телефону или через Госуслуги → идея с фото → голос в опросе №1 → повтор из 2-й сессии отклонён вежливо.

### User Story 1 — Главная страница (P1)

- [X] T023 [P] [US1] Вынести опрос в `app/src/components/SurveyCard.tsx` из `app/src/app/votes/page.tsx` (обработчик голоса ~стр. 105–150, JSX ~стр. 295–425): бейдж «Защищённый опрос №1», варианты, шкалы % + число голосов, `castVote` → «Ваш голос учтён» + баллы, повтор → `formatUserError(err, lang, "vote")`, не вошёл → `/login?next=<текущий путь>`; `votes/page.tsx` использует компонент
- [X] T024 [P] [US1] Вынести SVG-карту и резервную сетку 15 округов в `app/src/components/DistrictMap.tsx` из `app/src/app/map/page.tsx` (проекция `project()`, метки по статусу, сетка при отсутствии карты); `map/page.tsx` использует компонент, Яндекс-карта остаётся опциональной только там
- [X] T025 [US1] Добавить ключи RU+SA `home*` в `app/src/lib/i18n.ts`: герой, «Голосование», «Итоги и решения», «Инициативы горожан», «Все инициативы», 4 подписи счётчиков, «Какие будут изменения?», «Результаты работы на карте Якутска», шаги `01 / 02 / 03` (заголовок + текст), пустые состояния блоков
- [X] T026 [US1] Собрать герой в `app/src/components/HomeClient.tsx`: `.yak-hero` с орнаментом (`.yak-ornament`, opacity ≈ 0.12, `data-decorative-media`), заголовок, подзаголовок, «Предложить идею» (белая) и «Смотреть опросы» (контурная)
- [X] T027 [US1] Загрузка данных главной в `app/src/components/HomeClient.tsx`: `Promise.allSettled([fetchSurveys(), fetchIdeas(), fetchResults(), fetchLeaderboard(undefined, 1000), fetchIdeasMap()])`, каждый блок — свой `.yak-skeleton` фиксированной высоты и свой `StateNotice` с «Повторить»; ошибки только через `formatUserError`
- [X] T028 [US1] Блок «Голосование» в `app/src/components/HomeClient.tsx`: 2 колонки (`lg:grid-cols-[3fr_2fr]`, на 360 px стопкой) — `SurveyCard` защищённого опроса №1 + «Итоги и решения» (шкалы и срок по `voting-dates.ts`); после голоса шкалы и счётчики обновляются
- [X] T029 [P] [US1] Обновить вид `app/src/components/IdeaVoteCard.tsx` по Figma (бейдж `StatusBadge`, округ, заголовок в 2 строки, поддержки, «Поддержать» / «Подробнее», `.yak-card` + `--shadow-yak-1`, hover `--shadow-yak-2`)
- [X] T030 [US1] Блок «Инициативы горожан» в `app/src/components/HomeClient.tsx`: 4 опубликованные с max `support_count`, сетка `md:grid-cols-2` (2×2), клик → `/votes?idea=<id>`, ссылка «Все инициативы»; пусто → `StateNotice` «Предложите первую идею»
- [X] T031 [US1] Блоки «Вместе меняем Якутск» (4 счётчика по plan.md §3, иконки `lucide-react`, 0 выглядит штатно; комментарий `shortcut:` про «участников»), «Какие будут изменения?» (6 сфер из `CATEGORIES` плитками `sm:grid-cols-2 lg:grid-cols-3` → `/votes?category=<code>`), превью `DistrictMap` → `/map`, шаги `01 / 02 / 03` в `app/src/components/HomeClient.tsx`
- [X] T032 [P] [US1] Читать `?category=` в `app/src/app/votes/page.tsx` (рядом с `district`/`mine`/`idea`, стр. ~51–73) и выставлять фильтр сферы

**Checkpoint**: US1 проверяется независимо по Independent Test.

### User Story 2 — Вход без СНИЛС, подача идеи и голосование (P1)

- [X] T033 [US2] Перевести все видимые строки `app/src/app/login/page.tsx` (~29) в ключи `login*` RU+SA в `app/src/lib/i18n.ts`
- [X] T034 [US2] Вид `app/src/app/login/page.tsx` по Figma: карточка по центру, 3 вкладки (Телефон / Госуслуги / Модератор) 48 px, `PhoneInput` с маской `+7`, демо-код в `.yak-demo`, блок «Вы уже вошли как … (+7 *** ** 12)» со ссылкой в кабинет, возврат по `?next=`; вызовы `smsRequest`/`smsVerify`/`esiaAuthorize`/`esiaCallback`/`moderatorLogin` без изменений
- [X] T035 [US2] Перевести все видимые строки `app/src/app/propose/page.tsx` (~38) в ключи `propose*` RU+SA в `app/src/lib/i18n.ts`
- [X] T036 [US2] Вид `app/src/app/propose/page.tsx` по `Web / Предложить идею`: баннер «Есть идея? Расскажите о ней!» + 4 преимущества 2×2, карточка формы (округ из 15, сфера из 6, заголовок, описание, мини-карта, до 3 фото с превью), подсказки похожих идей, ошибки рядом с полем без потери данных, черновик и уведомление о восстановлении сохраняются
- [X] T037 [US2] Экран успеха подачи в `app/src/app/propose/page.tsx`: `StateNotice variant="success"` + `StatusBadge` «На модерации» + «Перейти в кабинет» / «Предложить ещё»
- [X] T038 [US2] Проверить в `app/src/components/SurveyCard.tsx` повторный голос из 2-й сессии (тот же телефон / Госуслуги): итоги не меняются, сообщение вежливое, без кодов (через `formatUserError`)

**Checkpoint**: US1 + US2 работают независимо; `storefront.test.ts` п. (2) зелёный для `login`, `propose`, `HomeClient`, `SurveyCard`, `DistrictMap`.

---

## Phase 3: P2 — Экраны участия (US3) + состояния, RU/SA, ГОСТ, 360 px (US4)

**Goal**: цельные `/votes`, карточка идеи, `/map`, `/results`, `/rating`, `/profile`; 4 состояния, двуязычие и доступность на всех экранах.

**Independent Test (US3)**: без входа — лента с фильтрами по 15 округам, карточка идеи, карта, итоги, рейтинг; после входа — профиль с причиной отклонения; всё читаемо на 360 и 1440 px. **(US4)**: на каждом экране загрузка / пустой фильтр / ошибка, RU ↔ SA, 150 % + 3 схемы + скрытие изображений, только клавиатура.

### User Story 3 — Экраны участия и прозрачности (P2)

- [X] T039 [P] [US3] `app/src/app/votes/page.tsx`: панель фильтров по Figma (поиск с иконкой `pl-11`, округ, сфера, статус, «Мои идеи»), опрос №1 закреплён первым, `StateNotice` пусто → «Сбросить фильтры» / «Предложить идею», ошибка загрузки → «Повторить» вместо `.catch(() => {})`; строки (~15) → ключи `votes*` RU+SA в `app/src/lib/i18n.ts`
- [X] T040 [P] [US3] `app/src/components/IdeaDetailDialog.tsx`: официальный ответ ОА выделен плашкой `primary-50` + герб, поддержка не более 1 раза, обсуждение, фото; строки (~14) → ключи `idea*` RU+SA
- [X] T041 [P] [US3] `app/src/app/map/page.tsx`: `DistrictMap` + легенда статусов (цвет + подпись), фильтры, карточка выбранной инициативы с переходом к обсуждению и голосованию, резервная сетка 15 округов с числом инициатив; строки (~30) → ключи `map*` RU+SA
- [X] T042 [P] [US3] `app/src/app/results/page.tsx`: шкалы (сумма 100 % или 0 % без голосов), число голосов, дата завершения по якутскому времени (`app/src/lib/voting-dates.ts`), статус реализации `StatusBadge`, решение ОА, «Было / Стало» с заглушкой; фильтр округа; строки (~7) → ключи `results*` RU+SA
- [X] T043 [P] [US3] `app/src/app/rating/page.tsx`: формула `+10 / +2 / +25 / +50` и лимит 50 баллов/сутки простым языком, строка текущего жителя выделена, таблица → карточки на < 768 px; строки (~12) → ключи `rating*` RU+SA
- [X] T044 [P] [US3] `app/src/app/profile/page.tsx`: сводка (имя, телефон, бейдж Госуслуг, баллы), вкладки «Мои идеи» (статусы + причина отклонения) / «Голоса» / «Баллы», пустые состояния с действием «Предложить идею» / «Перейти к опросам»; строки (~24) → ключи `profile*` RU+SA

### User Story 4 — Состояния, двуязычие, доступность, 360 px (P2)

- [X] T045 [US4] Заменить произвольные цвета `bg-[#…]`/`text-[#…]`/`border-[#…]` на токены `*-yak-*` во всех изменённых файлах жителя (`app/src/app/{login,propose,votes,map,results,rating,profile}/page.tsx`, `app/src/components/*.tsx`), чтобы 3 a11y-схемы перекрашивали всё
- [X] T046 [US4] Скелетоны фиксированной высоты `.yak-skeleton` на всех 8 экранах жителя (SC-007: содержимое или загрузка ≤ 1 с, без скачков макета)
- [X] T047 [US4] Клавиатура и фокус: порядок табуляции = визуальный на главной, входе, подаче, голосовании; видимый фокус на `.yak-button`, `.yak-field`, карточках-ссылках; меню `ui/sheet` закрывается `Esc` и возвращает фокус
- [X] T048 [US4] Проход 360 px / 150 % по всем экранам: длинные названия округов и заголовки на Саха тыла, бейджи, переключатели — без горизонтальной прокрутки и обрезания (`min-w-0`, `break-words`, `flex-wrap`); правки в затронутых файлах (в т.ч. `break-word` и адаптивная сетка 150 % в `HomeClient.tsx`)
- [X] T049 [US4] Запустить `npx --yes tsx src/lib/storefront.test.ts` — **полностью зелёный** (все 3 проверки для всех экранов жителя)

**Checkpoint**: US3 и US4 проверяются независимо; витрина жителя полностью на RU/SA.

---

## Phase 4: P3 — Лёгкое выравнивание `/moderator` (US5) + тесты, билд, визуальная верификация

**Goal**: панель модератора в общей шапке и палитре, понятные подписи проверок; **компоновка 4 разделов и порядок действий не меняются** (Q1).

**Independent Test (US5)**: вход модератора → 4 раздела → подсказка дубля в радиусе 300 м → отклонение с причиной → официальный ответ → попытка удалить/закрыть опрос №1 (понятный отказ) → «Аудит»; расположение разделов и действий прежнее.

### User Story 5 — Панель модератора (P3)

- [X] T050 [US5] Добавить ключи `modCheck*` и `modTab*` RU+SA в `app/src/lib/i18n.ts` для подписей D7, D16–D22 (plan.md §5)
- [X] T051 [US5] `app/src/app/moderator/page.tsx`: заменить подписи D7, D16–D22 (вкладки «Инициативы» / «Опросы и решения» / «Комментарии» / «Аудит», «Автоматическая проверка», «Похожие идеи (текст и 300 м)», «Тональность», «Проверка фото», «Подсказка помощника», «Уникальных участников» и т. д.) на ключи `i18n.ts`; демо-вход модератора — `.yak-demo` (D6); маскированные идентификаторы и причины остаются только в таблице «Аудит»
- [X] T052 [US5] `app/src/app/moderator/page.tsx`: `StatusBadge` вместо локальных бейджей, токены `*-yak-*` вместо `#hex`; проверить, что отказ по опросу №1 и прочие ошибки идут через `formatUserError(err, lang, "moderator")` без префиксов `403 Forbidden:`; JSX-структура вкладок и кнопок действий не меняется

**Checkpoint**: US5 проверяется независимо; `git diff` по `moderator/page.tsx` содержит только подписи, классы цветов и бейдж.

### Polish & верификация (cross-cutting)

- [X] T053 Свежие автопроверки после последней правки в `app/`: `npm run typecheck`, `npm run build`, `npx --yes tsx src/lib/phone.test.ts`, `npx --yes tsx src/lib/errors.test.ts`, `npx --yes tsx src/lib/storefront.test.ts` — 100 % GREEN
- [X] T054 Визуальная матрица (plan.md §Верификация): 9 экранов × 360 / 768 / 1440 px × RU / SA + режим для слабовидящих (150 %, 3 схемы, скрытие изображений) на 360 и 1440 px — 0 горизонтального скролла; финальные скриншоты сохранены в `preview-final/` (состояние ошибки при отключённом бэкенде также проверено)
- [X] T055 Сквозной сценарий SC-003 на демо-данных: вход по телефону → голос в опросе №1 → повтор из 2-й сессии отклонён (`409` → вежливое сообщение) → вход модератора (`admin`) и отказ закрыть опрос №1 без технических кодов («Этот опрос защищён от закрытия и удаления.»)
- [X] T056 Подготовлена таблица Варианта A в чеклисте сравнения (plan.md §Чеклист сравнения) и чистый working tree в `ui-redesign-spec`; коммит, открытие Draft PR `Vladimir2400/ui-redesign-spec` → `main` и голосование команды — за владельцем после приёмки (FR-015, SC-008)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1** (T001–T022): без зависимостей; T004 (тест, red) — до любых правок кода; T005 → T007 → T008 (один файл `globals.css`, последовательно); T010 до T013–T014; T011/T012 до историй. **Блокирует все истории.**
- **Phase 2** (P1): после Phase 1. US1 и US2 независимы, кроме общего `SurveyCard` (T023 до T028 и T038).
- **Phase 3** (P2): после Phase 1; US3 использует `DistrictMap` (T024) и `StatusBadge`/`StateNotice` (T011–T012). US4 — после US1–US3 (проходит по готовым экранам).
- **Phase 4**: US5 — после Phase 1 (общая шапка/палитра, `StatusBadge`); Polish T053–T056 — последними.

### User Story Dependencies

- **US1 (P1)**: после Phase 1; создаёт `SurveyCard`, `DistrictMap`.
- **US2 (P1)**: после Phase 1; T038 зависит от T023 (`SurveyCard`).
- **US3 (P2)**: после Phase 1; T041 зависит от T024.
- **US4 (P2)**: после US1–US3 (сквозная проверка готовых экранов).
- **US5 (P3)**: после Phase 1; независима от US1–US4.

### Within Each Story

- Ключи `i18n.ts` — до перевода экрана (общий файл `i18n.ts` → задачи с ним не помечены [P] между собой).
- Извлечение компонента (`SurveyCard`, `DistrictMap`) — до его использования на главной.

### Parallel Opportunities

- Phase 1: T002, T003, T004, T009, T011, T012, T014, T016 и вся очистка T017–T022 (разные файлы).
- Phase 2: T023, T024, T029, T032 параллельно; US2 (T033–T037) параллельно с US1 после T023.
- Phase 3: T039–T044 — разные файлы, параллельно (ключи `i18n.ts` добавлять одним коммитом или по очереди).
- Phase 4: US5 (T050–T052) можно вести параллельно с Phase 3.

---

## Parallel Example: User Story 1

```bash
# Сначала параллельно:
Task: "T023 Вынести опрос в app/src/components/SurveyCard.tsx"
Task: "T024 Вынести карту в app/src/components/DistrictMap.tsx"
Task: "T029 Обновить вид app/src/components/IdeaVoteCard.tsx"
Task: "T032 Читать ?category= в app/src/app/votes/page.tsx"

# Затем последовательно в app/src/components/HomeClient.tsx:
Task: "T026 герой" -> "T027 загрузка" -> "T028 голосование" -> "T030 инициативы" -> "T031 счётчики, сферы, карта, шаги"
```

---

## Implementation Strategy

### MVP First (Phase 1 + US1)

1. Phase 1 → дизайн-система, шапка, футер, витрина без dev-меток.
2. US1 → новая главная.
3. **STOP and VALIDATE**: главная на 360 / 1440 px, RU/SA, a11y; показать команде как ранний срез для сравнения с Figma.

### Incremental Delivery

1. Phase 1 → база для всех экранов.
2. US1 + US2 (P1) → главная и основной путь жителя.
3. US3 + US4 (P2) → остальные экраны, состояния, RU/SA, ГОСТ, 360 px.
4. US5 (P3) + Polish → `/moderator`, автопроверки, визуальная матрица, голосование команды до 05.12.2026.

---

## Notes

- Итого: **56 задач** (Phase 1: 22, Phase 2: 16 — US1 10 / US2 6, Phase 3: 11 — US3 6 / US4 5, Phase 4: 7 — US5 3 / Polish 4).
- 0 новых npm-зависимостей; 0 правок `backend/`, `nginx/`, `app/src/lib/api.ts`.
- Коммит после каждой задачи или логической группы; после каждой фазы — `typecheck` + `build`.
- Не делать: feature-flag варианта, новый UI-кит, i18n-библиотеку, карту на сторонней библиотеке, переименование a11y-атрибутов.
