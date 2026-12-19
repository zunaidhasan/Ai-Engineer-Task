"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { GitCompareArrows, Loader2, RefreshCw, UploadCloud } from "lucide-react";
import { formatDateTime, getDocs, getVerifications, humanize, runVerification } from "@/lib/api";
import {
  Alert, Badge, btnPrimary, btnSecondary, Card, Empty, ErrorBox, labelCls, Loading, PageHeader, selectCls, tdCls, thCls,
} from "@/components/ui";

function cell(v: any) {
  if (v === null || v === undefined || v === "") return <span className="text-gray-400">—</span>;
  if (Array.isArray(v)) return v.length ? v.map((x) => String(x)).join(", ") : <span className="text-gray-400">—</span>;
  if (typeof v === "object") return JSON.stringify(v);
  if (typeof v === "boolean") return v ? "Yes" : "No";
  return String(v);
}

export default function VerificationPage() {
  const [docA, setDocA] = useState("");
  const [docB, setDocB] = useState("");
  const [notice, setNotice] = useState("");
  const qc = useQueryClient();

  const docsQ = useQuery({
    queryKey: ["docs-for-verif"],
    queryFn: () => getDocs(1, 100),
    refetchInterval: (query: any) => {
      const items: any[] = query.state.data?.items || [];
      return items.some((d) => d.status === "queued" || d.status === "processing") ? 2000 : false;
    },
  });
  const histQ = useQuery({ queryKey: ["verifications"], queryFn: getVerifications });

  const mut = useMutation({
    mutationFn: () => runVerification(docA, docB || undefined),
    onSuccess: (r: any) => {
      const n = r?.count ?? r?.results?.length ?? 0;
      setNotice(`${n} comparison${n === 1 ? "" : "s"} recorded — newest results are at the top of the history below.`);
      qc.invalidateQueries({ queryKey: ["verifications"] });
      qc.invalidateQueries({ queryKey: ["stats"] });
    },
  });

  const docs: any[] = docsQ.data?.items || [];
  const sameDoc = !!docA && !!docB && docA === docB;
  const canRun = !!docA && !sameDoc && !mut.isPending;

  const renderRun = (r: any, idx: number) => (
    <article key={r.id || idx} className="rounded-xl border border-gray-200 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge value={r.verification_status} />
        <span className="text-sm font-medium text-gray-900">
          {r.invoice_number_a || "—"}
          {r.invoice_number_b ? ` vs ${r.invoice_number_b}` : ""}
        </span>
        {r.match_score !== null && r.match_score !== undefined && (
          <span className="rounded bg-gray-100 px-1.5 py-0.5 text-xs tabular-nums text-gray-600">
            score {Number(r.match_score).toFixed(2)}
          </span>
        )}
        {r.requires_manual_review && <Badge value="manual_review" />}
        <span className="ml-auto text-xs text-gray-400">{formatDateTime(r.created_at)}</span>
      </div>
      {r.match_basis && <p className="mt-1 break-words text-xs text-gray-500">Basis: {r.match_basis}</p>}

      {r.field_comparisons?.length ? (
        <div className="mt-3 overflow-x-auto rounded-lg border border-gray-100">
          <table className="min-w-[640px] w-full">
            <thead className="bg-gray-50/70">
              <tr className="border-b border-gray-200">
                <th className={thCls}>Field</th>
                <th className={thCls}>Document A</th>
                <th className={thCls}>Document B</th>
                <th className={thCls}>Difference</th>
                <th className={thCls}>Status</th>
              </tr>
            </thead>
            <tbody>
              {r.field_comparisons.map((c: any, i: number) => (
                <tr key={i} className={`border-b border-gray-50 last:border-0 ${c.status === "mismatch" ? "bg-red-50/60" : ""}`}>
                  <td className={`${tdCls} font-medium text-gray-900`}>{humanize(c.field)}</td>
                  <td className={`${tdCls} max-w-[240px] whitespace-normal break-words`}>{cell(c.value_a)}</td>
                  <td className={`${tdCls} max-w-[240px] whitespace-normal break-words`}>{cell(c.value_b)}</td>
                  <td className={`${tdCls} max-w-[200px] whitespace-normal break-words`}>{cell(c.difference)}</td>
                  <td className={tdCls}>
                    <Badge value={c.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mt-2 text-sm text-gray-500">No comparable fields.</p>
      )}
    </article>
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Cross-Verification"
        description="PDF↔PDF and PDF↔Excel/CSV. Pick Document A and optionally Document B (leave B empty to auto-match against all other processed documents). Ambiguous matches are flagged, never assumed."
      />

      <Card title="Run verification" description="Every run is stored in the history below with its field-level comparisons.">
        {docsQ.isLoading ? (
          <Loading label="Loading documents…" />
        ) : docsQ.error ? (
          <ErrorBox error={docsQ.error} title="Could not load documents" />
        ) : !docs.length ? (
          <Empty
            title="No documents available"
            label="Upload and process at least one document before running a cross-verification."
            action={
              <Link href="/upload" className={btnPrimary}>
                <UploadCloud size={15} aria-hidden="true" /> Upload documents
              </Link>
            }
          />
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!canRun) return;
              setNotice("");
              mut.mutate();
            }}
            className="grid gap-3 md:grid-cols-[1fr_1fr_auto] md:items-end"
          >
            <div className="min-w-0">
              <label htmlFor="document-a" className={labelCls}>
                Document A <span className="text-red-500">*</span>
              </label>
              <select id="document-a" className={selectCls} value={docA} onChange={(e) => setDocA(e.target.value)}>
                <option value="">Select a document…</option>
                {docs.map((d: any) => (
                  <option key={d.id} value={d.id}>
                    {d.original_filename}
                    {d.status && d.status !== "completed" ? ` (${humanize(d.status)})` : ""}
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-0">
              <label htmlFor="document-b" className={labelCls}>
                Document B <span className="font-normal text-gray-400">(optional)</span>
              </label>
              <select id="document-b" className={selectCls} value={docB} onChange={(e) => setDocB(e.target.value)}>
                <option value="">Auto-match against all other documents</option>
                {docs.map((d: any) => (
                  <option key={d.id} value={d.id}>
                    {d.original_filename}
                    {d.status && d.status !== "completed" ? ` (${humanize(d.status)})` : ""}
                  </option>
                ))}
              </select>
            </div>
            <button type="submit" className={btnPrimary} disabled={!canRun}>
              {mut.isPending ? (
                <Loader2 size={15} aria-hidden="true" className="animate-spin" />
              ) : (
                <GitCompareArrows size={15} aria-hidden="true" />
              )}
              {mut.isPending ? "Running…" : "Run verification"}
            </button>
            {sameDoc && (
              <p className="text-xs text-red-700 md:col-span-3" role="alert">
                Choose two different documents — Document A and Document B are the same.
              </p>
            )}
          </form>
        )}
        {mut.isError && (
          <div className="mt-3">
            <ErrorBox error={mut.error} title="Verification failed" />
          </div>
        )}
      </Card>

      {notice && <Alert tone="success">{notice}</Alert>}

      <Card
        title="Verification history"
        description={histQ.data?.items?.length ? `${histQ.data.items.length} run${histQ.data.items.length === 1 ? "" : "s"} · newest first` : "Newest runs first."}
        actions={
          <button type="button" className={btnSecondary} onClick={() => histQ.refetch()} disabled={histQ.isFetching}>
            <RefreshCw size={15} aria-hidden="true" className={histQ.isFetching ? "animate-spin" : undefined} /> Refresh
          </button>
        }
      >
        {histQ.isLoading ? (
          <Loading label="Loading verification history…" />
        ) : histQ.error ? (
          <ErrorBox error={histQ.error} title="Could not load verification history" />
        ) : histQ.data?.items?.length ? (
          <div className="space-y-4">{histQ.data.items.map((r: any, i: number) => renderRun(r, i))}</div>
        ) : (
          <Empty
            title="No verification runs yet"
            label="Pick Document A above and run a verification to see field-level comparisons here."
          />
        )}
      </Card>
    </div>
  );
}
