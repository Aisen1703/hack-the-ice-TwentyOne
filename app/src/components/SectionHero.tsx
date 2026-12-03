"use client";

import React from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { YakutskCrystalWatermark } from "@/components/YakutskShieldLogo";

export function SectionHero({
  homeLabel,
  currentLabel,
  kicker,
  title,
  subtitle,
  ctaHref,
  ctaLabel,
}: {
  homeLabel: string;
  currentLabel: string;
  kicker: string;
  title: string;
  subtitle: string;
  ctaHref?: string;
  ctaLabel?: string;
}) {
  return (
    <section className="yak-section-hero py-10 sm:py-12">
      <YakutskCrystalWatermark className="absolute -left-10 -top-6 h-[125%] w-auto sm:-left-4" />
      <div className="yak-container relative space-y-4">
        <nav aria-label={currentLabel} className="flex flex-wrap items-center gap-1.5 text-sm text-yak-text-2">
          <Link href="/" className="inline-flex min-h-10 items-center font-medium hover:text-yak-primary hover:underline">
            {homeLabel}
          </Link>
          <ChevronRight size={14} aria-hidden className="shrink-0 opacity-60" />
          <span className="font-semibold text-yak-text">{currentLabel}</span>
        </nav>

        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 max-w-2xl space-y-2">
            <p className="text-xs font-bold uppercase tracking-[0.06em] text-yak-primary">{kicker}</p>
            <h1 className="text-3xl font-bold tracking-tight text-yak-text break-words lg:text-[42px] lg:leading-[1.15]">
              {title}
            </h1>
            <p className="text-base leading-relaxed text-yak-text-2 sm:text-lg">{subtitle}</p>
          </div>

          {ctaHref && ctaLabel && (
            <Link href={ctaHref} className="yak-button yak-button--primary shrink-0 rounded-md px-6 text-base">
              {ctaLabel}
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
