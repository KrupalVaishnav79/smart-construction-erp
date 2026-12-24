import React, { useEffect } from "react";
import { X } from "lucide-react";

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  maxWidth = "max-w-2xl",
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div
        className={`flex max-h-[90vh] w-full ${maxWidth} flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl`}
      >
        <div className="flex items-start justify-between border-b border-slate-200 bg-slate-50 px-6 py-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">{title}</h3>
            {subtitle && (
              <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto p-6">{children}</div>
      </div>
    </div>
  );
}

const BADGE_STYLES: Record<string, string> = {
  ACTIVE: "bg-emerald-100 text-emerald-800 border-emerald-200",
  POSTED: "bg-emerald-100 text-emerald-800 border-emerald-200",
  APPROVED: "bg-emerald-100 text-emerald-800 border-emerald-200",
  PAID: "bg-emerald-100 text-emerald-800 border-emerald-200",
  PRESENT: "bg-emerald-100 text-emerald-800 border-emerald-200",
  OK: "bg-emerald-100 text-emerald-800 border-emerald-200",
  WON: "bg-emerald-100 text-emerald-800 border-emerald-200",
  RELEASED: "bg-slate-100 text-slate-700 border-slate-200",
  SUBMITTED: "bg-blue-100 text-blue-800 border-blue-200",
  GENERATED: "bg-blue-100 text-blue-800 border-blue-200",
  CHECKED_IN: "bg-blue-100 text-blue-800 border-blue-200",
  BILLED: "bg-indigo-100 text-indigo-800 border-indigo-200",
  PREPARATION: "bg-amber-100 text-amber-800 border-amber-200",
  HALF_DAY: "bg-amber-100 text-amber-800 border-amber-200",
  WARNING: "bg-amber-100 text-amber-800 border-amber-200",
  WARNING_15D: "bg-amber-100 text-amber-800 border-amber-200",
  UPCOMING_30D: "bg-amber-100 text-amber-800 border-amber-200",
  ON_HOLD: "bg-amber-100 text-amber-800 border-amber-200",
  EXCEEDED: "bg-red-100 text-red-800 border-red-200",
  CRITICAL_7D: "bg-red-100 text-red-800 border-red-200",
  EXPIRED: "bg-red-100 text-red-800 border-red-200",
  REJECTED: "bg-red-100 text-red-800 border-red-200",
  RETURNED: "bg-red-100 text-red-800 border-red-200",
  ABSENT: "bg-red-100 text-red-800 border-red-200",
  SUSPENDED: "bg-red-100 text-red-800 border-red-200",
  LOST: "bg-slate-200 text-slate-700 border-slate-300",
  COMPLETED: "bg-teal-100 text-teal-800 border-teal-200",
};

export function StatusBadge({
  status,
  label,
}: {
  status: string;
  label?: string;
}) {
  const cls =
    BADGE_STYLES[status] ?? "bg-slate-100 text-slate-700 border-slate-200";
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold tracking-wide ${cls}`}
    >
      {label ?? status}
    </span>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-slate-900">
          {title}
        </h2>
        <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
