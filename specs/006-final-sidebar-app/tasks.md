# Tasks: Переход на финальную версию дизайна портала (боковое меню + мобильный нижний бар)

**Input**: Design documents from `/specs/006-final-sidebar-app/` (`spec.md`, `plan.md`, `data-model.md`, `contracts/api.md`)  
**Prerequisites**: `spec.md` (Clarified `1A-2A-3A`), `checklists/requirements.md` (16/16), `plan.md`, `data-model.md`, `contracts/api.md`  
**Execution Model**: 2 независимых кодовых воркера Superpowers (`--agent antigravity --model gemini-4-hydrogen --effort high`) параллельно по непересекающимся зонам (`Track A: backend/` и `Track B: app/`), затем `Track C` (сверка контракта, локальный просмотр и финальные проверки).  
**Git / Deploy Gate**: Воркеры **НЕ выполняют** `git commit`, `git push`, `merge` и деплой на VPS — только правки в worktree `feat-006-final-sidebar-app` и свежие прогоны проверок.

---

## Track A: Backend (`backend/` only) — Воркер A

> **Зона ответственности воркера A**: ТОЛЬКО файлы внутри `backend/`. Файлы в `app/` и `specs/` НЕ трогать.

- [x] T001 [US2] [US3] (TDD RED) Обновить `backend/tests/test_idea_votes_and_categories.py` на проверку всех **12** канонических направлений (`roads`, `transport`, `housing`, `improvement`, `ecology`, `accessibility`, `education`, `social`, `culture`, `sport`, `business`, `safety`): подача, фильтрация, `normalize_category`/`infer_category` и `GET /api/moderator/analytics` (`len(by_category) == 12`).
- [x] T002 [US2] [US3] Обновить `backend/app/llm_adapter.py` (`CANONICAL_CATEGORIES` = 12 в точном порядке `data-model.md`, `CATEGORY_LABELS` RU/Саха, `CATEGORY_ALIASES`, `CATEGORY_KEYWORDS`, промпт LLM) и `backend/app/schemas.py` (`CategoryCode` Literal из 12 кодов). Проверить, что `backend/app/moderation.py` автоматически берёт `VALID_CATEGORIES = set(CANONICAL_CATEGORIES)`.
- [x] T003 [US2] Обновить `backend/app/seed.py` для покрытия всех 12 направлений без лишнего раздувания: переназначить идею №4 (пандусы) → `accessibility`, идею №13 (Дом культуры) → `culture`, и добавить ровно **3** реалистичные инициативы Якутска (`education`, `social`, `safety`) с RU и Саха текстами (итого **19** идей, **18** публичных пинов на карте, 100% покрытие всех 15 округов и 12 направлений).
- [x] T004 [US2] [US3] Обновить ассерты в `backend/tests/test_critical.py` (`19` идей, `18` пинов, проверка всех 12 направлений) и `backend/tests/test_transparency_and_qa.py` (`len(by_category) == 12`).
- [x] T005 [US2] [US3] Прогнать полный `pytest -v` в `backend/` (`verification-before-completion`) и подтвердить 100% зелёное прохождение всех тестов без регрессий.

---

## Track B: Frontend (`app/` only) — Воркер B

> **Зона ответственности воркера B**: ТОЛЬКО файлы внутри `app/`. Файлы в `backend/` и `specs/` НЕ трогать.  
> **Обязательные инварианты (`app/src/lib/storefront.test.ts`):**
> - **0 кириллицы** вне комментариев во всех файлах `I18N_SCREENS` (включая все новые компоненты!).
> - **0 сырых цветов Tailwind** (`bg-[#...]`, `bg-slate-800` и т.п.) — ТОЛЬКО `--yak-*` токены в `globals.css`.
> - Все `.yak-*` классы в `globals.css` строго внутри `@layer components`.
> - Сохранить `DICT.ru.homeStatDistricts === "округов Якутска"`, отсутствие `homeStatPeople`, 100% RU/Саха перевод (для строк `>= 20` символов собственный Саха перевод), ГОСТ 60+ (100/125/150%, 3 контрастные схемы, скрытие фото, кнопки `>= 48px`, `360px` без горизонтального скролла) и 0 «демо»-пометок макета!

### Phase B1: Ассеты, CSS-токены и i18n (12 направлений + новая оболочка)

- [x] T006 [US2] [US3] Скопировать оригинальные ассеты из `C:\Users\PC\.gemini\antigravity-cli\brain\de17857c-0dcf-4fdd-94dd-1e93ef6d33d3\scratch\figma_006_assets\` в `app/public/images/`:
  - `p1_image0_492_584.png` → `app/public/images/yakutsk-wave-ornament.png`
  - `p8_image3_492_4712.jpg` → `app/public/images/result-sport-figma.jpg`
- [x] T007 [US1] [US4] Обновить `app/src/app/globals.css`:
  - Добавить токены `--yak-workspace-bg: #f6f9fc`, `--yak-sidebar-bg: #ffffff`, `--yak-profile-card-bg: #314158` в `:root`, `@theme inline` и во все 3 контрастные схемы ГОСТ 60+ (`bw`, `wb`, `blue`).
  - Добавить в `@layer components` класс `.yak-wave-ornament` (резной голубой якутский орнамент на основе `/images/yakutsk-wave-ornament.png`, скрывается при `html[data-hide-images="true"]`).
  - Сохранить контрастную типографику (`#16202a`, `tabular-nums`, `Manrope`, `>= 48px` кнопки).
- [x] T008 [US1] [US2] [US3] [US4] Обновить `app/src/lib/i18n.ts`:
  - Расширить `CATEGORIES` до **12 направлений** в точном порядке `data-model.md` с полными `ru`, `sah`, `descRu`, `descSah` (без техтерминов).
  - Добавить все новые ключи RU + качественные переводы Саха тыла для: левой боковой панели («Свернуть меню», «Развернуть меню», «Оценить идею», «Помощь», «Личный кабинет», «Городская платформа»), мобильного бара (короткие подписи 5 вкладок), Главной («С чего начнём?», «12 направлений»), модального окна «Предложить идею» (чекбокс «Я ознакомился с правилами модерации», режимы «Округ / Точный адрес на карте»), пагинации («На странице», «Назад», «Далее»), справки «Помощь» и аккордеона «Как начисляются баллы?».

### Phase B2: Новая оболочка (Sidebar + MobileBottomBar + Модалки Подачи и Помощи)

- [x] T009 [US1] [US4] Создать `app/src/components/AppSidebar.tsx` (десктоп `lg+`, `w-[240px]`, сворачивается до `w-[76px]`):
  - Сверху: тёмная карточка профиля (`bg-yak-profile-card-bg text-white rounded-xl`, аватар-круг с инициалом, имя + «Личный кабинет», сохранённый красный/яркий бейдж непросмотренных решений `unreadCount`, вход для гостя и прямой переход для модератора), кнопка «Свернуть меню» (`min-h-12`), синяя кнопка **«Предложить идею»** (`min-h-12`, открывает `ProposeIdeaModal`), 5 пунктов навигации (`Главная`, `Оценить идею`, `Карта проектов`, `Итоги`, `Рейтинг жителей` — каждый `min-h-12`, активный с мягкой плашкой `bg-yak-primary-50 text-yak-primary`).
  - Снизу: «Помощь» (открывает `HelpDialog`), `AccessibilityButton` («Версия для слабовидящих»), переключатель `Язык [RU | SA]`, и `YakutskShieldLogo` + «Якутск решает» + «Городская платформа» (БЕЗ слова «демо»!).
  - В режиме 60+ (`fontSize > 100`) на экранах `< 2xl` переключается в мобильный режим выдвижной шторки, чтобы не сжимать контент.
- [x] T010 [US1] [US4] Создать `app/src/components/MobileBottomBar.tsx` (для `< lg`, проверено на `360px`):
  - Компактная верхняя полоса (`h-14 border-b border-yak-border bg-yak-sidebar-bg`) с `YakutskShieldLogo`, «Якутск решает» и подписью «Городская платформа» (плюс индикатор непросмотренных решений).
  - Фиксированная нижняя панель (`fixed inset-x-0 bottom-0 z-40 border-t border-yak-border bg-yak-sidebar-bg`): строка 1 — синяя кнопка **«Предложить идею»** (`flex-1 min-h-12`) + тёмная кнопка меню (`h-12 w-12 bg-yak-profile-card-bg text-white`, открывает `Sheet` со всеми пунктами: Профиль/Вход, Модератор, Помощь, Версия для слабовидящих, Язык RU/SA, Выход); строка 2 — 5 вкладок `grid-cols-5` (`Главная`, `Оценить`, `Карта`, `Итоги`, `Рейтинг`, каждая `min-h-12`).
- [x] T011 [US3] [US4] Создать `app/src/components/ProposeIdeaForm.tsx` (экспортирует `ProposeIdeaForm` + `ProposeIdeaModal`) и перевести `app/src/app/propose/page.tsx` на использование `ProposeIdeaForm`:
  - 1-в-1 структура формы из `Page-2/3`: выбор из 12 направлений, название, описание (счётчик символов), загрузка до 5 фото (JPG/PNG до 5 МБ), переключатель «Округ / Точный адрес на карте» (с выбором округа из 15 и кликом на карте), чекбокс «Я ознакомился с правилами модерации», отправка на сервер через существующие `createIdea` + `uploadIdeaPhoto` + отображение результата/дублей, БЕЗ демо-текстов о браузере!
  - Внутри `ProposeIdeaModal` (`Dialog`) корректно прокручивается (`max-h-[90vh] overflow-y-auto`), закрывается по `Esc` и крестику, при успешной отправке даёт перейти к идее или закрыть.
- [x] T012 [P] [US1] [US4] Создать `app/src/components/HelpDialog.tsx`: аккуратное модальное окно «Помощь» (как подать идею, как проходит 3-слойная проверка до публикации, как работает честный голос и квитанция, правила модерации — полностью через `i18n.ts` RU/Саха).
- [x] T013 [US1] [US4] Обновить `app/src/components/PageShell.tsx`: объединить `AppSidebar`, `MobileBottomBar`, `ProposeIdeaModal`, `HelpDialog` и `<main className="min-w-0 flex-1 bg-yak-workspace-bg pb-36 lg:pb-0">` (нижний отступ на мобильном защищает контент от перекрытия нижней панелью!).

### Phase B3: Обновление всех 5 экранов под финальный макет

- [x] T014 [US2] [US4] Переработать `app/src/components/HomeClient.tsx` 1-в-1 по `Page-1.svg` + решение `2A`:
  - Верхняя и нижняя полосы `.yak-wave-ornament` (`data-decorative-media="true"`).
  - Белая скруглённая приветственная карточка (`rounded-2xl border border-yak-border bg-yak-surface p-6 sm:p-8`): заголовок «Ваш город — ваше решение», подзаголовок, и внизу 4 живые синие цифры (`tabular-nums`: инициатив / 12 направлений / голосов в опросах / `homeStatDistricts` = «округов Якутска» — чтобы сохранить обязательный ассерт `storefront.test.ts`!).
  - Секция **«С чего начнём?»** (справа подпись `12 направлений`) + сетка **12 белых карточек** (`grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4`, тонкая синяя иконка + название, клик → `/votes?category=...`).
  - Сразу **под сеткой 12 направлений** (решение `2A`): закреплённый **Защищённый Опрос №1** (`SurveyCard` с `2px` синей рамкой и квитанцией `YKT-*`) + ссылка на все опросы/идеи.
- [x] T015 [US3] [US4] Обновить `app/src/app/votes/page.tsx` («Оценить идею», `Page-4/5`) и `app/src/components/IdeaVoteCard.tsx`:
  - Убрать старый `SectionHero`, сделать чистую верхнюю шапку рабочей области (заголовок «Оценить идею», панель поиска/фильтров по 12 направлениям/округу/статусу/сортировке/«Моему округу»/«Моим идеям», вкладки `Все · N`, `Не оценены · N`, `Мои голоса · N`, селектор «На странице: 10 / 15 / 30» + пагинация «Назад / Страница X из Y / Далее»).
  - Сохранить `DecisionNoticeBanner`, закреплённые опросы и `IdeaVoteCard` (белая карточка `bg-yak-surface border-yak-border rounded-xl`, справа парные квадратные кнопки `За / Против` + `ShareButton` + `Подробнее`).
- [x] T016 [US3] [US4] Переработать `app/src/app/map/page.tsx` («Карта проектов», `Page-6/7`):
  - Компактная строка фильтров сверху (12 направлений, округ, кнопка сброса, счётчик «Найдено проектов: N»).
  - Полноразмерная карта Якутска (`DistrictMap`, `min-h-[540px] lg:h-[calc(100vh-210px)]`) на всю правую рабочую область (авто-fallback на схему 15 округов при недоступности карты или скрытии фото).
  - При клике на точку — аккуратная **всплывающая карточка проекта поверх правого нижнего угла карты** (на мобильном — внизу карточки карты) с фото (реальное фото идеи или fallback Якутска), статусом, округом, направлением, описанием, кнопкой закрытия `×` и кнопкой «Подробнее» (`/ideas/{id}`).
- [x] T017 [US3] [US4] Переработать `app/src/app/results/page.tsx` («Итоги», `Page-8`):
  - Заголовок раздела, компактный фильтр по 12 направлениям (если уместен), сетка **2×2** (`grid-cols-1 md:grid-cols-2 gap-6`) крупных белых фото-карточек реальных реализованных проектов из `/api/results` (фото `h-[240px]` с fallback на 4 реальных фото Якутска, синее направление слева + дата справа, жирный заголовок, описание, «Читать далее» / фото «Было / Стало») и кнопка прокрутки **«Наверх ↑»** в правом нижнем углу.
- [x] T018 [US3] [US4] Обновить `app/src/app/rating/page.tsx` («Рейтинг жителей», `Page-9`):
  - Верхний и нижний `.yak-wave-ornament`, убрать `SectionHero`, чистый заголовок «Рейтинг жителей».
  - 3 компактные белые карточки цифр (`tabular-nums`), строка фильтров (Поиск | Округ | Порядок), заголовок «Топ-50 жителей» с подзаголовком, белые строки лидеров с **квадратными скруглёнными значками мест** (`rounded-lg bg-yak-primary-50 text-yak-primary`) слева и баллами справа.
  - Внизу раскрывающийся блок-аккордеон **«Как начисляются баллы?»** с фактической формулой портала (`+10`, `+2` до `50/сут`, `+25`, `+50`).
- [x] T019 [P] [US4] Проверить `app/src/app/moderator/page.tsx`, `app/src/app/profile/page.tsx`, `app/src/app/login/page.tsx` внутри новой оболочки `PageShell` (чтобы ничего не разъехалось и аналитика показала 12 направлений).

### Phase B4: Тесты и верификация Track B

- [x] T020 [US4] Обновить `app/src/lib/storefront.test.ts`:
  - Добавить `components/AppSidebar.tsx`, `components/MobileBottomBar.tsx`, `components/ProposeIdeaForm.tsx`, `components/HelpDialog.tsx` в `I18N_SCREENS`.
  - Обновить проверку `i18n.CATEGORIES.length === 12` (проверить все 12 кодов включая `accessibility`, `education`, `culture`, `safety`).
  - Добавить проверку отсутствия демо-фраз нового макета («данные в этом браузере», «Городская платформа · демо», «не будут отправлены в администрацию»).
- [x] T021 [US1] [US2] [US3] [US4] Прогнать полную верификацию фронтенда в `app/`:
  - `npx tsc --noEmit`
  - `npx tsx src/lib/storefront.test.ts` (+ `errors.test.ts`, `phone.test.ts`, `ymaps.test.ts`)
  - `npm run build`

---

## Track C: Joint Contract Parity, Local Preview & Visual Verification (после A и B)

- [x] T022 Сверка контракта `backend/` ↔ `app/` (все 12 кодов направлений совпадают 1-в-1) и прогон обоих полных наборов тестов (`pytest -v` + `tsc` + `storefront.test.ts` + `next build`).
- [x] T023 Поднять локальный предпросмотр (`http://localhost:3000`) и снять живые скриншоты **десктопа (1440px)** и **мобилки (360px, 0 px скролла)** для всех 6 экранов (Главная, Модалка «Предложить идею», «Оценить идею», «Карта проектов», «Итоги», «Рейтинг»).
- [x] T024 Показать результаты и скриншоты владельцу и дождаться подтверждения перед коммитом, мёрджем в `main` и выкаткой на боевой VPS.
