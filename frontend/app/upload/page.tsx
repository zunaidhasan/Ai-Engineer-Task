"use client";
import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, FileText, Loader2, UploadCloud, X } from "lucide-react";
import { formatBytes, uploadFiles } from "@/lib/api";
import { Alert, Badge, btnPrimary, Card, ErrorBox, PageHeader } from "@/components/ui";

const STEPS = [
  { title: "Validated on arrival", body: "File type and magic bytes are checked; oversized or unsupported files are rejected per file." },
  { title: "Runs in the background", body: "Each accepted file gets a background job (OCR for scans, direct parsing for digital files)." },
  { title: "Extracted & validated", body: "Fields and line items are extracted, then deterministic rules check totals, missing values, and duplicates." },
  { title: "Reviewed where needed", body: "Flagged invoices appear in the Validation Center and Manual Review queue for correction." },
];

export default function UploadPage() {
  const [files, setFiles] = useState<File[]>([]);
  const [drag, setDrag] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const qc = useQueryClient();

  const mut = useMutation({
    mutationFn: () => uploadFiles(files, setProgress),
    onSuccess: (r) => {
      setResult(r);
      setProgress(100);
      setFiles([]);
      qc.invalidateQueries();
    },
    onError: (e: any) => {
      setError(String(e?.message || e));
      setProgress(0);
    },
  });

  const pending = mut.isPending;
  const add = (list: FileList | File[] | null) => {
    if (!list || pending) return;
    const incoming = Array.from(list);
    setFiles((prev) => {
      const seen = new Set(prev.map((f) => `${f.name}:${f.size}:${f.lastModified}`));
      return [...prev, ...incoming.filter((f) => !seen.has(`${f.name}:${f.size}:${f.lastModified}`))];
    });
    setResult(null);
    setError("");
  };

  const start = () => {
    if (!files.length || pending) return;
    setError("");
    setResult(null);
    setProgress(0);
    mut.mutate();
  };

  const totalBytes = files.reduce((sum, f) => sum + f.size, 0);
  const rows: any[] = result ? result.results || [result] : [];
  const accepted = rows.filter((r) => r.accepted !== false).length;
  const rejected = rows.length - accepted;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Upload documents"
        description="PDF (digital & scanned), JPG/JPEG/PNG/TIFF, XLSX/XLS, CSV. Multiple files supported — one bad file never blocks the batch."
      />

      <div className="grid items-start gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Card title="Select files" description="Drop files or browse. Nothing is uploaded until you confirm.">
            <div
              role="button"
              tabIndex={0}
              aria-label="Choose files to upload"
              aria-disabled={pending}
              onClick={() => !pending && inputRef.current?.click()}
              onKeyDown={(e) => {
                if (!pending && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  inputRef.current?.click();
                }
              }}
              onDragOver={(e) => { e.preventDefault(); if (!pending) setDrag(true); }}
              onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrag(false); }}
              onDrop={(e) => { e.preventDefault(); setDrag(false); add(e.dataTransfer.files); }}
              className={`rounded-xl border-2 border-dashed p-8 text-center transition sm:p-10 ${
                drag
                  ? "border-indigo-500 bg-indigo-50 ring-4 ring-indigo-500/10"
                  : "border-gray-300 hover:border-indigo-400 hover:bg-gray-50/60"
              } ${pending ? "pointer-events-none opacity-60" : "cursor-pointer"}`}
            >
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <UploadCloud size={24} aria-hidden="true" />
              </span>
              <p className="mt-3 text-sm font-medium text-gray-800">Drag &amp; drop files here, or click to browse</p>
              <p className="mt-1 text-xs text-gray-500">
                Up to 50 files per batch · 100 MB per file · processing runs in the background
              </p>
              <input
                ref={inputRef}
                type="file"
                multiple
                className="hidden"
                accept=".pdf,.jpg,.jpeg,.png,.tif,.tiff,.xlsx,.xls,.csv"
                onChange={(e) => {
                  add(e.target.files);
                  e.target.value = "";
                }}
              />
            </div>

            {files.length > 0 && (
              <div className="mt-4 space-y-2.5">
                <div className="flex items-center justify-between gap-3 text-xs text-gray-500">
                  <span>
                    {files.length} file{files.length === 1 ? "" : "s"} selected · {formatBytes(totalBytes)}
                  </span>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => setFiles([])}
                    className="font-medium text-gray-500 hover:text-gray-800 disabled:opacity-50"
                  >
                    Clear all
                  </button>
                </div>

                <ul className="divide-y divide-gray-100 overflow-hidden rounded-lg border border-gray-200">
                  {files.map((f, i) => (
                    <li key={`${f.name}-${f.size}-${f.lastModified}-${i}`} className="flex items-center gap-2.5 px-3 py-2 text-sm">
                      <FileText size={16} aria-hidden="true" className="shrink-0 text-indigo-500" />
                      <span className="min-w-0 flex-1 truncate" title={f.name}>{f.name}</span>
                      <span className="shrink-0 text-xs tabular-nums text-gray-400">{formatBytes(f.size)}</span>
                      <button
                        type="button"
                        aria-label={`Remove ${f.name}`}
                        disabled={pending}
                        onClick={() => setFiles(files.filter((_, j) => j !== i))}
                        className="rounded p-1 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700 disabled:opacity-50"
                      >
                        <X size={15} aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>

                <div className="flex flex-wrap items-center gap-3">
                  <button type="button" className={btnPrimary} disabled={pending} onClick={start}>
                    {pending ? (
                      <Loader2 size={15} aria-hidden="true" className="animate-spin" />
                    ) : (
                      <UploadCloud size={15} aria-hidden="true" />
                    )}
                    {pending ? `Uploading… ${progress}%` : `Upload ${files.length} file${files.length === 1 ? "" : "s"} & process`}
                  </button>
                  {pending && <span role="status" className="text-xs text-gray-500">Uploading — keep this tab open.</span>}
                </div>

                {pending && (
                  <div
                    className="h-2 w-full overflow-hidden rounded-full bg-gray-200"
                    role="progressbar"
                    aria-label="Upload progress"
                    aria-valuenow={progress}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <div className="h-full rounded-full bg-indigo-600 transition-all" style={{ width: `${progress}%` }} />
                  </div>
                )}
              </div>
            )}

            {error && (
              <div className="mt-4">
                <ErrorBox error={error} title="Upload failed" />
              </div>
            )}

            {rows.length > 0 && (
              <div className="mt-4 space-y-3">
                <Alert tone={rejected === 0 ? "success" : accepted > 0 ? "warning" : "error"}>
                  {rows.length === 1
                    ? rejected
                      ? "The file was rejected."
                      : "Upload accepted. Processing runs asynchronously — follow its progress under Job Monitoring or Documents."
                    : `${accepted} of ${rows.length} files accepted${rejected ? `, ${rejected} rejected` : ""}. Processing runs asynchronously for accepted files.`}{" "}
                  <Link href="/jobs" className="font-semibold underline underline-offset-2">Job Monitoring</Link>
                  <span className="px-1 text-gray-400">·</span>
                  <Link href="/documents" className="font-semibold underline underline-offset-2">Documents</Link>
                </Alert>

                <ul className="divide-y divide-gray-100 overflow-hidden rounded-lg border border-gray-200">
                  {rows.map((r: any, i: number) => (
                    <li key={i} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 text-sm">
                      {r.accepted === false ? (
                        <AlertTriangle size={16} aria-hidden="true" className="shrink-0 text-red-600" />
                      ) : (
                        <CheckCircle2 size={16} aria-hidden="true" className="shrink-0 text-green-600" />
                      )}
                      <span className="min-w-0 flex-1 truncate font-medium text-gray-900" title={r.filename}>
                        {r.filename}
                      </span>
                      {r.accepted === false ? (
                        <span className="text-xs text-red-700">
                          Rejected: {(r.errors || ["Unsupported file"]).join("; ")}
                        </span>
                      ) : (
                        <>
                          <Badge value="queued" />
                          {r.document_id && (
                            <Link href={`/documents/${r.document_id}`} className="text-xs font-medium text-indigo-700 hover:underline">
                              View document
                            </Link>
                          )}
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>
        </div>

        <Card title="What happens next" description="Every upload follows the same auditable path.">
          <ol className="space-y-4">
            {STEPS.map((s, i) => (
              <li key={s.title} className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-700">
                  {i + 1}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-900">{s.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-gray-500">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-4 border-t border-gray-100 pt-3 text-xs text-gray-500">
            Unsupported or corrupted files are rejected individually; the rest of the batch continues.
          </p>
        </Card>
      </div>
    </div>
  );
}
