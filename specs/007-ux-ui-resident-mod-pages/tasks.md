# Tasks: Spec Kit 007 — Плотная UX/UI-проработка `/login`, `/profile`, `/moderator`, `/ideas/[id]` и `/votes/[id]`

**Input**: Design documents from `specs/007-ux-ui-resident-mod-pages/` (`spec.md`, `plan.md`)
**Prerequisites**: `spec.md` (Clarified, 16/16), `plan.md` (Mermaid + exact file blueprint)
**Scope**: Frontend-only (`app/`). `backend/` НЕ трогать. Новые npm-пакеты НЕ добавлять.
**Execution mode**: Один кодовый воркер (`antigravity`, `--model gemini-4-hydrogen --effort high`) по Superpowers TDD (`test-driven-development` + `verification-before-completion`).

---

## Phase 1: Foundation & Contract Tests (TDD Red → Green)

- [ ] **T001** [TDD Red] Расширить `app/src/lib/storefront.test.ts` проверками наличия новых обязательных ключей RU/SAH для `/login` (шаги SMS, глазок пароля, блок доверия), `/profile` (3 KPI, квитанция-чек, подтверждение округа, пустое состояние идей), прямых страниц (хлебные крошки) и `/moderator` (4 KPI). Запустить `npx tsx src/lib/storefront.test.ts` и убедиться, что тест падает именно из-за отсутствия новых ключей.
- [ ] **T002** Обновить `app/src/app/globals.css` (строго внутри `@layer components`):
  - Сделать `.yak-demo` спокойным институциональным блоком (`border: 1px solid var(--yak-border-blue); border-radius: 12px; background: var(--yak-primary-50); color: var(--yak-text);`) без жёлтого предупреждающего цвета.
  - Добавить `.yak-receipt-ticket` (структурированная карточка официальной квитанции `YKT-*` с чёткой рамкой и пунктирным разделителем, полностью на `--yak-*` переменных).
  - Добавить `.yak-tabs-scroll` (аккуратная горизонтальная прокрутка полосы вкладок без ломки верстки и без скролла всей страницы).
  - Не менять `overflow-x: clip` на `html, body` и `.yak-wave-ornament` (`background-position: left top`).
- [ ] **T003** Добавить все новые парные переводы (`ru` + полноценный `sah`, не копируя RU-тексты длиной `>= 20` символов, без DEV_TOKENS и HTTP-кодов) в `app/src/lib/i18n.ts`. Прогнать `npx tsx src/lib/storefront.test.ts` — убедиться, что словарь снова зелёный.

---

## Phase 2: User Story 1 — `/login` (P1)

- [ ] **T004** Переработать UX/UI в `app/src/app/login/page.tsx`:
  - Обернуть страницу в `flex min-h-full flex-col justify-between` с верхним и нижним `<div aria-hidden="true" data-decorative-media="true" className="yak-wave-ornament" />` (как в `HomeClient` и `RatingPage`).
  - Добавить `YakutskShieldLogo` в шапку карточки входа.
  - Сделать чистую сегментированную панель 3 вкладок (`role="tablist"`, `role="tab"`, `aria-selected`, `min-h-12`).
  - **Вкладка ЕСИА**: спокойная `.yak-demo` плашка + карточки профилей с аватар-инициалами, округом, значком подтверждения (`CheckCircle2`) и спокойной кнопкой `yak-button--secondary` (убрать 4 конкурирующих `yak-button--primary`).
  - **Вкладка SMS**: явный двухшаговый индикатор (`Шаг 1: Телефон` → `Шаг 2: Код подтверждения`), на шаге 2 — отображение номера + кнопки «Изменить номер» и «Отправить код снова» + спокойный `.yak-demo` блок с демо-кодом.
  - **Вкладка Сотрудник мэрии**: спокойный `.yak-demo` блок быстрого входа + поле пароля с доступной кнопкой показа/скрытия пароля (`Eye` / `EyeOff`, `aria-label`, `aria-pressed`, `min-h-12 min-w-12`).
  - Добавить спокойный футер доверия «152-ФЗ · Без СНИЛС · 1 житель = 1 голос».
  - Проверить: 0 кириллических литералов вне комментариев, 0 raw Tailwind цветов, сохранение `next` редиректа.

---

## Phase 3: User Story 2 — `/profile` (P1)

- [ ] **T005** Переработать UX/UI в `app/src/app/profile/page.tsx`:
  - Обернуть страницу в `flex min-h-full flex-col justify-between` с верхним и нижним `.yak-wave-ornament` (`data-decorative-media="true"`).
  - Разгрузить верхнюю часть: отдельная аккуратная карточка профиля (аватар-инициалы, имя, бейдж подтверждения, телефон, текущий округ, кнопки «Рейтинг» и «Выйти`) + полоса из **3 KPI карточек** (`grid-cols-3 gap-2.5 sm:gap-5`, `tabular-nums`: Баллы, Мои идеи, Квитанции голосов).
  - Улучшить карточку «Мой округ»: заметный зелёный бейдж подтверждения сохранения (`CheckCircle2`, `bg-yak-success-bg text-yak-success`) рядом с формой.
  - Заменить тяжёлые кнопки вкладок на аккуратную сегментированную панель (`role="tablist"`, `aria-selected`, `tabular-nums` счётчики) для «Мои идеи», «История голосов», «История баллов».
  - Оформить каждую запись в «Истории голосов» как **официальную квитанцию-чек** (`.yak-receipt-ticket`): шапка с опросом и выбором, пунктирный разделитель, выделенный моноширинный `tabular-nums` код `YKT-*`, кнопка «Скопировать» в 1 клик с зелёной галочкой и «Скопировано», округ + дата по Якутску + прямая ссылка `/votes/{survey_id}`.
  - Выровнять карточки «Моих идей» со стилем портала; в пустом состоянии добавить кнопку открыть модалку предложения идеи через `useOpenProposeModal()`.
  - Улучшить «Историю баллов» (`tabular-nums`, понятные зелёные плашки `+N`, ссылка на `/rating`).
  - Проверить: 0 кириллических литералов, 0 raw Tailwind цветов.

---

## Phase 4: User Story 3 — `/moderator` (P2)

- [ ] **T006** Улучшить экран служебного входа (`!isMod`), шапку, сводную полосу KPI и 6-вкладочную навигацию в `app/src/app/moderator/page.tsx`:
  - Выровнять форму входа модератора со стилем `/login` (`YakutskShieldLogo`, спокойный `.yak-demo`, кнопка показа/скрытия пароля `Eye`/`EyeOff` с `aria-label` и `aria-pressed`).
  - Добавить компактную сводную полосу 4 KPI (`grid-cols-2 lg:grid-cols-4 gap-3`, `tabular-nums`, `data-no-print`) с переходом к нужной вкладке по клику: Очередь, Активные опросы, Спорные комментарии, Жители.
  - Заменить тесную 6-колоночную сетку вкладок на адаптивную `.yak-tabs-scroll` с `role="tablist"`, `shrink-0 whitespace-nowrap min-h-12`, `tabular-nums` счётчиками — 0 зажатия текста на `1280px` с сайдбаром и `0 px` скролла страницы на `360px`.
- [ ] **T007** Улучшить визуальную иерархию 3-слойных карточек ИИ, действий по опросам и таблиц в `app/src/app/moderator/page.tsx`:
  - В очереди заявок (Tab 1): сделать статусы 3 слоёв ИИ (Текст / Фото / Дубли) мгновенно читаемыми (иконка + цвет + текст на мягких токенах `--yak-*`), чётко развести кнопки действий (основные «Одобрить/Опубликовать», второстепенные «Редактировать / Объединить», опасная «Отклонить» отделена справа/снизу).
  - В управлении опросами (Tab 2): сгруппировать сохранение и выгрузку протоколов (Excel / Печать) отдельно от закрытия и удаления; сохранить защиту опроса №1 и `ProtocolPrintView`.
  - В «Аудите голосов» (Tab 4) и «Жителях» (Tab 5): обернуть таблицы в аккуратные `overflow-x-auto rounded-xl border border-yak-border bg-yak-surface` с читаемыми заголовками, `tabular-nums` и комфортными отступами ячеек, не допуская горизонтального скролла всей страницы.
  - Проверить: 0 raw Tailwind цветов, 0 сломанных обработчиков и `data-no-print`.

---

## Phase 5: User Story 4 — Прямые страницы `/ideas/[id]` и `/votes/[id]` (P3)

- [ ] **T008** Обновить `app/src/components/DirectDetailViews.tsx` и точечно отполировать `app/src/components/IdeaDetailDialog.tsx`:
  - Добавить семантическую навигационную цепочку (`<nav aria-label={t(lang, "breadcrumbAria")}>`: `Главная / Оценить идею / Идея #N` и `Главная / Голосования / Опрос #N`) + удобную кнопку возврата `min-h-12`.
  - Выровнять отступы контейнера и добавить `tabular-nums` и аккуратное разделение секций внутри `IdeaDetailPanel` (`border-t border-yak-border pt-5`).
  - Проверить: 0 кириллических литералов, 0 raw Tailwind цветов.

---

## Phase 6: Full Verification (Superpowers `verification-before-completion`)

- [ ] **T009** Прогнать полный набор фронтенд-проверок в `app/` после последней правки:
  - `npx tsc --noEmit` (0 ошибок)
  - `npx tsx src/lib/storefront.test.ts` (зелёный)
  - `npx tsx src/lib/errors.test.ts` (зелёный)
  - `npx tsx src/lib/phone.test.ts` (зелёный)
  - `npx tsx src/lib/ymaps.test.ts` (5/5 зелёных)
  - `npm run build` (12/12 страниц собираются без ошибок)
- [ ] **T010** Убедиться через `git status` и `git diff --stat`, что `backend/` не затронут, не добавлены лишние файлы и коммит НЕ сделан (коммит и деплой только после визуальной CDP-проверки оркестратором и подтверждения владельца).
