"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Lightbulb,
  MapPin,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { PageShell } from "@/components/PageShell";
import {
  ApiError,
  createIdea,
  DISTRICT_COORDS,
  fetchDistricts,
  fetchIdeas,
  type DistrictOut,
  type IdeaOut,
} from "@/lib/api";
import { useApp } from "@/providers/AppProvider";
import { CATEGORIES, categoryLabel, pickLang, t } from "@/lib/i18n";

const DRAFT_KEY = "yakutsk_propose_draft_v1";
const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const MAX_PHOTOS = 3;

// Yakutsk coordinate box for interactive mini-map picker
const MAP_BOUNDS = {
  minLat: 61.81,
  maxLat: 62.37,
  minLon: 129.51,
  maxLon: 130.01,
};

function latLonToSvg(lat: number, lon: number) {
  const x = ((lon - MAP_BOUNDS.minLon) / (MAP_BOUNDS.maxLon - MAP_BOUNDS.minLon)) * 400;
  const y = (1 - (lat - MAP_BOUNDS.minLat) / (MAP_BOUNDS.maxLat - MAP_BOUNDS.minLat)) * 220;
  return {
    x: Math.max(10, Math.min(390, x)),
    y: Math.max(10, Math.min(210, y)),
  };
}

interface LocalPhoto {
  file: File;
  previewUrl: string;
}

function ProposeContent() {
  const searchParams = useSearchParams();
  const { lang, user } = useApp();

  const [districts, setDistricts] = useState<DistrictOut[]>([]);
  const [category, setCategory] = useState<string>("housing");
  const [districtId, setDistrictId] = useState<number>(1);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [latitude, setLatitude] = useState<string>(String(DISTRICT_COORDS[1].lat));
  const [longitude, setLongitude] = useState<string>(String(DISTRICT_COORDS[1].lon));
  const [photos, setPhotos] = useState<LocalPhoto[]>([]);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [draftRestored, setDraftRestored] = useState(false);

  const [similarIdeas, setSimilarIdeas] = useState<IdeaOut[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [createdIdea, setCreatedIdea] = useState<IdeaOut | null>(null);

  useEffect(() => {
    fetchDistricts()
      .then((list) => setDistricts(list))
      .catch(() => {});
  }, []);

  // Restore draft from localStorage once on mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const d = JSON.parse(raw) as {
          category?: string;
          districtId?: number;
          title?: string;
          description?: string;
          latitude?: string;
          longitude?: string;
        };
        if (d.category) setCategory(d.category);
        if (d.districtId) setDistrictId(d.districtId);
        if (d.title) setTitle(d.title);
        if (d.description) setDescription(d.description);
        if (d.latitude) setLatitude(d.latitude);
        if (d.longitude) setLongitude(d.longitude);
        if (d.title || d.description) setDraftRestored(true);
      }
    } catch {
      // ignore invalid draft
    }

    const qCat = searchParams.get("category");
    if (qCat && CATEGORIES.some((c) => c.code === qCat)) {
      setCategory(qCat);
    }
  }, [searchParams]);

  // Autosave draft to localStorage
  useEffect(() => {
    if (createdIdea) return;
    try {
      localStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({ category, districtId, title, description, latitude, longitude })
      );
    } catch {
      // ignore
    }
  }, [category, districtId, title, description, latitude, longitude, createdIdea]);

  // Live similar ideas search (debounced)
  useEffect(() => {
    const q = title.trim();
    if (q.length < 3) {
      setSimilarIdeas([]);
      return;
    }
    const timer = setTimeout(() => {
      fetchIdeas({ q })
        .then((res) => setSimilarIdeas(res.slice(0, 3)))
        .catch(() => {});
    }, 300);
    return () => clearTimeout(timer);
  }, [title]);

  // Cleanup object URLs on unmount
  useEffect(() => {
    return () => {
      photos.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleDistrictChange(nextId: number) {
    setDistrictId(nextId);
    const coords = DISTRICT_COORDS[nextId];
    if (coords) {
      setLatitude(coords.lat.toFixed(6));
      setLongitude(coords.lon.toFixed(6));
    }
  }

  function handleMiniMapClick(e: React.MouseEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const rx = (e.clientX - rect.left) / rect.width;
    const ry = (e.clientY - rect.top) / rect.height;
    const lon = MAP_BOUNDS.minLon + rx * (MAP_BOUNDS.maxLon - MAP_BOUNDS.minLon);
    const lat = MAP_BOUNDS.maxLat - ry * (MAP_BOUNDS.maxLat - MAP_BOUNDS.minLat);
    setLatitude(lat.toFixed(6));
    setLongitude(lon.toFixed(6));
  }

  function handlePhotoSelect(e: React.ChangeEvent<HTMLInputElement>) {
    setPhotoError(null);
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;

    const next: LocalPhoto[] = [...photos];
    for (const file of files) {
      if (next.length >= MAX_PHOTOS) {
        setPhotoError(`Можно прикрепить не более ${MAX_PHOTOS} фотографий.`);
        break;
      }
      if (!ALLOWED_MIME.has(file.type)) {
        setPhotoError(`Файл «${file.name}» отклонён: допустимы только JPEG, PNG или WebP.`);
        continue;
      }
      if (file.size > MAX_PHOTO_BYTES) {
        setPhotoError(`Файл «${file.name}» превышает лимит 5 МБ.`);
        continue;
      }
      next.push({ file, previewUrl: URL.createObjectURL(file) });
    }
    setPhotos(next);
  }

  function removePhoto(idx: number) {
    setPhotos((prev) => {
      const target = prev[idx];
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== idx);
    });
  }

  function clearDraft() {
    setTitle("");
    setDescription("");
    photos.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    setPhotos([]);
    setDraftRestored(false);
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {
      // ignore
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    if (!user) {
      setSubmitError("Войдите по SMS или через ЕСИА, чтобы отправить инициативу.");
      return;
    }
    if (title.trim().length < 5) {
      setSubmitError("Заголовок должен содержать минимум 5 символов.");
      return;
    }
    if (description.trim().length < 10) {
      setSubmitError("Описание должно содержать минимум 10 символов.");
      return;
    }

    const fd = new FormData();
    fd.append("district_id", String(districtId));
    fd.append("category", category);
    fd.append("title", title.trim());
    fd.append("description", description.trim());
    if (latitude.trim() && longitude.trim()) {
      fd.append("latitude", latitude.trim());
      fd.append("longitude", longitude.trim());
    }
    for (const item of photos) {
      fd.append("photos", item.file);
    }

    setSubmitting(true);
    try {
      const created = await createIdea(fd);
      setCreatedIdea(created);
      clearDraft();
    } catch (err) {
      setSubmitError(
        err instanceof ApiError ? err.detail : "Ошибка отправки инициативы. Проверьте соединение."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const parsedLat = Number.parseFloat(latitude);
  const parsedLon = Number.parseFloat(longitude);
  const pinPos =
    Number.isFinite(parsedLat) && Number.isFinite(parsedLon)
      ? latLonToSvg(parsedLat, parsedLon)
      : latLonToSvg(62.0339, 129.7331);

  return (
    <div className="yak-container py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold text-[#111827]">{t(lang, "proposeTitle")}</h1>
          <p className="text-sm text-[#4B5563] mt-1 max-w-2xl">{t(lang, "proposeSubtitle")}</p>
        </div>
        <Link href="/votes" className="yak-button border border-[#D1D5DB] bg-white text-sm">
          {t(lang, "navVotes")}
        </Link>
      </div>

      {/* 6 Yakutsk categories selector */}
      <section aria-label="Сферы развития Якутска">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {CATEGORIES.map((cat) => {
            const active = category === cat.code;
            return (
              <button
                key={cat.code}
                type="button"
                onClick={() => setCategory(cat.code)}
                className={`text-left rounded-xl overflow-hidden border transition cursor-pointer bg-white ${
                  active
                    ? "border-[#0052CC] ring-2 ring-[#0052CC]/30"
                    : "border-[#E5E7EB] hover:border-[#0052CC]/60"
                }`}
              >
                <div className="h-20 w-full overflow-hidden bg-[#F3F4F6]" data-decorative-media="true">
                  <img
                    src={cat.image}
                    alt={lang === "sah" ? cat.sah : cat.ru}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-2.5">
                  <div className="text-xs font-bold text-[#111827] leading-snug">
                    {lang === "sah" ? cat.sah : cat.ru}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {!user && (
        <div className="yak-card bg-[#EBF3FF] border-[#0052CC]/40 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-[#003D99]">
            <AlertCircle size={18} className="shrink-0" />
            <span>
              Для отправки инициативы требуется вход (SMS или ЕСИА). Ваш черновик сохраняется
              автоматически.
            </span>
          </div>
          <Link
            href="/login?next=/propose"
            className="yak-button bg-[#0052CC] text-white text-sm"
          >
            {t(lang, "navLogin")}
          </Link>
        </div>
      )}

      {createdIdea ? (
        <section className="yak-card p-8 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <CheckCircle2 size={32} />
          </div>
          <h2 className="text-xl font-bold text-[#111827]">
            Инициатива #{createdIdea.id} «{createdIdea.title}» отправлена!
          </h2>
          <p className="text-sm text-[#4B5563] max-w-xl mx-auto">
            Заявка получила статус <strong>«На модерации»</strong> и прошла автоматическую
            проверку 3 слоёв ИИ (дубли, ruBERT/NSFW, черновик опроса). Вы можете отслеживать её
            в личном кабинете.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link href="/profile" className="yak-button bg-[#0052CC] text-white text-sm">
              Перейти в личный кабинет
            </Link>
            <Link
              href="/moderator"
              className="yak-button border border-[#0052CC] text-[#0052CC] text-sm"
            >
              Открыть очередь модерации
            </Link>
            <button
              type="button"
              onClick={() => setCreatedIdea(null)}
              className="yak-button border border-[#D1D5DB] bg-white text-sm"
            >
              Предложить ещё одну
            </button>
          </div>
        </section>
      ) : (
        <form onSubmit={handleSubmit} className="yak-card p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-3">
            <div className="flex items-center gap-2 font-bold text-lg text-[#111827]">
              <Lightbulb size={20} className="text-[#0052CC]" />
              <span>Форма подачи инициативы · {categoryLabel(lang, category)}</span>
            </div>
            {draftRestored && (
              <div className="flex items-center gap-2 text-xs text-[#0052CC]">
                <span>Черновик восстановлен</span>
                <button type="button" onClick={clearDraft} className="underline cursor-pointer">
                  Очистить
                </button>
              </div>
            )}
          </div>

          {submitError && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-red-50 border border-red-300 text-red-900 text-sm font-medium"
            >
              {submitError}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="block space-y-1">
              <span className="text-sm font-semibold">Округ Якутска (1–15) *</span>
              <select
                className="yak-field"
                value={districtId}
                onChange={(e) => handleDistrictChange(Number(e.target.value))}
              >
                {districts.length > 0 ? (
                  districts.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.id}. {pickLang(lang, d.label, d.label_sah)}
                    </option>
                  ))
                ) : (
                  <option value={1}>1. Автодорожный округ</option>
                )}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-sm font-semibold">Сфера / категория *</span>
              <select
                className="yak-field"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {CATEGORIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {lang === "sah" ? c.sah : c.ru}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-sm font-semibold">Заголовок инициативы *</span>
            <input
              type="text"
              required
              minLength={5}
              maxLength={200}
              className="yak-field"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Например: Освещение двора по ул. Автодорожная, 12"
            />
          </label>

          {similarIdeas.length > 0 && (
            <div className="p-4 rounded-xl bg-[#EBF3FF] border border-[#0052CC]/30 space-y-2">
              <div className="flex items-center gap-1.5 text-sm font-bold text-[#003D99]">
                <Sparkles size={16} />
                <span>Найдены похожие инициативы в Якутске ({similarIdeas.length}):</span>
              </div>
              <div className="space-y-2">
                {similarIdeas.map((sim) => (
                  <Link
                    key={sim.id}
                    href={`/votes?idea=${sim.id}`}
                    className="block p-2.5 rounded-lg bg-white border border-[#D1D5DB] hover:border-[#0052CC] transition"
                  >
                    <div className="text-sm font-semibold text-[#111827]">
                      #{sim.id} · {pickLang(lang, sim.title, sim.title_sah)}
                    </div>
                    <div className="text-xs text-[#4B5563]">
                      {pickLang(lang, sim.district_label, sim.district_label_sah)} · Поддержек:{" "}
                      {sim.support_count}
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}

          <label className="block space-y-1">
            <span className="text-sm font-semibold">Подробное описание проблемы и решения *</span>
            <textarea
              required
              minLength={10}
              rows={4}
              className="yak-field"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Укажите конкретный адрес в Якутске, суть проблемы и предлагаемое решение..."
            />
          </label>

          {/* Geo coordinates + interactive mini-map picker */}
          <div className="p-4 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-sm font-semibold text-[#111827]">
                <MapPin size={16} className="text-[#0052CC]" />
                <span>Точка на карте Якутска (кликните по карте или введите координаты)</span>
              </div>
              <button
                type="button"
                onClick={() => handleDistrictChange(districtId)}
                className="text-xs text-[#0052CC] underline cursor-pointer"
              >
                Центр выбранного округа
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-[1.4fr_1fr] gap-4 items-center">
              <svg
                viewBox="0 0 400 220"
                onClick={handleMiniMapClick}
                role="img"
                aria-label="Мини-карта Якутска для выбора координат"
                className="w-full h-44 rounded-lg border border-[#D1D5DB] bg-[#E8F1FB] cursor-crosshair select-none"
              >
                {/* Stylized Lena River */}
                <path
                  d="M 290 0 C 275 60, 260 110, 240 160 C 228 190, 220 205, 212 220 L 252 220 C 262 195, 275 160, 290 120 C 308 75, 322 35, 336 0 Z"
                  fill="#93C5FD"
                  opacity="0.7"
                />
                {/* District dots */}
                {Object.entries(DISTRICT_COORDS).map(([idStr, c]) => {
                  const pt = latLonToSvg(c.lat, c.lon);
                  return (
                    <circle
                      key={idStr}
                      cx={pt.x}
                      cy={pt.y}
                      r={Number(idStr) === districtId ? 4 : 2.5}
                      fill={Number(idStr) === districtId ? "#0052CC" : "#64748B"}
                      opacity={0.55}
                    />
                  );
                })}
                {/* Selected pin */}
                <circle cx={pinPos.x} cy={pinPos.y} r="8" fill="#0052CC" stroke="#ffffff" strokeWidth="2.5" />
                <text x="10" y="18" fontSize="10" fill="#1E3A8A" fontWeight="600">
                  ГО «Город Якутск» · кликните для уточнения
                </text>
              </svg>

              <div className="space-y-2.5">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#374151]">Широта (latitude)</span>
                  <input
                    type="number"
                    step="0.000001"
                    className="yak-field text-sm"
                    value={latitude}
                    onChange={(e) => setLatitude(e.target.value)}
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#374151]">Долгота (longitude)</span>
                  <input
                    type="number"
                    step="0.000001"
                    className="yak-field text-sm"
                    value={longitude}
                    onChange={(e) => setLongitude(e.target.value)}
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Photo upload up to 3 photos <= 5MB JPEG/PNG/WebP */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold">
                Фотографии (до {MAX_PHOTOS} шт., JPEG/PNG/WebP, до 5 МБ; EXIF удаляется на сервере)
              </span>
              <span className="text-xs text-[#4B5563]">
                {photos.length} / {MAX_PHOTOS}
              </span>
            </div>

            {photoError && (
              <div role="alert" className="text-xs text-red-700 font-medium">
                {photoError}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              {photos.map((p, idx) => (
                <div
                  key={p.previewUrl}
                  className="relative w-24 h-24 rounded-lg overflow-hidden border border-[#D1D5DB]"
                >
                  <img
                    src={p.previewUrl}
                    alt={`Фото ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => removePhoto(idx)}
                    aria-label="Удалить фото"
                    className="absolute top-1 right-1 p-1 rounded-md bg-black/70 text-white cursor-pointer"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}

              {photos.length < MAX_PHOTOS && (
                <label className="yak-button border border-dashed border-[#0052CC] bg-[#EBF3FF]/60 text-[#0052CC] gap-2 text-sm">
                  <Upload size={16} aria-hidden />
                  <span>Добавить фото</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={handlePhotoSelect}
                    className="hidden"
                  />
                </label>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || !user}
            className="yak-button w-full bg-[#0052CC] text-white hover:bg-[#0043A8] text-base"
          >
            {submitting ? "Отправка и проверка ИИ..." : "Отправить инициативу на проверку"}
          </button>
        </form>
      )}
    </div>
  );
}

export default function ProposePage() {
  return (
    <PageShell>
      <Suspense fallback={<div className="yak-container py-10">Загрузка...</div>}>
        <ProposeContent />
      </Suspense>
    </PageShell>
  );
}
