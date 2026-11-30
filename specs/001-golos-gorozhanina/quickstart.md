# Quickstart: «Голос горожанина» («Якутск Решает»)

**Updated**: 2026-11-30 (v3)

## 1. Переменные окружения (`.env`)

Скопировать `.env.example` в `.env` и заполнить ключевые параметры:

- `DATABASE_URL` — PostgreSQL 16 (прод) или `sqlite+aiosqlite:///./demo.db` (локальное демо)
- `REDIS_URL` — Redis 7 (при отсутствии используется in-memory fallback для rate-limit `30/мин` IP + `5/мин` user)
- `JWT_SECRET`, `MODERATOR_LOGIN`, `MODERATOR_PASSWORD`
- `ENABLE_LOCAL_RUBERT=true`, `ENABLE_LOCAL_NSFW=true` (локальные ONNX-модели `ruBERT-tiny2-toxic` и `Falconsai/NudeNet`)
- `DEEPSEEK_API_KEY` (при отсутствии / таймауте `> 5 сек` включается локальный fallback)
- `NEXT_PUBLIC_YANDEX_MAPS_API_KEY` (при отсутствии `/map` и `/propose` автоматически используют fallback на 15 округов)
- `SEED_DEMO_DATA=true` (для первичного наполнения: 15 округов, защищённый опрос `id=1`, 10–15 инициатив)

## 2. Локально без Docker

Из корня монорепозитория:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

Во втором терминале:

```powershell
cd app
npm install
npm run dev
```

Портал: `http://localhost:3000`, API и Swagger: `http://localhost:8000/docs`.

## 3. Через Docker Compose

```bash
docker compose up --build
```

Сервисы: PostgreSQL 16 (`pg_trgm`) + Redis 7 + `backend` (:8000) + `frontend` (:3000, SSR) + `nginx`.

## 4. Проверки

```powershell
cd backend; .\.venv\Scripts\pytest.exe -v
cd ..\app; npx tsc --noEmit; npm run build
```

## 5. Сквозной демо-путь (8 экранов)

1. **Вход (`/login`)**: войти по телефону (SMS-код виден в демо-плашке) или через Mock ЕСИА OAuth2 (`redirect -> callback?code=`, выдаётся обезличенный `esia_oid`, без СНИЛС и без Email+пароль).
2. **Подача идеи (`/propose`)**: выбрать округ из 15, категорию из 6, ввести заголовок/описание, поставить геометку на карте (или использовать fallback округа), прикрепить 1–3 фото (≤5 МБ) → сработают 3 слоя ИИ (`pg_trgm` + Haversine 300 м, `ruBERT` + NSFW ONNX + EXIF-strip, `DeepSeek`). Проверить статус «на проверке» в `/profile`.
3. **Панель модератора (`/moderator`, 4 вкладки)**: войти модератором, проверить отчёт 3 слоёв ИИ, опубликовать идею (`+10` автору), создать опрос из черновика `DeepSeek`, затем выставить статус «В плане работ» (`+25`) / «Реализовано» (`+50`) с фото «Было / Стало». Проверить защиту опроса `id=1` (`403`).
4. **Голосование и антинакрутка (`/votes`)**: проголосовать в опросе `id=1` (`+2` балла); повторить с другой сессии с тем же номером или `esia_oid` → получить `409 Conflict` и увидеть запись в вкладке «Аудит БД» (`duplicate_phone` или `duplicate_esia_oid`).
5. **Итоги, рейтинг, карта, A11y и Саха тыла**: открыть `/results` без входа («Было / Стало» и официальное решение), `/rating` (таблица лидеров), `/map` (пины Yandex Maps / fallback 15 округов), проверить переключатель `RU / Саха тыла` и режим для слабовидящих (`100/125/150%`, 3 контрастные темы).
