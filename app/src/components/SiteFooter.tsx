"use client";

import Link from "next/link";
import { ArrowUp, Globe, Languages, ShieldCheck } from "lucide-react";
import { AccessibilityButton } from "@/components/accessibility/AccessibilityPanel";
import { YakutskShieldLogo, YakutskTowerWatermark } from "@/components/YakutskShieldLogo";
import { useApp } from "@/providers/AppProvider";
import { t } from "@/lib/i18n";

export function SiteFooter() {
  const { lang, toggleLang, user } = useApp();

  const participateLinks = [
    { href: "/votes", label: t(lang, "navVotes") },
    { href: "/map", label: t(lang, "navMap") },
    { href: "/results", label: t(lang, "navResults") },
    { href: "/rating", label: t(lang, "navRating") },
  ];

  const linkClass =
    "inline-flex min-h-10 items-center text-sm text-yak-footer-muted transition-colors hover:text-white hover:underline";

  return (
    <footer className="relative mt-auto overflow-hidden bg-yak-footer-bg text-white">
      <YakutskTowerWatermark className="absolute bottom-0 right-0 h-[320px] w-auto sm:right-2 lg:h-[380px]" />

      <div className="yak-container relative grid gap-8 py-12 sm:grid-cols-2 lg:grid-cols-[1.25fr_1fr_1fr_1.25fr]">
        <div className="space-y-3">
          <Link href="/" className="flex items-center gap-2.5 text-white no-underline">
            <YakutskShieldLogo size={36} title={t(lang, "logoAlt")} />
            <span className="text-lg font-extrabold leading-tight">{t(lang, "brand")}</span>
          </Link>
          <p className="max-w-xs text-sm leading-relaxed text-yak-footer-muted">{t(lang, "footerSlogan")}</p>
        </div>

        <nav aria-label={t(lang, "footerColParticipate")}>
          <h2 className="mb-3 text-base font-bold text-white">{t(lang, "footerColParticipate")}</h2>
          <ul className="space-y-1">
            {participateLinks.map((s) => (
              <li key={s.href}>
                <Link href={s.href} className={linkClass}>
                  {s.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <h2 className="mb-3 text-base font-bold text-white">{t(lang, "footerColAbout")}</h2>
          <div className="flex flex-col items-start gap-1">
            <Link href="/propose" className={linkClass}>
              {t(lang, "navProposeShort")}
            </Link>
            <Link href="/profile" className={linkClass}>
              {t(lang, "navProfile")}
            </Link>
            <Link href={user?.is_moderator ? "/moderator" : "/login?tab=moderator"} className={`${linkClass} gap-1.5`}>
              <ShieldCheck size={16} aria-hidden />
              <span>{t(lang, "footerModeratorLogin")}</span>
            </Link>
            <AccessibilityButton className="yak-button--on-dark -ml-3 border-transparent px-3 text-sm font-normal text-yak-footer-muted hover:text-white" />
            <button
              type="button"
              onClick={toggleLang}
              aria-label={t(lang, "langToggle")}
              className="yak-button yak-button--on-dark -ml-3 border-transparent px-3 text-sm font-normal text-yak-footer-muted hover:text-white"
            >
              <Languages size={18} aria-hidden />
              <span>{t(lang, "footerLang")}</span>
            </button>
          </div>
        </div>

        <div className="space-y-3">
          <h2 className="text-base font-bold text-white">{t(lang, "footerColCtaTitle")}</h2>
          <p className="text-sm leading-relaxed text-yak-footer-muted">{t(lang, "footerColCtaDesc")}</p>
          <Link href="/propose" className="yak-button yak-button--primary w-full justify-center rounded-md text-base">
            {t(lang, "heroCtaPropose")}
          </Link>
          <Link href="/login" className={`${linkClass} underline underline-offset-4`}>
            {t(lang, "footerColGosuslugi")}
          </Link>
        </div>
      </div>

      <div className="relative border-t border-yak-footer-border">
        <div className="yak-container flex flex-col gap-3 py-5 text-xs text-yak-footer-muted sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p>{t(lang, "footerCopyright")}</p>
            <p>{t(lang, "footerPrivacy")}</p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <a
              href="https://yakutsk.ru"
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-10 items-center gap-1.5 text-yak-footer-muted hover:text-white hover:underline"
            >
              <Globe size={14} aria-hidden />
              <span>{t(lang, "footerSite")}</span>
            </a>
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              className="yak-button yak-button--on-dark min-h-12 border-transparent px-3 text-sm text-yak-footer-muted hover:text-white"
            >
              <span>{t(lang, "footerBackToTop")}</span>
              <ArrowUp size={16} aria-hidden />
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
