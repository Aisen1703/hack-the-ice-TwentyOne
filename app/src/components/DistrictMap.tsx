"use client";

import Link from "next/link";
import type { DistrictOut, IdeaMapPinOut } from "@/lib/api";
import { useApp } from "@/providers/AppProvider";
import { pickLang, t, tf } from "@/lib/i18n";
import { statusColor } from "@/components/StatusBadge";

const BOUNDS_FULL = { minLat: 61.8, maxLat: 62.38, minLon: 129.5, maxLon: 130.02 };
const BOUNDS_CENTER = { minLat: 61.99, maxLat: 62.12, minLon: 129.66, maxLon: 129.8 };
const W = 720;
const H = 420;

/** Schematic SVG map of the 15 Yakutsk districts (no map library); district grid when no pin has a location. */
export function DistrictMap({
  pins,
  selectedId = null,
  onSelect,
  zoomed = false,
  districts = [],
  className = "h-[320px] sm:h-[420px]",
}: {
  pins: IdeaMapPinOut[];
  selectedId?: number | null;
  onSelect?: (pin: IdeaMapPinOut) => void;
  zoomed?: boolean;
  districts?: DistrictOut[];
  className?: string;
}) {
  const { lang } = useApp();
  const b = zoomed ? BOUNDS_CENTER : BOUNDS_FULL;
  const located = pins.filter((p) => p.latitude !== null && p.longitude !== null);

  if (located.length === 0 && districts.length > 0) {
    return (
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {districts.map((d) => (
          <Link
            key={d.id}
            href={`/votes?district=${d.id}`}
            className="yak-card yak-card--interactive flex flex-col gap-1"
          >
            <span className="text-base font-semibold text-yak-text">{pickLang(lang, d.label, d.label_sah)}</span>
            <span className="text-sm text-yak-text-2">
              {tf(lang, "mapDistrictIdeas", { n: pins.filter((p) => p.district_id === d.id).length })}
            </span>
          </Link>
        ))}
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-xl border border-yak-border bg-yak-primary-50">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t(lang, "mapLabel")} className={`block w-full select-none ${className}`}>
        {[1, 2, 3, 4, 5].map((i) => (
          <line key={`h${i}`} x1="0" y1={i * 70} x2={W} y2={i * 70} stroke="#CBD5E1" strokeDasharray="4 4" />
        ))}
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <line key={`v${i}`} x1={i * 102} y1="0" x2={i * 102} y2={H} stroke="#CBD5E1" strokeDasharray="4 4" />
        ))}
        <path
          d="M 550 0 C 515 110, 480 210, 445 310 C 425 365, 405 395, 390 420 L 455 420 C 475 370, 505 290, 535 200 C 565 115, 595 55, 625 0 Z"
          fill="#93C5FD"
          opacity="0.65"
        />
        <text x="510" y="235" fontSize="14" fill="#1D4ED8" fontWeight="700" transform="rotate(-68 510 235)" opacity="0.75">
          {t(lang, "mapRiver")}
        </text>
        {located.map((pin) => {
          const x = ((pin.longitude! - b.minLon) / (b.maxLon - b.minLon)) * W;
          const y = (1 - (pin.latitude! - b.minLat) / (b.maxLat - b.minLat)) * H;
          if (x < -10 || x > W + 10 || y < -10 || y > H + 10) return null;
          const color = statusColor(pin.status);
          const selected = selectedId === pin.id;
          const title = pickLang(lang, pin.title, pin.title_sah);
          return (
            <g
              key={pin.id}
              transform={`translate(${x}, ${y})`}
              role={onSelect ? "button" : undefined}
              tabIndex={onSelect ? 0 : undefined}
              aria-label={onSelect ? title : undefined}
              onClick={onSelect ? () => onSelect(pin) : undefined}
              onKeyDown={
                onSelect
                  ? (e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelect(pin);
                      }
                    }
                  : undefined
              }
              className={onSelect ? "cursor-pointer" : undefined}
            >
              <title>{title}</title>
              {selected && <circle r="18" style={{ fill: color }} opacity="0.22" />}
              <circle r={selected ? 11 : 8} style={{ fill: color }} stroke="#ffffff" strokeWidth="2.5" />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
