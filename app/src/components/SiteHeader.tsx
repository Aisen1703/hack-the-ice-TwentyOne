"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Languages, LogOut, Menu, ShieldCheck, User, X } from "lucide-react";
import { AccessibilityButton } from "@/components/accessibility/AccessibilityPanel";
import { Sheet, SheetClose, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useApp } from "@/providers/AppProvider";
import { useAccessibility } from "@/providers/AccessibilityProvider";
import { t, tf } from "@/lib/i18n";

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { lang, toggleLang, user, logout } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);
  // Enlarged ГОСТ font (125/150%) needs the compact header up to 1536 px, otherwise nav words break.
  const a11y = useAccessibility();
  const big = a11y.enabled && a11y.fontSize > 100;
  const desk = big ? "hidden 2xl:flex" : "hidden lg:flex";

  const navItems = [
    { href: "/votes", label: t(lang, "navVotes") },
    { href: "/map", label: t(lang, "navMap") },
    { href: "/results", label: t(lang, "navResults") },
    { href: "/rating", label: t(lang, "navRating") },
  ];
  const isActive = (href: string) => pathname === href || pathname?.startsWith(`${href}/`);
  const cabinetHref = user?.is_moderator ? "/moderator" : "/profile";
  const cabinetLabel = user?.is_moderator ? t(lang, "navModerator") : `${t(lang, "navProfile")} (${user?.points ?? 0})`;
  const unreadCount = user && !user.is_moderator ? (user.unread_decisions_count ?? 0) : 0;
  const cabinetAriaLabel =
    unreadCount > 0 ? `${cabinetLabel}. ${tf(lang, "headerUnreadAria", { n: unreadCount })}` : undefined;

  function handleLogout() {
    setMenuOpen(false);
    logout();
    router.push("/");
  }

  const langButton = (extra: string) => (
    <button
      type="button"
      onClick={toggleLang}
      aria-label={t(lang, "langToggle")}
      title={t(lang, "langToggle")}
      className={`yak-button px-3 text-base ${extra}`}
    >
      <Languages size={18} aria-hidden />
      <span>{lang === "ru" ? "RU / SA" : "SA / RU"}</span>
    </button>
  );

  return (
    <header className="bg-yak-surface">
      {/* Desktop utility strip: official subtitle, accessibility and language are always visible. */}
      <div className={`hidden bg-yak-navy text-white ${big ? "2xl:block" : "lg:block"}`}>
        <div className="yak-container flex items-center justify-between gap-4 py-1">
          <span className="text-sm font-medium text-white/85">{t(lang, "brandSubtitle")}</span>
          <div className="flex items-center gap-2">
            <AccessibilityButton className="yak-button--on-dark border-transparent text-base" />
            {langButton("yak-button--on-dark border-transparent")}
          </div>
        </div>
      </div>

      <div className="border-b border-yak-border">
        <div className="yak-container flex items-center justify-between gap-2 py-3">
          <Link href="/" className="flex min-w-0 items-center gap-2 text-yak-text no-underline">
            <img
              src="/images/yakutsk-logo.png"
              alt={t(lang, "logoAlt")}
              width={36}
              height={40}
              data-keep-visible="true"
              className="h-9 w-auto shrink-0 object-contain sm:h-10"
            />
            <span className={`min-w-0 flex-col ${big ? "hidden sm:flex" : "flex"}`}>
              <span className="max-w-[6rem] text-sm font-extrabold leading-tight tracking-tight text-yak-primary sm:max-w-none sm:text-lg">
                {t(lang, "brand")}
              </span>
              <span className={`hidden text-sm leading-tight text-yak-text-2 sm:block ${big ? "2xl:hidden" : "lg:hidden"}`}>
                {t(lang, "brandSubtitle")}
              </span>
            </span>
          </Link>

          <nav aria-label={t(lang, "navMain")} className={`${desk} items-center gap-1`}>
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive(item.href) ? "page" : undefined}
                className={`rounded-lg px-3 py-2.5 text-base font-semibold transition-colors ${
                  isActive(item.href)
                    ? "bg-yak-primary-50 text-yak-primary"
                    : "text-yak-text hover:text-yak-primary"
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className={`${desk} items-center gap-2`}>
            <Link href="/propose" className="yak-button yak-button--primary hidden xl:inline-flex">
              {t(lang, "navProposeShort")}
            </Link>
            {user ? (
              <>
                <Link
                  href={cabinetHref}
                  aria-label={cabinetAriaLabel}
                  className="yak-button yak-button--secondary"
                >
                  {user.is_moderator ? <ShieldCheck size={18} aria-hidden /> : <User size={18} aria-hidden />}
                  <span>{cabinetLabel}</span>
                  {unreadCount > 0 && (
                    <span
                      aria-hidden="true"
                      className="inline-flex min-w-6 items-center justify-center rounded-full border border-yak-danger bg-yak-danger px-1.5 py-0.5 text-xs font-bold leading-none text-white"
                    >
                      {unreadCount}
                    </span>
                  )}
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label={t(lang, "navLogout")}
                  title={t(lang, "navLogout")}
                  className="yak-button yak-button--ghost w-12 px-0"
                >
                  <LogOut size={18} aria-hidden />
                </button>
              </>
            ) : (
              <Link href="/login" className="yak-button yak-button--secondary">
                {t(lang, "navLogin")}
              </Link>
            )}
          </div>

          {/* < 1024 px: accessibility + language stay visible, the rest is in the menu. */}
          <div className={`flex shrink-0 items-center gap-1 ${big ? "2xl:hidden" : "lg:hidden"}`}>
            <AccessibilityButton iconOnly className="yak-button--secondary border-transparent bg-yak-primary-50" />
            {langButton("yak-button--ghost px-2.5 text-sm [&>svg]:hidden sm:[&>svg]:block")}
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label={t(lang, "navMenu")}
              aria-expanded={menuOpen}
              className="yak-button yak-button--primary w-12 px-0"
            >
              <Menu size={22} aria-hidden />
            </button>
          </div>
        </div>
      </div>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="right" showCloseButton={false} className="w-[min(22rem,100vw)] gap-0 overflow-y-auto bg-yak-surface p-0 text-base">
          <div className="flex items-center justify-between border-b border-yak-border p-4">
            <SheetTitle className="text-lg font-bold text-yak-text">{t(lang, "navMenu")}</SheetTitle>
            <SheetClose
              aria-label={t(lang, "navMenuClose")}
              className="yak-button yak-button--ghost w-12 px-0"
            >
              <X size={20} aria-hidden />
            </SheetClose>
          </div>
          <nav aria-label={t(lang, "navMain")} className="flex flex-col gap-1 p-3">
            {[{ href: "/", label: t(lang, "navHome") }, ...navItems].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                aria-current={pathname === item.href ? "page" : undefined}
                className={`flex min-h-12 items-center rounded-lg px-3 font-semibold ${
                  pathname === item.href ? "bg-yak-primary-50 text-yak-primary" : "text-yak-text hover:bg-yak-bg"
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="flex flex-col gap-2 border-t border-yak-border p-4">
            <Link href="/propose" onClick={() => setMenuOpen(false)} className="yak-button yak-button--primary w-full">
              {t(lang, "navProposeShort")}
            </Link>
            {user ? (
              <>
                <Link
                  href={cabinetHref}
                  onClick={() => setMenuOpen(false)}
                  aria-label={cabinetAriaLabel}
                  className="yak-button yak-button--secondary w-full"
                >
                  <User size={18} aria-hidden />
                  <span>{cabinetLabel}</span>
                  {unreadCount > 0 && (
                    <span
                      aria-hidden="true"
                      className="inline-flex min-w-6 items-center justify-center rounded-full border border-yak-danger bg-yak-danger px-1.5 py-0.5 text-xs font-bold leading-none text-white"
                    >
                      {unreadCount}
                    </span>
                  )}
                </Link>
                <button type="button" onClick={handleLogout} className="yak-button yak-button--ghost w-full">
                  <LogOut size={18} aria-hidden />
                  <span>{t(lang, "navLogout")}</span>
                </button>
              </>
            ) : (
              <Link href="/login" onClick={() => setMenuOpen(false)} className="yak-button yak-button--secondary w-full">
                {t(lang, "navLogin")}
              </Link>
            )}
            <AccessibilityButton className="yak-button--ghost w-full" />
            <Link
              href={user?.is_moderator ? "/moderator" : "/login?tab=moderator"}
              onClick={() => setMenuOpen(false)}
              className="flex min-h-12 items-center justify-center gap-2 text-base font-medium text-yak-text-2 hover:text-yak-primary"
            >
              <ShieldCheck size={18} aria-hidden />
              {t(lang, "footerModeratorLogin")}
            </Link>
          </div>
        </SheetContent>
      </Sheet>
    </header>
  );
}
