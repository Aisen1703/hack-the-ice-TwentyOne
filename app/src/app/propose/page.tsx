"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { PageShell } from "@/components/PageShell";
import { ProposeIdeaForm } from "@/components/ProposeIdeaForm";
import { CATEGORIES, t } from "@/lib/i18n";
import { useApp } from "@/providers/AppProvider";

function ProposeContent() {
  const searchParams = useSearchParams();
  const { lang } = useApp();
  const qCat = searchParams.get("category") ?? undefined;
  const defaultCategory = qCat && CATEGORIES.some((c) => c.code === qCat) ? qCat : undefined;

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-bold text-yak-text sm:text-3xl">{t(lang, "proposeTitle")}</h1>
        <p className="text-base text-yak-text-2">{t(lang, "proposeModalSubtitle")}</p>
      </div>

      <div className="rounded-2xl border border-yak-border bg-yak-surface p-5 shadow-yak-1 sm:p-8">
        <ProposeIdeaForm defaultCategory={defaultCategory} loginNextPath="/propose" />
      </div>
    </div>
  );
}

function ProposeFallback() {
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
      <div className="yak-skeleton h-16" />
      <div className="yak-skeleton h-[560px]" />
    </div>
  );
}

export default function ProposePage() {
  return (
    <PageShell>
      <Suspense fallback={<ProposeFallback />}>
        <ProposeContent />
      </Suspense>
    </PageShell>
  );
}
