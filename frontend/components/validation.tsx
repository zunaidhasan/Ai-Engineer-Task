"use client";
import Link from "next/link";
import { Badge } from "@/components/ui";
import { humanize } from "@/lib/api";

export type ValidationIssue = {
  rule?: string | null;
  field?: string | null;
  severity?: string | null;
  message?: string | null;
  expected?: unknown;
  actual?: unknown;
};

type MatchRecord = Record<string, string>;

/**
 * Duplicate findings embed the matched records as a Python repr list
 * (`Duplicate status=confirmed: [{'invoice_number': '…', ...}]`).
 * Parse that flat key/value list so the UI can present it as readable records
 * instead of a raw blob, without eval'ing server text.
 */
export function parseDuplicateMessage(message?: string | null): { status: string; records: MatchRecord[] } | null {
  if (!message) return null;
  const m = /^Duplicate status=([^:]+):\s*(\[[\s\S]*\])\s*$/.exec(message.trim());
  if (!m) return null;
  const records: MatchRecord[] = [];
  for (const obj of m[2].matchAll(/\{([^{}]*)\}/g)) {
    const rec: MatchRecord = {};
    for (const kv of obj[1].matchAll(/'([^']+)':\s*(?:'([^']*)'|None|([^,}]+))/g)) {
      rec[kv[1]] = kv[2] ?? (kv[3] ?? "").trim();
    }
    records.push(rec);
  }
  return { status: m[1].trim(), records };
}

function duplicateSummary(status: string, count: number): string {
  const label =
    status === "confirmed" ? "Confirmed duplicate" : status === "probable" ? "Probable duplicate" : `${humanize(status)} duplicate`;
  return `${label} — matches ${count} existing invoice record${count === 1 ? "" : "s"}.`;
}

/** Human-readable, single-line description of a validation finding. */
export function describeIssue(issue: ValidationIssue): string {
  const dup = parseDuplicateMessage(issue.message);
  if (dup) return duplicateSummary(dup.status, dup.records.length);
  return issue.message || "Validation rule triggered.";
}

export function ValidationIssueRow({ issue, href }: { issue: ValidationIssue; href?: string }) {
  const dup = parseDuplicateMessage(issue.message);
  const severity = issue.severity === "error" ? "invalid" : "warning";
  const rule = humanize(issue.rule || "issue");
  const detail = describeIssue(issue);
  const hasExpected = !dup && (issue.expected !== null && issue.expected !== undefined || issue.actual !== null && issue.actual !== undefined);

  return (
    <li className="flex items-start gap-2.5 py-2.5 first:pt-0 last:pb-0">
      <Badge value={severity} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="text-sm font-medium text-gray-900">{rule}</span>
          {issue.field && <span className="text-xs text-gray-500">{humanize(issue.field)}</span>}
          {href && (
            <Link
              href={href}
              className="ml-auto shrink-0 rounded text-xs font-medium text-indigo-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1"
            >
              Open invoice
            </Link>
          )}
        </div>
        <p className="mt-0.5 break-words text-sm text-gray-600">{detail}</p>
        {hasExpected && (
          <p className="mt-0.5 text-xs text-gray-500">
            Expected <span className="font-medium text-gray-700">{String(issue.expected ?? "—")}</span>
            <span className="mx-1.5 text-gray-300">·</span>
            Actual <span className="font-medium text-gray-700">{String(issue.actual ?? "—")}</span>
          </p>
        )}
        {dup && dup.records.length > 0 && (
          <details className="group mt-1.5 text-xs text-gray-500">
            <summary className="w-fit cursor-pointer select-none rounded font-medium text-indigo-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1">
              Matched records ({dup.records.length})
            </summary>
            <ul className="mt-1.5 space-y-1">
              {dup.records.map((r, i) => (
                <li key={i} className="flex flex-wrap gap-x-3 gap-y-0.5 rounded-md border border-gray-100 bg-gray-50 px-2.5 py-1.5 text-gray-600">
                  {Object.entries(r).map(([k, v]) => (
                    <span key={k} className="whitespace-nowrap">
                      <span className="text-gray-400">{humanize(k)}:</span> {v || "—"}
                    </span>
                  ))}
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </li>
  );
}
