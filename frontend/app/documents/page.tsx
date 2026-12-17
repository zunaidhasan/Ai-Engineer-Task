"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { getDocs } from "@/lib/api";
import { Badge, btnSecondary, Card, Empty, ErrorBox, inputCls, Loading, tdCls, thCls } from "@/components/ui";

export default function DocumentsPage() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const { data, isLoading, error } = useQuery({
    queryKey: ["documents", q, status],
    queryFn: () => getDocs(1, 100, q, status),
  });
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Documents</h1>
        <p className="text-sm text-gray-500">All uploaded files and their processing state.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <input className={`${inputCls} max-w-xs`} placeholder="Search filename or content…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="rounded-lg border border-gray-300 px-3 py-2 text-sm" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          <option value="queued">queued</option><option value="processing">processing</option>
          <option value="completed">completed</option><option value="partial">partial</option><option value="failed">failed</option>
        </select>
      </div>
      <Card>
        {isLoading ? <Loading /> : error ? <ErrorBox error={error} /> : !data?.items?.length ? <Empty label="No documents found." /> : (
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead><tr className="border-b border-gray-100">
                <th className={thCls}>Filename</th><th className={thCls}>Type</th><th className={thCls}>Uploaded</th>
                <th className={thCls}>Status</th><th className={thCls}>Pages/Sheets</th>
                <th className={thCls}>Extraction</th><th className={thCls}>Validation</th><th className={thCls}>Invoices</th>
              </tr></thead>
              <tbody>
                {data.items.map((d: any) => (
                  <tr key={d.id} className="border-b border-gray-50 hover:bg-gray-50">
                    <td className={tdCls}><Link href={`/documents/${d.id}`} className="font-medium text-indigo-700 hover:underline">{d.original_filename}</Link></td>
                    <td className={tdCls}>{d.file_type || d.file_extension}</td>
                    <td className={tdCls}>{d.created_at ? new Date(d.created_at).toLocaleString() : "—"}</td>
                    <td className={tdCls}><Badge value={d.status} /></td>
                    <td className={tdCls}>{d.page_count || d.sheet_count || "—"}</td>
                    <td className={tdCls}><Badge value={d.extraction_status} /></td>
                    <td className={tdCls}><Badge value={d.validation_status} /></td>
                    <td className={tdCls}>{d.invoice_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Link href="/upload" className={btnSecondary}>+ Upload new documents</Link>
    </div>
  );
}
