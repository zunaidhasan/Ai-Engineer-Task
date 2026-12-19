"use client";
import { useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Pencil, RefreshCw, Save } from "lucide-react";
import { formatDateTime, formatDecimal, formatQuantity, getInvoice, getValidation, humanize, patchInvoice, runValidation } from "@/lib/api";
import {
  Alert, Badge, btnPrimary, btnSecondary, Card, Empty, ErrorBox, inputCls, Loading, PageHeader, tdCls, tdRightCls, thCls, thRightCls, trCls,
} from "@/components/ui";
import { ValidationIssueRow } from "@/components/validation";

const FIELDS = ["invoice_number", "invoice_date", "supplier_name", "customer_name", "subtotal", "tax", "total", "currency"] as const;
const NUMERIC_FIELDS = new Set<string>(["subtotal", "tax", "total"]);
const LINE_KEYS = ["quantity", "unit_price", "tax", "amount"] as const;

// Field corrections are scalars; line-item corrections are JSON objects
// ({quantity, unit_price, amount}). Render object values as "key value · key value".
function correctionValues(c: { original_value: any; corrected_value: any }) {
  const isObj = (v: any) => v !== null && typeof v === "object" && !Array.isArray(v);
  if (isObj(c.original_value) || isObj(c.corrected_value)) {
    const o = isObj(c.original_value) ? c.original_value : {};
    const n = isObj(c.corrected_value) ? c.corrected_value : {};
    const allKeys = Array.from(new Set([...Object.keys(o), ...Object.keys(n)]));
    const changed = allKeys.filter((k) => JSON.stringify(o[k]) !== JSON.stringify(n[k]));
    const keys = changed.length ? changed : allKeys;
    const fmt = (obj: any) =>
      keys
        .map((k) => {
          const v = obj[k];
          return `${k} ${v !== null && typeof v === "object" ? JSON.stringify(v) : String(v ?? "null")}`;
        })
        .join(" · ");
    return { original: fmt(o), corrected: fmt(n) };
  }
  const scalar = (v: any) => {
    if (v === null || v === undefined) return "null";
    if (v === "") return "(empty)";
    return Array.isArray(v) ? JSON.stringify(v) : String(v);
  };
  return { original: scalar(c.original_value), corrected: scalar(c.corrected_value) };
}

function correctionFieldLabel(field: string): string {
  return String(field || "")
    .split(":")
    .map((part) => humanize(part))
    .join(": ");
}

export default function InvoiceDetail() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const { data: inv, isLoading, error } = useQuery({ queryKey: ["invoice", id], queryFn: () => getInvoice(id) });
  const { data: val } = useQuery({ queryKey: ["validation", id], queryFn: () => getValidation(id) });
  const [form, setForm] = useState<Record<string, string> | null>(null);
  const [items, setItems] = useState<any[] | null>(null);
  const [note, setNote] = useState("");
  const [saved, setSaved] = useState(false);

  // Only send genuinely changed values so the audit trail has no no-op rows.
  const collectChanges = () => {
    const fields: Record<string, string> = {};
    if (form) {
      FIELDS.forEach((k) => {
        const orig = inv?.[k] === null || inv?.[k] === undefined ? "" : String(inv[k]);
        const cur = form[k] ?? "";
        if (orig !== cur) fields[k] = cur;
      });
    }
    let line_items: any[] | undefined;
    if (items && inv) {
      const norm = (rows: any[]) =>
        JSON.stringify(rows.map((r) => ({
          id: r.id ?? null, description: r.description ?? "", quantity: r.quantity ?? null,
          unit_price: r.unit_price ?? null, tax: r.tax ?? null, amount: r.amount ?? null,
        })));
      const original = inv.line_items.map((l: any) => ({
        id: l.id ?? null, description: l.description, quantity: l.quantity, unit_price: l.unit_price,
        tax: l.tax, amount: l.amount,
      }));
      if (norm(original) !== norm(items)) line_items = items;
    }
    return { fields, line_items };
  };
  const pendingChanges = form ? collectChanges() : { fields: {}, line_items: undefined };
  const hasChanges = Object.keys(pendingChanges.fields).length > 0 || !!pendingChanges.line_items;

  const save = useMutation({
    mutationFn: () =>
      patchInvoice(id, {
        ...collectChanges(),
        corrected_by: "ui-reviewer",
        note: note.trim() || null,
      }),
    onSuccess: () => {
      setSaved(true);
      setForm(null);
      setItems(null);
      setNote("");
      qc.invalidateQueries({ queryKey: ["invoice", id] });
      qc.invalidateQueries({ queryKey: ["validation", id] });
      qc.invalidateQueries({ queryKey: ["stats"] });
    },
  });
  const rerun = useMutation({
    mutationFn: () => runValidation(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["invoice", id] });
      qc.invalidateQueries({ queryKey: ["validation", id] });
      qc.invalidateQueries({ queryKey: ["stats"] });
    },
  });

  if (isLoading) return <Loading label="Loading invoice…" />;
  if (error || !inv) return <ErrorBox error={error} title="Could not load invoice" />;

  const editing = form !== null;
  const cur = (f: string) => (editing ? (form![f] ?? "") : (inv[f] ?? ""));
  const lineItems: any[] = items || inv.line_items || [];
  const issues: any[] = val?.errors || [];
  const errorCount = issues.filter((e) => e.severity === "error").length;
  const warningCount = issues.length - errorCount;

  const beginEdit = () => {
    const f: Record<string, string> = {};
    FIELDS.forEach((k) => (f[k] = inv[k] ?? ""));
    setForm(f);
    setItems((inv.line_items || []).map((li: any) => ({
      id: li.id, description: li.description, quantity: li.quantity, unit_price: li.unit_price, tax: li.tax, amount: li.amount,
    })));
    setNote("");
    setSaved(false);
    save.reset();
  };

  const meta = [
    inv.supplier_name || "Unknown supplier",
    inv.customer_name ? `Customer: ${inv.customer_name}` : null,
    inv.invoice_date || null,
    inv.extraction_provider ? `Extracted via ${humanize(inv.extraction_provider)}` : null,
  ].filter(Boolean);

  return (
    <div className="space-y-5">
      <PageHeader
        backHref="/invoices"
        backLabel="Back to invoices"
        title={inv.invoice_number || "Invoice (no number)"}
        description={meta.join(" · ")}
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge value={inv.validation_status} />
            {inv.duplicate_status && inv.duplicate_status !== "none" && (
              <Badge value={inv.duplicate_status} label={`Duplicate ${inv.duplicate_status}`} />
            )}
            {inv.requires_manual_review && <Badge value="manual_review" />}
          </div>
        }
      />

      {saved && (
        <Alert tone="success">
          Correction saved — original values preserved in history below; validation rerun automatically.
        </Alert>
      )}

      {issues.length > 0 && (
        <Card
          title="Validation issues"
          description={`${errorCount} error${errorCount === 1 ? "" : "s"} · ${warningCount} warning${warningCount === 1 ? "" : "s"} · deterministic Decimal rules`}
        >
          <ul className="divide-y divide-gray-100">
            {issues.map((e: any, i: number) => (
              <ValidationIssueRow key={`${e.rule}-${e.field}-${i}`} issue={e} />
            ))}
          </ul>
        </Card>
      )}
      {val && issues.length === 0 && (
        <Alert tone="success">No validation issues — this invoice passes the arithmetic and completeness checks.</Alert>
      )}

      <Card
        title="Invoice fields"
        description={editing ? "Edit values below, then save. Changes are recorded in the correction history." : "Original extracted values. Choose “Correct values” to edit; every change is logged with its original value."}
        actions={editing ? <Badge value="pending" label="Editing" /> : undefined}
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FIELDS.map((f) => {
            const missing = inv.missing_fields?.includes(f);
            const conf = inv.confidence?.[f];
            const empty = inv[f] === null || inv[f] === undefined || inv[f] === "";
            return (
              <div key={f}>
                <label
                  htmlFor={`field-${f}`}
                  className="mb-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-medium text-gray-600"
                >
                  <span>{humanize(f)}</span>
                  {conf !== undefined && (
                    <span className="rounded bg-gray-100 px-1.5 py-px text-[11px] font-normal tabular-nums text-gray-500">
                      conf {Number(conf).toFixed(2)}
                    </span>
                  )}
                  {missing && <span className="rounded bg-red-50 px-1.5 py-px text-[11px] font-medium text-red-700">missing</span>}
                </label>
                {editing ? (
                  <input
                    id={`field-${f}`}
                    aria-label={f}
                    inputMode={NUMERIC_FIELDS.has(f) ? "decimal" : undefined}
                    className={inputCls}
                    value={cur(f)}
                    onChange={(e) => setForm({ ...form, [f]: e.target.value })}
                  />
                ) : (
                  <div
                    className={`min-h-[38px] rounded-lg border border-gray-100 bg-gray-50 px-3 py-2 text-sm text-gray-900 ${
                      NUMERIC_FIELDS.has(f) ? "tabular-nums" : ""
                    }`}
                  >
                    {empty ? <span className="text-gray-400">Not extracted</span> : String(inv[f])}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-4">
          {!editing ? (
            <>
              <button type="button" className={btnPrimary} onClick={beginEdit}>
                <Pencil size={15} aria-hidden="true" /> Correct values
              </button>
              <button type="button" className={btnSecondary} disabled={rerun.isPending} onClick={() => rerun.mutate()}>
                <RefreshCw size={15} aria-hidden="true" className={rerun.isPending ? "animate-spin" : undefined} />
                {rerun.isPending ? "Rerunning…" : "Rerun validation"}
              </button>
              {rerun.isSuccess && !rerun.isPending && (
                <span role="status" className="text-xs text-gray-500">Validation re-run requested.</span>
              )}
            </>
          ) : (
            <>
              <input
                aria-label="Correction note"
                className={`${inputCls} max-w-xs`}
                placeholder="Correction note (optional)…"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <button type="button" className={btnPrimary} disabled={save.isPending || !hasChanges} onClick={() => save.mutate()}>
                {save.isPending ? (
                  <Loader2 size={15} aria-hidden="true" className="animate-spin" />
                ) : (
                  <Save size={15} aria-hidden="true" />
                )}
                {save.isPending ? "Saving…" : hasChanges ? "Save correction" : "No changes"}
              </button>
              <button
                type="button"
                className={btnSecondary}
                disabled={save.isPending}
                onClick={() => { setForm(null); setItems(null); setNote(""); save.reset(); }}
              >
                Cancel
              </button>
              {hasChanges && <span className="text-xs text-gray-500">Unsaved changes</span>}
            </>
          )}
        </div>
        {save.isError && (
          <div className="mt-3">
            <ErrorBox error={save.error} title="Could not save correction" />
          </div>
        )}
        {rerun.isError && (
          <div className="mt-3">
            <ErrorBox error={rerun.error} title="Could not re-run validation" />
          </div>
        )}
      </Card>

      <Card
        title="Line items"
        description={editing ? "Edit quantities, prices, tax, and amounts below." : `${lineItems.length} item${lineItems.length === 1 ? "" : "s"} extracted.`}
      >
        {lineItems.length ? (
          <div className="overflow-x-auto">
            <table className={`${editing ? "min-w-[760px]" : "min-w-[600px]"} w-full`}>
              <thead>
                <tr className="border-b border-gray-200">
                  <th className={thCls}>Description</th>
                  <th className={thRightCls}>Qty</th>
                  <th className={thRightCls}>Unit price</th>
                  <th className={thRightCls}>Tax</th>
                  <th className={thRightCls}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {lineItems.map((li: any, i: number) => (
                  <tr key={li.id || i} className={trCls}>
                    <td className={tdCls}>
                      {editing ? (
                        <input
                          aria-label={`Line item ${i + 1} description`}
                          className={inputCls}
                          style={{ minWidth: "12rem" }}
                          value={li.description || ""}
                          onChange={(e) => {
                            const c = [...items!];
                            c[i] = { ...c[i], description: e.target.value };
                            setItems(c);
                          }}
                        />
                      ) : li.description ? (
                        <span className="block max-w-[320px] whitespace-normal break-words text-gray-900">{li.description}</span>
                      ) : (
                        <span className="text-gray-400">—</span>
                      )}
                    </td>
                    {LINE_KEYS.map((k) => (
                      <td key={k} className={tdRightCls}>
                        {editing ? (
                          <input
                            aria-label={`${li.description || "item"} ${k}`}
                            inputMode="decimal"
                            className={inputCls}
                            style={{ width: "6.5rem" }}
                            value={li[k] ?? ""}
                            onChange={(e) => {
                              const c = [...items!];
                              c[i] = { ...c[i], [k]: e.target.value || null };
                              setItems(c);
                            }}
                          />
                        ) : li[k] !== null && li[k] !== undefined && li[k] !== "" ? (
                          <span className={k === "amount" ? "font-medium text-gray-900 tabular-nums" : "tabular-nums"}>
                            {k === "quantity" ? formatQuantity(li[k]) : formatDecimal(li[k])}
                          </span>
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty label="No line items were extracted for this invoice." />
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <Card title="Source & raw data" description="Where each field came from and the untouched values returned by the extractor.">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="min-w-0">
                <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500">Source references</div>
                {Object.keys(inv.source_references || {}).length ? (
                  <pre className="max-h-72 overflow-auto rounded-lg border border-gray-100 bg-gray-50 p-3 text-xs leading-relaxed text-gray-700">
                    {JSON.stringify(inv.source_references, null, 2)}
                  </pre>
                ) : (
                  <p className="text-sm text-gray-500">None recorded.</p>
                )}
              </div>
              <div className="min-w-0">
                <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500">Original extracted values</div>
                {Object.keys(inv.raw_values || {}).length ? (
                  <pre className="max-h-72 overflow-auto rounded-lg border border-gray-100 bg-gray-50 p-3 text-xs leading-relaxed text-gray-700">
                    {JSON.stringify(inv.raw_values, null, 2)}
                  </pre>
                ) : (
                  <p className="text-sm text-gray-500">None recorded.</p>
                )}
              </div>
            </div>
            {!!inv.missing_fields?.length && (
              <div className="mt-4">
                <Alert tone="warning">
                  Missing fields: {inv.missing_fields.map((f: string) => humanize(f)).join(", ")} — kept empty, never invented.
                </Alert>
              </div>
            )}
          </Card>
        </div>

        <div className="lg:col-span-2">
          <Card
            title="Correction history"
            description={inv.corrections?.length ? `${inv.corrections.length} recorded change${inv.corrections.length === 1 ? "" : "s"} · newest first` : "Original values are preserved here after every save."}
          >
            {inv.corrections?.length ? (
              <ul className="space-y-2">
                {inv.corrections.map((c: any) => {
                  const v = correctionValues(c);
                  return (
                    <li key={c.id} className="rounded-lg border border-gray-100 bg-gray-50/80 px-3 py-2.5 text-sm">
                      <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-1">
                        <span className="font-semibold text-gray-900">{correctionFieldLabel(c.field)}</span>
                        <span className="text-gray-400" aria-hidden="true">·</span>
                        <span className="break-all text-gray-500 line-through decoration-gray-400">{v.original}</span>
                        <span className="text-gray-400" aria-hidden="true">→</span>
                        <span className="break-all font-medium text-gray-900">{v.corrected}</span>
                      </div>
                      <div className="mt-1 text-xs text-gray-500">
                        by <span className="font-medium text-gray-600">{c.corrected_by}</span>
                        {c.created_at ? ` · ${formatDateTime(c.created_at)}` : ""}
                        {c.note ? ` · ${c.note}` : ""}
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-gray-500">No corrections yet.</p>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
