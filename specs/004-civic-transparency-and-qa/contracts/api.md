# API Contract: Прозрачность голосования, аналитика мэрии, шеринг и Q&A (004)

**Base URL**: `/api` · **Updated**: 2026-12-02 · **Base**: [003 api.md](../003-moderator-users-rejection-ux/contracts/api.md)

Этот контракт является единым замороженным интерфейсом между **Треком A (Backend)** и **Треком B (Frontend)**.

---

## 1. Обновления существующих эндпоинтов и схем (житель + аудит)

### 1.1 `UserOut` (`/api/auth/me`, `/api/auth/*/verify|callback|login`, `/api/cabinet`)
Добавляются поля округа профиля:
- `district_id: int | None = None`
- `district_label: str | None = None`
- `district_label_sah: str | None = None`

### 1.2 `PATCH /api/auth/me/district` *(НОВЫЙ — `get_current_user`)*
Сохраняет выбранный жителем округ в его учётной записи на сервере (`FR-009`).
- **Тело запроса (`UserDistrictIn`)**:
  ```json
  { "district_id": 3 }
  ```
  (`district_id: int | None`, `null` сбрасывает выбранный округ).
- **Ответ `200 OK`**: обновлённый `UserOut`.
- **Ошибки**: `404 Not Found` («Округ не найден.») если `district_id` не существует в `districts`; `403 Forbidden` если пользователь заблокирован.

### 1.3 `VoteOut` (`POST /api/surveys/{survey_id}/vote`)
Добавляются поля квитанции голоса (`FR-001`):
- `receipt_code: str` — формат `YKT-XX-XXXXXX` (например, `"YKT-01-A7K9M2"`).
- `voted_at: datetime` — точное время учёта голоса в UTC (на UI форматируется по якутскому времени).
- `district_id: int | None = None`
- `district_label: str | None = None`
- `district_label_sah: str | None = None`

### 1.4 `CabinetOut.my_votes` (`GET /api/cabinet`)
Каждая запись в `my_votes` дополняется полями (`FR-002`):
- `receipt_code: str`
- `district_id: int | None = None`
- `district_label: str | None = None`
- `district_label_sah: str | None = None`

### 1.5 `GET /api/moderator/audit/{survey_id}` *(расширение)*
- **Query-параметр**: `q: str | None = None` — опциональный поиск по `receipt_code` (без учёта регистра, по полному или частичному коду).
- **Расширение `AuditVoteRow`**:
  - `receipt_code: str`
  - `auth_method: str` (`"sms" | "esia"`)
  - `district_label: str | None = None`
  - `district_label_sah: str | None = None`

---

## 2. Новые эндпоинты панели модератора (`get_current_moderator`)

> Важно: публичного эндпоинта поиска по коду квитанции **не создаётся** (решение `clarify` по `FR-004`).

### 2.1 `GET /api/moderator/audit/receipt/{receipt_code}`
Трассировка одного голоса по коду квитанции по всей базе опросов (`FR-003`, `FR-004`).
- **Параметр пути**: `receipt_code: str` (нормализуется `strip().upper()`).
- **Ответ `200 OK` (`ReceiptTraceOut`)**:
  ```json
  {
    "receipt_code": "YKT-01-A7K9M2",
    "survey_id": 1,
    "survey_question": "Какие проекты благоустройства Якутска реализовать в первую очередь?",
    "voted_at": "2026-12-02T04:15:30Z",
    "auth_method": "esia",
    "district_id": 3,
    "district_label": "Губинский округ",
    "district_label_sah": "Губинскай уокурук",
    "masked_phone": "+7 914 ***-**-01",
    "masked_esia_oid": "esia:***1001",
    "related_attempts": [
      {
        "id": 14,
        "masked_phone": "+7 914 ***-**-01",
        "masked_esia_oid": "esia:***1001",
        "reason": "duplicate_esia_oid",
        "created_at": "2026-12-02T04:16:05Z"
      }
    ]
  }
  ```
- **Тайна голосования**: `option_id` и `option_text` в `ReceiptTraceOut` намеренно **не возвращаются**.
- **Ошибки**: `404 Not Found` («Голос с таким кодом квитанции не найден.»).

### 2.2 `GET /api/moderator/surveys/{survey_id}/protocol`
Структурированные данные официального протокола для печатного бланка ОА г. Якутска / сохранения в PDF (`FR-005`, `FR-006`, `FR-008`).
- **Ответ `200 OK` (`SurveyProtocolOut`)**:
  ```json
  {
    "survey_id": 1,
    "question": "...",
    "question_sah": "...",
    "status": "active",
    "is_protected": true,
    "starts_at": "2026-11-30T00:00:00Z",
    "ends_at": "2026-12-14T00:00:00Z",
    "generated_at": "2026-12-02T05:00:00Z",
    "total_votes": 12,
    "unique_voters": 12,
    "blocked_attempts_total": 3,
    "options": [
      { "id": 1, "text": "...", "text_sah": "...", "votes_count": 7, "percent": 58.3 }
    ],
    "district_breakdown": [
      {
        "district_id": 1,
        "district_label": "Автодорожный округ",
        "district_label_sah": "...",
        "votes_count": 2,
        "percent": 16.7
      },
      {
        "district_id": null,
        "district_label": "Округ не указан",
        "district_label_sah": "Уокурук ыйыллыбатах",
        "votes_count": 1,
        "percent": 8.3
      }
    ],
    "blocked_by_reason": [
      { "reason": "duplicate_phone", "label_ru": "Повтор по номеру телефона", "count": 2 },
      { "reason": "duplicate_esia_oid", "label_ru": "Повтор по идентификатору ЕСИА", "count": 1 }
    ]
  }
  ```
- **152-ФЗ**: `0` телефонов (даже маскированных), `0` имён, `0` `esia_oid`, `0` `receipt_code`.
- **Инвариант**: сумма `votes_count` по `district_breakdown` (15 округов + «Округ не указан») равна `total_votes`.

### 2.3 `GET /api/moderator/surveys/{survey_id}/protocol.csv`
Скачивание официального протокола в CSV для Excel (`FR-005`, `FR-007`, `FR-008`).
- **Заголовки ответа**:
  - `Content-Type: text/csv; charset=utf-8`
  - `Content-Disposition: attachment; filename="protocol_survey_{survey_id}.csv"`
- **Формат**: UTF-8 с BOM (`\ufeff`), разделитель `;` (стандарт российского Excel для открытия кириллицы без мастера импорта), корректное CSV-экранирование и санитизация значений, начинающихся с `=`, `+`, `-`, `@` (защита от CSV-инъекций).
- **Разделы в CSV**:
  1. Шапка протокола: «Официальный протокол голосования — ОА г. Якутска», номер и вопрос опроса, статус, период, дата формирования (якутское время `UTC+9`), всего голосов, уникальных участников, отбито попыток.
  2. Таблица «Итоги по вариантам»: `Вариант;Голосов;Доля (%)`.
  3. Таблица «Разбивка по округам»: `Округ;Голосов;Доля (%)` (все 15 округов + «Округ не указан»).
  4. Таблица «Сводка отбитых попыток накрутки»: `Причина;Количество`.
  5. Строка подписи: `Ответственный модератор;____________________;Дата / подпись`.
- **152-ФЗ**: `0` персональных данных и контактов граждан.

### 2.4 `GET /api/moderator/analytics`
Сводка для 6-й вкладки «Аналитика» (`FR-010`, `FR-011`).
- **Ответ `200 OK` (`ModeratorAnalyticsOut`)**:
  ```json
  {
    "total_ideas": 18,
    "total_votes": 45,
    "total_surveys": 4,
    "total_blocked_attempts": 7,
    "unspecified_district_votes": 5,
    "by_district": [
      {
        "district_id": 1,
        "label": "Автодорожный округ",
        "label_sah": "Автодорожнай уокурук",
        "ideas_count": 2,
        "votes_count": 6
      }
    ],
    "by_category": [
      {
        "code": "roads",
        "label_ru": "Дороги",
        "label_sah": "Суоллар",
        "ideas_count": 5
      }
    ],
    "moderation_funnel": {
      "clean_approved": 8,
      "flagged_by_local_ai": 6,
      "flagged_toxicity": 2,
      "flagged_nsfw": 1,
      "flagged_duplicates": 3,
      "flagged_rules": 2,
      "rejected_by_moderator": 2,
      "merged_by_moderator": 1,
      "pending_moderation": 3
    }
  }
  ```

### 2.5 `GET /api/moderator/ai-settings` и `PUT /api/moderator/ai-settings`
Чтение и переключение режима «Только локальный ИИ» (`FR-012`, `FR-013`).
- **Тело `PUT` (`AiSettingsIn`)**:
  ```json
  { "local_only": true }
  ```
- **Ответ `200 OK` (`AiSettingsOut`)**:
  ```json
  {
    "local_only": true,
    "external_configured": false,
    "effective_layer3_mode": "local_only",
    "updated_at": "2026-12-02T04:00:00Z"
  }
  ```
  - `effective_layer3_mode`: `"local_only"` если `local_only == true` или `external_configured == false` (при этом если `local_only == false` и ключ настроен, значение `"external_cloud"`).
  - Значение `local_only` по умолчанию при отсутствии записи в `system_settings`: `true`.

### 2.6 `POST /api/moderator/bench/cleanup` *(служебная уборка после нагрузочного прогона, `FR-018`)*
Идемпотентная очистка тестовых артефактов после `scripts/load_and_antifraud_bench.py`.
- **Тело запроса (`BenchCleanupIn`, опционально)**:
  ```json
  {
    "survey_ids": [99],
    "idea_ids": [120],
    "test_phones": ["+79999990001"]
  }
  ```
- **Правила безопасности (защита от случайного удаления реальных данных)**:
  - Опрос `#1` (`PROTECTED_SURVEY_ID = 1`) и любой опрос с `is_protected == True` **никогда не удаляются** (при попытке передать `1` в `survey_ids` он игнорируется или возвращается `403`).
  - Удаляются только опросы, у которых `question` начинается с `"[BENCH] "` (кроме `id == 1`), идеи, у которых `title` начинается с `"[BENCH] "`, и пользователи с `is_moderator == False` и `phone_normalized` в диапазоне `79999990000..79999999999` (или переданные в `test_phones` с тем же префиксом `+7999999`), вместе с их `PointEvent` и каскадными записями.
- **Ответ `200 OK` (`BenchCleanupOut`)**:
  ```json
  {
    "deleted_surveys": 1,
    "deleted_ideas": 2,
    "deleted_users": 3
  }
  ```

---

## 3. Прозрачность Слоёв 1–3 в `IdeaOut.moderation_report`

Для всех новых заявок `moderation_report.layer3` содержит:
- `mode: "local_only" | "external_cloud" | "local_fallback"`
- `external_used: bool`
- `engine: str` (`"local-fallback"` при `local_only=True` и при фолбэке для обратной совместимости; имя модели при успешном внешнем вызове)
- `ai_draft_unavailable: bool` (`true`, когда внешний облачный стенд не использовался; UI определяет штатный локальный режим по `mode === "local_only"`)

---

## 4. Прямые страницы для кнопки «Поделиться» и превью мессенджеров (Frontend Next.js App Router)

- `/ideas/[id]` (`app/src/app/ideas/[id]/page.tsx`):
  - Серверная генерация метаданных `generateMetadata()` запрашивает `GET ${BACKEND_INTERNAL_URL}/api/ideas/${id}` (без токена пользователя).
  - Если ответ `200` (публичный статус): отдаёт `title`, `description` (округ + первые 160 символов описания), `openGraph.images` (первая загруженная фотография инициативы при наличии, иначе `/images/hero-dream-city.jpg`).
  - Если ответ `404` (отклонённая, объединённая, на модерации или несуществующая): отдаёт нейтральный заголовок портала без раскрытия текста/фото заявки (`FR-016`).
- `/votes/[id]` (`app/src/app/votes/[id]/page.tsx`):
  - Серверная генерация метаданных `generateMetadata()` запрашивает `GET ${BACKEND_INTERNAL_URL}/api/surveys/${id}` и отдаёт вопрос опроса, округ/сферу и карточку превью.
  - На самой странице отображается `SurveyCard` + кнопка возврата в «Голосования и инициативы» (`/votes`).
