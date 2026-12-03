# Implementation Plan: Перенос обновлённого визуального стиля портала (серия с синим гербом Якутска)

**Branch**: `feat-005-figma-redesign` | **Date**: 2026-12-03 | **Spec**: [spec.md](./spec.md)  
**Input**: Feature specification from `/specs/005-figma-blue-shield-ui/spec.md` (решения `/speckit.clarify`: `1B-2B-3B`)

## Summary

Переносим утверждённую серию макетов Figma с официальным синим гербом Якутска (башня острога в синем щите) для трёх ключевых экранов — **Главная (`/`)**, **Идеи жителей (`/votes`)** и **Рейтинг жителей (`/rating`)** — вместе с обновлённой светлой шапкой и тёмным подвалом для всего портала. На Главной блок «Новости» подключается к реальным опубликованным проектам и решениям мэрии (`/api/results`), а закреплённый **Опрос №1** с защитой «1 житель = 1 голос» и выдачей квитанции `YKT-*` размещается заметным блоком сразу под 4 живыми цифрами статистики (выше сетки сфер).

Для выполнения уточнённых продуктовых решений (`1B-2B-3B`) выполняются две минимальные точечные доработки бэкенда и БД (миграция Alembic `0004_idea_votes_and_categories`):
1. Расширение канонического справочника городских сфер с 6 до **8** (`housing`, `transport`, `roads`, `improvement`, `social`, `business`, `ecology`, `sport`) сквозным образом (валидация, классификатор/LLM, seed, аналитика модератора, RU/Саха словарь и фильтры).
2. Поддержка полноценной переключаемой оценки идей **«За / Против»** (`ideas.against_count` + `idea_supports.vote_type`) с сохранением `UniqueConstraint(idea_id, phone_normalized)`, идемпотентностью повторного нажатия, атомарным переключением голоса без дублирования, переносом обоих типов голосов при слиянии дублей (`merge_idea`) и 100% обратной совместимостью существующих клиентов и голосов.

## Architecture & Flow (Mermaid)

```mermaid
flowchart LR
  U["Житель / Гость"] --> SH["SiteHeader (синий герб + ГОСТ 60+ + RU/SA)"]
  SH --> H["Главная / (Hero -> 4 цифры -> Опрос №1 -> 8 сфер -> Идеи -> Карта -> Итоги)"]
  SH --> V["Идеи жителей /votes (шапка -> 3 цифры -> 8 сфер -> вкладки -> За/Против)"]
  SH --> R["Рейтинг /rating (шапка -> 3 цифры -> правила баллов -> поиск -> лидеры)"]
  H & V --> IVC["IdeaVoteCard + IdeaDetailDialog (За / Против)"]
  H --> SRV["SurveyCard (Опрос №1 + квитанция YKT-*)"]
  H --> RES["GET /api/results (до 3 реальных карточек)"]
  IVC --> API["POST /api/ideas/{id}/support {vote_type}"]
  API --> DB["PostgreSQL 0004 (ideas.against_count, idea_supports.vote_type)"]
  H & V & R --> SF["SiteFooter (тёмный подвал + силуэт башни + Наверх)"]
```

## Technical Context

**Language/Version**: Backend — Python 3.12 (FastAPI, SQLAlchemy 2.x async, Alembic, Pydantic v2); Frontend — TypeScript 5 / Next.js 16 (App Router, Tailwind CSS v4)  
**Primary Dependencies**: Существующие зависимости проекта (добавлять новые пакеты запрещено; логотип, башня острога и орнамент — чистый inline/static SVG, иконки — уже установленный `lucide-react`)  
**Storage**: PostgreSQL 16 (prod VPS) + SQLite/aiosqlite (unit/integration tests); текущая ревизия Alembic: `0003_receipts_district_and_ai_settings` (`alembic_version.version_num` = `VARCHAR(64)`) → новая `0004_idea_votes_and_categories`  
**Testing**: Backend — `pytest` (`backend/tests/test_critical.py`, `test_transparency_and_qa.py`, новый `test_idea_votes_and_categories.py`); Frontend — `npx tsc --noEmit`, `npx tsx src/lib/storefront.test.ts` + все существующие `*.test.ts`, `npm run build`  
**Target Platform**: Web (desktop 1440px, tablet 768px, mobile 360px+), Docker Compose на VPS (`87.239.110.171`)  
**Project Type**: Full-stack monorepo (`backend/` + `app/`)  
**Performance Goals**: Без добавления лишних сетевых запросов на Главной (используются уже выполняемые запросы `fetchSurveys`, `fetchIdeas`, `fetchResults`, `fetchDistricts`, `fetchIdeaMapPins`), переключение «За / Против» < 150 мс  
**Constraints**:
- Жёсткое соблюдение `app/src/lib/storefront.test.ts`:
  - **0 кириллических литералов** вне комментариев во всех файлах `I18N_SCREENS` (все строки строго в `DICT` в `app/src/lib/i18n.ts` с 100% паритетом ключей RU/SAH; любая строка RU `>= 20` символов имеет собственный перевод на Саха тыла, не копию RU).
  - **0 сырых цветов Tailwind** (`bg-[#...]`, `text-blue-600`, `bg-slate-800` и т.п.) в `ALIGNED_SCREENS` — все цвета строго через `--yak-*` / `--color-yak-*` токены в `app/src/app/globals.css`, чтобы все 3 контрастные схемы ГОСТ 60+ автоматически перекрашивали интерфейс.
  - Все `.yak-*` классы в `globals.css` строго внутри `@layer components` (вне слоёв — только `html[data-*]` a11y-правила).
  - Сохранить `DICT.ru.homeStatDistricts === "округов Якутска"` и отсутствие `homeStatPeople` в `DICT.ru`.
  - **0 служебных / демо-слов и HTTP-кодов** (`Mock`, `OAuth`, `API`, `БД`, `400..504`, «Демонстрационная версия», «ИИ-иллюстрации» и т.п.).
- Все кнопки и интерактивы не менее `48×48px`; корректная работа `data-hide-images`, масштабов `100/125/150%` и 3 контрастных схем (`normal`, `bw`, `wb`, `blue`).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Принцип Конституции (`.specify/memory/constitution.md`) | Статус | Как обеспечивается в плане |
|---|---|---|
| I. Соответствие ТЗ и канону (15 округов, телефон/ЕСИА, Haversine, ONNX) | PASS | Не трогаем авторизацию, квитанции `YKT-*`, Haversine, ONNX и 15 округов; расширяем только канонический список категорий (6→8) и оценку идей «За/Против». |
| II. Честный голос 1 житель = 1 голос (БД UNIQUE + аудит) | PASS | Опрос №1 поднят прямо под 4 цифры статистики на Главной; для идей сохранён `UniqueConstraint(idea_id, phone_normalized)` — 1 активный голос на жителя, переключение без дублирования, без накрутки баллов. |
| III. Чистота витрины и человеческий язык RU/Саха (0 кодов/техтерминов/демо) | PASS | Все строки через `i18n.ts` (RU + Саха), 0 «демо/ИИ-иллюстраций» из макета, проверка `storefront.test.ts` расширена на новые компоненты и ключи. |
| IV. Доступность 60+ (ГОСТ Р 52872-2019) и мобильность 360px+ | PASS | Все новые цвета только через `--yak-*` токены + переопределения для 3 контрастных схем; `data-decorative-media` для фото Hero и орнаментов; `min-h-12` (`48px`), 0 горизонтального скролла на 360px. |
| V. Прозрачность и проверяемость (152-ФЗ, протоколы, аудит) | PASS | Никаких изменений в 152-ФЗ маскировании, `protocol.xlsx`, поиске квитанций и 6 вкладках `/moderator` (аналитика автоматически расширена до 8 сфер). |
| VI. Минимализм и дисциплина (Ponytail + Spec Kit + TDD) | PASS | 0 новых npm/pip зависимостей, переиспользуем существующие `SurveyCard`, `DistrictMap`, `DecisionNoticeBanner`, `ShareButton`, `IdeaDetailDialog`; 1 миграция Alembic `0004`, чёткое разделение треков A/B. |

## Visual Design Tokens & Asset Map (из 3 утверждённых макетов Figma — серия синий герб)

Все новые токены добавляются в `app/src/app/globals.css` (`@theme inline`, `:root` и `html[data-color-scheme=...]`):

| Токен CSS | Светлая тема (Figma) | Назначение |
|---|---|---|
| `--yak-primary` | `#0b63b8` | Синий герб Якутска, основные CTA-кнопки («Предложить идею», активная «За / Против»), крупные синие цифры статистики, активные вкладки |
| `--yak-primary-hover` | `#09529a` | Hover основных кнопок |
| `--yak-primary-dark` | `#073f78` | Акцентный тёмно-синий текст и иконки на светлых плашках |
| `--yak-primary-50` | `#eef5fb` | Светло-голубой фон шапок разделов (`/votes`, `/rating`), активных табов, инфоплашек |
| `--yak-band-bg` | `#f3f7fc` | Мягкая светло-голубая полоса под секциями («Предлагайте идеи…», «Результаты работы на карте…») |
| `--yak-footer-bg` | `#2c3a4b` | Тёмный сланец-подвал из макета (в контрастных темах переопределяется под тему!) |
| `--yak-footer-border` | `#3d4e63` | Разделитель нижней строки подвала |
| `--yak-footer-muted` | `#cbd5e1` | Вторичный текст и ссылки подвала (контраст > 7:1 на `#2c3a4b`) |
| `--yak-bg` | `#ffffff` (основная подложка страниц) / `#f6f9fc` (вторичная) | Чистая светлая поверхность макетов |
| `--yak-border` | `#dce6f2` | Мягкая светло-синяя рамка карточек и полей |
| `--yak-text` | `#162231` | Основной тёмный текст заголовков и контента |
| `--yak-text-2` | `#526275` | Вторичный текст, подписи, метаданные |

**Графические ассеты (без внешних CDN и без водяных знаков):**
1. **Синий герб Якутска (башня острога в синем щите)** — новый компактный SVG-компонент `app/src/components/YakutskShieldLogo.tsx` (чистый векторный щит с белой острожной башней по загруженному эталону, чёткий на любом масштабе 100–150%, использует `fill-yak-primary` и `currentColor` для контрастных тем).
2. **Силуэт башни острога в подвале** — декоративный полупрозрачный SVG (`aria-hidden`, `data-decorative-media="true"`) справа в `SiteFooter.tsx`, автоматически скрывается при `data-hide-images="true"`.
3. **Лёгкий якутский геометрический орнамент** — переиспользуем существующий `app/public/images/ornament-yakut.svg` как тонкий фоновый паттерн в светло-голубых шапках разделов (`/votes`, `/rating`) и в полосе 8 сфер (класс `.yak-ornament-surface` в `@layer components`, скрывается в `data-hide-images="true"`).
4. **Фотографии Главной** — переиспользуем уже проверенные локальные фото из `app/public/images/` (`hero-dream-city.jpg` для панорамного Hero с тёмным градиентом-оверлеем `.yak-hero-overlay` и `data-decorative-media`, а для карточек реализованных проектов — реальные `after_photo_url` / `before_photo_url` из `/api/results` с аккуратным локальным fallback-фото из `app/public/images/news-crosswalk.jpg` / `hero-bus-stop.jpg` / `gallery-longevity.jpg`).

## Project Structure

### Documentation (this feature)

```text
specs/005-figma-blue-shield-ui/
├── spec.md                  # Утверждённая спецификация (Clarified, 1B-2B-3B)
├── checklists/
│   └── requirements.md      # 16/16 пройдено
├── plan.md                  # Этот файл (архитектура, токены, карта файлов)
├── data-model.md            # Миграция 0004, схема 8 категорий и «За / Против»
├── contracts/
│   └── api.md               # Замороженный контракт API между Track A и Track B
└── tasks.md                 # Разбивка задач строго по непересекающимся трекам A/B/C
```

### Source Code (strictly disjoint tracks for parallel workers)

```text
# TRACK A — Backend only (backend/)
backend/
├── alembic/versions/
│   └── 0004_idea_votes_and_categories.py   # NEW: ideas.against_count, idea_supports.vote_type
├── app/
│   ├── models.py                           # EDIT: Idea.against_count, IdeaSupport.vote_type
│   ├── schemas.py                          # EDIT: CategoryCode (8), IdeaVoteIn, IdeaVoteOut, IdeaOut (against_count, my_vote)
│   ├── llm_adapter.py                      # EDIT: CANONICAL_CATEGORIES (8), CATEGORY_LABELS/ALIASES/KEYWORDS, LLM prompt
│   ├── moderation.py                       # EDIT: VALID_CATEGORIES = set(CANONICAL_CATEGORIES)
│   ├── seed.py                             # EDIT: 8-category coverage (idea #7 -> sport + business idea #16)
│   └── routers/
│       ├── public.py                       # EDIT: build_idea_out (against_count, my_vote), support_idea (for/against switch)
│       └── moderator.py                    # EDIT: merge_idea (transfer both vote_type & recalc counts)
└── tests/
    ├── test_critical.py                    # EDIT: 16 seeded ideas (15 pins) + 8 categories assertion
    ├── test_transparency_and_qa.py         # EDIT: assert len(by_category) == 8
    └── test_idea_votes_and_categories.py   # NEW: TDD tests for За/Против, switch, idempotency, merge, 8 categories, migration roundtrip

# TRACK B — Frontend only (app/)
app/
├── src/
│   ├── app/
│   │   ├── globals.css                     # EDIT: Figma blue-shield tokens, dark footer tokens, .yak-ornament-surface, .yak-hero-banner, a11y overrides (all inside @layer components)
│   │   ├── votes/page.tsx                  # EDIT: Blue section hero, 3 summary stat cards, 8-sphere filter, sort + participation tabs (Все / Ещё не голосовал / Мои голоса), My District, banner, За/Против cards
│   │   ├── rating/page.tsx                 # EDIT: Blue section hero, 3 summary stat cards, actual points formula box (+10/+2(50/д)/+25/+50), search + district/sort filters, leader list
│   │   └── moderator/page.tsx              # EDIT: comment/display polish for 8 categories (analytics already dynamic via API)
│   ├── components/
│   │   ├── YakutskShieldLogo.tsx           # NEW: Official blue shield with Yakutsk ostrog tower SVG (a11y-safe)
│   │   ├── SectionHero.tsx                 # NEW: Shared light-blue section header with breadcrumbs, ornament, H1, subtitle, CTA
│   │   ├── SiteHeader.tsx                  # EDIT: Light Figma header (blue shield logo + subtitle, clean nav, a11y outlined btn, RU|SA pill, profile avatar + unread badge + mod entry)
│   │   ├── SiteFooter.tsx                  # EDIT: Dark slate Figma footer (blue shield logo, 3 nav cols, CTA, Наверх ↑, ostrog tower SVG watermark)
│   │   ├── IdeaVoteCard.tsx                # EDIT: Wide Figma card layout + paired За / Против buttons (active filled & disabled, opposite switches) + ShareButton
│   │   ├── IdeaDetailDialog.tsx            # EDIT: Paired За / Против buttons synced with IdeaOut (my_vote, against_count)
│   │   ├── DirectDetailViews.tsx           # EDIT: Paired За / Против buttons on /ideas/[id]
│   │   └── HomeClient.tsx                  # EDIT: Full Figma Home order: Panoramic Hero -> 4 live stats -> Protected Survey #1 -> 8 spheres 4×2 -> 3 wide За/Против ideas -> Map + filters + list + selected card -> 3 real /api/results cards
│   └── lib/
│       ├── api.ts                          # EDIT: IdeaOut (against_count, my_vote), IdeaVoteType, supportIdea(ideaId, voteType?)
│       ├── i18n.ts                         # EDIT: CATEGORIES (8 spheres RU/SAH + icons/descriptions), all new DICT keys RU/SAH (100% parity, 0 dev tokens)
│       └── storefront.test.ts              # EDIT: Add YakutskShieldLogo.tsx, SectionHero.tsx to I18N_SCREENS; verify 8 categories & new RU/SAH keys
```

**Structure Decision**: Используется существующая структура `backend/` + `app/` без создания новых пакетов или микросервисов. Новых компонентов ровно два и оба строго переиспользуемые (`YakutskShieldLogo` используется в шапке и подвале; `SectionHero` используется на `/votes` и `/rating`), что соответствует правилу Ponytail.

## Parallelization & Risk Mitigation

- **Disjoint Ownership**: Track A касается **только** `backend/`, Track B касается **только** `app/`. Контракт заморожен в `contracts/api.md` до старта обоих воркеров.
- **Backward Compatibility**: `POST /api/ideas/{id}/support` принимает тело опционально (`vote_type: "for" | "against" = "for"`), поэтому любые старые вызовы без тела продолжают работать как голос «За» и возвращают `supported_by_me: my_vote == "for"` наряду с новыми полями `against_count` и `my_vote`.
- **No Raw Colors / No Cyrillic Trap**: Track B обязан проверять `npx tsx src/lib/storefront.test.ts` после каждого значимого изменения — этот тест автоматически ловит сырые цвета, кириллицу в `.tsx`, непереведённые длинные строки Саха и неслойные `.yak-*` правила в `globals.css`.
- **Zero Production Data Loss**: Миграция `0004` использует `server_default="0"` для `ideas.against_count` и `server_default="for"` для `idea_supports.vote_type`, поэтому на боевом VPS все существующие голоса автоматически становятся голосами «За» без потери данных.

## Complexity Tracking

Отклонений от Конституции нет — дополнительных уровней абстракции, новых библиотек или сервисов не вводится.
