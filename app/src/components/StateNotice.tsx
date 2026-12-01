import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Inbox } from "lucide-react";

const VARIANTS = {
  empty: { Icon: Inbox, box: "border-yak-border bg-yak-surface", icon: "bg-yak-primary-50 text-yak-primary" },
  error: { Icon: AlertTriangle, box: "border-yak-danger/40 bg-yak-danger-bg", icon: "bg-yak-surface text-yak-danger" },
  success: { Icon: CheckCircle2, box: "border-yak-success/40 bg-yak-success-bg", icon: "bg-yak-surface text-yak-success" },
};

/** Empty / error / success block (FR-006). All texts come from i18n.ts via props. */
export function StateNotice({
  variant,
  title,
  text,
  action,
  className = "",
}: {
  variant: keyof typeof VARIANTS;
  title: string;
  text?: string;
  action?: ReactNode;
  className?: string;
}) {
  const v = VARIANTS[variant];
  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      className={`flex flex-col items-center gap-3 rounded-xl border p-6 text-center ${v.box} ${className}`}
    >
      <span aria-hidden className={`flex h-12 w-12 items-center justify-center rounded-full ${v.icon}`}>
        <v.Icon size={24} />
      </span>
      <p className="text-lg font-bold text-yak-text">{title}</p>
      {text && <p className="max-w-xl text-base text-yak-text-2">{text}</p>}
      {action && <div className="flex flex-wrap justify-center gap-3">{action}</div>}
    </div>
  );
}
