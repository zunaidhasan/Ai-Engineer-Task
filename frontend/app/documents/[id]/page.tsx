"use client";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { getDocResults, getDocStatus } from "@/lib/api";
import { Badge, Card, ErrorBox, Loading } from "@/components/ui";

export default function DocumentDetail() {
  const { id } = useParams<{ id: string }>();
  const { data, isLoading, error } = useQuery({ queryKey: ["doc", id], queryFn: () => getDocResults(id), refetchInterval: 4000 });
  const statusQ = useQuery({ queryKey: ["docstatus", id], queryFn: () => getDocStatus(id), refetchInterval: 4000 });
  if (isLoading) return <Loading />;
  if (error || !data) return <ErrorBox error={error} />;
  const d = data.document;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-bold">{d.original_filename}</h1>
        <Badge value={d.status} />
        <span className="text-sm text-gray-500">{d.file_type} · {d.invoice_count} invoice(s) · {d.page_count} page(s) / {d.sheet_count} sheet(s)</span>
      </div>
      {d.error_message && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{d.error_message}</div>}
      {d.warnings?.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          <div className="font-semibold">Warnings</div>
          <ul className="list-inside list-disc">{d.warnings.map((w: string, i: number) => <li key={i}>{w}</li>)}</ul>
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Extracted invoices">
          {data.invoices?.length ? data.invoices.map((inv: any) => (
            <div key={inv.id} className="flex items-center justify-between border-b border-gray-50 py-2 last:border-0">
              <Link href={`/invoices/${inv.id}`} className="text-sm font-medium text-indigo-700 hover:underline">
                {inv.invoice_number || "(no invoice number)"} — {inv.supplier_name || "unknown supplier"}
              </Link>
              <span className="flex gap-1"><Badge value={inv.validation_status} /><Badge value={inv.duplicate_status === "none" ? undefined : inv.duplicate_status} /></span>
            </div>
          )) : <p className="text-sm text-gray-500">No invoices extracted yet (still processing, or not an invoice document).</p>}
        </Card>
        <Card title="Jobs">
          {statusQ.data?.jobs?.map((j: any) => (
            <div key={j.id} className="flex items-center justify-between border-b border-gray-50 py-2 text-sm last:border-0">
              <span>Attempt {j.attempt} · {j.duration_seconds ? `${j.duration_seconds}s` : "—"}</span><Badge value={j.status} />
            </div>
          ))}
        </Card>
      </div>
      <Card title="Extracted text (per page/sheet)">
        {data.pages?.map((p: any, i: number) => (
          <div key={i} className="mb-4 last:mb-0">
            <div className="mb-1 text-xs font-semibold uppercase text-gray-400">
              {p.sheet_name ? `Sheet: ${p.sheet_name}` : `Page ${p.page_number}`} · {p.extraction_method}
            </div>
            <pre className="whitespace-pre-wrap rounded-lg bg-gray-50 p-3 text-xs leading-relaxed text-gray-800">{p.text || "(no text)"}</pre>
          </div>
        ))}
        {!data.pages?.length && <p className="text-sm text-gray-500">No extracted content yet.</p>}
      </Card>
    </div>
  );
}
