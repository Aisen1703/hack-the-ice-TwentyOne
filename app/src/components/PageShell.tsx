import React from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { FloatingWidgets } from "@/components/FloatingWidgets";

export function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col bg-white text-[#282828]">
      <SiteHeader />
      <main className="flex-1 w-full">{children}</main>
      <SiteFooter />
      <FloatingWidgets />
    </div>
  );
}
