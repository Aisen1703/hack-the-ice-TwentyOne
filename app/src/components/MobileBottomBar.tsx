"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  HelpCircle,
  Home,
  LogOut,
  MapPin,
  Menu,
  Newspaper,
  ShieldCheck,
  ThumbsUp,
  Trophy,
  User,
  X,
} from "lucide-react";
import { AccessibilityButton } from "@/components/accessibility/AccessibilityPanel";
import { YakutskShieldLogo } from "@/components/YakutskShieldLogo";
import { Sheet, SheetClose, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { t, tf } from "@/lib/i18n";
import { useAccessibility } from "@/providers/AccessibilityProvider";
import { useApp } from "@/providers/AppProvider";

export function MobileHeader() {
  const { lang, user, toggleLang } = useApp();
  const a11y = useAccessibility();
  const big = a11y.enabled && a11y.fontSize > 100;
  const visibilityClass = big ? "2xl:hidden" : "lg:hidden";
  const unreadCount = user && !user.is_moderator ? (user.unread_decisions_count ?? 0) : 0;

  return (
    <header
      data-no-print="true"
      className={`${visibilityClass} sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-yak-border bg-yak-sidebar-bg px-3 sm:px-4`}
    >
      <Link href="/" className="flex min-w-0 items-center gap-2.5 text-yak-brand-ink no-underline">
        <YakutskShieldLogo size={32} title={t(lang, "logoAlt")} />
        <span className="min-w-0">
          <span className="block truncate text-base font-extrabold leading-tight text-yak-brand-ink">
            {t(lang, "brand")}
          </span>
          <span className="block truncate text-xs leading-tight text-yak-text-2">
            {t(lang, "sidebarPlatformSubtitle")}
          </span>
        </span>
      </Link>

      <div className="flex shrink-0 items-center gap-1.5">
        {unreadCount > 0 && (
          <Link
            href="/profile"
            aria-label={tf(lang, "headerUnreadAria", { n: unreadCount })}
            className="inline-flex min-h-12 min-w-12 items-center justify-center rounded-lg border border-yak-danger bg-yak-danger px-2.5 text-xs font-bold text-white no-underline"
          >
            {unreadCount}
          </Link>
        )}
        <button
          type="button"
          onClick={toggleLang}
          aria-label={t(lang, "langToggle")}
          title={t(lang, "langToggle")}
          className="yak-button yak-button--ghost min-w-12 rounded-lg px-2.5 text-sm font-bold"
        >
          {lang === "ru" ? "RU" : "SA"}
        </button>
      </div>
    </header>
  );
}

export function MobileBottomBar({
  onOpenPropose,
  onOpenHelp,
}: {
  onOpenPropose: () => void;
  onOpenHelp: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { lang, setLang, user, logout } = useApp();
  const a11y = useAccessibility();
  const [menuOpen, setMenuOpen] = useState(false);

  const big = a11y.enabled && a11y.fontSize > 100;
  const visibilityClass = big ? "2xl:hidden" : "lg:hidden";

  const cabinetHref = user?.is_moderator ? "/moderator" : user ? "/profile" : "/login";
  const cabinetTitle = user?.is_moderator
    ? t(lang, "navModerator")
    : user
      ? user.full_name?.trim() || t(lang, "navProfile")
      : t(lang, "sidebarGuestTitle");
  const cabinetSub = user?.is_moderator
    ? t(lang, "navModerator")
    : user
      ? t(lang, "sidebarProfileSubtitle")
      : t(lang, "sidebarGuestSubtitle");
  const avatarInitial = (user?.full_name?.trim()?.[0] || "U").toUpperCase();
  const unreadCount = user && !user.is_moderator ? (user.unread_decisions_count ?? 0) : 0;

  const tabs = [
    { href: "/", label: t(lang, "navHomeShort"), Icon: Home },
    { href: "/votes", label: t(lang, "navEvaluateShort"), Icon: ThumbsUp },
    { href: "/map", label: t(lang, "navMapShort"), Icon: MapPin },
    { href: "/results", label: t(lang, "navResultsShort"), Icon: Newspaper },
    { href: "/rating", label: t(lang, "navRatingShort"), Icon: Trophy },
  ];

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    if (href === "/votes") {
      return pathname === "/votes" || pathname?.startsWith("/votes/") || pathname?.startsWith("/ideas/");
    }
    return pathname === href || pathname?.startsWith(`${href}/`);
  };

  function handleLogout() {
    setMenuOpen(false);
    logout();
    router.push("/");
  }

  return (
    <>
      <div
        data-no-print="true"
        className={`${visibilityClass} fixed inset-x-0 bottom-0 z-40 border-t border-yak-border bg-yak-sidebar-bg px-3 pb-2 pt-2 shadow-yak-2`}
      >
        <div className="mx-auto max-w-lg space-y-1.5">
          {/* Row 1: Propose idea + dark menu button */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenPropose}
              className="yak-button yak-button--primary min-h-12 flex-1 rounded-xl text-base font-bold"
            >
              {t(lang, "navProposeShort")}
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label={t(lang, "navMenu")}
              aria-expanded={menuOpen}
              className="relative flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-yak-profile-card-bg text-white transition-opacity hover:opacity-95"
            >
              <Menu size={20} aria-hidden />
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

          {/* Row 2: 5 section tabs */}
          <nav aria-label={t(lang, "navMain")} className="grid grid-cols-5 gap-1">
            {tabs.map(({ href, label, Icon }) => {
              const active = isActive(href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-12 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-center text-[11px] leading-tight no-underline transition-colors ${
                    active
                      ? "bg-yak-primary-50 font-bold text-yak-primary"
                      : "font-medium text-yak-text-2 hover:text-yak-text"
                  }`}
                >
                  <Icon size={18} aria-hidden className="shrink-0" />
                  <span className="max-w-full truncate">{label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Drawer menu for profile, help, accessibility 60+, language, moderator */}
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

          <div className="space-y-4 p-4">
            <Link
              href={cabinetHref}
              onClick={() => setMenuOpen(false)}
              className="flex min-h-14 items-center gap-3 rounded-xl bg-yak-profile-card-bg px-3.5 py-2.5 text-white no-underline"
            >
              <span
                aria-hidden="true"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-yak-primary-50 text-sm font-bold text-yak-profile-card-bg"
              >
                {user?.is_moderator ? (
                  <ShieldCheck size={18} />
                ) : user ? (
                  avatarInitial
                ) : (
                  <User size={18} />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-white">{cabinetTitle}</span>
                <span className="block truncate text-xs text-white/80">
                  {cabinetSub}
                  {user && !user.is_moderator ? ` · ${user.points} ${t(lang, "pointsUnit")}` : ""}
                </span>
              </span>
              {unreadCount > 0 && (
                <span className="inline-flex min-w-6 items-center justify-center rounded-full bg-yak-danger px-1.5 py-0.5 text-xs font-bold leading-none text-white">
                  {unreadCount}
                </span>
              )}
            </Link>

            <div className="space-y-2 border-t border-yak-border pt-3">
              <Link
                href={user?.is_moderator ? "/moderator" : "/login?tab=moderator"}
                onClick={() => setMenuOpen(false)}
                className="yak-button yak-button--ghost w-full justify-start rounded-xl px-3.5 text-base font-medium"
              >
                <ShieldCheck size={18} aria-hidden />
                <span>{t(lang, user?.is_moderator ? "navModerator" : "footerModeratorLogin")}</span>
              </Link>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenHelp();
                }}
                className="yak-button yak-button--ghost w-full justify-start rounded-xl px-3.5 text-base font-medium"
              >
                <HelpCircle size={18} aria-hidden />
                <span>{t(lang, "footerHelp")}</span>
              </button>

              <AccessibilityButton className="w-full justify-start rounded-xl border-yak-border bg-yak-surface px-3.5 text-base text-yak-text hover:border-yak-primary hover:text-yak-primary" />
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-yak-border pt-3">
              <span className="text-sm font-medium text-yak-text-2">{t(lang, "sidebarLangLabel")}</span>
              <div
                role="group"
                aria-label={t(lang, "langToggle")}
                className="inline-flex min-h-12 items-center overflow-hidden rounded-lg border border-yak-border bg-yak-surface-soft"
              >
                {(["ru", "sah"] as const).map((code) => {
                  const active = lang === code;
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setLang(code)}
                      aria-pressed={active}
                      className={`min-h-12 min-w-12 cursor-pointer px-3 text-sm font-bold transition-colors ${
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
            </div>

            {user && (
              <button
                type="button"
                onClick={handleLogout}
                className="yak-button yak-button--ghost w-full rounded-xl"
              >
                <LogOut size={18} aria-hidden />
                <span>{t(lang, "navLogout")}</span>
              </button>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
