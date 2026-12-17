"use client";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { keywordSearch, semanticSearch } from "@/lib/api";
import { btnPrimary, Card, inputCls } from "@/components/ui";

export default function SearchPage() {
  const [q, setQ] = useState("");
  const [mode, setMode] = useState<"keyword" | "semantic">("keyword");
  const [results, setResults] = useState<any[] | null>(null);
  const [error, setError] = useState("");
  const mut = useMutation({
    mutationFn: () => (mode === "keyword" ? keywordSearch(q) : semanticSearch(q)),
    onSuccess: (r: any) => { setResults(r.results || []); setError(""); },
    onError: (e: any) => { setError(String(e.message || e)); setResults([]); },
  });
  const run = () => { if (q.trim()) mut.mutate(); };
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Search</h1>
        <p className="text-sm text-gray-500">Keyword search over extracted text, or semantic search over document embeddings (falls back to keyword when embeddings are unavailable).</p>
      </div>
      <Card>
        <div className="flex flex-wrap gap-2">
          <div className="flex overflow-hidden rounded-lg border border-gray-300">
            {(["keyword", "semantic"] as const).map((m) => (
              <button key={m} onClick={() => setMode(m)}
                className={`px-3 py-2 text-sm font-medium ${mode === m ? "bg-indigo-600 text-white" : "bg-white text-gray-600"}`}>{m}</button>
            ))}
          </div>
          <input className={`${inputCls} max-w-md flex-1`} placeholder={mode === "keyword" ? "e.g. Acme INV-2025" : "e.g. supplier payments in January"}
            value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && run()} />
          <button className={btnPrimary} disabled={mut.isPending || !q.trim()} onClick={run}>{mut.isPending ? "Searching…" : "Search"}</button>
        </div>
        {error && <div className="mt-3 text-sm text-red-700">{error}</div>}
      </Card>
      {results !== null && (
        <div className="space-y-3">
          {results.length === 0 && <p className="text-sm text-gray-500">No results for “{q}”.</p>}
          {results.map((r: any, i: number) => (
            <div key={r.document_id + i} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Link href={`/documents/${r.document_id}`} className="font-medium text-indigo-700 hover:underline">{r.filename}</Link>
                <span className="text-xs text-gray-400">{r.match_type} · score {typeof r.score === "number" ? r.score.toFixed(3) : r.score}</span>
              </div>
              <p className="mt-1 text-sm text-gray-600">…{r.snippet}…</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
