# Implementation Plan: Переход на финальную версию дизайна портала (боковое меню + мобильный нижний бар)

**Branch**: `feat-006-final-sidebar-app` | **Date**: 2026-12-03 | **Spec**: [spec.md](./spec.md)  
**Input**: Feature specification from `/specs/006-final-sidebar-app/spec.md` (решения `/speckit.clarify`: `1A-2A-3A`)

## Summary

Переводим портал «Якутск решает» на финальную компактную архитектуру веб-приложения из 20 экранов Figma (`Page-1..19`):
- **Оболочка (`PageShell` → `AppSidebar` + `MobileBottomBar`):** на десктопе — постоянная сворачиваемая левая боковая панель шириной `240px` (`72px` в свёрнутом виде) с тёмной карточкой профиля/входа (с сохранением бейджа непросмотренных решений и доступа в `/moderator`), кнопкой «Свернуть меню», синей кнопкой **«Предложить идею»**, 5 разделами навигации, и нижней зоной («Помощь», «Версия для слабовидящих», `RU | SA`, синий герб). На смартфоне (`< lg`, от `360px`) — компактная верхняя полоса с гербом + фиксированная нижняя панель с кнопкой **«Предложить идею»**, кнопкой меню-шторки и 5 крупными вкладками разделов.
- **12 канонических направлений (`1A`):** расширяем справочник с 8 до 12 направлений 1-в-1 с финальным макетом (`roads`, `transport`, `housing`, `improvement`, `ecology`, `accessibility`, `education`, `social`, `culture`, `sport`, `business`, `safety`) **без миграции БД** (столбец `category` уже `VARCHAR(32)`, все прежние коды сохраняются обратно совместимыми).
- **Главная (`/`, `2A`):** мягкий фон `#F6F9FC`, резной голубой якутский орнамент сверху и снизу (извлечённый напрямую из `Page-1.svg`), приветственная карточка «Ваш город — ваше решение» с 4 живыми показателями, сетка `3×4` из 12 белых карточек направлений «С чего начнём?» и сразу под ней — закреплённый **Защищённый Опрос №1** с квитанцией `YKT-*`.
- **Модальное окно «Предложить идею» (`3A`) + 4 рабочих экрана:** единый переиспользуемый компонент `ProposeIdeaForm` работает и внутри глобального модального окна `ProposeIdeaModal` (по клику на синюю кнопку из любого экрана), и на прямой странице `/propose`; обновлены «Оценить идею» (`/votes`, добавлена пагинация + выбор числа на странице), полноэкранная «Карта проектов» (`/map` со всплывающей карточкой поверх карты), «Итоги» (`/results`, сетка `2×2` с реальными проектами и кнопкой «Наверх ↑») и «Рейтинг жителей» (`/rating` с якутским узором, квадратными значками мест и раскрывающимся блоком «Как начисляются баллы?»).

## Architecture & Flow (Mermaid)

```mermaid
flowchart LR
  U["Житель / Модератор"] --> PS["PageShell (AppSidebar 240px + MobileBottomBar 360px+)"]
  PS -->|"+ Предложить идею"| PM["ProposeIdeaModal (общая ProposeIdeaForm)"]
  PS -->|"? Помощь"| HM["HelpDialog (справка RU/SAH)"]
  PS --> H["Главная / (Узор + 4 цифры + 12 направлений + Опрос №1)"]
  PS --> V["Оценить идею /votes (За/Против + вкладки + пагинация)"]
  PS --> M["Карта проектов /map (фильтры + full-height карта + popup)"]
  PS --> RES["Итоги /results (2x2 реальные проекты + Наверх)"]
  PS --> R["Рейтинг /rating (Узор + 3 цифры + Топ + аккордеон баллов)"]
  H & V & M & PM --> API["FastAPI Backend (12 CategoryCode, 0 миграций БД)"]
  API --> DB["PostgreSQL 16 (ideas, surveys, votes, receipts)"]
```

## Technical Context

**Language/Version**: Backend — Python 3.12 (FastAPI, SQLAlchemy 2.x, Pydantic v2); Frontend — TypeScript 5 / Next.js 15 / React 19 / Tailwind CSS v4  
**Primary Dependencies**: Существующие зависимости проекта (0 новых npm/pip пакетов; переиспользуем `lucide-react`, `Dialog` / `Sheet` из `@/components/ui/*`, `SurveyCard`, `DistrictMap`, `IdeaVoteCard`, `IdeaDetailDialog`, `DecisionNoticeBanner`, `ShareButton`, `AccessibilityButton`)  
**Storage**: PostgreSQL 16 (VPS) + SQLite (pytest); **миграция Alembic не требуется** — столбцы `ideas.category` и `surveys.category` уже имеют тип `VARCHAR(32)` без enum/check-ограничения в БД, все прежние 8 кодов сохраняются.  
**Testing**: Backend — `pytest -v` (`37+` тестов, обновлённые ассерты на `12` категорий); Frontend — `npx tsc --noEmit`, `npx tsx src/lib/storefront.test.ts`, `errors.test.ts`, `phone.test.ts`, `ymaps.test.ts`, `npm run build`  
**Constraints**:
- Строгое соблюдение `app/src/lib/storefront.test.ts`:
  - **0 кириллических литералов** вне комментариев во всех файлах `I18N_SCREENS` (все новые компоненты оболочки и модалок добавляются в `I18N_SCREENS`!).
  - **0 сырых цветов Tailwind** (`bg-[#...]`, `bg-slate-800` и т.п.) во всех `ALIGNED_SCREENS` — только `--yak-*` токены в `globals.css`.
  - Все `.yak-*` классы в `globals.css` строго внутри `@layer components`.
  - Сохранить `DICT.ru.homeStatDistricts === "округов Якутска"` (4-я цифра на Главной), отсутствие `homeStatPeople`, 100% паритет RU/SAH (для каждой строки `>= 20` символов собственный якутский перевод) и 0 «демо»/dev-меток («Демо · данные в этом браузере», «Городская платформа · демо», «Файлы сохраняются в этом браузере»).
- Сохранить все 6 улучшений контраста/ритма/типографики из `17d7eab` (глубокий чернильный текст `#16202A`, `tabular-nums`, чёткие рамки `#CBD5E1`, 2px синяя рамка на Опросе №1, `Manrope`, `>= 48px` кнопки, ГОСТ 60+ `100/125/150%` и 3 контрастные схемы).
- При `fontSize > 100` (125%/150% в режиме 60+) боковая панель на узких экранах (`< 2xl`) автоматически сворачивается/переходит в мобильную шторку, чтобы рабочая область не зажималась.

## Constitution Check

| Принцип Конституции | Статус | Как обеспечивается |
|---|---|---|
| I. Соответствие ТЗ и канону (15 округов, телефон/ЕСИА, Haversine, ONNX) | PASS | Бизнес-логика авторизации, квитанций, Haversine 300 м, ONNX и 15 округов не затрагивается; справочник направлений расширяется обратно совместимо (8→12). |
| II. Честный голос 1 житель = 1 голос | PASS | Опрос №1 с квитанцией `YKT-*` размещён на Главной сразу под 12 направлениями; «За / Против» по идеям остаётся с БД `UNIQUE`. |
| III. Чистота витрины RU/Саха (0 демо/кодов/техтерминов) | PASS | Все 12 направлений, боковое меню, мобильный бар, справка «Помощь» и модалка подачи на 100% в `i18n.ts` (RU + Саха), 0 «демо»-пометок из Figma. |
| IV. Доступность 60+ (ГОСТ Р 52872-2019) и мобильность 360px+ | PASS | Все токены новой оболочки в `globals.css` перекрашиваются в 3 схемах; резной узор скрывается при `data-hide-images="true"`; все кнопки `>= 48px`; на 360px рабочая область имеет `pb-40` чтобы нижний бар не перекрывал контент. |
| V. Прозрачность (152-ФЗ, протоколы, 6 вкладок `/moderator`) | PASS | Аналитика модератора автоматически показывает все 12 направлений; 6 вкладок, поиск квитанций и Excel/PDF протоколы не меняются. |
| VI. Минимализм и дисциплина (Ponytail + Spec Kit + TDD) | PASS | 0 новых зависимостей; 1 общая `ProposeIdeaForm` для модалки и `/propose`; 0 миграций БД; строго непересекающиеся треки A (`backend/`) и B (`app/`). |

## Visual Assets & Layout Tokens (извлечённые из финальных Figma SVG)

- **Резной голубой якутский орнамент-волна:** `C:\Users\PC\.gemini\antigravity-cli\brain\de17857c-0dcf-4fdd-94dd-1e93ef6d33d3\scratch\figma_006_assets\p1_image0_492_584.png` (`1443×83`, `15 KB`) → копируется в `app/public/images/yakutsk-wave-ornament.png`, оформляется в `.yak-wave-ornament` (top `112px`, bottom `128px`, `data-decorative-media="true"`, скрывается при `data-hide-images="true"`).
- **4-е резервное фото Якутска для «Итогов» (воркаут-площадка):** `...\scratch\figma_006_assets\p8_image3_492_4712.jpg` → копируется в `app/public/images/result-sport-figma.jpg` (в пару к уже имеющимся `result-park-figma.jpg`, `result-sidewalk-figma.jpg`, `result-busstop-figma.jpg`).
- **Новые CSS-токены в `globals.css`:**
  - `--yak-workspace-bg: #f6f9fc` (фон правой рабочей области)
  - `--yak-sidebar-bg: #ffffff` (фон боковой панели и мобильного нижнего бара)
  - `--yak-profile-card-bg: #314158` (тёмная карточка профиля в верхней части сайдбара; в контрастных темах ГОСТ 60+ переопределяется под схему!)
- **Размеры оболочки:**
  - Десктоп (`lg+`): левая боковая панель `w-[240px]` (`w-[76px]` в свёрнутом состоянии, состояние сохраняется в `localStorage`), фиксирована по высоте экрана (`sticky top-0 h-screen`), правая рабочая область `flex-1 min-w-0 bg-yak-workspace-bg`.
  - Мобильный (`< lg`, от `360px`): верхняя компактная полоса `h-14` с `YakutskShieldLogo` + названием (без слова «демо»), снизу фиксированный `MobileBottomBar`: строка 1 — синяя кнопка «Предложить идею» (`flex-1 min-h-12`) + тёмная квадратная кнопка меню-шторки (`h-12 w-12 bg-yak-profile-card-bg text-white`); строка 2 — 5 равных вкладок (`grid-cols-5`, каждая `min-h-12`, иконка + короткая подпись).

## Project Structure (strictly disjoint tracks)

```text
# TRACK A — Backend only (backend/)
backend/
├── app/
│   ├── llm_adapter.py             # EDIT: 12 CANONICAL_CATEGORIES, CATEGORY_LABELS (RU/SAH), CATEGORY_ALIASES, CATEGORY_KEYWORDS, LLM prompt
│   ├── schemas.py                 # EDIT: CategoryCode Literal (12 codes)
│   ├── seed.py                    # EDIT: 12-direction coverage (re-categorize matching existing ideas + 4 realistic Yakutsk ideas for accessibility/education/culture/safety)
│   └── moderation.py              # (уже читает VALID_CATEGORIES = set(CANONICAL_CATEGORIES) — проверить!)
└── tests/
    ├── test_critical.py           # EDIT: обновить счётчики seed (20 идей, 19 пинов) и проверку 12 направлений
    ├── test_transparency_and_qa.py # EDIT: assert len(by_category) == 12
    └── test_idea_votes_and_categories.py # EDIT: проверка всех 12 направлений (подача, фильтр, классификатор, аналитика)

# TRACK B — Frontend only (app/)
app/
├── public/images/
│   ├── yakutsk-wave-ornament.png  # NEW (из p1_image0_492_584.png)
│   └── result-sport-figma.jpg     # NEW (из p8_image3_492_4712.jpg)
└── src/
    ├── app/
    │   ├── globals.css            # EDIT: --yak-workspace-bg, --yak-sidebar-bg, --yak-profile-card-bg + .yak-wave-ornament + 3 a11y схемы
    │   ├── propose/page.tsx       # EDIT: тонкая обёртка PageShell + общий ProposeIdeaForm (без дублирования логики)
    │   ├── votes/page.tsx         # EDIT: «Оценить идею» внутри новой оболочки (убрать SectionHero, добавить пагинацию + «На странице», оставить За/Против, вкладки, Мой округ, баннер)
    │   ├── map/page.tsx           # EDIT: «Карта проектов» — фильтры сверху + полноразмерная карта + всплывающая карточка проекта поверх правого нижнего угла карты (с фото и закрытием)
    │   ├── results/page.tsx       # EDIT: «Итоги» — сетка 2×2 крупных фото-карточек реальных проектов + кнопка «Наверх ↑»
    │   ├── rating/page.tsx        # EDIT: «Рейтинг жителей» — верхний и нижний yakutsk-wave-ornament, 3 карточки цифр, фильтры, квадратные значки мест, аккордеон «Как начисляются баллы?»
    │   └── moderator/page.tsx     # EDIT: адаптация ширины внутри новой оболочки + отображение 12 направлений
    ├── components/
    │   ├── PageShell.tsx          # EDIT: новая оболочка Sidebar (десктоп) + MobileHeader & MobileBottomBar (мобилка) + общие ProposeIdeaModal и HelpDialog
    │   ├── AppSidebar.tsx         # NEW: левая сворачиваемая боковая панель (профиль/вход + unread badge + модератор, «Свернуть меню», «Предложить идею», 5 разделов, Помощь, 60+, RU|SA, герб)
    │   ├── MobileBottomBar.tsx    # NEW: мобильная верхняя полоса + нижняя фиксированная панель («Предложить идею» + шторка меню + 5 вкладок)
    │   ├── ProposeIdeaForm.tsx    # NEW: общая форма подачи идеи (12 направлений, фото до 5, округ/точка на карте, чекбокс правил модерации) + ProposeIdeaModal
    │   ├── HelpDialog.tsx         # NEW: модальное окно «Помощь» (как работает портал, модерация до публикации, квитанция голоса, правила)
    │   ├── HomeClient.tsx         # EDIT: Главная по Page-1 (якутский волнистый узор сверху/снизу, белая карточка с 4 живыми цифрами, сетка 3×4 из 12 направлений «С чего начнём?» + сразу ниже закреплённый Опрос №1)
    │   └── IdeaVoteCard.tsx       # EDIT: чистые белые карточки идей по Page-4 (`bg-yak-surface border-yak-border`) с квадратными кнопками За/Против справа
    └── lib/
        ├── i18n.ts                # EDIT: CATEGORIES (12 направлений RU/SAH в порядке макета), все новые ключи боковой панели, нижней панели, пагинации, справки «Помощь», аккордеона баллов
        └── storefront.test.ts     # EDIT: добавить новые компоненты в I18N_SCREENS, assert CATEGORIES.length === 12, проверить отсутствие «демо»-фраз нового макета
```

## Complexity Tracking

Отклонений от Конституции нет: 0 новых зависимостей, 0 миграций БД, существующие `SiteHeader.tsx` / `SiteFooter.tsx` / `SectionHero.tsx` остаются неиспользуемыми или очищаются аккуратно в `storefront.test.ts` без поломки импортов.
