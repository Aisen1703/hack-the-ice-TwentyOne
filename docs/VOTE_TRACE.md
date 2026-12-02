# Трассировка одного голоса («1 житель = 1 голос» и квитанция `YKT-XX-XXXXXX`)

Короткая шпаргалка по сквозному пути одного голоса от клика в браузере до таблиц PostgreSQL, выдачи обезличенной квитанции `YKT-XX-XXXXXX`, привязки округа, начисления баллов и трассировки в `/moderator` без раскрытия выбранного варианта.

## 1. Схема прохождения запроса

```mermaid
sequenceDiagram
    autonumber
    actor Resident as Житель (/votes)
    participant UI as SurveyCard.tsx + api.ts
    participant NGX as Nginx (votes_limit)
    participant API as FastAPI cast_vote
    participant RL as Redis / RateLimiter
    participant PG as PostgreSQL (votes, point_events)
    participant AUD as PostgreSQL (vote_audit_attempts)

    Resident->>UI: Выбор варианта и клик «Проголосовать»
    UI->>NGX: POST /api/surveys/{id}/vote + Bearer JWT
    NGX->>API: limit_req 5r/s (burst=10 -> 429) -> proxy_pass :8000
    API->>API: get_current_user (JWT -> phone_normalized, esia_oid, district_id)
    API->>RL: enforce_vote_rate_limit (30/мин IP, 5/мин phone)
    API->>PG: Проверка survey.status=='active' и dup_phone / dup_esia
    alt Новый голос
        API->>API: generate_receipt_code(survey_id) -> YKT-XX-XXXXXX (ретрай при коллизии)
        API->>PG: INSERT INTO votes (UNIQUE phone, partial UNIQUE esia_oid, uq_votes_receipt_code, district_id)
        API->>PG: award_points (+2 балла, cap 50/сут Asia/Yakutsk -> point_events)
        API-->>UI: 200 OK VoteOut (SurveyOut, receipt_code, voted_at, district_*)
        UI-->>Resident: «Голос учтён! +2 балла» + карточка квитанции YKT-XX-XXXXXX + сохранение в /profile
    else Дубль (повторный телефон или esia_oid)
        API->>AUD: INSERT INTO vote_audit_attempts (duplicate_phone / duplicate_esia_oid)
        API-->>UI: 409 Conflict
        UI-->>Resident: formatUserError -> понятный текст без кода 409
    end
```

## 2. Пошаговая трассировка по файлам и строкам

1. **Фронтенд: клик, отправка запроса и показ квитанции**
   - [`SurveyCard`](../app/src/components/SurveyCard.tsx#L24-L267) ([`app/src/components/SurveyCard.tsx`](../app/src/components/SurveyCard.tsx#L54-L80)): выбор радиокнопки обновляет состояние `choice` ([L194-L195](../app/src/components/SurveyCard.tsx#L194-L195)), отправка формы ([L174](../app/src/components/SurveyCard.tsx#L174), кнопка [L229-L233](../app/src/components/SurveyCard.tsx#L229-L233)) вызывает `handleVote` ([L54-L80](../app/src/components/SurveyCard.tsx#L54-L80)) → `castVote(s.id, choice)` ([L60](../app/src/components/SurveyCard.tsx#L60)).
   - При успешном ответе `VoteOut` (`res.receipt_code`) карточка сохраняет квитанцию в состояние `receipt` ([L62-L69](../app/src/components/SurveyCard.tsx#L62-L69)) и отображает блок «Квитанция голоса» с кодом `YKT-XX-XXXXXX`, временем учёта по Якутску, округом и кнопкой копирования `>= 48×48 px` ([L133-L172](../app/src/components/SurveyCard.tsx#L133-L172)), а также кнопку [`ShareButton`](../app/src/components/SurveyCard.tsx#L258-L262) со ссылкой на `/votes/{id}`.
   - [`castVote`](../app/src/lib/api.ts#L658-L663) ([`app/src/lib/api.ts`](../app/src/lib/api.ts#L658-L663)) вызывает [`apiFetch`](../app/src/lib/api.ts#L469-L537) для `POST /api/surveys/${surveyId}/vote` с JSON `{ option_id }` и заголовком `Authorization: Bearer <token>` из `localStorage` ([`getStoredToken`](../app/src/lib/api.ts#L452-L459)). Ошибки HTTP превращаются в `ApiError(res.status, detail)` ([L6-L15](../app/src/lib/api.ts#L6-L15), [L521](../app/src/lib/api.ts#L521)).

2. **Nginx: защита от флуда и проксирование**
   - [`nginx/nginx.conf`](../nginx/nginx.conf#L1-L37) и [`nginx/https.conf.example`](../nginx/https.conf.example#L7-L58): зона `limit_req_zone $binary_remote_addr zone=votes_limit:10m rate=5r/s;` ([`nginx.conf#L1`](../nginx/nginx.conf#L1), [`https.conf.example#L7`](../nginx/https.conf.example#L7)) и `limit_req_status 429;`.
   - Блок `location ~ ^/api/surveys/[^/]+/vote$` ([`nginx.conf#L30-L37`](../nginx/nginx.conf#L30-L37), [`https.conf.example#L51-L58`](../nginx/https.conf.example#L51-L58)) применяет `limit_req zone=votes_limit burst=10 nodelay;` и передаёт запрос в `proxy_pass http://backend:8000` с заголовками `Host`, `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto`.

3. **Backend: авторизация, округ, rate-limit и валидация опроса**
   - Обработчик [`cast_vote`](../backend/app/routers/public.py#L635-L788) ([`backend/app/routers/public.py`](../backend/app/routers/public.py#L635-L788)):
     - **Личность и округ из JWT/БД:** зависимость [`get_current_user`](../backend/app/security.py#L132-L139) → [`get_optional_user`](../backend/app/security.py#L120-L129) → [`decode_access_token`](../backend/app/security.py#L99-L106) ([`backend/app/security.py`](../backend/app/security.py)). `phone_normalized`, `esia_oid` и `district_id` берутся только из профиля `current_user` в БД (`PATCH /api/auth/me/district` в [`auth.py#L201-L215`](../backend/app/routers/auth.py#L201-L215)), а не из тела запроса ([`public.py#L664-L669`](../backend/app/routers/public.py#L664-L669)).
     - **Rate-limit (Redis + fallback):** [`enforce_vote_rate_limit`](../backend/app/rate_limit.py#L83-L96) ([`public.py#L644`](../backend/app/routers/public.py#L644)) ограничивает `30/мин` на IP и `5/мин` на телефон через Redis `INCR`/`EXPIRE` с автоматическим in-memory fallback ([`rate_limit.py#L46-L67`](../backend/app/rate_limit.py#L46-L67)); при превышении — `429 Too Many Requests`.
     - **Проверка состояния опроса:** опрос существует (`404`), `survey.status == "active"` (`400`, если закрыт; [L653-L656](../backend/app/routers/public.py#L653-L656)), вариант принадлежит опросу (`400`, [L658-L660](../backend/app/routers/public.py#L658-L660)). IP хешируется через [`hash_ip`](../backend/app/security.py#L79-L82) ([L662](../backend/app/routers/public.py#L662)).

4. **PostgreSQL: генерация квитанции `YKT-XX-XXXXXX`, запись голоса, баллы и аудит дублей**
   - **Ограничения уникальности** в [`Vote`](../backend/app/models.py#L208-L241) ([`backend/app/models.py`](../backend/app/models.py#L208-L241)): `UniqueConstraint("survey_id", "phone_normalized", name="uq_votes_survey_phone")` ([L211](../backend/app/models.py#L211)), частичный уникальный индекс `uq_votes_survey_esia_oid` по `(survey_id, esia_oid) WHERE esia_oid IS NOT NULL` ([L212-L219](../backend/app/models.py#L212-L219)) и уникальный индекс квитанции `uq_votes_receipt_code` (миграция [`0003_receipts_district_and_ai_settings.py#L89`](../backend/alembic/versions/0003_receipts_district_and_ai_settings.py#L89)).
   - **Генерация квитанции и вставка голоса:** [`generate_receipt_code`](../backend/app/security.py#L34-L37) формирует обезличенный код `YKT-{survey_id:02d}-{6 символов из 23456789ABCDEFGHJKLMNPQRSTUVWXYZ}` через `secrets.choice`. В [`cast_vote`](../backend/app/routers/public.py#L713-L751) выполняется `INSERT INTO votes` (`receipt_code`, `district_id`, `masked_phone`, `masked_esia_oid`, `ip_hash`) с до 5 ретраями при редкой коллизии `receipt_code`, затем [`award_points`](../backend/app/points.py#L31-L88) ([`public.py#L756`](../backend/app/routers/public.py#L756)) начисляет `+2` балла (`vote_cast`) в `point_events` ([`models.py#L258-L272`](../backend/app/models.py#L258-L272)) и `users.points` с суточным лимитом `50 баллов/сут` по `Asia/Yakutsk` (`DAILY_VOTE_POINTS_CAP`, [`points.py#L18-L28`](../backend/app/points.py#L18-L28)), затем `await db.commit()` ([`public.py#L757`](../backend/app/routers/public.py#L757)).
   - **Дубль (повтор по телефону или `esia_oid`):** срабатывает предпроверка ([`public.py#L672-L709`](../backend/app/routers/public.py#L672-L709)) либо при параллельной гонке перехватывается `IntegrityError` → `await db.rollback()` ([`public.py#L731-L751`](../backend/app/routers/public.py#L731-L751)). В таблицу `vote_audit_attempts` ([`VoteAuditAttempt`](../backend/app/models.py#L244-L255)) пишется строка с `reason` (`duplicate_phone` или `duplicate_esia_oid`), после чего возвращается `409 Conflict`. На клиенте [`SurveyCard.tsx`](../app/src/components/SurveyCard.tsx#L73-L77) передаёт ошибку в [`formatUserError`](../app/src/lib/errors.ts#L111-L133), который выводит текст без кода `409` и технических терминов.

5. **Хранение в ЛК, пересчёт процентов и трассировка в `/moderator` без раскрытия выбора**
   - **Обновление UI и личный кабинет (`/profile`):** [`build_survey_out`](../backend/app/routers/public.py#L199-L258) ([`public.py#L775`](../backend/app/routers/public.py#L775)) агрегирует голоса по `option_id` и выравнивает проценты к `100.0%` (`compute_percents`, [L187-L196](../backend/app/routers/public.py#L187-L196)), возвращая `VoteOut` с `receipt_code`, `voted_at`, `district_*` и обновлённым `SurveyOut`. [`SurveyCard.tsx`](../app/src/components/SurveyCard.tsx#L61-L72) обновляет карточки на [`/votes`](../app/src/app/votes/page.tsx#L343-L348), главной [`HomeClient.tsx`](../app/src/components/HomeClient.tsx#L234) и в [`IdeaDetailDialog.tsx`](../app/src/components/IdeaDetailDialog.tsx#L417-L420). Все прошлые квитанции жителя возвращаются через [`get_cabinet`](../backend/app/routers/public.py#L902-L976) (`my_votes`) и отображаются на [`/profile`](../app/src/app/profile/page.tsx#L336-L398) с кнопкой копирования. Итоги на [`/results`](../app/src/app/results/page.tsx#L53-L63) загружаются через `GET /api/results` ([`list_public_results`](../backend/app/routers/public.py#L790-L806)).
   - **Трассировка квитанции в `/moderator` (тайна голосования):** публичный поиск по квитанции отсутствует (`401`/`403` на `/api/moderator/audit/receipt/*`). Модератор в [`/moderator`](../app/src/app/moderator/page.tsx#L245) использует поиск `?q=` в [`GET /api/moderator/audit/{survey_id}`](../backend/app/routers/moderator.py#L537-L609) и карточку трассировки [`GET /api/moderator/audit/receipt/{receipt_code}`](../backend/app/routers/moderator.py#L485-L534) ([`fetchReceiptTrace`](../app/src/lib/api.ts#L793-L796)): возвращаются время учёта, способ входа (`sms` / `esia`), округ, маскированные контакты и связанные отбитые попытки `VoteAuditAttempt`, **без полей `option_id` и `option_text`**.
   - **Официальный протокол голосования:** [`GET /api/moderator/surveys/{survey_id}/protocol`](../backend/app/routers/moderator.py#L724-L726) и [`protocol.csv`](../backend/app/routers/moderator.py#L729-L773) (`UTF-8 BOM`, `;`, защита от формульных инъекций `_csv_safe`, матрица 15 округов + «Округ не указан», сводка отбитых попыток, **0 ПДн и 0 квитанций**), а также печатный PDF-бланк ОА г. Якутска [`ProtocolPrintView.tsx`](../app/src/components/ProtocolPrintView.tsx).

## 3. SQL-команды для живой проверки в PostgreSQL на VPS

Подключение к БД на сервере: `docker compose exec postgres psql -U golos -d golos`

```sql
-- 1. Последние учтённые голоса с квитанцией YKT-XX-XXXXXX и округом
SELECT v.id, v.survey_id, v.receipt_code, v.district_id, v.masked_phone, v.masked_esia_oid, o.text AS option_text, v.created_at
FROM votes v
JOIN survey_options o ON o.id = v.option_id
WHERE v.survey_id = 1
ORDER BY v.created_at DESC
LIMIT 10;

-- 2. Зафиксированные попытки повторного голосования (409 Conflict)
SELECT id, survey_id, masked_phone, masked_esia_oid, reason, created_at
FROM vote_audit_attempts
ORDER BY created_at DESC
LIMIT 10;

-- 3. Начисленные баллы за голосование (идемпотентные события point_events)
SELECT pe.id, u.masked_phone, pe.event_type, pe.points, pe.entity_id AS survey_id, pe.created_at
FROM point_events pe
JOIN users u ON u.id = pe.user_id
WHERE pe.event_type = 'vote_cast'
ORDER BY pe.created_at DESC
LIMIT 10;
```
