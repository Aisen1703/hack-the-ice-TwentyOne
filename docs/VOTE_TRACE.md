# Трассировка одного голоса («1 житель = 1 голос»)

Короткая шпаргалка по сквозному пути одного голоса от клика в браузере до таблиц PostgreSQL, начисления баллов и обновления счётчиков.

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
    NGX->>API: limit_req 5r/s (burst=10) -> proxy_pass :8000
    API->>API: get_current_user (JWT -> phone_normalized, esia_oid)
    API->>RL: enforce_vote_rate_limit (30/мин IP, 5/мин phone)
    API->>PG: Проверка survey.status=='active' и dup_phone / dup_esia
    alt Новый голос
        API->>PG: INSERT INTO votes (UNIQUE phone & partial UNIQUE esia_oid)
        API->>PG: award_points (+2 балла, cap 50/сут Asia/Yakutsk -> point_events)
        API-->>UI: 200 OK VoteOut (обновлённый SurveyOut, total %, already_voted)
        UI-->>Resident: «Голос учтён! +2 балла» + обновление полос %
    else Дубль (повторный телефон или esia_oid)
        API->>AUD: INSERT INTO vote_audit_attempts (duplicate_phone / duplicate_esia_oid)
        API-->>UI: 409 Conflict
        UI-->>Resident: formatUserError -> понятный текст без кода 409
    end
```

## 2. Пошаговая трассировка по файлам и строкам

1. **Фронтенд: клик и отправка запроса**
   - [`SurveyCard`](../app/src/components/SurveyCard.tsx#L16-L54) ([`app/src/components/SurveyCard.tsx`](../app/src/components/SurveyCard.tsx#L36-L54)): выбор радиокнопки обновляет состояние `choice` ([L128](../app/src/components/SurveyCard.tsx#L128)), отправка формы ([L107](../app/src/components/SurveyCard.tsx#L107), кнопка [L162-L166](../app/src/components/SurveyCard.tsx#L162-L166)) вызывает `handleVote` ([L36-L54](../app/src/components/SurveyCard.tsx#L36-L54)) → `castVote(s.id, choice)` ([L42](../app/src/components/SurveyCard.tsx#L42)).
   - [`castVote`](../app/src/lib/api.ts#L511-L516) ([`app/src/lib/api.ts`](../app/src/lib/api.ts#L511-L516)) вызывает [`apiFetch`](../app/src/lib/api.ts#L329-L385) для `POST /api/surveys/${surveyId}/vote` с JSON `{ option_id }` и заголовком `Authorization: Bearer <token>` из `localStorage` ([`getStoredToken`](../app/src/lib/api.ts#L312-L319), [L334-L339](../app/src/lib/api.ts#L334-L339)). Ошибки HTTP превращаются в `ApiError(res.status, detail)` ([L363-L382](../app/src/lib/api.ts#L363-L382)).

2. **Nginx: защита от флуда и проксирование**
   - [`nginx/nginx.conf`](../nginx/nginx.conf#L1-L22) и [`nginx/https.conf.example`](../nginx/https.conf.example#L7-L41): зона `limit_req_zone $binary_remote_addr zone=votes_limit:10m rate=5r/s;` ([`nginx.conf#L1`](../nginx/nginx.conf#L1), [`https.conf.example#L7`](../nginx/https.conf.example#L7)).
   - Блок `location ~ ^/api/surveys/[^/]+/vote$` ([`nginx.conf#L15-L22`](../nginx/nginx.conf#L15-L22), [`https.conf.example#L34-L41`](../nginx/https.conf.example#L34-L41)) применяет `limit_req zone=votes_limit burst=10 nodelay;` и передаёт запрос в `proxy_pass http://backend:8000` с заголовками `Host`, `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto`.

3. **Backend: авторизация, rate-limit и валидация опроса**
   - Обработчик [`cast_vote`](../backend/app/routers/public.py#L562-L673) ([`backend/app/routers/public.py`](../backend/app/routers/public.py#L562-L673)):
     - **Личность из JWT:** зависимость [`get_current_user`](../backend/app/security.py#L112-L118) → [`get_optional_user`](../backend/app/security.py#L100-L109) → [`decode_access_token`](../backend/app/security.py#L90-L97) ([`backend/app/security.py`](../backend/app/security.py)). `phone_normalized` и `esia_oid` берутся только из БД-профиля `current_user`, а не из тела запроса ([`public.py#L570`](../backend/app/routers/public.py#L570)).
     - **Rate-limit (Redis + fallback):** [`enforce_vote_rate_limit`](../backend/app/rate_limit.py#L83-L96) ([`public.py#L571`](../backend/app/routers/public.py#L571)) ограничивает `30/мин` на IP и `5/мин` на телефон через Redis `INCR`/`EXPIRE` с автоматическим in-memory fallback ([`rate_limit.py#L46-L67`](../backend/app/rate_limit.py#L46-L67)); при превышении — `429 Too Many Requests`.
     - **Проверка состояния опроса:** опрос существует (`404`), `survey.status == "active"` (`400`, если закрыт; см. [L580-L583](../backend/app/routers/public.py#L580-L583)), вариант принадлежит опросу (`400`, [L585-L587](../backend/app/routers/public.py#L585-L587)). IP хешируется через [`hash_ip`](../backend/app/security.py#L70-L73) ([L589](../backend/app/routers/public.py#L589)).

4. **PostgreSQL: запись голоса, баллы и аудит дублей**
   - **Ограничения уникальности** в [`Vote`](../backend/app/models.py#L197-L225) ([`backend/app/models.py`](../backend/app/models.py#L197-L209)): `UniqueConstraint("survey_id", "phone_normalized", name="uq_votes_survey_phone")` ([L200](../backend/app/models.py#L200)) и частичный уникальный индекс `uq_votes_survey_esia_oid` по `(survey_id, esia_oid) WHERE esia_oid IS NOT NULL` ([L201-L208](../backend/app/models.py#L201-L208)).
   - **Успешный голос:** `INSERT INTO votes` (`db.add(vote)` + `await db.flush()`, [`public.py#L631-L643`](../backend/app/routers/public.py#L631-L643)), затем [`award_points`](../backend/app/points.py#L31-L88) ([`public.py#L663`](../backend/app/routers/public.py#L663)) начисляет `+2` балла (`POINTS_BY_EVENT["vote_cast"]`, [`points.py#L13`](../backend/app/points.py#L13)) в таблицу `point_events` ([`models.py#L241-L255`](../backend/app/models.py#L241-L255)) и `users.points` ([`points.py#L78-L87`](../backend/app/points.py#L78-L87)) с учётом суточного лимита `50 баллов/сут` по `Asia/Yakutsk` (`DAILY_VOTE_POINTS_CAP`, [`yakutsk_day_bounds_utc`](../backend/app/points.py#L21-L28), [L61-L76](../backend/app/points.py#L61-L76)), затем `await db.commit()` ([`public.py#L664`](../backend/app/routers/public.py#L664)). *(Сам успешный голос фиксируется в `votes` с `masked_phone`, `masked_esia_oid`, `ip_hash` и виден в [`GET /api/moderator/audit/{survey_id}`](../backend/app/routers/moderator.py#L434-L489).)*
   - **Дубль (повтор по телефону или `esia_oid`):** срабатывает предпроверка ([`public.py#L592-L629`](../backend/app/routers/public.py#L592-L629)) либо при гонке перехватывается `IntegrityError` → `await db.rollback()` ([`public.py#L644-L661`](../backend/app/routers/public.py#L644-L661)). В таблицу `vote_audit_attempts` ([`VoteAuditAttempt`](../backend/app/models.py#L227-L238)) пишется строка с `reason` (`duplicate_phone` или `duplicate_esia_oid`), после чего возвращается `409 Conflict`. На клиенте [`SurveyCard.tsx`](../app/src/components/SurveyCard.tsx#L47-L50) передаёт ошибку в [`formatUserError`](../app/src/lib/errors.ts#L102-L124) (`app/src/lib/errors.ts`), который выводит текст без кода `409` и технических терминов ([L10-L11](../app/src/lib/errors.ts#L10-L11)).

5. **Пересчёт процентов и обновление UI**
   - [`build_survey_out`](../backend/app/routers/public.py#L123-L189) ([`public.py#L666`](../backend/app/routers/public.py#L666)) агрегирует голоса по `option_id` ([L126-L134](../backend/app/routers/public.py#L126-L134)) и выравнивает округлённые проценты к `100.0%` ([L144-L152](../backend/app/routers/public.py#L144-L152)), возвращая `VoteOut` с обновлённым `SurveyOut`.
   - [`SurveyCard.tsx`](../app/src/components/SurveyCard.tsx#L43-L46) передаёт `res.survey` в `onUpdated` (обновляется состояние на [`/votes`](../app/src/app/votes/page.tsx#L279-L285), главной [`HomeClient.tsx`](../app/src/components/HomeClient.tsx#L234) и в карточке идеи [`IdeaDetailDialog.tsx`](../app/src/components/IdeaDetailDialog.tsx#L285)) и вызывает `refreshUser()`. Закрытые/завершённые итоги на [`/results`](../app/src/app/results/page.tsx#L53-L63) загружаются через `GET /api/results` ([`list_public_results`](../backend/app/routers/public.py#L676-L691)) с тем же расчётом процентов.

## 3. SQL-команды для живой проверки в PostgreSQL на VPS

Подключение к БД на сервере: `docker compose exec postgres psql -U golos -d golos`

```sql
-- 1. Последние учтённые голоса и распределение по вариантам опроса #1
SELECT v.id, v.survey_id, v.masked_phone, v.masked_esia_oid, o.text AS option_text, v.created_at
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
