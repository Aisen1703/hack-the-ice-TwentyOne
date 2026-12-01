"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  Lightbulb,
  MapPin,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { PageShell } from "@/components/PageShell";
import { StateNotice } from "@/components/StateNotice";
import { StatusBadge } from "@/components/StatusBadge";
import {
  createIdea,
  DISTRICT_COORDS,
  fetchDistricts,
  fetchIdeas,
  type DistrictOut,
  type IdeaOut,
} from "@/lib/api";
import { formatUserError } from "@/lib/errors";
import {
  getYandexMapsKey,
  loadYandexMaps,
  type YMapsApi,
  type YMapsMap,
  type YMapsPlacemark,
} from "@/lib/ymaps";
import { useAccessibility } from "@/providers/AccessibilityProvider";
import { useApp } from "@/providers/AppProvider";
import { CATEGORIES, pickLang, t, tf } from "@/lib/i18n";

const YANDEX_KEY = getYandexMapsKey();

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
  const { lang, user, myDistrictId } = useApp();
  const a11y = useAccessibility();
  const restoredDraftDistrictRef = useRef(false);

  const [districts, setDistricts] = useState<DistrictOut[]>([]);
  const [category, setCategory] = useState<string>("housing");
  const [districtId, setDistrictId] = useState<number>(1);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [latitude, setLatitude] = useState<string>(String(DISTRICT_COORDS[1].lat));
  const [longitude, setLongitude] = useState<string>(String(DISTRICT_COORDS[1].lon));
  const [pinMoved, setPinMoved] = useState(false);
  const [photos, setPhotos] = useState<LocalPhoto[]>([]);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [draftRestored, setDraftRestored] = useState(false);

  const [similarIdeas, setSimilarIdeas] = useState<IdeaOut[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ title?: boolean; description?: boolean }>({});
  const [createdIdea, setCreatedIdea] = useState<IdeaOut | null>(null);

  const [ymapsApi, setYmapsApi] = useState<YMapsApi | null>(null);
  const [ymapsFailed, setYmapsFailed] = useState(false);
  const ymapsContainerRef = useRef<HTMLDivElement | null>(null);
  const ymapsInstanceRef = useRef<YMapsMap | null>(null);
  const ymapsPlacemarkRef = useRef<YMapsPlacemark | null>(null);
  const skipNextCenterRef = useRef(false);

  const useYandexMap = Boolean(YANDEX_KEY) && !ymapsFailed && !(a11y.enabled && a11y.hideImages);
  const mapActive = useYandexMap && !createdIdea;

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
        if (d.districtId && (d.title || d.description)) {
          setDistrictId(d.districtId);
          restoredDraftDistrictRef.current = true;
        }
        if (d.title) setTitle(d.title);
        if (d.description) setDescription(d.description);
        if (d.latitude) setLatitude(d.latitude);
        if (d.longitude) setLongitude(d.longitude);
        const dc = DISTRICT_COORDS[d.districtId || 1];
        if (dc && d.latitude && d.longitude) {
          const lat = Number.parseFloat(d.latitude);
          const lon = Number.parseFloat(d.longitude);
          if (Number.isFinite(lat) && Number.isFinite(lon) && (Math.abs(lat - dc.lat) >= 1e-6 || Math.abs(lon - dc.lon) >= 1e-6)) {
            setPinMoved(true);
            if (d.districtId) {
              setDistrictId(d.districtId);
              restoredDraftDistrictRef.current = true;
            }
          }
        }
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

  // Apply resident's saved "My district" by default unless a draft already set one
  useEffect(() => {
    if (myDistrictId && !restoredDraftDistrictRef.current && DISTRICT_COORDS[myDistrictId]) {
      setDistrictId(myDistrictId);
      setLatitude(DISTRICT_COORDS[myDistrictId].lat.toFixed(6));
      setLongitude(DISTRICT_COORDS[myDistrictId].lon.toFixed(6));
      setPinMoved(false);
    }
  }, [myDistrictId]);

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

  const center = DISTRICT_COORDS[districtId] || DISTRICT_COORDS[1];
  const parsedLat = Number.parseFloat(latitude);
  const parsedLon = Number.parseFloat(longitude);
  const safeLat = Number.isFinite(parsedLat) ? parsedLat : center.lat;
  const safeLon = Number.isFinite(parsedLon) ? parsedLon : center.lon;
  const latestCoordsRef = useRef({ lat: safeLat, lon: safeLon });
  latestCoordsRef.current = { lat: safeLat, lon: safeLon };

  // Load Yandex Maps JS API 2.1 when configured and not hidden by GOST a11y mode
  useEffect(() => {
    if (!useYandexMap || ymapsApi) return;
    let cancelled = false;
    loadYandexMaps(YANDEX_KEY)
      .then((api) => {
        if (!cancelled) setYmapsApi(api);
      })
      .catch(() => {
        if (!cancelled) setYmapsFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [useYandexMap, ymapsApi]);

  // Initialize interactive Yandex Map and draggable Placemark
  useEffect(() => {
    if (!mapActive || !ymapsApi || !ymapsContainerRef.current) return;
    const { lat, lon } = latestCoordsRef.current;
    try {
      const map = new ymapsApi.Map(ymapsContainerRef.current, {
        center: [lat, lon],
        zoom: 13,
        controls: ["zoomControl"],
      });
      const placemark = new ymapsApi.Placemark(
        [lat, lon],
        {},
        { preset: "islands#blueCircleDotIcon", draggable: true }
      );
      const applyCoords = (coords: unknown) => {
        if (!Array.isArray(coords) || coords.length < 2) return;
        const nextLat = Number(coords[0]);
        const nextLon = Number(coords[1]);
        if (!Number.isFinite(nextLat) || !Number.isFinite(nextLon)) return;
        skipNextCenterRef.current = true;
        placemark.geometry.setCoordinates([nextLat, nextLon]);
        setLatitude(nextLat.toFixed(6));
        setLongitude(nextLon.toFixed(6));
        setPinMoved(true);
      };
      map.events.add("click", (e) => applyCoords(e.get("coords")));
      placemark.events.add("dragend", () => applyCoords(placemark.geometry.getCoordinates()));
      map.geoObjects.add(placemark);
      ymapsInstanceRef.current = map;
      ymapsPlacemarkRef.current = placemark;
    } catch {
      setYmapsFailed(true);
      return;
    }
    return () => {
      ymapsInstanceRef.current?.destroy();
      ymapsInstanceRef.current = null;
      ymapsPlacemarkRef.current = null;
    };
  }, [mapActive, ymapsApi]);

  // Sync marker and map center on district change, reset, or draft restore
  useEffect(() => {
    const map = ymapsInstanceRef.current;
    const placemark = ymapsPlacemarkRef.current;
    if (!mapActive || !ymapsApi || !map || !placemark) return;
    try {
      placemark.geometry.setCoordinates([safeLat, safeLon]);
      if (skipNextCenterRef.current) {
        skipNextCenterRef.current = false;
      } else {
        map.setCenter([safeLat, safeLon], 13, { duration: 250 });
      }
    } catch {
      // ignore sync errors
    }
  }, [mapActive, ymapsApi, safeLat, safeLon]);

  function handleDistrictChange(nextId: number) {
    restoredDraftDistrictRef.current = true;
    setDistrictId(nextId);
    setPinMoved(false);
    skipNextCenterRef.current = false;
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
    setPinMoved(true);
  }

  function handlePhotoSelect(e: React.ChangeEvent<HTMLInputElement>) {
    setPhotoError(null);
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;

    const next: LocalPhoto[] = [...photos];
    for (const file of files) {
      if (next.length >= MAX_PHOTOS) {
        setPhotoError(t(lang, "proposePhotoMax"));
        break;
      }
      if (!ALLOWED_MIME.has(file.type)) {
        setPhotoError(tf(lang, "proposePhotoType", { name: file.name }));
        continue;
      }
      if (file.size > MAX_PHOTO_BYTES) {
        setPhotoError(tf(lang, "proposePhotoSize", { name: file.name }));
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
      setSubmitError(t(lang, "proposeLoginRequired"));
      return;
    }
    const errors = { title: title.trim().length < 5, description: description.trim().length < 10 };
    setFieldErrors(errors);
    if (errors.title || errors.description) return;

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
      // Form data stays in place, the user can fix and resend.
      setSubmitError(formatUserError(err, lang));
    } finally {
      setSubmitting(false);
    }
  }

  const pinPos = latLonToSvg(safeLat, safeLon);
  const atCenter =
    !pinMoved && Math.abs(safeLat - center.lat) < 1e-6 && Math.abs(safeLon - center.lon) < 1e-6;

  const benefits = [
    { Icon: Clock, title: t(lang, "card1Title"), desc: t(lang, "card1Desc") },
    { Icon: ShieldCheck, title: t(lang, "card2Title"), desc: t(lang, "card2Desc") },
    { Icon: Eye, title: t(lang, "card3Title"), desc: t(lang, "card3Desc") },
    { Icon: CheckCircle2, title: t(lang, "card4Title"), desc: t(lang, "card4Desc") },
  ];
  const label = "block space-y-1.5";
  const labelText = "text-base font-semibold text-yak-text";
  const fieldError = "flex items-center gap-1.5 text-base font-medium text-yak-danger";

  return (
    <div className="yak-container space-y-8 py-6 sm:py-8">
      <h1 className="text-[1.75rem] font-bold leading-9 text-yak-text sm:text-[2.25rem] sm:leading-[2.75rem]">
        {t(lang, "proposeTitle")}
      </h1>

      {/* Banner «Есть идея?» + 4 benefits */}
      <section className="yak-hero space-y-6 px-6 py-8 sm:px-10 sm:py-10">
        <div aria-hidden data-decorative-media="true" className="yak-ornament absolute inset-y-0 right-0 w-1/2" />
        <div className="relative max-w-2xl space-y-3">
          <h2 className="text-[1.625rem] font-extrabold leading-8 break-words sm:text-[2rem] sm:leading-10">
            {t(lang, "proposeBannerTitle")}
          </h2>
          <p className="text-lg text-white/90">{t(lang, "proposeBannerText")}</p>
        </div>
        <ul className="relative grid gap-3 sm:grid-cols-2">
          {benefits.map(({ Icon, title: bTitle, desc }) => (
            <li key={bTitle} className="flex items-start gap-3 rounded-xl bg-yak-surface p-4 text-yak-text">
              <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-yak-primary-50 text-yak-primary">
                <Icon size={20} />
              </span>
              <span className="min-w-0">
                <span className="block text-lg font-bold">{bTitle}</span>
                <span className="block text-base text-yak-text-2">{desc}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      {!user && !createdIdea && (
        <div className="yak-card flex flex-wrap items-center justify-between gap-3 border-yak-primary/40 bg-yak-primary-50">
          <p className="flex items-start gap-2.5 text-base text-yak-primary-dark">
            <AlertCircle size={20} aria-hidden className="mt-0.5 shrink-0" />
            <span>{t(lang, "proposeLoginRequired")}</span>
          </p>
          <Link href="/login?next=/propose" className="yak-button yak-button--primary">
            {t(lang, "navLogin")}
          </Link>
        </div>
      )}

      {createdIdea ? (
        <StateNotice
          variant="success"
          title={tf(lang, "proposeSuccessTitle", { title: pickLang(lang, createdIdea.title, createdIdea.title_sah) })}
          text={t(lang, "proposeSuccessText")}
          className="py-10"
          action={
            <>
              <div className="flex w-full justify-center">
                <StatusBadge status={createdIdea.status || "pending_moderation"} />
              </div>
              <Link href="/profile" className="yak-button yak-button--primary">
                {t(lang, "proposeGoCabinet")}
              </Link>
              <button type="button" onClick={() => setCreatedIdea(null)} className="yak-button yak-button--ghost">
                {t(lang, "proposeMore")}
              </button>
            </>
          }
        />
      ) : (
        <form onSubmit={handleSubmit} noValidate className="yak-card space-y-6 p-5 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-yak-border pb-4">
            <div className="flex items-center gap-2 text-xl font-bold text-yak-text">
              <Lightbulb size={22} aria-hidden className="text-yak-primary" />
              <span>{t(lang, "proposeFormTitle")}</span>
            </div>
            <span className="text-sm text-yak-text-2">{t(lang, "proposeRequired")}</span>
          </div>

          {draftRestored && (
            <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-yak-primary-50 p-3 text-base text-yak-primary-dark">
              <span>{t(lang, "proposeDraftRestored")}</span>
              <button type="button" onClick={clearDraft} className="min-h-10 font-semibold underline">
                {t(lang, "proposeDraftClear")}
              </button>
            </div>
          )}

          {submitError && (
            <div role="alert" className="rounded-lg border border-yak-danger/40 bg-yak-danger-bg p-3 text-base font-medium text-yak-danger">
              {submitError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className={label}>
              <span className={labelText}>{t(lang, "proposeDistrict")} *</span>
              <select className="yak-field" value={districtId} onChange={(e) => handleDistrictChange(Number(e.target.value))}>
                {districts.length > 0 ? (
                  districts.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.id}. {pickLang(lang, d.label, d.label_sah)}
                    </option>
                  ))
                ) : (
                  <option value={districtId}>{t(lang, "loading")}</option>
                )}
              </select>
            </label>

            <label className={label}>
              <span className={labelText}>{t(lang, "proposeCategory")} *</span>
              <select className="yak-field" value={category} onChange={(e) => setCategory(e.target.value)}>
                {CATEGORIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {lang === "sah" ? c.sah : c.ru}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className={label}>
            <span className={labelText}>{t(lang, "proposeTitleLabel")} *</span>
            <input
              type="text"
              required
              minLength={5}
              maxLength={200}
              className="yak-field"
              value={title}
              aria-invalid={fieldErrors.title || undefined}
              aria-describedby={fieldErrors.title ? "title-error" : undefined}
              onChange={(e) => {
                setTitle(e.target.value);
                if (fieldErrors.title) setFieldErrors((f) => ({ ...f, title: false }));
              }}
              placeholder={t(lang, "proposeTitlePlaceholder")}
            />
            {fieldErrors.title && (
              <span id="title-error" className={fieldError}>
                <AlertCircle size={16} aria-hidden />
                {t(lang, "proposeTitleError")}
              </span>
            )}
          </label>

          {similarIdeas.length > 0 && (
            <div className="space-y-3 rounded-xl border border-yak-primary/30 bg-yak-primary-50 p-4">
              <p className="flex items-start gap-2 text-base font-bold text-yak-primary-dark">
                <Sparkles size={18} aria-hidden className="mt-0.5 shrink-0" />
                <span>{t(lang, "proposeSimilarTitle")}</span>
              </p>
              <ul className="space-y-2">
                {similarIdeas.map((sim) => (
                  <li key={sim.id}>
                    <Link
                      href={`/votes?idea=${sim.id}`}
                      className="block rounded-lg border border-yak-border bg-yak-surface p-3 transition hover:border-yak-primary"
                    >
                      <span className="block text-base font-semibold text-yak-text break-words">
                        {pickLang(lang, sim.title, sim.title_sah)}
                      </span>
                      <span className="block text-sm text-yak-text-2">
                        {pickLang(lang, sim.district_label, sim.district_label_sah)} ·{" "}
                        {tf(lang, "proposeSupports", { n: sim.support_count })}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="text-sm text-yak-primary-dark">{t(lang, "proposeSimilarHint")}</p>
            </div>
          )}

          <label className={label}>
            <span className={labelText}>{t(lang, "proposeDescLabel")} *</span>
            <textarea
              required
              minLength={10}
              rows={5}
              className="yak-field"
              value={description}
              aria-invalid={fieldErrors.description || undefined}
              aria-describedby={fieldErrors.description ? "desc-error" : undefined}
              onChange={(e) => {
                setDescription(e.target.value);
                if (fieldErrors.description) setFieldErrors((f) => ({ ...f, description: false }));
              }}
              placeholder={t(lang, "proposeDescPlaceholder")}
            />
            {fieldErrors.description && (
              <span id="desc-error" className={fieldError}>
                <AlertCircle size={16} aria-hidden />
                {t(lang, "proposeDescError")}
              </span>
            )}
          </label>

          {/* Point on the mini-map: coordinates stay in state and FormData, residents see only the place. */}
          <div className="space-y-3 rounded-xl border border-yak-border bg-yak-bg p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-base font-semibold text-yak-text">
                <MapPin size={18} aria-hidden className="text-yak-primary" />
                {t(lang, "proposePoint")}
              </span>
              <span className="text-sm text-yak-text-2">{t(lang, "proposePointHint")}</span>
            </div>
            {useYandexMap ? (
              <div
                aria-busy={!ymapsApi}
                className="relative h-[280px] w-full overflow-hidden rounded-lg border border-yak-border bg-yak-primary-50"
              >
                <div ref={ymapsContainerRef} className="h-full w-full" aria-label={t(lang, "proposeMapLabel")} />
                {!ymapsApi && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="pointer-events-none absolute inset-0 flex items-center justify-center bg-yak-surface/75"
                  >
                    <span className="rounded-lg border border-yak-border bg-yak-surface px-4 py-2 text-sm font-semibold text-yak-text">
                      {t(lang, "loading")}
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <svg
                viewBox="0 0 400 220"
                onClick={handleMiniMapClick}
                role="img"
                aria-label={t(lang, "proposeMapLabel")}
                className="h-48 w-full cursor-crosshair select-none rounded-lg border border-yak-border bg-yak-primary-50 sm:h-56"
              >
                <path
                  d="M 290 0 C 275 60, 260 110, 240 160 C 228 190, 220 205, 212 220 L 252 220 C 262 195, 275 160, 290 120 C 308 75, 322 35, 336 0 Z"
                  fill="#93C5FD"
                  opacity="0.7"
                />
                {Object.entries(DISTRICT_COORDS).map(([idStr, c]) => {
                  const pt = latLonToSvg(c.lat, c.lon);
                  const current = Number(idStr) === districtId;
                  return (
                    <circle
                      key={idStr}
                      cx={pt.x}
                      cy={pt.y}
                      r={current ? 4 : 2.5}
                      style={{ fill: current ? "var(--yak-primary)" : "#64748B" }}
                      opacity={0.55}
                    />
                  );
                })}
                <circle cx={pinPos.x} cy={pinPos.y} r="8" style={{ fill: "var(--yak-primary)" }} stroke="#ffffff" strokeWidth="2.5" />
              </svg>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-base text-yak-text">
                <CheckCircle2 size={18} aria-hidden className="text-yak-success" />
                {atCenter ? t(lang, "proposePointCenter") : t(lang, "proposePointMarked")}
              </span>
              {!atCenter && (
                <button
                  type="button"
                  onClick={() => handleDistrictChange(districtId)}
                  className="yak-button yak-button--ghost min-h-10 px-3 text-base"
                >
                  <RotateCcw size={16} aria-hidden />
                  {t(lang, "proposePointReset")}
                </button>
              )}
            </div>
          </div>

          {/* Photos: up to 3, JPEG/PNG/WebP, 5 MB each */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className={labelText}>{t(lang, "proposePhotos")}</span>
              <span className="text-sm text-yak-text-2">
                {photos.length} / {MAX_PHOTOS}
              </span>
            </div>
            <p className="text-sm text-yak-text-2">{t(lang, "proposePhotosHint")}</p>

            {photoError && (
              <p role="alert" className={fieldError}>
                <AlertCircle size={16} aria-hidden />
                {photoError}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-3">
              {photos.map((p, idx) => (
                <div key={p.previewUrl} className="relative h-24 w-24 overflow-hidden rounded-lg border border-yak-border">
                  <img
                    src={p.previewUrl}
                    alt={tf(lang, "proposePhotoAlt", { n: idx + 1 })}
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => removePhoto(idx)}
                    aria-label={t(lang, "proposePhotoRemove")}
                    className="absolute right-1 top-1 flex h-9 w-9 cursor-pointer items-center justify-center rounded-md bg-black/70 text-white"
                  >
                    <Trash2 size={16} aria-hidden />
                  </button>
                </div>
              ))}

              {photos.length < MAX_PHOTOS && (
                <label className="yak-button yak-button--secondary border-dashed focus-within:outline-3 focus-within:outline-yak-primary">
                  <Upload size={18} aria-hidden />
                  <span>{t(lang, "proposePhotoAdd")}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={handlePhotoSelect}
                    className="sr-only"
                  />
                </label>
              )}
            </div>
          </div>

          <button type="submit" disabled={submitting || !user} className="yak-button yak-button--primary w-full text-lg">
            {submitting ? t(lang, "proposeSubmitting") : t(lang, "proposeSubmit")}
          </button>
        </form>
      )}
    </div>
  );
}

function ProposeFallback() {
  return (
    <div className="yak-container space-y-6 py-8">
      <div className="yak-skeleton h-[280px]" />
      <div className="yak-skeleton h-[560px]" />
    </div>
  );
}

export default function ProposePage() {
  return (
    <PageShell>
      <Suspense fallback={<ProposeFallback />}>
        <ProposeContent />
      </Suspense>
    </PageShell>
  );
}
