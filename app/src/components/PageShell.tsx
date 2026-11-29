import React from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";


export function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col bg-[#F5F7FA] text-[#111827]">
      <SiteHeader />
      <main className="flex-1 w-full">{children}</main>
      <SiteFooter />
      
    </div>
  );
}
