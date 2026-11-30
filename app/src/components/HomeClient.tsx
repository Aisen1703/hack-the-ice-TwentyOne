"use client";

import Link from "next/link";
import { PageShell } from "./PageShell";
import { useApp } from "@/providers/AppProvider";
import { t } from "@/lib/i18n";

export function HomeClient() {
  const { lang } = useApp();

  const cards = [
    { title: t(lang, "card1Title"), desc: t(lang, "card1Desc") },
    { title: t(lang, "card2Title"), desc: t(lang, "card2Desc") },
    { title: t(lang, "card3Title"), desc: t(lang, "card3Desc") },
  ];

  return (
    <PageShell>
      <div className="yak-container space-y-6 py-6">
        <section className="rounded-xl bg-[#0052CC] text-white p-8">
          <h1 className="text-3xl font-bold leading-tight">{t(lang, "heroTitle")}</h1>
          <p className="my-3 text-white/95 max-w-2xl">{t(lang, "heroDesc")}</p>
          <div className="flex flex-wrap gap-3 mt-5">
            <Link
              className="yak-button bg-white text-[#0052CC] hover:bg-[#EBF3FF]"
              href="/propose"
            >
              {t(lang, "heroCtaPropose")}
            </Link>
            <Link
              className="yak-button border border-white text-white hover:bg-white/10"
              href="/votes"
            >
              {t(lang, "heroCtaVotes")}
            </Link>
          </div>
        </section>

        <div className="grid gap-4 md:grid-cols-3">
          {cards.map((c) => (
            <article className="yak-card" key={c.title}>
              <h2 className="font-bold text-base">{c.title}</h2>
              <p className="mt-2 text-sm text-[#4B5563]">{c.desc}</p>
            </article>
          ))}
        </div>
      </div>
    </PageShell>
  );
}
