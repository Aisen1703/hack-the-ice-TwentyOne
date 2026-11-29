"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import {
  BurgerIcon,
  CrossProjectsShieldIcon,
  DropdownChevronIcon,
  GorodIdeyLogo,
  LoginIcon,
} from "@/components/icons/CrowdIcons";
import { TOP_ECOSYSTEM_LINKS } from "@/lib/seed-data";
import {
  getNotifications,
  getUserProfile,
  loginDemoUser,
  logoutDemoUser,
  markNotificationsRead,
} from "@/lib/api";
import { NotificationItem, UserProfile } from "@/lib/types";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CheckCircle2, LogOut, User } from "lucide-react";

const ABOUT_SUBLINKS = [
  { label: "О платформе", href: "/about/" },
  { label: "Новости", href: "/news/" },
  { label: "Видео", href: "/video/" },
  { label: "Выполненные проекты", href: "/archive/" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [aboutOpen, setAboutOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [user, setUser] = useState<UserProfile>({
    isAuthenticated: false,
    name: "Алексей Соколов",
    points: 1250,
  });
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loginName, setLoginName] = useState("Алексей Соколов");

  useEffect(() => {
    setUser(getUserProfile());
    setNotifications(getNotifications());
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const isActive = (href: string) => {
    const cleanPath = pathname?.replace(/\/$/, "") || "";
    const cleanHref = href.replace(/\/$/, "");
    return cleanPath === cleanHref;
  };

  const isAboutActive = ABOUT_SUBLINKS.some((item) => isActive(item.href));

  function handleOpenNotifications() {
    setNotifOpen(true);
    const updated = markNotificationsRead();
    setNotifications(updated);
  }

  function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    const profile = loginDemoUser(loginName.trim() || "Алексей Соколов");
    setUser(profile);
    setAuthOpen(false);
  }

  function handleLogout() {
    setUser(logoutDemoUser());
    setAuthOpen(false);
  }

  return (
    <>
      {/* Top Moscow ecosystem strip */}
      <div className="mos-topbar-bg bg-[#19172f] w-full h-[56px] max-[834px]:h-[48px]">
        <div className="max-w-[1272px] mx-auto h-full px-6 max-[550px]:px-5 flex items-center justify-between gap-6 md:gap-10 overflow-x-auto no-scrollbar">
          {TOP_ECOSYSTEM_LINKS.map((item) => (
            <a
              key={item.label}
              href={item.href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-white/95 hover:text-white text-[14px] max-[834px]:text-[13px] font-normal whitespace-nowrap shrink-0 transition-opacity"
            >
              {item.label}
            </a>
          ))}
        </div>
      </div>

      {/* Main sticky header */}
      <div className="sticky top-0 z-40 w-full bg-white">
        <div className="max-w-[1272px] mx-auto px-6 max-[550px]:px-5 h-[80px] max-[834px]:h-[64px] flex items-center justify-between gap-6">
          <div className="flex items-center gap-8 lg:gap-10">
            <a
              href="/"
              aria-label="Город идей"
              className="shrink-0 flex items-center"
            >
              <GorodIdeyLogo className="w-[45px] h-[57px] max-[834px]:w-[36px] max-[834px]:h-[46px]" />
            </a>

            {/* Desktop navigation */}
            <ul className="hidden min-[1025px]:flex items-center gap-6 list-none m-0 p-0">
              <li>
                <a
                  href="/propose/"
                  className={`text-[16px] leading-6 whitespace-nowrap transition-colors ${
                    isActive("/propose")
                      ? "text-[#65aae0] font-medium"
                      : "text-[#282828] hover:text-[#65aae0]"
                  }`}
                >
                  Предложить идею
                </a>
              </li>
              <li>
                <a
                  href="/votes/"
                  className={`text-[16px] leading-6 whitespace-nowrap transition-colors ${
                    isActive("/votes")
                      ? "text-[#65aae0] font-medium"
                      : "text-[#282828] hover:text-[#65aae0]"
                  }`}
                >
                  Оценить идею
                </a>
              </li>
              <li>
                <a
                  href="/ideas/"
                  className={`text-[16px] leading-6 whitespace-nowrap transition-colors ${
                    isActive("/ideas")
                      ? "text-[#65aae0] font-medium"
                      : "text-[#282828] hover:text-[#65aae0]"
                  }`}
                >
                  Галерея реализованных идей
                </a>
              </li>
              <li>
                <a
                  href="/specialprojects/"
                  className={`text-[16px] leading-6 whitespace-nowrap transition-colors ${
                    isActive("/specialprojects")
                      ? "text-[#65aae0] font-medium"
                      : "text-[#282828] hover:text-[#65aae0]"
                  }`}
                >
                  Спецпроекты
                </a>
              </li>
              <li>
                <DropdownMenu open={aboutOpen} onOpenChange={setAboutOpen}>
                  <DropdownMenuTrigger
                    aria-label="О нас О платформе Новости Видео Выполненные проекты"
                    className={`inline-flex items-center gap-1.5 text-[16px] leading-6 whitespace-nowrap outline-none cursor-pointer transition-colors ${
                      isAboutActive || aboutOpen
                        ? "text-[#65aae0] font-medium"
                        : "text-[#282828] hover:text-[#65aae0]"
                    }`}
                  >
                    <span>О нас</span>
                    <span className="sr-only">
                      {" О платформе Новости Видео Выполненные проекты"}
                    </span>
                    <DropdownChevronIcon
                      className={`w-4 h-4 transition-transform duration-150 ${
                        aboutOpen ? "rotate-180 text-[#65aae0]" : ""
                      }`}
                    />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="start"
                    sideOffset={16}
                    className="w-[235px] rounded-[16px] bg-white p-4 shadow-[0_8px_24px_rgba(0,0,0,0.12)] ring-1 ring-[#efefef] border-0"
                  >
                    <div className="flex flex-col gap-1">
                      {ABOUT_SUBLINKS.map((sub) => (
                        <DropdownMenuItem
                          key={sub.href}
                          className="p-0 focus:bg-transparent"
                          render={
                            <a
                              href={sub.href}
                              onClick={() => setAboutOpen(false)}
                              className={`w-full px-2 py-2 rounded-[8px] text-[16px] leading-6 transition-colors ${
                                isActive(sub.href)
                                  ? "text-[#65aae0] font-medium bg-[#eefbff]"
                                  : "text-[#282828] hover:text-[#65aae0] hover:bg-[#f7f7f7]"
                              }`}
                            />
                          }
                        >
                          {sub.label}
                        </DropdownMenuItem>
                      ))}
                    </div>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            </ul>
          </div>

          {/* Right actions */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleOpenNotifications}
              aria-label="Уведомления и кросс-проекты"
              className="relative p-1.5 rounded-lg hover:bg-[#f7f7f7] transition-colors cursor-pointer"
            >
              <CrossProjectsShieldIcon className="w-7 h-7" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[#ee4d4d]" />
              )}
            </button>

            <div className="w-px h-6 bg-[#efefef]" aria-hidden="true" />

            <button
              type="button"
              onClick={() => setAuthOpen(true)}
              aria-label={user.isAuthenticated ? "Профиль" : "Войти"}
              className="inline-flex items-center gap-2 p-1.5 rounded-lg text-[#282828] hover:text-[#65aae0] hover:bg-[#f7f7f7] transition-colors cursor-pointer"
            >
              {user.isAuthenticated ? (
                <span className="inline-flex items-center gap-2 text-[14px] font-medium text-[#282828]">
                  <span className="w-7 h-7 rounded-full bg-[#65aae0] text-white flex items-center justify-center text-[12px] font-semibold">
                    {user.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="hidden sm:inline max-w-[130px] truncate">
                    {user.name}
                  </span>
                </span>
              ) : (
                <LoginIcon className="w-6 h-6 text-[#282828]" />
              )}
            </button>

            {/* Mobile / Tablet Sheet trigger */}
            <div className="min-[1025px]:hidden">
              <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
                <SheetTrigger
                  aria-label="Больше"
                  className="p-1.5 rounded-lg text-[#282828] hover:bg-[#f7f7f7] cursor-pointer"
                >
                  <BurgerIcon className="w-5 h-5" />
                </SheetTrigger>
                <SheetContent
                  side="right"
                  className="w-[300px] sm:w-[340px] bg-white p-0 border-l border-[#dedede]"
                >
                  <SheetHeader className="p-5 border-b border-[#efefef] text-left">
                    <SheetTitle className="flex items-center gap-3">
                      <GorodIdeyLogo className="w-8 h-10" />
                      <span className="text-[18px] font-semibold text-[#282828]">
                        Город идей
                      </span>
                    </SheetTitle>
                  </SheetHeader>
                  <div className="flex flex-col p-5 gap-2 overflow-y-auto">
                    <a
                      href="/propose/"
                      onClick={() => setMobileOpen(false)}
                      className={`px-3 py-2.5 rounded-[10px] text-[16px] font-medium ${
                        isActive("/propose")
                          ? "bg-[#eefbff] text-[#65aae0]"
                          : "text-[#282828] hover:bg-[#f7f7f7]"
                      }`}
                    >
                      Предложить идею
                    </a>
                    <a
                      href="/votes/"
                      onClick={() => setMobileOpen(false)}
                      className={`px-3 py-2.5 rounded-[10px] text-[16px] font-medium ${
                        isActive("/votes")
                          ? "bg-[#eefbff] text-[#65aae0]"
                          : "text-[#282828] hover:bg-[#f7f7f7]"
                      }`}
                    >
                      Оценить идею
                    </a>
                    <a
                      href="/ideas/"
                      onClick={() => setMobileOpen(false)}
                      className={`px-3 py-2.5 rounded-[10px] text-[16px] font-medium ${
                        isActive("/ideas")
                          ? "bg-[#eefbff] text-[#65aae0]"
                          : "text-[#282828] hover:bg-[#f7f7f7]"
                      }`}
                    >
                      Галерея реализованных идей
                    </a>
                    <a
                      href="/specialprojects/"
                      onClick={() => setMobileOpen(false)}
                      className={`px-3 py-2.5 rounded-[10px] text-[16px] font-medium ${
                        isActive("/specialprojects")
                          ? "bg-[#eefbff] text-[#65aae0]"
                          : "text-[#282828] hover:bg-[#f7f7f7]"
                      }`}
                    >
                      Спецпроекты
                    </a>

                    <div className="mt-3 pt-3 border-t border-[#efefef]">
                      <div className="px-3 pb-1 text-[12px] font-semibold uppercase tracking-wide text-[#8a8a8a]">
                        О нас
                      </div>
                      {ABOUT_SUBLINKS.map((sub) => (
                        <a
                          key={sub.href}
                          href={sub.href}
                          onClick={() => setMobileOpen(false)}
                          className={`block px-3 py-2 rounded-[10px] text-[15px] ${
                            isActive(sub.href)
                              ? "bg-[#eefbff] text-[#65aae0] font-medium"
                              : "text-[#282828] hover:bg-[#f7f7f7]"
                          }`}
                        >
                          {sub.label}
                        </a>
                      ))}
                    </div>

                    <div className="mt-4 pt-4 border-t border-[#efefef]">
                      <Button
                        type="button"
                        onClick={() => {
                          setMobileOpen(false);
                          setAuthOpen(true);
                        }}
                        className="w-full h-11 rounded-[12px] bg-[#65aae0] hover:bg-[#3c8de2] text-white font-medium uppercase"
                      >
                        {user.isAuthenticated ? "Мой профиль" : "Войти через mos.ru"}
                      </Button>
                    </div>
                  </div>
                </SheetContent>
              </Sheet>
            </div>
          </div>
        </div>
        <div className="w-full h-px bg-[#efefef]" aria-hidden="true" />
      </div>

      {/* Notifications Dialog */}
      <Dialog open={notifOpen} onOpenChange={setNotifOpen}>
        <DialogContent className="sm:max-w-[440px] rounded-[24px] p-6 bg-white">
          <DialogHeader>
            <DialogTitle className="text-[22px] font-semibold text-[#282828]">
              Уведомления и баллы
            </DialogTitle>
            <DialogDescription className="text-[14px] text-[#8a8a8a]">
              Актуальные события и городские активности на платформе «Город идей»
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3 mt-2">
            {notifications.map((item) => (
              <div
                key={item.id}
                className="p-3.5 rounded-[12px] bg-[#f7f7f7] border border-[#efefef]"
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-[14px] font-semibold text-[#282828]">
                    {item.title}
                  </span>
                  <span className="text-[12px] text-[#8a8a8a]">{item.date}</span>
                </div>
                <p className="text-[13px] text-[#575756] leading-5">{item.text}</p>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Auth / Profile Dialog */}
      <Dialog open={authOpen} onOpenChange={setAuthOpen}>
        <DialogContent className="sm:max-w-[420px] rounded-[24px] p-6 bg-white">
          <DialogHeader>
            <DialogTitle className="text-[22px] font-semibold text-[#282828]">
              {user.isAuthenticated ? "Личный кабинет участника" : "Вход на платформу"}
            </DialogTitle>
            <DialogDescription className="text-[14px] text-[#8a8a8a]">
              {user.isAuthenticated
                ? "Управляйте своими предложениями и баллами активности"
                : "Войдите, чтобы предлагать идеи, оставлять комментарии и получать баллы"}
            </DialogDescription>
          </DialogHeader>

          {user.isAuthenticated ? (
            <div className="flex flex-col gap-4 mt-2">
              <div className="flex items-center gap-3 p-4 rounded-[16px] bg-[#eefbff] border border-[#65aae0]/30">
                <div className="w-11 h-11 rounded-full bg-[#65aae0] text-white flex items-center justify-center">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[16px] font-semibold text-[#282828]">
                    {user.name}
                  </div>
                  <div className="text-[14px] text-[#1473e6] font-medium">
                    Баланс: {user.points} баллов
                  </div>
                </div>
              </div>
              <div className="flex gap-3">
                <a
                  href="/votes/?mine=true"
                  onClick={() => setAuthOpen(false)}
                  className="flex-1 inline-flex items-center justify-center h-10 rounded-[10px] bg-[#65aae0] hover:bg-[#3c8de2] text-white text-[14px] font-medium"
                >
                  Мои идеи
                </a>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleLogout}
                  className="h-10 rounded-[10px] border-[#dedede] text-[#575756]"
                >
                  <LogOut className="w-4 h-4 mr-1.5" />
                  Выйти
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleLoginSubmit} className="flex flex-col gap-4 mt-2">
              <div className="flex flex-col gap-1.5">
                <label className="text-[14px] font-medium text-[#282828]">
                  Имя и фамилия
                </label>
                <Input
                  value={loginName}
                  onChange={(e) => setLoginName(e.target.value)}
                  placeholder="Введите имя"
                  className="h-11 rounded-[12px] border-[#dedede]"
                />
              </div>
              <Button
                type="submit"
                className="w-full h-11 rounded-[12px] bg-[#c22222] hover:bg-[#a81c1c] text-white font-semibold uppercase tracking-wide"
              >
                <CheckCircle2 className="w-4 h-4 mr-2" />
                Войти через mos.ru
              </Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
