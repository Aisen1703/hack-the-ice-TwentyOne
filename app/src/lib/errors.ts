import { ApiError } from "./api";
import { t, type Lang } from "./i18n";

export type UserErrorContext = "vote" | "support" | "comment" | "auth" | "moderator" | "default";

const MESSAGES = {
  ru: {
    network:
      "Не удалось связаться с сервером. Проверьте подключение к интернету и попробуйте ещё раз.",
    voteConflict:
      "Вы уже проголосовали в этом опросе. Каждый житель может отдать голос только один раз.",
    supportConflict: "Вы уже поддержали эту идею.",
    moderatorConflict:
      "Заявка уже обработана другим действием. Обновите список, чтобы увидеть актуальный статус.",
    authConflict: "Этот профиль уже привязан к другой учётной записи.",
    unauthorized: "Пожалуйста, войдите в аккаунт, чтобы продолжить.",
    authInvalid: "Неверный логин или пароль.",
    accountBlocked:
      "Доступ к учётной записи ограничен модератором. Ранее поданные идеи и голоса сохранены.",
    forbidden: "Это действие сейчас недоступно.",
    forbiddenProtectedSurvey: "Этот опрос защищён от закрытия и удаления.",
    notFound: "Запрашиваемая страница или запись не найдена.",
    payloadTooLarge: "Файл слишком большой. Загрузите фото размером до 5 МБ.",
    validation: "Проверьте, пожалуйста, правильно ли заполнены все поля.",
    rateLimit:
      "Слишком много попыток за короткое время. Пожалуйста, подождите минуту и попробуйте снова.",
    serverError: "Сервис временно перегружен. Попробуйте обновить страницу через минуту.",
    generic: "Не удалось выполнить действие. Пожалуйста, попробуйте ещё раз.",
  },
  sah: {
    network:
      "Сервери кытта сибээс олохтоммото. Интэриниэт ситимин бэрэбиэркэлээҥ уонна хаттаан холонуҥ.",
    voteConflict:
      "Эн бу куоластааһыҥҥа номнуо куоластаабытыҥ. Хас биирдии олохтоох биирдэ эрэ куоластыыр бырааптаах.",
    supportConflict: "Эн бу көҕүлээһини номнуо өйөөбүтүҥ.",
    moderatorConflict:
      "Сайаапка номнуо көрүллүбүт. Билиҥҥи туругун көрөргө испииһэги саҥардыҥ.",
    authConflict: "Бу профиль атын аккауҥҥа номнуо сыһыарыллыбыт.",
    unauthorized: "Салгыыргар аккаунккар киир, баһаалыста.",
    authInvalid: "Логин эбэтэр киирии тыл сыыһа.",
    accountBlocked:
      "Модератор эн аккауҥҥар киириини хааччахтаата. Урут киллэрбит идеяларыҥ уонна куоластарыҥ оннунан хааллылар.",
    forbidden: "Бу дьайыы билигин кыаллыбат.",
    forbiddenProtectedSurvey: "Бу куоластааһын сабартан уонна сотортон харыстаммыт.",
    notFound: "Көрдүүр сирэйиҥ эбэтэр суругуҥ көстүбэтэ.",
    payloadTooLarge: "Билэ наһаа улахан. 5 МБ диэри кээмэйдээх хаартысканы хачайдааҥ.",
    validation: "Бары хонуулар сөпкө толоруллубуттарын бэрэбиэркэлээҥ, баһаалыста.",
    rateLimit:
      "Кылгас кэм иһигэр наһаа элбэх холонуу. Биир мүнүүтэ кэтэһэн баран хаттаан холонуҥ.",
    serverError:
      "Сиэрбис быстах кэмҥэ ноҕуруускалаах. Биир мүнүүтэнэн сирэйи саҥардан көрүҥ.",
    generic: "Дьайыыны толоруу кыаллыбата. Хаттаан холонуҥ, баһаалыста.",
  },
} as const;

const FORBIDDEN_PATTERN =
  /(?:\b(?:400|401|403|404|409|413|422|429|500|502|503|504)\b|\b(?:Conflict|Forbidden|Unauthorized|Internal Server Error|Bad Request|Not Found|Too Many Requests|Unprocessable Entity|NetworkError|Failed to fetch|fetch|API|JWT|HTTP|HTTPS|esia_oid|rate-limit|UNIQUE|EXIF|ONNX|ruBERT|DeepSeek|CORS|Pydantic|JSON|Traceback|TypeError|SyntaxError|latitude|longitude)\b|Аудит\s+БД|\bБД\b|\/api\/)/i;

const RAW_VALIDATION_PATTERN =
  /\b(?:value is not|field required|input should|string should|validation error|extra inputs|missing|unable to parse|json decode)\b/i;

const NETWORK_ERROR_PATTERN =
  /failed to fetch|networkerror|load failed|network request failed|err_network|econnrefused|fetch/i;

const LEADING_STATUS_RE =
  /^\s*(?:HTTP\s*)?(400|401|403|404|409|413|422|429|5\d{2})\s*(?:Conflict|Forbidden|Unauthorized|Internal Server Error|Bad Request|Not Found|Too Many Requests|Unprocessable Entity)?\s*[:\-–—]?\s*/i;

function extractStatusAndText(err: unknown): { status: number | null; text: string; isNetwork: boolean } {
  if (err instanceof ApiError) {
    return { status: err.status, text: err.detail || "", isNetwork: false };
  }
  if (err && typeof err === "object" && "status" in err && typeof (err as { status: unknown }).status === "number") {
    const obj = err as { status: number; detail?: unknown; message?: unknown };
    const text =
      typeof obj.detail === "string"
        ? obj.detail
        : typeof obj.message === "string"
          ? obj.message
          : "";
    return { status: obj.status, text, isNetwork: false };
  }

  const rawText =
    err instanceof Error ? err.message || "" : typeof err === "string" ? err : "";
  const isNetwork =
    err instanceof TypeError || NETWORK_ERROR_PATTERN.test(rawText);

  const statusMatch = rawText.match(LEADING_STATUS_RE);
  const status = statusMatch ? Number(statusMatch[1]) : null;
  return { status, text: rawText, isNetwork };
}

/** Remove status prefixes/technical suffixes and reject strings containing technical terms or raw English validation. */
export function sanitizeServerDetail(raw: string): string | null {
  let cleaned = raw
    .replace(LEADING_STATUS_RE, "")
    .replace(/Ошибка\s+сервера\s*\(\d{3}\)\s*[:.\-–—]?\s*/gi, "")
    .replace(/Попытка\s+зафиксирована\s+в\s+Аудите\s+БД\.?/gi, "")
    .trim();

  if (!cleaned) return null;
  if (!/[а-яА-ЯёЁ]/.test(cleaned)) return null;
  if (FORBIDDEN_PATTERN.test(cleaned) || RAW_VALIDATION_PATTERN.test(cleaned)) {
    return null;
  }
  return cleaned;
}

export function isBlockedError(err: unknown): boolean {
  const { status, text } = extractStatusAndText(err);
  return status === 403 && /ограничен\s+модератор|доступ\s+к\s+порталу\s+ограничен/i.test(text);
}

/** Convert any API, network, or runtime error into a citizen-friendly RU/SAH message without HTTP codes or tech terms. */
export function formatUserError(
  err: unknown,
  lang: Lang = "ru",
  context: UserErrorContext = "default"
): string {
  const dict = MESSAGES[lang] || MESSAGES.ru;
  const { status, text, isNetwork } = extractStatusAndText(err);

  if (isNetwork && status === null) {
    return dict.network;
  }

  if (status !== null) {
    if (status === 409) {
      if (context === "vote" || /проголосова|голосован|опрос/i.test(text)) {
        return dict.voteConflict;
      }
      if (context === "comment" || /комментар/i.test(text)) {
        return t(lang, "commentDuplicateError");
      }
      if (context === "moderator") {
        const clean = lang === "ru" ? sanitizeServerDetail(text) : null;
        return clean || dict.moderatorConflict;
      }
      if (context === "auth") {
        const clean = lang === "ru" ? sanitizeServerDetail(text) : null;
        return clean || dict.authConflict;
      }
      return dict.supportConflict;
    }

    if (status === 401) {
      if (context === "auth" || /логин|парол/i.test(text)) {
        return dict.authInvalid;
      }
      return dict.unauthorized;
    }

    if (status === 403) {
      if (/ограничен\s+модератор|доступ\s+к\s+порталу\s+ограничен/i.test(text)) {
        return dict.accountBlocked;
      }
      if (
        context === "moderator" ||
        /защищ[её]н\s+от\s+(?:закрытия|удаления)|обязательный\s+опрос/i.test(text)
      ) {
        return dict.forbiddenProtectedSurvey;
      }
      return dict.forbidden;
    }

    if (status === 404) return dict.notFound;
    if (status === 413) return dict.payloadTooLarge;
    if (status === 429) {
      if (context === "comment" || /комментар/i.test(text)) {
        return t(lang, "commentRateLimitError");
      }
      return dict.rateLimit;
    }
    if (status >= 500) return dict.serverError;

    if (status === 400 || status === 422) {
      if (lang === "ru") {
        const clean = sanitizeServerDetail(text);
        if (clean) return clean;
      }
      return dict.validation;
    }
  }

  if (lang === "ru") {
    const clean = sanitizeServerDetail(text);
    if (clean) return clean;
  }

  return dict.generic;
}
