"use client";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { getInvoices } from "@/lib/api";
import { Badge, Card, Empty, ErrorBox, Loading, tdCls, thCls } from "@/components/ui";

export default function ReviewPage() {
  const { data, isLoading, error } = useQuery({ queryKey: ["review"], queryFn: () => getInvoices("&manual_review=true") });
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Manual Review Queue</h1>
        <p className="text-sm text-gray-500">Open an invoice to edit fields/line items. Original values are preserved and every change lands in the correction history; validation reruns on save.</p>
      </div>
      <Card>
        {isLoading ? <Loading /> : error ? <ErrorBox error={error} /> : !data?.items?.length ? <Empty label="Queue is empty — nothing requires manual review." /> : (
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead><tr className="border-b border-gray-100">
                <th className={thCls}>Invoice #</th><th className={thCls}>Supplier</th><th className={thCls}>Total</th>
                <th className={thCls}>Missing</th><th className={thCls}>Validation</th><th className={thCls}>Duplicate</th><th className={thCls}>Action</th>
              </tr></thead>
              <tbody>
                {data.items.map((i: any) => (
                  <tr key={i.id} className="border-b border-gray-50 hover:bg-gray-50">
                    <td className={tdCls}><Link href={`/invoices/${i.id}`} className="font-medium text-indigo-700 hover:underline">{i.invoice_number || "—"}</Link></td>
                    <td className={tdCls}>{i.supplier_name || "—"}</td>
                    <td className={tdCls}>{i.total ?? "—"}</td>
                    <td className={tdCls}>{(i.missing_fields || []).join(", ") || "—"}</td>
                    <td className={tdCls}><Badge value={i.validation_status} /></td>
                    <td className={tdCls}><Badge value={i.duplicate_status} /></td>
                    <td className={tdCls}><Link href={`/invoices/${i.id}`} className="text-sm font-medium text-indigo-700 hover:underline">Review →</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
