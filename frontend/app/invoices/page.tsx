"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { getInvoices, money } from "@/lib/api";
import { Badge, Card, Empty, ErrorBox, inputCls, Loading, tdCls, thCls } from "@/components/ui";

export default function InvoicesPage() {
  const [supplier, setSupplier] = useState("");
  const [reviewOnly, setReviewOnly] = useState(false);
  const params = `${supplier ? `&supplier=${encodeURIComponent(supplier)}` : ""}${reviewOnly ? "&manual_review=true" : ""}`;
  const { data, isLoading, error } = useQuery({ queryKey: ["invoices", params], queryFn: () => getInvoices(params) });
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Invoices</h1>
        <p className="text-sm text-gray-500">Structured extraction results with confidence and source references.</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <input className={`${inputCls} max-w-xs`} placeholder="Filter by supplier…" value={supplier} onChange={(e) => setSupplier(e.target.value)} />
        <label className="flex items-center gap-2 text-sm text-gray-600">
          <input type="checkbox" checked={reviewOnly} onChange={(e) => setReviewOnly(e.target.checked)} /> Manual review needed only
        </label>
      </div>
      <Card>
        {isLoading ? <Loading /> : error ? <ErrorBox error={error} /> : !data?.items?.length ? <Empty label="No invoices found." /> : (
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead><tr className="border-b border-gray-100">
                <th className={thCls}>Invoice #</th><th className={thCls}>Supplier</th><th className={thCls}>Customer</th>
                <th className={thCls}>Date</th><th className={thCls}>Subtotal</th><th className={thCls}>Tax</th>
                <th className={thCls}>Total</th><th className={thCls}>Ccy</th><th className={thCls}>Validation</th>
              </tr></thead>
              <tbody>
                {data.items.map((inv: any) => (
                  <tr key={inv.id} className="border-b border-gray-50 hover:bg-gray-50">
                    <td className={tdCls}><Link href={`/invoices/${inv.id}`} className="font-medium text-indigo-700 hover:underline">{money(inv.invoice_number)}</Link></td>
                    <td className={tdCls}>{money(inv.supplier_name)}</td>
                    <td className={tdCls}>{money(inv.customer_name)}</td>
                    <td className={tdCls}>{money(inv.invoice_date)}</td>
                    <td className={tdCls}>{money(inv.subtotal)}</td>
                    <td className={tdCls}>{money(inv.tax)}</td>
                    <td className={tdCls}>{money(inv.total)}</td>
                    <td className={tdCls}>{money(inv.currency)}</td>
                    <td className={tdCls}><Badge value={inv.validation_status} /></td>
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
