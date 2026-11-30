# API Contract: «Голос горожанина» («Якутск Решает»)

**Base URL**: `/api` · **Docs**: `/docs` (Swagger) · **Updated**: 2026-11-30 (v3) · **Всего**: 30 эндпоинтов

## Вход (`/api/auth`) — 6 эндпоинтов

Авторизация изолирована за `AuthAdapter`: только **Телефон (SMS-демо)** и **Mock ЕСИА OAuth2 (`redirect -> callback?code=`)** с обезличенным `esia_oid` (`urn:esia:sbj_id`) и `is_esia_verified=true`. Без СНИЛС (152-ФЗ) и без Email+пароль. Модератор — отдельный вход.

| Метод | Путь | Назначение |
|---|---|---|
| POST | `/api/auth/sms/request` | Запрос SMS-кода по номеру телефона (в демо код возвращается в ответе) |
| POST | `/api/auth/sms/verify` | Подтверждение кода, нормализация телефона, выдача JWT |
| GET | `/api/auth/esia/authorize` | Старт Mock ЕСИА OAuth2: генерация `state` и редирект на mock-форму ЕСИА |
| GET | `/api/auth/esia/callback` | Завершение Mock ЕСИА OAuth2 (`?code=&state=`): выдача JWT с `esia_oid` и `is_esia_verified=true` (также допускает `POST` для SPA) |
| POST | `/api/auth/moderator/login` | Отдельный вход модератора мэрии |
| GET | `/api/auth/me` | Текущий пользователь (`id`, `full_name`, `phone_masked`, `is_esia_verified`, `points`, `is_moderator`) |

## Житель и публичные данные (`/api`) — 13 эндпоинтов

| Метод | Путь | Назначение |
|---|---|---|
| GET | `/api/districts` | Список 15 округов Якутска (`label`, `label_sah`) |
| GET | `/api/ideas` | Лента идей с фильтрами (`district_id`, `category`, `status`, `q`, `mine`) |
| GET | `/api/ideas/map` | Облегчённый список пинов с координатами (`latitude`, `longitude`, `status`) для Yandex Maps |
| POST | `/api/ideas` | Подача идеи (`multipart/form-data`: 4 поля, опц. `latitude`/`longitude`, 1–3 фото ≤5 МБ; запуск 3 слоёв ИИ) |
| GET | `/api/ideas/{id}` | Карточка идеи: фото, статус-лента, комментарии, «Официальный ответ ОА Якутска» |
| POST | `/api/ideas/{id}/support` | Поддержать идею (не более 1 раза с номера) |
| POST | `/api/ideas/{id}/comments` | Добавить комментарий (проверка `ruBERT-tiny2-toxic` ONNX; при ≥0.75 скрывается в очередь) |
| GET | `/api/surveys` | Список опросов (защищённый опрос `id=1` закреплён первым) |
| GET | `/api/surveys/{id}` | Опрос с вариантами (RU + Саха), итогами и флагом `already_voted` |
| POST | `/api/surveys/{id}/vote` | Голос (уникальность по `phone_normalized` и `esia_oid`; `+2` балла, кап `50/сут`) |
| GET | `/api/results` | Публичные итоги и решения без авторизации: проценты, решение, статус, фото «Было / Стало» |
| GET | `/api/leaderboard` | Рейтинг активных горожан (общий и `?district_id=`, формула `+10/+2/+25/+50`) |
| GET | `/api/cabinet` | Личный кабинет: мои идеи (вкл. причину отказа), история голосований, баланс и события баллов |

## Модератор (`/api/moderator`) — 11 эндпоинтов

| Метод | Путь | Назначение |
|---|---|---|
| GET | `/api/moderator/ideas/pending` | Вкладка 1: очередь идей + отчёт 3 слоёв ИИ (дубли `pg_trgm` + Haversine 300м, `ruBERT`, `NSFW`, черновик `DeepSeek`) |
| POST | `/api/moderator/ideas/{id}/publish` | Опубликовать идею (опц. правка категории и создание опроса; автору `+10` баллов) |
| POST | `/api/moderator/ideas/{id}/merge` | Объединить заявку с существующим дублем (`duplicate_of_id`) |
| POST | `/api/moderator/ideas/{id}/reject` | Отклонить идею с обязательной причиной (отображается в ЛК автора) |
| POST | `/api/moderator/ideas/{id}/official-reply` | Опубликовать выделенный «Официальный ответ ОА Якутска» |
| GET | `/api/moderator/comments/pending` | Вкладка 2: комментарии, скрытые `ruBERT` или с жалобами |
| POST | `/api/moderator/comments/{id}/action` | Восстановить (`publish`) или скрыть (`hide`) комментарий |
| POST | `/api/moderator/surveys` | Вкладка 3: создать опрос (из идеи с черновиком `DeepSeek` или официальный с нуля) |
| PATCH | `/api/moderator/surveys/{id}` | Изменить/закрыть опрос, выставить статус реализации (`planned` → `+25`, `in_progress`, `completed` → `+50`), текст решения и фото «Было / Стало» |
| DELETE | `/api/moderator/surveys/{id}` | Удалить опрос (опрос `id=1` защищён → `403 Forbidden`) |
| GET | `/api/moderator/audit/{survey_id}` | Вкладка 4: 3 счётчика, маскированные телефоны/`esia_oid` и журнал отклонённых попыток (`duplicate_phone | duplicate_esia_oid`) |

## Общие правила

- **Доступ**: все изменяющие запросы требуют JWT; `/api/moderator/*` требуют отдельный вход модератора (`is_moderator=true`).
- **Rate-limit (Redis 7 с in-memory fallback)**: мягкий **`30 запросов/мин` с IP** (под общий Wi-Fi жюри) + жёсткий **`5 запросов/мин` на `phone/user`**.
- **Антинакрутка**: повторный голос с другого устройства/сессии по `phone_normalized` или `esia_oid` возвращает **`409 Conflict`** и пишет запись в `vote_audit_attempts` (`duplicate_phone | duplicate_esia_oid`).
- **Защита демо-опроса**: закрытие, удаление или сброс опроса `id=1` (`is_protected=true`) возвращает **`403 Forbidden`**.
- **Отказоустойчивость ИИ**: при таймауте/сбое `DeepSeek` (`> 5 сек`) `POST /api/ideas` не падает — идея сохраняется в БД с флагом `ai_draft_unavailable=true`.
- **Загрузка фото**: только `image/jpeg`, `image/png`, `image/webp`, `<= 5 МБ`, до 3 шт., серверный EXIF-strip + локальный NSFW ONNX (`Falconsai/NudeNet`).
