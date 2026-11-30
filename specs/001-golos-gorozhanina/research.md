# Research: «Голос горожанина» («Якутск Решает»)

**Date**: 2026-11-30 (v3)

## Канонические решения (Item #127 — утверждены)

| Вопрос | Решение | Обоснование |
|---|---|---|
| Стек бэкенда | FastAPI + SQLAlchemy 2.0 async + Alembic + Pydantic v2 | Быстрый async REST, автогенерация Swagger, готовая база в `m1-prototype` |
| База и гео-анализ | PostgreSQL 16 + `pg_trgm` (прод), SQLite (демо); гео-радиус **300 м формулой Haversine в SQL/Python без PostGIS** | Частичный `UNIQUE(survey_id, esia_oid)` работает в обеих БД; Haversine решает 300 м без утяжеления Docker-образа PostGIS |
| Кэш и rate-limit | Redis 7 (in-memory fallback): мягкий **`30/мин` с IP** + жёсткий **`5/мин` на `phone/user`** | Мягкий IP-лимит не блокирует жюри из одного Wi-Fi, жёсткий user-лимит отсекает накрутку |
| Авторизация | `AuthAdapter`: **Телефон (SMS-демо)** + **Mock ЕСИА OAuth2 (`redirect -> callback?code=`)** с обезличенным **`esia_oid`** (`urn:esia:sbj_id`) и `is_esia_verified`; **без СНИЛС (152-ФЗ)** и **без Email+пароль** | Полное соответствие 152-ФЗ, демонстрация архитектурной готовности к боевому ЕСИА без хранения персданных |
| 3-слойная ИИ-модерация | Слой 1: правила + `pg_trgm` + Haversine 300 м; Слой 2: локальный `ruBERT-tiny2-toxic` ONNX (`<= 20 мс`) + EXIF-strip (`<= 5 МБ`) + **локальный NSFW ONNX (`Falconsai/NudeNet`) на VPS**; Слой 3: `DeepSeek` через `LLMAdapter` (6 категорий, резюме 2 предл., черновик RU+Саха, fallback `> 5 сек`) | Нулевая стоимость локальных проверок, строгое соответствие ТЗ v1.0 по NSFW на VPS, отказоустойчивость при падении внешнего LLM |
| Карта | **Yandex Maps API** на `/map` и геометка в `/propose` с автоматическим fallback на 15 округов при отсутствии ключа / сбое API | Покрывает экран E2 и геопривязку идей без риска блокировки подачи при сбое внешнего API |
| Геймификация и итоги | Рейтинг активных горожан (`+10/+2/+25/+50`, кап `50 баллов/сут` за голоса, таблица `point_events` + `GET /api/leaderboard`) и экран `/results` («Было / Стало») | Прямые требования ТЗ v1.0 (экраны E5, E6, DoD п. 7) |
| Фронтенд (`app/`) | Next.js 15 SSR (**убрать `output: 'export'`** в `app/next.config.mjs`), перевод `app/src/lib/api.ts` на реальный REST API, рабочий `i18n` (`RU / Саха тыла`), 4-вкладочный `/moderator` + ссылка в шапке, удаление 6 legacy-страниц Москвы (`crowd.mos.ru`) | Устраняет ключевые пробелы из `docs/frontend-audit.md` (`0` `fetch`, статический экспорт, 2-строчная заглушка Саха, read-only модератор, московские остатки) |

## Источники правды

- `memory/case-track3-golos-gorozhanina.md` — финальные решения v3 от 2026-11-30 (Item #127)
- `docs/tz-golos-gorozhanina.txt` — ТЗ «Якутск Решает» v1.0 (команда TwentyOne)
- `docs/frontend-audit.md` — аудит фактического состояния `hack-the-ice-TwentyOne/app` (`main` @ `0f16b20`)
- `m1-prototype/backend/` — стартовая база FastAPI-бэкенда для переноса и доработки до v3
