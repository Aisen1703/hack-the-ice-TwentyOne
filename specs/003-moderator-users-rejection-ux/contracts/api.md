# API Contract: Управление пользователями и уведомления о решениях (003)

**Base URL**: `/api` · **Updated**: 2026-12-02 · **Base**: [001 api.md](../001-golos-gorozhanina/contracts/api.md)

## Новые эндпоинты (3)

### 1. `GET /api/moderator/users`
Список участников портала для пятого раздела «Пользователи» в панели модератора (только `get_current_moderator`).

- **Query-параметры** (все необязательные):
  - `q: str | None` — регистронезависимый (Unicode-безопасный) поиск по `full_name`, `masked_phone`, последним цифрам `phone_normalized` или `blocked_reason`.
  - `status: Literal["all", "active", "blocked"] = "all"`
  - `role: Literal["all", "resident", "moderator"] = "all"`
- **Ответ `200 OK`**: `list[ModeratorUserOut]` (отсортировано по `created_at DESC, id DESC`):
  ```json
  [
    {
      "id": 2,
      "full_name": "Сардана Николаева",
      "masked_phone": "+7 914 ***-**-01",
      "masked_esia_oid": "esia:***1001",
      "is_esia_verified": true,
      "auth_method": "esia",
      "points": 20,
      "is_moderator": false,
      "is_blocked": false,
      "blocked_reason": null,
      "blocked_at": null,
      "created_at": "2026-12-01T08:00:00Z",
      "ideas_count": 2,
      "votes_count": 1
    }
  ]
  ```
- **152-ФЗ**: сырые `phone_normalized` и `esia_oid` в ответе отсутствуют.

### 2. `PATCH /api/moderator/users/{user_id}`
Блокировка или разблокировка учётной записи жителя (только `get_current_moderator`).

- **Тело запроса (`ModeratorUserBlockIn`)**:
  ```json
  {
    "is_blocked": true,
    "reason": "Систематический спам в комментариях"
  }
  ```
  - `reason: str | None = Field(default=None, max_length=300)` — необязательная короткая причина; при `is_blocked = false` игнорируется и очищается.
- **Ответ `200 OK`**: обновлённый `ModeratorUserOut` (идемпотентно при повторном применении того же состояния).
- **Ошибки**:
  - `404 Not Found`: «Пользователь не найден.»
  - `400 Bad Request`: «Нельзя заблокировать собственную учётную запись.» (если `user_id == mod.id`)
  - `400 Bad Request`: «Нельзя заблокировать учётную запись модератора.» (если `target.is_moderator == True`)

### 3. `POST /api/ideas/decisions/mark-seen`
Отмечает непросмотренные решения модератора по идеям текущего авторизованного жителя как просмотренные (`get_current_user`).

- **Тело запроса (`MarkDecisionsSeenIn`, опционально)**:
  ```json
  {
    "idea_ids": [12, 14]
  }
  ```
  - Если `idea_ids` не передано или `null` — отмечаются все непросмотренные идеи текущего автора.
  - Отбираются только идеи, где автор совпадает по `author_user_id == current_user.id` ИЛИ `author_phone == current_user.phone_normalized`.
- **Ответ `200 OK` (`MarkDecisionsSeenOut`)**:
  ```json
  {
    "marked_count": 2,
    "unread_decisions_count": 0
  }
  ```

---

## Обновления существующих эндпоинтов и схем

### 1. Расширение `UserOut` (`/api/auth/me`, `/api/auth/*/verify|callback|login`, `/api/cabinet`)
Добавляются поля:
- `is_blocked: bool = False`
- `unread_decisions_count: int = 0` — число идей автора с `decision_at IS NOT NULL` и `(author_seen_at IS NULL OR author_seen_at < decision_at)`.

### 2. Расширение `IdeaOut` (`/api/ideas`, `/api/ideas/{id}`, `/api/cabinet`, `/api/moderator/ideas/*`)
Добавляются поля:
- `decision_at: datetime | None = None`
- `decision_type: Literal["rejected", "merged", "published", "official_reply"] | None = None`
- `has_unread_decision: bool = False` (вычисляется только для автора идеи; для остальных пользователей `false`)
- `duplicate_of_title: str | None = None` (название целевой идеи при `duplicate_of_id != null`)
- `duplicate_of_title_sah: str | None = None`
- `duplicate_of_accessible: bool = False` (`true`, если целевая идея существует и имеет публичный статус `not in ('pending_moderation', 'rejected', 'merged')`)

### 3. Автоматическая отметка просмотра в `GET /api/ideas/{idea_id}`
- Если `GET /api/ideas/{idea_id}` вызывает авторизованный **автор** этой идеи (`is_author == True`), и у идеи есть непросмотренное решение (`decision_at` новее `author_seen_at`), сервер обновляет `idea.author_seen_at = utcnow()`, коммитит и возвращает `has_unread_decision = false`.
- Доступ к `pending_moderation`, `rejected`, `merged` по-прежнему разрешён только автору и модератору (остальным — `404`).

### 4. Проверка блокировки в auth и действиях пользователя
- **Вход (`POST /api/auth/sms/verify`, `GET/POST /api/auth/esia/callback`, `POST /api/auth/esia/login`)**:
  Если найденный пользователь имеет `is_blocked == True`, токен **не выдаётся**, возвращается **`403 Forbidden`**:
  `detail`: «Доступ к порталу ограничен модератором.» (при наличии `blocked_reason` — в ответе допустимо только человекопонятное пояснение; на клиенте `formatUserError` дополнительно гарантирует перевод `RU / Саха тыла` и отсутствие кодов).
- **Текущая сессия и действия (`get_current_user` в `security.py`, а также `GET /api/ideas?mine=true` при переданном токене)**:
  - Если `user.is_blocked == True`, `get_current_user` возвращает **`403 Forbidden`** с тем же человекопонятным `detail`: «Доступ к порталу ограничен модератором.»
  - Это автоматически закрывает: `GET /api/auth/me`, `POST /api/ideas`, `POST /api/ideas/{id}/support`, `POST /api/ideas/{id}/comments`, `POST /api/surveys/{id}/vote`, `GET /api/cabinet`, `POST /api/ideas/decisions/mark-seen`.
  - Публичные эндпоинты без обязательного пользователя (`GET /api/ideas` с `mine=false`, `GET /api/surveys`, `GET /api/results`, `GET /api/leaderboard`) продолжают работать без ошибки, даже если у клиента в заголовке остался старый токен; при `GET /api/ideas?mine=true` с заблокированным токеном возвращается `403 Forbidden`.

### 5. Обновление модераторских действий (`backend/app/routers/moderator.py`)
- `publish_idea`: выставляет `idea.decision_at = utcnow()`.
- `merge_duplicate_idea`: выставляет `source.decision_at = utcnow()` и `source.rejection_reason = None` (связь на цель хранится в `source.duplicate_of_id`).
- `reject_idea`: выставляет `idea.decision_at = utcnow()`.
- `set_official_reply`: выставляет `idea.official_reply_at = now` и `idea.decision_at = now`.
