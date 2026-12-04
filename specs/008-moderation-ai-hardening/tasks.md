# Tasks: Spec Kit 008 — Закрытие дыр ИИ-модерации и апгрейд рабочего места модератора

**Input**: `specs/008-moderation-ai-hardening/spec.md` (Clarified 16/16), `specs/008-moderation-ai-hardening/plan.md`
**Execution**: 2 параллельных воркера Hydrogen 4 High (Superpowers TDD) с непересекающимися зонами ответственности:
- **Track A (`backend/` only)**: задачи `T001–T009`
- **Track B (`app/` only)**: задачи `T010–T017`
- **Track C (Orchestrator)**: совместная проверка контракта, `pytest` + `storefront/errors/tsc/build`, живые CDP-скриншоты `1440px/1280px/360px`, коммит и деплой после подтверждения владельца.

---

## Track A — Backend Hardening & AI Moderation (`backend/` ONLY)

- [ ] **T001** [TDD Red] Создать/дополнить тесты в `backend/tests/test_moderation_hardening.py` (не ломая существующие тесты):
  - двойной вызов `publish_idea` / `reject_idea` / `merge_duplicate_idea` на уже обработанной идее возвращает `409`, не создаёт второй опрос и не начисляет повторные баллы;
  - `POST /api/ideas` обычным жителем возвращает `moderation_report is None`;
  - публикация идеи с `nsfw_flagged=True` фото без `confirm_nsfw_override=True` возвращает `400`, а после `DELETE /api/moderator/ideas/{id}/photos/{photo_id}` или с `confirm_nsfw_override=True` проходит `200`;
  - `POST /api/moderator/ideas/{id}/recheck` пересчитывает `moderation_report` по текущему `ai_local_only` и возвращает обновлённую идею с `author_name` / `author_masked_phone`;
  - правка `title`, `title_sah`, `description`, `description_sah` при публикации сохраняется на идее;
  - `run_layer1_text` ловит клавиатурный мусор/повторы (`gibberish`), а `find_duplicate_ideas` находит высокопохожую идею в другом округе с `other_district=True`;
  - `POST /api/ideas/{id}/comments` блокирует повтор того же комментария (`409`) и превышение лимита пользователя (`429`).
- [ ] **T002** Обновить `backend/app/schemas.py`:
  - Добавить опциональные `author_user_id`, `author_name`, `author_masked_phone` в `IdeaOut`.
  - Расширить `ModeratorPublishIn` опциональными полями `title`, `title_sah`, `description`, `description_sah` и `confirm_nsfw_override: bool = False`.
- [ ] **T003** Обновить `backend/app/moderation.py`:
  - Добавить детектор `gibberish` (клавиатурный спам, длинные цепочки согласных, перекос цифр/символов, повтор одинаковых слов) в `run_layer1_text`.
  - Добавить в `find_duplicate_ideas` кросс-окружной поиск высокопохожих инициатив (`threshold = 0.55`) с полями `other_district: True` и `district_label`.
- [ ] **T004** Обновить `backend/app/llm_adapter.py`:
  - Усилить `system_prompt` в `LLMAdapter.analyze` чёткими правилами городской релевантности (отклонять шутки, фантастику, абсурд, личные просьбы и темы вне полномочий ОА г. Якутска с вежливым обоснованием).
  - В `local_fallback` обработать флаг `gibberish` (`verdict="review"`, понятная причина).
- [ ] **T005** Обновить `backend/app/rate_limit.py` и `backend/app/routers/public.py`:
  - В `rate_limit.py`: добавить `enforce_comment_rate_limit(request, phone_normalized)` (30/мин IP + 5/мин на пользователя).
  - В `public.py`:
    - в `create_idea`: заменить `include_report=True` на `include_report=bool(current_user.is_moderator)`;
    - в `build_idea_out`: при `include_report=True` заполнять `author_user_id`, `author_name`, `author_masked_phone` (подгружая `User` при необходимости);
    - в `create_comment`: применить `enforce_comment_rate_limit` и блокировать идентичный комментарий того же пользователя к этой же идее за последние 5 минут (`409 Conflict`).
- [ ] **T006** Обновить `backend/app/routers/moderator.py`:
  - Добавить status-guard `if idea.status != "pending_moderation": raise HTTPException(409, ...)` в `publish_idea`, `merge_duplicate_idea`, `reject_idea`.
  - В `publish_idea`: проверять наличие `nsfw_flagged` фото (блокировать `400`, если `not payload.confirm_nsfw_override`) и применять опциональные правки `title`, `title_sah`, `description`, `description_sah`.
  - Добавить `POST /api/moderator/ideas/{idea_id}/recheck` (перепрогон 3 слоёв по актуальному режиму `ai_local_only`).
  - Добавить `DELETE /api/moderator/ideas/{idea_id}/photos/{photo_id}` (удаление фото из БД + безопасное удаление файла с диска + пересчёт `layer2`/`layer3` отчёта).
- [ ] **T007** [Verification] Запустить полный `pytest -q` в `backend/` (используя рабочее окружение Python 3.13 с `pytest`) — все старые и новые тесты должны быть зелёными; проверить `git status` (затронута только папка `backend/`, коммит НЕ делать).

---

## Track B — Moderator Workspace UX/UI & Error Localization (`app/` ONLY)

- [ ] **T010** [TDD Red] Расширить `app/src/lib/errors.test.ts` (проверка человекочитаемой ошибки при повторном комментарии `409` и частых комментариях `429` на RU и Саха без техтерминов/HTTP-кодов) и `app/src/lib/storefront.test.ts` (проверка новых RU/SAH ключей в `i18n.ts`). Запустить тесты и убедиться, что падают до реализации.
- [ ] **T011** Обновить `app/src/lib/i18n.ts` и `app/src/lib/errors.ts`:
  - Добавить парные ключи RU + полноценные переводы Саха (не копии RU, без `DEV_TOKENS` и HTTP-кодов) для ошибок флуда комментариев и новых элементов очереди модератора (фильтры, кнопка «Перепроверить ИИ», NSFW blur/удаление/подтверждение, правка текста, автор, чипы причин отклонения, статус ключа внешнего ИИ).
  - В `errors.ts` аккуратно обработать повторный комментарий и лимит комментариев.
- [ ] **T012** Обновить `app/src/lib/api.ts`:
  - Расширить `IdeaOut` опциональными `author_user_id?: number | null`, `author_name?: string | null`, `author_masked_phone?: string | null`.
  - Расширить тип дубликата опциональными `other_district?: boolean`, `district_label?: string | null`.
  - Расширить payload `publishIdea` опциональными `title`, `title_sah`, `description`, `description_sah`, `confirm_nsfw_override`.
  - Добавить функции `recheckIdea(ideaId: number): Promise<IdeaOut>` (`POST /api/moderator/ideas/${ideaId}/recheck`) и `deleteIdeaPhoto(ideaId: number, photoId: number): Promise<IdeaOut>` (`DELETE /api/moderator/ideas/${ideaId}/photos/${photoId}`).
- [ ] **T013** Обновить очередь заявок в `app/src/app/moderator/page.tsx` — верхняя панель и шапка карточки:
  - В плашке режима ИИ показывать честный бейдж, подключён ли внешний стенд на сервере (`aiSettings.external_configured`), даже когда включён локальный режим.
  - Добавить быстрые фильтры очереди: `Все (N)`, `С замечаниями ИИ (N)`, `С дублями (N)`, `Чистые (N)` с `tabular-nums`, `min-h-12`.
  - В шапке каждой заявки отображать дату подачи (`formatYakutskDate`), имя и маску телефона автора (с кнопкой «К автору» → переход во вкладку `users` с подставленным поиском по имени/маске), и компактный бейдж геометки (`MapPin`), если есть координаты.
- [ ] **T014** Обновить фото, 3-слойный блок ИИ и правку текста в `app/src/app/moderator/page.tsx`:
  - **Фото**: клик по обычному фото открывает крупный лайтбокс-просмотрщик с кнопкой закрытия (`Esc` / кнопка); если `p.nsfw_flagged` — размывать фото (`blur-md`) с кнопкой «Показать»/«Скрыть» и кнопкой «Удалить фото» (`window.confirm` → `deleteIdeaPhoto` → обновить заявку на месте).
  - **Блокировка публикации при NSFW**: если в заявке есть фото с `nsfw_flagged`, показывать предупреждение с чекбоксом «Подтверждаю, что фото не нарушает правила (ложное срабатывание)» и блокировать кнопки «Опубликовать» до удаления фото или установки чекбокса.
  - **Кнопка «Перепроверить ИИ»**: прямо в блоке 3-слойной проверки (вызывает `recheckIdea(idea.id)`, обновляет карточку, категорию и черновик опроса на месте без перезагрузки всей очереди).
  - **Кросс-окружные дубли**: если у найденного дубля `other_district === true`, показывать пометку `(другой округ: ...)`.
  - **Сворачиваемый блок «Редактировать текст идеи (RU + Саха)»**: поля для правки `title`, `description`, `title_sah`, `description_sah`, передаваемые в `publishIdea`.
- [ ] **T015** Обновить панель действий и защиту от ошибок в `app/src/app/moderator/page.tsx`:
  - Под полем «Причина отклонения» добавить 5 быстрых чипов-шаблонов в 1 клик.
  - Сделать блок «Черновик опроса» сворачиваемым по умолчанию (раскрывается в 1 клик).
  - Добавить `busyIdeaId` — блокировать кнопки активной карточки на время выполнения `publish` / `merge` / `reject` / `recheck` / `deletePhoto`.
  - Добавить `window.confirm` перед удалением опроса (`handleDeleteSurvey`) и удалением фото.
  - Строго: 0 сырых Tailwind-цветов (только `--yak-*`), не ломать 6 вкладок, `ProtocolPrintView`, `data-no-print`, Excel `.xlsx` и защиту опроса №1.
- [ ] **T016** [Verification] Запустить все фронтенд-проверки в `app/`:
  - `npx tsc --noEmit` (0 ошибок)
  - `npx tsx src/lib/storefront.test.ts` (passed)
  - `npx tsx src/lib/errors.test.ts` (passed)
  - `npx tsx src/lib/phone.test.ts` (passed)
  - `npx tsx src/lib/ymaps.test.ts` (5/5 passed)
  - `npm run build` (12/12 страниц чисто)
  - Проверить `git status` (затронута только папка `app/`, коммит НЕ делать).

---

## Track C — Joint Verification & Release (Orchestrator)

- [ ] **T017** Сверить контракт Track A ↔ Track B, прогнать совместный `pytest` + `storefront/errors/tsc/build`, поднять локальный стенд и снять живые CDP-скриншоты `/moderator` (`1440px`, `1280px`, `360px`, `0 px` overflow). Показать отчёт владельцу до коммита, merge в `main` и деплоя на VPS (плюс прописать `LLM_API_KEY` на VPS, когда владелец его передаст).
