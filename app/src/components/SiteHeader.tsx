"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, Menu, ShieldCheck, User, X } from "lucide-react";
import { AccessibilityButton } from "@/components/accessibility/AccessibilityPanel";
import { YakutskShieldLogo } from "@/components/YakutskShieldLogo";
import { Sheet, SheetClose, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useApp } from "@/providers/AppProvider";
import { useAccessibility } from "@/providers/AccessibilityProvider";
import { t, tf } from "@/lib/i18n";

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { lang, setLang, toggleLang, user, logout } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);
  // Enlarged ГОСТ font (125/150%) switches to compact drawer below 2xl so nav links never wrap.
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
  const cabinetLabel = user?.is_moderator
    ? t(lang, "navModerator")
    : `${user?.full_name?.trim() || t(lang, "navProfile")}`;
  const avatarInitial = (user?.full_name?.trim()?.[0] || "U").toUpperCase();
  const unreadCount = user && !user.is_moderator ? (user.unread_decisions_count ?? 0) : 0;
  const cabinetAriaLabel =
    unreadCount > 0 ? `${cabinetLabel}. ${tf(lang, "headerUnreadAria", { n: unreadCount })}` : undefined;

  function handleLogout() {
    setMenuOpen(false);
    logout();
    router.push("/");
  }

  const langPill = (
    <div
      role="group"
      aria-label={t(lang, "langToggle")}
      className="inline-flex min-h-12 items-center overflow-hidden rounded-md border border-yak-border bg-yak-surface-soft"
    >
      {(["ru", "sah"] as const).map((code) => {
        const active = lang === code;
        return (
          <button
            key={code}
            type="button"
            onClick={() => setLang(code)}
            aria-pressed={active}
            className={`min-h-12 cursor-pointer px-3 text-sm font-bold transition-colors ${
              active
                ? "bg-yak-primary text-white"
                : "bg-yak-surface-soft text-yak-text hover:text-yak-primary"
            }`}
          >
            {code === "ru" ? "RU" : "SA"}
          </button>
        );
      })}
    </div>
  );

  return (
    <header className="border-b border-yak-border bg-yak-surface">
      <div className="yak-container flex min-h-[81px] items-center justify-between gap-3 py-3">
        <Link href="/" className="flex min-w-0 items-center gap-3 text-yak-brand-ink no-underline">
          <YakutskShieldLogo size={40} title={t(lang, "logoAlt")} />
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-lg font-extrabold leading-tight tracking-tight text-yak-brand-ink">
              {t(lang, "brand")}
            </span>
            <span className="hidden truncate text-xs font-medium text-yak-text-2 sm:block">
              {t(lang, "brandLogoSubtitle")}
            </span>
          </span>
        </Link>

        <nav aria-label={t(lang, "navMain")} className={`${desk} items-center gap-1`}>
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(item.href) ? "page" : undefined}
              className={`inline-flex min-h-12 items-center border-b-2 px-3 text-sm transition-colors xl:text-base ${
                isActive(item.href)
                  ? "border-yak-primary font-bold text-yak-primary"
                  : "border-transparent font-semibold text-yak-text hover:border-yak-border hover:text-yak-primary"
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className={`${desk} items-center gap-2.5`}>
          <AccessibilityButton className="rounded-md border-yak-border bg-yak-surface px-3.5 text-sm font-medium text-yak-text hover:border-yak-primary hover:text-yak-primary xl:text-base" />
          {langPill}
          {user ? (
            <>
              <Link
                href={cabinetHref}
                aria-label={cabinetAriaLabel}
                className="inline-flex min-h-12 items-center gap-2 rounded-md px-2 py-1.5 text-sm font-semibold text-yak-text transition-colors hover:bg-yak-primary-50 hover:text-yak-primary xl:text-base"
              >
                <span
                  aria-hidden="true"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-yak-text-2 text-sm font-bold text-white"
                >
                  {user.is_moderator ? <ShieldCheck size={16} /> : avatarInitial}
                </span>
                <span className="max-w-[9rem] truncate">{cabinetLabel}</span>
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
                className="yak-button yak-button--ghost w-12 rounded-md px-0"
              >
                <LogOut size={18} aria-hidden />
              </button>
            </>
          ) : (
            <Link href="/login" className="yak-button yak-button--secondary rounded-md px-4 text-sm xl:text-base">
              {t(lang, "navLogin")}
            </Link>
          )}
        </div>

        {/* Mobile / compact controls (< lg, or < 2xl in enlarged a11y mode) */}
        <div className={`flex shrink-0 items-center gap-1.5 ${big ? "2xl:hidden" : "lg:hidden"}`}>
          <AccessibilityButton iconOnly className="rounded-md border-yak-border bg-yak-surface text-yak-text hover:border-yak-primary hover:text-yak-primary" />
          <button
            type="button"
            onClick={toggleLang}
            aria-label={t(lang, "langToggle")}
            title={t(lang, "langToggle")}
            className="yak-button yak-button--ghost min-w-12 rounded-md px-2.5 text-sm font-bold"
          >
            {lang === "ru" ? "RU" : "SA"}
          </button>
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label={t(lang, "navMenu")}
            aria-expanded={menuOpen}
            className="yak-button yak-button--primary relative w-12 rounded-md px-0"
          >
            <Menu size={22} aria-hidden />
            {unreadCount > 0 && (
              <span
                aria-hidden="true"
                className="absolute -right-1 -top-1 inline-flex min-w-5 items-center justify-center rounded-full bg-yak-danger px-1 text-xs font-bold leading-5 text-white"
              >
                {unreadCount}
              </span>
            )}
          </button>
        </div>
      </div>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent
          side="right"
          showCloseButton={false}
          className="w-[min(22rem,100vw)] gap-0 overflow-y-auto bg-yak-surface p-0 text-base"
        >
          <div className="flex items-center justify-between border-b border-yak-border p-4">
            <SheetTitle className="text-lg font-bold text-yak-text">{t(lang, "navMenu")}</SheetTitle>
            <SheetClose aria-label={t(lang, "navMenuClose")} className="yak-button yak-button--ghost w-12 px-0">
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
                className={`flex min-h-12 items-center rounded-md px-3 font-semibold ${
                  pathname === item.href ? "bg-yak-primary-50 text-yak-primary" : "text-yak-text hover:bg-yak-surface-soft"
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="flex flex-col gap-2 border-t border-yak-border p-4">
            <Link href="/propose" onClick={() => setMenuOpen(false)} className="yak-button yak-button--primary w-full rounded-md">
              {t(lang, "navProposeShort")}
            </Link>
            {user ? (
              <>
                <Link
                  href={cabinetHref}
                  onClick={() => setMenuOpen(false)}
                  aria-label={cabinetAriaLabel}
                  className="yak-button yak-button--secondary w-full rounded-md"
                >
                  {user.is_moderator ? <ShieldCheck size={18} aria-hidden /> : <User size={18} aria-hidden />}
                  <span>
                    {cabinetLabel}
                    {!user.is_moderator && ` (${user.points})`}
                  </span>
                  {unreadCount > 0 && (
                    <span
                      aria-hidden="true"
                      className="inline-flex min-w-6 items-center justify-center rounded-full border border-yak-danger bg-yak-danger px-1.5 py-0.5 text-xs font-bold leading-none text-white"
                    >
                      {unreadCount}
                    </span>
                  )}
                </Link>
                <button type="button" onClick={handleLogout} className="yak-button yak-button--ghost w-full rounded-md">
                  <LogOut size={18} aria-hidden />
                  <span>{t(lang, "navLogout")}</span>
                </button>
              </>
            ) : (
              <Link href="/login" onClick={() => setMenuOpen(false)} className="yak-button yak-button--secondary w-full rounded-md">
                {t(lang, "navLogin")}
              </Link>
            )}
            <AccessibilityButton className="w-full rounded-md border-yak-border bg-yak-surface text-yak-text hover:border-yak-primary hover:text-yak-primary" />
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
