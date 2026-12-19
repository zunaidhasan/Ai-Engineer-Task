"use client";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, CartesianGrid,
} from "recharts";
import { ArrowRight, UploadCloud } from "lucide-react";
import { formatDateTime, getStats, humanize } from "@/lib/api";
import { Badge, btnPrimary, btnSecondary, Card, Empty, ErrorBox, Loading, PageHeader, Stat } from "@/components/ui";
import { ValidationIssueRow } from "@/components/validation";

const COLORS = ["#4f46e5", "#0891b2", "#059669", "#d97706", "#dc2626", "#7c3aed", "#64748b"];

const CHART_TOOLTIP = {
  contentStyle: { borderRadius: 12, borderColor: "#e5e7eb", fontSize: 12, boxShadow: "0 4px 12px rgba(0,0,0,0.06)" },
  labelStyle: { color: "#111827", fontWeight: 600 },
};

export default function Dashboard() {
  const { data, isLoading, error } = useQuery({ queryKey: ["stats"], queryFn: getStats, refetchInterval: 5000 });

  if (isLoading) return <Loading label="Loading dashboard…" />;
  if (error || !data) return <ErrorBox error={error} title="Could not load dashboard" />;

  const byType: any[] = data.by_type || [];
  const typeTotal = byType.reduce((sum, d) => sum + (d.count || 0), 0);
  const alerts: any[] = data.recent_alerts || [];
  const uploads: any[] = data.recent_uploads || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description="Live overview of document processing, extraction, and validation."
        actions={
          <>
            <Link href="/review" className={btnSecondary}>
              Review queue
            </Link>
            <Link href="/upload" className={btnPrimary}>
              <UploadCloud size={15} aria-hidden="true" /> Upload documents
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label="Total documents" value={data.total_documents} href="/documents" />
        <Stat label="Processed" value={data.processed_documents} sub={`${data.success_rate}% success rate`} href="/documents" />
        <Stat label="Pending" value={data.pending_documents} sub={data.pending_documents ? "Queued or processing" : "Nothing in the queue"} href="/jobs" />
        <Stat label="Failed" value={data.failed_documents} sub={data.failed_documents ? "Retry from Job Monitoring" : "No failures"} href="/jobs" />
        <Stat label="Extracted invoices" value={data.extracted_invoices} href="/invoices" />
        <Stat label="Validation issues" value={data.validation_issues} sub={data.validation_issues ? "Open items to review" : "All clear"} href="/validation" />
        <Stat label="Duplicate invoices" value={data.duplicate_invoices} href="/invoices" />
        <Stat label="Success rate" value={`${data.success_rate}%`} sub="Completed / processed documents" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Processing activity" description="Jobs per day">
          {data.activity?.length ? (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.activity} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="date" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#6b7280" }} />
                  <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#6b7280" }} />
                  <Tooltip cursor={{ fill: "rgba(79,70,229,0.06)" }} {...CHART_TOOLTIP} />
                  <Bar dataKey="jobs" name="Jobs" fill="#4f46e5" radius={[4, 4, 0, 0]} maxBarSize={48} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <Empty label="No job activity yet — upload a document to begin." />
          )}
        </Card>

        <Card title="Documents by type">
          {byType.length ? (
            <div className="flex flex-col items-center gap-3 sm:flex-row sm:gap-6">
              <div className="h-48 w-full max-w-[240px] shrink-0 sm:h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={byType} dataKey="count" nameKey="type" innerRadius={46} outerRadius={74} paddingAngle={2}>
                      {byType.map((d: any, i: number) => (
                        <Cell key={d.type ?? i} fill={COLORS[i % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip {...CHART_TOOLTIP} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="w-full flex-1 space-y-2">
                {byType.map((d: any, i: number) => (
                  <li key={d.type ?? i} className="flex items-center justify-between gap-3 text-sm">
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: COLORS[i % COLORS.length] }}
                      />
                      <span className="truncate font-medium text-gray-700">{humanize(d.type || "unknown")}</span>
                    </span>
                    <span className="shrink-0 tabular-nums text-gray-500">
                      {d.count}
                      <span className="ml-1 text-xs text-gray-400">
                        ({typeTotal ? Math.round((d.count / typeTotal) * 100) : 0}%)
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <Empty label="No documents yet." />
          )}
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card
          title="Recent uploads"
          actions={
            <Link href="/documents" className="inline-flex items-center gap-1 rounded text-xs font-medium text-indigo-700 hover:underline">
              View all <ArrowRight size={13} aria-hidden="true" />
            </Link>
          }
        >
          {uploads.length ? (
            <ul className="max-h-80 divide-y divide-gray-100 overflow-y-auto">
              {uploads.map((d: any) => (
                <li key={d.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <Link href={`/documents/${d.id}`} className="block truncate text-sm font-medium text-indigo-700 hover:underline">
                      {d.original_filename}
                    </Link>
                    <div className="text-xs text-gray-500">{formatDateTime(d.created_at)}</div>
                  </div>
                  <Badge value={d.status} className="shrink-0" />
                </li>
              ))}
            </ul>
          ) : (
            <Empty label="No uploads yet. Go to Upload to add documents." />
          )}
        </Card>

        <Card
          title={`Recent validation alerts${alerts.length ? ` (${alerts.length})` : ""}`}
          actions={
            <Link href="/validation" className="inline-flex items-center gap-1 rounded text-xs font-medium text-indigo-700 hover:underline">
              Validation Center <ArrowRight size={13} aria-hidden="true" />
            </Link>
          }
        >
          {alerts.length ? (
            <ul className="max-h-80 divide-y divide-gray-100 overflow-y-auto">
              {alerts.map((e: any) => (
                <ValidationIssueRow key={e.id} issue={e} href={e.invoice_id ? `/invoices/${e.invoice_id}` : undefined} />
              ))}
            </ul>
          ) : (
            <Empty label="No validation alerts." />
          )}
        </Card>
      </div>
    </div>
  );
}
