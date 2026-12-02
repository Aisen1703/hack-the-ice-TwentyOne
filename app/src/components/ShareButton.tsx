"use client";

import { useEffect, useState } from "react";
import { Check, Share2 } from "lucide-react";
import { t } from "@/lib/i18n";
import { copyTextToClipboard } from "@/lib/utils";
import { useApp } from "@/providers/AppProvider";

/** Share button: Web Share on touch devices, clipboard copy with confirmation on desktop. */
export function ShareButton({
  path,
  title,
  text,
  className = "",
}: {
  path: string;
  title: string;
  text?: string;
  className?: string;
}) {
  const { lang } = useApp();
  const [status, setStatus] = useState<"idle" | "copied" | "error">("idle");

  useEffect(() => {
    if (status === "idle") return;
    const timer = setTimeout(() => setStatus("idle"), 2600);
    return () => clearTimeout(timer);
  }, [status]);

  async function handleShare() {
    const url =
      typeof window !== "undefined" ? new URL(path, window.location.origin).toString() : path;
    const isCoarsePointer =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(pointer: coarse)").matches;

    if (isCoarsePointer && typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title, text, url });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }
        // Fall through to clipboard copy if system share fails.
      }
    }

    const copied = await copyTextToClipboard(url);
    setStatus(copied ? "copied" : "error");
  }

  return (
    <div className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => void handleShare()}
        aria-label={`${t(lang, "shareButton")}: ${title}`}
        className={`yak-button yak-button--ghost min-h-12 px-3.5 text-sm ${className}`}
      >
        {status === "copied" ? (
          <Check size={18} aria-hidden className="shrink-0 text-yak-success" />
        ) : (
          <Share2 size={18} aria-hidden className="shrink-0" />
        )}
        <span>{status === "copied" ? t(lang, "shareCopied") : t(lang, "shareButton")}</span>
      </button>
      {status === "error" && (
        <span role="alert" className="text-sm font-medium text-yak-danger">
          {t(lang, "shareCopyFailed")}
        </span>
      )}
    </div>
  );
}
