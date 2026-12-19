"use client";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { ArrowRight, GitCompareArrows } from "lucide-react";
import { getInvoices, money } from "@/lib/api";
import { Badge, btnSecondary, Card, Empty, ErrorBox, Loading, PageHeader, Stat, tdCls, tdRightCls, thCls, thRightCls, trCls } from "@/components/ui";

export default function ValidationCenter() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["val-center"],
    queryFn: () => getInvoices("&manual_review=true"),
    refetchInterval: 3000, // queue is live: newly processed invoices appear without manual refresh
  });

  const items: any[] = data?.items || [];
  const total = data?.total ?? items.length;
  const flagged = items.filter((i: any) => i.validation_status !== "valid");
  const dups = items.filter((i: any) => i.duplicate_status && i.duplicate_status !== "none");

  return (
    <div className="space-y-5">
      <PageHeader
        title="Validation Center"
        description="Invoices needing attention: missing fields, arithmetic errors, duplicates, and mismatches. Deterministic Decimal rules — independent of the LLM."
        actions={
          <Link href="/verification" className={btnSecondary}>
            <GitCompareArrows size={15} aria-hidden="true" /> Cross-Verification
          </Link>
        }
      />

      {isLoading ? (
        <Loading label="Loading validation queue…" />
      ) : error ? (
        <ErrorBox error={error} title="Could not load the validation queue" />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3 sm:gap-4">
            <Stat label="Awaiting review" value={items.length} sub="Invoices flagged for manual review" />
            <Stat label="Validation problems" value={flagged.length} sub="Missing fields or arithmetic errors" />
            <Stat label="Duplicates" value={dups.length} sub="Confirmed or probable duplicate matches" />
          </div>

          <Card
            title={`Manual review queue (${items.length})`}
            description="Open an invoice to inspect expected vs actual values and correct it. Corrections rerun validation automatically."
            bodyClassName="p-0"
          >
            {!items.length ? (
              <div className="p-4">
                <Empty
                  title="Nothing awaiting review"
                  label="Invoices appear here automatically when validation flags missing fields, arithmetic errors, or duplicates."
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
                            Review <ArrowRight size={13} aria-hidden="true" />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <div className="grid gap-4 md:grid-cols-2">
            <Card title="How issues are detected" description="Rules run on every extraction and after every correction.">
              <ul className="space-y-2 text-sm text-gray-600">
                <li><span className="font-medium text-gray-900">Arithmetic</span> — subtotal + tax must equal total, and line-item amounts must sum to the subtotal.</li>
                <li><span className="font-medium text-gray-900">Completeness</span> — required fields (invoice number, date, supplier, total, currency) must be present; missing values are never invented.</li>
                <li><span className="font-medium text-gray-900">Duplicates</span> — normalized invoice number + supplier comparisons flag confirmed or probable duplicates.</li>
              </ul>
            </Card>
            <Card title="Cross-verification mismatches" description="Compare a PDF against an Excel/CSV register, or auto-match against processed documents.">
              <p className="text-sm text-gray-600">
                Field-level differences are flagged with both values and a status; ambiguous matches are marked for review instead of being assumed.
              </p>
              <Link href="/verification" className={`${btnSecondary} mt-3`}>
                <GitCompareArrows size={15} aria-hidden="true" /> Open Cross-Verification
              </Link>
            </Card>
          </div>

          {total > items.length && (
            <p className="text-xs text-gray-500" role="status">
              Showing the first {items.length} of {total} invoices awaiting review.
            </p>
          )}
        </>
      )}
    </div>
  );
}
