"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { FileText, Search, UploadCloud } from "lucide-react";
import { formatBytes, formatDateTime, getDocs, money } from "@/lib/api";
import { useDebounced } from "@/hooks/useDebounced";
import {
  Badge, btnPrimary, btnSecondary, Card, Empty, ErrorBox, inputCls, Loading, PageHeader, selectCls, tdCls, thCls, trCls,
} from "@/components/ui";

export default function DocumentsPage() {
  const [qInput, setQInput] = useState("");
  const [status, setStatus] = useState("");
  const [fileType, setFileType] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 50;
  const q = useDebounced(qInput.trim(), 300);

  const { data, isLoading, error, isFetching } = useQuery({
    queryKey: ["documents", q, status, fileType, page],
    queryFn: () => getDocs(page, pageSize, q, status, fileType),
    placeholderData: (prev: any) => prev,
  });

  const filtersActive = qInput.trim() !== "" || status !== "" || fileType !== "";
  const clearFilters = () => {
    setQInput("");
    setStatus("");
    setFileType("");
    setPage(1);
  };
  const items: any[] = data?.items || [];
  const total: number = data?.total ?? items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Documents"
        description="All uploaded files and their processing state."
        actions={
          <Link href="/upload" className={btnPrimary}>
            <UploadCloud size={15} aria-hidden="true" /> Upload documents
          </Link>
        }
      />

      <div className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-white p-3 shadow-sm sm:flex-row sm:items-center">
        <div className="relative w-full sm:max-w-sm">
          <Search size={15} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            aria-label="Search documents by filename or content"
            className={`${inputCls} pl-9`}
            placeholder="Search filename or content…"
            value={qInput}
            onChange={(e) => { setQInput(e.target.value); setPage(1); }}
          />
        </div>
        <select
          aria-label="Filter by status"
          className={`${selectCls} w-full sm:w-44`}
          value={status}
          onChange={(e) => { setStatus(e.target.value); setPage(1); }}
        >
          <option value="">All statuses</option>
          <option value="queued">Queued</option>
          <option value="processing">Processing</option>
          <option value="completed">Completed</option>
          <option value="partial">Partial</option>
          <option value="failed">Failed</option>
        </select>
        <select
          aria-label="Filter by file type"
          className={`${selectCls} w-full sm:w-40`}
          value={fileType}
          onChange={(e) => { setFileType(e.target.value); setPage(1); }}
        >
          <option value="">All types</option>
          <option value="pdf">PDF</option>
          <option value="image">Image</option>
          <option value="excel">Excel</option>
          <option value="csv">CSV</option>
        </select>
        {filtersActive && (
          <button type="button" onClick={clearFilters} className="text-sm font-medium text-indigo-700 hover:underline sm:ml-auto">
            Clear filters
          </button>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 text-xs text-gray-500" role="status">
        <span>
          Showing {items.length} of {total} document{total === 1 ? "" : "s"}
          {isFetching && <span className="ml-2 text-gray-400">Updating…</span>}
        </span>
        {total > items.length && <span>Refine the filters to narrow the list.</span>}
      </div>

      <Card bodyClassName="p-0">
        {isLoading ? (
          <Loading label="Loading documents…" />
        ) : error ? (
          <div className="p-4">
            <ErrorBox error={error} title="Could not load documents" />
          </div>
        ) : !items.length ? (
          <div className="p-4">
            <Empty
              title={filtersActive ? "No matching documents" : "No documents yet"}
              label={filtersActive ? "Try clearing or changing the filters." : "Upload invoices, scans, spreadsheets, or CSVs to get started."}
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
            <table className="min-w-[860px] w-full">
              <thead className="bg-gray-50/70">
                <tr className="border-b border-gray-200">
                  <th className={thCls}>File</th>
                  <th className={thCls}>Uploaded</th>
                  <th className={thCls}>Status</th>
                  <th className={thCls}>Pages / sheets</th>
                  <th className={thCls}>Extraction</th>
                  <th className={thCls}>Validation</th>
                  <th className={thCls}>Invoices</th>
                </tr>
              </thead>
              <tbody>
                {items.map((d: any) => (
                  <tr key={d.id} className={trCls}>
                    <td className={tdCls}>
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                          <FileText size={15} aria-hidden="true" />
                        </span>
                        <div className="min-w-0 max-w-[280px]">
                          <Link
                            href={`/documents/${d.id}`}
                            className="block truncate font-medium text-indigo-700 hover:underline"
                            title={d.original_filename}
                          >
                            {d.original_filename}
                          </Link>
                          <div className="text-xs text-gray-500">
                            {(d.file_type || d.file_extension || "file").toString().toUpperCase()}
                            {d.file_size ? ` · ${formatBytes(d.file_size)}` : ""}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className={tdCls}>{formatDateTime(d.created_at)}</td>
                    <td className={tdCls}>
                      <Badge value={d.status} />
                    </td>
                    <td className={tdCls}>
                      {d.page_count
                        ? `${d.page_count} page${d.page_count === 1 ? "" : "s"}`
                        : d.sheet_count
                          ? `${d.sheet_count} sheet${d.sheet_count === 1 ? "" : "s"}`
                          : "—"}
                    </td>
                    <td className={tdCls}>
                      <Badge value={d.extraction_status} />
                    </td>
                    <td className={tdCls}>
                      <Badge value={d.validation_status} />
                    </td>
                    <td className={tdCls}>
                      <span className={Number(d.invoice_count) > 0 ? "font-medium text-gray-900" : "text-gray-400"}>
                        {money(d.invoice_count)}
                      </span>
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
