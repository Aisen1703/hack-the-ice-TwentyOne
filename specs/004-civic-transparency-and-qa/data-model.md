# Data Model: Прозрачность голосования, аналитика мэрии, шеринг инициатив и проверка устойчивости (004)

**Updated**: 2026-12-02 · **DB**: PostgreSQL 16 (прод/Docker) / SQLite `aiosqlite` (локальное демо и pytest) · **Base**: [003 data-model.md](../003-moderator-users-rejection-ux/data-model.md)

## Принцип минимальных изменений (Ponytail `full`)

Схема расширяется минимально, без избыточных таблиц-реестров, через одну обратимую Alembic-миграцию `0003_receipts_district_and_ai_settings` (`down_revision = "0002_user_blocking_and_idea_decisions"`):
1. В `users` добавляется **1 колонка** `district_id` (серверное сохранение выбранного округа из профиля).
2. В `votes` добавляются **2 колонки** (`receipt_code`, `district_id`) и **1 уникальный индекс** `uq_votes_receipt_code` (с обязательным `backfill` кодов `YKT-XX-XXXXXX` для уже существующих голосов).
3. Создаётся **1 компактная таблица** `system_settings` (`key`, `value`, `updated_at`) для хранения переключателя `ai_local_only` (по умолчанию `true`) — работает одинаково надёжно в PostgreSQL (переживает перезапуск контейнеров и общается между несколькими воркерами) и в SQLite (`pytest` и локальный запуск без Redis).

```mermaid
erDiagram
    districts ||--o{ users : "district_id (nullable)"
    districts ||--o{ votes : "district_id (nullable)"
    surveys ||--o{ votes : "survey_id"
    users ||--o{ votes : "user_id"
    votes {
        int id PK
        int survey_id FK
        int option_id FK
        int user_id FK
        int district_id "NEW FK nullable"
        string receipt_code "NEW unique YKT-XX-XXXXXX"
        string masked_phone
        string masked_esia_oid
        datetime created_at
    }
    users {
        int id PK
        int district_id "NEW FK nullable"
        string auth_method
        bool is_moderator
        bool is_blocked
    }
    system_settings {
        string key PK
        string value "default true for ai_local_only"
        datetime updated_at
    }
```

## Изменения таблиц

### 1. Таблица `users` (+1 колонка)

| Колонка | Тип | Nullable / Default | Назначение |
|---|---|---|---|
| `district_id` | `Integer`, `ForeignKey("districts.id", ondelete="SET NULL")` | `NULL` | Выбранный жителем округ в личном кабинете (один из 15 округов Якутска) |

**Инварианты `users.district_id`**:
- Обновляется только авторизованным пользователем через `PATCH /api/auth/me/district` (валидация по таблице `districts`; `null` сбрасывает выбор).
- Используется при голосовании (`cast_vote`) для фиксации округа в `votes.district_id`.

### 2. Таблица `votes` (+2 колонки, +1 уникальный индекс)

| Колонка | Тип | Nullable / Default | Назначение |
|---|---|---|---|
| `receipt_code` | `String(24)` | `NOT NULL`, `UNIQUE` (`uq_votes_receipt_code`) | Короткий обезличенный код квитанции формата `YKT-XX-XXXXXX` |
| `district_id` | `Integer`, `ForeignKey("districts.id", ondelete="SET NULL")` | `NULL` | Снимок округа голосующего на момент голосования (`user.district_id`; если не задан — `NULL`, в отчётах «Округ не указан») |

**Правила генерации и защиты `receipt_code`**:
- Формат: `YKT-{survey_id:02d}-{6_CHARS}`, где `6_CHARS` — 6 символов из недвусмысленного алфавита верхнего регистра без `0/O/1/I` (`23456789ABCDEFGHJKLMNPQRSTUVWXYZ`), генерируется криптографически стойким `secrets.choice`.
- Пример: `YKT-01-A7K9M2` (для `survey_id >= 100` — `YKT-100-A7K9M2`, длина `<= 24`).
- При коллизии уникального индекса выполняется повторная генерация кода (до 5 попыток; вероятность коллизии менее $10^{-9}$ на опрос).
- Отклонённым попыткам в `vote_audit_attempts` код квитанции **не выдаётся**.
- **Тайна голосования и 152-ФЗ**:
  - Житель видит `receipt_code` только для собственных голосов (`POST /api/surveys/{id}/vote` и `GET /api/cabinet`).
  - Модератор ищет голос по `receipt_code` в аудите (`GET /api/moderator/audit/receipt/{receipt_code}`): получает время, способ входа (`sms`/`esia`), округ, маскированный контакт (`masked_phone`, `masked_esia_oid`) и связанные отбитые попытки, **без раскрытия выбранного варианта (`option_id`/`option_text`)** при трассировке по квитанции.
  - В CSV/PDF протоколах `receipt_code` и любые маскированные контакты **отсутствуют** (строгая агрегация, 0 ПДн).

### 3. Новая таблица `system_settings`

| Колонка | Тип | Nullable / Default | Назначение |
|---|---|---|---|
| `key` | `String(64)` | `PRIMARY KEY` | Ключ системного параметра (например, `ai_local_only`) |
| `value` | `String(255)` | `NOT NULL` | Строковое значение (`"true"` / `"false"`) |
| `updated_at` | `DateTime(timezone=True)` | `NOT NULL`, `default=utcnow` | Время последнего изменения в UTC |

**Правила `ai_local_only`**:
- Если запись с `key = "ai_local_only"` отсутствует в БД или имеет значение `"true"` (по умолчанию после миграции, в тестах и при первом старте), действует режим **«Только локальный ИИ»** (`local_only = True`).
- Внешний облачный стенд (Слой 3) вызывается **только** если `local_only == False` **и** на сервере задан `settings.llm_api_key`.

### 4. Расширение структуры `ideas.moderation_report` (JSON, без изменения колонок)

В `layer3` отчёта модерации добавляются явные поля прозрачности режима (с полной обратной совместимостью со старыми тестами и записями):
- `mode: "local_only" | "external_cloud" | "local_fallback"`
- `external_used: bool` (`false` в режиме «Только локальный ИИ» или при фолбэке)
- `engine`: при `local_only=True` и при сбое внешнего стенда сохраняется `"local-fallback"` (для совместимости с `test_critical.py`), а при успешном вызове внешнего стенда — имя модели.
- `ai_draft_unavailable: bool`: `false` при успешном внешнем вызове и `true` при работе без внешнего стенда (в том числе при `local_only=True`, что означает «облачный черновик не запрашивался, использован локальный генератор»; UI опирается на `mode` и `external_used`).

## Аналитика и протоколы (вычисляемые агрегаты, без новых таблиц)

- **Протокол голосования по опросу (`survey_id`)**:
  - Итоги по `survey_options` (голоса, проценты с суммой ровно 100.0% при `total_votes > 0` и 0.0% при `0`).
  - Матрица по всем 15 округам (`districts` `1..15`, отсортировано по `id`) + отдельная строка для `votes.district_id IS NULL` («Округ не указан»).
  - Агрегация `vote_audit_attempts` по `reason` (`duplicate_phone`, `duplicate_esia_oid`).
- **Аналитика портала (6-я вкладка `/moderator`)**:
  - Активность по 15 округам: число `ideas` (по `ideas.district_id`) и число `votes` (по `votes.district_id`, плюс отдельное число `unspecified_district_votes` для `votes.district_id IS NULL`).
  - Распределение по 6 каноническим категориям (`roads`, `transport`, `improvement`, `housing`, `social`, `ecology`).
  - Воронка 3-слойной модерации (по всем идеям с `moderation_report` + статусу):
    - `clean_approved`: опубликованные/в работе/завершённые без флагов Слоёв 1–2;
    - `flagged_toxicity`: `layer2.is_toxic == true`;
    - `flagged_nsfw`: `layer2.is_nsfw_flagged == true`;
    - `flagged_duplicates`: `layer1.is_possible_duplicate == true`;
    - `flagged_rules`: `layer1.passed == false`;
    - `rejected_by_moderator`: `status == "rejected"`;
    - `merged_by_moderator`: `status == "merged"`;
    - `pending_moderation`: `status == "pending_moderation"`.

## Alembic-миграция

- Файл: `backend/alembic/versions/0003_receipts_district_and_ai_settings.py`
- `revision = "0003_receipts_district_and_ai_settings"`, `down_revision = "0002_user_blocking_and_idea_decisions"`
- `upgrade()`:
  1. `op.create_table("system_settings", ...)` и вставка начальной строки `("ai_local_only", "true", now)`.
  2. `op.add_column("users", sa.Column("district_id", sa.Integer(), nullable=True))` (+ FK `fk_users_district_id` с `batch_alter_table` для совместимости с SQLite, либо явный FK для PostgreSQL).
  3. `op.add_column("votes", sa.Column("district_id", sa.Integer(), nullable=True))` и `op.add_column("votes", sa.Column("receipt_code", sa.String(24), nullable=True))`.
  4. **Backfill**: выборка существующих строк `SELECT id, survey_id FROM votes WHERE receipt_code IS NULL` и присвоение уникальных кодов `YKT-{survey_id:02d}-{6_CHARS}`.
  5. Перевод `votes.receipt_code` в `nullable=False` (через `batch_alter_table` на SQLite / `alter_column` на PostgreSQL) и создание уникального индекса `uq_votes_receipt_code` на `votes(receipt_code)` + индекса `ix_votes_district_id` на `votes(district_id)`.
- `downgrade()`:
  1. Удаление `ix_votes_district_id`, `uq_votes_receipt_code`, колонок `votes.receipt_code`, `votes.district_id`.
  2. Удаление `users.district_id` (и FK).
  3. Удаление таблицы `system_settings`.
