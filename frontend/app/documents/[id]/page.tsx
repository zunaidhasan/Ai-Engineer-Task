"use client";
import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { Loader2, RotateCcw, Trash2 } from "lucide-react";
import { deleteDoc, formatBytes, formatDateTime, formatDuration, getDocHistory, getDocResults, getDocStatus, humanize, retryJob } from "@/lib/api";
import { Alert, Badge, btnDanger, btnSecondarySm, Card, Empty, ErrorBox, Loading, PageHeader } from "@/components/ui";

export default function DocumentDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const pollInterval = (query: any) => {
    const status = query.state.data?.document?.status;
    return !status || status === "queued" || status === "processing" ? 3000 : false;
  };

  const { data, isLoading, error } = useQuery({
    queryKey: ["doc", id],
    queryFn: () => getDocResults(id),
    refetchInterval: pollInterval,
  });
  const statusQ = useQuery({
    queryKey: ["docstatus", id],
    queryFn: () => getDocStatus(id),
    refetchInterval: (query: any) => {
      const status = query.state.data?.status;
      return !status || status === "queued" || status === "processing" ? 3000 : false;
    },
  });
  const historyQ = useQuery({
    queryKey: ["dochistory", id],
    queryFn: () => getDocHistory(id),
    refetchInterval: pollInterval,
  });

  const retryMut = useMutation({
    mutationFn: (jobId: string) => retryJob(jobId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["doc", id] });
      qc.invalidateQueries({ queryKey: ["docstatus", id] });
      qc.invalidateQueries({ queryKey: ["dochistory", id] });
      qc.invalidateQueries({ queryKey: ["jobs"] });
    },
  });

  const delMut = useMutation({
    mutationFn: () => deleteDoc(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["documents"] });
      qc.invalidateQueries({ queryKey: ["stats"] });
      router.push("/documents");
    },
  });

  if (isLoading) return <Loading label="Loading document…" />;
  if (error || !data) return <ErrorBox error={error} title="Could not load document" />;

  const d = data.document;
  const jobs: any[] = statusQ.data?.jobs || [];
  const historyEvents: any[] = historyQ.data?.history || [];
  const pages: any[] = data.pages || [];
  const live = d.status === "queued" || d.status === "processing";

  return (
    <div className="space-y-5">
      <PageHeader
        backHref="/documents"
        backLabel="Back to documents"
        title={d.original_filename}
        description={[
          (d.file_type || d.file_extension || "file").toString().toUpperCase(),
          formatBytes(d.file_size),
          `Uploaded ${formatDateTime(d.created_at)}`,
        ].join(" · ")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge value={d.status} />
            {!confirmDelete ? (
              <button
                type="button"
                className={btnDanger}
                onClick={() => setConfirmDelete(true)}
                disabled={delMut.isPending}
              >
                <Trash2 size={14} aria-hidden="true" /> Delete
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  className={btnDanger}
                  disabled={delMut.isPending}
                  onClick={() => delMut.mutate()}
                >
                  {delMut.isPending ? "Deleting…" : "Confirm delete"}
                </button>
                <button
                  type="button"
                  className={btnSecondarySm}
                  disabled={delMut.isPending}
                  onClick={() => setConfirmDelete(false)}
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        }
      />

      {delMut.isError && <ErrorBox error={delMut.error} title="Could not delete document" />}

      {live && (
        <Alert tone="info">
          <span className="inline-flex items-center gap-2">
            <Loader2 size={15} aria-hidden="true" className="animate-spin" />
            Processing — this page refreshes automatically every 3 seconds.
          </span>
        </Alert>
      )}
      {d.error_message && <ErrorBox error={d.error_message} title="Processing failed" />}
      {d.warnings?.length > 0 && (
        <Alert tone="warning">
          <span className="font-medium">Warnings</span>
          <ul className="mt-1 list-inside list-disc space-y-0.5">
            {d.warnings.map((w: string, i: number) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </Alert>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card
            title="Extracted invoices"
            description={`${data.invoices?.length || 0} invoice${data.invoices?.length === 1 ? "" : "s"} linked to this document.`}
          >
            {data.invoices?.length ? (
              <ul className="divide-y divide-gray-100">
                {data.invoices.map((inv: any) => (
                  <li key={inv.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                    <Link href={`/invoices/${inv.id}`} className="min-w-0 text-sm font-medium text-indigo-700 hover:underline">
                      <span className="block truncate">
                        {inv.invoice_number || "(no invoice number)"} — {inv.supplier_name || "unknown supplier"}
                      </span>
                      <span className="block text-xs font-normal text-gray-500">
                        {inv.invoice_date || "no date"} · {inv.total ?? "—"} {inv.currency || ""}
                      </span>
                    </Link>
                    <span className="flex flex-wrap items-center gap-1">
                      <Badge value={inv.validation_status} />
                      {inv.duplicate_status && inv.duplicate_status !== "none" && (
                        <Badge value={inv.duplicate_status} label={`Duplicate ${inv.duplicate_status}`} />
                      )}
                      {inv.requires_manual_review && <Badge value="manual_review" />}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty label="No invoices extracted yet (still processing, or not an invoice document)." />
            )}
          </Card>

          <Card
            title="Extracted text"
            description={pages.length ? `${pages.length} page/sheet section${pages.length === 1 ? "" : "s"} · first 5,000 characters each` : undefined}
          >
            {pages.length ? (
              <div className="space-y-4">
                {pages.map((p: any, i: number) => (
                  <section key={i}>
                    <div className="mb-1.5 flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold uppercase tracking-wide text-gray-500">
                        {p.sheet_name ? `Sheet: ${p.sheet_name}` : `Page ${p.page_number}`}
                      </span>
                      {p.extraction_method && (
                        <span className="rounded bg-gray-100 px-1.5 py-0.5 font-medium text-gray-600">
                          {humanize(p.extraction_method)}
                        </span>
                      )}
                      {p.kind && <span className="text-gray-400">{humanize(p.kind)}</span>}
                      <span className="ml-auto tabular-nums text-gray-400">{(p.text || "").length} chars</span>
                    </div>
                    <pre className="max-h-[28rem] overflow-auto whitespace-pre-wrap break-words rounded-lg border border-gray-100 bg-gray-50 p-3 text-xs leading-relaxed text-gray-800">
                      {p.text || "(no text)"}
                    </pre>
                  </section>
                ))}
              </div>
            ) : (
              <Empty label="No extracted content yet." />
            )}
          </Card>
        </div>

        <div className="space-y-4">
          <Card title="File details">
            <dl className="space-y-2 text-sm">
              {[
                ["File type", d.file_type ? String(d.file_type).toUpperCase() : "—"],
                ["MIME type", d.mime_type || "—"],
                ["Size", formatBytes(d.file_size)],
                ["Pages / sheets", d.page_count ? `${d.page_count} page${d.page_count === 1 ? "" : "s"}` : d.sheet_count ? `${d.sheet_count} sheet${d.sheet_count === 1 ? "" : "s"}` : "—"],
                ["Invoices", String(d.invoice_count ?? 0)],
                ["Uploaded", formatDateTime(d.created_at)],
                ["Updated", formatDateTime(d.updated_at)],
              ].map(([k, v]) => (
                <div key={k} className="flex items-start justify-between gap-3">
                  <dt className="shrink-0 text-gray-500">{k}</dt>
                  <dd className="min-w-0 break-words text-right font-medium text-gray-900">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-3 border-t border-gray-100 pt-3">
              <div className="text-xs font-medium text-gray-500">SHA-256</div>
              <p className="mt-1 break-all font-mono text-[11px] leading-relaxed text-gray-600">{d.sha256 || "—"}</p>
            </div>
          </Card>

          <Card title="Processing jobs" description="Each processing attempt for this document.">
            {statusQ.error ? (
              <ErrorBox error={statusQ.error} title="Could not load job status" />
            ) : jobs.length ? (
              <ul className="divide-y divide-gray-100">
                {jobs.map((j: any) => (
                  <li key={j.id} className="py-2.5 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-gray-900">Attempt {j.attempt}</span>
                      <div className="flex items-center gap-2">
                        <Badge value={j.status} />
                        {j.status === "failed" && (
                          <button
                            type="button"
                            className={btnSecondarySm}
                            disabled={retryMut.isPending}
                            onClick={() => retryMut.mutate(j.id)}
                          >
                            <RotateCcw size={12} aria-hidden="true" />
                            {retryMut.isPending ? "Retrying…" : "Retry"}
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="mt-0.5 text-xs text-gray-500">Duration {formatDuration(j.duration_seconds)}</div>
                    {j.error_message && <p className="mt-1 break-words text-xs text-red-700">{j.error_message}</p>}
                  </li>
                ))}
              </ul>
            ) : (
              <Empty label="No processing jobs recorded." />
            )}
            {retryMut.isError && (
              <div className="mt-3">
                <ErrorBox error={retryMut.error} title="Retry failed" />
              </div>
            )}
          </Card>

          <Card title="Processing & audit history" description="Lifecycle events and archived artifacts from retries.">
            {historyQ.error ? (
              <ErrorBox error={historyQ.error} title="Could not load history" />
            ) : historyEvents.length ? (
              <ul className="space-y-2.5">
                {historyEvents.map((h: any) => (
                  <li key={h.id} className="rounded-lg border border-gray-100 bg-gray-50/70 px-3 py-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-gray-800">{humanize(h.event)}</span>
                      <span className="text-gray-400">{formatDateTime(h.created_at)}</span>
                    </div>
                    {h.detail && Object.keys(h.detail).length > 0 && (
                      <p className="mt-1 break-words text-gray-600">
                        {h.detail.error
                          ? String(h.detail.error)
                          : h.detail.archived_invoices
                            ? `Archived ${h.detail.archived_invoices.length} invoice(s), ${h.detail.archived_corrections?.length || 0} correction(s)`
                            : `Pages: ${h.detail.pages ?? 0} · Invoices: ${h.detail.invoices ?? 0}`}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <Empty label="No history events recorded." />
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
