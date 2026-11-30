"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  GitMerge,
  Lock,
  MessageSquareWarning,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Vote,
} from "lucide-react";
import { PageShell } from "@/components/PageShell";
import {
  ApiError,
  createSurvey,
  deleteSurvey,
  fetchDistricts,
  fetchIdeas,
  fetchPendingComments,
  fetchPendingIdeas,
  fetchSurveyAudit,
  fetchSurveys,
  mediaUrl,
  mergeIdea,
  moderateComment,
  moderatorLogin,
  postOfficialReply,
  publishIdea,
  rejectIdea,
  updateSurvey,
  type CommentOut,
  type DistrictOut,
  type IdeaOut,
  type SurveyAuditOut,
  type SurveyOut,
} from "@/lib/api";
import { useApp } from "@/providers/AppProvider";
import { CATEGORIES, implLabel, pickLang, t } from "@/lib/i18n";
import { formatYakutskDate } from "@/lib/voting-dates";

type ModTab = "queue" | "surveys" | "comments" | "audit";

export default function ModeratorPage() {
  const { lang, token, user, setAuthSession } = useApp();
  const [tab, setTab] = useState<ModTab>("queue");

  // Login gate
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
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

  // Per-idea form states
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

  const loadAll = useCallback(async () => {
    if (!isMod) return;
    setError(null);
    try {
      const [pIdeas, pubIdeas, pComments, allSurveys, allDistricts] = await Promise.all([
        fetchPendingIdeas(),
        fetchIdeas(),
        fetchPendingComments(),
        fetchSurveys(),
        fetchDistricts(),
      ]);
      setPendingIdeas(pIdeas);
      setPublishedIdeas(pubIdeas);
      setPendingComments(pComments);
      setSurveys(allSurveys);
      setDistricts(allDistricts);

      const nextCats: Record<number, string> = {};
      const nextDrafts: typeof surveyDrafts = {};
      const nextMerge: Record<number, string> = {};

      for (const idea of pIdeas) {
        nextCats[idea.id] = idea.moderation_report?.layer3?.suggested_category || idea.category;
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
      setError(err instanceof ApiError ? err.detail : "Ошибка загрузки данных модератора");
    }
  }, [isMod]);

  const loadAudit = useCallback(
    async (sid: number) => {
      if (!isMod) return;
      try {
        const data = await fetchSurveyAudit(sid);
        setAudit(data);
      } catch (err) {
        setError(err instanceof ApiError ? err.detail : "Ошибка загрузки аудита БД");
      }
    },
    [isMod]
  );

  useEffect(() => {
    if (isMod) {
      loadAll();
      loadAudit(auditSurveyId);
    }
  }, [isMod, loadAll, loadAudit, auditSurveyId]);

  async function handleModLogin(u: string, p: string) {
    setLoginError(null);
    setLoginBusy(true);
    try {
      const res = await moderatorLogin(u, p);
      setAuthSession(res.access_token, res.user);
    } catch (err) {
      setLoginError(err instanceof ApiError ? err.detail : "Неверный логин или пароль");
    } finally {
      setLoginBusy(false);
    }
  }

  async function handlePublish(ideaId: number, createSurveyFlag: boolean) {
    setNotice(null);
    setError(null);
    try {
      const draft = surveyDrafts[ideaId];
      await publishIdea(ideaId, {
        category: catEdits[ideaId],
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
      setError(err instanceof ApiError ? err.detail : "Ошибка публикации");
    }
  }

  async function handleMerge(ideaId: number, explicitTargetId?: number) {
    const targetId = explicitTargetId ?? Number(mergeTargets[ideaId]);
    if (!Number.isFinite(targetId) || targetId <= 0) {
      setError("Укажите корректный ID целевой инициативы для объединения.");
      return;
    }
    setNotice(null);
    setError(null);
    try {
      const res = await mergeIdea(ideaId, targetId);
      setNotice(
        `Инициатива #${res.merged_idea_id} объединена с #${res.target_idea_id} (перенесено поддержек: ${res.transferred_supports}, всего у цели: ${res.target_support_count}).`
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Ошибка объединения с дублем");
    }
  }

  async function handleReject(ideaId: number) {
    const reason = (rejectReasons[ideaId] || "").trim();
    if (reason.length < 3) {
      setError("Укажите причину отклонения (минимум 3 символа).");
      return;
    }
    setNotice(null);
    setError(null);
    try {
      await rejectIdea(ideaId, reason);
      setNotice(`Инициатива #${ideaId} отклонена с указанием причины.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Ошибка отклонения");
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
      setError(err instanceof ApiError ? err.detail : "Ошибка модерации комментария");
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
      setError(err instanceof ApiError ? err.detail : "Ошибка публикации ответа");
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
      setError(err instanceof ApiError ? err.detail : "Ошибка создания опроса");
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
      if (err instanceof ApiError && err.status === 403) {
        setError(`403 Forbidden: ${err.detail}`);
      } else {
        setError(err instanceof ApiError ? err.detail : "Ошибка обновления опроса");
      }
    }
  }

  async function handleDeleteSurvey(surveyId: number) {
    setNotice(null);
    setError(null);
    try {
      await deleteSurvey(surveyId);
      setNotice(`Опрос #${surveyId} удалён.`);
      await loadAll();
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setError(`403 Forbidden: ${err.detail}`);
      } else {
        setError(err instanceof ApiError ? err.detail : "Ошибка удаления опроса");
      }
    }
  }

  return (
    <PageShell>
      <div className="yak-container py-8 space-y-6">
        {!isMod ? (
          <div className="yak-card max-w-lg mx-auto p-6 sm:p-8 space-y-5">
            <div className="flex items-center gap-2.5 text-[#0052CC]">
              <ShieldCheck size={28} />
              <h1 className="text-2xl font-bold text-[#111827]">{t(lang, "moderatorTitle")}</h1>
            </div>
            <p className="text-sm text-[#4B5563]">
              Войдите под учётной записью модератора ОА г. Якутска для доступа к очереди
              модерации, управлению опросами и аудиту БД.
            </p>

            <button
              type="button"
              disabled={loginBusy}
              onClick={() => handleModLogin("admin", "yakutsk2026")}
              className="yak-button w-full bg-[#EBF3FF] border-2 border-[#0052CC] text-[#0052CC] gap-2"
            >
              <Sparkles size={18} />
              <span>Быстрый демо-вход модератора (admin / yakutsk2026)</span>
            </button>

            {loginError && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-red-50 border border-red-300 text-red-900 text-sm font-semibold"
              >
                {loginError}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleModLogin(username, password);
              }}
              className="space-y-3 pt-3 border-t border-[#E5E7EB]"
            >
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Логин</span>
                <input
                  type="text"
                  required
                  className="yak-field"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
              </label>
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Пароль</span>
                <input
                  type="password"
                  required
                  className="yak-field"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="yakutsk2026"
                />
              </label>
              <button
                type="submit"
                disabled={loginBusy}
                className="yak-button w-full bg-[#0052CC] text-white hover:bg-[#0043A8]"
              >
                Войти в панель модератора
              </button>
            </form>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="text-2xl sm:text-3xl font-bold text-[#111827] flex items-center gap-2">
                <ShieldCheck className="text-[#0052CC]" size={28} />
                <span>{t(lang, "moderatorTitle")}</span>
              </h1>
              <button
                type="button"
                onClick={() => {
                  loadAll();
                  loadAudit(auditSurveyId);
                }}
                className="yak-button border border-[#D1D5DB] bg-white text-sm gap-1.5"
              >
                <RefreshCw size={15} />
                <span>Обновить</span>
              </button>
            </div>

            {/* 4 Tabs */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 bg-white p-2 rounded-xl border border-[#E5E7EB]">
              {[
                {
                  id: "queue" as const,
                  label: `Очередь модерации (${pendingIdeas.length})`,
                  icon: CheckCircle2,
                },
                {
                  id: "surveys" as const,
                  label: `Опросы и статусы (${surveys.length})`,
                  icon: Vote,
                },
                {
                  id: "comments" as const,
                  label: `Комментарии и жалобы (${pendingComments.length})`,
                  icon: MessageSquareWarning,
                },
                {
                  id: "audit" as const,
                  label: "Аудит БД и Антинакрутка",
                  icon: Database,
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`yak-button text-sm gap-2 ${
                      tab === item.id
                        ? "bg-[#0052CC] text-white"
                        : "bg-[#F9FAFB] text-[#1F2937] hover:bg-[#EBF3FF]"
                    }`}
                  >
                    <Icon size={17} className="shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            {notice && (
              <div
                role="status"
                className="p-4 rounded-xl bg-emerald-50 border border-emerald-400 text-emerald-950 text-sm font-semibold"
              >
                {notice}
              </div>
            )}
            {error && (
              <div
                role="alert"
                className="p-4 rounded-xl bg-red-50 border-2 border-red-400 text-red-950 text-sm font-semibold"
              >
                {error}
              </div>
            )}

            {/* TAB 1: Queue with 3-layer AI + Merge */}
            {tab === "queue" && (
              <section className="space-y-4">
                {pendingIdeas.length === 0 ? (
                  <div className="yak-card p-8 text-center text-sm text-[#4B5563]">
                    Очередь модерации пуста. Новые идеи с `/propose` сразу появятся здесь.
                  </div>
                ) : (
                  pendingIdeas.map((idea) => {
                    const rep = idea.moderation_report;
                    const l1 = rep?.layer1;
                    const l2 = rep?.layer2;
                    const l3 = rep?.layer3;
                    const dups = l1?.duplicates || [];
                    const draft = surveyDrafts[idea.id];

                    return (
                      <article key={idea.id} className="yak-card p-5 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h2 className="text-lg font-bold text-[#111827]">
                            #{idea.id} · {pickLang(lang, idea.title, idea.title_sah)}
                          </h2>
                          <span className="px-3 py-1 rounded-full text-xs bg-[#EBF3FF] text-[#0052CC] font-semibold">
                            {pickLang(lang, idea.district_label, idea.district_label_sah)}
                          </span>
                        </div>

                        <p className="text-sm text-[#374151]">
                          {pickLang(lang, idea.description, idea.description_sah)}
                        </p>

                        {idea.photos.length > 0 && (
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                            {idea.photos.map((p) => (
                              <div
                                key={p.id}
                                className="rounded-xl overflow-hidden border border-[#E5E7EB] bg-[#F9FAFB]"
                              >
                                <img
                                  src={mediaUrl(p.url)}
                                  alt="Фото инициативы"
                                  className="h-32 w-full object-cover"
                                />
                                <div
                                  className={`px-2 py-1 text-[11px] font-semibold ${
                                    p.nsfw_flagged
                                      ? "bg-red-100 text-red-900"
                                      : "bg-emerald-50 text-emerald-900"
                                  }`}
                                >
                                  NSFW: {Math.round(p.nsfw_score * 100)}%{" "}
                                  {p.nsfw_flagged ? "⚠ ФЛАГ" : "OK"}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* 3-Layer AI Moderation Card */}
                        {rep && (
                          <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] space-y-3 text-sm">
                            <div className="font-bold text-[#0052CC]">
                              Карточка 3 слоёв ИИ-модерации
                            </div>

                            <div className="grid gap-2 md:grid-cols-3 text-xs">
                              <div className="p-2.5 rounded-lg bg-white border border-[#E5E7EB]">
                                <div className="font-bold text-[#111827]">
                                  Слой 1 · Правила + Дубли
                                </div>
                                <div className="text-[#4B5563] mt-0.5">
                                  Текст ({l1?.elapsed_ms ?? 0} мс):{" "}
                                  <strong>
                                    {l1?.passed ? "OK" : (l1?.flags || []).join(", ")}
                                  </strong>
                                </div>
                                <div className="text-[#4B5563]">
                                  Дублей (pg_trgm / {l1?.geo_radius_m ?? 300} м):{" "}
                                  <strong>{dups.length}</strong>
                                </div>
                              </div>

                              <div className="p-2.5 rounded-lg bg-white border border-[#E5E7EB]">
                                <div className="font-bold text-[#111827]">
                                  Слой 2 · ruBERT + NSFW ONNX
                                </div>
                                <div className="text-[#4B5563] mt-0.5">
                                  Токсичность ({l2?.engine || "ruBERT"}):{" "}
                                  <strong
                                    className={l2?.is_toxic ? "text-red-700" : "text-emerald-700"}
                                  >
                                    {Math.round((l2?.toxicity_score || 0) * 100)}%
                                  </strong>
                                </div>
                                <div className="text-[#4B5563]">
                                  NSFW фото ({l2?.photos_checked ?? 0} шт.):{" "}
                                  <strong
                                    className={
                                      l2?.is_nsfw_flagged ? "text-red-700" : "text-emerald-700"
                                    }
                                  >
                                    {Math.round((l2?.nsfw_score || 0) * 100)}% (
                                    {l2?.is_nsfw_flagged ? "ФЛАГ" : "Чисто"})
                                  </strong>
                                </div>
                              </div>

                              <div className="p-2.5 rounded-lg bg-white border border-[#E5E7EB]">
                                <div className="font-bold text-[#111827]">
                                  Слой 3 · DeepSeek ({l3?.engine || "fallback"})
                                </div>
                                <div className="mt-1">
                                  Вердикт:{" "}
                                  <span
                                    className={`px-2 py-0.5 rounded font-bold ${
                                      l3?.verdict === "approve"
                                        ? "bg-emerald-100 text-emerald-900"
                                        : l3?.verdict === "reject"
                                        ? "bg-red-100 text-red-900"
                                        : "bg-amber-100 text-amber-900"
                                    }`}
                                  >
                                    {l3?.verdict || "review"}
                                  </span>
                                </div>
                                {l3?.suggested_category && (
                                  <div className="text-[#4B5563] mt-0.5">
                                    Категория ИИ: <strong>{l3.suggested_category}</strong>
                                  </div>
                                )}
                              </div>
                            </div>

                            {l3?.summary && (
                              <div className="text-xs text-[#1F2937]">
                                <strong>Резюме ИИ:</strong> {l3.summary}
                              </div>
                            )}
                            {l3?.reason && (
                              <div className="text-xs text-[#4B5563]">
                                <strong>Обоснование:</strong> {l3.reason}
                              </div>
                            )}

                            {/* Detected Duplicates with 1-click Merge */}
                            {dups.length > 0 && (
                              <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-amber-950 space-y-2 text-xs">
                                <div className="font-bold flex items-center gap-1.5">
                                  <AlertTriangle size={15} />
                                  <span>
                                    Найдены возможные дубли (pg_trgm + Haversine 300 м):
                                  </span>
                                </div>
                                <ul className="space-y-1.5">
                                  {dups.map((d) => (
                                    <li
                                      key={d.idea_id}
                                      className="flex flex-wrap items-center justify-between gap-2 bg-white p-2 rounded border border-amber-200"
                                    >
                                      <span>
                                        #{d.idea_id} «{d.title}» · сходство{" "}
                                        <strong>{Math.round(d.similarity * 100)}%</strong>
                                        {d.distance_m !== null && (
                                          <>
                                            {" "}
                                            · расстояние <strong>{Math.round(d.distance_m)} м</strong>
                                          </>
                                        )}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => handleMerge(idea.id, d.idea_id)}
                                        className="px-2.5 py-1 rounded-md bg-amber-600 text-white font-semibold hover:bg-amber-700 cursor-pointer inline-flex items-center gap-1"
                                      >
                                        <GitMerge size={13} />
                                        Объединить с #{d.idea_id}
                                      </button>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Category + Reject + Merge controls */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <label className="block space-y-1">
                            <span className="text-xs font-semibold">Категория</span>
                            <select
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

                          <label className="block space-y-1">
                            <span className="text-xs font-semibold">
                              Причина отклонения (если отклоняете)
                            </span>
                            <input
                              type="text"
                              className="yak-field text-sm"
                              value={rejectReasons[idea.id] || ""}
                              onChange={(e) =>
                                setRejectReasons({ ...rejectReasons, [idea.id]: e.target.value })
                              }
                              placeholder="Например: дублирует #1 / не относится к полномочиям"
                            />
                          </label>
                        </div>

                        {/* Pre-filled AI Survey Draft (RU + SAH) */}
                        {draft && (
                          <div className="p-3.5 rounded-xl bg-[#EBF3FF]/70 border border-[#0052CC]/30 space-y-2">
                            <div className="text-xs font-bold text-[#003D99]">
                              Черновик опроса ИИ (RU + Саха тыла) для «Опубликовать + создать опрос»
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                              <input
                                type="text"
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

                        <div className="flex flex-wrap gap-2.5 pt-1">
                          <button
                            type="button"
                            onClick={() => handlePublish(idea.id, false)}
                            className="yak-button bg-emerald-700 text-white hover:bg-emerald-800 text-sm"
                          >
                            Опубликовать
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePublish(idea.id, true)}
                            className="yak-button bg-[#0052CC] text-white hover:bg-[#0043A8] text-sm"
                          >
                            Опубликовать + создать опрос
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMerge(idea.id)}
                            className="yak-button bg-amber-600 text-white hover:bg-amber-700 text-sm gap-1.5"
                          >
                            <GitMerge size={15} />
                            <span>Объединить с дублем</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReject(idea.id)}
                            className="yak-button bg-red-600 text-white hover:bg-red-700 text-sm"
                          >
                            Отклонить с причиной
                          </button>
                        </div>
                      </article>
                    );
                  })
                )}
              </section>
            )}

            {/* TAB 2: Surveys, Statuses, Official Reply, Before/After & Protected #1 */}
            {tab === "surveys" && (
              <section className="space-y-6">
                <div className="grid gap-6 lg:grid-cols-2">
                  {/* Create Survey */}
                  <div className="yak-card p-5 space-y-3">
                    <h2 className="text-lg font-bold text-[#111827]">Создать новый опрос</h2>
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
                        className="yak-button w-full bg-[#0052CC] text-white text-sm"
                      >
                        Создать опрос
                      </button>
                    </form>
                  </div>

                  {/* Official Reply to Idea */}
                  <div className="yak-card p-5 space-y-3">
                    <h2 className="text-lg font-bold text-[#111827]">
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
                        className="yak-button w-full bg-emerald-700 text-white text-sm"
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
                          s.is_protected ? "border-2 border-[#0052CC] bg-[#F5F9FF]" : ""
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-base text-[#111827]">
                              Опрос #{s.id}: {s.question}
                            </span>
                            {s.is_protected && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#0052CC] text-white text-xs font-bold">
                                <Lock size={12} />
                                Защищён от закрытия и удаления (id=1)
                              </span>
                            )}
                          </div>
                          <span className="text-xs font-semibold text-[#4B5563]">
                            Статус: {s.status} · Голосов: {s.total_votes}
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

                        <div className="flex flex-wrap gap-2.5">
                          <button
                            type="button"
                            onClick={() => handleSaveSurvey(s.id)}
                            className="yak-button bg-[#0052CC] text-white text-sm"
                          >
                            Сохранить статус и решение
                          </button>
                          {s.status === "active" ? (
                            <button
                              type="button"
                              onClick={() => handleSaveSurvey(s.id, "closed")}
                              className="yak-button border border-amber-500 bg-amber-50 text-amber-950 text-sm gap-1.5"
                            >
                              {s.is_protected && <Lock size={14} />}
                              <span>Закрыть опрос</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleSaveSurvey(s.id, "active")}
                              className="yak-button border border-emerald-600 bg-emerald-50 text-emerald-900 text-sm"
                            >
                              Открыть снова
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteSurvey(s.id)}
                            className="yak-button border border-red-400 bg-red-50 text-red-900 text-sm gap-1.5"
                          >
                            {s.is_protected ? <Lock size={14} /> : <Trash2 size={14} />}
                            <span>Удалить</span>
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            {/* TAB 3: Flagged Comments (ruBERT) */}
            {tab === "comments" && (
              <section className="space-y-3">
                {pendingComments.length === 0 ? (
                  <div className="yak-card p-8 text-center text-sm text-[#4B5563]">
                    Нет комментариев, скрытых фильтром ruBERT.
                  </div>
                ) : (
                  pendingComments.map((c) => (
                    <article
                      key={c.id}
                      className="yak-card p-5 border-amber-400 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4B5563]">
                        <span>
                          <strong>{c.author_name}</strong> · Инициатива #{c.idea_id} ·{" "}
                          {formatYakutskDate(c.created_at)}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-red-100 text-red-900 font-bold">
                          ruBERT токсичность: {Math.round(c.toxicity_score * 100)}%
                        </span>
                      </div>
                      <p className="text-sm font-medium text-[#111827]">{c.body}</p>
                      {c.moderation_reason && (
                        <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-950">
                          <strong>Причина фильтра:</strong> {c.moderation_reason}
                        </div>
                      )}
                      <div className="flex flex-wrap gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleCommentAction(c.id, "publish")}
                          className="yak-button bg-emerald-700 text-white text-sm"
                        >
                          Одобрить (опубликовать)
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCommentAction(c.id, "hide")}
                          className="yak-button bg-red-600 text-white text-sm"
                        >
                          Скрыть
                        </button>
                      </div>
                    </article>
                  ))
                )}
              </section>
            )}

            {/* TAB 4: DB Audit & Anti-Fraud */}
            {tab === "audit" && (
              <section className="space-y-5">
                <div className="yak-card flex flex-wrap items-center justify-between gap-3">
                  <label className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                    <span>Опрос для аудита БД:</span>
                    <select
                      className="yak-field max-w-md text-sm"
                      value={auditSurveyId}
                      onChange={(e) => setAuditSurveyId(Number(e.target.value))}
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
                    onClick={() => loadAudit(auditSurveyId)}
                    className="yak-button border border-[#0052CC] text-[#0052CC] text-sm gap-1.5"
                  >
                    <RefreshCw size={15} />
                    <span>Обновить аудит</span>
                  </button>
                </div>

                {audit && (
                  <>
                    {/* 3 KPI counters */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="yak-card text-center p-5">
                        <div className="text-3xl font-extrabold text-[#0052CC]">
                          {audit.total_votes}
                        </div>
                        <div className="text-xs font-semibold text-[#4B5563] mt-1">
                          Всего принятых голосов
                        </div>
                      </div>
                      <div className="yak-card text-center p-5">
                        <div className="text-3xl font-extrabold text-emerald-700">
                          {audit.unique_in_db}
                        </div>
                        <div className="text-xs font-semibold text-[#4B5563] mt-1">
                          Уникальных в БД (UNIQUE constraint)
                        </div>
                      </div>
                      <div className="yak-card text-center p-5 border-red-300 bg-red-50/40">
                        <div className="text-3xl font-extrabold text-red-700">
                          {audit.blocked_attempts}
                        </div>
                        <div className="text-xs font-semibold text-red-900 mt-1">
                          Отбитых повторных попыток (409 Conflict)
                        </div>
                      </div>
                    </div>

                    {/* Accepted votes table */}
                    <div className="yak-card overflow-x-auto space-y-3">
                      <h2 className="font-bold text-base text-[#111827]">
                        Принятые голоса по опросу #{audit.survey_id}
                      </h2>
                      {audit.votes.length === 0 ? (
                        <p className="text-sm text-[#6B7280]">Голосов пока нет.</p>
                      ) : (
                        <table className="w-full text-xs sm:text-sm text-left">
                          <thead>
                            <tr className="border-b border-[#E5E7EB] text-[#6B7280]">
                              <th className="py-2 pr-3">ID</th>
                              <th className="py-2 pr-3">Телефон (маска)</th>
                              <th className="py-2 pr-3">ЕСИА OID</th>
                              <th className="py-2 pr-3">Метод</th>
                              <th className="py-2 pr-3">Выбор</th>
                              <th className="py-2">Время (ЯКТ)</th>
                            </tr>
                          </thead>
                          <tbody>
                            {audit.votes.map((v) => (
                              <tr key={v.id} className="border-b border-[#F3F4F6]">
                                <td className="py-2 pr-3">#{v.id}</td>
                                <td className="py-2 pr-3 font-mono">{v.masked_phone}</td>
                                <td className="py-2 pr-3 font-mono text-xs">
                                  {v.masked_esia_oid || "—"}
                                </td>
                                <td className="py-2 pr-3">
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                                      v.masked_esia_oid
                                        ? "bg-emerald-100 text-emerald-900"
                                        : "bg-[#F3F4F6] text-[#374151]"
                                    }`}
                                  >
                                    {v.masked_esia_oid ? "ЕСИА" : "SMS"}
                                  </span>
                                </td>
                                <td className="py-2 pr-3 font-medium">{v.option_text}</td>
                                <td className="py-2 text-xs text-[#6B7280]">
                                  {formatYakutskDate(v.created_at)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </div>

                    {/* Blocked duplicate attempts table */}
                    <div className="yak-card overflow-x-auto space-y-3 border-red-200">
                      <h2 className="font-bold text-base text-red-900">
                        Журнал отклонённых попыток повторного голосования
                      </h2>
                      {audit.attempts.length === 0 ? (
                        <p className="text-sm text-[#6B7280]">
                          Попыток накрутки по этому опросу не зафиксировано.
                        </p>
                      ) : (
                        <table className="w-full text-xs sm:text-sm text-left">
                          <thead>
                            <tr className="border-b border-red-200 text-red-900/70">
                              <th className="py-2 pr-3">ID</th>
                              <th className="py-2 pr-3">Телефон (маска)</th>
                              <th className="py-2 pr-3">ЕСИА OID</th>
                              <th className="py-2 pr-3">Причина блокировки</th>
                              <th className="py-2">Время (ЯКТ)</th>
                            </tr>
                          </thead>
                          <tbody>
                            {audit.attempts.map((a) => (
                              <tr key={a.id} className="border-b border-red-100">
                                <td className="py-2 pr-3">#{a.id}</td>
                                <td className="py-2 pr-3 font-mono">{a.masked_phone}</td>
                                <td className="py-2 pr-3 font-mono text-xs">
                                  {a.masked_esia_oid || "—"}
                                </td>
                                <td className="py-2 pr-3">
                                  <span className="px-2 py-0.5 rounded bg-red-100 text-red-900 font-mono text-xs font-bold">
                                    {a.reason}
                                  </span>
                                </td>
                                <td className="py-2 text-xs text-[#6B7280]">
                                  {formatYakutskDate(a.created_at)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </div>
                  </>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </PageShell>
  );
}
