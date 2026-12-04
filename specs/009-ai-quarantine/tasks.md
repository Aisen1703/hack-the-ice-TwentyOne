# Tasks: Spec Kit 009 — Авто-карантин ИИ и очистка спама

**Input**: `specs/009-ai-quarantine/spec.md`, `specs/009-ai-quarantine/plan.md`
**Execution**: Один воркер `antigravity` (`--model gemini-4-hydrogen --effort high`, Superpowers TDD + verification-before-completion + Ponytail) в ветке `feat-009-ai-quarantine`.

## Tasks

- [ ] **T001** [TDD Red] Создать `backend/tests/test_ai_quarantine.py` с тестами:
  - мусорная/матерная/NSFW/отклонённая ИИ заявка получает `is_quarantined=True` в `GET /api/moderator/ideas/pending`, а чистая и дубль без красного флага — `is_quarantined=False`;
  - `POST /api/moderator/ideas/{id}/restore-queue` переводит `is_quarantined` в `False` и сохраняет это в БД;
  - `POST /api/moderator/ideas/{id}/recheck` при `verdict="reject"` сбрасывает старый override и снова ставит `is_quarantined=True`;
  - `DELETE /api/moderator/ideas/{id}` удаляет неопубликованную заявку и её фото, но возвращает `409` для опубликованной/опросной инициативы;
  - `POST /api/moderator/ideas/quarantine/purge` удаляет только `quarantined` заявки, не трогая чистые `pending_moderation` и опубликованные.
- [ ] **T002** Реализовать `compute_is_quarantined` в `backend/app/moderation.py`, добавить `is_quarantined` и `ModeratorPurgeOut` в `backend/app/schemas.py`, обновить `build_idea_out` в `backend/app/routers/public.py`.
- [ ] **T003** Реализовать `POST /ideas/{id}/restore-queue`, `DELETE /ideas/{id}` и `POST /ideas/quarantine/purge` с безопасным удалением фото и защитой опубликованных инициатив (`409`) в `backend/app/routers/moderator.py`. Прогнать весь `pytest -q` (через python venv `C:\Users\PC\orca\workspaces\hack-the-ice-TwentyOne\sync-specs-v3\backend\.venv\Scripts\python.exe`).
- [ ] **T004** [TDD Red] Расширить `app/src/lib/storefront.test.ts` проверками новых ключей RU/SAH для карантина ИИ.
- [ ] **T005** Добавить `restoreIdeaToQueue`, `deleteModeratorIdea`, `purgeQuarantineIdeas` и `is_quarantined?: boolean` в `app/src/lib/api.ts`; добавить переводы RU + Саха в `app/src/lib/i18n.ts`.
- [ ] **T006** Обновить вкладку «Инициативы» в `app/src/app/moderator/page.tsx`: переключатель «Основная очередь (N)» / «Карантин ИИ (M)», кнопка «Очистить карантин», кнопки «Вернуть в очередь» и «Удалить заявку» (с `window.confirm`), уведомление при авто-переносе после «Перепроверить ИИ». Строго `--yak-*` токены, `min-h-12`, `0 px` overflow.
- [ ] **T007** [Verification] Прогнать ВСЕ проверки с реальным свежим выводом:
  - `backend/`: `pytest -q` (44 старых + 5 новых = 49+ зелёных)
  - `app/`: `npx tsc --noEmit`, `storefront.test.ts`, `errors.test.ts`, `phone.test.ts`, `ymaps.test.ts`, `npm run build` (`12/12`)
  - НЕ коммитить, НЕ пушить (оставить для визуальной проверки оркестратором и подтверждения владельца).
