"use client";

import React from "react";
import { HelpCircle, Lightbulb, Phone, Receipt, ShieldCheck } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { t } from "@/lib/i18n";
import { useApp } from "@/providers/AppProvider";

export function HelpDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { lang } = useApp();

  const steps = [
    {
      Icon: Lightbulb,
      title: t(lang, "helpStep1Title"),
      text: t(lang, "helpStep1Text"),
    },
    {
      Icon: ShieldCheck,
      title: t(lang, "helpStep2Title"),
      text: t(lang, "helpStep2Text"),
    },
    {
      Icon: Receipt,
      title: t(lang, "helpStep3Title"),
      text: t(lang, "helpStep3Text"),
    },
    {
      Icon: Phone,
      title: t(lang, "helpStep4Title"),
      text: t(lang, "helpStep4Text"),
    },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto border border-yak-border bg-yak-surface p-6 text-yak-text sm:max-w-xl sm:p-8">
        <DialogHeader className="space-y-2 pr-8">
          <DialogTitle className="flex items-center gap-2.5 text-xl font-bold text-yak-text sm:text-2xl">
            <HelpCircle size={24} aria-hidden className="shrink-0 text-yak-primary" />
            <span>{t(lang, "helpTitle")}</span>
          </DialogTitle>
          <DialogDescription className="text-base leading-relaxed text-yak-text-2">
            {t(lang, "helpIntro")}
          </DialogDescription>
        </DialogHeader>

        <ul className="space-y-3 py-2">
          {steps.map(({ Icon, title, text }) => (
            <li
              key={title}
              className="flex items-start gap-3.5 rounded-xl border border-yak-border bg-yak-workspace-bg p-4"
            >
              <span
                aria-hidden
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-yak-primary-50 text-yak-primary"
              >
                <Icon size={20} />
              </span>
              <div className="min-w-0 space-y-1">
                <h3 className="text-base font-bold text-yak-text">{title}</h3>
                <p className="text-sm leading-relaxed text-yak-text-2 sm:text-base">{text}</p>
              </div>
            </li>
          ))}
        </ul>

        <DialogFooter className="border-t border-yak-border bg-transparent px-0 pb-0 pt-3">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="yak-button yak-button--primary w-full sm:w-auto"
          >
            {t(lang, "proposeClose")}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
