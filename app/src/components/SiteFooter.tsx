"use client";

import Link from "next/link";
import { Languages, MapPin, ShieldCheck, Globe } from "lucide-react";
import { AccessibilityButton } from "@/components/accessibility/AccessibilityPanel";
import { useApp } from "@/providers/AppProvider";
import { t } from "@/lib/i18n";

export function SiteFooter() {
  const { lang, toggleLang } = useApp();
  const sections = [
    { href: "/votes", label: t(lang, "navVotes") },
    { href: "/propose", label: t(lang, "navProposeShort") },
    { href: "/map", label: t(lang, "navMap") },
    { href: "/results", label: t(lang, "navResults") },
    { href: "/rating", label: t(lang, "navRating") },
  ];
  const linkClass = "inline-flex min-h-10 items-center text-white/85 hover:text-white hover:underline";

  return (
    <footer className="mt-auto bg-yak-navy text-white">
      <div aria-hidden data-decorative-media="true" className="yak-ornament-band bg-white/40" />
      <div className="yak-container grid gap-8 py-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="space-y-3">
          <Link href="/" className="flex items-center gap-2.5 text-white no-underline">
            <img
              src="/images/yakutsk-logo.png"
              alt=""
              width={36}
              height={40}
              data-keep-visible="true"
              className="h-10 w-auto shrink-0 object-contain"
            />
            <span className="flex flex-col">
              <span className="text-lg font-extrabold leading-tight">{t(lang, "brand")}</span>
              <span className="text-sm text-white/80">{t(lang, "brandSubtitle")}</span>
            </span>
          </Link>
          <p className="max-w-sm text-base text-white/80">{t(lang, "footerAbout")}</p>
        </div>

        <nav aria-label={t(lang, "footerSections")}>
          <h2 className="mb-2 text-base font-bold uppercase tracking-wide text-white/70">{t(lang, "footerSections")}</h2>
          <ul className="space-y-1">
            {sections.map((s) => (
              <li key={s.href}>
                <Link href={s.href} className={linkClass}>
                  {s.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <h2 className="mb-2 text-base font-bold uppercase tracking-wide text-white/70">{t(lang, "footerHelp")}</h2>
          <div className="flex flex-col items-start gap-2">
            <AccessibilityButton className="yak-button--on-dark -ml-3 border-transparent px-3 text-base" />
            <button
              type="button"
              onClick={toggleLang}
              aria-label={t(lang, "langToggle")}
              className="yak-button yak-button--on-dark -ml-3 border-transparent px-3 text-base"
            >
              <Languages size={20} aria-hidden />
              <span>{t(lang, "footerLang")}</span>
            </button>
            <Link href="/login?tab=moderator" className={`${linkClass} gap-2`}>
              <ShieldCheck size={18} aria-hidden />
              {t(lang, "footerModeratorLogin")}
            </Link>
          </div>
        </div>

        <div>
          <h2 className="mb-2 text-base font-bold uppercase tracking-wide text-white/70">{t(lang, "footerContacts")}</h2>
          <ul className="space-y-2 text-base text-white/85">
            <li className="flex items-start gap-2">
              <MapPin size={18} aria-hidden className="mt-1 shrink-0" />
              <span>{t(lang, "footerAddress")}</span>
            </li>
            <li className="flex items-start gap-2">
              <Globe size={18} aria-hidden className="mt-1 shrink-0" />
              <a href="https://yakutsk.ru" target="_blank" rel="noreferrer" className="hover:text-white hover:underline">
                {t(lang, "footerSite")}
              </a>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/15">
        <div className="yak-container flex flex-col gap-1 py-4 text-sm text-white/75 md:flex-row md:items-center md:justify-between">
          <span>{t(lang, "footerCopyright")}</span>
          <span>{t(lang, "footerPrivacy")}</span>
        </div>
      </div>
    </footer>
  );
}
