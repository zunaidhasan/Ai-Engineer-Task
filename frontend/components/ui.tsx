import { STATUS_COLORS } from "@/lib/api";

export function Badge({ value }: { value?: string | null }) {
  if (!value) return <span className="text-gray-400">—</span>;
  const cls = STATUS_COLORS[value] || "bg-gray-100 text-gray-700";
  return <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${cls}`}>{value}</span>;
}

export function Card({ title, children, className = "" }: { title?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-xl border border-gray-200 bg-white shadow-sm ${className}`}>
      {title && <div className="border-b border-gray-100 px-4 py-3 text-sm font-semibold text-gray-800">{title}</div>}
      <div className="p-4">{children}</div>
    </div>
  );
}

export function Stat({ label, value, sub }: { label: string; value: any; sub?: string }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="text-xs font-medium uppercase tracking-wide text-gray-500">{label}</div>
      <div className="mt-1 text-2xl font-bold text-gray-900">{value}</div>
      {sub && <div className="mt-1 text-xs text-gray-400">{sub}</div>}
    </div>
  );
}

export const btnPrimary =
  "inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50";
export const btnSecondary =
  "inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50";
export const inputCls =
  "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500";
export const thCls = "px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-gray-500";
export const tdCls = "px-3 py-2 text-sm text-gray-800";

export function Loading({ label = "Loading…" }: { label?: string }) {
  return <div className="p-8 text-center text-sm text-gray-500">{label}</div>;
}
export function Empty({ label }: { label: string }) {
  return <div className="rounded-lg border border-dashed border-gray-300 p-8 text-center text-sm text-gray-500">{label}</div>;
}
export function ErrorBox({ error }: { error: any }) {
  return (
    <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
      Failed to load data. Is the backend running on http://localhost:8000? ({String(error?.message || error)})
    </div>
  );
}
