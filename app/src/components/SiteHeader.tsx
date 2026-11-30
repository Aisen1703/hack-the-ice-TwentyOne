"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, ShieldCheck, User } from "lucide-react";
import { AccessibilityButton } from "@/components/accessibility/AccessibilityPanel";
import { useApp } from "@/providers/AppProvider";
import { t } from "@/lib/i18n";

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { lang, toggleLang, user, logout } = useApp();

  const navItems = [
    { href: "/votes", label: t(lang, "navVotes") },
    { href: "/map", label: t(lang, "navMap") },
    { href: "/results", label: t(lang, "navResults") },
    { href: "/rating", label: t(lang, "navRating") },
    { href: "/moderator", label: t(lang, "navModerator") },
  ];

  function handleLogout() {
    logout();
    router.push("/");
  }

  return (
    <header className="bg-white border-b border-[#E5E7EB]">
      <div className="yak-container flex flex-wrap items-center justify-between gap-3 py-2.5">
        <Link href="/" className="flex items-center gap-2.5 font-bold text-[#0052CC]">
          <img
            src="/images/yakutsk-logo.png"
            alt="Герб Якутска"
            width={32}
            height={36}
            data-keep-visible="true"
            className="h-9 w-auto shrink-0 object-contain"
          />
          <span className="tracking-tight">{t(lang, "brand")}</span>
        </Link>

        <nav className="flex flex-wrap items-center gap-3 text-sm font-medium">
          {navItems.map((item) => {
            const active = pathname === item.href || pathname?.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`px-2.5 py-1.5 rounded-lg transition-colors ${
                  active
                    ? "bg-[#EBF3FF] text-[#0052CC] font-semibold"
                    : "text-[#1F2937] hover:text-[#0052CC]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <AccessibilityButton />
          <button
            type="button"
            className="yak-button border border-[#D1D5DB] bg-white text-[#111827]"
            onClick={toggleLang}
            aria-label="Переключить язык Русский / Саха тыла"
          >
            {lang === "ru" ? "RU / SA" : "SA / RU"}
          </button>

          {user ? (
            <>
              <Link
                className="yak-button border border-[#0052CC] bg-[#EBF3FF] text-[#0052CC] gap-1.5"
                href={user.is_moderator ? "/moderator" : "/profile"}
              >
                {user.is_moderator ? <ShieldCheck size={16} /> : <User size={16} />}
                <span>
                  {user.is_moderator
                    ? t(lang, "navModerator")
                    : `${t(lang, "navProfile")} (${user.points})`}
                </span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="yak-button border border-[#D1D5DB] bg-white text-[#374151] gap-1.5"
                title={t(lang, "navLogout")}
              >
                <LogOut size={16} aria-hidden />
                <span>{t(lang, "navLogout")}</span>
              </button>
            </>
          ) : (
            <Link
              className="yak-button bg-[#0052CC] text-white hover:bg-[#0043A8]"
              href="/login"
            >
              {t(lang, "navLogin")}
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
