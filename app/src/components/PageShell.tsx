import React from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";

export function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-yak-bg text-yak-text">
      <SiteHeader />
      <div aria-hidden data-decorative-media="true" className="yak-ornament-band opacity-25" />
      <main className="w-full flex-1">{children}</main>
      <SiteFooter />
    </div>
  );
}
