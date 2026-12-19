import Link from "next/link";
import { AlertTriangle, ArrowLeft, CheckCircle2, Info, Loader2 } from "lucide-react";
import { humanize, STATUS_COLORS } from "@/lib/api";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2";

export function Badge({ value, className = "", label }: { value?: string | null; className?: string; label?: string }) {
  if (!value) return <span className="text-gray-400">—</span>;
  const cls = STATUS_COLORS[value] || "bg-gray-100 text-gray-700";
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${cls} ${className}`}
    >
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
      {label ?? humanize(value)}
    </span>
  );
}

export function Card({
  title,
  description,
  actions,
  children,
  className = "",
  bodyClassName = "p-4 sm:p-5",
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={`rounded-xl border border-gray-200 bg-white shadow-sm ${className}`}>
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            {title && <h2 className="text-sm font-semibold text-gray-900">{title}</h2>}
            {description && <p className="mt-0.5 text-xs text-gray-500">{description}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

export function Stat({
  label,
  value,
  sub,
  href,
}: {
  label: string;
  value: any;
  sub?: string;
  href?: string;
}) {
  const inner = (
    <>
      <div className="text-xs font-medium uppercase tracking-wide text-gray-500">{label}</div>
      <div className="mt-1.5 text-2xl font-semibold tabular-nums tracking-tight text-gray-900">{value}</div>
      {sub && <div className="mt-1 text-xs text-gray-500">{sub}</div>}
    </>
  );
  const shell = "rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5";
  if (href) {
    return (
      <Link href={href} className={`${shell} block transition hover:border-indigo-200 hover:shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2`}>
        {inner}
      </Link>
    );
  }
  return <div className={shell}>{inner}</div>;
}

export function PageHeader({
  title,
  description,
  actions,
  backHref,
  backLabel,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  backHref?: string;
  backLabel?: string;
}) {
  return (
    <div className="space-y-2">
      {backHref && (
        <Link
          href={backHref}
          className={`-ml-1 inline-flex items-center gap-1 rounded-md px-1 text-sm font-medium text-gray-500 transition-colors hover:text-gray-900 ${FOCUS_RING}`}
        >
          <ArrowLeft size={15} aria-hidden="true" /> {backLabel || "Back"}
        </Link>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="break-words text-2xl font-bold tracking-tight text-gray-900">{title}</h1>
          {description && <p className="mt-1 max-w-3xl text-sm text-gray-500">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

const BTN = `inline-flex items-center justify-center gap-1.5 rounded-lg border text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`;
export const btnPrimary = `${BTN} border-transparent bg-indigo-600 px-3.5 py-2 text-white shadow-sm hover:bg-indigo-700`;
export const btnSecondary = `${BTN} border-gray-300 bg-white px-3.5 py-2 text-gray-700 shadow-sm hover:bg-gray-50`;
export const btnGhost = `${BTN} border-transparent px-2.5 py-1.5 text-gray-600 hover:bg-gray-100 hover:text-gray-900`;
export const btnDanger = `${BTN} border-red-200 bg-white px-3.5 py-2 text-red-700 shadow-sm hover:bg-red-50`;
const BTN_SM = `inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`;
export const btnSecondarySm = `${BTN_SM} border-gray-300 bg-white text-gray-700 shadow-sm hover:bg-gray-50`;
export const btnPrimarySm = `${BTN_SM} border-transparent bg-indigo-600 text-white shadow-sm hover:bg-indigo-700`;

export const inputCls =
  "block w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm transition placeholder:text-gray-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 disabled:bg-gray-100";
export const selectCls = `${inputCls} pr-8`;
export const labelCls = "mb-1 block text-xs font-medium text-gray-600";

export const thCls =
  "whitespace-nowrap px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-gray-500";
export const thRightCls = `${thCls} text-right`;
export const tdCls = "whitespace-nowrap px-3 py-2.5 align-middle text-sm text-gray-700";
export const tdRightCls = `${tdCls} text-right tabular-nums`;
export const trCls = "border-b border-gray-100 last:border-0 hover:bg-gray-50/70";

export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 p-8 text-sm text-gray-500">
      <Loader2 size={16} className="animate-spin text-indigo-600" aria-hidden="true" />
      {label}
    </div>
  );
}

export function Empty({ label, title, action }: { label: string; title?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-gray-300 bg-gray-50/60 px-6 py-10 text-center">
      {title && <p className="text-sm font-medium text-gray-700">{title}</p>}
      <p className="max-w-md text-sm text-gray-500">{label}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function ErrorBox({ error, title = "Something went wrong" }: { error: any; title?: string }) {
  const detail = typeof error === "string" ? error : error?.message || String(error ?? "Unknown error");
  return (
    <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
      <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
      <div className="min-w-0">
        <p className="font-medium">{title}</p>
        <p className="mt-0.5 break-words text-xs text-red-700">{detail}</p>
      </div>
    </div>
  );
}

export function Alert({
  tone = "info",
  children,
}: {
  tone?: "success" | "warning" | "error" | "info";
  children: React.ReactNode;
}) {
  const tones = {
    success: "border-green-200 bg-green-50 text-green-800",
    warning: "border-amber-200 bg-amber-50 text-amber-900",
    error: "border-red-200 bg-red-50 text-red-800",
    info: "border-blue-200 bg-blue-50 text-blue-800",
  };
  const Icon = tone === "success" ? CheckCircle2 : tone === "info" ? Info : AlertTriangle;
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${tones[tone]}`}>
      <Icon size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1 break-words">{children}</div>
    </div>
  );
}
