"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { MapPin, ThumbsUp, Vote, ZoomIn, ZoomOut } from "lucide-react";
import { PageShell } from "@/components/PageShell";
import {
  fetchDistricts,
  fetchIdeasMap,
  type DistrictOut,
  type IdeaMapPinOut,
} from "@/lib/api";
import { useApp } from "@/providers/AppProvider";
import { CATEGORIES, categoryLabel, pickLang, statusLabel, t } from "@/lib/i18n";

const YANDEX_KEY = process.env.NEXT_PUBLIC_YANDEX_MAPS_KEY || "";

const PIN_COLORS: Record<string, { hex: string; preset: string; labelRu: string; labelSah: string }> = {
  pending_moderation: {
    hex: "#D97706",
    preset: "islands#yellowCircleDotIcon",
    labelRu: "На модерации",
    labelSah: "Бэрэбиэркэҕэ",
  },
  voting: {
    hex: "#0052CC",
    preset: "islands#blueCircleDotIcon",
    labelRu: "Голосование",
    labelSah: "Куоластааһын",
  },
  published: {
    hex: "#0284C7",
    preset: "islands#lightBlueCircleDotIcon",
    labelRu: "Опубликовано",
    labelSah: "Бэчээттэннэ",
  },
  planned: {
    hex: "#16A34A",
    preset: "islands#greenCircleDotIcon",
    labelRu: "В плане работ",
    labelSah: "Үлэ былааныгар",
  },
  in_progress: {
    hex: "#15803D",
    preset: "islands#darkGreenCircleDotIcon",
    labelRu: "В работе",
    labelSah: "Үлэ бара турар",
  },
  completed: {
    hex: "#059669",
    preset: "islands#darkGreenDotIcon",
    labelRu: "Реализовано",
    labelSah: "Олоххо киирдэ",
  },
};

const BOUNDS_FULL = { minLat: 61.80, maxLat: 62.38, minLon: 129.50, maxLon: 130.02 };
const BOUNDS_CENTER = { minLat: 61.99, maxLat: 62.12, minLon: 129.66, maxLon: 129.80 };

declare global {
  interface Window {
    ymaps?: {
      ready: (cb: () => void) => void;
      Map: new (
        el: HTMLElement,
        state: { center: [number, number]; zoom: number; controls?: string[] }
      ) => {
        geoObjects: { add: (obj: unknown) => void; removeAll: () => void };
        destroy: () => void;
      };
      Placemark: new (
        coords: [number, number],
        props: Record<string, string>,
        opts: Record<string, string>
      ) => { events: { add: (ev: string, cb: () => void) => void } };
    };
  }
}

export default function MapPage() {
  const { lang } = useApp();
  const [districts, setDistricts] = useState<DistrictOut[]>([]);
  const [pins, setPins] = useState<IdeaMapPinOut[]>([]);
  const [loading, setLoading] = useState(true);

  const [districtId, setDistrictId] = useState<string>("all");
  const [category, setCategory] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selectedPin, setSelectedPin] = useState<IdeaMapPinOut | null>(null);
  const [centerZoom, setCenterZoom] = useState(false);

  const ymapsContainerRef = useRef<HTMLDivElement | null>(null);
  const ymapsInstanceRef = useRef<{
    geoObjects: { add: (obj: unknown) => void; removeAll: () => void };
    destroy: () => void;
  } | null>(null);
  const [ymapsReady, setYmapsReady] = useState(false);

  useEffect(() => {
    fetchDistricts().then(setDistricts).catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    fetchIdeasMap({
      district_id: districtId !== "all" ? Number(districtId) : undefined,
      category: category !== "all" ? category : undefined,
      status: statusFilter !== "all" ? statusFilter : undefined,
    })
      .then((rows) => {
        setPins(rows);
        setSelectedPin((prev) =>
          prev && rows.some((r) => r.id === prev.id) ? prev : rows[0] || null
        );
      })
      .catch(() => setPins([]))
      .finally(() => setLoading(false));
  }, [districtId, category, statusFilter]);

  // Optional Yandex Maps API 2.1 when NEXT_PUBLIC_YANDEX_MAPS_KEY is configured
  useEffect(() => {
    if (!YANDEX_KEY || typeof window === "undefined") return;
    if (window.ymaps) {
      window.ymaps.ready(() => setYmapsReady(true));
      return;
    }
    const script = document.createElement("script");
    script.src = `https://api-maps.yandex.ru/2.1/?apikey=${encodeURIComponent(YANDEX_KEY)}&lang=ru_RU`;
    script.async = true;
    script.onload = () => {
      window.ymaps?.ready(() => setYmapsReady(true));
    };
    document.head.appendChild(script);
  }, []);

  useEffect(() => {
    if (!YANDEX_KEY || !ymapsReady || !ymapsContainerRef.current || !window.ymaps) return;
    const ym = window.ymaps;
    if (!ymapsInstanceRef.current) {
      ymapsInstanceRef.current = new ym.Map(ymapsContainerRef.current, {
        center: [62.0272, 129.7321],
        zoom: 11,
        controls: ["zoomControl", "fullscreenControl"],
      });
    }
    const map = ymapsInstanceRef.current;
    map.geoObjects.removeAll();
    for (const pin of pins) {
      if (pin.latitude === null || pin.longitude === null) continue;
      const meta = PIN_COLORS[pin.status] || PIN_COLORS.voting;
      const pm = new ym.Placemark(
        [pin.latitude, pin.longitude],
        {
          hintContent: `#${pin.id} ${pickLang(lang, pin.title, pin.title_sah)}`,
          balloonContentHeader: `#${pin.id} ${pickLang(lang, pin.title, pin.title_sah)}`,
          balloonContentBody: `${pickLang(lang, pin.district_label, pin.district_label_sah)} · ${statusLabel(lang, pin.status)}`,
        },
        { preset: meta.preset }
      );
      pm.events.add("click", () => setSelectedPin(pin));
      map.geoObjects.add(pm);
    }
  }, [ymapsReady, pins, lang]);

  useEffect(() => {
    return () => {
      ymapsInstanceRef.current?.destroy();
      ymapsInstanceRef.current = null;
    };
  }, []);

  const bounds = centerZoom ? BOUNDS_CENTER : BOUNDS_FULL;
  function project(lat: number, lon: number) {
    const x = ((lon - bounds.minLon) / (bounds.maxLon - bounds.minLon)) * 720;
    const y = (1 - (lat - bounds.minLat) / (bounds.maxLat - bounds.minLat)) * 420;
    return { x, y };
  }

  return (
    <PageShell>
      <div className="yak-container py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#111827] flex items-center gap-2">
              <MapPin className="text-[#0052CC]" size={28} />
              <span>{t(lang, "mapTitle")}</span>
            </h1>
            <p className="text-sm text-[#4B5563] mt-1">
              Показано инициатив на карте: <strong>{pins.length}</strong> · Центр Якутска: 62.0272° N,
              129.7321° E
            </p>
          </div>
          <Link href="/propose" className="yak-button bg-[#0052CC] text-white text-sm">
            {t(lang, "navPropose")}
          </Link>
        </div>

        {/* Filters */}
        <div className="yak-card grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            aria-label="Округ"
            className="yak-field text-sm"
            value={districtId}
            onChange={(e) => setDistrictId(e.target.value)}
          >
            <option value="all">{t(lang, "allDistricts")}</option>
            {districts.map((d) => (
              <option key={d.id} value={d.id}>
                {d.id}. {pickLang(lang, d.label, d.label_sah)}
              </option>
            ))}
          </select>

          <select
            aria-label="Сфера"
            className="yak-field text-sm"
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
            aria-label="Статус"
            className="yak-field text-sm"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">{t(lang, "allStatuses")}</option>
            <option value="voting">Голосование</option>
            <option value="published">Опубликовано</option>
            <option value="planned">В плане работ</option>
            <option value="in_progress">В работе</option>
            <option value="completed">Реализовано</option>
          </select>
        </div>

        {/* Interactive Map + Selected Pin Popup */}
        <div className="grid gap-4 lg:grid-cols-[2fr_1fr] items-start">
          <div className="yak-card p-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                {[
                  { color: "#D97706", label: "На модерации" },
                  { color: "#0052CC", label: "Голосование" },
                  { color: "#16A34A", label: "В плане / В работе" },
                  { color: "#059669", label: "Реализовано" },
                ].map((leg) => (
                  <span key={leg.label} className="inline-flex items-center gap-1.5 font-medium">
                    <span
                      className="w-3 h-3 rounded-full inline-block"
                      style={{ backgroundColor: leg.color }}
                    />
                    {leg.label}
                  </span>
                ))}
              </div>
              {!YANDEX_KEY && (
                <button
                  type="button"
                  onClick={() => setCenterZoom(!centerZoom)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#0052CC] text-[#0052CC] font-semibold cursor-pointer"
                >
                  {centerZoom ? <ZoomOut size={14} /> : <ZoomIn size={14} />}
                  <span>{centerZoom ? "Весь ГО Якутск (15 округов)" : "Приблизить центр Якутска"}</span>
                </button>
              )}
            </div>

            {YANDEX_KEY ? (
              <div
                ref={ymapsContainerRef}
                className="w-full h-[420px] rounded-xl overflow-hidden border border-[#E5E7EB]"
              />
            ) : (
              <div className="relative rounded-xl overflow-hidden border border-[#CBD5E1] bg-[#E8F1FB]">
                <svg
                  viewBox="0 0 720 420"
                  role="img"
                  aria-label="Интерактивная карта инициатив Якутска"
                  className="w-full h-[380px] sm:h-[420px] block select-none"
                >
                  {/* Grid lines */}
                  {[1, 2, 3, 4, 5].map((i) => (
                    <line
                      key={`h-${i}`}
                      x1="0"
                      y1={i * 70}
                      x2="720"
                      y2={i * 70}
                      stroke="#CBD5E1"
                      strokeDasharray="4 4"
                    />
                  ))}
                  {[1, 2, 3, 4, 5, 6].map((i) => (
                    <line
                      key={`v-${i}`}
                      x1={i * 102}
                      y1="0"
                      x2={i * 102}
                      y2="420"
                      stroke="#CBD5E1"
                      strokeDasharray="4 4"
                    />
                  ))}

                  {/* Stylized Lena River */}
                  <path
                    d="M 550 0 C 515 110, 480 210, 445 310 C 425 365, 405 395, 390 420 L 455 420 C 475 370, 505 290, 535 200 C 565 115, 595 55, 625 0 Z"
                    fill="#93C5FD"
                    opacity="0.65"
                  />
                  <text
                    x="510"
                    y="235"
                    fontSize="13"
                    fill="#1D4ED8"
                    fontWeight="700"
                    transform="rotate(-68 510 235)"
                    opacity="0.7"
                  >
                    р. Лена
                  </text>

                  {/* Pins */}
                  {pins.map((pin) => {
                    if (pin.latitude === null || pin.longitude === null) return null;
                    const pt = project(pin.latitude, pin.longitude);
                    if (pt.x < -10 || pt.x > 730 || pt.y < -10 || pt.y > 430) return null;
                    const color = (PIN_COLORS[pin.status] || PIN_COLORS.voting).hex;
                    const isSelected = selectedPin?.id === pin.id;

                    return (
                      <g
                        key={pin.id}
                        transform={`translate(${pt.x}, ${pt.y})`}
                        onClick={() => setSelectedPin(pin)}
                        className="cursor-pointer"
                      >
                        {isSelected && (
                          <circle r="18" fill={color} opacity="0.22" />
                        )}
                        <circle
                          r={isSelected ? 11 : 8}
                          fill={color}
                          stroke="#ffffff"
                          strokeWidth="2.5"
                        />
                        <text
                          y="4"
                          textAnchor="middle"
                          fontSize="9"
                          fill="#ffffff"
                          fontWeight="700"
                        >
                          {pin.id}
                        </text>
                      </g>
                    );
                  })}

                  <text x="14" y="24" fontSize="12" fill="#1E3A8A" fontWeight="700">
                    ГО «Город Якутск» · интерактивная карта инициатив (нажмите на метку)
                  </text>
                </svg>
              </div>
            )}
          </div>

          {/* Selected Pin Popup Card */}
          <aside className="yak-card p-5 space-y-3">
            {loading ? (
              <p className="text-sm text-[#4B5563]">{t(lang, "loading")}</p>
            ) : selectedPin ? (
              <>
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span
                    className="px-2.5 py-0.5 rounded-full text-white font-semibold"
                    style={{
                      backgroundColor: (PIN_COLORS[selectedPin.status] || PIN_COLORS.voting).hex,
                    }}
                  >
                    {statusLabel(lang, selectedPin.status)}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#F3F4F6] text-[#374151]">
                    {categoryLabel(lang, selectedPin.category)}
                  </span>
                </div>

                <h2 className="text-lg font-bold text-[#111827]">
                  #{selectedPin.id} · {pickLang(lang, selectedPin.title, selectedPin.title_sah)}
                </h2>

                <div className="text-xs text-[#4B5563] space-y-1">
                  <div>
                    <strong>Округ:</strong>{" "}
                    {pickLang(lang, selectedPin.district_label, selectedPin.district_label_sah)}
                  </div>
                  {selectedPin.latitude !== null && selectedPin.longitude !== null && (
                    <div>
                      <strong>Координаты:</strong> {selectedPin.latitude.toFixed(5)},{" "}
                      {selectedPin.longitude.toFixed(5)}
                    </div>
                  )}
                  <div className="inline-flex items-center gap-1 text-[#0052CC] font-semibold">
                    <ThumbsUp size={13} /> Поддержали: {selectedPin.support_count}
                  </div>
                </div>

                <div className="flex flex-col gap-2 pt-2">
                  <Link
                    href={`/votes?idea=${selectedPin.id}`}
                    className="yak-button w-full bg-[#0052CC] text-white text-sm gap-1.5"
                  >
                    <Vote size={16} />
                    <span>Открыть и проголосовать</span>
                  </Link>
                  <Link
                    href={`/votes?district=${selectedPin.district_id}`}
                    className="yak-button w-full border border-[#D1D5DB] bg-white text-sm"
                  >
                    Все инициативы округа
                  </Link>
                </div>
              </>
            ) : (
              <p className="text-sm text-[#4B5563]">{t(lang, "emptyList")}</p>
            )}
          </aside>
        </div>

        {/* 15 Yakutsk Districts Quick Grid */}
        <section className="space-y-3">
          <h2 className="text-lg font-bold text-[#111827]">
            15 административных округов и пригородов Якутска
          </h2>
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {districts.map((d) => {
              const count = pins.filter((p) => p.district_id === d.id).length;
              return (
                <Link
                  key={d.id}
                  href={`/votes?district=${d.id}`}
                  className="yak-card hover:border-[#0052CC] transition flex flex-col justify-between gap-1.5"
                >
                  <span className="text-xs font-bold text-[#0052CC]">Округ #{d.id}</span>
                  <span className="text-sm font-semibold text-[#111827]">
                    {pickLang(lang, d.label, d.label_sah)}
                  </span>
                  <span className="text-xs text-[#6B7280]">Инициатив: {count}</span>
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </PageShell>
  );
}
