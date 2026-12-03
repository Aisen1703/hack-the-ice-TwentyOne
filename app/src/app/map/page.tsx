"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { MapPin, ThumbsUp, Trash2, Vote, X, ZoomIn, ZoomOut } from "lucide-react";
import { PageShell } from "@/components/PageShell";
import { DistrictMap } from "@/components/DistrictMap";
import { StateNotice } from "@/components/StateNotice";
import { StatusBadge, statusColor } from "@/components/StatusBadge";
import {
  fetchDistricts,
  fetchIdeaDetail,
  fetchIdeasMap,
  mediaUrl,
  type DistrictOut,
  type IdeaDetailOut,
  type IdeaMapPinOut,
} from "@/lib/api";
import { formatUserError } from "@/lib/errors";
import { getYandexMapsKey, loadYandexMaps, type YMapsApi, type YMapsMap } from "@/lib/ymaps";
import { useAccessibility } from "@/providers/AccessibilityProvider";
import { useApp } from "@/providers/AppProvider";
import { CATEGORIES, categoryLabel, pickLang, statusLabel, t, tf } from "@/lib/i18n";

const YANDEX_KEY = getYandexMapsKey();

const FILTER_STATUSES = ["voting", "published", "planned", "in_progress", "completed"];
const YANDEX_PRESET: Record<string, string> = {
  pending_moderation: "islands#yellowCircleDotIcon",
  voting: "islands#blueCircleDotIcon",
  published: "islands#lightBlueCircleDotIcon",
  planned: "islands#greenCircleDotIcon",
  in_progress: "islands#darkGreenCircleDotIcon",
  completed: "islands#darkGreenDotIcon",
};

export default function MapPage() {
  const { lang, myDistrictId } = useApp();
  const a11y = useAccessibility();
  const [districts, setDistricts] = useState<DistrictOut[]>([]);
  const [pins, setPins] = useState<IdeaMapPinOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);

  const [districtId, setDistrictId] = useState<string>("all");
  const [category, setCategory] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selectedPin, setSelectedPin] = useState<IdeaMapPinOut | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<IdeaDetailOut | null>(null);
  const [centerZoom, setCenterZoom] = useState(false);

  const ymapsContainerRef = useRef<HTMLDivElement | null>(null);
  const ymapsInstanceRef = useRef<YMapsMap | null>(null);
  const centerZoomRef = useRef(centerZoom);
  centerZoomRef.current = centerZoom;
  const [ymapsApi, setYmapsApi] = useState<YMapsApi | null>(null);
  const [ymapsFailed, setYmapsFailed] = useState(false);

  const useYandexMap = Boolean(YANDEX_KEY) && !ymapsFailed && !(a11y.enabled && a11y.hideImages);
  const showMapContainer = useYandexMap && !loadError;

  useEffect(() => {
    fetchDistricts().then(setDistricts).catch(() => {});
  }, []);

  const loadPins = useCallback(() => {
    setLoading(true);
    setLoadError(null);
    fetchIdeasMap({
      district_id: districtId !== "all" ? Number(districtId) : undefined,
      category: category !== "all" ? category : undefined,
      status: statusFilter !== "all" ? statusFilter : undefined,
    })
      .then((rows) => {
        setPins(rows);
        setSelectedPin((prev) => (prev && rows.some((r) => r.id === prev.id) ? prev : null));
      })
      .catch((err) => {
        setPins([]);
        setLoadError(err);
      })
      .finally(() => setLoading(false));
  }, [districtId, category, statusFilter]);

  useEffect(() => {
    loadPins();
  }, [loadPins]);

  // Fetch idea detail for popup photo & description when a pin is selected
  useEffect(() => {
    if (!selectedPin) {
      setSelectedDetail(null);
      return;
    }
    let cancelled = false;
    fetchIdeaDetail(selectedPin.id)
      .then((detail) => {
        if (!cancelled) setSelectedDetail(detail);
      })
      .catch(() => {
        if (!cancelled) setSelectedDetail(null);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedPin]);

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

  // Create and destroy map instance only when container visibility or API availability changes
  useEffect(() => {
    if (!showMapContainer || !ymapsApi || !ymapsContainerRef.current) return;
    try {
      ymapsInstanceRef.current = new ymapsApi.Map(ymapsContainerRef.current, {
        center: centerZoomRef.current ? [62.0272, 129.7322] : [62.0272, 129.7321],
        zoom: centerZoomRef.current ? 13 : 11,
        controls: ["zoomControl", "fullscreenControl"],
      });
    } catch {
      setYmapsFailed(true);
      return;
    }
    return () => {
      ymapsInstanceRef.current?.destroy();
      ymapsInstanceRef.current = null;
    };
  }, [showMapContainer, ymapsApi]);

  // Refresh placemarks without remounting the map container on filter changes
  useEffect(() => {
    const map = ymapsInstanceRef.current;
    if (!showMapContainer || !ymapsApi || !map) return;
    try {
      map.geoObjects.removeAll();
      for (const pin of pins) {
        if (pin.latitude === null || pin.longitude === null) continue;
        const title = pickLang(lang, pin.title, pin.title_sah);
        const pm = new ymapsApi.Placemark(
          [pin.latitude, pin.longitude],
          {
            hintContent: title,
            balloonContentHeader: title,
            balloonContentBody: `${pickLang(lang, pin.district_label, pin.district_label_sah)} · ${statusLabel(lang, pin.status)}`,
          },
          { preset: YANDEX_PRESET[pin.status] || YANDEX_PRESET.voting }
        );
        pm.events.add("click", () => setSelectedPin(pin));
        map.geoObjects.add(pm);
      }
    } catch {
      setYmapsFailed(true);
    }
  }, [showMapContainer, ymapsApi, pins, lang]);

  // Sync Yakutsk center zoom button with Yandex Map
  useEffect(() => {
    const map = ymapsInstanceRef.current;
    if (!showMapContainer || !ymapsApi || !map) return;
    try {
      map.setCenter(
        centerZoom ? [62.0272, 129.7322] : [62.0272, 129.7321],
        centerZoom ? 13 : 11,
        { duration: 250 }
      );
    } catch {
      // ignore zoom sync errors
    }
  }, [showMapContainer, ymapsApi, centerZoom]);

  const myDistrict = districts.find((d) => d.id === myDistrictId) || null;
  const hasFilters = districtId !== "all" || category !== "all" || statusFilter !== "all";

  function resetFilters() {
    setDistrictId("all");
    setCategory("all");
    setStatusFilter("all");
    setSelectedPin(null);
  }

  const fallbackPhoto = selectedPin
    ? CATEGORIES.find((c) => c.code === selectedPin.category)?.image || "/images/result-busstop-figma.jpg"
    : "/images/result-busstop-figma.jpg";
  const popupPhoto =
    selectedDetail?.photos?.[0]?.url
      ? mediaUrl(selectedDetail.photos[0].url)
      : selectedDetail?.after_photo_url
        ? mediaUrl(selectedDetail.after_photo_url)
        : fallbackPhoto;
  const popupDesc = selectedDetail
    ? pickLang(lang, selectedDetail.description, selectedDetail.description_sah)
    : "";

  return (
    <PageShell>
      <div className="mx-auto max-w-6xl space-y-4 px-4 py-6 sm:px-8 sm:py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold text-yak-text sm:text-[1.75rem]">
            {t(lang, "mapPageTitle")}
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            {myDistrict && (
              <button
                type="button"
                aria-pressed={districtId === String(myDistrict.id)}
                onClick={() =>
                  setDistrictId((prev) =>
                    prev === String(myDistrict.id) ? "all" : String(myDistrict.id)
                  )
                }
                className={`yak-button rounded-xl px-3.5 text-sm ${
                  districtId === String(myDistrict.id)
                    ? "yak-button--primary"
                    : "yak-button--secondary"
                }`}
              >
                <MapPin size={16} aria-hidden />
                <span>
                  {tf(lang, "myDistrictFilterBtn", {
                    name: pickLang(lang, myDistrict.label, myDistrict.label_sah),
                  })}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setCenterZoom((z) => !z)}
              aria-pressed={centerZoom}
              className="yak-button yak-button--ghost rounded-xl px-3.5 text-sm"
            >
              {centerZoom ? <ZoomOut size={16} aria-hidden /> : <ZoomIn size={16} aria-hidden />}
              <span>{centerZoom ? t(lang, "mapZoomOut") : t(lang, "mapZoomIn")}</span>
            </button>
          </div>
        </div>

        {/* Compact top filter bar */}
        <section aria-label={t(lang, "filtersLabel")} className="space-y-2.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto]">
            <div className="space-y-1">
              <label htmlFor="map-category" className="block text-xs font-medium text-yak-text-2 sm:text-sm">
                {t(lang, "proposeCategory")}
              </label>
              <select
                id="map-category"
                className="yak-field text-sm sm:text-base"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="all">{t(lang, "allCategories")}</option>
                {CATEGORIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {lang === "sah" ? c.sah : c.ru}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="map-district" className="block text-xs font-medium text-yak-text-2 sm:text-sm">
                {t(lang, "proposeDistrict")}
              </label>
              <select
                id="map-district"
                className="yak-field text-sm sm:text-base"
                value={districtId}
                onChange={(e) => setDistrictId(e.target.value)}
              >
                <option value="all">{t(lang, "allDistricts")}</option>
                {districts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {pickLang(lang, d.label, d.label_sah)}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="map-status" className="block text-xs font-medium text-yak-text-2 sm:text-sm">
                {t(lang, "filterStatus")}
              </label>
              <select
                id="map-status"
                className="yak-field text-sm sm:text-base"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="all">{t(lang, "allStatuses")}</option>
                {FILTER_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {statusLabel(lang, s)}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end">
              <button
                type="button"
                onClick={resetFilters}
                aria-label={t(lang, "resetFilters")}
                title={t(lang, "resetFilters")}
                disabled={!hasFilters && !selectedPin}
                className="yak-button yak-button--ghost w-full rounded-xl lg:w-12 lg:px-0"
              >
                <Trash2 size={18} aria-hidden />
              </button>
            </div>
          </div>

          <p className="text-sm tabular-nums text-yak-text-2" aria-live="polite">
            {loading ? t(lang, "loading") : tf(lang, "homeMapProjectsCount", { n: pins.length })}
          </p>
        </section>

        {loadError ? (
          <StateNotice
            variant="error"
            title={t(lang, "stateErrorTitle")}
            text={formatUserError(loadError, lang)}
            action={
              <button type="button" onClick={loadPins} className="yak-button yak-button--primary">
                {t(lang, "stateRetry")}
              </button>
            }
          />
        ) : (
          <div className="space-y-3">
            {/* Full-width map container with floating popup card */}
            <div className="relative overflow-hidden rounded-2xl border border-yak-border bg-yak-surface shadow-yak-1">
              {useYandexMap ? (
                <div
                  aria-busy={loading || !ymapsApi}
                  className="relative h-[460px] w-full bg-yak-primary-50 sm:h-[540px] lg:h-[calc(100vh-270px)] lg:min-h-[480px]"
                >
                  <div ref={ymapsContainerRef} className="h-full w-full" aria-label={t(lang, "mapLabel")} />
                  {(loading || !ymapsApi) && (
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
              ) : loading ? (
                <div className="yak-skeleton h-[460px] sm:h-[540px] lg:h-[calc(100vh-270px)] lg:min-h-[480px]" />
              ) : (
                <DistrictMap
                  pins={pins}
                  selectedId={selectedPin?.id ?? null}
                  onSelect={setSelectedPin}
                  zoomed={centerZoom}
                  districts={districts}
                  className="h-[460px] w-full sm:h-[540px] lg:h-[calc(100vh-270px)] lg:min-h-[480px]"
                />
              )}

              {/* Floating popup card over bottom-right corner on desktop, bottom edge on mobile */}
              {selectedPin && (
                <aside
                  aria-live="polite"
                  className="z-20 border-t border-yak-border bg-yak-surface shadow-yak-2 sm:absolute sm:bottom-4 sm:right-4 sm:w-[360px] sm:max-w-[calc(100%-2rem)] sm:overflow-hidden sm:rounded-2xl sm:border"
                >
                  <div className="relative h-36 w-full overflow-hidden bg-yak-primary-50">
                    <img
                      src={popupPhoto}
                      alt={pickLang(lang, selectedPin.title, selectedPin.title_sah)}
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setSelectedPin(null)}
                      aria-label={t(lang, "mapPopupClose")}
                      className="absolute right-2.5 top-2.5 flex h-12 w-12 cursor-pointer items-center justify-center rounded-xl border border-yak-border bg-yak-surface text-yak-text shadow-yak-1 hover:border-yak-primary hover:text-yak-primary"
                    >
                      <X size={18} aria-hidden />
                    </button>
                  </div>

                  <div className="space-y-2.5 p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={selectedPin.status} />
                      <span className="text-xs font-semibold text-yak-primary">
                        {categoryLabel(lang, selectedPin.category)}
                      </span>
                    </div>

                    <h2 className="text-base font-bold leading-snug text-yak-text break-words sm:text-lg">
                      {pickLang(lang, selectedPin.title, selectedPin.title_sah)}
                    </h2>

                    <p className="flex items-start gap-1.5 text-sm text-yak-text-2">
                      <MapPin size={15} aria-hidden className="mt-0.5 shrink-0 text-yak-primary" />
                      <span className="min-w-0 break-words">
                        {pickLang(lang, selectedPin.district_label, selectedPin.district_label_sah)}
                      </span>
                    </p>

                    {popupDesc && (
                      <p className="line-clamp-2 text-sm leading-relaxed text-yak-text-2 break-words">
                        {popupDesc}
                      </p>
                    )}

                    <div className="flex items-center justify-between gap-3 pt-1">
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold tabular-nums text-yak-primary">
                        <ThumbsUp size={15} aria-hidden />
                        {tf(lang, "proposeSupports", { n: selectedPin.support_count })}
                      </span>
                      <Link
                        href={`/votes?idea=${selectedPin.id}`}
                        className="yak-button yak-button--primary rounded-xl px-4 text-sm"
                      >
                        <Vote size={16} aria-hidden />
                        <span>{t(lang, "openDetails")}</span>
                      </Link>
                    </div>
                  </div>
                </aside>
              )}
            </div>

            {/* Bottom status legend & hint */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-yak-border bg-yak-surface px-4 py-3 text-sm">
              <p className="text-yak-text-2">{t(lang, "mapPopupHint")}</p>
              <ul aria-label={t(lang, "mapLegend")} className="flex flex-wrap items-center gap-x-4 gap-y-1">
                {FILTER_STATUSES.map((s) => (
                  <li key={s} className="inline-flex items-center gap-1.5 font-medium text-yak-text">
                    <span
                      aria-hidden
                      className="inline-block h-3 w-3 rounded-full"
                      style={{ backgroundColor: statusColor(s) }}
                    />
                    <span>{statusLabel(lang, s)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    </PageShell>
  );
}
