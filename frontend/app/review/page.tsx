"use client";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { getInvoices, money } from "@/lib/api";
import { Badge, btnSecondary, Card, Empty, ErrorBox, Loading, PageHeader, tdCls, tdRightCls, thCls, thRightCls, trCls } from "@/components/ui";

export default function ReviewPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["review"],
    queryFn: () => getInvoices("&manual_review=true"),
    refetchInterval: 5000,
  });

  const items: any[] = data?.items || [];
  const total = data?.total ?? items.length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Manual Review Queue"
        description="Open an invoice to edit fields or line items. Original values are preserved and every change lands in the correction history; validation reruns on save."
        actions={
          <Link href="/validation" className={btnSecondary}>
            <ShieldCheck size={15} aria-hidden="true" /> Validation Center
          </Link>
        }
      />

      <div className="flex items-center justify-between gap-3 text-xs text-gray-500" role="status">
        <span>
          {items.length} invoice{items.length === 1 ? "" : "s"} awaiting review
          {total > items.length ? ` (showing first ${items.length} of ${total})` : ""}
        </span>
        <span>Live — refreshes every 5s</span>
      </div>

      <Card bodyClassName="p-0">
        {isLoading ? (
          <Loading label="Loading review queue…" />
        ) : error ? (
          <div className="p-4">
            <ErrorBox error={error} title="Could not load the review queue" />
          </div>
        ) : !items.length ? (
          <div className="p-4">
            <Empty
              title="Queue is clear"
              label="Nothing currently requires manual review."
              action={
                <Link href="/invoices" className={btnSecondary}>
                  Browse invoices
                </Link>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-[860px] w-full">
              <thead className="bg-gray-50/70">
                <tr className="border-b border-gray-200">
                  <th className={thCls}>Invoice #</th>
                  <th className={thCls}>Supplier</th>
                  <th className={thRightCls}>Total</th>
                  <th className={thCls}>Missing fields</th>
                  <th className={thCls}>Validation</th>
                  <th className={thCls}>Duplicate</th>
                  <th className={thCls}>Action</th>
                </tr>
              </thead>
              <tbody>
                {items.map((i: any) => (
                  <tr key={i.id} className={trCls}>
                    <td className={tdCls}>
                      <Link href={`/invoices/${i.id}`} className="font-medium text-indigo-700 hover:underline">
                        {i.invoice_number || "(no number)"}
                      </Link>
                    </td>
                    <td className={tdCls}>
                      <span className="block max-w-[220px] truncate" title={i.supplier_name || undefined}>
                        {money(i.supplier_name)}
                      </span>
                    </td>
                    <td className={tdRightCls}>
                      <span className="font-medium text-gray-900">{money(i.total)}</span>
                      {i.currency && <span className="ml-1 text-xs text-gray-500">{i.currency}</span>}
                    </td>
                    <td className={tdCls}>
                      {i.missing_fields?.length ? (
                        <div className="flex flex-wrap gap-1">
                          {i.missing_fields.map((f: string) => (
                            <span key={f} className="rounded bg-red-50 px-1.5 py-0.5 text-[11px] font-medium text-red-700">
                              {f.replace(/_/g, " ")}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-gray-400">—</span>
                      )}
                    </td>
                    <td className={tdCls}>
                      <Badge value={i.validation_status} />
                    </td>
                    <td className={tdCls}>
                      {i.duplicate_status && i.duplicate_status !== "none" ? (
                        <Badge value={i.duplicate_status} label={`Duplicate ${i.duplicate_status}`} />
                      ) : (
                        <span className="text-gray-400">—</span>
                      )}
                    </td>
                    <td className={tdCls}>
                      <Link
                        href={`/invoices/${i.id}`}
                        className="inline-flex items-center gap-1 rounded text-sm font-medium text-indigo-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
                      >
                        Review →
                      </Link>
                    </td>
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
