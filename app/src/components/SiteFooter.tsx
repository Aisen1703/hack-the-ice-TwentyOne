"use client";

import { useApp } from "@/providers/AppProvider";
import { t } from "@/lib/i18n";

export function SiteFooter() {
  const { lang } = useApp();
  return (
    <footer className="border-t border-[#E5E7EB] bg-white mt-auto">
      <div className="yak-container py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#4B5563]">
        <span>{t(lang, "brandFull")}</span>
        <span>TwentyOne · 15 округов · RU / Саха тыла</span>
      </div>
    </footer>
  );
}
