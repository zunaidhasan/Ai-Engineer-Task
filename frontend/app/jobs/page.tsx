"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { getJobs, retryJob } from "@/lib/api";
import { Badge, btnSecondary, Card, Empty, ErrorBox, Loading, tdCls, thCls } from "@/components/ui";

export default function JobsPage() {
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({ queryKey: ["jobs"], queryFn: getJobs, refetchInterval: 4000 });
  const retry = useMutation({ mutationFn: (id: string) => retryJob(id), onSuccess: () => qc.invalidateQueries({ queryKey: ["jobs"] }) });
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Job Monitoring</h1>
        <p className="text-sm text-gray-500">Background processing jobs (OCR/extraction). Failed jobs can be retried — the source file is kept.</p>
      </div>
      <Card>
        {isLoading ? <Loading /> : error ? <ErrorBox error={error} /> : !data?.items?.length ? <Empty label="No jobs yet." /> : (
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead><tr className="border-b border-gray-100">
                <th className={thCls}>Job</th><th className={thCls}>Document</th><th className={thCls}>Status</th>
                <th className={thCls}>Attempt</th><th className={thCls}>Duration</th><th className={thCls}>Created</th><th className={thCls}>Error</th><th className={thCls}>Action</th>
              </tr></thead>
              <tbody>
                {data.items.map((j: any) => (
                  <tr key={j.id} className="border-b border-gray-50 hover:bg-gray-50">
                    <td className={tdCls}>{j.job_type}</td>
                    <td className={tdCls}>{j.document_id ? <Link className="text-indigo-700 hover:underline" href={`/documents/${j.document_id}`}>{j.document_id.slice(0, 8)}…</Link> : "—"}</td>
                    <td className={tdCls}><Badge value={j.status} /></td>
                    <td className={tdCls}>{j.attempt}</td>
                    <td className={tdCls}>{j.duration_seconds ?? "—"}</td>
                    <td className={tdCls}>{j.created_at ? new Date(j.created_at).toLocaleString() : "—"}</td>
                    <td className={tdCls}>{j.error_message || "—"}</td>
                    <td className={tdCls}>
                      {(j.status === "failed") && (
                        <button className={btnSecondary} disabled={retry.isPending} onClick={() => retry.mutate(j.id)}>Retry</button>
                      )}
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
