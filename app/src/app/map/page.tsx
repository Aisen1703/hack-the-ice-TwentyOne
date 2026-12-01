"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { MapPin, ThumbsUp, Vote, ZoomIn, ZoomOut } from "lucide-react";
import { PageShell } from "@/components/PageShell";
import { DistrictMap } from "@/components/DistrictMap";
import { StateNotice } from "@/components/StateNotice";
import { StatusBadge, statusColor } from "@/components/StatusBadge";
import { fetchDistricts, fetchIdeasMap, type DistrictOut, type IdeaMapPinOut } from "@/lib/api";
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
    // Without districts the filter shows "all 15 districts" and the grid is hidden; pins load separately.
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
        setSelectedPin((prev) => (prev && rows.some((r) => r.id === prev.id) ? prev : rows[0] || null));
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

  return (
    <PageShell>
      <div className="yak-container space-y-6 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="flex items-center gap-2 text-2xl font-bold text-yak-text sm:text-3xl">
              <MapPin aria-hidden className="shrink-0 text-yak-primary" size={28} />
              <span className="min-w-0 break-words">{t(lang, "mapTitle")}</span>
            </h1>
            <p className="mt-1 text-base text-yak-text-2" aria-live="polite">
              {loading ? t(lang, "loading") : tf(lang, "mapShown", { n: pins.length })}
            </p>
          </div>
          <Link href="/propose" className="yak-button yak-button--primary">
            {t(lang, "navPropose")}
          </Link>
        </div>

        {/* Filters */}
        <section aria-label={t(lang, "filtersLabel")} className="yak-card space-y-3 p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <select
              aria-label={t(lang, "proposeDistrict")}
              className="yak-field text-base"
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

            <select
              aria-label={t(lang, "proposeCategory")}
              className="yak-field text-base"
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

            <select
              aria-label={t(lang, "filterStatus")}
              className="yak-field text-base"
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

          {(myDistrict || hasFilters) && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              {myDistrict ? (
                <button
                  type="button"
                  aria-pressed={districtId === String(myDistrict.id)}
                  onClick={() =>
                    setDistrictId((prev) => (prev === String(myDistrict.id) ? "all" : String(myDistrict.id)))
                  }
                  className={`yak-button text-sm ${
                    districtId === String(myDistrict.id) ? "yak-button--primary" : "yak-button--secondary"
                  }`}
                >
                  <MapPin size={16} aria-hidden />
                  <span>{tf(lang, "myDistrictFilterBtn", { name: pickLang(lang, myDistrict.label, myDistrict.label_sah) })}</span>
                </button>
              ) : (
                <span />
              )}
              {hasFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setDistrictId("all");
                    setCategory("all");
                    setStatusFilter("all");
                  }}
                  className="inline-flex min-h-12 items-center text-base font-semibold text-yak-primary underline"
                >
                  {t(lang, "resetFilters")}
                </button>
              )}
            </div>
          )}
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
          <div className="grid items-start gap-4 lg:grid-cols-[2fr_1fr]">
            <div className="yak-card space-y-3 p-3 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <ul aria-label={t(lang, "mapLegend")} className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                  {FILTER_STATUSES.map((s) => (
                    <li key={s} className="inline-flex items-center gap-1.5 font-medium text-yak-text">
                      <span aria-hidden className="inline-block h-3 w-3 rounded-full" style={{ backgroundColor: statusColor(s) }} />
                      {statusLabel(lang, s)}
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() => setCenterZoom((z) => !z)}
                  aria-pressed={centerZoom}
                  className="yak-button yak-button--secondary px-3 text-sm"
                >
                  {centerZoom ? <ZoomOut size={16} aria-hidden /> : <ZoomIn size={16} aria-hidden />}
                  <span>{centerZoom ? t(lang, "mapZoomOut") : t(lang, "mapZoomIn")}</span>
                </button>
              </div>

              {useYandexMap ? (
                <div
                  aria-busy={loading || !ymapsApi}
                  className="relative h-[320px] w-full overflow-hidden rounded-xl border border-yak-border bg-yak-primary-50 sm:h-[420px]"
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
                <div className="yak-skeleton h-[320px] sm:h-[420px]" />
              ) : (
                <DistrictMap pins={pins} selectedId={selectedPin?.id ?? null} onSelect={setSelectedPin} zoomed={centerZoom} />
              )}
            </div>

            {/* Selected initiative */}
            <aside className="yak-card space-y-3 p-5" aria-live="polite">
              {loading ? (
                <div className="space-y-3">
                  <div className="yak-skeleton h-6 w-1/2" />
                  <div className="yak-skeleton h-16" />
                  <div className="yak-skeleton h-12" />
                </div>
              ) : selectedPin ? (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={selectedPin.status} />
                    <span className="yak-chip">{categoryLabel(lang, selectedPin.category)}</span>
                  </div>

                  <h2 className="text-lg font-bold leading-snug text-yak-text break-words">
                    {pickLang(lang, selectedPin.title, selectedPin.title_sah)}
                  </h2>

                  <div className="space-y-1.5 text-base text-yak-text-2">
                    <p className="flex items-start gap-1.5">
                      <MapPin size={18} aria-hidden className="mt-1 shrink-0 text-yak-primary" />
                      <span className="min-w-0 break-words">
                        {pickLang(lang, selectedPin.district_label, selectedPin.district_label_sah)}
                        {selectedPin.latitude !== null && selectedPin.longitude !== null && ` · ${t(lang, "markedOnMap")}`}
                      </span>
                    </p>
                    <p className="inline-flex items-center gap-1.5 font-semibold text-yak-primary">
                      <ThumbsUp size={16} aria-hidden />
                      {tf(lang, "proposeSupports", { n: selectedPin.support_count })}
                    </p>
                  </div>

                  <div className="flex flex-col gap-2 pt-2">
                    <Link href={`/votes?idea=${selectedPin.id}`} className="yak-button yak-button--primary w-full">
                      <Vote size={18} aria-hidden />
                      <span>{t(lang, "mapOpenIdea")}</span>
                    </Link>
                    <Link href={`/votes?district=${selectedPin.district_id}`} className="yak-button yak-button--ghost w-full">
                      {t(lang, "mapDistrictAll")}
                    </Link>
                  </div>
                </>
              ) : pins.length === 0 ? (
                <StateNotice
                  variant="empty"
                  title={t(lang, "votesEmptyTitle")}
                  text={t(lang, "votesEmptyText")}
                  className="border-0 p-2"
                  action={
                    hasFilters ? (
                      <button
                        type="button"
                        onClick={() => {
                          setDistrictId("all");
                          setCategory("all");
                          setStatusFilter("all");
                        }}
                        className="yak-button yak-button--secondary"
                      >
                        {t(lang, "resetFilters")}
                      </button>
                    ) : (
                      <Link href="/propose" className="yak-button yak-button--primary">
                        {t(lang, "navProposeShort")}
                      </Link>
                    )
                  }
                />
              ) : (
                <p className="text-base text-yak-text-2">{t(lang, "mapSelectHint")}</p>
              )}
            </aside>
          </div>
        )}

        {/* 15 Yakutsk districts quick grid */}
        {districts.length > 0 && (
          <section className="space-y-3">
            <h2 className="yak-section-title">{t(lang, "mapDistrictsTitle")}</h2>
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {districts.map((d) => (
                <Link
                  key={d.id}
                  href={`/votes?district=${d.id}`}
                  className="yak-card yak-card--interactive flex flex-col justify-between gap-1.5"
                >
                  <span className="text-base font-semibold text-yak-text break-words">{pickLang(lang, d.label, d.label_sah)}</span>
                  <span className="text-sm text-yak-text-2">
                    {tf(lang, "mapDistrictIdeas", { n: pins.filter((p) => p.district_id === d.id).length })}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </PageShell>
  );
}
