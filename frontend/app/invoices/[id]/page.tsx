"use client";
import { useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getInvoice, getValidation, patchInvoice, runValidation } from "@/lib/api";
import { Badge, btnPrimary, btnSecondary, Card, ErrorBox, inputCls, Loading, tdCls, thCls } from "@/components/ui";

const FIELDS = ["invoice_number", "invoice_date", "supplier_name", "customer_name", "subtotal", "tax", "total", "currency"] as const;

export default function InvoiceDetail() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const { data: inv, isLoading, error } = useQuery({ queryKey: ["invoice", id], queryFn: () => getInvoice(id) });
  const { data: val } = useQuery({ queryKey: ["validation", id], queryFn: () => getValidation(id) });
  const [form, setForm] = useState<Record<string, string> | null>(null);
  const [items, setItems] = useState<any[] | null>(null);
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
          description: r.description ?? "", quantity: r.quantity ?? null,
          unit_price: r.unit_price ?? null, tax: r.tax ?? null, amount: r.amount ?? null,
        })));
      const original = inv.line_items.map((l: any) => ({
        description: l.description, quantity: l.quantity, unit_price: l.unit_price,
        tax: l.tax, amount: l.amount,
      }));
      if (norm(original) !== norm(items)) line_items = items;
    }
    return { fields, line_items };
  };
  const pendingChanges = form ? collectChanges() : { fields: {}, line_items: undefined };
  const hasChanges = Object.keys(pendingChanges.fields).length > 0 || !!pendingChanges.line_items;

  const save = useMutation({
    mutationFn: () => patchInvoice(id, { ...collectChanges(), corrected_by: "ui-reviewer" }),
    onSuccess: () => { setSaved(true); setForm(null); setItems(null); qc.invalidateQueries({ queryKey: ["invoice", id] }); qc.invalidateQueries({ queryKey: ["validation", id] }); },
  });
  const rerun = useMutation({ mutationFn: () => runValidation(id), onSuccess: () => qc.invalidateQueries() });

  if (isLoading) return <Loading />;
  if (error || !inv) return <ErrorBox error={error} />;
  const editing = form !== null;
  const cur = (f: string) => (editing ? (form![f] ?? "") : (inv[f] ?? ""));
  const beginEdit = () => {
    const f: Record<string, string> = {};
    FIELDS.forEach((k) => (f[k] = inv[k] ?? ""));
    setForm(f);
    setItems(inv.line_items.map((li: any) => ({ description: li.description, quantity: li.quantity, unit_price: li.unit_price, tax: li.tax, amount: li.amount })));
    setSaved(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-bold">{inv.invoice_number || "Invoice (no number)"}</h1>
        <Badge value={inv.validation_status} />
        {inv.duplicate_status !== "none" && <Badge value={inv.duplicate_status} />}
        {inv.requires_manual_review && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">manual review</span>}
        <span className="text-xs text-gray-400">extracted via {inv.extraction_provider}</span>
      </div>
      {saved && <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">Correction saved — original values preserved in history below; validation rerun automatically.</div>}
      {val?.errors?.length > 0 && (
        <Card title="Validation errors & warnings">
          <ul className="space-y-1 text-sm">
            {val.errors.map((e: any, i: number) => (
              <li key={i}><Badge value={e.severity === "error" ? "invalid" : "warning"} />{" "}
                <span className="font-medium">{e.rule}</span> · {e.field}: {e.message}
                {e.expected && <span className="text-gray-500"> (expected {e.expected}, actual {e.actual})</span>}</li>
            ))}
          </ul>
        </Card>
      )}
      <Card title="Invoice fields (original vs corrected in Manual Review)">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {FIELDS.map((f) => (
            <label key={f} className="block">
              <span className="mb-1 block text-xs font-semibold uppercase text-gray-500">{f.replace("_", " ")}
                {inv.confidence?.[f] !== undefined && <span className="ml-1 font-normal normal-case text-gray-400">(conf {Number(inv.confidence[f]).toFixed(2)})</span>}</span>
              {editing
                ? <input aria-label={f} className={inputCls} value={cur(f)} onChange={(e) => setForm({ ...form, [f]: e.target.value })} />
                : <div className="rounded-lg bg-gray-50 px-3 py-2 text-sm">{inv[f] ?? "—"}</div>}
              {inv.missing_fields?.includes(f) && <span className="text-xs text-red-600">missing</span>}
            </label>
          ))}
        </div>
        <div className="mt-4 flex gap-2">
          {!editing ? (
            <>
              <button className={btnPrimary} onClick={beginEdit}>Correct values</button>
              <button className={btnSecondary} disabled={rerun.isPending} onClick={() => rerun.mutate()}>Rerun validation</button>
            </>
          ) : (
            <>
              <button className={btnPrimary} disabled={save.isPending || !hasChanges} onClick={() => save.mutate()}>
                {save.isPending ? "Saving…" : hasChanges ? "Save correction" : "No changes"}
              </button>
              <button className={btnSecondary} onClick={() => { setForm(null); setItems(null); }}>Cancel</button>
            </>
          )}
        </div>
        {save.isError && <div className="mt-2 text-sm text-red-700">Save failed: {String((save.error as any)?.message || save.error)}</div>}
      </Card>
      <Card title="Line items">
        <div className="overflow-x-auto">
          <table className="min-w-full">
            <thead><tr className="border-b border-gray-100">
              <th className={thCls}>Description</th><th className={thCls}>Qty</th><th className={thCls}>Unit price</th><th className={thCls}>Tax</th><th className={thCls}>Amount</th>
            </tr></thead>
            <tbody>
              {(items || inv.line_items).map((li: any, i: number) => (
                <tr key={i} className="border-b border-gray-50">
                  <td className={tdCls}>{editing ? <input className={inputCls} value={li.description || ""} onChange={(e) => { const c = [...items!]; c[i] = { ...c[i], description: e.target.value }; setItems(c); }} /> : (li.description || "—")}</td>
                  {editing
                    ? (["quantity", "unit_price", "tax", "amount"] as const).map((k) => (
                        <td key={k} className={tdCls}><input aria-label={`${li.description || "item"} ${k}`} className={inputCls} value={li[k] ?? ""} onChange={(e) => { const c = [...items!]; c[i] = { ...c[i], [k]: e.target.value || null }; setItems(c); }} /></td>))
                    : (<><td className={tdCls}>{li.quantity ?? "—"}</td><td className={tdCls}>{li.unit_price ?? "—"}</td><td className={tdCls}>{li.tax ?? "—"}</td><td className={tdCls}>{li.amount ?? "—"}</td></>)}
                </tr>
              ))}
            </tbody>
          </table>
          {!(items || inv.line_items).length && <p className="p-3 text-sm text-gray-500">No line items extracted.</p>}
        </div>
      </Card>
      <Card title="Source references & raw values">
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <div className="mb-1 text-xs font-semibold uppercase text-gray-500">Source references</div>
            <pre className="overflow-auto rounded-lg bg-gray-50 p-3 text-xs">{JSON.stringify(inv.source_references, null, 2)}</pre>
          </div>
          <div>
            <div className="mb-1 text-xs font-semibold uppercase text-gray-500">Original extracted values</div>
            <pre className="overflow-auto rounded-lg bg-gray-50 p-3 text-xs">{JSON.stringify(inv.raw_values, null, 2)}</pre>
          </div>
        </div>
        {!!inv.missing_fields?.length && <p className="mt-3 text-sm text-amber-700">Missing fields: {inv.missing_fields.join(", ")} (kept null — never invented)</p>}
      </Card>
      <Card title="Correction history">
        {inv.corrections?.length ? (
          <ul className="space-y-2 text-sm">
            {inv.corrections.map((c: any) => (
              <li key={c.id} className="rounded-lg bg-gray-50 px-3 py-2">
                <span className="font-medium">{c.field}</span>: <span className="text-gray-500 line-through">{String(c.original_value ?? "null")}</span>{" "}
                → <span className="font-medium">{String(c.corrected_value ?? "null")}</span>{" "}
                <span className="text-gray-400">by {c.corrected_by} · {c.created_at ? new Date(c.created_at).toLocaleString() : ""}{c.note ? ` · ${c.note}` : ""}</span>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-gray-500">No corrections yet.</p>}
      </Card>
    </div>
  );
}
