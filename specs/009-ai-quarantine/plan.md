# Implementation Plan: Spec Kit 009 — Авто-карантин ИИ и очистка спама

**Branch**: `Vladimir2400/feat-009-ai-quarantine` | **Date**: 2026-12-04 | **Spec**: [spec.md](file:///C:/Users/PC/orca/workspaces/hack-the-ice-TwentyOne/feat-009-ai-quarantine/specs/009-ai-quarantine/spec.md)

## Summary

Максимально быстрое, чистое и неломающее решение (Ponytail `full`, **0 миграций БД**, **0 регрессий** в 44 существующих тестах):
- Карантин хранится/вычисляется через единый бэкенд-хелпер `compute_is_quarantined(report)` + поля в `IdeaOut` (`is_quarantined: bool = False`, заполняется при `include_report=True`) + флаг `moderation_report["quarantine_overridden"]` при ручном возврате в основную очередь.
- Статус в БД остаётся `pending_moderation`, поэтому **ни один из 44 существующих тестов и `/profile` жителя не ломается**.
- Добавляются ровно 3 простых эндпоинта модератора:
  1. `POST /api/moderator/ideas/{idea_id}/restore-queue` → ставит `quarantine_overridden = True`, возвращает обновлённый `IdeaOut`.
  2. `DELETE /api/moderator/ideas/{idea_id}` → удаляет неопубликованную идею (`pending_moderation`, `rejected`, `merged`), безопасно удаляет фото с диска, чистит `IdeaPhoto`, `IdeaSupport`, `Comment`, `PointEvent` (`entity_id == idea_id`), `409` если идея в публичном статусе!
  3. `POST /api/moderator/ideas/quarantine/purge` → удаляет все `pending_moderation` идеи, у которых `compute_is_quarantined(moderation_report) == True`, возвращает `{"deleted_count": N}`.

## Architecture

```mermaid
flowchart LR
  Report["moderation_report<br/>(L1 rules/gibberish + L2 toxic/nsfw + L3 verdict)"] --> Helper["compute_is_quarantined(report)"]
  Helper -->|"True"| QTab["Карантин ИИ (M)<br/>· Вернуть в очередь<br/>· Удалить<br/>· Очистить карантин"]
  Helper -->|"False"| MainTab["Основная очередь (N)<br/>только живые идеи и дубли"]
  QTab -->|"POST /restore-queue"| MainTab
  QTab -->|"DELETE /{id} / POST /quarantine/purge"| Del["Удаление спама + фото<br/>(защита опубликованных 409)"]
```

## Contract Details

### Backend (`backend/`)
1. `backend/app/moderation.py`:
   - `compute_is_quarantined(report: dict[str, Any] | None) -> bool`:
     - Если `not report` или `report.get("quarantine_overridden")` → `False`.
     - Иначе `True`, если: `not l1.get("passed", True)` OR `bool(l2.get("is_toxic"))` OR `bool(l2.get("is_nsfw_flagged"))` OR `l3.get("verdict") == "reject"`.
   - При вызове `moderate_idea(...)` (включая `recheck_idea`) создаётся свежий `moderation_report` БЕЗ `quarantine_overridden`, поэтому при новом `verdict == "reject"` от DeepSeek заявка автоматически уходит в карантин.
2. `backend/app/schemas.py`:
   - В `IdeaOut`: `is_quarantined: bool = False`.
   - В `ModeratorPurgeOut(BaseModel)`: `deleted_count: int`.
3. `backend/app/routers/public.py` (`build_idea_out`):
   - `is_quarantined=compute_is_quarantined(idea.moderation_report) if include_report else False`.
4. `backend/app/routers/moderator.py`:
   - Хелпер `_hard_delete_unapproved_idea(db, idea)` (удаляет файлы фото из `settings.upload_dir`, чистит `IdeaPhoto`, `IdeaSupport`, `Comment`, `PointEvent`, саму `Idea`; выбрасывает `409` если `idea.status not in ("pending_moderation", "rejected", "merged")` или привязана к `Survey`).
   - `POST /api/moderator/ideas/{idea_id}/restore-queue` → `IdeaOut` (`409` если `status != "pending_moderation"`).
   - `DELETE /api/moderator/ideas/{idea_id}` → `204 No Content`.
   - `POST /api/moderator/ideas/quarantine/purge` → `ModeratorPurgeOut` (важно: объявлять **ДО** динамического `/ideas/{idea_id}` маршрута, хотя тут разные методы `POST` vs `DELETE`).

### Frontend (`app/`)
1. `app/src/lib/api.ts`:
   - `IdeaOut`: добавить `is_quarantined?: boolean`.
   - Добавить `restoreIdeaToQueue(ideaId: number): Promise<IdeaOut>`, `deleteModeratorIdea(ideaId: number): Promise<void>`, `purgeQuarantineIdeas(): Promise<{ deleted_count: number }>`.
2. `app/src/lib/i18n.ts` + `app/src/lib/storefront.test.ts`:
   - Парные ключи RU + Саха для переключателя «Основная очередь (N)» / «Карантин ИИ (M)», кнопок «Вернуть в очередь», «Удалить заявку», «Очистить карантин (M)», уведомлений и пустого состояния карантина.
3. `app/src/app/moderator/page.tsx`:
   - Вверху Tab 1 («Инициативы») добавить чистый сегментированный переключатель:
     - `Основная очередь (N)` — открыта по умолчанию; 4 быстрых фильтра работают внутри неё.
     - `Карантин ИИ (M)` — показывает отсеянные ИИ заявки + красную/спокойную плашку с кнопкой **«Очистить карантин (M)»** (с `window.confirm`).
   - На карточке в карантине: кнопка **«Вернуть в очередь»** + **«Удалить»** (с `window.confirm`). На карточке в основной очереди тоже компактная кнопка **«Удалить»** внутри опасной зоны (с `window.confirm`), чтобы при желании удалить тестовый спам сразу.
   - На верхней KPI-плитке «Очередь на проверку» показывать счётчик основной очереди `mainQueueIdeas.length` (или понятную подпись с карантином), а на вкладке «Инициативы» — общее или основное число.
   - При нажатии «Перепроверить ИИ» если заявка перешла в `is_quarantined === true`, показать уведомление, что заявка перенесена в «Карантин ИИ».
   - Строго 0 raw Tailwind цветов (только `--yak-*` токены), `min-h-12`, `tabular-nums`, `0 px` overflow на `1440px`, `1280px`, `360px`.
