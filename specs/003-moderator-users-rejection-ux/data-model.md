# Data Model: Управление пользователями и уведомления о решениях по инициативам (003)

**Updated**: 2026-12-02 · **DB**: PostgreSQL 16 / SQLite (локальное демо и pytest) · **Base**: [001 data-model.md](../001-golos-gorozhanina/data-model.md)

## Принцип минимальных изменений (Ponytail `full`)

Новые таблицы **не создаются**: вся функциональность 003 реализуется добавлением **5 колонок** в две существующие таблицы (`users` и `ideas`) через явную Alembic-миграцию `0002_user_blocking_and_idea_decisions`. Ранее поданные идеи, комментарии, голоса и начисления баллов при блокировке пользователя **не удаляются и не пересчитываются**.

```mermaid
erDiagram
    users ||--o{ ideas : "author_user_id (decision_at / author_seen_at)"
    users {
        int id PK
        bool is_moderator
        bool is_blocked "NEW default false"
        text blocked_reason "NEW nullable"
        datetime blocked_at "NEW nullable"
    }
    ideas {
        int id PK
        int author_user_id FK
        string status "pending_moderation|published|voting|...|rejected|merged"
        int duplicate_of_id FK
        text rejection_reason
        datetime official_reply_at
        datetime decision_at "NEW nullable"
        datetime author_seen_at "NEW nullable"
    }
```

## Изменения таблиц

### 1. Таблица `users` (+3 колонки)

| Колонка | Тип | Nullable / Default | Назначение |
|---|---|---|---|
| `is_blocked` | `Boolean` | `NOT NULL`, `server_default=false` | Признак ограничения доступа модератором (`false` — активен, `true` — заблокирован) |
| `blocked_reason` | `Text` | `NULL` | Необязательная короткая причина блокировки, указанная модератором (очищается при разблокировке) |
| `blocked_at` | `DateTime(timezone=True)` | `NULL` | Момент последней блокировки в UTC (очищается при разблокировке) |

**Инварианты `users`**:
- Персональные данные по 152-ФЗ не расширяются: в API модератора отдаются только `masked_phone`, `masked_esia_oid` и `full_name`; сырые `phone_normalized` и `esia_oid` наружу не возвращаются.
- `is_blocked = true` запрещено устанавливать для пользователя с `is_moderator = true` и для самого текущего модератора.
- При разблокировке (`is_blocked = false`): `blocked_reason = None`, `blocked_at = None`.

### 2. Таблица `ideas` (+2 колонки)

| Колонка | Тип | Nullable / Default | Назначение |
|---|---|---|---|
| `decision_at` | `DateTime(timezone=True)` | `NULL` | Время последнего итогового решения модератора по идее (публикация, отклонение, объединение, официальный ответ) |
| `author_seen_at` | `DateTime(timezone=True)` | `NULL` | Время последнего подтверждённого просмотра решения автором идеи |

**Правило вычисления непросмотренных решений (без отдельной таблицы уведомлений)**:
- Решение считается **непросмотренным** (`has_unread_decision = true`), только если для автора идеи выполняется:
  `decision_at IS NOT NULL AND (author_seen_at IS NULL OR author_seen_at < decision_at)`.
- **4 события, обновляющие `ideas.decision_at = utcnow()`**:
  1. `publish_idea` → статус `published` или `voting`;
  2. `merge_duplicate_idea` → статус `merged` (`source.decision_at = utcnow()`, `source.rejection_reason = None`, `source.duplicate_of_id = target.id`);
  3. `reject_idea` → статус `rejected` (`idea.rejection_reason = reason`);
  4. `set_official_reply` → `idea.official_reply_at = now`, `idea.decision_at = now`.
- Если после просмотра публикации (`author_seen_at = T1`) позже публикуется официальный ответ (`decision_at = T2 > T1`), условие `author_seen_at < decision_at` автоматически снова делает идею непросмотренной.
- При просмотре карточки идеи автором (`GET /api/ideas/{id}`) или вызове `POST /api/ideas/decisions/mark-seen` выставляется `author_seen_at = utcnow()`.
- Существующие исторические/сидовые заявки до миграции имеют `decision_at = NULL`, поэтому не создают ложного спама непросмотренными уведомлениями (при этом сидовые отклонённые/объединённые идеи сохраняют свои статусы, а для legacy `merged` с текстом в `rejection_reason` UI опирается на `status == 'merged'` и `duplicate_of_id`).

**Вычисляемый тип решения (`decision_type` в `IdeaOut`)**:
- `status == "rejected"` → `"rejected"`
- `status == "merged"` → `"merged"`
- `official_reply` не пустой (для не отклонённых/не объединённых) → `"official_reply"`
- `status in ("published", "voting", "planned", "in_progress", "completed")` → `"published"`
- иначе → `None`

## Alembic-миграция

- Файл: `backend/alembic/versions/0002_user_blocking_and_idea_decisions.py`
- `revision = "0002_user_blocking_and_idea_decisions"`, `down_revision = "0001_initial"`
- `upgrade()`: `op.add_column(...)` для 3 колонок `users` и 2 колонок `ideas` + индекс `ix_ideas_author_decision` на `(author_user_id, decision_at)` (для быстрого подсчёта непросмотренных решений в `/api/auth/me`).
- `downgrade()`: удаление индекса и 5 добавленных колонок (с учётом совместимости SQLite и PostgreSQL 16).
