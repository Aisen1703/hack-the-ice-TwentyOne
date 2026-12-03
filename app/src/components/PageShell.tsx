"use client";

import React, { createContext, useContext, useState } from "react";
import { AppSidebar } from "@/components/AppSidebar";
import { HelpDialog } from "@/components/HelpDialog";
import { MobileBottomBar, MobileHeader } from "@/components/MobileBottomBar";
import { ProposeIdeaModal } from "@/components/ProposeIdeaForm";
import { useAccessibility } from "@/providers/AccessibilityProvider";

const ProposeModalContext = createContext<(() => void) | null>(null);

export function useOpenProposeModal() {
  return useContext(ProposeModalContext);
}

export function PageShell({ children }: { children: React.ReactNode }) {
  const [proposeOpen, setProposeOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const a11y = useAccessibility();
  const big = a11y.enabled && a11y.fontSize > 100;

  return (
    <ProposeModalContext.Provider value={() => setProposeOpen(true)}>
      <div className="flex min-h-screen flex-col bg-yak-workspace-bg text-yak-text lg:flex-row">
        <AppSidebar
          onOpenPropose={() => setProposeOpen(true)}
          onOpenHelp={() => setHelpOpen(true)}
        />

        <div className="flex min-h-screen min-w-0 flex-1 flex-col">
          <MobileHeader />
          <main className={`min-w-0 flex-1 bg-yak-workspace-bg ${big ? "pb-36 2xl:pb-0" : "pb-36 lg:pb-0"}`}>
            {children}
          </main>
        </div>

        <MobileBottomBar
          onOpenPropose={() => setProposeOpen(true)}
          onOpenHelp={() => setHelpOpen(true)}
        />

        <ProposeIdeaModal open={proposeOpen} onOpenChange={setProposeOpen} />
        <HelpDialog open={helpOpen} onOpenChange={setHelpOpen} />
      </div>
    </ProposeModalContext.Provider>
  );
}
