"use client";

import { Eye, EyeOff, ImageOff, Image as ImageIcon } from "lucide-react";
import { useAccessibility } from "@/providers/AccessibilityProvider";
import { useApp } from "@/providers/AppProvider";
import { t } from "@/lib/i18n";

export function AccessibilityButton({
  iconOnly = false,
  className = "yak-button--secondary border-transparent bg-yak-primary-50",
}: {
  iconOnly?: boolean;
  className?: string;
}) {
  const { enabled, toggle } = useAccessibility();
  const { lang } = useApp();
  const label = enabled ? t(lang, "a11yNormal") : t(lang, "a11yToggle");
  return (
    <button
      type="button"
      className={`yak-button ${iconOnly ? "w-12 px-0" : ""} ${className}`}
      aria-pressed={enabled}
      aria-label={iconOnly ? label : undefined}
      title={iconOnly ? label : undefined}
      onClick={toggle}
    >
      {enabled ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
      {!iconOnly && <span>{label}</span>}
    </button>
  );
}

export function AccessibilityPanel() {
  const a = useAccessibility();
  const { lang } = useApp();
  if (!a.enabled) return null;

  const schemes = [
    { id: "default" as const, label: t(lang, "a11yColorDefault") },
    { id: "mono" as const, label: t(lang, "a11yColorMono") },
    { id: "yellow" as const, label: t(lang, "a11yColorYellow") },
    { id: "blue" as const, label: t(lang, "a11yColorBlue") },
  ];

  return (
    <section
      aria-label={t(lang, "a11yTitle")}
      data-no-print="true"
      className="yak-access-panel text-yak-text"
    >
      <div className="yak-container flex flex-wrap items-center gap-4 py-3 text-base">
        <strong>{t(lang, "a11yTitle")}</strong>

        <div role="group" aria-label={t(lang, "a11yFontSize")} className="flex flex-wrap items-center gap-2">
          <span>{t(lang, "a11yFontSize")}</span>
          {([100, 125, 150] as const).map((n) => (
            <button
              type="button"
              key={n}
              aria-pressed={a.fontSize === n}
              onClick={() => a.setFontSize(n)}
            >
              {n}%
            </button>
          ))}
        </div>

        <div role="group" aria-label={t(lang, "a11yColor")} className="flex flex-wrap items-center gap-2">
          <span>{t(lang, "a11yColor")}</span>
          {schemes.map((c) => (
            <button
              type="button"
              key={c.id}
              aria-label={c.label}
              title={c.label}
              data-swatch={c.id}
              aria-pressed={a.colorScheme === c.id}
              onClick={() => a.setColorScheme(c.id)}
            >
              {t(lang, "a11ySwatchSample")}
            </button>
          ))}
        </div>

        <button
          type="button"
          aria-pressed={a.hideImages}
          onClick={a.toggleHideImages}
          className="inline-flex items-center gap-1.5"
        >
          {a.hideImages ? <ImageIcon size={18} aria-hidden /> : <ImageOff size={18} aria-hidden />}
          <span>{a.hideImages ? t(lang, "a11yShowImages") : t(lang, "a11yHideImages")}</span>
        </button>

        <button type="button" onClick={a.reset}>
          {t(lang, "a11yReset")}
        </button>
        <button type="button" onClick={a.toggle}>
          {t(lang, "a11yNormal")}
        </button>
      </div>
    </section>
  );
}
