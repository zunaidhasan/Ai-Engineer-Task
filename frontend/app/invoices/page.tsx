"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Search, SlidersHorizontal, UploadCloud } from "lucide-react";
import { getInvoices, money } from "@/lib/api";
import { useDebounced } from "@/hooks/useDebounced";
import {
  Badge, btnPrimary, btnSecondary, Card, Empty, ErrorBox, inputCls, labelCls, Loading, PageHeader, selectCls, tdCls, tdRightCls, thCls, thRightCls, trCls,
} from "@/components/ui";

export default function InvoicesPage() {
  const [supplierInput, setSupplierInput] = useState("");
  const [validationStatus, setValidationStatus] = useState("");
  const [duplicateStatus, setDuplicateStatus] = useState("");
  const [reviewOnly, setReviewOnly] = useState(false);
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [minTotal, setMinTotal] = useState("");
  const [maxTotal, setMaxTotal] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 50;
  const supplier = useDebounced(supplierInput.trim(), 300);

  const params =
    `${supplier ? `&supplier=${encodeURIComponent(supplier)}` : ""}` +
    `${validationStatus ? `&validation_status=${validationStatus}` : ""}` +
    `${duplicateStatus ? `&duplicate_status=${duplicateStatus}` : ""}` +
    `${reviewOnly ? "&manual_review=true" : ""}` +
    `${dateFrom ? `&date_from=${encodeURIComponent(dateFrom)}` : ""}` +
    `${dateTo ? `&date_to=${encodeURIComponent(dateTo)}` : ""}` +
    `${minTotal.trim() ? `&min_total=${encodeURIComponent(minTotal.trim())}` : ""}` +
    `${maxTotal.trim() ? `&max_total=${encodeURIComponent(maxTotal.trim())}` : ""}`;

  const { data, isLoading, error, isFetching } = useQuery({
    queryKey: ["invoices", params, page],
    queryFn: () => getInvoices(params, page, pageSize),
    placeholderData: (prev: any) => prev,
  });

  const extraActive = duplicateStatus !== "" || dateFrom !== "" || dateTo !== "" || minTotal.trim() !== "" || maxTotal.trim() !== "";
  const filtersActive = supplierInput.trim() !== "" || validationStatus !== "" || reviewOnly || extraActive;
  const clearFilters = () => {
    setSupplierInput("");
    setValidationStatus("");
    setDuplicateStatus("");
    setReviewOnly(false);
    setDateFrom("");
    setDateTo("");
    setMinTotal("");
    setMaxTotal("");
    setPage(1);
  };

  const items: any[] = data?.items || [];
  const total: number = data?.total ?? items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Invoices"
        description="Structured extraction results with validation status and source references."
        actions={
          <>
            <Link href="/review" className={btnSecondary}>
              Manual Review queue
            </Link>
            <Link href="/upload" className={btnPrimary}>
              <UploadCloud size={15} aria-hidden="true" /> Upload documents
            </Link>
          </>
        }
      />

      <div className="space-y-3 rounded-xl border border-gray-200 bg-white p-3 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative w-full sm:max-w-xs">
            <Search size={15} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              aria-label="Filter by supplier"
              className={`${inputCls} pl-9`}
              placeholder="Filter by supplier…"
              value={supplierInput}
              onChange={(e) => { setSupplierInput(e.target.value); setPage(1); }}
            />
          </div>
          <select
            aria-label="Filter by validation status"
            className={`${selectCls} w-full sm:w-48`}
            value={validationStatus}
            onChange={(e) => { setValidationStatus(e.target.value); setPage(1); }}
          >
            <option value="">All validation statuses</option>
            <option value="invalid">Invalid</option>
            <option value="warning">Warning</option>
            <option value="valid">Valid</option>
          </select>
          <label className="flex items-center gap-2 text-sm text-gray-600">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
              checked={reviewOnly}
              onChange={(e) => { setReviewOnly(e.target.checked); setPage(1); }}
            />
            Manual review only
          </label>
          <button
            type="button"
            className={`${btnSecondary} sm:ml-auto`}
            aria-expanded={showMoreFilters}
            onClick={() => setShowMoreFilters((v) => !v)}
          >
            <SlidersHorizontal size={14} aria-hidden="true" />
            More filters{extraActive ? " •" : ""}
          </button>
          {filtersActive && (
            <button type="button" onClick={clearFilters} className="text-sm font-medium text-indigo-700 hover:underline">
              Clear filters
            </button>
          )}
        </div>

        {showMoreFilters && (
          <div className="grid gap-3 border-t border-gray-100 pt-3 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label htmlFor="inv-dup" className={labelCls}>Duplicate status</label>
              <select
                id="inv-dup"
                className={selectCls}
                value={duplicateStatus}
                onChange={(e) => { setDuplicateStatus(e.target.value); setPage(1); }}
              >
                <option value="">All</option>
                <option value="confirmed">Confirmed</option>
                <option value="probable">Probable</option>
                <option value="none">None</option>
              </select>
            </div>
            <div>
              <label htmlFor="inv-date-from" className={labelCls}>Date from</label>
              <input
                id="inv-date-from"
                type="date"
                className={inputCls}
                value={dateFrom}
                onChange={(e) => { setDateFrom(e.target.value); setPage(1); }}
              />
            </div>
            <div>
              <label htmlFor="inv-date-to" className={labelCls}>Date to</label>
              <input
                id="inv-date-to"
                type="date"
                className={inputCls}
                value={dateTo}
                onChange={(e) => { setDateTo(e.target.value); setPage(1); }}
              />
            </div>
            <div>
              <label htmlFor="inv-min-total" className={labelCls}>Min total</label>
              <input
                id="inv-min-total"
                inputMode="decimal"
                className={inputCls}
                placeholder="0.00"
                value={minTotal}
                onChange={(e) => { setMinTotal(e.target.value); setPage(1); }}
              />
            </div>
            <div>
              <label htmlFor="inv-max-total" className={labelCls}>Max total</label>
              <input
                id="inv-max-total"
                inputMode="decimal"
                className={inputCls}
                placeholder="10000"
                value={maxTotal}
                onChange={(e) => { setMaxTotal(e.target.value); setPage(1); }}
              />
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 text-xs text-gray-500" role="status">
        <span>
          Showing {items.length} of {total} invoice{total === 1 ? "" : "s"}
          {isFetching && <span className="ml-2 text-gray-400">Updating…</span>}
        </span>
        {total > items.length && <span>Refine the filters to narrow the list.</span>}
      </div>

      <Card bodyClassName="p-0">
        {isLoading ? (
          <Loading label="Loading invoices…" />
        ) : error ? (
          <div className="p-4">
            <ErrorBox error={error} title="Could not load invoices" />
          </div>
        ) : !items.length ? (
          <div className="p-4">
            <Empty
              title={filtersActive ? "No matching invoices" : "No invoices yet"}
              label={filtersActive ? "Try clearing or changing the filters." : "Upload a document to extract invoices automatically."}
              action={
                filtersActive ? (
                  <button type="button" className={btnSecondary} onClick={clearFilters}>
                    Clear filters
                  </button>
                ) : (
                  <Link href="/upload" className={btnPrimary}>
                    <UploadCloud size={15} aria-hidden="true" /> Upload documents
                  </Link>
                )
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-[720px] w-full">
              <thead className="bg-gray-50/70">
                <tr className="border-b border-gray-200">
                  <th className={thCls}>Invoice #</th>
                  <th className={thCls}>Supplier</th>
                  <th className={thCls}>Date</th>
                  <th className={thRightCls}>Total</th>
                  <th className={thCls}>Status</th>
                </tr>
              </thead>
              <tbody>
                {items.map((inv: any) => (
                  <tr key={inv.id} className={trCls}>
                    <td className={tdCls}>
                      <Link href={`/invoices/${inv.id}`} className="font-medium text-indigo-700 hover:underline">
                        {inv.invoice_number || "(no number)"}
                      </Link>
                      {inv.extraction_provider && (
                        <div className="text-xs text-gray-400">via {String(inv.extraction_provider).replace(/_/g, " ")}</div>
                      )}
                    </td>
                    <td className={tdCls}>
                      <div className="max-w-[220px] truncate" title={inv.supplier_name || undefined}>
                        {money(inv.supplier_name)}
                      </div>
                      {inv.customer_name && (
                        <div className="max-w-[220px] truncate text-xs text-gray-500" title={inv.customer_name}>
                          Customer: {inv.customer_name}
                        </div>
                      )}
                    </td>
                    <td className={tdCls}>{money(inv.invoice_date)}</td>
                    <td className={tdRightCls}>
                      <span className="font-medium text-gray-900">{money(inv.total)}</span>
                      {inv.currency && <span className="ml-1 text-xs text-gray-500">{inv.currency}</span>}
                    </td>
                    <td className={tdCls}>
                      <div className="flex flex-wrap items-center gap-1">
                        <Badge value={inv.validation_status} />
                        {inv.duplicate_status && inv.duplicate_status !== "none" && (
                          <Badge value={inv.duplicate_status} label={`Duplicate ${inv.duplicate_status}`} />
                        )}
                        {inv.requires_manual_review && <Badge value="manual_review" />}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {totalPages > 1 && (
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="text-xs text-gray-500">Page {page} of {totalPages}</span>
          <div className="flex items-center gap-2">
            <button type="button" className={btnSecondary} disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </button>
            <button type="button" className={btnSecondary} disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
