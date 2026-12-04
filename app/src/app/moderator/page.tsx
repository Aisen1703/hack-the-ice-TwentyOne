"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  Database,
  Download,
  Eye,
  EyeOff,
  GitMerge,
  Lock,
  MapPin,
  MessageSquareWarning,
  Pencil,
  Printer,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserCheck,
  UserX,
  Vote,
} from "lucide-react";
import { PageShell } from "@/components/PageShell";
import { ProtocolPrintView } from "@/components/ProtocolPrintView";
import { StatusBadge } from "@/components/StatusBadge";
import { YakutskShieldLogo } from "@/components/YakutskShieldLogo";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  ApiError,
  createSurvey,
  deleteIdeaPhoto,
  deleteModeratorIdea,
  deleteSurvey,
  downloadSurveyProtocolXlsx,
  fetchDistricts,
  fetchIdeas,
  fetchModeratorAiSettings,
  fetchModeratorAnalytics,
  fetchModeratorUsers,
  fetchPendingComments,
  fetchPendingIdeas,
  fetchReceiptTrace,
  fetchSurveyAudit,
  fetchSurveyProtocol,
  fetchSurveys,
  mediaUrl,
  mergeIdea,
  moderateComment,
  moderatorLogin,
  postOfficialReply,
  publishIdea,
  purgeQuarantineIdeas,
  recheckIdea,
  rejectIdea,
  restoreIdeaToQueue,
  setModeratorUserBlocked,
  updateModeratorAiSettings,
  updateSurvey,
  type AiSettingsOut,
  type CommentOut,
  type DistrictOut,
  type IdeaOut,
  type ModeratorAnalyticsOut,
  type ModeratorUserOut,
  type ReceiptTraceOut,
  type SurveyAuditOut,
  type SurveyOut,
  type SurveyProtocolOut,
} from "@/lib/api";
import { useApp } from "@/providers/AppProvider";
import { CATEGORIES, categoryLabel, implLabel, pickLang, t, tf } from "@/lib/i18n";
import { formatUserError } from "@/lib/errors";
import { formatYakutskDate } from "@/lib/voting-dates";

type ModTab = "queue" | "surveys" | "comments" | "audit" | "users" | "analytics";
type QueueSegment = "main" | "quarantine";
type QueueFilter = "all" | "flagged" | "duplicates" | "clean";

const REJECT_CHIP_KEYS = [
  "modRejectChip1",
  "modRejectChip2",
  "modRejectChip3",
  "modRejectChip4",
  "modRejectChip5",
] as const;

function hasIdeaAiFlags(idea: IdeaOut): boolean {
  const rep = idea.moderation_report;
  return Boolean(
    (rep?.layer1 && rep.layer1.passed === false) ||
      rep?.layer2?.is_toxic ||
      rep?.layer2?.is_nsfw_flagged ||
      rep?.layer3?.verdict === "reject" ||
      rep?.layer3?.verdict === "review" ||
      idea.photos.some((p) => p.nsfw_flagged)
  );
}

function hasIdeaDuplicates(idea: IdeaOut): boolean {
  return (idea.moderation_report?.layer1?.duplicates?.length ?? 0) > 0;
}

function pickCompactAiConclusion(summary?: string | null, reason?: string | null): string {
  const r = (reason || "").trim();
  const s = (summary || "").trim();
  return r || s;
}

export default function ModeratorPage() {
  const { lang, token, user, setAuthSession } = useApp();
  const [tab, setTab] = useState<ModTab>("queue");

  // Login gate
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginBusy, setLoginBusy] = useState(false);

  // Moderator datasets
  const [pendingIdeas, setPendingIdeas] = useState<IdeaOut[]>([]);
  const [publishedIdeas, setPublishedIdeas] = useState<IdeaOut[]>([]);
  const [pendingComments, setPendingComments] = useState<CommentOut[]>([]);
  const [surveys, setSurveys] = useState<SurveyOut[]>([]);
  const [districts, setDistricts] = useState<DistrictOut[]>([]);
  const [auditSurveyId, setAuditSurveyId] = useState<number>(1);
  const [audit, setAudit] = useState<SurveyAuditOut | null>(null);
  const [auditQuery, setAuditQuery] = useState("");
  const [receiptTrace, setReceiptTrace] = useState<ReceiptTraceOut | null>(null);
  const [receiptNotFound, setReceiptNotFound] = useState(false);
  const [traceBusy, setTraceBusy] = useState(false);
  const [activeProtocol, setActiveProtocol] = useState<SurveyProtocolOut | null>(null);
  const [protocolBusyId, setProtocolBusyId] = useState<number | null>(null);
  const [analytics, setAnalytics] = useState<ModeratorAnalyticsOut | null>(null);
  const [aiSettings, setAiSettings] = useState<AiSettingsOut | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [modUsers, setModUsers] = useState<ModeratorUserOut[]>([]);
  const [modUsersTotal, setModUsersTotal] = useState<number>(0);
  const [userQuery, setUserQuery] = useState("");
  const [userStatusFilter, setUserStatusFilter] = useState<"all" | "active" | "blocked">("all");
  const [userRoleFilter, setUserRoleFilter] = useState<"all" | "resident" | "moderator">("all");
  const [blockReasons, setBlockReasons] = useState<Record<number, string>>({});
  const [userBusyId, setUserBusyId] = useState<number | null>(null);

  // Per-idea form states & workspace controls
  const [queueSegment, setQueueSegment] = useState<QueueSegment>("main");
  const [queueFilter, setQueueFilter] = useState<QueueFilter>("all");
  const [purgeBusy, setPurgeBusy] = useState(false);
  const [busyIdeaId, setBusyIdeaId] = useState<number | null>(null);
  const [busyIdeaAction, setBusyIdeaAction] = useState<
    "publish" | "merge" | "reject" | "recheck" | "deletePhoto" | "restore" | "delete" | null
  >(null);
  const [revealedPhotos, setRevealedPhotos] = useState<Record<number, boolean>>({});
  const [nsfwOverrides, setNsfwOverrides] = useState<Record<number, boolean>>({});
  const [lightboxPhoto, setLightboxPhoto] = useState<{ url: string; alt: string } | null>(null);
  const [openTextEdits, setOpenTextEdits] = useState<Record<number, boolean>>({});
  const [openSurveyDrafts, setOpenSurveyDrafts] = useState<Record<number, boolean>>({});
  const [openLayerDetails, setOpenLayerDetails] = useState<Record<number, boolean>>({});
  const [expandedDups, setExpandedDups] = useState<Record<number, boolean>>({});
  const [textEdits, setTextEdits] = useState<
    Record<
      number,
      {
        title: string;
        titleSah: string;
        description: string;
        descriptionSah: string;
      }
    >
  >({});
  const [catEdits, setCatEdits] = useState<Record<number, string>>({});
  const [rejectReasons, setRejectReasons] = useState<Record<number, string>>({});
  const [mergeTargets, setMergeTargets] = useState<Record<number, string>>({});
  const [surveyDrafts, setSurveyDrafts] = useState<
    Record<
      number,
      {
        question: string;
        questionSah: string;
        optionsText: string;
        optionsSahText: string;
      }
    >
  >({});

  // Tab 2: Create survey + Official reply + Survey edits
  const [newQ, setNewQ] = useState("");
  const [newQSah, setNewQSah] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newDistrict, setNewDistrict] = useState("1");
  const [newCategory, setNewCategory] = useState("improvement");
  const [newOptions, setNewOptions] = useState("Поддерживаю\nНе поддерживаю\nВоздержался");

  const [replyIdeaId, setReplyIdeaId] = useState<string>("1");
  const [replyText, setReplyText] = useState("");
  const [replyTextSah, setReplyTextSah] = useState("");

  const [surveyEdits, setSurveyEdits] = useState<
    Record<
      number,
      {
        impl: "planned" | "in_progress" | "completed";
        decision: string;
        decisionSah: string;
        beforeUrl: string;
        afterUrl: string;
      }
    >
  >({});

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isMod = Boolean(user?.is_moderator && token);
  const activeSurveysCount = surveys.filter((s) => s.status === "active").length;
  const mainQueueIdeas = pendingIdeas.filter((item) => !item.is_quarantined);
  const quarantinedIdeas = pendingIdeas.filter((item) => Boolean(item.is_quarantined));

  const loadAll = useCallback(async () => {
    if (!isMod) return;
    setError(null);
    try {
      const [pIdeas, pubIdeas, pComments, allSurveys, allDistricts, nextAnalytics, nextAiSettings] =
        await Promise.all([
          fetchPendingIdeas(),
          fetchIdeas(),
          fetchPendingComments(),
          fetchSurveys(),
          fetchDistricts(),
          fetchModeratorAnalytics(),
          fetchModeratorAiSettings(),
        ]);
      setPendingIdeas(pIdeas);
      setPublishedIdeas(pubIdeas);
      setPendingComments(pComments);
      setSurveys(allSurveys);
      setDistricts(allDistricts);
      setAnalytics(nextAnalytics);
      setAiSettings(nextAiSettings);

      const nextCats: Record<number, string> = {};
      const nextDrafts: typeof surveyDrafts = {};
      const nextMerge: Record<number, string> = {};
      const nextTexts: typeof textEdits = {};

      for (const idea of pIdeas) {
        nextCats[idea.id] = idea.moderation_report?.layer3?.suggested_category || idea.category;
        nextTexts[idea.id] = {
          title: idea.title,
          titleSah: idea.title_sah || "",
          description: idea.description,
          descriptionSah: idea.description_sah || "",
        };
        const draft = idea.moderation_report?.layer3?.survey_draft;
        nextDrafts[idea.id] = {
          question: draft?.question || `Поддерживаете ли вы: «${idea.title}»?`,
          questionSah: draft?.question_sah || `Бу көҕүлээһини өйүүгүт дуо: «${idea.title}»?`,
          optionsText: (draft?.options || ["Поддерживаю", "Не поддерживаю", "Воздержался"]).join("\n"),
          optionsSahText: (draft?.options_sah || ["Өйүүбүн", "Өйөөбөппүн", "Туттуннум"]).join("\n"),
        };
        const firstDup = idea.moderation_report?.layer1?.duplicates?.[0];
        if (firstDup) {
          nextMerge[idea.id] = String(firstDup.idea_id);
        } else if (pubIdeas[0]) {
          nextMerge[idea.id] = String(pubIdeas[0].id);
        }
      }
      setCatEdits(nextCats);
      setTextEdits(nextTexts);
      setSurveyDrafts(nextDrafts);
      setMergeTargets(nextMerge);

      const nextSurveyEdits: typeof surveyEdits = {};
      for (const s of allSurveys) {
        const implVal =
          s.implementation_status === "in_progress" || s.implementation_status === "completed"
            ? s.implementation_status
            : "planned";
        nextSurveyEdits[s.id] = {
          impl: implVal,
          decision: s.decision_text || "",
          decisionSah: s.decision_text_sah || "",
          beforeUrl: s.before_photo_url || "",
          afterUrl: s.after_photo_url || "",
        };
      }
      setSurveyEdits(nextSurveyEdits);
    } catch (err) {
      setError(formatUserError(err, lang, "moderator"));
    }
  }, [isMod, lang]);

  const loadAudit = useCallback(
    async (sid: number, queryText?: string) => {
      if (!isMod) return;
      try {
        const data = await fetchSurveyAudit(sid, queryText);
        setAudit(data);
      } catch (err) {
        setError(formatUserError(err, lang, "moderator"));
      }
    },
    [isMod, lang]
  );

  async function handleTraceReceipt(codeToFind?: string) {
    const query = (codeToFind ?? auditQuery).trim().toUpperCase();
    if (!query) {
      setReceiptTrace(null);
      setReceiptNotFound(false);
      await loadAudit(auditSurveyId);
      return;
    }
    setAuditQuery(query);
    setTraceBusy(true);
    setError(null);
    setReceiptNotFound(false);
    try {
      const [trace] = await Promise.all([
        fetchReceiptTrace(query),
        loadAudit(auditSurveyId, query),
      ]);
      setReceiptTrace(trace);
    } catch (err) {
      setReceiptTrace(null);
      if (err instanceof ApiError && err.status === 404) {
        setReceiptNotFound(true);
      } else {
        setError(formatUserError(err, lang, "moderator"));
      }
    } finally {
      setTraceBusy(false);
    }
  }

  async function handleToggleAiLocalOnly() {
    if (!aiSettings || aiBusy) return;
    setAiBusy(true);
    setNotice(null);
    setError(null);
    try {
      const updated = await updateModeratorAiSettings(!aiSettings.local_only);
      setAiSettings(updated);
      setNotice(t(lang, "modAiSaved"));
    } catch (err) {
      setError(formatUserError(err, lang, "moderator"));
    } finally {
      setAiBusy(false);
    }
  }

  async function handleDownloadXlsx(surveyId: number) {
    setProtocolBusyId(surveyId);
    setError(null);
    try {
      await downloadSurveyProtocolXlsx(surveyId);
    } catch (err) {
      setError(formatUserError(err, lang, "moderator"));
    } finally {
      setProtocolBusyId(null);
    }
  }

  async function handleOpenProtocolPrint(surveyId: number) {
    setProtocolBusyId(surveyId);
    setError(null);
    try {
      const data = await fetchSurveyProtocol(surveyId);
      setActiveProtocol(data);
    } catch (err) {
      setError(formatUserError(err, lang, "moderator"));
    } finally {
      setProtocolBusyId(null);
    }
  }

  const loadUsers = useCallback(async () => {
    if (!isMod) return;
    try {
      const rows = await fetchModeratorUsers({
        q: userQuery || undefined,
        status: userStatusFilter,
        role: userRoleFilter,
      });
      setModUsers(rows);
      if (!userQuery.trim() && userStatusFilter === "all" && userRoleFilter === "all") {
        setModUsersTotal(rows.length);
      }
    } catch (err) {
      setError(formatUserError(err, lang, "moderator"));
    }
  }, [isMod, lang, userQuery, userStatusFilter, userRoleFilter]);

  useEffect(() => {
    if (isMod) {
      loadAll();
      loadAudit(auditSurveyId);
    }
  }, [isMod, loadAll, loadAudit, auditSurveyId]);

  useEffect(() => {
    if (!isMod) return;
    const timer = setTimeout(() => {
      void loadUsers();
    }, 150);
    return () => clearTimeout(timer);
  }, [isMod, loadUsers]);

  async function handleToggleUserBlock(target: ModeratorUserOut, nextBlocked: boolean) {
    setNotice(null);
    setError(null);
    setUserBusyId(target.id);
    try {
      const updated = await setModeratorUserBlocked(
        target.id,
        nextBlocked,
        nextBlocked ? blockReasons[target.id] : undefined
      );
      setModUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setNotice(
        tf(lang, nextBlocked ? "modUserBlockedNotice" : "modUserUnblockedNotice", {
          name: updated.full_name,
        })
      );
      await loadUsers();
    } catch (err) {
      setError(formatUserError(err, lang, "moderator"));
    } finally {
      setUserBusyId(null);
    }
  }

  async function handleModLogin(u: string, p: string) {
    setLoginError(null);
    setLoginBusy(true);
    try {
      const res = await moderatorLogin(u, p);
      setAuthSession(res.access_token, res.user);
    } catch (err) {
      setLoginError(formatUserError(err, lang, "auth"));
    } finally {
      setLoginBusy(false);
    }
  }

  function syncIdeaReportState(updated: IdeaOut) {
    setPendingIdeas((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    setCatEdits((prev) => ({
      ...prev,
      [updated.id]: updated.moderation_report?.layer3?.suggested_category || updated.category,
    }));
    const draft = updated.moderation_report?.layer3?.survey_draft;
    setSurveyDrafts((prev) => ({
      ...prev,
      [updated.id]: {
        question: draft?.question || prev[updated.id]?.question || `Поддерживаете ли вы: «${updated.title}»?`,
        questionSah:
          draft?.question_sah || prev[updated.id]?.questionSah || `Бу көҕүлээһини өйүүгүт дуо: «${updated.title}»?`,
        optionsText: (
          draft?.options ||
          ["Поддерживаю", "Не поддерживаю", "Воздержался"]
        ).join("\n"),
        optionsSahText: (
          draft?.options_sah ||
          ["Өйүүбүн", "Өйөөбөппүн", "Туттуннум"]
        ).join("\n"),
      },
    }));
    const firstDup = updated.moderation_report?.layer1?.duplicates?.[0];
    if (firstDup) {
      setMergeTargets((prev) => ({ ...prev, [updated.id]: String(firstDup.idea_id) }));
    }
  }

  async function handleRecheck(ideaId: number) {
    if (busyIdeaId !== null || purgeBusy) return;
    setNotice(null);
    setError(null);
    setBusyIdeaId(ideaId);
    setBusyIdeaAction("recheck");
    try {
      const updated = await recheckIdea(ideaId);
      syncIdeaReportState(updated);
      setNotice(
        tf(
          lang,
          updated.is_quarantined ? "modRecheckQuarantinedNotice" : "modRecheckDone",
          { id: ideaId }
        )
      );
    } catch (err) {
      setError(formatUserError(err, lang, "moderator"));
    } finally {
      setBusyIdeaId(null);
      setBusyIdeaAction(null);
    }
  }

  async function handleRestoreFromQuarantine(ideaId: number) {
    if (busyIdeaId !== null || purgeBusy) return;
    setNotice(null);
    setError(null);
    setBusyIdeaId(ideaId);
    setBusyIdeaAction("restore");
    try {
      const updated = await restoreIdeaToQueue(ideaId);
      syncIdeaReportState(updated);
      setNotice(tf(lang, "modQuarantineRestoredNotice", { id: ideaId }));
    } catch (err) {
      setError(formatUserError(err, lang, "moderator"));
    } finally {
      setBusyIdeaId(null);
      setBusyIdeaAction(null);
    }
  }

  async function handleDeleteIdea(ideaId: number) {
    if (busyIdeaId !== null || purgeBusy) return;
    if (
      typeof window !== "undefined" &&
      !window.confirm(tf(lang, "modIdeaDeleteConfirm", { id: ideaId }))
    ) {
      return;
    }
    setNotice(null);
    setError(null);
    setBusyIdeaId(ideaId);
    setBusyIdeaAction("delete");
    try {
      await deleteModeratorIdea(ideaId);
      setPendingIdeas((prev) => prev.filter((item) => item.id !== ideaId));
      setNotice(tf(lang, "modIdeaDeletedNotice", { id: ideaId }));
      await loadAll();
    } catch (err) {
      setError(formatUserError(err, lang, "moderator"));
    } finally {
      setBusyIdeaId(null);
      setBusyIdeaAction(null);
    }
  }

  async function handlePurgeQuarantine() {
    const count = quarantinedIdeas.length;
    if (count === 0 || busyIdeaId !== null || purgeBusy) return;
    if (
      typeof window !== "undefined" &&
      !window.confirm(tf(lang, "modQuarantinePurgeConfirm", { n: count }))
    ) {
      return;
    }
    setNotice(null);
    setError(null);
    setPurgeBusy(true);
    try {
      const res = await purgeQuarantineIdeas();
      setNotice(tf(lang, "modQuarantinePurgeDone", { n: res.deleted_count }));
      await loadAll();
    } catch (err) {
      setError(formatUserError(err, lang, "moderator"));
    } finally {
      setPurgeBusy(false);
    }
  }

  async function handleDeleteIdeaPhoto(ideaId: number, photoId: number) {
    if (busyIdeaId !== null) return;
    if (typeof window !== "undefined" && !window.confirm(t(lang, "modPhotoDeleteConfirm"))) {
      return;
    }
    setNotice(null);
    setError(null);
    setBusyIdeaId(ideaId);
    setBusyIdeaAction("deletePhoto");
    try {
      const updated = await deleteIdeaPhoto(ideaId, photoId);
      syncIdeaReportState(updated);
      setRevealedPhotos((prev) => {
        const next = { ...prev };
        delete next[photoId];
        return next;
      });
      setNotice(tf(lang, "modPhotoDeletedNotice", { id: ideaId }));
    } catch (err) {
      setError(formatUserError(err, lang, "moderator"));
    } finally {
      setBusyIdeaId(null);
      setBusyIdeaAction(null);
    }
  }

  async function handlePublish(ideaId: number, createSurveyFlag: boolean) {
    if (busyIdeaId !== null) return;
    setNotice(null);
    setError(null);
    setBusyIdeaId(ideaId);
    setBusyIdeaAction("publish");
    try {
      const draft = surveyDrafts[ideaId];
      const orig = pendingIdeas.find((i) => i.id === ideaId);
      const textEdit = textEdits[ideaId];
      const titleTrim = textEdit?.title.trim();
      const titleSahTrim = textEdit?.titleSah.trim();
      const descTrim = textEdit?.description.trim();
      const descSahTrim = textEdit?.descriptionSah.trim();

      await publishIdea(ideaId, {
        category: catEdits[ideaId],
        title: titleTrim && titleTrim !== orig?.title ? titleTrim : undefined,
        title_sah:
          titleSahTrim !== undefined && titleSahTrim !== (orig?.title_sah || "")
            ? titleSahTrim
            : undefined,
        description: descTrim && descTrim !== orig?.description ? descTrim : undefined,
        description_sah:
          descSahTrim !== undefined && descSahTrim !== (orig?.description_sah || "")
            ? descSahTrim
            : undefined,
        confirm_nsfw_override: Boolean(nsfwOverrides[ideaId]),
        create_survey: createSurveyFlag,
        survey_question: createSurveyFlag ? draft?.question : undefined,
        survey_question_sah: createSurveyFlag ? draft?.questionSah : undefined,
        survey_options: createSurveyFlag
          ? (draft?.optionsText || "")
              .split("\n")
              .map((s) => s.trim())
              .filter(Boolean)
          : undefined,
        survey_options_sah: createSurveyFlag
          ? (draft?.optionsSahText || "")
              .split("\n")
              .map((s) => s.trim())
              .filter(Boolean)
          : undefined,
      });
      setNotice(
        createSurveyFlag
          ? `Инициатива #${ideaId} опубликована и вынесена на голосование!`
          : `Инициатива #${ideaId} опубликована!`
      );
      await loadAll();
    } catch (err) {
      setError(formatUserError(err, lang, "moderator"));
    } finally {
      setBusyIdeaId(null);
      setBusyIdeaAction(null);
    }
  }

  async function handleMerge(ideaId: number, explicitTargetId?: number) {
    if (busyIdeaId !== null) return;
    const targetId = explicitTargetId ?? Number(mergeTargets[ideaId]);
    if (!Number.isFinite(targetId) || targetId <= 0) {
      setError("Укажите корректный ID целевой инициативы для объединения.");
      return;
    }
    setNotice(null);
    setError(null);
    setBusyIdeaId(ideaId);
    setBusyIdeaAction("merge");
    try {
      const res = await mergeIdea(ideaId, targetId);
      setNotice(
        `Инициатива #${res.merged_idea_id} объединена с #${res.target_idea_id} (перенесено поддержек: ${res.transferred_supports}, всего у цели: ${res.target_support_count}).`
      );
      await loadAll();
    } catch (err) {
      setError(formatUserError(err, lang, "moderator"));
    } finally {
      setBusyIdeaId(null);
      setBusyIdeaAction(null);
    }
  }

  async function handleReject(ideaId: number) {
    if (busyIdeaId !== null) return;
    const reason = (rejectReasons[ideaId] || "").trim();
    if (reason.length < 3) {
      setError("Укажите причину отклонения (минимум 3 символа).");
      return;
    }
    setNotice(null);
    setError(null);
    setBusyIdeaId(ideaId);
    setBusyIdeaAction("reject");
    try {
      await rejectIdea(ideaId, reason);
      setNotice(`Инициатива #${ideaId} отклонена с указанием причины.`);
      await loadAll();
    } catch (err) {
      setError(formatUserError(err, lang, "moderator"));
    } finally {
      setBusyIdeaId(null);
      setBusyIdeaAction(null);
    }
  }

  async function handleCommentAction(commentId: number, action: "publish" | "hide") {
    setNotice(null);
    setError(null);
    try {
      await moderateComment(commentId, action);
      setNotice(action === "publish" ? "Комментарий одобрен и опубликован." : "Комментарий скрыт.");
      await loadAll();
    } catch (err) {
      setError(formatUserError(err, lang, "moderator"));
    }
  }

  async function handleOfficialReply(e: React.FormEvent) {
    e.preventDefault();
    if (!replyText.trim()) return;
    setNotice(null);
    setError(null);
    try {
      await postOfficialReply(Number(replyIdeaId), replyText.trim(), replyTextSah.trim());
      setReplyText("");
      setReplyTextSah("");
      setNotice(`Официальный ответ ОА г. Якутска опубликован к инициативе #${replyIdeaId}!`);
      await loadAll();
    } catch (err) {
      setError(formatUserError(err, lang, "moderator"));
    }
  }

  async function handleCreateSurvey(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setError(null);
    try {
      const opts = newOptions
        .split("\n")
        .map((x) => x.trim())
        .filter(Boolean);
      await createSurvey({
        district_id: Number(newDistrict),
        category: newCategory,
        question: newQ.trim(),
        question_sah: newQSah.trim(),
        description: newDesc.trim(),
        options: opts,
      });
      setNewQ("");
      setNewQSah("");
      setNewDesc("");
      setNotice("Новый опрос создан и опубликован!");
      await loadAll();
    } catch (err) {
      setError(formatUserError(err, lang, "moderator"));
    }
  }

  async function handleSaveSurvey(surveyId: number, statusOverride?: "active" | "closed") {
    setNotice(null);
    setError(null);
    const edit = surveyEdits[surveyId];
    try {
      await updateSurvey(surveyId, {
        status: statusOverride,
        implementation_status: edit?.impl,
        decision_text: edit?.decision,
        decision_text_sah: edit?.decisionSah,
        before_photo_url: edit?.beforeUrl,
        after_photo_url: edit?.afterUrl,
      });
      setNotice(`Опрос #${surveyId} обновлён.`);
      await loadAll();
    } catch (err) {
      setError(formatUserError(err, lang, "moderator"));
    }
  }

  async function handleDeleteSurvey(surveyId: number) {
    if (typeof window !== "undefined" && !window.confirm(tf(lang, "modSurveyDeleteConfirm", { id: surveyId }))) {
      return;
    }
    setNotice(null);
    setError(null);
    try {
      await deleteSurvey(surveyId);
      setNotice(`Опрос #${surveyId} удалён.`);
      await loadAll();
    } catch (err) {
      setError(formatUserError(err, lang, "moderator"));
    }
  }

  return (
    <PageShell>
      <div className="yak-container py-6 sm:py-8 space-y-6">
        {!isMod ? (
          <div className="yak-card max-w-lg mx-auto p-6 sm:p-8 space-y-5 shadow-yak-2">
            <div className="flex items-start gap-3.5">
              <YakutskShieldLogo size={42} className="mt-0.5" />
              <div className="min-w-0 space-y-1">
                <h1 className="text-2xl font-bold text-yak-text break-words">
                  {t(lang, "moderatorTitle")}
                </h1>
                <p className="text-sm sm:text-base text-yak-text-2 break-words">
                  {t(lang, "loginModSubtitle")}
                </p>
              </div>
            </div>
            <p className="text-sm sm:text-base text-yak-text-2">{t(lang, "modLoginText")}</p>

            <div className="yak-demo space-y-2.5 p-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="yak-badge border border-yak-border-blue bg-yak-surface text-yak-primary-dark">
                  {t(lang, "demoBadge")}
                </span>
                <span className="text-sm font-medium text-yak-text">{t(lang, "loginModDemo")}</span>
              </div>
              <button
                type="button"
                disabled={loginBusy}
                onClick={() => handleModLogin("admin", "yakutsk2026")}
                className="yak-button yak-button--secondary w-full min-h-12"
              >
                <Sparkles size={18} aria-hidden />
                <span>{t(lang, "loginModDemoButton")}</span>
              </button>
            </div>

            {loginError && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-yak-danger-bg border border-yak-danger/40 text-yak-danger text-sm font-semibold"
              >
                {loginError}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleModLogin(username, password);
              }}
              className="space-y-3.5 pt-4 border-t border-yak-border"
            >
              <label className="block space-y-1.5">
                <span className="text-sm font-semibold text-yak-text">{t(lang, "loginModUser")}</span>
                <input
                  type="text"
                  required
                  autoComplete="username"
                  className="yak-field"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-sm font-semibold text-yak-text">{t(lang, "loginModPassword")}</span>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    className="yak-field pr-14"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t(lang, "loginModPassword")}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={t(lang, showPassword ? "loginPasswordHideAria" : "loginPasswordShowAria")}
                    aria-pressed={showPassword}
                    className="absolute right-0 top-1/2 flex min-h-12 min-w-12 -translate-y-1/2 items-center justify-center rounded-lg text-yak-text-2 hover:text-yak-text"
                  >
                    {showPassword ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
                  </button>
                </div>
              </label>
              <button
                type="submit"
                disabled={loginBusy}
                className="yak-button yak-button--primary w-full min-h-12"
              >
                {t(lang, "loginModSubmit")}
              </button>
            </form>
          </div>
        ) : (
          <>
            <div
              data-no-print={activeProtocol ? "true" : undefined}
              className="flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex min-w-0 items-center gap-3">
                <YakutskShieldLogo size={38} />
                <h1 className="min-w-0 text-xl sm:text-2xl font-bold text-yak-text break-words">
                  {t(lang, "moderatorTitle")}
                </h1>
              </div>
              <button
                type="button"
                onClick={() => {
                  loadAll();
                  loadAudit(auditSurveyId, auditQuery);
                  loadUsers();
                }}
                className="yak-button yak-button--secondary min-h-12 text-sm gap-2 shrink-0"
              >
                <RefreshCw size={16} aria-hidden />
                <span>{t(lang, "modRefresh")}</span>
              </button>
            </div>

            {/* 4 KPI Summary Strip */}
            <div
              data-no-print={activeProtocol ? "true" : undefined}
              className="grid grid-cols-2 gap-3 lg:grid-cols-4"
            >
              {[
                {
                  targetTab: "queue" as const,
                  value: mainQueueIdeas.length,
                  label: t(lang, "modKpiQueue"),
                  hint:
                    quarantinedIdeas.length > 0
                      ? tf(lang, "modKpiQuarantineHint", { n: quarantinedIdeas.length })
                      : null,
                  icon: CheckCircle2,
                },
                {
                  targetTab: "surveys" as const,
                  value: activeSurveysCount,
                  label: t(lang, "modKpiActiveSurveys"),
                  hint: null,
                  icon: Vote,
                },
                {
                  targetTab: "comments" as const,
                  value: pendingComments.length,
                  label: t(lang, "modKpiComments"),
                  hint: null,
                  icon: MessageSquareWarning,
                },
                {
                  targetTab: "users" as const,
                  value: modUsersTotal,
                  label: t(lang, "modKpiCitizens"),
                  hint: null,
                  icon: UserCheck,
                },
              ].map((kpi) => {
                const Icon = kpi.icon;
                const active = tab === kpi.targetTab;
                return (
                  <button
                    key={kpi.targetTab}
                    type="button"
                    onClick={() => {
                      setTab(kpi.targetTab);
                      if (kpi.targetTab !== "surveys") setActiveProtocol(null);
                    }}
                    className={`yak-card yak-card--interactive flex min-h-12 flex-col items-start gap-1.5 p-4 text-left transition ${
                      active ? "border-yak-primary bg-yak-primary-50" : ""
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="text-2xl font-extrabold leading-none tabular-nums text-yak-primary sm:text-3xl">
                        {kpi.value.toLocaleString("ru-RU")}
                      </span>
                      <Icon size={18} aria-hidden className="shrink-0 text-yak-primary" />
                    </div>
                    <span className="text-xs font-semibold text-yak-text-2 break-words sm:text-sm">
                      {kpi.label}
                    </span>
                    {kpi.hint && (
                      <span className="text-xs font-medium tabular-nums text-yak-text-2">
                        {kpi.hint}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* 6 Tabs (scrollable on narrow/sidebar viewports, 0 page overflow) */}
            <div
              role="tablist"
              aria-label={t(lang, "moderatorTitle")}
              data-no-print={activeProtocol ? "true" : undefined}
              className="yak-tabs-scroll rounded-xl border border-yak-border bg-yak-surface-soft p-1.5"
            >
              {[
                {
                  id: "queue" as const,
                  label: tf(lang, "modTabIdeas", { n: mainQueueIdeas.length }),
                  icon: CheckCircle2,
                },
                {
                  id: "surveys" as const,
                  label: tf(lang, "modTabSurveys", { n: surveys.length }),
                  icon: Vote,
                },
                {
                  id: "comments" as const,
                  label: tf(lang, "modTabComments", { n: pendingComments.length }),
                  icon: MessageSquareWarning,
                },
                {
                  id: "audit" as const,
                  label: t(lang, "modTabAudit"),
                  icon: Database,
                },
                {
                  id: "users" as const,
                  label: tf(lang, "modTabUsers", { n: modUsersTotal }),
                  icon: UserCheck,
                },
                {
                  id: "analytics" as const,
                  label: t(lang, "modTabAnalytics"),
                  icon: BarChart3,
                },
              ].map((item) => {
                const Icon = item.icon;
                const selected = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => {
                      setTab(item.id);
                      if (item.id !== "surveys") setActiveProtocol(null);
                    }}
                    className={`flex min-h-12 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3.5 text-sm font-semibold tabular-nums transition-colors ${
                      selected
                        ? "bg-yak-surface text-yak-primary shadow-yak-1"
                        : "text-yak-text-2 hover:bg-yak-surface/70 hover:text-yak-text"
                    }`}
                  >
                    <Icon size={17} aria-hidden className="shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            {notice && (
              <div
                role="status"
                data-no-print={activeProtocol ? "true" : undefined}
                className="p-4 rounded-xl bg-yak-success-bg border border-yak-success/40 text-yak-success text-sm font-semibold"
              >
                {notice}
              </div>
            )}
            {error && (
              <div
                role="alert"
                data-no-print={activeProtocol ? "true" : undefined}
                className="p-4 rounded-xl bg-yak-danger-bg border-2 border-yak-danger/40 text-yak-danger text-sm font-semibold"
              >
                {error}
              </div>
            )}

            {/* TAB 1: Queue with 3-layer AI + Merge */}
            {tab === "queue" && (
              <section className="space-y-4">
                {aiSettings && (
                  <div className="yak-card flex flex-col gap-3 border-yak-primary/30 bg-yak-primary-50 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Cpu size={18} aria-hidden className="shrink-0 text-yak-primary" />
                        <span className="text-base font-bold text-yak-text">
                          {t(lang, "modAiModeTitle")}
                        </span>
                        <span
                          className={`yak-badge ${
                            aiSettings.local_only
                              ? "bg-yak-success-bg text-yak-success"
                              : "bg-yak-warning-bg text-yak-warning"
                          }`}
                        >
                          {t(
                            lang,
                            aiSettings.local_only ? "modAiModeLocalOnly" : "modAiModeExternal"
                          )}
                        </span>
                        <span
                          className={`yak-badge border ${
                            aiSettings.external_configured
                              ? "border-yak-primary/30 bg-yak-surface text-yak-primary-dark"
                              : "border-yak-border bg-yak-surface text-yak-text-2"
                          }`}
                        >
                          {t(
                            lang,
                            aiSettings.external_configured
                              ? "modAiExternalConfiguredBadge"
                              : "modAiExternalMissingBadge"
                          )}
                        </span>
                      </div>
                      <p className="text-sm text-yak-text-2 break-words">
                        {aiSettings.local_only
                          ? t(lang, "modAiModeLocalDesc")
                          : aiSettings.external_configured
                            ? t(lang, "modAiModeExternalDesc")
                            : t(lang, "modAiModeNotConfigured")}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={aiBusy}
                      aria-pressed={aiSettings.local_only}
                      onClick={() => void handleToggleAiLocalOnly()}
                      className="yak-button yak-button--secondary min-h-12 shrink-0 text-sm"
                    >
                      {t(
                        lang,
                        aiSettings.local_only ? "modAiToggleToExternal" : "modAiToggleToLocal"
                      )}
                    </button>
                  </div>
                )}

                {(() => {
                  const flaggedCount = mainQueueIdeas.filter(hasIdeaAiFlags).length;
                  const dupCount = mainQueueIdeas.filter(hasIdeaDuplicates).length;
                  const cleanCount = mainQueueIdeas.filter(
                    (item) => !hasIdeaAiFlags(item) && !hasIdeaDuplicates(item)
                  ).length;
                  const filteredMainIdeas = mainQueueIdeas.filter((item) => {
                    if (queueFilter === "flagged") return hasIdeaAiFlags(item);
                    if (queueFilter === "duplicates") return hasIdeaDuplicates(item);
                    if (queueFilter === "clean") {
                      return !hasIdeaAiFlags(item) && !hasIdeaDuplicates(item);
                    }
                    return true;
                  });
                  const visibleIdeas =
                    queueSegment === "quarantine" ? quarantinedIdeas : filteredMainIdeas;

                  return (
                    <>
                      <div className="flex flex-wrap gap-2 rounded-xl border border-yak-border bg-yak-surface-soft p-1.5">
                        <button
                          type="button"
                          aria-pressed={queueSegment === "main"}
                          onClick={() => setQueueSegment("main")}
                          className={`yak-button min-h-12 flex-1 sm:flex-initial text-sm tabular-nums ${
                            queueSegment === "main"
                              ? "yak-button--primary"
                              : "yak-button--secondary"
                          }`}
                        >
                          <CheckCircle2 size={16} aria-hidden className="shrink-0" />
                          <span>
                            {tf(lang, "modQueueSegmentMain", { n: mainQueueIdeas.length })}
                          </span>
                        </button>
                        <button
                          type="button"
                          aria-pressed={queueSegment === "quarantine"}
                          onClick={() => setQueueSegment("quarantine")}
                          className={`yak-button min-h-12 flex-1 sm:flex-initial text-sm tabular-nums ${
                            queueSegment === "quarantine"
                              ? "yak-button--primary"
                              : "yak-button--secondary"
                          }`}
                        >
                          <ShieldAlert size={16} aria-hidden className="shrink-0" />
                          <span>
                            {tf(lang, "modQueueSegmentQuarantine", {
                              n: quarantinedIdeas.length,
                            })}
                          </span>
                        </button>
                      </div>

                      {queueSegment === "quarantine" ? (
                        <div className="yak-card flex flex-col gap-3 border-yak-danger/30 bg-yak-danger-bg p-4 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-2 font-bold text-yak-danger">
                              <ShieldAlert size={18} aria-hidden className="shrink-0" />
                              <span className="break-words">
                                {t(lang, "modQuarantineBannerTitle")}
                              </span>
                            </div>
                            <p className="text-xs sm:text-sm text-yak-text-2 break-words">
                              {t(lang, "modQuarantineBannerDesc")}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={
                              quarantinedIdeas.length === 0 || purgeBusy || busyIdeaId !== null
                            }
                            onClick={() => void handlePurgeQuarantine()}
                            className="yak-button min-h-12 shrink-0 gap-1.5 border border-yak-danger/40 bg-yak-surface text-sm text-yak-danger tabular-nums hover:bg-yak-danger-bg disabled:opacity-50"
                          >
                            <Trash2 size={16} aria-hidden className="shrink-0" />
                            <span>
                              {purgeBusy
                                ? t(lang, "modCardBusy")
                                : tf(lang, "modQuarantinePurgeBtn", {
                                    n: quarantinedIdeas.length,
                                  })}
                            </span>
                          </button>
                        </div>
                      ) : (
                        mainQueueIdeas.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {(
                              [
                                {
                                  id: "all" as const,
                                  label: tf(lang, "modQueueFilterAll", {
                                    n: mainQueueIdeas.length,
                                  }),
                                },
                                {
                                  id: "flagged" as const,
                                  label: tf(lang, "modQueueFilterFlagged", { n: flaggedCount }),
                                },
                                {
                                  id: "duplicates" as const,
                                  label: tf(lang, "modQueueFilterDuplicates", { n: dupCount }),
                                },
                                {
                                  id: "clean" as const,
                                  label: tf(lang, "modQueueFilterClean", { n: cleanCount }),
                                },
                              ] as const
                            ).map((f) => {
                              const active = queueFilter === f.id;
                              return (
                                <button
                                  key={f.id}
                                  type="button"
                                  aria-pressed={active}
                                  onClick={() => setQueueFilter(f.id)}
                                  className={`yak-button min-h-12 text-sm tabular-nums ${
                                    active
                                      ? "yak-button--primary"
                                      : "yak-button--secondary"
                                  }`}
                                >
                                  {f.label}
                                </button>
                              );
                            })}
                          </div>
                        )
                      )}

                      {visibleIdeas.length === 0 ? (
                        <div className="yak-card p-6 sm:p-8 text-center text-sm text-yak-text-2">
                          {queueSegment === "quarantine"
                            ? t(lang, "modQuarantineEmpty")
                            : mainQueueIdeas.length === 0
                              ? quarantinedIdeas.length > 0
                                ? t(lang, "modQuarantineMainEmpty")
                                : t(lang, "modQueueEmpty")
                              : t(lang, "modQueueFilteredEmpty")}
                        </div>
                      ) : (
                        visibleIdeas.map((idea) => {
                          const rep = idea.moderation_report;
                          const l1 = rep?.layer1;
                          const l2 = rep?.layer2;
                          const l3 = rep?.layer3;
                          const dups = l1?.duplicates || [];
                          const sortedDups = [...dups].sort((a, b) => b.similarity - a.similarity);
                          const draft = surveyDrafts[idea.id];
                          const textEdit = textEdits[idea.id] || {
                            title: idea.title,
                            titleSah: idea.title_sah || "",
                            description: idea.description,
                            descriptionSah: idea.description_sah || "",
                          };
                          const isBusy = busyIdeaId === idea.id;
                          const isRechecking = isBusy && busyIdeaAction === "recheck";
                          const hasNsfwPhoto = idea.photos.some((p) => p.nsfw_flagged);
                          const publishBlockedByNsfw =
                            hasNsfwPhoto && !Boolean(nsfwOverrides[idea.id]);
                          const hasCoords =
                            idea.latitude !== null && idea.longitude !== null;
                          const isTextEditOpen = Boolean(openTextEdits[idea.id]);
                          const isDraftOpen = Boolean(openSurveyDrafts[idea.id]);
                          const isLayersOpen = Boolean(openLayerDetails[idea.id]);
                          const isDupsExpanded = Boolean(expandedDups[idea.id]);
                          const visibleDups = isDupsExpanded ? sortedDups : sortedDups.slice(0, 2);
                          const hiddenDupsCount = sortedDups.length - visibleDups.length;
                          const verdict = l3?.verdict;
                          const isRejectVerdict = verdict === "reject";
                          const isApproveVerdict = verdict === "approve";
                          const compactConclusion = pickCompactAiConclusion(
                            l3?.summary,
                            l3?.reason
                          );
                          const summaryText = (l3?.summary || "").trim();
                          const reasonText = (l3?.reason || "").trim();
                          const showExpandedSummary =
                            Boolean(summaryText) && summaryText !== compactConclusion;
                          const showExpandedReason =
                            Boolean(reasonText) && reasonText !== compactConclusion;
                          const toxPct = Math.round((l2?.toxicity_score || 0) * 100);
                          const toxLevelKey = l2?.is_toxic
                            ? "modChipToxicityHigh"
                            : toxPct >= 40
                              ? "modChipToxicityMed"
                              : "modChipToxicityLow";
                          const isLocalAi = !(
                            l3?.external_used || l3?.mode === "external_cloud"
                          );

                          return (
                            <article key={idea.id} className="yak-card p-5 sm:p-6 space-y-4">
                              <div className="space-y-2.5">
                                <div className="flex flex-wrap items-start justify-between gap-2 min-w-0">
                                  <h2 className="min-w-[min(100%,14rem)] flex-1 text-lg font-bold text-yak-text break-words">
                                    <span className="tabular-nums">#{idea.id}</span> ·{" "}
                                    {pickLang(lang, idea.title, idea.title_sah)}
                                  </h2>
                                  <span className="yak-chip shrink-0">
                                    {pickLang(lang, idea.district_label, idea.district_label_sah)}
                                  </span>
                                </div>

                                <p className="text-sm sm:text-base leading-relaxed text-yak-text break-words">
                                  {pickLang(lang, idea.description, idea.description_sah)}
                                </p>

                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-yak-text-2/80">
                                  <span className="tabular-nums">
                                    {t(lang, "modIdeaSubmittedAt")}:{" "}
                                    <strong className="font-semibold text-yak-text-2">
                                      {formatYakutskDate(idea.created_at)}
                                    </strong>
                                  </span>
                                  {(idea.author_name || idea.author_masked_phone) && (
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span>
                                        {t(lang, "modIdeaAuthorLabel")}:{" "}
                                        <strong className="font-semibold text-yak-text-2">
                                          {idea.author_name || "—"}
                                        </strong>
                                        {idea.author_masked_phone ? (
                                          <span className="font-mono tabular-nums">
                                            {" "}
                                            ({idea.author_masked_phone})
                                          </span>
                                        ) : null}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setUserQuery(
                                            idea.author_masked_phone || idea.author_name || ""
                                          );
                                          setUserStatusFilter("all");
                                          setUserRoleFilter("all");
                                          setTab("users");
                                        }}
                                        className="yak-button yak-button--ghost min-h-12 px-2.5 text-xs text-yak-text-2"
                                      >
                                        {t(lang, "modIdeaToAuthorBtn")}
                                      </button>
                                    </div>
                                  )}
                                  {hasCoords && (
                                    <span className="yak-badge border border-yak-border bg-yak-surface-soft text-xs text-yak-text-2 tabular-nums">
                                      <MapPin size={13} aria-hidden className="shrink-0 text-yak-primary" />
                                      <span>{t(lang, "modIdeaGeoBadge")}</span>
                                    </span>
                                  )}
                                </div>
                              </div>

                              {idea.photos.length > 0 && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                                  {idea.photos.map((p) => {
                                    const isRevealed = Boolean(revealedPhotos[p.id]);
                                    return (
                                      <div
                                        key={p.id}
                                        className="rounded-xl overflow-hidden border border-yak-border bg-yak-surface-soft flex flex-col"
                                      >
                                        {p.nsfw_flagged ? (
                                          <div className="relative overflow-hidden bg-yak-surface-soft">
                                            <img
                                              src={mediaUrl(p.url)}
                                              alt={t(lang, "modCheckPhoto")}
                                              className={`h-36 w-full object-cover transition ${
                                                isRevealed ? "" : "blur-md scale-105"
                                              }`}
                                            />
                                          </div>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setLightboxPhoto({
                                                url: mediaUrl(p.url),
                                                alt: pickLang(lang, idea.title, idea.title_sah),
                                              })
                                            }
                                            aria-label={t(lang, "modPhotoOpenHint")}
                                            className="block w-full overflow-hidden text-left focus:outline-none"
                                          >
                                            <img
                                              src={mediaUrl(p.url)}
                                              alt={t(lang, "modPhotoOpenHint")}
                                              className="h-36 w-full object-cover transition hover:opacity-90"
                                            />
                                          </button>
                                        )}
                                        <div
                                          className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold ${
                                            p.nsfw_flagged
                                              ? "bg-yak-danger-bg text-yak-danger"
                                              : "bg-yak-success-bg text-yak-success"
                                          }`}
                                        >
                                          {p.nsfw_flagged ? (
                                            <ShieldAlert size={14} aria-hidden className="shrink-0" />
                                          ) : (
                                            <CheckCircle2 size={14} aria-hidden className="shrink-0" />
                                          )}
                                          <span>
                                            {t(lang, "modCheckPhoto")}:{" "}
                                            {t(lang, p.nsfw_flagged ? "modCheckFlag" : "modCheckClean")}
                                          </span>
                                        </div>
                                        {p.nsfw_flagged && (
                                          <div className="flex flex-wrap gap-1.5 border-t border-yak-border bg-yak-surface p-2">
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setRevealedPhotos((prev) => ({
                                                  ...prev,
                                                  [p.id]: !prev[p.id],
                                                }))
                                              }
                                              className="yak-button yak-button--secondary min-h-12 flex-1 gap-1.5 px-2.5 text-xs"
                                            >
                                              {isRevealed ? (
                                                <EyeOff size={14} aria-hidden />
                                              ) : (
                                                <Eye size={14} aria-hidden />
                                              )}
                                              <span>
                                                {t(
                                                  lang,
                                                  isRevealed ? "modPhotoHideBtn" : "modPhotoShowBtn"
                                                )}
                                              </span>
                                            </button>
                                            <button
                                              type="button"
                                              disabled={isBusy}
                                              onClick={() => void handleDeleteIdeaPhoto(idea.id, p.id)}
                                              className="yak-button min-h-12 flex-1 gap-1.5 border border-yak-danger/40 bg-yak-danger-bg px-2.5 text-xs text-yak-danger hover:opacity-90"
                                            >
                                              <Trash2 size={14} aria-hidden />
                                              <span>{t(lang, "modPhotoDeleteBtn")}</span>
                                            </button>
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}

                              {hasNsfwPhoto && (
                                <div
                                  role="alert"
                                  className="rounded-xl border-2 border-yak-danger/40 bg-yak-danger-bg p-3.5 text-yak-danger space-y-2 text-sm"
                                >
                                  <div className="flex items-start gap-2 font-semibold">
                                    <ShieldAlert size={18} aria-hidden className="mt-0.5 shrink-0" />
                                    <span>{t(lang, "modNsfwBlockTitle")}</span>
                                  </div>
                                  <label className="flex min-h-12 cursor-pointer items-center gap-2.5 text-sm font-semibold text-yak-text">
                                    <input
                                      type="checkbox"
                                      className="h-5 w-5 shrink-0 accent-yak-primary"
                                      checked={Boolean(nsfwOverrides[idea.id])}
                                      disabled={isBusy}
                                      onChange={(e) =>
                                        setNsfwOverrides((prev) => ({
                                          ...prev,
                                          [idea.id]: e.target.checked,
                                        }))
                                      }
                                    />
                                    <span>{t(lang, "modNsfwOverrideCheck")}</span>
                                  </label>
                                </div>
                              )}

                              {/* 3-Layer AI Moderation Compact Strip + Collapsible Details + Smart Duplicates */}
                              {rep && (
                                <div className="space-y-3">
                                  <div
                                    className={`rounded-xl border border-l-4 p-3.5 sm:p-4 space-y-3 text-sm ${
                                      isRejectVerdict
                                        ? "border-yak-danger/40 border-l-yak-danger bg-yak-danger-bg"
                                        : isApproveVerdict
                                          ? "border-yak-success/40 border-l-yak-success bg-yak-success-bg"
                                          : "border-yak-warning/40 border-l-yak-warning bg-yak-warning-bg"
                                    }`}
                                  >
                                    <div className="min-w-0 space-y-1.5">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span
                                          className={`yak-badge border bg-yak-surface text-xs font-bold ${
                                            isRejectVerdict
                                              ? "border-yak-danger/40 text-yak-danger"
                                              : isApproveVerdict
                                                ? "border-yak-success/40 text-yak-success"
                                                : "border-yak-warning/40 text-yak-warning"
                                          }`}
                                        >
                                          {isApproveVerdict ? (
                                            <CheckCircle2 size={14} aria-hidden className="shrink-0" />
                                          ) : isRejectVerdict ? (
                                            <ShieldAlert size={14} aria-hidden className="shrink-0" />
                                          ) : (
                                            <AlertTriangle size={14} aria-hidden className="shrink-0" />
                                          )}
                                          <span>
                                            {t(
                                              lang,
                                              isApproveVerdict
                                                ? "modVerdictApprove"
                                                : isRejectVerdict
                                                  ? "modVerdictReject"
                                                  : "modVerdictReview"
                                            )}
                                          </span>
                                        </span>
                                        {l3?.suggested_category && (
                                          <span className="yak-badge border border-yak-border bg-yak-surface text-xs text-yak-text-2">
                                            {categoryLabel(lang, l3.suggested_category)}
                                          </span>
                                        )}
                                      </div>
                                      {compactConclusion && (
                                        <p className="text-xs sm:text-sm font-medium text-yak-text break-words">
                                          {compactConclusion}
                                        </p>
                                      )}
                                    </div>

                                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-yak-border/60 pt-2.5">
                                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                        <span
                                          className={`yak-badge border bg-yak-surface text-xs ${
                                            !l1?.passed || sortedDups.length > 0
                                              ? "border-yak-warning/40 text-yak-warning"
                                              : "border-yak-success/40 text-yak-success"
                                          }`}
                                        >
                                          {!l1?.passed || sortedDups.length > 0 ? (
                                            <AlertTriangle size={13} aria-hidden className="shrink-0" />
                                          ) : (
                                            <CheckCircle2 size={13} aria-hidden className="shrink-0" />
                                          )}
                                          <span>
                                            {!l1?.passed
                                              ? t(lang, "modChipRulesWarn")
                                              : sortedDups.length > 0
                                                ? tf(lang, "modChipDupsCount", { n: sortedDups.length })
                                                : t(lang, "modChipRulesOk")}
                                          </span>
                                        </span>

                                        <span
                                          className={`yak-badge border bg-yak-surface text-xs tabular-nums ${
                                            l2?.is_toxic
                                              ? "border-yak-danger/40 text-yak-danger"
                                              : toxPct >= 40
                                                ? "border-yak-warning/40 text-yak-warning"
                                                : "border-yak-success/40 text-yak-success"
                                          }`}
                                        >
                                          {l2?.is_toxic ? (
                                            <ShieldAlert size={13} aria-hidden className="shrink-0" />
                                          ) : toxPct >= 40 ? (
                                            <AlertTriangle size={13} aria-hidden className="shrink-0" />
                                          ) : (
                                            <CheckCircle2 size={13} aria-hidden className="shrink-0" />
                                          )}
                                          <span>{tf(lang, toxLevelKey, { n: toxPct })}</span>
                                        </span>

                                        <span
                                          className={`yak-badge border bg-yak-surface text-xs tabular-nums ${
                                            l2?.is_nsfw_flagged || hasNsfwPhoto
                                              ? "border-yak-danger/40 text-yak-danger"
                                              : "border-yak-success/40 text-yak-success"
                                          }`}
                                        >
                                          {l2?.is_nsfw_flagged || hasNsfwPhoto ? (
                                            <ShieldAlert size={13} aria-hidden className="shrink-0" />
                                          ) : (
                                            <CheckCircle2 size={13} aria-hidden className="shrink-0" />
                                          )}
                                          <span>
                                            {tf(lang, "modChipPhotos", {
                                              n: l2?.photos_checked ?? idea.photos.length,
                                            })}
                                          </span>
                                        </span>

                                        <span
                                          className={`yak-badge border bg-yak-surface text-xs ${
                                            isApproveVerdict
                                              ? "border-yak-success/40 text-yak-success"
                                              : isRejectVerdict
                                                ? "border-yak-danger/40 text-yak-danger"
                                                : "border-yak-warning/40 text-yak-warning"
                                          }`}
                                        >
                                          {isApproveVerdict ? (
                                            <CheckCircle2 size={13} aria-hidden className="shrink-0" />
                                          ) : isRejectVerdict ? (
                                            <ShieldAlert size={13} aria-hidden className="shrink-0" />
                                          ) : (
                                            <AlertTriangle size={13} aria-hidden className="shrink-0" />
                                          )}
                                          <span>
                                            {t(
                                              lang,
                                              isApproveVerdict
                                                ? "modChipAiPublish"
                                                : isRejectVerdict
                                                  ? "modChipAiReject"
                                                  : "modChipAiReview"
                                            )}
                                          </span>
                                        </span>

                                        {isLocalAi && (
                                          <span className="yak-badge border border-yak-border bg-yak-surface text-xs text-yak-text-2">
                                            <Cpu size={13} aria-hidden className="shrink-0" />
                                            <span>{t(lang, "modChipLocalMode")}</span>
                                          </span>
                                        )}
                                      </div>

                                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                                        <button
                                          type="button"
                                          aria-expanded={isLayersOpen}
                                          onClick={() =>
                                            setOpenLayerDetails((prev) => ({
                                              ...prev,
                                              [idea.id]: !prev[idea.id],
                                            }))
                                          }
                                          className="yak-button yak-button--ghost min-h-12 px-3 text-xs sm:text-sm gap-1.5"
                                        >
                                          <span>
                                            {t(
                                              lang,
                                              isLayersOpen
                                                ? "modLayersDetailsHide"
                                                : "modLayersDetailsShow"
                                            )}
                                          </span>
                                          {isLayersOpen ? (
                                            <ChevronUp size={15} aria-hidden className="shrink-0" />
                                          ) : (
                                            <ChevronDown size={15} aria-hidden className="shrink-0" />
                                          )}
                                        </button>
                                        <button
                                          type="button"
                                          disabled={isBusy}
                                          onClick={() => void handleRecheck(idea.id)}
                                          className="yak-button yak-button--secondary min-h-12 px-3 text-xs sm:text-sm gap-1.5"
                                        >
                                          <RefreshCw
                                            size={15}
                                            aria-hidden
                                            className={isRechecking ? "animate-spin shrink-0" : "shrink-0"}
                                          />
                                          <span>
                                            {t(
                                              lang,
                                              isRechecking
                                                ? "modRecheckBusy"
                                                : "modRecheckShortBtn"
                                            )}
                                          </span>
                                        </button>
                                      </div>
                                    </div>
                                  </div>

                                  {isLayersOpen && (
                                    <div className="p-3.5 sm:p-4 rounded-xl bg-yak-surface-soft border border-yak-border space-y-3 text-xs sm:text-sm">
                                      <div className="grid gap-3 md:grid-cols-3">
                                        <div
                                          className={`p-3.5 rounded-xl border space-y-2 ${
                                            l1?.passed
                                              ? "bg-yak-surface border-yak-border"
                                              : "bg-yak-warning-bg border-yak-warning/40"
                                          }`}
                                        >
                                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                                            <span className="font-bold text-yak-text">
                                              {t(lang, "modCheckLayer1Title")}
                                            </span>
                                            <span className="yak-badge bg-yak-success-bg text-yak-success text-xs">
                                              <CheckCircle2 size={13} aria-hidden className="shrink-0" />
                                              <span>{t(lang, "modCheckLocalBadge")}</span>
                                            </span>
                                          </div>
                                          <div className="flex items-center gap-1.5 text-yak-text-2">
                                            {l1?.passed ? (
                                              <CheckCircle2 size={15} aria-hidden className="shrink-0 text-yak-success" />
                                            ) : (
                                              <AlertTriangle size={15} aria-hidden className="shrink-0 text-yak-warning" />
                                            )}
                                            <span>
                                              {t(lang, "modCheckText")}:{" "}
                                              <strong className={l1?.passed ? "text-yak-success" : "text-yak-warning"}>
                                                {l1?.passed ? t(lang, "modCheckClean") : (l1?.flags || []).join(", ")}
                                              </strong>
                                            </span>
                                          </div>
                                          <div className="flex items-center gap-1.5 text-yak-text-2">
                                            {sortedDups.length > 0 ? (
                                              <AlertTriangle size={15} aria-hidden className="shrink-0 text-yak-warning" />
                                            ) : (
                                              <CheckCircle2 size={15} aria-hidden className="shrink-0 text-yak-success" />
                                            )}
                                            <span>
                                              {tf(lang, "modCheckSimilar", { m: l1?.geo_radius_m ?? 300 })}:{" "}
                                              <strong className="tabular-nums text-yak-text">{sortedDups.length}</strong>
                                            </span>
                                          </div>
                                        </div>

                                        <div
                                          className={`p-3.5 rounded-xl border space-y-2 ${
                                            l2?.is_toxic || l2?.is_nsfw_flagged
                                              ? "bg-yak-danger-bg border-yak-danger/40"
                                              : "bg-yak-surface border-yak-border"
                                          }`}
                                        >
                                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                                            <span className="font-bold text-yak-text">
                                              {t(lang, "modCheckLayer2Title")}
                                            </span>
                                            <span className="yak-badge bg-yak-success-bg text-yak-success text-xs">
                                              <CheckCircle2 size={13} aria-hidden className="shrink-0" />
                                              <span>{t(lang, "modCheckLocalBadge")}</span>
                                            </span>
                                          </div>
                                          <div className="flex items-center gap-1.5 text-yak-text-2">
                                            {l2?.is_toxic ? (
                                              <ShieldAlert size={15} aria-hidden className="shrink-0 text-yak-danger" />
                                            ) : (
                                              <CheckCircle2 size={15} aria-hidden className="shrink-0 text-yak-success" />
                                            )}
                                            <span>
                                              {t(lang, "modCheckTone")}:{" "}
                                              <strong
                                                className={`tabular-nums ${
                                                  l2?.is_toxic ? "text-yak-danger" : "text-yak-success"
                                                }`}
                                              >
                                                {toxPct}% (
                                                {t(lang, l2?.is_toxic ? "modCheckFlag" : "modCheckClean")})
                                              </strong>
                                            </span>
                                          </div>
                                          <div className="flex items-center gap-1.5 text-yak-text-2">
                                            {l2?.is_nsfw_flagged ? (
                                              <ShieldAlert size={15} aria-hidden className="shrink-0 text-yak-danger" />
                                            ) : (
                                              <CheckCircle2 size={15} aria-hidden className="shrink-0 text-yak-success" />
                                            )}
                                            <span>
                                              {tf(lang, "modCheckPhotos", { n: l2?.photos_checked ?? 0 })}:{" "}
                                              <strong
                                                className={
                                                  l2?.is_nsfw_flagged ? "text-yak-danger" : "text-yak-success"
                                                }
                                              >
                                                {t(lang, l2?.is_nsfw_flagged ? "modCheckFlag" : "modCheckClean")}
                                              </strong>
                                            </span>
                                          </div>
                                        </div>

                                        <div className="p-3.5 rounded-xl bg-yak-surface border border-yak-border space-y-2">
                                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                                            <span className="font-bold text-yak-text">
                                              {t(lang, "modCheckLayer3Title")}
                                            </span>
                                            <span
                                              className={`yak-badge text-xs ${
                                                !isLocalAi
                                                  ? "bg-yak-warning-bg text-yak-warning"
                                                  : "bg-yak-success-bg text-yak-success"
                                              }`}
                                            >
                                              <Cpu size={13} aria-hidden className="shrink-0" />
                                              <span>
                                                {t(
                                                  lang,
                                                  !isLocalAi
                                                    ? "modAiModeExternal"
                                                    : "modCheckLocalBadge"
                                                )}
                                              </span>
                                            </span>
                                          </div>
                                          <div className="flex flex-wrap items-center gap-1.5">
                                            <span className="text-yak-text-2">{t(lang, "modCheckVerdict")}:</span>
                                            <span
                                              className={`yak-badge text-xs ${
                                                isApproveVerdict
                                                  ? "bg-yak-success-bg text-yak-success"
                                                  : isRejectVerdict
                                                    ? "bg-yak-danger-bg text-yak-danger"
                                                    : "bg-yak-warning-bg text-yak-warning"
                                              }`}
                                            >
                                              {isApproveVerdict ? (
                                                <CheckCircle2 size={13} aria-hidden className="shrink-0" />
                                              ) : isRejectVerdict ? (
                                                <ShieldAlert size={13} aria-hidden className="shrink-0" />
                                              ) : (
                                                <AlertTriangle size={13} aria-hidden className="shrink-0" />
                                              )}
                                              <span>
                                                {t(
                                                  lang,
                                                  isApproveVerdict
                                                    ? "modVerdictApprove"
                                                    : isRejectVerdict
                                                      ? "modVerdictReject"
                                                      : "modVerdictReview"
                                                )}
                                              </span>
                                            </span>
                                          </div>
                                          {l3?.suggested_category && (
                                            <div className="text-yak-text-2">
                                              {t(lang, "modCheckCategory")}:{" "}
                                              <strong className="text-yak-text">
                                                {categoryLabel(lang, l3.suggested_category)}
                                              </strong>
                                            </div>
                                          )}
                                          <p className="text-xs text-yak-text-2">
                                            {!isLocalAi
                                              ? t(lang, "modCheckLayer3ExternalNote")
                                              : l3?.mode === "local_fallback"
                                                ? t(lang, "modCheckLayer3BackupNote")
                                                : t(lang, "modCheckLayer3LocalNote")}
                                          </p>
                                        </div>
                                      </div>

                                      {showExpandedSummary && (
                                        <div className="text-xs sm:text-sm text-yak-text break-words">
                                          <strong>{t(lang, "modCheckSummary")}:</strong> {summaryText}
                                        </div>
                                      )}
                                      {showExpandedReason && (
                                        <div className="text-xs sm:text-sm text-yak-text-2 break-words">
                                          <strong>{t(lang, "modCheckReason")}:</strong> {reasonText}
                                        </div>
                                      )}
                                    </div>
                                  )}

                                  {/* Detected Duplicates with 1-click Merge (max 2 by default) */}
                                  {sortedDups.length > 0 && (
                                    <div className="p-3.5 rounded-xl bg-yak-warning-bg border border-yak-warning/40 text-yak-warning space-y-2 text-xs sm:text-sm">
                                      <div className="font-bold flex items-center gap-1.5">
                                        <AlertTriangle size={16} aria-hidden className="shrink-0" />
                                        <span>{t(lang, "modCheckDuplicates")}:</span>
                                      </div>
                                      <ul className="space-y-2">
                                        {visibleDups.map((d) => (
                                          <li
                                            key={d.idea_id}
                                            className="flex items-center justify-between gap-3 min-w-0 bg-yak-surface p-2.5 rounded-lg border border-yak-warning/40 text-yak-text"
                                          >
                                            <div className="min-w-0 flex-1 space-y-0.5">
                                              <div className="line-clamp-2 font-medium break-words">
                                                <span className="tabular-nums font-semibold">
                                                  #{d.idea_id}
                                                </span>{" "}
                                                «{d.title}»
                                              </div>
                                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-yak-text-2">
                                                <span>
                                                  {t(lang, "modDupSimilarity")}{" "}
                                                  <strong className="tabular-nums text-yak-text">
                                                    {Math.round(d.similarity * 100)}%
                                                  </strong>
                                                </span>
                                                {d.distance_m !== null && (
                                                  <span>
                                                    · {t(lang, "modDupDistance")}{" "}
                                                    <strong className="tabular-nums text-yak-text">
                                                      {Math.round(d.distance_m)} м
                                                    </strong>
                                                  </span>
                                                )}
                                                {d.other_district && (
                                                  <span className="yak-badge bg-yak-primary-50 text-yak-primary-dark text-xs">
                                                    {tf(lang, "modDupOtherDistrict", {
                                                      district: d.district_label || "—",
                                                    })}
                                                  </span>
                                                )}
                                              </div>
                                            </div>
                                            <button
                                              type="button"
                                              disabled={isBusy}
                                              onClick={() => handleMerge(idea.id, d.idea_id)}
                                              className="yak-button yak-button--secondary min-h-12 shrink-0 whitespace-nowrap px-3 text-xs sm:text-sm gap-1.5"
                                            >
                                              <GitMerge size={15} aria-hidden className="shrink-0" />
                                              <span>
                                                {tf(lang, "modDupMergeBtn", { id: d.idea_id })}
                                              </span>
                                            </button>
                                          </li>
                                        ))}
                                      </ul>
                                      {sortedDups.length > 2 && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setExpandedDups((prev) => ({
                                              ...prev,
                                              [idea.id]: !prev[idea.id],
                                            }))
                                          }
                                          className="yak-button yak-button--ghost min-h-12 px-3 text-xs sm:text-sm"
                                        >
                                          {isDupsExpanded
                                            ? t(lang, "modDupCollapse")
                                            : tf(lang, "modDupShowMore", { n: hiddenDupsCount })}
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </div>
                              )}

                              {/* Collapsible Edit Idea Text (RU + Sah) */}
                              <div className="rounded-xl border border-yak-border bg-yak-surface-soft p-3 space-y-3">
                                <button
                                  type="button"
                                  aria-expanded={isTextEditOpen}
                                  onClick={() =>
                                    setOpenTextEdits((prev) => ({
                                      ...prev,
                                      [idea.id]: !prev[idea.id],
                                    }))
                                  }
                                  className="flex min-h-12 w-full items-center justify-between gap-2 text-left text-sm font-bold text-yak-text"
                                >
                                  <span className="flex items-center gap-2">
                                    <Pencil size={15} aria-hidden className="shrink-0 text-yak-primary" />
                                    <span>{t(lang, "modEditTextToggle")}</span>
                                  </span>
                                  {isTextEditOpen ? (
                                    <ChevronUp size={18} aria-hidden className="shrink-0 text-yak-text-2" />
                                  ) : (
                                    <ChevronDown size={18} aria-hidden className="shrink-0 text-yak-text-2" />
                                  )}
                                </button>
                                {isTextEditOpen && (
                                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                                    <label className="block space-y-1">
                                      <span className="text-xs font-semibold text-yak-text-2">
                                        {t(lang, "modEditTitleRu")}
                                      </span>
                                      <input
                                        type="text"
                                        disabled={isBusy}
                                        className="yak-field text-sm"
                                        value={textEdit.title}
                                        onChange={(e) =>
                                          setTextEdits((prev) => ({
                                            ...prev,
                                            [idea.id]: { ...textEdit, title: e.target.value },
                                          }))
                                        }
                                      />
                                    </label>
                                    <label className="block space-y-1">
                                      <span className="text-xs font-semibold text-yak-text-2">
                                        {t(lang, "modEditTitleSah")}
                                      </span>
                                      <input
                                        type="text"
                                        disabled={isBusy}
                                        className="yak-field text-sm"
                                        value={textEdit.titleSah}
                                        onChange={(e) =>
                                          setTextEdits((prev) => ({
                                            ...prev,
                                            [idea.id]: { ...textEdit, titleSah: e.target.value },
                                          }))
                                        }
                                      />
                                    </label>
                                    <label className="block space-y-1">
                                      <span className="text-xs font-semibold text-yak-text-2">
                                        {t(lang, "modEditDescRu")}
                                      </span>
                                      <textarea
                                        rows={3}
                                        disabled={isBusy}
                                        className="yak-field text-sm"
                                        value={textEdit.description}
                                        onChange={(e) =>
                                          setTextEdits((prev) => ({
                                            ...prev,
                                            [idea.id]: { ...textEdit, description: e.target.value },
                                          }))
                                        }
                                      />
                                    </label>
                                    <label className="block space-y-1">
                                      <span className="text-xs font-semibold text-yak-text-2">
                                        {t(lang, "modEditDescSah")}
                                      </span>
                                      <textarea
                                        rows={3}
                                        disabled={isBusy}
                                        className="yak-field text-sm"
                                        value={textEdit.descriptionSah}
                                        onChange={(e) =>
                                          setTextEdits((prev) => ({
                                            ...prev,
                                            [idea.id]: { ...textEdit, descriptionSah: e.target.value },
                                          }))
                                        }
                                      />
                                    </label>
                                  </div>
                                )}
                              </div>

                              {/* Category + Merge + Reject with 5 Quick Chips */}
                              <div className="space-y-3">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                  <label className="block space-y-1">
                                    <span className="text-xs font-semibold">Категория</span>
                                    <select
                                      disabled={isBusy}
                                      className="yak-field text-sm"
                                      value={catEdits[idea.id] || idea.category}
                                      onChange={(e) =>
                                        setCatEdits({ ...catEdits, [idea.id]: e.target.value })
                                      }
                                    >
                                      {CATEGORIES.map((c) => (
                                        <option key={c.code} value={c.code}>
                                          {c.ru}
                                        </option>
                                      ))}
                                    </select>
                                  </label>

                                  <label className="block space-y-1">
                                    <span className="text-xs font-semibold">
                                      Объединить с дублем (цель)
                                    </span>
                                    <select
                                      disabled={isBusy}
                                      className="yak-field text-sm"
                                      value={mergeTargets[idea.id] || ""}
                                      onChange={(e) =>
                                        setMergeTargets({ ...mergeTargets, [idea.id]: e.target.value })
                                      }
                                    >
                                      {publishedIdeas.map((pub) => (
                                        <option key={pub.id} value={pub.id}>
                                          #{pub.id} — {pub.title.slice(0, 50)}
                                        </option>
                                      ))}
                                    </select>
                                  </label>
                                </div>

                                <div className="space-y-2">
                                  <label className="block space-y-1">
                                    <span className="text-xs font-semibold">
                                      Причина отклонения (если отклоняете)
                                    </span>
                                    <input
                                      type="text"
                                      disabled={isBusy}
                                      className="yak-field text-sm"
                                      value={rejectReasons[idea.id] || ""}
                                      onChange={(e) =>
                                        setRejectReasons({
                                          ...rejectReasons,
                                          [idea.id]: e.target.value,
                                        })
                                      }
                                      placeholder="Например: дублирует #1 / не относится к полномочиям"
                                    />
                                  </label>
                                  <div className="flex flex-wrap gap-2">
                                    {REJECT_CHIP_KEYS.map((chipKey) => {
                                      const chipText = t(lang, chipKey);
                                      const selected = (rejectReasons[idea.id] || "").trim() === chipText;
                                      return (
                                        <button
                                          key={chipKey}
                                          type="button"
                                          disabled={isBusy}
                                          onClick={() =>
                                            setRejectReasons((prev) => ({
                                              ...prev,
                                              [idea.id]: chipText,
                                            }))
                                          }
                                          className={`yak-chip min-h-12 text-xs sm:text-sm font-semibold transition-colors ${
                                            selected
                                              ? "border-yak-primary bg-yak-primary-50 text-yak-primary-dark"
                                              : "hover:border-yak-primary hover:text-yak-primary"
                                          }`}
                                        >
                                          {chipText}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              </div>

                              {/* Pre-filled AI Survey Draft (RU + SAH, collapsed by default) */}
                              {draft && (
                                <div className="p-3.5 rounded-xl bg-yak-primary-50 border border-yak-primary/30 space-y-2.5">
                                  <button
                                    type="button"
                                    aria-expanded={isDraftOpen}
                                    onClick={() =>
                                      setOpenSurveyDrafts((prev) => ({
                                        ...prev,
                                        [idea.id]: !prev[idea.id],
                                      }))
                                    }
                                    className="flex min-h-12 w-full items-center justify-between gap-2 text-left text-xs sm:text-sm font-bold text-yak-primary-dark"
                                  >
                                    <span>{t(lang, "modCheckDraft")}</span>
                                    {isDraftOpen ? (
                                      <ChevronUp size={18} aria-hidden className="shrink-0" />
                                    ) : (
                                      <ChevronDown size={18} aria-hidden className="shrink-0" />
                                    )}
                                  </button>
                                  {isDraftOpen && (
                                    <div className="space-y-2">
                                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                        <input
                                          type="text"
                                          disabled={isBusy}
                                          className="yak-field text-sm"
                                          value={draft.question}
                                          onChange={(e) =>
                                            setSurveyDrafts({
                                              ...surveyDrafts,
                                              [idea.id]: { ...draft, question: e.target.value },
                                            })
                                          }
                                          placeholder="Вопрос опроса (RU)"
                                        />
                                        <input
                                          type="text"
                                          disabled={isBusy}
                                          className="yak-field text-sm"
                                          value={draft.questionSah}
                                          onChange={(e) =>
                                            setSurveyDrafts({
                                              ...surveyDrafts,
                                              [idea.id]: { ...draft, questionSah: e.target.value },
                                            })
                                          }
                                          placeholder="Вопрос опроса (Саха тыла)"
                                        />
                                      </div>
                                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                        <textarea
                                          rows={2}
                                          disabled={isBusy}
                                          className="yak-field text-xs"
                                          value={draft.optionsText}
                                          onChange={(e) =>
                                            setSurveyDrafts({
                                              ...surveyDrafts,
                                              [idea.id]: { ...draft, optionsText: e.target.value },
                                            })
                                          }
                                          placeholder="Варианты RU (по одному в строке)"
                                        />
                                        <textarea
                                          rows={2}
                                          disabled={isBusy}
                                          className="yak-field text-xs"
                                          value={draft.optionsSahText}
                                          onChange={(e) =>
                                            setSurveyDrafts({
                                              ...surveyDrafts,
                                              [idea.id]: { ...draft, optionsSahText: e.target.value },
                                            })
                                          }
                                          placeholder="Варианты Саха (по одному в строке)"
                                        />
                                      </div>
                                    </div>
                                  )}
                                </div>
                              )}

                              <div className="flex flex-col gap-3 border-t border-yak-border pt-4 sm:flex-row sm:flex-wrap sm:items-center">
                                <div className="flex flex-wrap items-center gap-2.5">
                                  {idea.is_quarantined && (
                                    <button
                                      type="button"
                                      disabled={isBusy || purgeBusy}
                                      onClick={() => void handleRestoreFromQuarantine(idea.id)}
                                      className="yak-button yak-button--primary min-h-12 text-sm gap-1.5"
                                    >
                                      <RotateCcw size={16} aria-hidden />
                                      <span>
                                        {isBusy && busyIdeaAction === "restore"
                                          ? t(lang, "modCardBusy")
                                          : t(lang, "modQuarantineRestoreBtn")}
                                      </span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    disabled={isBusy || purgeBusy || publishBlockedByNsfw}
                                    onClick={() => handlePublish(idea.id, true)}
                                    className={`yak-button min-h-12 text-sm gap-1.5 ${
                                      idea.is_quarantined || isRejectVerdict
                                        ? "yak-button--secondary"
                                        : "yak-button--primary"
                                    }`}
                                  >
                                    <CheckCircle2 size={16} aria-hidden />
                                    <span>
                                      {isBusy && busyIdeaAction === "publish"
                                        ? t(lang, "modCardBusy")
                                        : "Опубликовать + создать опрос"}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy || purgeBusy || publishBlockedByNsfw}
                                    onClick={() => handlePublish(idea.id, false)}
                                    className="yak-button yak-button--secondary min-h-12 text-sm gap-1.5"
                                  >
                                    <CheckCircle2 size={16} aria-hidden />
                                    <span>Опубликовать</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy || purgeBusy}
                                    onClick={() => handleMerge(idea.id)}
                                    className="yak-button yak-button--ghost min-h-12 text-sm gap-1.5"
                                  >
                                    <GitMerge size={16} aria-hidden />
                                    <span>
                                      {isBusy && busyIdeaAction === "merge"
                                        ? t(lang, "modCardBusy")
                                        : "Объединить с дублем"}
                                    </span>
                                  </button>
                                </div>
                                <div
                                  aria-label={t(lang, "modDangerZoneLabel")}
                                  className="flex flex-wrap items-center gap-2 border-t border-yak-border pt-3 sm:ml-auto sm:border-t-0 sm:pt-0"
                                >
                                  <button
                                    type="button"
                                    disabled={isBusy || purgeBusy}
                                    onClick={() => handleReject(idea.id)}
                                    className={`yak-button min-h-12 text-sm gap-1.5 ${
                                      isRejectVerdict
                                        ? "border border-yak-danger bg-yak-danger text-white shadow-yak-1 hover:opacity-90"
                                        : "border border-yak-danger/40 bg-yak-danger-bg text-yak-danger hover:opacity-90"
                                    }`}
                                  >
                                    <ShieldAlert size={16} aria-hidden />
                                    <span>
                                      {isBusy && busyIdeaAction === "reject"
                                        ? t(lang, "modCardBusy")
                                        : "Отклонить с причиной"}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy || purgeBusy}
                                    onClick={() => void handleDeleteIdea(idea.id)}
                                    className={`yak-button min-h-12 text-sm gap-1.5 ${
                                      isRejectVerdict
                                        ? "border-2 border-yak-danger bg-yak-danger-bg text-yak-danger hover:opacity-90"
                                        : "border border-yak-danger/40 bg-yak-surface text-yak-danger hover:bg-yak-danger-bg"
                                    }`}
                                  >
                                    <Trash2 size={16} aria-hidden />
                                    <span>
                                      {isBusy && busyIdeaAction === "delete"
                                        ? t(lang, "modCardBusy")
                                        : t(lang, "modIdeaDeleteBtn")}
                                    </span>
                                  </button>
                                </div>
                              </div>
                            </article>
                          );
                        })
                      )}
                    </>
                  );
                })()}
              </section>
            )}

            {/* TAB 2: Surveys, Statuses, Official Reply, Before/After & Protected #1 */}
            {tab === "surveys" && (
              <section className="space-y-6">
                {activeProtocol && (
                  <ProtocolPrintView
                    protocol={activeProtocol}
                    onClose={() => setActiveProtocol(null)}
                  />
                )}

                <div
                  data-no-print={activeProtocol ? "true" : undefined}
                  className={`space-y-6 ${activeProtocol ? "print:hidden" : ""}`}
                >
                <div className="grid gap-6 lg:grid-cols-2">
                  {/* Create Survey */}
                  <div className="yak-card p-5 space-y-3">
                    <h2 className="text-lg font-bold text-yak-text">Создать новый опрос</h2>
                    <form onSubmit={handleCreateSurvey} className="space-y-3">
                      <div className="grid grid-cols-2 gap-2.5">
                        <select
                          className="yak-field text-sm"
                          value={newDistrict}
                          onChange={(e) => setNewDistrict(e.target.value)}
                        >
                          {districts.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.id}. {d.label}
                            </option>
                          ))}
                        </select>
                        <select
                          className="yak-field text-sm"
                          value={newCategory}
                          onChange={(e) => setNewCategory(e.target.value)}
                        >
                          {CATEGORIES.map((c) => (
                            <option key={c.code} value={c.code}>
                              {c.ru}
                            </option>
                          ))}
                        </select>
                      </div>
                      <input
                        type="text"
                        required
                        className="yak-field text-sm"
                        value={newQ}
                        onChange={(e) => setNewQ(e.target.value)}
                        placeholder="Вопрос голосования (RU)"
                      />
                      <input
                        type="text"
                        className="yak-field text-sm"
                        value={newQSah}
                        onChange={(e) => setNewQSah(e.target.value)}
                        placeholder="Вопрос голосования (Саха тыла, опционально)"
                      />
                      <textarea
                        rows={2}
                        className="yak-field text-sm"
                        value={newDesc}
                        onChange={(e) => setNewDesc(e.target.value)}
                        placeholder="Описание опроса"
                      />
                      <textarea
                        rows={3}
                        required
                        className="yak-field text-sm"
                        value={newOptions}
                        onChange={(e) => setNewOptions(e.target.value)}
                        placeholder="Варианты ответа (по одному в строке)"
                      />
                      <button
                        type="submit"
                        className="yak-button w-full bg-yak-primary text-white text-sm"
                      >
                        Создать опрос
                      </button>
                    </form>
                  </div>

                  {/* Official Reply to Idea */}
                  <div className="yak-card p-5 space-y-3">
                    <h2 className="text-lg font-bold text-yak-text">
                      Официальный ответ ОА г. Якутска
                    </h2>
                    <form onSubmit={handleOfficialReply} className="space-y-3">
                      <select
                        className="yak-field text-sm"
                        value={replyIdeaId}
                        onChange={(e) => setReplyIdeaId(e.target.value)}
                      >
                        {publishedIdeas.map((i) => (
                          <option key={i.id} value={i.id}>
                            #{i.id} — {i.title}
                          </option>
                        ))}
                      </select>
                      <textarea
                        rows={3}
                        required
                        className="yak-field text-sm"
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder="Официальный ответ ОА г. Якутска (RU)..."
                      />
                      <textarea
                        rows={2}
                        className="yak-field text-sm"
                        value={replyTextSah}
                        onChange={(e) => setReplyTextSah(e.target.value)}
                        placeholder="Официальнай хоруй (Саха тыла, опционально)..."
                      />
                      <button
                        type="submit"
                        className="yak-button w-full bg-yak-success text-white text-sm"
                      >
                        Опубликовать официальный ответ
                      </button>
                    </form>
                  </div>
                </div>

                {/* Surveys list with Protected #1 */}
                <div className="space-y-4">
                  {surveys.map((s) => {
                    const edit = surveyEdits[s.id] || {
                      impl: "planned" as const,
                      decision: "",
                      decisionSah: "",
                      beforeUrl: "",
                      afterUrl: "",
                    };
                    return (
                      <article
                        key={s.id}
                        className={`yak-card p-5 space-y-3 ${
                          s.is_protected ? "border-2 border-yak-primary bg-yak-primary-50" : ""
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-base text-yak-text">
                              Опрос #{s.id}: {s.question}
                            </span>
                            {s.is_protected && (
                              <span className="yak-badge bg-yak-primary text-white">
                                <Lock size={12} aria-hidden />
                                {t(lang, "pinnedProtected")}
                              </span>
                            )}
                            {s.implementation_status && <StatusBadge status={s.implementation_status} />}
                          </div>
                          <span className="text-xs font-semibold text-yak-text-2">
                            {t(lang, s.status === "active" ? "activeVoting" : "closedVoting")} · {tf(lang, "surveyTotalVotes", { n: s.total_votes })}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <label className="block space-y-1">
                            <span className="text-xs font-semibold">Статус реализации</span>
                            <select
                              className="yak-field text-sm"
                              value={edit.impl}
                              onChange={(e) =>
                                setSurveyEdits({
                                  ...surveyEdits,
                                  [s.id]: {
                                    ...edit,
                                    impl: e.target.value as
                                      | "planned"
                                      | "in_progress"
                                      | "completed",
                                  },
                                })
                              }
                            >
                              <option value="planned">{implLabel(lang, "planned")}</option>
                              <option value="in_progress">{implLabel(lang, "in_progress")}</option>
                              <option value="completed">{implLabel(lang, "completed")}</option>
                            </select>
                          </label>

                          <label className="block space-y-1">
                            <span className="text-xs font-semibold">URL фото «Было»</span>
                            <input
                              type="text"
                              className="yak-field text-sm"
                              value={edit.beforeUrl}
                              onChange={(e) =>
                                setSurveyEdits({
                                  ...surveyEdits,
                                  [s.id]: { ...edit, beforeUrl: e.target.value },
                                })
                              }
                              placeholder="/images/gallery-longevity.jpg"
                            />
                          </label>

                          <label className="block space-y-1">
                            <span className="text-xs font-semibold">URL фото «Стало»</span>
                            <input
                              type="text"
                              className="yak-field text-sm"
                              value={edit.afterUrl}
                              onChange={(e) =>
                                setSurveyEdits({
                                  ...surveyEdits,
                                  [s.id]: { ...edit, afterUrl: e.target.value },
                                })
                              }
                              placeholder="/images/hero-dream-city.jpg"
                            />
                          </label>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <textarea
                            rows={2}
                            className="yak-field text-sm"
                            value={edit.decision}
                            onChange={(e) =>
                              setSurveyEdits({
                                ...surveyEdits,
                                [s.id]: { ...edit, decision: e.target.value },
                              })
                            }
                            placeholder="Текст официального решения (RU)"
                          />
                          <textarea
                            rows={2}
                            className="yak-field text-sm"
                            value={edit.decisionSah}
                            onChange={(e) =>
                              setSurveyEdits({
                                ...surveyEdits,
                                [s.id]: { ...edit, decisionSah: e.target.value },
                              })
                            }
                            placeholder="Официальнай быһаарыы тиэкиһэ (Саха тыла)"
                          />
                        </div>

                        <div className="flex flex-col gap-3 border-t border-yak-border pt-3 sm:flex-row sm:flex-wrap sm:items-center">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => handleSaveSurvey(s.id)}
                              className="yak-button yak-button--primary min-h-12 text-sm"
                            >
                              Сохранить статус и решение
                            </button>
                            <button
                              type="button"
                              disabled={protocolBusyId === s.id}
                              onClick={() => void handleDownloadXlsx(s.id)}
                              className="yak-button yak-button--secondary min-h-12 text-sm gap-1.5"
                            >
                              <Download size={15} aria-hidden />
                              <span>
                                {protocolBusyId === s.id
                                  ? t(lang, "modProtocolLoading")
                                  : t(lang, "modProtocolXlsxBtn")}
                              </span>
                            </button>
                            <button
                              type="button"
                              disabled={protocolBusyId === s.id}
                              onClick={() => void handleOpenProtocolPrint(s.id)}
                              className="yak-button yak-button--ghost min-h-12 text-sm gap-1.5"
                            >
                              <Printer size={15} aria-hidden />
                              <span>{t(lang, "modProtocolPrintBtn")}</span>
                            </button>
                          </div>
                          <div
                            aria-label={t(lang, "modDangerZoneLabel")}
                            className="flex flex-wrap items-center gap-2.5 border-t border-yak-border pt-3 sm:ml-auto sm:border-t-0 sm:pt-0"
                          >
                            {s.status === "active" ? (
                              <button
                                type="button"
                                onClick={() => handleSaveSurvey(s.id, "closed")}
                                className="yak-button min-h-12 border border-yak-warning/40 bg-yak-warning-bg text-yak-warning text-sm gap-1.5"
                              >
                                {s.is_protected && <Lock size={14} aria-hidden />}
                                <span>Закрыть опрос</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleSaveSurvey(s.id, "active")}
                                className="yak-button min-h-12 border border-yak-success/40 bg-yak-success-bg text-yak-success text-sm"
                              >
                                Открыть снова
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeleteSurvey(s.id)}
                              className="yak-button min-h-12 border border-yak-danger/40 bg-yak-danger-bg text-yak-danger text-sm gap-1.5"
                            >
                              {s.is_protected ? <Lock size={14} aria-hidden /> : <Trash2 size={14} aria-hidden />}
                              <span>Удалить</span>
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
                </div>
              </section>
            )}

            {/* TAB 3: Flagged Comments (ruBERT) */}
            {tab === "comments" && (
              <section className="space-y-3">
                {pendingComments.length === 0 ? (
                  <div className="yak-card p-8 text-center text-sm text-yak-text-2">
                    {t(lang, "modCommentsEmpty")}
                  </div>
                ) : (
                  pendingComments.map((c) => (
                    <article
                      key={c.id}
                      className="yak-card p-5 border-yak-warning/40 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-yak-text-2">
                        <span className="tabular-nums">
                          <strong className="text-yak-text">{c.author_name}</strong> · Инициатива #{c.idea_id} ·{" "}
                          {formatYakutskDate(c.created_at)}
                        </span>
                        <span className="yak-badge bg-yak-danger-bg text-yak-danger font-bold tabular-nums">
                          <ShieldAlert size={13} aria-hidden className="shrink-0" />
                          <span>{tf(lang, "modCheckToneScore", { n: Math.round(c.toxicity_score * 100) })}</span>
                        </span>
                      </div>
                      <p className="text-sm font-medium text-yak-text break-words">{c.body}</p>
                      {c.moderation_reason && (
                        <div className="flex items-start gap-2 p-2.5 rounded-lg bg-yak-warning-bg border border-yak-warning/40 text-xs text-yak-warning">
                          <AlertTriangle size={14} aria-hidden className="mt-0.5 shrink-0" />
                          <span>
                            <strong>Причина фильтра:</strong> {c.moderation_reason}
                          </span>
                        </div>
                      )}
                      <div className="flex flex-wrap gap-2.5 pt-1">
                        <button
                          type="button"
                          onClick={() => handleCommentAction(c.id, "publish")}
                          className="yak-button yak-button--secondary min-h-12 text-sm gap-1.5"
                        >
                          <CheckCircle2 size={16} aria-hidden />
                          <span>Одобрить (опубликовать)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCommentAction(c.id, "hide")}
                          className="yak-button min-h-12 border border-yak-danger/40 bg-yak-danger-bg text-yak-danger text-sm gap-1.5"
                        >
                          <ShieldAlert size={16} aria-hidden />
                          <span>Скрыть</span>
                        </button>
                      </div>
                    </article>
                  ))
                )}
              </section>
            )}

            {/* TAB 4: Audit & Anti-Fraud */}
            {tab === "audit" && (
              <section className="space-y-5">
                <div className="yak-card flex flex-wrap items-center justify-between gap-3">
                  <label className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                    <span>{t(lang, "modAuditSurvey")}</span>
                    <select
                      className="yak-field max-w-md text-sm"
                      value={auditSurveyId}
                      onChange={(e) => {
                        const nextId = Number(e.target.value);
                        setAuditSurveyId(nextId);
                        void loadAudit(nextId, auditQuery);
                      }}
                    >
                      {surveys.map((s) => (
                        <option key={s.id} value={s.id}>
                          #{s.id} — {s.question.slice(0, 65)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    onClick={() => void loadAudit(auditSurveyId, auditQuery)}
                    className="yak-button border border-yak-primary text-yak-primary text-sm gap-1.5"
                  >
                    <RefreshCw size={15} />
                    <span>Обновить аудит</span>
                  </button>
                </div>

                {/* Search and trace by receipt code */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleTraceReceipt();
                  }}
                  className="yak-card space-y-3 p-4"
                >
                  <label
                    htmlFor="mod-audit-receipt-search"
                    className="flex items-center gap-2 text-sm font-bold text-yak-text"
                  >
                    <Receipt size={17} aria-hidden className="text-yak-primary" />
                    <span>{t(lang, "modAuditSearchLabel")}</span>
                  </label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <div className="relative flex-1">
                      <Search
                        size={18}
                        aria-hidden
                        className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-yak-text-2"
                      />
                      <input
                        id="mod-audit-receipt-search"
                        type="search"
                        value={auditQuery}
                        onChange={(e) => setAuditQuery(e.target.value)}
                        placeholder={t(lang, "modAuditSearchPlaceholder")}
                        className="yak-field pl-11 font-mono text-sm"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={traceBusy}
                      className="yak-button yak-button--primary min-h-12 shrink-0 text-sm"
                    >
                      {t(lang, "modAuditFindReceiptBtn")}
                    </button>
                    {(auditQuery || receiptTrace || receiptNotFound) && (
                      <button
                        type="button"
                        onClick={() => {
                          setAuditQuery("");
                          setReceiptTrace(null);
                          setReceiptNotFound(false);
                          void loadAudit(auditSurveyId);
                        }}
                        className="yak-button yak-button--ghost min-h-12 shrink-0 text-sm"
                      >
                        {t(lang, "modAuditClearSearch")}
                      </button>
                    )}
                  </div>
                </form>

                {receiptNotFound && (
                  <div
                    role="status"
                    className="yak-card border-yak-warning/40 bg-yak-warning-bg p-4 text-sm font-semibold text-yak-warning"
                  >
                    {t(lang, "modAuditReceiptNotFound")}
                  </div>
                )}

                {receiptTrace && (
                  <article className="yak-card space-y-4 border-2 border-yak-primary p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="flex items-center gap-2 text-lg font-bold text-yak-text">
                        <Receipt size={20} aria-hidden className="text-yak-primary" />
                        <span>{t(lang, "modAuditTraceTitle")}</span>
                      </h2>
                      <span className="yak-badge bg-yak-primary text-white font-mono">
                        {receiptTrace.receipt_code}
                      </span>
                    </div>

                    <p className="text-base font-semibold text-yak-text break-words">
                      #{receiptTrace.survey_id} · {receiptTrace.survey_question}
                    </p>

                    <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                      <div className="rounded-lg border border-yak-border bg-yak-bg p-3">
                        <p className="text-xs text-yak-text-2">{t(lang, "receiptTimeLabel")}</p>
                        <p className="font-semibold text-yak-text">
                          {formatYakutskDate(receiptTrace.voted_at)}
                        </p>
                      </div>
                      <div className="rounded-lg border border-yak-border bg-yak-bg p-3">
                        <p className="text-xs text-yak-text-2">{t(lang, "ratingColAuth")}</p>
                        <p className="font-semibold text-yak-text">
                          {t(lang, receiptTrace.auth_method === "esia" ? "authEsia" : "authPhone")}
                        </p>
                      </div>
                      <div className="rounded-lg border border-yak-border bg-yak-bg p-3">
                        <p className="text-xs text-yak-text-2">{t(lang, "modAuditDistrictCol")}</p>
                        <p className="font-semibold text-yak-text">
                          {receiptTrace.district_label
                            ? pickLang(lang, receiptTrace.district_label, receiptTrace.district_label_sah)
                            : t(lang, "receiptDistrictUnspecified")}
                        </p>
                      </div>
                      <div className="rounded-lg border border-yak-border bg-yak-bg p-3">
                        <p className="text-xs text-yak-text-2">{t(lang, "loginPhone")}</p>
                        <p className="font-mono font-semibold text-yak-text">
                          {receiptTrace.masked_phone}
                          {receiptTrace.masked_esia_oid ? ` · ${receiptTrace.masked_esia_oid}` : ""}
                        </p>
                      </div>
                    </div>

                    <div className="rounded-lg border border-yak-success/40 bg-yak-success-bg p-3 text-sm font-semibold text-yak-success">
                      {t(lang, "modAuditTraceSecrecy")}
                    </div>

                    <div className="space-y-2">
                      <h3 className="text-sm font-bold text-yak-text">
                        {t(lang, "modAuditTraceRelated")} ({receiptTrace.related_attempts.length})
                      </h3>
                      {receiptTrace.related_attempts.length === 0 ? (
                        <p className="text-sm text-yak-text-2">
                          {t(lang, "modAuditTraceNoRelated")}
                        </p>
                      ) : (
                        <ul className="space-y-2">
                          {receiptTrace.related_attempts.map((a) => (
                            <li
                              key={a.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-yak-danger/40 bg-yak-danger-bg p-2.5 text-xs text-yak-danger"
                            >
                              <span className="font-mono font-bold">
                                #{a.id} · {a.masked_phone}
                                {a.masked_esia_oid ? ` · ${a.masked_esia_oid}` : ""} · {a.reason}
                              </span>
                              <span>{formatYakutskDate(a.created_at)}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </article>
                )}

                {audit && (
                  <>
                    {/* 3 KPI counters */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="yak-card text-center p-5">
                        <div className="text-3xl font-extrabold tabular-nums text-yak-primary">
                          {audit.total_votes}
                        </div>
                        <div className="text-xs font-semibold text-yak-text-2 mt-1">
                          {t(lang, "modAuditTotal")}
                        </div>
                      </div>
                      <div className="yak-card text-center p-5">
                        <div className="text-3xl font-extrabold tabular-nums text-yak-success">
                          {audit.unique_in_db}
                        </div>
                        <div className="text-xs font-semibold text-yak-text-2 mt-1">
                          {t(lang, "modAuditUnique")}
                        </div>
                      </div>
                      <div className="yak-card text-center p-5 border-yak-danger/40 bg-yak-danger-bg">
                        <div className="text-3xl font-extrabold tabular-nums text-yak-danger">
                          {audit.blocked_attempts}
                        </div>
                        <div className="text-xs font-semibold text-yak-danger mt-1">
                          {t(lang, "modAuditBlocked")}
                        </div>
                      </div>
                    </div>

                    {/* Accepted votes table */}
                    <div className="yak-card min-w-0 space-y-3 p-4 sm:p-5">
                      <h2 className="font-bold text-base text-yak-text tabular-nums">
                        Принятые голоса по опросу #{audit.survey_id}
                      </h2>
                      {audit.votes.length === 0 ? (
                        <p className="text-sm text-yak-text-2">Голосов пока нет.</p>
                      ) : (
                        <div className="overflow-x-auto rounded-xl border border-yak-border bg-yak-surface">
                          <table className="w-full min-w-[760px] text-xs sm:text-sm text-left">
                            <thead className="bg-yak-surface-soft text-yak-text-2 text-xs font-semibold uppercase tracking-wide">
                              <tr className="border-b border-yak-border">
                                <th className="px-4 py-3">ID</th>
                                <th className="px-4 py-3">{t(lang, "modAuditReceiptCol")}</th>
                                <th className="px-4 py-3">Телефон (маска)</th>
                                <th className="px-4 py-3">{t(lang, "modAuditEsia")}</th>
                                <th className="px-4 py-3">Метод</th>
                                <th className="px-4 py-3">{t(lang, "modAuditDistrictCol")}</th>
                                <th className="px-4 py-3">Выбор</th>
                                <th className="px-4 py-3">Время (ЯКТ)</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-yak-border">
                              {audit.votes.map((v) => (
                                <tr key={v.id} className="hover:bg-yak-surface-soft/50">
                                  <td className="px-4 py-3 tabular-nums text-yak-text-2">#{v.id}</td>
                                  <td className="px-4 py-3 font-mono tabular-nums whitespace-nowrap">
                                    {v.receipt_code ? (
                                      <button
                                        type="button"
                                        onClick={() => void handleTraceReceipt(v.receipt_code)}
                                        className="font-bold text-yak-primary underline hover:opacity-80"
                                      >
                                        {v.receipt_code}
                                      </button>
                                    ) : (
                                      "—"
                                    )}
                                  </td>
                                  <td className="px-4 py-3 font-mono tabular-nums whitespace-nowrap">
                                    {v.masked_phone}
                                  </td>
                                  <td className="px-4 py-3 font-mono text-xs tabular-nums whitespace-nowrap">
                                    {v.masked_esia_oid || "—"}
                                  </td>
                                  <td className="px-4 py-3 whitespace-nowrap">
                                    <span
                                      className={`yak-badge text-xs ${
                                        v.auth_method === "esia" || v.masked_esia_oid
                                          ? "bg-yak-success-bg text-yak-success"
                                          : "bg-yak-surface-soft text-yak-text"
                                      }`}
                                    >
                                      {v.auth_method === "esia" || v.masked_esia_oid ? (
                                        <CheckCircle2 size={12} aria-hidden className="shrink-0" />
                                      ) : null}
                                      <span>
                                        {t(
                                          lang,
                                          v.auth_method === "esia" || v.masked_esia_oid ? "authEsia" : "authPhone"
                                        )}
                                      </span>
                                    </span>
                                  </td>
                                  <td className="px-4 py-3 text-xs text-yak-text-2">
                                    {v.district_label
                                      ? pickLang(lang, v.district_label, v.district_label_sah)
                                      : t(lang, "receiptDistrictUnspecified")}
                                  </td>
                                  <td className="px-4 py-3 font-medium text-yak-text">{v.option_text}</td>
                                  <td className="px-4 py-3 text-xs tabular-nums text-yak-text-2 whitespace-nowrap">
                                    {formatYakutskDate(v.created_at)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>

                    {/* Blocked duplicate attempts table */}
                    <div className="yak-card min-w-0 space-y-3 border-yak-danger/40 p-4 sm:p-5">
                      <h2 className="font-bold text-base text-yak-danger flex items-center gap-2">
                        <ShieldAlert size={18} aria-hidden className="shrink-0" />
                        <span>Журнал отклонённых попыток повторного голосования</span>
                      </h2>
                      {audit.attempts.length === 0 ? (
                        <p className="text-sm text-yak-text-2">
                          Попыток накрутки по этому опросу не зафиксировано.
                        </p>
                      ) : (
                        <div className="overflow-x-auto rounded-xl border border-yak-border bg-yak-surface">
                          <table className="w-full min-w-[640px] text-xs sm:text-sm text-left">
                            <thead className="bg-yak-surface-soft text-yak-text-2 text-xs font-semibold uppercase tracking-wide">
                              <tr className="border-b border-yak-border">
                                <th className="px-4 py-3">ID</th>
                                <th className="px-4 py-3">Телефон (маска)</th>
                                <th className="px-4 py-3">{t(lang, "modAuditEsia")}</th>
                                <th className="px-4 py-3">Причина блокировки</th>
                                <th className="px-4 py-3">Время (ЯКТ)</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-yak-border">
                              {audit.attempts.map((a) => (
                                <tr key={a.id} className="hover:bg-yak-surface-soft/50">
                                  <td className="px-4 py-3 tabular-nums text-yak-text-2">#{a.id}</td>
                                  <td className="px-4 py-3 font-mono tabular-nums whitespace-nowrap">
                                    {a.masked_phone}
                                  </td>
                                  <td className="px-4 py-3 font-mono text-xs tabular-nums whitespace-nowrap">
                                    {a.masked_esia_oid || "—"}
                                  </td>
                                  <td className="px-4 py-3">
                                    <span className="yak-badge bg-yak-danger-bg text-yak-danger font-mono text-xs font-bold">
                                      <AlertTriangle size={12} aria-hidden className="shrink-0" />
                                      <span>{a.reason}</span>
                                    </span>
                                  </td>
                                  <td className="px-4 py-3 text-xs tabular-nums text-yak-text-2 whitespace-nowrap">
                                    {formatYakutskDate(a.created_at)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </section>
            )}

            {/* TAB 5: Users management (search, filter, block/unblock with self/mod protection) */}
            {tab === "users" && (
              <section className="space-y-4">
                <div className="yak-card grid grid-cols-1 gap-3 p-4 sm:grid-cols-3">
                  <div className="relative">
                    <Search
                      size={18}
                      aria-hidden
                      className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-yak-text-2"
                    />
                    <input
                      type="search"
                      value={userQuery}
                      onChange={(e) => setUserQuery(e.target.value)}
                      placeholder={t(lang, "modUsersSearchPlaceholder")}
                      aria-label={t(lang, "modUsersSearchPlaceholder")}
                      className="yak-field pl-11 text-sm"
                    />
                  </div>

                  <select
                    aria-label={t(lang, "filterStatus")}
                    className="yak-field text-sm"
                    value={userStatusFilter}
                    onChange={(e) =>
                      setUserStatusFilter(e.target.value as "all" | "active" | "blocked")
                    }
                  >
                    <option value="all">{t(lang, "modUsersStatusAll")}</option>
                    <option value="active">{t(lang, "modUsersStatusActive")}</option>
                    <option value="blocked">{t(lang, "modUsersStatusBlocked")}</option>
                  </select>

                  <select
                    aria-label={t(lang, "modUsersRoleAll")}
                    className="yak-field text-sm"
                    value={userRoleFilter}
                    onChange={(e) =>
                      setUserRoleFilter(e.target.value as "all" | "resident" | "moderator")
                    }
                  >
                    <option value="all">{t(lang, "modUsersRoleAll")}</option>
                    <option value="resident">{t(lang, "modUsersRoleResident")}</option>
                    <option value="moderator">{t(lang, "modUsersRoleModerator")}</option>
                  </select>
                </div>

                {modUsers.length === 0 ? (
                  <div className="yak-card space-y-3 p-8 text-center">
                    <p className="text-sm text-yak-text-2">{t(lang, "modUsersEmpty")}</p>
                    {(userQuery || userStatusFilter !== "all" || userRoleFilter !== "all") && (
                      <button
                        type="button"
                        onClick={() => {
                          setUserQuery("");
                          setUserStatusFilter("all");
                          setUserRoleFilter("all");
                        }}
                        className="yak-button yak-button--secondary text-sm"
                      >
                        {t(lang, "resetFilters")}
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="min-w-0 overflow-x-auto rounded-xl border border-yak-border bg-yak-surface shadow-yak-1">
                    <table className="w-full min-w-[880px] text-left text-xs sm:text-sm">
                      <thead className="bg-yak-surface-soft text-yak-text-2 text-xs font-semibold uppercase tracking-wide">
                        <tr className="border-b border-yak-border">
                          <th className="px-4 py-3">{t(lang, "ratingColResident")}</th>
                          <th className="px-4 py-3">{t(lang, "filterStatus")}</th>
                          <th className="px-4 py-3">Активность</th>
                          <th className="px-4 py-3">Управление</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-yak-border">
                        {modUsers.map((u) => {
                          const isSelf = u.id === user?.id;
                          const isProtected = isSelf || u.is_moderator;
                          return (
                            <tr key={u.id} className="align-top hover:bg-yak-surface-soft/50">
                              <td className="px-4 py-3 space-y-1">
                                <div className="font-bold text-yak-text break-words">
                                  <span className="tabular-nums text-yak-text-2">#{u.id}</span> · {u.full_name}
                                </div>
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-yak-text-2">
                                  <span className="font-mono tabular-nums">{u.masked_phone}</span>
                                  <span>
                                    {t(lang, u.auth_method === "esia" ? "authEsia" : "authPhone")}
                                    {u.masked_esia_oid ? ` (${u.masked_esia_oid})` : ""}
                                  </span>
                                  <span className="tabular-nums">{formatYakutskDate(u.created_at)}</span>
                                </div>
                              </td>

                              <td className="px-4 py-3 space-y-1.5 whitespace-nowrap">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`yak-badge text-xs ${
                                      u.is_moderator
                                        ? "bg-yak-primary-50 text-yak-primary-dark"
                                        : "bg-yak-surface-soft text-yak-text-2"
                                    }`}
                                  >
                                    {t(lang, u.is_moderator ? "modUserRoleMod" : "modUserRoleResident")}
                                  </span>
                                  <span
                                    className={`yak-badge text-xs ${
                                      u.is_blocked
                                        ? "bg-yak-danger-bg text-yak-danger"
                                        : "bg-yak-success-bg text-yak-success"
                                    }`}
                                  >
                                    {u.is_blocked ? (
                                      <ShieldAlert size={12} aria-hidden className="shrink-0" />
                                    ) : (
                                      <CheckCircle2 size={12} aria-hidden className="shrink-0" />
                                    )}
                                    <span>{t(lang, u.is_blocked ? "modUserBlocked" : "modUserActive")}</span>
                                  </span>
                                </div>
                                {u.is_blocked && u.blocked_reason && (
                                  <div className="max-w-xs whitespace-normal rounded-lg border border-yak-danger/40 bg-yak-danger-bg px-2.5 py-1.5 text-xs text-yak-danger break-words">
                                    <strong>{t(lang, "modUserReasonLabel")}:</strong> {u.blocked_reason}
                                  </div>
                                )}
                              </td>

                              <td className="px-4 py-3 whitespace-nowrap">
                                <div className="flex flex-col gap-0.5 text-xs tabular-nums text-yak-text-2">
                                  <span className="font-semibold text-yak-text">
                                    {u.points} {t(lang, "pointsUnit")}
                                  </span>
                                  <span>{tf(lang, "modUserIdeasCount", { n: u.ideas_count })}</span>
                                  <span>{tf(lang, "modUserVotesCount", { n: u.votes_count })}</span>
                                </div>
                              </td>

                              <td className="px-4 py-3">
                                {isProtected ? (
                                  <span className="inline-flex min-h-12 items-center gap-1.5 text-xs font-medium text-yak-text-2">
                                    <Lock size={15} aria-hidden className="shrink-0" />
                                    <span>{t(lang, isSelf ? "modUserProtectedSelf" : "modUserProtectedMod")}</span>
                                  </span>
                                ) : u.is_blocked ? (
                                  <button
                                    type="button"
                                    disabled={userBusyId === u.id}
                                    onClick={() => handleToggleUserBlock(u, false)}
                                    className="yak-button yak-button--secondary min-h-12 text-xs sm:text-sm gap-1.5"
                                  >
                                    <UserCheck size={16} aria-hidden />
                                    <span>{t(lang, "modUserUnblockBtn")}</span>
                                  </button>
                                ) : (
                                  <div className="flex flex-wrap items-center gap-2">
                                    <input
                                      type="text"
                                      maxLength={300}
                                      className="yak-field min-w-[180px] flex-1 text-xs sm:text-sm"
                                      value={blockReasons[u.id] || ""}
                                      onChange={(e) =>
                                        setBlockReasons({ ...blockReasons, [u.id]: e.target.value })
                                      }
                                      placeholder={t(lang, "modUserReasonPlaceholder")}
                                      aria-label={t(lang, "modUserReasonPlaceholder")}
                                    />
                                    <button
                                      type="button"
                                      disabled={userBusyId === u.id}
                                      onClick={() => handleToggleUserBlock(u, true)}
                                      className="yak-button min-h-12 shrink-0 border border-yak-danger/40 bg-yak-danger-bg text-yak-danger text-xs sm:text-sm gap-1.5 hover:opacity-90"
                                    >
                                      <UserX size={16} aria-hidden />
                                      <span>{t(lang, "modUserBlockBtn")}</span>
                                    </button>
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {/* TAB 6: Citywide Analytics & 3-Layer Moderation Funnel */}
            {tab === "analytics" && !analytics && (
              <div className="space-y-4">
                <div className="yak-skeleton h-28" />
                <div className="yak-skeleton h-64" />
              </div>
            )}
            {tab === "analytics" && analytics && (
              <section className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-xl font-bold text-yak-text">{t(lang, "modAnalyticsTitle")}</h2>
                  {aiSettings && (
                    <span
                      className={`yak-badge ${
                        aiSettings.local_only
                          ? "bg-yak-success-bg text-yak-success"
                          : "bg-yak-warning-bg text-yak-warning"
                      }`}
                    >
                      <Cpu size={14} aria-hidden />
                      <span>
                        {t(
                          lang,
                          aiSettings.local_only ? "modAiModeLocalOnly" : "modAiModeExternal"
                        )}
                      </span>
                    </span>
                  )}
                </div>

                {/* 4 KPI cards */}
                <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                  <div className="yak-card p-5 text-center">
                    <div className="text-3xl font-extrabold tabular-nums text-yak-primary">
                      {analytics.total_ideas}
                    </div>
                    <div className="mt-1 text-xs font-semibold text-yak-text-2">
                      {t(lang, "modAnalyticsTotalIdeas")}
                    </div>
                  </div>
                  <div className="yak-card p-5 text-center">
                    <div className="text-3xl font-extrabold tabular-nums text-yak-success">
                      {analytics.total_votes}
                    </div>
                    <div className="mt-1 text-xs font-semibold text-yak-text-2">
                      {t(lang, "modAnalyticsTotalVotes")}
                    </div>
                  </div>
                  <div className="yak-card p-5 text-center">
                    <div className="text-3xl font-extrabold tabular-nums text-yak-text">
                      {analytics.total_surveys}
                    </div>
                    <div className="mt-1 text-xs font-semibold text-yak-text-2">
                      {t(lang, "modAnalyticsTotalSurveys")}
                    </div>
                  </div>
                  <div className="yak-card border-yak-danger/40 bg-yak-danger-bg p-5 text-center">
                    <div className="text-3xl font-extrabold tabular-nums text-yak-danger">
                      {analytics.total_blocked_attempts}
                    </div>
                    <div className="mt-1 text-xs font-semibold text-yak-danger">
                      {t(lang, "modAnalyticsBlocked")}
                    </div>
                  </div>
                </div>

                {/* 8 categories + 3-layer moderation funnel */}
                <div className="grid gap-6 lg:grid-cols-2">
                  <div className="yak-card space-y-4 p-5">
                    <h3 className="text-lg font-bold text-yak-text">
                      {t(lang, "modAnalyticsByCategory")}
                    </h3>
                    <div className="space-y-3">
                      {(() => {
                        const maxCat = Math.max(
                          1,
                          ...analytics.by_category.map((c) => c.ideas_count)
                        );
                        return analytics.by_category.map((row) => (
                          <div key={row.code} className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-sm">
                              <span className="font-semibold text-yak-text">
                                {pickLang(lang, row.label_ru, row.label_sah)}
                              </span>
                              <span className="font-bold text-yak-primary">{row.ideas_count}</span>
                            </div>
                            <div className="yak-bar" aria-hidden>
                              <div
                                className="yak-bar-fill"
                                style={{ width: `${Math.round((row.ideas_count / maxCat) * 100)}%` }}
                              />
                            </div>
                          </div>
                        ));
                      })()}
                    </div>
                  </div>

                  <div className="yak-card space-y-4 p-5">
                    <h3 className="text-lg font-bold text-yak-text">
                      {t(lang, "modAnalyticsFunnelTitle")}
                    </h3>
                    {(() => {
                      const f = analytics.moderation_funnel;
                      const maxF = Math.max(1, analytics.total_ideas);
                      const rows = [
                        { label: t(lang, "modFunnelClean"), count: f.clean_approved },
                        { label: t(lang, "modFunnelLocalFlagged"), count: f.flagged_by_local_ai },
                        { label: t(lang, "modFunnelToxicity"), count: f.flagged_toxicity },
                        { label: t(lang, "modFunnelNsfw"), count: f.flagged_nsfw },
                        { label: t(lang, "modFunnelDuplicates"), count: f.flagged_duplicates },
                        { label: t(lang, "modFunnelRules"), count: f.flagged_rules },
                        { label: t(lang, "modFunnelRejected"), count: f.rejected_by_moderator },
                        { label: t(lang, "modFunnelMerged"), count: f.merged_by_moderator },
                        { label: t(lang, "modFunnelPending"), count: f.pending_moderation },
                      ];
                      return (
                        <div className="space-y-2.5">
                          {rows.map((item) => (
                            <div key={item.label} className="space-y-1">
                              <div className="flex items-center justify-between gap-2 text-sm">
                                <span className="text-yak-text">{item.label}</span>
                                <span className="font-bold text-yak-primary">{item.count}</span>
                              </div>
                              <div className="yak-bar" aria-hidden>
                                <div
                                  className="yak-bar-fill"
                                  style={{ width: `${Math.min(100, Math.round((item.count / maxF) * 100))}%` }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                  </div>
                </div>

                {/* 15 districts breakdown */}
                <div className="yak-card space-y-4 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-lg font-bold text-yak-text">
                      {t(lang, "modAnalyticsByDistrict")}
                    </h3>
                    <span className="yak-chip">
                      {tf(lang, "modAnalyticsUnspecifiedVotes", {
                        n: analytics.unspecified_district_votes,
                      })}
                    </span>
                  </div>
                  {(() => {
                    const maxVal = Math.max(
                      1,
                      ...analytics.by_district.map((d) => Math.max(d.ideas_count, d.votes_count))
                    );
                    return (
                      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                        {analytics.by_district.map((d) => (
                          <div
                            key={d.district_id}
                            className="space-y-2 rounded-xl border border-yak-border bg-yak-bg p-3"
                          >
                            <p className="text-sm font-bold text-yak-text break-words">
                              {d.district_id}. {pickLang(lang, d.label, d.label_sah)}
                            </p>
                            <div className="space-y-1">
                              <div className="flex justify-between text-xs text-yak-text-2">
                                <span>{t(lang, "modAnalyticsDistrictIdeas")}</span>
                                <strong className="text-yak-text">{d.ideas_count}</strong>
                              </div>
                              <div className="yak-bar" aria-hidden>
                                <div
                                  className="yak-bar-fill"
                                  style={{ width: `${Math.round((d.ideas_count / maxVal) * 100)}%` }}
                                />
                              </div>
                            </div>
                            <div className="space-y-1">
                              <div className="flex justify-between text-xs text-yak-text-2">
                                <span>{t(lang, "modAnalyticsDistrictVotes")}</span>
                                <strong className="text-yak-text">{d.votes_count}</strong>
                              </div>
                              <div className="yak-bar" aria-hidden>
                                <div
                                  className="yak-bar-fill"
                                  style={{ width: `${Math.round((d.votes_count / maxVal) * 100)}%` }}
                                />
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              </section>
            )}
          </>
        )}
      </div>
      <Dialog
        open={Boolean(lightboxPhoto)}
        onOpenChange={(open) => {
          if (!open) setLightboxPhoto(null);
        }}
      >
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto border border-yak-border bg-yak-surface p-4 sm:p-6">
          <DialogHeader className="pr-8">
            <DialogTitle className="text-base font-bold text-yak-text break-words">
              {lightboxPhoto?.alt}
            </DialogTitle>
          </DialogHeader>
          {lightboxPhoto && (
            <div className="space-y-3">
              <img
                src={lightboxPhoto.url}
                alt={lightboxPhoto.alt}
                className="max-h-[70vh] w-full rounded-xl bg-yak-surface-soft object-contain"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setLightboxPhoto(null)}
                  className="yak-button yak-button--secondary min-h-12 text-sm"
                >
                  {t(lang, "modPhotoLightboxClose")}
                </button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
