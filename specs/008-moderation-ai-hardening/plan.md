# Implementation Plan: Spec Kit 008 — Закрытие дыр ИИ-модерации и апгрейд рабочего места модератора

**Branch**: `Vladimir2400/feat-008-moderation-ai-hardening` | **Date**: 2026-12-04 | **Spec**: [spec.md](file:///C:/Users/PC/orca/workspaces/hack-the-ice-TwentyOne/feat-008-moderation-ai-hardening/specs/008-moderation-ai-hardening/spec.md)

## Summary

Полный сквозной апгрейд подсистемы модерации (без миграций БД и без новых пакетов):
- **Track A (`backend/`)**: закрытие 5 найденных дыр логики/безопасности (`status == "pending_moderation"` guard от двойных публикаций, скрытие `moderation_report` от жителя в `POST /api/ideas`, блокировка публикации при `nsfw_flagged` фото до удаления или `confirm_nsfw_override`, персональный rate-limit + антидубль комментариев, усиление Слоя 1 анти-мусором и кросс-окружным поиском дублей, усиление промпта Слоя 3 критериями городской релевантности) + 2 новых эндпоинта модератора (`POST /ideas/{id}/recheck`, `DELETE /ideas/{id}/photos/{photo_id}`) + правка текста идеи и метаданные автора в очереди.
- **Track B (`app/`)**: эргономичное рабочее место модератора в `app/src/app/moderator/page.tsx` (фильтры очереди, автор + дата + геометка, кнопка «Перепроверить ИИ», blur + удаление + подтверждение NSFW-фото, лайтбокс просмотра фото, редактирование текста идеи + Саха-перевода, 5 быстрых чипов причин отклонения, сворачиваемый «Черновик опроса», блокировка кнопок во время запроса и подтверждения опасных действий) + чистая локализация ошибок флуда в `errors.ts`/`i18n.ts`.

## Architecture & Data Flow

```mermaid
flowchart LR
  Citizen["Житель<br/>POST /api/ideas & /comments"] --> RL["RateLimit + Антидубль<br/>(IP + User)"]
  RL --> L1["Слой 1: Правила, анти-мусор<br/>и дубли (округ + город)"]
  L1 --> L2["Слой 2: ONNX<br/>ruBERT + NSFW"]
  L2 --> L3["Слой 3: Local / DeepSeek<br/>(критерии мэрии Якутска)"]
  L3 --> Queue["Очередь модератора<br/>(без утечки отчёта жителю)"]

  Queue --> ModUI["/moderator UI<br/>фильтры · автор · blur 18+ ·<br/>лайтбокс · чипы · правка текста"]
  ModUI -->|"POST /recheck"| L1
  ModUI -->|"DELETE /photos/{id}"| PhotoDel["Удаление фото +<br/>пересчёт отчёта"]
  ModUI -->|"POST /publish (guard + NSFW)"| Pub["Публикация / Опрос<br/>(защита от двойного клика)"]
  ModUI -->|"POST /reject или /merge"| Guard["Проверка статуса<br/>pending_moderation"]
```

## Constitution & Invariant Check

| Принцип | Проверка в Spec Kit 008 |
|---|---|
| **I. Human-Readable User Errors** | Ошибки флуда комментариев (`429` / `409` повторный комментарий) проходят через `formatUserError(err, lang)` на RU и Саха без HTTP-кодов и техтерминов. `POST /api/ideas` больше не отдаёт `moderation_report` жителю. |
| **II. One Citizen — One Vote & 152-FZ** | Авторизация, голосование и квитанции `YKT-*` не меняются; `author_masked_phone` отдаётся только модератору (`include_report=True`). |
| **III. Bilingual (RU/Саха) & ГОСТ 60+** | Новые ключи в `i18n.ts` имеют полноценные переводы RU + Саха; все стили в `moderator/page.tsx` строго на `--yak-*` токенах (0 raw Tailwind цветов), кнопки `>= 48px`, `0 px` overflow на `1440px`/`1280px`/`360px`. |
| **IV. Simplicity & Verification (Ponytail)** | 0 миграций БД, 0 новых зависимостей; TDD-тесты на каждую закрытую дыру (`pytest` + `storefront.test.ts` + `errors.test.ts` + `tsc` + `next build` + живые CDP-скриншоты). |

## Shared API Contract (Track A ↔ Track B — Strict Parity)

### 1. `IdeaOut` (дополнительные поля, заполняются ТОЛЬКО при `include_report=True`)
- `author_user_id: int | None = None`
- `author_name: str | None = None`
- `author_masked_phone: str | None = None`

### 2. `ModeratorPublishIn` (`POST /api/moderator/ideas/{idea_id}/publish`)
Дополнительные опциональные поля (полная обратная совместимость со старыми клиентами):
- `title: str | None = Field(default=None, min_length=5, max_length=200)`
- `title_sah: str | None = Field(default=None, max_length=200)`
- `description: str | None = Field(default=None, min_length=10, max_length=3000)`
- `description_sah: str | None = Field(default=None, max_length=3000)`
- `confirm_nsfw_override: bool = False`

Поведение:
- Если `idea.status != "pending_moderation"` → `409 Conflict` (`"Инициатива уже обработана и не находится на модерации."`).
- Если у идеи есть фото с `nsfw_flagged == True` и `not payload.confirm_nsfw_override` → `400 Bad Request` (`"В заявке есть фото с флагом 18+. Удалите его или подтвердите, что это ложное срабатывание."`).
- Если переданы `title` / `title_sah` / `description` / `description_sah` — обновляются на `idea` (с `.strip()`) до создания опроса и публикации.

### 3. `POST /api/moderator/ideas/{idea_id}/recheck` → `IdeaOut`
- Требует `idea.status == "pending_moderation"`, иначе `409 Conflict`.
- Повторно запускает `moderate_idea(...)` по актуальному тексту/категории/координатам идеи, существующим фото (`[{"nsfw_score": p.nsfw_score, "is_nsfw_flagged": p.nsfw_flagged, "engine": ...}]`) и текущему `ai_local_only` в `system_settings`.
- Обновляет `idea.moderation_report`, коммитит и возвращает `build_idea_out(db, idea, mod, include_report=True)`.

### 4. `DELETE /api/moderator/ideas/{idea_id}/photos/{photo_id}` → `IdeaOut`
- Требует `idea.status == "pending_moderation"`, иначе `409 Conflict`.
- Находит `IdeaPhoto` с `id == photo_id` и `idea_id == idea_id`, иначе `404`.
- Удаляет запись фото из БД и безопасно удаляет файл из `settings.upload_dir` (если путь строго внутри `upload_dir` и файл существует).
- Пересчитывает `idea.moderation_report["layer2"]` (`photos_checked`, `nsfw_score`, `is_nsfw_flagged`) и если `layer3["verdict"] == "reject"` было вызвано только удалённым NSFW-фото — обновляет `layer3` через `local_fallback` (или полный пересчёт локально).
- Возвращает обновлённый `IdeaOut` (`include_report=True`).

### 5. `merge_duplicate_idea` & `reject_idea`
- Оба проверяют `source.status == "pending_moderation"` / `idea.status == "pending_moderation"`, иначе `409 Conflict`.

### 6. `POST /api/ideas` (`backend/app/routers/public.py`)
- Меняет `include_report=True` → `include_report=bool(current_user.is_moderator)`.

### 7. `moderation.py` (Layer 1 & Cross-District Duplicates)
- `run_layer1_text`: добавить детектор `gibberish`:
  - отсутствие осмысленных буквенных слов (доля цифр/символов > 65% при длине >= 10);
  - длинные цепочки согласных `>= 7` подряд без гласных или известные клавиатурные последовательности (`йцукен`, `фывапр`, `ячсмит`, `qwerty`, `asdfgh`, `zxcvbn`);
  - спам одинаковыми словами (при `>= 4` словах доля уникальных слов `< 0.45`, например «тест тест тест тест»).
  - при флаге `gibberish` → `passed = False`, в `local_fallback` причина «Текст похож на случайный набор символов или повтор — требуется проверка модератором.» и `verdict = "review"`.
- `find_duplicate_ideas`:
  - сохраняет существующий поиск внутри `district_id` (`threshold = 0.35`, гео 300 м);
  - добавляет поиск похожих идей в **других округах** с повышенным порогом `threshold = 0.55` (только активные/публичные статусы `notin_(["rejected", "merged"])`), добавляя в элемент поля `other_district: True`, `district_label: str`, `match_reasons: ["text_other_district"]`.

### 8. `llm_adapter.py` (Layer 3 Municipal Relevance Prompt)
- Расширить `system_prompt` в `LLMAdapter.analyze`:
  - Явно задать критерии вердикта:
    - `"reject"` — если заявка шуточная, фантастическая, абсурдная, является личной просьбой, спамом, бессмыслицей или не относится к полномочиям Окружной администрации г. Якутска (городское хозяйство, инфраструктура, соцсфера, благоустройство, безопасность);
    - `"review"` — если есть дубликаты, спорная категория или не хватает конкретики/адреса;
    - `"approve"` — только конструктивная и реалистичная городская инициатива.
  - Пояснить в `reason` конкретную вежливую причину (1 строка на русском).

### 9. Comments Anti-Flood (`rate_limit.py` + `public.py`)
- В `rate_limit.py`: `enforce_comment_rate_limit(request, phone_normalized)` — 30/мин IP + 5/мин на пользователя (`settings.rate_limit_comment_user_per_min = 5` или 5 по умолчанию).
- В `public.py` (`create_comment`):
  - вызывать `await enforce_comment_rate_limit(request, current_user.phone_normalized)`;
  - проверять последний комментарий этого же пользователя к этой же идее за последние 5 минут: если нормализованный текст совпадает → `409 Conflict` (`"Вы уже отправили такой же комментарий."`).

### 10. Frontend (`app/`)
- `app/src/lib/api.ts`: обновить `IdeaOut`, `ModeratorPublishIn`, `ModerationDuplicate`, добавить `recheckIdea(ideaId)` и `deleteIdeaPhoto(ideaId, photoId)`.
- `app/src/lib/i18n.ts` + `app/src/lib/errors.ts` + `app/src/lib/storefront.test.ts`: добавить понятные RU/Саха сообщения об ошибках повторного комментария/частых комментариев и ключи модератора.
- `app/src/app/moderator/page.tsx`:
  - Плашка режима ИИ: всегда показывать компактный статус подключения внешнего стенда (`external_configured`), даже в локальном режиме.
  - Фильтры очереди (`all` / `flagged` / `duplicates` / `clean`) со счётчиками `tabular-nums`.
  - В карточке заявки: дата подачи (`formatYakutskDate`), автор (`author_name` + `author_masked_phone` + кнопка «К автору» → вкладка `users` с подставленным поиском), бейдж координат (`MapPin`) если есть `latitude/longitude`.
  - Фотографии: клик по обычному фото → лайтбокс с `Dialog`/модальным просмотром; если `nsfw_flagged` → `blur-md` + оверлей с кнопкой «Показать» / «Скрыть» + кнопка «Удалить фото» с подтверждением (`window.confirm`); если остались `nsfw_flagged` фото → красный блок с чекбоксом `confirm_nsfw_override` и блокировка кнопок «Опубликовать» до удаления или галочки.
  - Кнопка «Перепроверить ИИ» внутри блока 3-слойной проверки (обновляет конкретную заявку на месте с индикатором загрузки).
  - Сворачиваемый блок «Редактировать текст идеи (RU + Саха)» для правки опечаток заголовка/описания и перевода перед публикацией.
  - 5 быстрых чипов причин отклонения под полем причины.
  - Сворачиваемый по умолчанию блок «Черновик опроса».
  - Состояние `busyIdeaId` (блокировка всех кнопок активной карточки на время запроса) + `window.confirm` перед удалением опроса и удалением фото.

## Execution & Verification Plan

- **Track A (Backend Worker — Hydrogen 4 High, Superpowers TDD)**: правит только `backend/` + пишет pytest-тесты на все 7 сценариев (status guard, no citizen report leak, NSFW publish block + photo delete + override, recheck endpoint, gibberish + cross-district dupes, Layer 3 prompt test, comment rate-limit + duplicate block).
- **Track B (Frontend Worker — Hydrogen 4 High, Superpowers TDD)**: правит только `app/` (`api.ts`, `i18n.ts`, `errors.ts`, `moderator/page.tsx`, `storefront.test.ts`, `errors.test.ts`), соблюдая строгий контракт Track A и 0 raw Tailwind цветов.
- **Track C (Orchestrator Verification)**:
  - Прогнать `pytest` (все старые + новые тесты зелёные) + `tsc --noEmit` + `storefront.test.ts` + `errors.test.ts` + `npm run build`.
  - Поднять локальный стенд, прогнать живой CDP-тест `/moderator` (1440px, 1280px, 360px) с фильтрами, лайтбоксом, «Перепроверить ИИ», чипами отклонения, сворачиваемым черновиком и редактированием текста (`0 px` overflow).
  - После подтверждения владельца: коммит, merge в `main`, push, деплой на VPS + (если владелец передаст ключ `polza.ai`) прописать `LLM_API_KEY` на VPS и проверить живой вызов DeepSeek на «зелье омоложения»!
