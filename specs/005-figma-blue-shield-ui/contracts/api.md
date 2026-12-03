# API Contract: Spec Kit 005 — 8 городских сфер и оценка идей «За / Против»

**Status**: Frozen for Track A (`backend/`) and Track B (`app/`) parallel implementation.  
**Backward Compatibility**: 100% — все существующие эндпоинты и форматы запросов продолжают работать без поломки.

---

## 1. Общие типы

### 1.1 `CategoryCode` (расширено с 6 до 8 значений)

```ts
export type CategoryCode =
  | "housing"
  | "transport"
  | "roads"
  | "improvement"
  | "social"
  | "business"
  | "ecology"
  | "sport";
```

- Принимается в `POST /api/ideas`, `GET /api/ideas?category=...`, `GET /api/ideas/map?category=...`, `GET /api/surveys?category=...`, `PATCH /api/moderator/ideas/{id}`, `POST /api/moderator/surveys`, `GET /api/moderator/analytics`.
- Невалидное значение по-прежнему возвращает `422` (FastAPI/Pydantic) или `400` в ручной валидации.
- Существующий алиас `"other"` → `"housing"` сохраняется в `normalize_category` для обратной совместимости.

### 1.2 `IdeaVoteType`

```ts
export type IdeaVoteType = "for" | "against";
```

---

## 2. Обновлённый ответ `IdeaOut` (и наследующий `IdeaDetailOut`)

Используется в `GET /api/ideas`, `GET /api/ideas/{id}`, `POST /api/ideas`, `GET /api/moderator/ideas`, `PATCH /api/moderator/ideas/{id}` и т.д.

Добавляются **2 новых поля** (все прежние поля сохраняются без изменений):

```json
{
  "id": 7,
  "category": "sport",
  "support_count": 24,
  "against_count": 3,
  "supported_by_me": true,
  "my_vote": "for"
}
```

| Поле | Тип | Описание |
|---|---|---|
| `support_count` | `int` | Количество голосов **«За»** (как и раньше). |
| `against_count` | `int` | **NEW.** Количество голосов **«Против»** (`>= 0`, по умолчанию `0`). |
| `my_vote` | `"for" \| "against" \| null` | **NEW.** Текущая оценка авторизованного незаблокированного жителя по этой идее (`null` для гостя, заблокированного или не голосовавшего). |
| `supported_by_me` | `bool` | Сохранено для обратной совместимости: строго равно `(my_vote == "for")`. |

---

## 3. Эндпоинт оценки идеи «За / Против»

### `POST /api/ideas/{idea_id}/support`

- **Auth**: Требуется JWT авторизованного незаблокированного жителя (`get_current_user`). Для гостя → `401`, для заблокированного → `403`, для несуществующей или неопубликованной идеи (`status not in PUBLIC_IDEA_STATUSES`) → `404`.
- **Rate limit**: `enforce_ip_rate_limit` (без изменений).
- **Request Body** (*optional*, по умолчанию `{"vote_type": "for"}` для 100% обратной совместимости со старыми клиентами без тела):

```json
{
  "vote_type": "for"
}
```
или
```json
{
  "vote_type": "against"
}
```

- **Validation**:
  - Если тело отсутствует или пустое → трактуется как `vote_type = "for"`.
  - Если `vote_type` не входит в `{"for", "against"}` → `422 Unprocessable Entity`.

- **Response `200 OK`** (`IdeaVoteOut`):

```json
{
  "idea_id": 7,
  "support_count": 24,
  "against_count": 4,
  "supported_by_me": false,
  "my_vote": "against"
}
```

- **Гарантии поведения**:
  1. Повторная отправка `{"vote_type": "for"}` при уже стоящем `"for"` (или `"against"` поверх `"against"`) → `200 OK`, счётчики не меняются.
  2. Отправка `"against"` при уже стоящем `"for"` → `support_count - 1`, `against_count + 1`, `my_vote = "against"`, `supported_by_me = false`.
  3. Отправка `"for"` при уже стоящем `"against"` → `against_count - 1`, `support_count + 1`, `my_vote = "for"`, `supported_by_me = true`.
  4. Сумма `support_count + against_count` равна числу уникальных проголосовавших жителей по этой идее (и никогда не растёт при переключении).

---

## 4. Эндпоинт объединения дублей модератора

### `POST /api/moderator/ideas/{idea_id}/merge`

Обновление ответа `ModeratorMergeOut` (обратно совместимое расширение):

```json
{
  "merged_idea_id": 18,
  "target_idea_id": 7,
  "transferred_supports": 2,
  "transferred_against": 1,
  "target_support_count": 26,
  "target_against_count": 4,
  "status": "merged"
}
```

- `transferred_supports`: число уникальных перенесённых голосов «За» (включая неявный голос автора дубля, если ещё не голосовал на целевой идее) — сохраняет прежний смысл для всех тестов!
- `transferred_against`: **NEW** (default `0`), число уникальных перенесённых голосов «Против».
- `target_support_count`: итоговый `support_count` целевой идеи.
- `target_against_count`: **NEW** (default `0`), итоговый `against_count` целевой идеи.

---

## 5. Аналитика модератора

### `GET /api/moderator/analytics`

- Поле `by_category` теперь всегда возвращает ровно **8** записей в каноническом порядке (`housing`, `transport`, `roads`, `improvement`, `social`, `business`, `ecology`, `sport`) с `code`, `label_ru`, `label_sah`, `ideas_count`.
- Формат `AnalyticsCategoryRow` не меняется — фронтенд-аналитика подхватывает все 8 строк автоматически.

---

## 6. Реальные реализованные проекты для нижнего блока Главной

### `GET /api/results` (без изменений на бэкенде)

- Главная страница использует уже существующий `fetchResults()` (`GET /api/results`), который возвращает опубликованные реализованные решения и проекты (`ResultItemOut`: `id`, `kind`, `title`, `title_sah`, `description`, `description_sah`, `category`, `district_label`, `district_label_sah`, `implementation_status`, `before_photo_url`, `after_photo_url`, `decision_text`, `decision_text_sah`, `created_at` / `updated_at` — проверять фактические поля `ResultItemOut` в `app/src/lib/api.ts`).
- На Главной отображаются до **3** карточек из реального ответа `fetchResults()` (приоритет записям с `implementation_status === "completed"` или свежим записям), каждая карточка ведёт на `/results` (или `/ideas/{id}` / `/votes/{id}` в зависимости от `kind`).
