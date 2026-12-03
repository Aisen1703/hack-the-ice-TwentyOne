"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ChevronsLeft,
  ChevronsRight,
  HelpCircle,
  Home,
  LogOut,
  MapPin,
  Newspaper,
  Plus,
  ShieldCheck,
  ThumbsUp,
  Trophy,
  User,
} from "lucide-react";
import { AccessibilityButton } from "@/components/accessibility/AccessibilityPanel";
import { YakutskShieldLogo } from "@/components/YakutskShieldLogo";
import { t, tf } from "@/lib/i18n";
import { useAccessibility } from "@/providers/AccessibilityProvider";
import { useApp } from "@/providers/AppProvider";

const COLLAPSE_KEY = "yakutsk_sidebar_collapsed_v1";

export function AppSidebar({
  onOpenPropose,
  onOpenHelp,
}: {
  onOpenPropose: () => void;
  onOpenHelp: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { lang, setLang, toggleLang, user, logout } = useApp();
  const a11y = useAccessibility();
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(COLLAPSE_KEY) === "1") {
        setCollapsed(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0");
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }

  function handleLogout() {
    logout();
    router.push("/");
  }

  // Enlarged GOST font (125/150%) moves navigation into the drawer below 2xl so workspace never cramps.
  const big = a11y.enabled && a11y.fontSize > 100;
  const visibilityClass = big ? "hidden 2xl:flex" : "hidden lg:flex";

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
  const cabinetAriaLabel =
    unreadCount > 0 ? `${cabinetTitle}. ${tf(lang, "headerUnreadAria", { n: unreadCount })}` : cabinetTitle;

  const navItems = [
    { href: "/", label: t(lang, "navHome"), Icon: Home },
    { href: "/votes", label: t(lang, "navEvaluate"), Icon: ThumbsUp },
    { href: "/map", label: t(lang, "navMap"), Icon: MapPin },
    { href: "/results", label: t(lang, "navResults"), Icon: Newspaper },
    { href: "/rating", label: t(lang, "navRating"), Icon: Trophy },
  ];

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    if (href === "/votes") {
      return pathname === "/votes" || pathname?.startsWith("/votes/") || pathname?.startsWith("/ideas/");
    }
    return pathname === href || pathname?.startsWith(`${href}/`);
  };

  return (
    <aside
      data-no-print="true"
      aria-label={t(lang, "navMain")}
      className={`${visibilityClass} sticky top-0 h-dvh self-start shrink-0 flex-col justify-between overflow-y-auto border-r border-yak-border bg-yak-sidebar-bg transition-[width] duration-200 ${
        collapsed ? "w-[76px] px-2 py-4" : "w-[240px] px-3 py-4"
      }`}
    >
      <div className="space-y-3">
        {/* Dark profile / login card */}
        <div className="flex items-stretch gap-1">
          <Link
            href={cabinetHref}
            aria-label={cabinetAriaLabel}
            title={collapsed ? cabinetTitle : undefined}
            className={`relative flex min-h-14 min-w-0 flex-1 items-center gap-2.5 rounded-xl bg-yak-profile-card-bg text-white no-underline transition-opacity hover:opacity-95 ${
              collapsed ? "justify-center px-2 py-2" : "px-3 py-2.5"
            }`}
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
            {!collapsed && (
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold leading-tight text-white">
                  {cabinetTitle}
                </span>
                <span className="block truncate text-xs leading-tight text-white/80">
                  {cabinetSub}
                </span>
              </span>
            )}
            {unreadCount > 0 && (
              <span
                aria-hidden="true"
                className={`inline-flex min-w-6 items-center justify-center rounded-full border border-yak-danger bg-yak-danger px-1.5 py-0.5 text-xs font-bold leading-none text-white ${
                  collapsed ? "absolute -right-1 -top-1" : "shrink-0"
                }`}
              >
                {unreadCount}
              </span>
            )}
          </Link>

          {!collapsed && user && (
            <button
              type="button"
              onClick={handleLogout}
              aria-label={t(lang, "navLogout")}
              title={t(lang, "navLogout")}
              className="flex min-h-12 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-yak-border bg-yak-surface text-yak-text-2 transition-colors hover:border-yak-primary hover:text-yak-primary"
            >
              <LogOut size={16} aria-hidden />
            </button>
          )}
        </div>

        {/* Collapse / expand sidebar */}
        <button
          type="button"
          onClick={toggleCollapsed}
          aria-expanded={!collapsed}
          aria-label={collapsed ? t(lang, "sidebarExpand") : t(lang, "sidebarCollapse")}
          title={collapsed ? t(lang, "sidebarExpand") : t(lang, "sidebarCollapse")}
          className={`flex min-h-12 w-full cursor-pointer items-center gap-2 rounded-xl border border-yak-border bg-yak-surface text-sm font-semibold text-yak-text-2 transition-colors hover:border-yak-primary hover:text-yak-primary ${
            collapsed ? "justify-center px-0" : "justify-center px-3"
          }`}
        >
          {collapsed ? <ChevronsRight size={18} aria-hidden /> : <ChevronsLeft size={18} aria-hidden />}
          {!collapsed && <span>{t(lang, "sidebarCollapse")}</span>}
        </button>

        {/* Primary accent CTA: Propose idea */}
        <button
          type="button"
          onClick={onOpenPropose}
          aria-label={t(lang, "navProposeShort")}
          title={collapsed ? t(lang, "navProposeShort") : undefined}
          className={`yak-button yak-button--primary w-full rounded-xl text-sm font-bold ${
            collapsed ? "px-0" : "px-4"
          }`}
        >
          {collapsed ? <Plus size={20} aria-hidden /> : <span>{t(lang, "navProposeShort")}</span>}
        </button>

        {/* 5 main navigation sections */}
        <nav aria-label={t(lang, "navMain")} className="space-y-1 pt-1">
          {navItems.map(({ href, label, Icon }) => {
            const active = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                title={collapsed ? label : undefined}
                className={`flex min-h-12 items-center gap-3 rounded-xl text-sm font-semibold no-underline transition-colors ${
                  collapsed ? "justify-center px-0" : "px-3.5"
                } ${
                  active
                    ? "bg-yak-primary-50 font-bold text-yak-primary"
                    : "text-yak-text-2 hover:bg-yak-workspace-bg hover:text-yak-text"
                }`}
              >
                <Icon size={18} aria-hidden className="shrink-0" />
                {!collapsed && <span className="truncate">{label}</span>}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Bottom utility area */}
      <div className="mt-4 space-y-2 border-t border-yak-border pt-3">
        <Link
          href={user?.is_moderator ? "/moderator" : "/login?tab=moderator"}
          title={collapsed ? t(lang, user?.is_moderator ? "navModerator" : "footerModeratorLogin") : undefined}
          className={`flex min-h-12 items-center gap-2.5 rounded-xl text-sm font-medium text-yak-text-2 no-underline transition-colors hover:bg-yak-workspace-bg hover:text-yak-primary ${
            collapsed ? "justify-center px-0" : "px-3"
          }`}
        >
          <ShieldCheck size={18} aria-hidden className="shrink-0" />
          {!collapsed && (
            <span className="truncate">
              {t(lang, user?.is_moderator ? "navModerator" : "footerModeratorLogin")}
            </span>
          )}
        </Link>

        <button
          type="button"
          onClick={onOpenHelp}
          aria-label={t(lang, "footerHelp")}
          title={collapsed ? t(lang, "footerHelp") : undefined}
          className={`flex min-h-12 w-full cursor-pointer items-center gap-2.5 rounded-xl text-sm font-medium text-yak-text-2 transition-colors hover:bg-yak-workspace-bg hover:text-yak-primary ${
            collapsed ? "justify-center px-0" : "px-3"
          }`}
        >
          <HelpCircle size={18} aria-hidden className="shrink-0" />
          {!collapsed && <span className="truncate">{t(lang, "footerHelp")}</span>}
        </button>

        <AccessibilityButton
          iconOnly={collapsed}
          className={`w-full rounded-xl border-transparent bg-transparent text-sm font-medium text-yak-primary hover:bg-yak-primary-50 ${
            collapsed ? "justify-center px-0" : "justify-start px-3 text-left"
          }`}
        />

        {/* Language switcher RU | SA */}
        {collapsed ? (
          <button
            type="button"
            onClick={toggleLang}
            aria-label={t(lang, "langToggle")}
            title={t(lang, "langToggle")}
            className="yak-button yak-button--ghost w-full rounded-xl px-0 text-sm font-bold"
          >
            {lang === "ru" ? "RU" : "SA"}
          </button>
        ) : (
          <div className="flex items-center justify-between gap-2 px-2 py-1">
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
        )}

        {/* Official Yakutsk emblem + platform title (no demo label) */}
        <Link
          href="/"
          className={`flex min-h-12 items-center gap-2.5 rounded-xl border-t border-yak-border pt-3 text-yak-brand-ink no-underline ${
            collapsed ? "justify-center px-0" : "px-2"
          }`}
        >
          <YakutskShieldLogo size={34} title={t(lang, "logoAlt")} />
          {!collapsed && (
            <span className="min-w-0">
              <span className="block truncate text-sm font-extrabold leading-tight text-yak-brand-ink">
                {t(lang, "brand")}
              </span>
              <span className="block truncate text-xs leading-tight text-yak-text-2">
                {t(lang, "sidebarPlatformSubtitle")}
              </span>
            </span>
          )}
        </Link>
      </div>
    </aside>
  );
}
