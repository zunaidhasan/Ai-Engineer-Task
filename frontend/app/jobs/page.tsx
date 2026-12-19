"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { Loader2, RefreshCw, RotateCcw, UploadCloud } from "lucide-react";
import { formatDateTime, formatDuration, getJobs, humanize, retryJob } from "@/lib/api";
import {
  Alert, Badge, btnPrimary, btnSecondary, btnSecondarySm, Card, Empty, ErrorBox, Loading, PageHeader, tdCls, thCls, trCls,
} from "@/components/ui";

const FILTERS = ["", "queued", "processing", "completed", "failed"] as const;

export default function JobsPage() {
  const [status, setStatus] = useState<string>("");
  const [notice, setNotice] = useState("");
  const qc = useQueryClient();

  const { data, isLoading, error, isFetching, refetch } = useQuery({
    queryKey: ["jobs"],
    queryFn: () => getJobs(""),
    refetchInterval: (query: any) => {
      const items: any[] = query.state.data?.items || [];
      return items.some((j) => j.status === "queued" || j.status === "processing") ? 3000 : 15000;
    },
  });

  const retry = useMutation({
    mutationFn: (id: string) => retryJob(id),
    onSuccess: () => {
      setNotice("Retry queued — the job will re-run against the stored source file.");
      qc.invalidateQueries({ queryKey: ["jobs"] });
    },
  });

  const allItems: any[] = data?.items || [];
  const counts = allItems.reduce((acc: Record<string, number>, j: any) => {
    acc[j.status] = (acc[j.status] || 0) + 1;
    return acc;
  }, {});
  const items = status ? allItems.filter((j) => j.status === status) : allItems;
  const live = allItems.some((j) => j.status === "queued" || j.status === "processing");

  return (
    <div className="space-y-5">
      <PageHeader
        title="Job Monitoring"
        description="Background processing jobs (OCR / extraction). Failed jobs can be retried — the source file is kept."
        actions={
          <button type="button" className={btnSecondary} onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw size={15} aria-hidden="true" className={isFetching ? "animate-spin" : undefined} />
            Refresh
          </button>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter jobs by status">
          {FILTERS.map((s) => {
            const active = status === s;
            const label = s ? `${s} (${counts[s] || 0})` : `all (${allItems.length})`;
            return (
              <button
                key={s || "all"}
                type="button"
                aria-pressed={active}
                onClick={() => setStatus(s)}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 ${
                  active
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "border border-gray-300 bg-white text-gray-600 hover:bg-gray-50"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
        <span className="flex items-center gap-2 text-xs text-gray-500" role="status">
          {live ? (
            <>
              <span className="relative flex h-2 w-2" aria-hidden="true">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-indigo-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-indigo-500" />
              </span>
              Live — refreshing while jobs are running
            </>
          ) : (
            "Auto-refresh every 15s"
          )}
        </span>
      </div>

      {notice && <Alert tone="success">{notice}</Alert>}
      {retry.isError && <ErrorBox error={retry.error} title="Retry failed" />}

      <Card bodyClassName="p-0">
        {isLoading ? (
          <Loading label="Loading jobs…" />
        ) : error ? (
          <div className="p-4">
            <ErrorBox error={error} title="Could not load jobs" />
          </div>
        ) : !items.length ? (
          <div className="p-4">
            <Empty
              title={status ? `No ${status} jobs` : "No jobs yet"}
              label={status ? "No jobs currently match this status." : "Upload a document to start a background processing job."}
              action={
                status ? (
                  <button type="button" className={btnSecondary} onClick={() => setStatus("")}>
                    Show all jobs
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
            <table className="min-w-[900px] w-full">
              <thead className="bg-gray-50/70">
                <tr className="border-b border-gray-200">
                  <th className={thCls}>Job</th>
                  <th className={thCls}>Document</th>
                  <th className={thCls}>Status</th>
                  <th className={thCls}>Attempt</th>
                  <th className={thCls}>Duration</th>
                  <th className={thCls}>Created</th>
                  <th className={thCls}>Error</th>
                  <th className={thCls}>Action</th>
                </tr>
              </thead>
              <tbody>
                {items.map((j: any) => {
                  const retrying = retry.isPending && retry.variables === j.id;
                  return (
                    <tr key={j.id} className={trCls}>
                      <td className={tdCls}>
                        <div className="font-medium text-gray-900">{humanize(j.job_type || "job")}</div>
                        <div className="font-mono text-xs text-gray-400">{String(j.id).slice(0, 8)}</div>
                      </td>
                      <td className={tdCls}>
                        {j.document_id ? (
                          <Link className="block max-w-[220px] truncate font-medium text-indigo-700 hover:underline" href={`/documents/${j.document_id}`} title={j.filename || j.document_id}>
                            {j.filename || `${String(j.document_id).slice(0, 8)}…`}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className={tdCls}>
                        <Badge value={j.status} />
                      </td>
                      <td className={tdCls}>{j.attempt}</td>
                      <td className={tdCls}>{formatDuration(j.duration_seconds)}</td>
                      <td className={tdCls}>{formatDateTime(j.created_at)}</td>
                      <td className={tdCls}>
                        {j.error_message ? (
                          <span className="block max-w-[260px] truncate text-red-700" title={j.error_message}>
                            {j.error_message}
                          </span>
                        ) : (
                          <span className="text-gray-300">—</span>
                        )}
                      </td>
                      <td className={tdCls}>
                        {j.status === "failed" ? (
                          <button
                            type="button"
                            className={btnSecondarySm}
                            disabled={retry.isPending}
                            onClick={() => {
                              setNotice("");
                              retry.mutate(j.id);
                            }}
                          >
                            {retrying ? (
                              <>
                                <Loader2 size={13} aria-hidden="true" className="animate-spin" /> Retrying…
                              </>
                            ) : (
                              <>
                                <RotateCcw size={13} aria-hidden="true" /> Retry
                              </>
                            )}
                          </button>
                        ) : (
                          <span className="text-gray-300">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
