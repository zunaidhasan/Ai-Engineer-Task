"use client";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { FileText, Search as SearchIcon, SlidersHorizontal, Sparkles } from "lucide-react";
import { humanize, keywordSearch, semanticSearch } from "@/lib/api";
import { btnPrimary, btnSecondary, Card, Empty, ErrorBox, inputCls, labelCls, Loading, PageHeader, selectCls } from "@/components/ui";

type Mode = "keyword" | "semantic";

const EXAMPLES: Record<Mode, string[]> = {
  keyword: ["Acme", "INV-2025", "office supplies"],
  semantic: ["supplier payments in January", "invoice for office furniture", "overdue utilities"],
};

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function highlight(text: string, query: string) {
  const terms = query.split(/\s+/).map((t) => t.trim()).filter(Boolean);
  if (!terms.length || !text) return text;
  const re = new RegExp(`(${terms.map(escapeRegExp).join("|")})`, "ig");
  const lower = new Set(terms.map((t) => t.toLowerCase()));
  return text.split(re).map((part, i) =>
    lower.has(part.toLowerCase()) ? (
      <mark key={i} className="rounded bg-amber-100 px-0.5 text-amber-900">{part}</mark>
    ) : (
      <span key={i}>{part}</span>
    )
  );
}

function formatScore(score: any) {
  if (typeof score !== "number" || Number.isNaN(score)) return "—";
  return score.toLocaleString(undefined, { maximumFractionDigits: 3 });
}

export default function SearchPage() {
  const [q, setQ] = useState("");
  const [mode, setMode] = useState<Mode>("keyword");
  const [showFilters, setShowFilters] = useState(false);
  const [supplier, setSupplier] = useState("");
  const [fileType, setFileType] = useState("");
  const [docStatus, setDocStatus] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [minTotal, setMinTotal] = useState("");
  const [maxTotal, setMaxTotal] = useState("");
  const [results, setResults] = useState<any[] | null>(null);
  const [lastQuery, setLastQuery] = useState("");
  const [lastMode, setLastMode] = useState<Mode>("keyword");
  const [error, setError] = useState("");

  const hasFilters = Boolean(supplier.trim() || fileType || docStatus || dateFrom || dateTo || minTotal.trim() || maxTotal.trim());
  const clearFilters = () => {
    setSupplier("");
    setFileType("");
    setDocStatus("");
    setDateFrom("");
    setDateTo("");
    setMinTotal("");
    setMaxTotal("");
  };

  const mut = useMutation({
    mutationFn: ({ query, m }: { query: string; m: Mode }) => {
      if (m === "keyword") {
        const params = new URLSearchParams();
        if (supplier.trim()) params.set("supplier", supplier.trim());
        if (fileType) params.set("file_type", fileType);
        if (docStatus) params.set("status", docStatus);
        if (dateFrom) params.set("date_from", dateFrom);
        if (dateTo) params.set("date_to", dateTo);
        if (minTotal.trim()) params.set("min_total", minTotal.trim());
        if (maxTotal.trim()) params.set("max_total", maxTotal.trim());
        const extra = params.toString() ? `&${params.toString()}` : "";
        return keywordSearch(query, extra);
      }
      return semanticSearch(query, {
        supplier: supplier.trim() || undefined,
        doc_type: fileType || undefined,
        status: docStatus || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        min_total: minTotal.trim() || undefined,
        max_total: maxTotal.trim() || undefined,
      });
    },
    onSuccess: (r: any, vars) => {
      setResults(r.results || []);
      setLastQuery(vars.query);
      setLastMode(vars.m);
      setError("");
    },
    onError: (e: any, vars) => {
      setError(String(e?.message || e));
      setResults([]);
      setLastQuery(vars.query);
      setLastMode(vars.m);
    },
  });

  const canSearch = mode === "keyword" ? Boolean(q.trim() || hasFilters) : Boolean(q.trim());
  const run = () => {
    const query = q.trim();
    if (canSearch && !mut.isPending) mut.mutate({ query, m: mode });
  };

  const fallback = lastMode === "semantic" && (results || []).some((r: any) => r.match_type === "keyword_fallback");

  return (
    <div className="space-y-5">
      <PageHeader
        title="Search"
        description="Keyword search over extracted text, or semantic search over document embeddings. Semantic search falls back to keyword when embeddings are unavailable."
      />

      <Card>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run();
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex overflow-hidden rounded-lg border border-gray-300 bg-white" role="group" aria-label="Search mode">
              {(["keyword", "semantic"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={mode === m}
                  onClick={() => setMode(m)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500 ${
                    mode === m ? "bg-indigo-600 text-white" : "bg-white text-gray-600 hover:bg-gray-50"
                  }`}
                >
                  {m === "semantic" && <Sparkles size={13} aria-hidden="true" />}
                  {m}
                </button>
              ))}
            </div>

            <div className="relative min-w-[220px] flex-1">
              <SearchIcon size={15} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                aria-label="Search query"
                className={`${inputCls} pl-9`}
                placeholder={mode === "keyword" ? "e.g. Acme INV-2025" : "e.g. supplier payments in January"}
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>

            <button
              type="button"
              className={btnSecondary}
              aria-expanded={showFilters}
              onClick={() => setShowFilters((v) => !v)}
            >
              <SlidersHorizontal size={15} aria-hidden="true" />
              Filters{hasFilters ? " •" : ""}
            </button>

            <button type="submit" className={btnPrimary} disabled={mut.isPending || !canSearch}>
              {mut.isPending ? <LoaderLabel /> : <SearchIcon size={15} aria-hidden="true" />}
              {mut.isPending ? "Searching…" : "Search"}
            </button>
          </div>

          {showFilters && (
            <div className="mt-3 grid gap-3 rounded-lg border border-gray-200 bg-gray-50/70 p-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label htmlFor="search-supplier" className={labelCls}>Supplier</label>
                <input
                  id="search-supplier"
                  className={inputCls}
                  placeholder="e.g. Acme"
                  value={supplier}
                  onChange={(e) => setSupplier(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="search-type" className={labelCls}>Document type</label>
                <select id="search-type" className={selectCls} value={fileType} onChange={(e) => setFileType(e.target.value)}>
                  <option value="">All types</option>
                  <option value="pdf">PDF</option>
                  <option value="image">Image</option>
                  <option value="excel">Excel</option>
                  <option value="csv">CSV</option>
                </select>
              </div>
              <div>
                <label htmlFor="search-status" className={labelCls}>Processing status</label>
                <select id="search-status" className={selectCls} value={docStatus} onChange={(e) => setDocStatus(e.target.value)}>
                  <option value="">All statuses</option>
                  <option value="completed">Completed</option>
                  <option value="partial">Partial</option>
                  <option value="queued">Queued</option>
                  <option value="processing">Processing</option>
                  <option value="failed">Failed</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="search-min" className={labelCls}>Min total</label>
                  <input
                    id="search-min"
                    inputMode="decimal"
                    className={inputCls}
                    placeholder="0.00"
                    value={minTotal}
                    onChange={(e) => setMinTotal(e.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor="search-max" className={labelCls}>Max total</label>
                  <input
                    id="search-max"
                    inputMode="decimal"
                    className={inputCls}
                    placeholder="10000"
                    value={maxTotal}
                    onChange={(e) => setMaxTotal(e.target.value)}
                  />
                </div>
              </div>
              <div>
                <label htmlFor="search-date-from" className={labelCls}>Invoice date from</label>
                <input
                  id="search-date-from"
                  type="date"
                  className={inputCls}
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="search-date-to" className={labelCls}>Invoice date to</label>
                <input
                  id="search-date-to"
                  type="date"
                  className={inputCls}
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                />
              </div>
              {hasFilters && (
                <div className="flex items-end sm:col-span-2">
                  <button type="button" onClick={clearFilters} className="text-sm font-medium text-indigo-700 hover:underline">
                    Clear all filters
                  </button>
                </div>
              )}
            </div>
          )}
          <p className="mt-2 text-xs text-gray-500">
            {mode === "keyword"
              ? "Keyword mode ranks documents by term frequency across extracted text."
              : "Semantic mode compares embeddings of your query against indexed document chunks."}
          </p>
        </form>
      </Card>

      {results === null && !mut.isPending && (
        <Card title="Try a search" description="Search runs across all processed documents.">
          <div className="flex flex-wrap items-center gap-2">
            {EXAMPLES[mode].map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => setQ(ex)}
                className="rounded-full border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-medium text-gray-600 transition-colors hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
              >
                {ex}
              </button>
            ))}
          </div>
          <p className="mt-3 text-sm text-gray-500">
            Tip: keyword search matches words and invoice numbers; semantic search works better for concepts and natural-language questions.
          </p>
        </Card>
      )}

      {mut.isPending && <Loading label="Searching documents…" />}

      {error && !mut.isPending && <ErrorBox error={error} title="Search failed" />}

      {results !== null && !error && !mut.isPending && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-gray-500" role="status">
            <span>
              <span className="font-semibold text-gray-800">{results.length}</span> result{results.length === 1 ? "" : "s"}
              {lastQuery ? ` for “${lastQuery}”` : " matching filters"} ·{" "}
              {lastMode === "semantic" ? "Semantic" : "Keyword"} search
            </span>
            {fallback && <span className="text-amber-700">No embeddings indexed — keyword fallback used.</span>}
          </div>

          {results.length === 0 ? (
            <Empty
              title="No matches"
              label={`Nothing matched “${lastQuery}”. Try fewer or different terms${lastMode === "keyword" ? ", or switch to Semantic search." : "."}`}
            />
          ) : (
            results.map((r: any, i: number) => (
              <article key={`${r.document_id}-${i}`} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                      <FileText size={15} aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      {r.document_id ? (
                        <Link
                          href={`/documents/${r.document_id}`}
                          className="block truncate font-medium text-indigo-700 hover:underline"
                          title={r.filename || undefined}
                        >
                          {r.filename || "Untitled document"}
                        </Link>
                      ) : (
                        <span className="block truncate font-medium text-gray-900">{r.filename || "Untitled document"}</span>
                      )}
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-gray-500">
                        <span className="rounded bg-gray-100 px-1.5 py-px font-medium text-gray-600">
                          {r.match_type === "semantic" ? "Semantic match" : r.match_type === "keyword_fallback" ? "Keyword fallback" : "Keyword match"}
                        </span>
                        {r.file_type && <span>{String(r.file_type).toUpperCase()}</span>}
                        {r.status && <span>· {humanize(r.status)}</span>}
                        {r.source_reference?.page && <span>· Page {r.source_reference.page}</span>}
                        {r.source_reference?.sheet && <span>· Sheet {r.source_reference.sheet}</span>}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 rounded bg-gray-50 px-2 py-1 text-xs tabular-nums text-gray-500">
                    score {formatScore(r.score)}
                  </span>
                </div>
                {r.snippet && (
                  <p className="mt-2.5 break-words text-sm leading-relaxed text-gray-600">
                    …{highlight(String(r.snippet), lastQuery)}…
                  </p>
                )}
              </article>
            ))
          )}
        </div>
      )}
    </div>
  );
}

function LoaderLabel() {
  return <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />;
}
