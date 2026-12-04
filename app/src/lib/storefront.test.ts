import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { ApiError } from "./api";
import { formatUserError } from "./errors";
import * as i18n from "./i18n";
import type { Lang } from "./i18n";

// Storefront cleanliness (FR-008, SC-006): no developer labels and no RU-only strings on resident screens.
const SRC = existsSync(path.resolve(process.cwd(), "src/lib"))
  ? path.resolve(process.cwd(), "src")
  : path.resolve(process.cwd(), "app/src");

const DEV_TOKENS =
  /\b(?:Mock|OAuth2?|esia_oid|OID|pg_trgm|Haversine|ruBERT|DeepSeek|ONNX|NSFW|EXIF|JWT|API|UNIQUE|fallback|latitude|longitude|TwentyOne)\b|urn:esia|(?<![\p{L}\d])БД(?![\p{L}\d])|\b(?:400|401|403|404|409|413|422|429|500|502|503|504)\b/u;

const fails: string[] = [];
const check = (ok: boolean, msg: string) => {
  if (!ok) fails.push(msg);
};

// (1) Dictionary values: RU and SA parity, non-empty, no dev tokens.
const dict = (i18n as unknown as { DICT?: Record<Lang, Record<string, string>> }).DICT;
assert.ok(dict, "i18n.ts must export DICT");
const ruKeys = Object.keys(dict.ru).sort();
assert.deepEqual(Object.keys(dict.sah).sort(), ruKeys, "DICT.ru and DICT.sah must have the same keys");
for (const lang of ["ru", "sah"] as const) {
  for (const [key, value] of Object.entries(dict[lang])) {
    check(value.trim().length > 0, `DICT.${lang}.${key} is empty`);
    check(!DEV_TOKENS.test(value), `DICT.${lang}.${key} leaks a dev label: "${value}"`);
  }
}
for (const c of i18n.CATEGORIES) {
  for (const v of [c.ru, c.sah, c.descRu, c.descSah]) check(!DEV_TOKENS.test(v), `CATEGORIES.${c.code}: "${v}"`);
}
const CANONICAL_CATEGORIES = [
  "roads",
  "transport",
  "housing",
  "improvement",
  "ecology",
  "accessibility",
  "education",
  "social",
  "culture",
  "sport",
  "business",
  "safety",
];
check(i18n.CATEGORIES.length === 12, `CATEGORIES must have 12 spheres, got ${i18n.CATEGORIES.length}`);
for (const code of CANONICAL_CATEGORIES) {
  check(i18n.CATEGORIES.some((c) => c.code === code), `CATEGORIES missing canonical sphere "${code}"`);
}
for (const [k, v] of Object.entries(i18n.STATUS_LABELS)) {
  for (const s of [v.ru, v.sah]) check(!DEV_TOKENS.test(s), `STATUS_LABELS.${k}: "${s}"`);
}

// Human-readable errors stay clean on both languages (repeat vote, protected survey, blocked user, network).
for (const lang of ["ru", "sah"] as const) {
  const samples = [
    formatUserError(new ApiError(409, "409 Conflict: UNIQUE constraint esia_oid. Аудит БД"), lang, "vote"),
    formatUserError(new ApiError(403, "403 Forbidden: protected"), lang, "moderator"),
    formatUserError(new ApiError(403, "403 Forbidden: Доступ к порталу ограничен модератором."), lang, "auth"),
    formatUserError(new TypeError("Failed to fetch"), lang),
  ];
  for (const s of samples) check(!DEV_TOKENS.test(s) && s.length > 5, `formatUserError(${lang}) leaks: "${s}"`);
}

// Untranslated copies: a long RU sentence must have its own Sakha text.
for (const [key, ru] of Object.entries(dict.ru)) {
  if (ru.length >= 20 && /[А-Яа-яЁё]/.test(ru)) check(dict.sah[key] !== ru, `DICT.sah.${key} is a copy of RU`);
}
// Owner decision: 4th home counter shows the 15 districts instead of "0 active residents".
check(dict.ru.homeStatDistricts === "округов Якутска", "DICT.ru.homeStatDistricts must be «округов Якутска»");
check(!("homeStatPeople" in dict.ru), "homeStatPeople counter must be gone");
// Moderator check labels (D7, D16-D22) and 003 labels live in i18n.ts.
check(Object.keys(dict.ru).filter((k) => k.startsWith("modTab")).length >= 5, "DICT needs modTab* keys for 5 tabs");
check(Object.keys(dict.ru).some((k) => k.startsWith("modCheck")), "DICT needs modCheck* keys");
check(dict.ru.ideaMergedTitle === "Объединена с похожей инициативой", "DICT.ru.ideaMergedTitle must be neutral");
check(!dict.ru.ideaMergedTitle.includes("отклонения"), "ideaMergedTitle must not say rejection");
check(Boolean(dict.ru.decisionsBannerTitle && dict.sah.decisionsBannerTitle), "DICT needs decisionsBannerTitle");
check(Boolean(dict.ru.headerUnreadAria && dict.sah.headerUnreadAria), "DICT needs headerUnreadAria");
check(Boolean(dict.ru.votesMineGuestTitle && dict.sah.votesMineGuestTitle), "DICT needs votesMineGuestTitle");
for (const reqKey of [
  "receiptTitle",
  "receiptCopyBtn",
  "receiptCopied",
  "shareButton",
  "shareCopied",
  "modProtocolXlsxBtn",
  "modProtocolPrintBtn",
  "protocolStatusActive",
  "protocolStatusClosed",
  "protocolOrgTitle",
  "protocolDocTitle",
  "modAuditSearchLabel",
  "modAuditTraceTitle",
  "modAuditTraceSecrecy",
  "modTabAnalytics",
  "modAnalyticsTitle",
  "modAnalyticsFunnelTitle",
  "modAiModeTitle",
  "modAiModeLocalOnly",
  "modCheckLocalBadge",
  "brandLogoSubtitle",
  "heroKicker",
  "heroTrustLine",
  "voteFor",
  "voteAgainst",
  "votesTabAll",
  "votesTabUnvoted",
  "votesTabMyVotes",
  "votesSortPopular",
  "votesSortNewest",
  "homeRealizedTitle",
  "ratingSearchPlaceholder",
  "footerBackToTop",
  "sidebarCollapse",
  "navEvaluate",
  "homeWhereStart",
  "proposeModerationRulesAccept",
  "helpTitle",
  "ratingPointsAccordionTitle",
  "paginationPrev",
  "paginationNext",
  "mapPageTitle",
  "resultsBackToTop",
  "loginStep1Label",
  "loginStep2Label",
  "loginSmsChangePhone",
  "loginSmsResendCode",
  "loginPasswordShowAria",
  "loginPasswordHideAria",
  "loginTrustFooter",
  "loginEsiaSelectBtn",
  "loginEsiaVerifiedLabel",
  "loginModSubtitle",
  "profileKpiPoints",
  "profileKpiIdeas",
  "profileKpiReceipts",
  "profileReceiptsHint",
  "profileReceiptIssuedAt",
  "profileReceiptOpenSurvey",
  "profileDistrictSavedPill",
  "profileIdeasEmptyCta",
  "profilePointsToRating",
  "breadcrumbHome",
  "breadcrumbAria",
  "directIdeaCrumb",
  "directVoteCrumb",
  "modKpiQueue",
  "modKpiActiveSurveys",
  "modKpiComments",
  "modKpiCitizens",
  "modDangerZoneLabel",
  "commentDuplicateError",
  "commentRateLimitError",
  "modAiExternalConfiguredBadge",
  "modAiExternalMissingBadge",
  "modQueueFilterAll",
  "modQueueFilterFlagged",
  "modQueueFilterDuplicates",
  "modQueueFilterClean",
  "modQueueFilteredEmpty",
  "modIdeaAuthorLabel",
  "modIdeaSubmittedAt",
  "modIdeaToAuthorBtn",
  "modIdeaGeoBadge",
  "modPhotoShowBtn",
  "modPhotoHideBtn",
  "modPhotoDeleteBtn",
  "modPhotoDeleteConfirm",
  "modPhotoOpenHint",
  "modPhotoLightboxClose",
  "modNsfwBlockTitle",
  "modNsfwOverrideCheck",
  "modRecheckBtn",
  "modRecheckBusy",
  "modRecheckDone",
  "modPhotoDeletedNotice",
  "modDupOtherDistrict",
  "modEditTextToggle",
  "modEditTitleRu",
  "modEditTitleSah",
  "modEditDescRu",
  "modEditDescSah",
  "modRejectChip1",
  "modRejectChip2",
  "modRejectChip3",
  "modRejectChip4",
  "modRejectChip5",
  "modSurveyDeleteConfirm",
  "modCardBusy",
  "modQueueSegmentMain",
  "modQueueSegmentQuarantine",
  "modQuarantineBannerTitle",
  "modQuarantineBannerDesc",
  "modQuarantineEmpty",
  "modQuarantineMainEmpty",
  "modQuarantineRestoreBtn",
  "modQuarantineRestoredNotice",
  "modIdeaDeleteBtn",
  "modIdeaDeleteConfirm",
  "modIdeaDeletedNotice",
  "modQuarantinePurgeBtn",
  "modQuarantinePurgeConfirm",
  "modQuarantinePurgeDone",
  "modRecheckQuarantinedNotice",
  "modKpiQuarantineHint",
]) {
  check(Boolean(dict.ru[reqKey] && dict.sah[reqKey]), `DICT needs RU/SAH key ${reqKey}`);
}

const DEMO_FIGMA_PLACEHOLDER =
  /(?:Демонстрационная версия|примеры данных|сохраняются только в этом браузере|Файлы сохраняются в этом браузере|данные в этом браузере|Городская платформа\s*·\s*демо|не будут отправлены в администрацию|ИИ-иллюстрации|Пример результата|не официальные новости)/i;
for (const lang of ["ru", "sah"] as const) {
  for (const [key, value] of Object.entries(dict[lang])) {
    check(!DEMO_FIGMA_PLACEHOLDER.test(value), `DICT.${lang}.${key} contains Figma demo placeholder: "${value}"`);
  }
}

// (2) All resident screens (Phase 1-3): no Cyrillic literals outside comments, all text goes through i18n.ts.
const I18N_SCREENS = [
  "app/login/page.tsx",
  "app/propose/page.tsx",
  "app/votes/page.tsx",
  "app/map/page.tsx",
  "app/results/page.tsx",
  "app/rating/page.tsx",
  "app/profile/page.tsx",
  "components/HomeClient.tsx",
  "components/SiteHeader.tsx",
  "components/SiteFooter.tsx",
  "components/YakutskShieldLogo.tsx",
  "components/SectionHero.tsx",
  "components/PageShell.tsx",
  "components/AppSidebar.tsx",
  "components/MobileBottomBar.tsx",
  "components/ProposeIdeaForm.tsx",
  "components/HelpDialog.tsx",
  "components/DecisionNoticeBanner.tsx",
  "components/IdeaVoteCard.tsx",
  "components/IdeaDetailDialog.tsx",
  "components/DirectDetailViews.tsx",
  "components/ShareButton.tsx",
  "components/SurveyCard.tsx",
  "components/DistrictMap.tsx",
  "components/StatusBadge.tsx",
  "components/StateNotice.tsx",
  "components/accessibility/AccessibilityPanel.tsx",
];
// (3) Resident screens + /moderator (Q1 light alignment): no dev tokens in visible text, text attributes
// or human-readable string literals; colours only via yak-* tokens so the 3 a11y schemes repaint everything.
const ALIGNED_SCREENS = [
  ...I18N_SCREENS,
  "app/ideas/[id]/page.tsx",
  "app/votes/[id]/page.tsx",
  "components/ProtocolPrintView.tsx",
  "app/moderator/page.tsx",
];

const stripComments = (src: string) =>
  src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "$1");

check(readFileSync(path.join(SRC, "components/HomeClient.tsx"), "utf8").includes("homeStatDistricts"), "HomeClient must show homeStatDistricts");

for (const rel of I18N_SCREENS) {
  const file = path.join(SRC, rel);
  if (!existsSync(file)) {
    fails.push(`${rel} is missing`);
    continue;
  }
  stripComments(readFileSync(file, "utf8"))
    .split("\n")
    .forEach((line, i) => check(!/[А-Яа-яЁё]/.test(line), `${rel}:${i + 1} RU-only text: ${line.trim()}`));
}

const VISIBLE_TEXT = /(?:(?<![=\-])>([^<>{}=;]+)<)|(?:\b(?:placeholder|aria-label|title|alt)=["']([^"']+)["'])/g;
// Human-readable literals only: single code tokens ("latitude", "urn:esia:sbj_id:") and numbers ("0 0 400 220") are code.
const STRING_LITERAL = /"([^"\n]*)"|'([^'\n]*)'|`([^`]*)`/g;
const RAW_COLOUR =
  /\b(?:bg|text|border|accent|ring|fill|stroke|from|to|via|divide|outline)-(?:\[#|(?:red|emerald|amber|green|blue|slate|gray|zinc|neutral|sky|yellow|orange|rose|lime|teal|indigo)-\d)/;
for (const rel of ALIGNED_SCREENS) {
  const file = path.join(SRC, rel);
  if (!existsSync(file)) {
    if (!I18N_SCREENS.includes(rel)) fails.push(`${rel} is missing`);
    continue;
  }
  const src = stripComments(readFileSync(file, "utf8"));
  for (const m of src.matchAll(VISIBLE_TEXT)) {
    const text = (m[1] ?? m[2] ?? "").trim();
    if (text && DEV_TOKENS.test(text)) fails.push(`${rel}: dev label in visible text "${text}"`);
  }
  for (const m of src.matchAll(STRING_LITERAL)) {
    const text = (m[1] ?? m[2] ?? m[3] ?? "").replace(/\$\{[^}]*\}/g, " ").trim();
    if (text && /\p{L}/u.test(text) && !/^[\w:./-]+$/.test(text) && DEV_TOKENS.test(text)) fails.push(`${rel}: dev label in string "${text}"`);
  }
  src.split("\n").forEach((line, i) => check(!RAW_COLOUR.test(line), `${rel}:${i + 1} raw colour instead of yak-* token: ${line.trim()}`));
  check(!DEMO_FIGMA_PLACEHOLDER.test(src), `${rel}: contains Figma demo placeholder text`);
}

// Tailwind v4: every .yak-* class lives in @layer components; unlayered rules may only be html[data-*] a11y overrides.
function topLevelSelectors(head: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of head) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) {
      parts.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  return [...parts, cur.trim()];
}
{
  const css = readFileSync(path.join(SRC, "app/globals.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  let depth = 0;
  let layer: string | null = null;
  let buf = "";
  for (const ch of css) {
    if (ch === "{") {
      const head = buf.trim();
      if (depth === 0) layer = head.startsWith("@layer") ? head : null;
      if (!layer && head.includes(".yak-") && !topLevelSelectors(head).every((s) => /^html(\[|:is\(\[)data-/.test(s))) {
        fails.push(`globals.css: unlayered .yak-* rule "${head}" (move into @layer components)`);
      }
      depth++;
      buf = "";
    } else if (ch === "}") {
      depth--;
      if (depth === 0) layer = null;
      buf = "";
    } else if (ch === ";") {
      buf = "";
    } else {
      buf += ch;
    }
  }
  for (const attr of ["data-accessibility", "data-color-scheme", "data-hide-images", "data-keep-visible", "data-decorative-media"]) {
    check(css.includes(attr), `globals.css lost the a11y selector ${attr}`);
  }
}

if (fails.length) {
  console.error(`storefront check failed (${fails.length}):\n- ${fails.slice(0, 80).join("\n- ")}`);
  process.exit(1);
}
console.log("storefront self-check passed (DICT RU/SA clean, screens via i18n, no dev labels, CSS layers ok)");
