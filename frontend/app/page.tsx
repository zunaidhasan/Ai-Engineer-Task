"use client";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { getStats } from "@/lib/api";
import { Badge, Card, Empty, ErrorBox, Loading, Stat } from "@/components/ui";

const COLORS = ["#4f46e5", "#0891b2", "#059669", "#d97706", "#dc2626", "#7c3aed", "#64748b"];

export default function Dashboard() {
  const { data, isLoading, error } = useQuery({ queryKey: ["stats"], queryFn: getStats, refetchInterval: 5000 });
  if (isLoading) return <Loading label="Loading dashboard…" />;
  if (error || !data) return <ErrorBox error={error} />;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="text-sm text-gray-500">Document processing overview — live from the backend API.</p>
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Total documents" value={data.total_documents} />
        <Stat label="Processed" value={data.processed_documents} sub={`${data.success_rate}% success rate`} />
        <Stat label="Pending" value={data.pending_documents} />
        <Stat label="Failed" value={data.failed_documents} />
        <Stat label="Extracted invoices" value={data.extracted_invoices} />
        <Stat label="Validation issues" value={data.validation_issues} />
        <Stat label="Duplicate invoices" value={data.duplicate_invoices} />
        <Stat label="Success rate" value={`${data.success_rate}%`} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Processing activity (jobs per day)">
          {data.activity?.length ? (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.activity}>
                  <XAxis dataKey="date" fontSize={11} />
                  <YAxis fontSize={11} allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="jobs" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : <Empty label="No job activity yet — upload a document to begin." />}
        </Card>
        <Card title="Documents by type">
          {data.by_type?.length ? (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={data.by_type} dataKey="count" nameKey="type" outerRadius={80} label>
                    {data.by_type.map((d: any, i: number) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : <Empty label="No documents yet." />}
        </Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Recent uploads">
          {data.recent_uploads?.length ? (
            <ul className="divide-y divide-gray-100">
              {data.recent_uploads.map((d: any) => (
                <li key={d.id} className="flex items-center justify-between py-2">
                  <Link href={`/documents/${d.id}`} className="text-sm font-medium text-indigo-700 hover:underline">{d.original_filename}</Link>
                  <Badge value={d.status} />
                </li>
              ))}
            </ul>
          ) : <Empty label="No uploads yet. Go to Upload to add documents." />}
        </Card>
        <Card title="Recent validation alerts">
          {data.recent_alerts?.length ? (
            <ul className="divide-y divide-gray-100">
              {data.recent_alerts.map((e: any) => (
                <li key={e.id} className="py-2 text-sm">
                  <span className="font-medium text-red-700">{e.rule}</span>
                  <span className="text-gray-500"> · {e.field}: {e.message}</span>
                </li>
              ))}
            </ul>
          ) : <Empty label="No validation alerts." />}
        </Card>
      </div>
    </div>
  );
}
