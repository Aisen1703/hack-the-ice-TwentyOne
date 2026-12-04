import assert from "node:assert/strict";
import { ApiError } from "./api";
import { formatUserError } from "./errors";
import type { Lang } from "./i18n";

const FORBIDDEN_IN_USER_TEXT = [
  /\b(400|401|403|404|409|413|422|429|500|502|503|504)\b/,
  /\b(Conflict|Forbidden|Unauthorized|Internal Server Error)\b/i,
  /\b(Аудит\s+БД|БД|API|JWT|HTTP|fetch|Failed to fetch|NetworkError|esia_oid|rate-limit|UNIQUE|EXIF|ONNX|ruBERT|DeepSeek|CORS|receipt_code|хеш)\b/i,
];

function assertCleanUserMessage(msg: string, label: string) {
  assert.ok(msg.trim().length > 5, `${label}: message is empty`);
  for (const rx of FORBIDDEN_IN_USER_TEXT) {
    assert.equal(rx.test(msg), false, `${label}: leaked technical token matching ${rx} in "${msg}"`);
  }
}

const langs: Lang[] = ["ru", "sah"];
const statuses = [400, 401, 403, 404, 409, 413, 422, 429, 500];

for (const lang of langs) {
  for (const status of statuses) {
    const msg = formatUserError(new ApiError(status, `${status} Error: raw detail`), lang);
    assertCleanUserMessage(msg, `status=${status} lang=${lang}`);
  }

  // Network TypeError("Failed to fetch")
  const netMsg = formatUserError(new TypeError("Failed to fetch"), lang);
  assertCleanUserMessage(netMsg, `TypeError lang=${lang}`);

  // Raw contaminated 409 string (as Error and as ApiError)
  const raw409Text =
    "409 Conflict: Вы уже проголосовали в этом опросе (повтор по номеру телефона запрещён). Попытка зафиксирована в Аудите БД.";
  const fromApi409 = formatUserError(new ApiError(409, raw409Text), lang, "vote");
  assertCleanUserMessage(fromApi409, `ApiError409-vote lang=${lang}`);

  const fromRawError409 = formatUserError(new Error(raw409Text), lang);
  assertCleanUserMessage(fromRawError409, `RawError409 lang=${lang}`);

  // Moderator protected survey 403
  const mod403 = formatUserError(
    new ApiError(403, "403 Forbidden: Обязательный опрос #1 защищён от закрытия."),
    lang,
    "moderator"
  );
  assertCleanUserMessage(mod403, `Mod403 lang=${lang}`);
}

// Exact key messages on RU & SAH
assert.equal(
  formatUserError(new ApiError(409, "duplicate"), "ru", "vote"),
  "Вы уже проголосовали в этом опросе. Каждый житель может отдать голос только один раз."
);
assert.equal(
  formatUserError(new ApiError(409, "duplicate"), "sah", "vote"),
  "Эн бу куоластааһыҥҥа номнуо куоластаабытыҥ. Хас биирдии олохтоох биирдэ эрэ куоластыыр бырааптаах."
);
assert.equal(
  formatUserError(new ApiError(409, "already supported"), "ru", "support"),
  "Вы уже поддержали эту идею."
);
assert.equal(
  formatUserError(new ApiError(403, "403 Forbidden: protected"), "ru", "moderator"),
  "Этот опрос защищён от закрытия и удаления."
);
assert.equal(
  formatUserError(new ApiError(422, "value is not a valid integer"), "ru"),
  "Проверьте, пожалуйста, правильно ли заполнены все поля."
);
assert.equal(
  formatUserError(new ApiError(400, "400 Bad Request: Неверный или просроченный SMS-код."), "ru"),
  "Неверный или просроченный SMS-код."
);
assert.equal(
  formatUserError(new ApiError(400, "Передайте esia_oid + phone в /api/auth"), "ru"),
  "Проверьте, пожалуйста, правильно ли заполнены все поля."
);

// T006: Blocked user 403 must return a clean citizen-friendly RU/SAH message without HTTP codes or tech terms
for (const lang of langs) {
  const blocked403 = formatUserError(
    new ApiError(403, "403 Forbidden: Доступ к порталу ограничен модератором."),
    lang,
    "auth"
  );
  assertCleanUserMessage(blocked403, `Blocked403-auth lang=${lang}`);
  assert.notEqual(blocked403, formatUserError(new ApiError(403, "403 Forbidden: protected"), lang, "moderator"));

  const blockedDefault = formatUserError(
    new ApiError(403, "Доступ к порталу ограничен модератором."),
    lang,
    "default"
  );
  assertCleanUserMessage(blockedDefault, `Blocked403-default lang=${lang}`);
  assert.equal(blockedDefault, blocked403);
}
assert.match(
  formatUserError(new ApiError(403, "Доступ к порталу ограничен модератором."), "ru"),
  /ограничен/i
);
assert.notEqual(
  formatUserError(new ApiError(403, "Доступ к порталу ограничен модератором."), "sah"),
  formatUserError(new ApiError(403, "Доступ к порталу ограничен модератором."), "ru")
);

// Track B (004): receipt_code / rate-limit / 404 leaks are always sanitized for residents
for (const lang of langs) {
  const msg429 = formatUserError(new ApiError(429, "429 rate-limit exceeded"), lang, "vote");
  assertCleanUserMessage(msg429, `429-vote lang=${lang}`);
  const msg404 = formatUserError(new ApiError(404, "404 receipt_code not found"), lang, "default");
  assertCleanUserMessage(msg404, `404-receipt lang=${lang}`);
}

// T010 (008): Duplicate comment (409) and comment flood rate-limit (429) on RU & SAH without tech terms/codes
for (const lang of langs) {
  const dupCommentDefault = formatUserError(
    new ApiError(409, "Вы уже отправили такой же комментарий."),
    lang
  );
  assertCleanUserMessage(dupCommentDefault, `409-comment-default lang=${lang}`);
  assert.notEqual(
    dupCommentDefault,
    formatUserError(new ApiError(409, "already supported"), lang, "support"),
    `409-comment-default lang=${lang} must not return support conflict message`
  );

  const dupCommentCtx = formatUserError(
    new ApiError(409, "409 Conflict: duplicate comment"),
    lang,
    "comment"
  );
  assertCleanUserMessage(dupCommentCtx, `409-comment-ctx lang=${lang}`);
  assert.equal(dupCommentCtx, dupCommentDefault);

  const rateCommentCtx = formatUserError(
    new ApiError(429, "429 Too Many Requests: comment rate-limit exceeded"),
    lang,
    "comment"
  );
  assertCleanUserMessage(rateCommentCtx, `429-comment-ctx lang=${lang}`);
  const rateCommentByText = formatUserError(
    new ApiError(429, "Слишком много комментариев за минуту."),
    lang
  );
  assertCleanUserMessage(rateCommentByText, `429-comment-text lang=${lang}`);
  assert.equal(rateCommentByText, rateCommentCtx);

  const mod409 = formatUserError(
    new ApiError(409, "409 Conflict: Инициатива уже обработана и не находится на модерации."),
    lang,
    "moderator"
  );
  assertCleanUserMessage(mod409, `409-moderator lang=${lang}`);
  assert.notEqual(
    mod409,
    formatUserError(new ApiError(409, "already supported"), lang, "support"),
    `409-moderator lang=${lang} must not return support conflict message`
  );
}
assert.notEqual(
  formatUserError(new ApiError(409, "Вы уже отправили такой же комментарий."), "sah"),
  formatUserError(new ApiError(409, "Вы уже отправили такой же комментарий."), "ru")
);
assert.notEqual(
  formatUserError(new ApiError(429, "429 rate-limit"), "sah", "comment"),
  formatUserError(new ApiError(429, "429 rate-limit"), "ru", "comment")
);

console.log("errors self-check passed (all RU/SAH assertions ok)");
