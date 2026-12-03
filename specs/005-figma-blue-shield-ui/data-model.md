# Data Model: Spec Kit 005 — 8 городских сфер и оценка идей «За / Против»

**Feature Branch**: `feat-005-figma-redesign`  
**Alembic Migration**: `backend/alembic/versions/0004_idea_votes_and_categories.py`  
**Down Revision**: `0003_receipts_district_and_ai_settings`

## 1. Изменения схемы БД (PostgreSQL + SQLite tests)

### 1.1 Таблица `ideas`

Добавляется 1 столбец:

| Column | Type | Nullable | Default (`server_default`) | Назначение |
|---|---|---|---|---|
| `against_count` | `INTEGER` | `False` | `0` | Количество актуальных голосов «Против» по идее (симметрично `support_count` для «За»). |

Существующие поля `support_count` (`INTEGER`, default `0`) и `category` (`VARCHAR(32)`) сохраняют свои типы — расширение `category` до 8 кодов не требует изменения типа столбца.

### 1.2 Таблица `idea_supports`

Добавляется 1 столбец:

| Column | Type | Nullable | Default (`server_default`) | Назначение |
|---|---|---|---|---|
| `vote_type` | `VARCHAR(8)` | `False` | `'for'` | Тип активной оценки жителя по идее: `'for'` («За») или `'against'` («Против»). |

**Существующий уникальный индекс сохраняется без изменений:**
- `UniqueConstraint("idea_id", "phone_normalized", name="uq_idea_supports_idea_phone")`
- Именно этот индекс на уровне БД гарантирует инвариант **«1 житель = 1 активный голос по идее»** даже при одновременных запросах из двух вкладок.

**Опциональный CHECK constraint (совместимый с PostgreSQL и SQLite):**
- `CheckConstraint("vote_type IN ('for', 'against')", name="ck_idea_supports_vote_type")` (в миграции добавляется безопасно через `batch_alter_table` для SQLite/PostgreSQL совместимости, либо на уровне валидации Pydantic + PostgreSQL `CHECK` при `op.get_bind().dialect.name == "postgresql"` — выбираем `batch_alter_table` или просто `add_column` + валидация Pydantic `Literal["for", "against"]`, чтобы `alembic downgrade` на SQLite и PostgreSQL работал безотказно; в PostgreSQL дополнительно ставим `CHECK (vote_type IN ('for', 'against'))`).

### 1.3 Миграция `0004_idea_votes_and_categories.py`

- `revision = "0004_idea_votes_and_categories"` (30 символов — безопасно помещается в `alembic_version.version_num VARCHAR(64)`).
- `down_revision = "0003_receipts_district_and_ai_settings"`.
- **`upgrade()`**:
  1. `op.add_column("ideas", sa.Column("against_count", sa.Integer(), nullable=False, server_default="0"))`
  2. `op.add_column("idea_supports", sa.Column("vote_type", sa.String(length=8), nullable=False, server_default="for"))`
  3. Для PostgreSQL: `op.create_check_constraint("ck_idea_supports_vote_type", "idea_supports", "vote_type IN ('for', 'against')")`.
  4. Все ранее созданные записи в `idea_supports` автоматически получают `vote_type = 'for'`, все существующие идеи — `against_count = 0`. Ни один голос не теряется.
- **`downgrade()`**:
  1. Для PostgreSQL: `op.drop_constraint("ck_idea_supports_vote_type", "idea_supports", type_="check")`.
  2. `op.drop_column("idea_supports", "vote_type")`.
  3. `op.drop_column("ideas", "against_count")`.

---

## 2. Машина состояний оценки идеи «За / Против»

Для пары `(idea_id, current_user.phone_normalized)` и входящего `vote_type ∈ {"for", "against"}`:

| Текущее состояние записи `IdeaSupport` | Входящий `vote_type` | Действие в транзакции БД | Изменение счётчиков `ideas` | Результат |
|---|---|---|---|---|
| Нет записи | `"for"` | `INSERT (idea_id, phone_normalized, vote_type="for")` | `support_count += 1` | `my_vote = "for"`, `supported_by_me = True` |
| Нет записи | `"against"` | `INSERT (idea_id, phone_normalized, vote_type="against")` | `against_count += 1` | `my_vote = "against"`, `supported_by_me = False` |
| Есть запись с `"for"` | `"for"` | No-op (идемпотентно) | Без изменений | `my_vote = "for"`, `supported_by_me = True` |
| Есть запись с `"against"` | `"against"` | No-op (идемпотентно) | Без изменений | `my_vote = "against"`, `supported_by_me = False` |
| Есть запись с `"for"` | `"against"` | `UPDATE vote_type = "against"` | `support_count = max(0, support_count - 1)`, `against_count += 1` | `my_vote = "against"`, `supported_by_me = False` |
| Есть запись с `"against"` | `"for"` | `UPDATE vote_type = "for"` | `against_count = max(0, against_count - 1)`, `support_count += 1` | `my_vote = "for"`, `supported_by_me = True` |

**Гонка параллельных вставок:**
Если два параллельных запроса пытаются вставить первую оценку одновременно, `uq_idea_supports_idea_phone` вызывает `IntegrityError` на втором запросе — обработчик откатывает конфликт, перечитывает запись и применяет таблицу переходов выше (или возвращает актуальное состояние), гарантируя 0 дублей и 0 ошибок 500.

**Начисление баллов:**
Поддержка / оценка идеи (`POST /api/ideas/{id}/support`) по-прежнему **не начисляет** баллы рейтинга (баллы начисляются только по честной формуле: одобрение идеи `+10`, голос в опросе `+2` с лимитом `50/сут`, «В плане работ» `+25`, «Реализовано» `+50`), поэтому переключение «За / Против» не может использоваться для накрутки баллов.

---

## 3. Перенос оценок при объединении дублей (`merge_idea`)

При вызове `POST /api/moderator/ideas/{source_id}/merge` в `target_id`:
1. Читаются все `IdeaSupport` записи `source` (включая их `vote_type`) и множество `phone_normalized`, уже голосовавших за/против `target`.
2. Для каждой записи `sup` из `source`:
   - Если `sup.phone_normalized` ещё нет в `existing_target_phones`: создаётся `IdeaSupport(idea_id=target.id, phone_normalized=sup.phone_normalized, vote_type=sup.vote_type)`; если `vote_type == "against"` — увеличиваем счётчик перенесённых «Против» (`transferred_against += 1`), иначе «За» (`transferred_for += 1`).
   - Исходная запись `sup` удаляется.
3. Неявный голос автора `source.author_phone` (если ещё не голосовал на `target`) добавляется с `vote_type = "for"` (`transferred_for += 1`).
4. Обновляются оба счётчика на `target`:
   - `target.support_count = (target.support_count or 0) + transferred_for`
   - `target.against_count = (target.against_count or 0) + transferred_against`
5. В ответе `ModeratorMergeOut` сохраняется `transferred_supports = transferred_for + transferred_against` (или `transferred_for` + новое опциональное поле `transferred_against` — см. `contracts/api.md`, обратная совместимость `transferred_supports` сохранена).

---

## 4. Канонический справочник из 8 городских сфер

Порядок 8 карточек на Главной в сетке 4×2 (согласно утверждённому макету Figma):

| # | `code` (канонический) | Русский (`ru`) | Саха тыла (`sah`) | Ключевые алиасы / слова для классификатора |
|---|---|---|---|---|
| 1 | `housing` | ЖКХ и энергетика | Дьиэ-уот, коммунальнай хаһаайыстыба уонна энергетика | `жкх`, `жкх и энергетика`, `энергетика`, `utilities`, `lighting`, `освещение`, `other`, `другое` |
| 2 | `transport` | Транспорт | Тырааныспар | `транспорт`, `общественный транспорт`, `останов`, `автобус`, `маршрут` |
| 3 | `roads` | Передвижение по городу | Куорат иһигэр сылдьыы | `дороги`, `передвижение по городу`, `асфальт`, `тротуар`, `переход`, `светофор`, `велодорожк` |
| 4 | `improvement` | Благоустройство | Тупсаран оҥоруу | `благоустройство`, `beautification`, `парк`, `сквер`, `двор`, `скамейк`, `детск` |
| 5 | `social` | Социальная сфера | Социальнай эйгэ | `социальная сфера`, `школ`, `садик`, `поликлиник`, `библиотек`, `пандус`, `пенсионер` |
| 6 | `business` | Предпринимательство | Урбаан | `предпринимательство`, `бизнес`, `business`, `entrepreneurship`, `ярмарк`, `павильон`, `торговл`, `фермер`, `малый бизнес`, `рынок`, `мастер` |
| 7 | `ecology` | Экология | Экология | `экология`, `озелен`, `дерев`, `мусор`, `раздельн`, `озер`, `воздух` |
| 8 | `sport` | Спорт | Спорт | `спорт`, `sport`, `воркаут`, `стадион`, `каток`, `лыж`, `бегов`, `тренажер`, `футбол`, `баскетбол`, `секци`, `физкультур` |

*Примечание по seed (`backend/app/seed.py`):*
- Инициатива №7 («Спортивная воркаут-площадка и освещение в квартале 17») переводится из `improvement` в `sport` (её текст и ключевые слова уже про спорт).
- Добавляется 16-я стартовая инициатива в категории `business` (например, «Павильоны местных фермеров и ремесленников на ул. Лермонтова», Центральный округ, статус `voting`, реальные координаты Якутска, RU + Саха тексты) — так все 15 округов и все 8 сфер имеют реальные стартовые инициативы без пустых категорий.
