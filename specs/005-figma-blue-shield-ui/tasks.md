# Tasks: Перенос обновлённого визуального стиля портала (серия с синим гербом Якутска)

**Input**: Design documents from `/specs/005-figma-blue-shield-ui/` (`spec.md`, `plan.md`, `data-model.md`, `contracts/api.md`)  
**Prerequisites**: `spec.md` (Clarified `1B-2B-3B`), `checklists/requirements.md` (16/16), `plan.md`, `data-model.md`, `contracts/api.md`  
**Execution Model**: 2 независимых кодовых воркера Superpowers (`--agent antigravity --model gemini-4-hydrogen --effort high`) параллельно по непересекающимся зонам (`Track A: backend/` и `Track B: app/`), затем `Track C` (сверка контракта и финальные проверки).  
**Git / Deploy Gate**: Воркеры **НЕ выполняют** `git commit`, `git push`, `merge` и деплой на VPS — только изменения в worktree `feat-005-figma-redesign` и свежие прогоны тестов (`verification-before-completion`).

---

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Можно выполнять параллельно (разные файлы, нет блокирующих зависимостей)
- **[Story]**: Связь с пользовательской историей из `spec.md` (`US1`, `US2`, `US3`, `US4`)
- Воркеры обязаны соблюдать **TDD (`red -> green -> refactor`)**, **Ponytail (`full`)** и **`verification-before-completion`**.

---

## Track A: Backend (`backend/` only) — Воркер A

> **Зона ответственности воркера A**: ТОЛЬКО файлы внутри `backend/`. Файлы в `app/` и `specs/` НЕ трогать.

### Phase A1: TDD — Красные тесты до кода

- [x] T001 [US2] Создать файл `backend/tests/test_idea_votes_and_categories.py` с падающими (RED) тестами по контракту `contracts/api.md` и `data-model.md`:
  1. Голосование «За» (`{"vote_type": "for"}` и вызов без тела) -> `support_count +1`, `against_count == 0`, `my_vote == "for"`, `supported_by_me == True`.
  2. Повторное нажатие «За» -> идемпотентно (счётчики не меняются).
  3. Переключение «За» -> «Против» (`{"vote_type": "against"}`) -> `support_count -1`, `against_count +1`, `my_vote == "against"`, `supported_by_me == False`, сумма проголосовавших неизменна; повторное «Против» -> идемпотентно; обратное переключение «Против» -> «За» работает симметрично.
  4. Гость (`401`), заблокированный пользователь (`403`), неопубликованная идея (`404`), невалидный `vote_type` (`422`), баллы пользователя НЕ растут при переключении «За / Против».
  5. `merge_idea` переносит уникальные голоса `"for"` и `"against"` на целевую идею без дублирования уже голосовавших и корректно обновляет оба счётчика.
  6. Подача, фильтрация, нормализация (`infer_category` / `normalize_category`) и аналитика модератора для всех **8** сфер (включая `business` и `sport`).
  7. Roundtrip миграции Alembic `0003_receipts_district_and_ai_settings -> 0004_idea_votes_and_categories -> 0003 -> 0004` на SQLite-копии с существующей строкой в `idea_supports` (проверка сохранения `vote_type == "for"` и `against_count == 0`).

### Phase A2: Схема БД, миграция и 8 сфер

- [x] T002 [US2] Создать миграцию `backend/alembic/versions/0004_idea_votes_and_categories.py` (`down_revision = "0003_receipts_district_and_ai_settings"`): добавить `ideas.against_count` (`INTEGER NOT NULL DEFAULT 0`), `idea_supports.vote_type` (`VARCHAR(8) NOT NULL DEFAULT 'for'`), PostgreSQL CHECK constraint `vote_type IN ('for', 'against')` и чистый `downgrade()`.
- [x] T003 [US2] Обновить SQLAlchemy-модели в `backend/app/models.py`: добавить `Idea.against_count: Mapped[int]` (default `0`) и `IdeaSupport.vote_type: Mapped[str]` (String(8), default `"for"`).
- [x] T004 [US1] [US2] Обновить 8 канонических сфер в `backend/app/llm_adapter.py` (`CANONICAL_CATEGORIES`, `CATEGORY_LABELS` RU/Саха, `CATEGORY_ALIASES`, `CATEGORY_KEYWORDS`, промпт LLM), `backend/app/schemas.py` (`CategoryCode` + `IdeaVoteType`, `IdeaVoteIn`, `IdeaVoteOut`, поля `against_count` и `my_vote` в `IdeaOut`, `transferred_against` и `target_against_count` в `ModeratorMergeOut`) и `backend/app/moderation.py` (`VALID_CATEGORIES` синхронизирован с `CANONICAL_CATEGORIES`).

### Phase A3: Логика голосования «За / Против», слияние дублей и seed

- [x] T005 [US2] Обновить `backend/app/routers/public.py`:
  - В `build_idea_out`: выбирать `IdeaSupport.vote_type` для `current_user`, возвращать `against_count=idea.against_count`, `my_vote=vote_type`, `supported_by_me=(vote_type == "for")`.
  - В `POST /api/ideas/{idea_id}/support`: принимать опциональное тело `payload: IdeaVoteIn | None = Body(default=None)` (default `vote_type="for"`), реализовать таблицу переходов из `data-model.md` с обработкой гонки `IntegrityError` и возвратом `IdeaVoteOut`.
- [x] T006 [US2] Обновить `merge_idea` в `backend/app/routers/moderator.py`: переносить `IdeaSupport` с сохранением `vote_type`, пересчитывать `target.support_count` и `target.against_count`, возвращать `transferred_supports`, `transferred_against`, `target_support_count`, `target_against_count`.
- [x] T007 [US1] [US2] Обновить `backend/app/seed.py` для покрытия всех 8 сфер (инициатива №7 про спортивную воркаут-площадку → `sport`; добавить 16-ю реалистичную инициативу Якутска в сфере `business` с полным RU + Саха текстом) и обновить счётчики в `backend/tests/test_critical.py` (`16` идей, `15` пинов, проверка всех 8 категорий) и `backend/tests/test_transparency_and_qa.py` (`len(by_category) == 8`).

### Phase A4: Верификация Track A

- [x] T008 [US1] [US2] Запустить полную проверку бэкенда (`pytest -v` в `backend/`) и убедиться в 100% зелёном прохождении всех старых и новых тестов (включая миграцию `0003 -> 0004 -> 0003 -> 0004`).

---

## Track B: Frontend (`app/` only) — Воркер B

> **Зона ответственности воркера B**: ТОЛЬКО файлы внутри `app/`. Файлы в `backend/` и `specs/` НЕ трогать.  
> **Обязательные инварианты (`app/src/lib/storefront.test.ts`)**:
> - **0 кириллицы** вне комментариев во всех компонентах и страницах `I18N_SCREENS`.
> - **0 сырых цветов Tailwind** (`bg-[#...]`, `text-blue-600` и т.п.) — ТОЛЬКО `yak-*` токены из `globals.css`.
> - Все `.yak-*` классы в `globals.css` строго внутри `@layer components`.
> - Сохранить `DICT.ru.homeStatDistricts === "округов Якутска"` и отсутствие `homeStatPeople`.
> - 0 «демо-текстов» из макета Figma («Демонстрационная версия», «примеры данных», «ИИ-иллюстрации» и т.п.).

### Phase B1: Визуальные токены, векторный герб, API-клиент и i18n (8 сфер + RU/Саха)

- [x] T009 [US1] [US4] Обновить `app/src/app/globals.css`:
  - Обновить палитру `:root` и `@theme inline` под серию Figma с синим гербом (`--yak-primary: #0b63b8`, `--yak-primary-hover: #09529a`, `--yak-primary-dark: #073f78`, `--yak-primary-50: #eef5fb`, `--yak-band-bg: #f3f7fc`, `--yak-footer-bg: #2c3a4b`, `--yak-footer-border: #3d4e63`, `--yak-footer-muted: #cbd5e1`, `--yak-border: #dce6f2`, `--yak-text: #162231`, `--yak-text-2: #526275`).
  - Добавить в `@layer components` переиспользуемые классы: `.yak-ornament-surface` (тонкий паттерн из `/images/ornament-yakut.svg`), `.yak-section-hero` (светло-голубая шапка раздела), `.yak-hero-card` и `.yak-hero-overlay` (контрастный оверлей для Hero, читаемый и при `data-hide-images="true"`).
  - Проверить и дополнить `html[data-color-scheme="bw|wb|blue"]` и `html[data-hide-images="true"]`, чтобы новые токены (`--yak-band-bg`, `--yak-footer-bg`, `--yak-footer-border`, `--yak-footer-muted`, `.yak-ornament-surface`, `.yak-hero-card`) полностью перекрашивались и скрывали декоративную графику в режиме 60+.
- [x] T010 [P] [US1] Создать векторный компонент `app/src/components/YakutskShieldLogo.tsx`: официальный синий щит с белой башней якутского острога (чёткий SVG на 100–150%, цвета строго через `yak-*` токены / `currentColor`, без кириллицы) + экспортировать декоративный силуэт башни `YakutskTowerWatermark` (`aria-hidden`, `data-decorative-media="true"`) для тёмного подвала.
- [x] T011 [P] [US2] [US3] Создать общий компонент `app/src/components/SectionHero.tsx`: светло-голубая шапка разделов «Идеи жителей» и «Рейтинг жителей» с «хлебными крошками» (`Главная / ...`), верхним синим кикером, жирным `H1`, подзаголовком, опциональной кнопкой CTA справа («Предложить идею») и лёгким якутским орнаментом.
- [x] T012 [P] [US1] [US2] Обновить `app/src/lib/api.ts`: добавить `IdeaVoteType = "for" | "against"`, поля `against_count: number` и `my_vote: IdeaVoteType | null` в `IdeaOut`, и обновить `supportIdea(ideaId: number, voteType: IdeaVoteType = "for")` с возвратом `{ idea_id, support_count, against_count, supported_by_me, my_vote }`.
- [x] T013 [US1] [US2] [US3] [US4] Обновить `app/src/lib/i18n.ts`:
  - Расширить `CATEGORIES` до **8 сфер** в порядке макета (`housing` «ЖКХ и энергетика», `transport` «Транспорт», `roads` «Передвижение по городу», `improvement` «Благоустройство», `social` «Социальная сфера», `business` «Предпринимательство», `ecology` «Экология», `sport` «Спорт`) с полными `ru`, `sah`, `descRu`, `descSah` (без техтерминов).
  - Добавить все новые ключи RU + качественные переводы на Саха тыла (не копии RU!) для: подписи логотипа, Hero Главной, кнопок «За» / «Против», вкладок участия на `/votes` («Все идеи», «Ещё не голосовал», «Мои голоса»), сортировки («Сначала популярные», «Сначала новые»), 3 карточек сводки на `/votes` и `/rating`, поиска на `/rating`, хлебных крошек, кикеров разделов, блока «Реализовано в Якутске» и ссылок тёмного подвала + кнопки «Наверх».
  - Сохранить `homeStatDistricts: "округов Якутска"` и отсутствие `homeStatPeople`.

### Phase B2: Единая шапка, тёмный подвал и карточки идей «За / Против»

- [x] T014 [US1] [US4] Обновить `app/src/components/SiteHeader.tsx` по макету Figma:
  - Белая шапка с мягкой нижней границей, `YakutskShieldLogo` + название «Якутск решает» и подпись «Идеи жителей для города».
  - Навигация по основным разделам (`Идеи жителей`, `Карта проектов`, `Итоги`, `Рейтинг жителей`), обведённая синяя кнопка «Версия для слабовидящих», пилюльный переключатель `RU | SA`, блок входа/профиля с аватаром, **обязательным счётчиком непросмотренных решений модератора** и доступом в кабинет модератора.
  - Аккуратное мобильное меню на ширине `360px+` (все кнопки `>= 48px`, без горизонтального скролла).
- [x] T015 [US1] [US4] Обновить `app/src/components/SiteFooter.tsx` по макету Figma:
  - Тёмный фон (`bg-yak-footer-bg`), `YakutskShieldLogo`, 3 колонки рабочих ссылок («Портал», «Участие», «Поддержка» — только реальные маршруты, 0 заглушек и 0 демо-пометок), блок призыва «Предложить идею», кнопка «Наверх ↑», и декоративный `YakutskTowerWatermark` справа.
- [x] T016 [US2] [US4] Обновить `app/src/components/IdeaVoteCard.tsx`, `app/src/components/IdeaDetailDialog.tsx` и `app/src/components/DirectDetailViews.tsx`:
  - Широкая светлая карточка идеи в стиле Figma: тег сферы, статус, округ, дата, заголовок, описание, миниатюры фото, официальный ответ / статус дубля.
  - Справа (на мобильном — внизу) парные кнопки **«За · N»** и **«Против · M»** (`min-h-12`): выбранная кнопка залита основным синим цветом и имеет `disabled` + `aria-pressed="true"`; противоположная активна и переключает голос; сохраняются `ShareButton` и открытие подробностей.
  - В `IdeaDetailDialog` и `DirectDetailViews` (страница `/ideas/[id]`) те же две кнопки «За / Против» синхронно обновляют `support_count`, `against_count`, `my_vote`, `supported_by_me`.

### Phase B3: Три утверждённых экрана Figma (Главная, Идеи жителей, Рейтинг жителей)

- [x] T017 [US1] [US4] Переработать `app/src/components/HomeClient.tsx` в точном порядке макета + решение Q2=B:
  1. **Панорамный Hero** (скруглённая карточка с фото Якутска + контрастный градиент `.yak-hero-overlay`, подзаголовок «Ваш город — ваше решение», H1 «Влияйте на развитие Якутска — предлагайте идеи и голосуйте», подпись «Один житель — один честный голос», синяя кнопка «Предложить идею»).
  2. **4 крупные синие цифры статистики** с иконками (строго реальные данные, 4-я карточка использует `homeStatDistricts` — «округов Якутска»).
  3. **Закреплённый Опрос №1** (решение `Q2=B` / `FR-006`): отдельный заметный светлый блок сразу под 4 цифрами статистики, использующий существующий `SurveyCard` с голосованием, защитой и квитанцией `YKT-*`.
  4. **Секция 8 городских сфер** («Предлагайте идеи по развитию города»): полоса `bg-yak-band-bg` с лёгким орнаментом, сетка **4×2** белых карточек (1 колонка на 360px, 2 на sm, 4 на lg), тонкие иконки из `lucide-react`, переход на `/propose?category=...` или `/votes?category=...`.
  5. **Блок оценки идей жителей** (до 3 широких карточек `IdeaVoteCard` с «За / Против» + кнопка «Посмотреть все» → `/votes`).
  6. **Карта проектов Якутска** («Результаты работы на карте Якутска»): фильтры сферы/округа, существующий `DistrictMap` слева (авто-fallback на 15 округов при недоступности карты или `hideImages`), прокручиваемый список проектов справа, карточка выбранного проекта ниже и переходы на `/map` и `/results`.
  7. **Блок «Реализовано в Якутске»** (вместо фиктивных новостей макета, `FR-009`): до **3** реальных карточек из `fetchResults()` с фото (или локальным фото-заглушкой из `/images/`), сферой, датой, заголовком, кратким описанием и ссылкой «Все итоги» → `/results`.
- [x] T018 [US2] [US4] Переработать `app/src/app/votes/page.tsx` («Идеи жителей») по макету Figma:
  - `SectionHero` («Главная / Идеи жителей», заголовок, подзаголовок, CTA «Предложить идею»).
  - `DecisionNoticeBanner` (сохранён без потерь для уведомлений о решениях модератора).
  - 3 карточки живых сводных цифр (активных предложений, всего оценок «За/Против», поддержано/реализовано или опросов).
  - Панель поиска + фильтры по **8 сферам**, округу, статусу, сортировке («Сначала популярные» / «Сначала новые»), быстрый фильтр «Мой округ» и «Только мои идеи».
  - Вкладки-фильтры участия: **«Все идеи»**, **«Ещё не голосовал»**, **«Мои голоса»** (с честным подсчётом по `my_vote`).
  - Закреплённые активные опросы (если есть) + список широких карточек `IdeaVoteCard` с поддержкой `handleVote(ideaId, voteType)` и редиректом гостя на `/login?next=/votes`.
- [x] T019 [US3] [US4] Переработать `app/src/app/rating/page.tsx` («Рейтинг жителей») по макету Figma:
  - `SectionHero` («Главная / Рейтинг жителей», заголовок, подзаголовок, CTA «Предложить идею»).
  - 3 карточки живых сводных цифр (участников в рейтинге, всего баллов / одобренных идей, всего голосов).
  - Обновлённая светлая инфоплашка **«Как начисляются баллы?»** строго с фактической формулой портала (`+10` за одобрение идеи, `+2` за голос с дневным лимитом `50` баллов, `+25` за «В плане работ», `+50` за «Реализовано»).
  - Строка поиска по имени участника (клиентская мгновенная фильтрация со счётчиком найденных и аккуратным пустым состоянием) + фильтр по округу + сортировка (по баллам / по идеям / по голосам).
  - Обновлённый нумерованный список лидеров с выделением текущего жителя («Вы»), бейджем ЕСИА/SMS, числом идей, голосов и баллов (адаптивно для `360px` и `1440px`).
- [x] T020 [P] [US1] Обновить комментарий/тексты для 8 категорий в `app/src/app/moderator/page.tsx` (если где-то захардкожено «6 категорий») и проверить отображение всех 8 сфер в `/propose`, `/map`, `/results` (все они уже читают `CATEGORIES` из `i18n.ts`).

### Phase B4: Тесты и верификация Track B

- [x] T021 [US4] Обновить `app/src/lib/storefront.test.ts`: добавить `components/YakutskShieldLogo.tsx` и `components/SectionHero.tsx` в `I18N_SCREENS`, добавить проверку `i18n.CATEGORIES.length === 8` (включая `business` и `sport`), а также проверку наличия новых ключей RU/SAH для «За / Против» и запрета фраз «Демонстрационная версия» / «ИИ-иллюстрации».
- [x] T022 [US1] [US2] [US3] [US4] Прогнать полную верификацию фронтенда в `app/`:
  - `npx tsc --noEmit`
  - `npx tsx src/lib/storefront.test.ts` (и все остальные `src/lib/*.test.ts`)
  - `npm run build`
  Убедиться в 0 ошибках сборки, 0 нарушениях i18n/цветов/слоёв CSS.

---

## Track C: Joint Contract Parity & Final Readiness (после завершения A и B)

- [x] T023 Сверка контракта `backend/` ↔ `app/`: убедиться, что коды 8 категорий, поля `IdeaOut` (`against_count`, `my_vote`, `supported_by_me`), `POST /api/ideas/{id}/support` (`vote_type`) и `ModeratorMergeOut` полностью совпадают.
- [x] T024 Повторный прогон `pytest -v` (`backend/`) + `npx tsc --noEmit` + `storefront.test.ts` + `npm run build` (`app/`) на объединённом состоянии worktree `feat-005-figma-redesign`.
- [x] T025 Отчёт владельцу в чате и Orca Item с результатами проверок и запросом разрешения на commit / merge в `main` / выкатку на боевой VPS (`87.239.110.171` + `alembic upgrade head`).

---

## Dependencies & Execution Order

- **Track A (`T001–T008`)** и **Track B (`T009–T022`)** полностью независимы по файлам и запускаются **параллельно** сразу после подтверждения владельца.
- Внутри Track A: `T001 (RED)` → `T002–T004` → `T005–T007` → `T008 (GREEN)`.
- Внутри Track B: `T009–T013` → `T014–T016` → `T017–T020` → `T021–T022`.
- **Track C (`T023–T025`)** выполняется после завершения обоих воркеров.
