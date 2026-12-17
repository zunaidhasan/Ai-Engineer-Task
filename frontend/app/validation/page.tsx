"use client";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { getInvoices } from "@/lib/api";
import { Badge, Card, Empty, ErrorBox, Loading } from "@/components/ui";

export default function ValidationCenter() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["val-center"],
    queryFn: () => getInvoices("&manual_review=true"),
    refetchInterval: 3000, // queue is live: newly processed invoices appear without manual refresh
  });
  const items = data?.items || [];
  const flagged = items.filter((i: any) => i.validation_status !== "valid");
  const dups = items.filter((i: any) => i.duplicate_status !== "none");
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Validation Center</h1>
        <p className="text-sm text-gray-500">Invoices needing attention: missing fields, arithmetic errors, duplicates, mismatches. Deterministic Decimal rules — independent of the LLM.</p>
      </div>
      {isLoading ? <Loading /> : error ? <ErrorBox error={error} /> : (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            <Card title={`Manual review queue (${items.length})`}>
              {items.length ? items.map((i: any) => (
                <div key={i.id} className="flex items-center justify-between border-b border-gray-50 py-2 last:border-0">
                  <Link href={`/invoices/${i.id}`} className="text-sm font-medium text-indigo-700 hover:underline">{i.invoice_number || "(no number)"} · {i.supplier_name || "?"}</Link>
                  <Badge value={i.validation_status} />
                </div>)) : <Empty label="Nothing awaiting review." />}
            </Card>
            <Card title={`Invalid arithmetic / missing fields (${flagged.length})`}>
              {flagged.length ? flagged.map((i: any) => (
                <div key={i.id} className="border-b border-gray-50 py-2 text-sm last:border-0">
                  <Link href={`/invoices/${i.id}`} className="font-medium text-indigo-700 hover:underline">{i.invoice_number || "(no number)"}</Link>
                  <span className="text-gray-500"> — missing: {(i.missing_fields || []).join(", ") || "none"}; total {i.total ?? "—"}</span>
                </div>)) : <Empty label="No arithmetic or missing-field errors." />}
            </Card>
            <Card title={`Duplicates (${dups.length})`}>
              {dups.length ? dups.map((i: any) => (
                <div key={i.id} className="flex items-center justify-between border-b border-gray-50 py-2 text-sm last:border-0">
                  <Link href={`/invoices/${i.id}`} className="font-medium text-indigo-700 hover:underline">{i.invoice_number}</Link>
                  <Badge value={i.duplicate_status} />
                </div>)) : <Empty label="No duplicates detected." />}
            </Card>
          </div>
          <Card title="Cross-verification mismatches">
            <p className="text-sm text-gray-500">See the Cross-Verification screen to compare a PDF against an Excel/CSV register (or auto-match) and inspect field-level differences.</p>
            <Link href="/verification" className="mt-2 inline-block text-sm font-medium text-indigo-700 hover:underline">Open Cross-Verification →</Link>
          </Card>
        </>
      )}
    </div>
  );
}
