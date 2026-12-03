# API Contract: Spec Kit 006 — 12 городских направлений

**Status**: Frozen for Track A (`backend/`) and Track B (`app/`) parallel implementation.  
**Backward Compatibility**: 100% — формат всех эндпоинтов не меняется, расширяется только допустимый перечень `CategoryCode` (8 → 12).

---

## 1. Обновлённый `CategoryCode` (12 значений)

```ts
export type CategoryCode =
  | "roads"
  | "transport"
  | "housing"
  | "improvement"
  | "ecology"
  | "accessibility"
  | "education"
  | "social"
  | "culture"
  | "sport"
  | "business"
  | "safety";
```

Принимается без изменений в:
- `POST /api/ideas` (подача идеи из `ProposeIdeaModal` и `/propose`)
- `GET /api/ideas?category=<code>`
- `GET /api/ideas/map?category=<code>`
- `GET /api/surveys?category=<code>`
- `PATCH /api/moderator/ideas/{id}`
- `POST /api/moderator/surveys`

## 2. Аналитика модератора (`GET /api/moderator/analytics`)

- Поле `by_category` возвращает ровно **12** строк в каноническом порядке `CANONICAL_CATEGORIES` (`roads`, `transport`, `housing`, `improvement`, `ecology`, `accessibility`, `education`, `social`, `culture`, `sport`, `business`, `safety`) с `code`, `label_ru`, `label_sah`, `ideas_count`.

## 3. Все прочие контракты без изменений

- `POST /api/ideas/{id}/support` (`{ "vote_type": "for" | "against" }`) и `IdeaOut` (`support_count`, `against_count`, `supported_by_me`, `my_vote`) — без изменений.
- `GET /api/results` — без изменений (питает сетку `2×2` на странице `/results`).
- `GET /api/surveys` и `POST /api/surveys/{id}/vote` — без изменений (питает закреплённый Опрос №1 на Главной и `/votes`).
- `GET /api/leaderboard` — без изменений (питает «Рейтинг жителей» `/rating`).
- `POST /api/ideas` + `POST /api/ideas/{id}/photos` — без изменений (питает `ProposeIdeaModal` и `/propose`, до 5 фото).
