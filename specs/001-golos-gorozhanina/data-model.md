# Data Model: «Голос горожанина» («Якутск Решает»)

**Updated**: 2026-11-30 (v3) · **DB**: PostgreSQL 16 (`pg_trgm`, Haversine без PostGIS) / SQLite (локальное демо)

## Схема связей (11 таблиц)

```mermaid
erDiagram
    districts ||--o{ ideas : "15 округов"
    districts ||--o{ surveys : "округ опроса"
    users ||--o{ ideas : "автор"
    users ||--o{ votes : "голосует"
    users ||--o{ point_events : "баллы"
    ideas ||--o{ idea_photos : "1-3 фото"
    ideas ||--o{ idea_supports : "поддержка"
    ideas ||--o{ comments : "обсуждение"
    ideas ||--o| surveys : "опрос из идеи"
    surveys ||--o{ survey_options : "варианты"
    surveys ||--o{ votes : "UNIQUE phone/esia_oid"
    surveys ||--o{ vote_audit_attempts : "аудит повторов"
```

## Сущности (11 таблиц)

| Таблица | Назначение | Ключевые поля |
|---|---|---|
| `districts` | 15 округов Якутска | `id`, `slug` UNIQUE, `label`, `label_sah` |
| `users` | Жители и модераторы (без СНИЛС и без Email+пароль) | `id`, `full_name`, `phone_normalized` UNIQUE, `esia_oid` UNIQUE NULL (`urn:esia:sbj_id`), `is_esia_verified`, `auth_method`, `points`, `is_moderator` |
| `ideas` | Инициативы с координатами и отчётом ИИ | `id`, `author_user_id` FK, `district_id` FK, `category` (6 канонических), `title`, `title_sah`, `description`, `description_sah`, `latitude` NUMERIC(9,6), `longitude` NUMERIC(9,6), `status`, `moderation_report` JSON, `duplicate_of_id` FK NULL, `rejection_reason`, `official_reply`, `support_count` |
| `idea_photos` | Фото идей (1–3 шт., ≤5 МБ, EXIF-strip) | `id`, `idea_id` FK CASCADE, `url`, `size_bytes`, `nsfw_score`, `nsfw_flagged` |
| `idea_supports` | Поддержка идей | `id`, `idea_id` FK CASCADE, `phone_normalized` |
| `comments` | Комментарии жителей | `id`, `idea_id` FK CASCADE, `author_user_id` FK, `body`, `status`, `toxicity_score` |
| `surveys` | Опросы и решения («Было / Стало») | `id`, `idea_id` FK NULL, `district_id` FK, `question`, `question_sah`, `is_protected`, `status`, `implementation_status`, `decision_text`, `before_photo_url`, `after_photo_url`, `starts_at`, `ends_at` |
| `survey_options` | Варианты ответов | `id`, `survey_id` FK CASCADE, `text`, `text_sah` |
| `votes` | Голоса (главный узел антинакрутки) | `id`, `survey_id` FK CASCADE, `option_id` FK CASCADE, `user_id` FK, `phone_normalized`, `esia_oid` NULL, `ip_hash`, `created_at` |
| `vote_audit_attempts` | Журнал отклонённых попыток | `id`, `survey_id` FK CASCADE, `reason`, `masked_phone`, `masked_esia_oid`, `ip_hash`, `created_at` |
| `point_events` | Начисления баллов рейтинга и кап 50/сут | `id`, `user_id` FK CASCADE, `event_type`, `points`, `entity_id`, `created_at` |

## Ограничения целостности и индексы

- `users.phone_normalized` — `UNIQUE`: один нормализованный номер (`79XXXXXXXXX`) = одна учётная запись.
- `users.esia_oid` — частичный `UNIQUE(esia_oid) WHERE esia_oid IS NOT NULL`: один обезличенный идентификатор ЕСИА (`urn:esia:sbj_id`) = одна учётная запись; СНИЛС не запрашивается и не хранится (152-ФЗ).
- `idea_supports` — `UNIQUE(idea_id, phone_normalized)`: не более одной поддержки с номера.
- `votes` — `UNIQUE(survey_id, phone_normalized)` + частичный `UNIQUE(survey_id, esia_oid) WHERE esia_oid IS NOT NULL` (поддерживается и в PostgreSQL 16, и в SQLite).
- `point_events` — `UNIQUE(user_id, event_type, entity_id)` (исключает двойное начисление за одно событие) + серверный контроль суточного лимита `SUM(points) <= 50` за 24 ч по `event_type = 'vote_cast'`.
- `idea_photos`, `idea_supports`, `comments`, `survey_options`, `votes`, `vote_audit_attempts`, `point_events` — внешние ключи с `ON DELETE CASCADE`.
- **Поиск дублей (Слой 1)**:
  - Текстовое сходство — расширение `pg_trgm` (GIN-индекс по `title`/`description`, сходство ≥35% в рамках одного `district_id`).
  - Гео-радиус **300 м** — расчёт формулой **Haversine в SQL/Python без PostGIS** по `ideas.latitude` / `ideas.longitude` (индекс `(district_id, latitude, longitude)`).

## Переходы состояний и справочники

- `ideas.category` (6 канонических): `roads` (Дороги), `transport` (Общественный транспорт), `improvement` (Благоустройство), `housing` (ЖКХ), `social` (Социальная сфера), `ecology` (Экология).
- `ideas.status`: `pending_moderation → published → voting → planned → in_progress → completed` (или `rejected` / `merged`).
- `comments.status`: `published | pending_moderation | hidden` (при `toxicity_score >= 0.75` автоматически `pending_moderation`).
- `surveys.status`: `active | closed`; `implementation_status`: `planned | in_progress | completed`.
- `users.auth_method`: `sms | esia`.
- `vote_audit_attempts.reason`: `duplicate_phone | duplicate_esia_oid`.
- `point_events.event_type`: `idea_approved` (`+10`) | `vote_cast` (`+2`, кап `50/сут`) | `idea_planned` (`+25`) | `idea_completed` (`+50`).

## Правила миграций

- `0001_initial` содержит явные DDL всех 11 таблиц, ограничений и индексов (вкл. `CREATE EXTENSION IF NOT EXISTS pg_trgm` для Postgres); `Base.metadata.create_all` удалён и из миграций, и из `init_db()`.
- Опрос `id=1` создаётся сидом с `is_protected = true` и защищён на уровне приложения (`403 Forbidden` на закрытие, удаление и сброс счётчиков).
