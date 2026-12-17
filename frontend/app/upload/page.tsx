"use client";
import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { UploadCloud } from "lucide-react";
import { uploadFiles } from "@/lib/api";
import { btnPrimary, Card } from "@/components/ui";

export default function UploadPage() {
  const [files, setFiles] = useState<File[]>([]);
  const [drag, setDrag] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string>("");
  const [progress, setProgress] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const qc = useQueryClient();

  const mut = useMutation({
    mutationFn: () => uploadFiles(files, setProgress),
    onSuccess: (r) => { setResult(r); setProgress(100); qc.invalidateQueries(); },
    onError: (e: any) => { setError(String(e.message || e)); setProgress(0); },
  });

  const add = (list: FileList | null) => {
    if (!list) return;
    setFiles((prev) => [...prev, ...Array.from(list)]);
    setResult(null); setError("");
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Upload documents</h1>
        <p className="text-sm text-gray-500">PDF (digital & scanned), JPG/JPEG/PNG/TIFF, XLSX/XLS, CSV. Multiple files supported; one bad file never blocks the batch.</p>
      </div>
      <Card>
        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); add(e.dataTransfer.files); }}
          onClick={() => inputRef.current?.click()}
          className={`cursor-pointer rounded-xl border-2 border-dashed p-10 text-center transition ${drag ? "border-indigo-500 bg-indigo-50" : "border-gray-300 hover:border-indigo-400"}`}
        >
          <UploadCloud className="mx-auto text-indigo-500" size={40} />
          <p className="mt-2 text-sm font-medium text-gray-700">Drag & drop files here, or click to browse</p>
          <p className="text-xs text-gray-400">Processing runs in the background (OCR/AI) — track progress under Jobs.</p>
          <input ref={inputRef} type="file" multiple className="hidden"
            accept=".pdf,.jpg,.jpeg,.png,.tif,.tiff,.xlsx,.xls,.csv"
            onChange={(e) => add(e.target.files)} />
        </div>
        {files.length > 0 && (
          <div className="mt-4 space-y-2">
            {files.map((f, i) => (
              <div key={i} className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2 text-sm">
                <span>{f.name} <span className="text-gray-400">({(f.size / 1024).toFixed(1)} KB)</span></span>
                <button className="text-red-600 hover:underline" onClick={() => setFiles(files.filter((_, j) => j !== i))}>Remove</button>
              </div>
            ))}
            <button className={btnPrimary} disabled={mut.isPending} onClick={() => { setProgress(0); mut.mutate(); }}>
              {mut.isPending ? `Uploading… ${progress}%` : `Upload ${files.length} file(s) & process`}
            </button>
            {mut.isPending && (
              <div className="h-2 w-full overflow-hidden rounded-full bg-gray-200" role="progressbar"
                   aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-full rounded-full bg-indigo-600 transition-all" style={{ width: `${progress}%` }} />
              </div>
            )}
          </div>
        )}
        {error && <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
        {result && (
          <div className="mt-4 space-y-2">
            <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">
              Upload accepted. Processing runs asynchronously — open <Link className="font-semibold underline" href="/jobs">Job Monitoring</Link> or <Link className="font-semibold underline" href="/documents">Documents</Link> to follow progress.
            </div>
            {(result.results || [result]).map((r: any, i: number) => (
              <div key={i} className="rounded-lg bg-gray-50 px-3 py-2 text-sm">
                <span className="font-medium">{r.filename}</span>{" "}
                {r.accepted === false
                  ? <span className="text-red-700">Rejected: {(r.errors || []).join("; ")}</span>
                  : <>Queued · <Link className="text-indigo-700 underline" href={`/documents/${r.document_id}`}>view document</Link></>}
              </div>
            ))}
            {result.partial_success && <div className="text-sm text-amber-700">Partial success: some files were rejected, the rest are processing.</div>}
          </div>
        )}
      </Card>
    </div>
  );
}
