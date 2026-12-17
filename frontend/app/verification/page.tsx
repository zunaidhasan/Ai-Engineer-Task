"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getDocs, getVerifications, runVerification } from "@/lib/api";
import { Badge, btnPrimary, Card, Empty, ErrorBox, Loading } from "@/components/ui";

export default function VerificationPage() {
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [last, setLast] = useState<any>(null);
  const qc = useQueryClient();
  const docsQ = useQuery({ queryKey: ["docs-for-verif"], queryFn: () => getDocs(1, 100) });
  const histQ = useQuery({ queryKey: ["verifications"], queryFn: getVerifications });
  const mut = useMutation({
    mutationFn: () => runVerification(a, b || undefined),
    onSuccess: (r) => { setLast(r); qc.invalidateQueries({ queryKey: ["verifications"] }); },
  });
  const docs = docsQ.data?.items || [];
  const cell = (v: any) => (v === null || v === undefined || v === "" ? <span className="text-gray-400">—</span> : String(v));
  const renderResults = (rs: any[]) => (
    <div className="space-y-6">
      {rs.map((r: any, idx: number) => (
        <div key={r.id || idx} className="rounded-xl border border-gray-200 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge value={r.verification_status} />
            <span className="text-sm font-medium">{r.invoice_number_a || ""}{r.invoice_number_b ? ` vs ${r.invoice_number_b}` : ""}</span>
            {r.match_score !== null && r.match_score !== undefined && <span className="text-xs text-gray-400">score {Number(r.match_score).toFixed(2)}</span>}
            {r.requires_manual_review && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">manual review</span>}
          </div>
          {r.match_basis && <p className="mt-1 text-xs text-gray-500">Basis: {r.match_basis}</p>}
          {r.field_comparisons?.length ? (
            <table className="mt-3 min-w-full text-sm">
              <thead><tr className="border-b border-gray-100 text-left text-xs uppercase text-gray-500">
                <th className="py-1 pr-3">Field</th><th className="py-1 pr-3">Document A</th><th className="py-1 pr-3">Document B</th><th className="py-1 pr-3">Difference</th><th className="py-1">Status</th>
              </tr></thead>
              <tbody>
                {r.field_comparisons.map((c: any, i: number) => (
                  <tr key={i} className={`border-b border-gray-50 ${c.status === "mismatch" ? "bg-red-50" : ""}`}>
                    <td className="py-1 pr-3 font-medium">{c.field}</td>
                    <td className="py-1 pr-3">{cell(c.value_a instanceof Array ? JSON.stringify(c.value_a) : c.value_a)}</td>
                    <td className="py-1 pr-3">{cell(c.value_b instanceof Array ? JSON.stringify(c.value_b) : c.value_b)}</td>
                    <td className="py-1 pr-3">{cell(c.difference)}</td>
                    <td className="py-1"><Badge value={c.status === "match" ? "match" : c.status === "mismatch" ? "mismatch" : "warning"} /> <span className="text-xs text-gray-500">{c.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="mt-2 text-sm text-gray-500">No comparable fields.</p>}
        </div>
      ))}
    </div>
  );
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Cross-Verification</h1>
        <p className="text-sm text-gray-500">PDF↔PDF and PDF↔Excel/CSV. Pick Document A and optionally Document B (leave B empty to auto-match against all other processed documents). Ambiguous matches are flagged, never assumed.</p>
      </div>
      <Card title="Run verification">
        {docsQ.isLoading ? <Loading /> : docsQ.error ? <ErrorBox error={docsQ.error} /> : (
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm">Document A
              <select className="mt-1 block rounded-lg border border-gray-300 px-3 py-2" value={a} onChange={(e) => setA(e.target.value)}>
                <option value="">Select…</option>
                {docs.map((d: any) => <option key={d.id} value={d.id}>{d.original_filename}</option>)}
              </select></label>
            <label className="text-sm">Document B (optional)
              <select className="mt-1 block rounded-lg border border-gray-300 px-3 py-2" value={b} onChange={(e) => setB(e.target.value)}>
                <option value="">Auto-match…</option>
                {docs.map((d: any) => <option key={d.id} value={d.id}>{d.original_filename}</option>)}
              </select></label>
            <button className={btnPrimary} disabled={!a || mut.isPending} onClick={() => mut.mutate()}>
              {mut.isPending ? "Running…" : "Run verification"}
            </button>
          </div>
        )}
        {mut.isError && <div className="mt-3 text-sm text-red-700">Failed: {String((mut.error as any)?.message || mut.error)}</div>}
      </Card>
      {last && <Card title="Latest run">{renderResults(last.results || [])}</Card>}
      <Card title="Verification history">
        {histQ.isLoading ? <Loading /> : histQ.data?.items?.length ? renderResults(histQ.data.items) : <Empty label="No verification runs yet." />}
      </Card>
    </div>
  );
}
