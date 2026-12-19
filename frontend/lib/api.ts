const BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
export const API_BASE = BASE;

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/** Turn an error response body into a short, human-readable message. */
function parseErrorDetail(raw: string, status: number): string {
  try {
    const data = JSON.parse(raw);
    const detail = data?.detail ?? data;
    if (typeof detail === "string") return detail;
    if (detail && Array.isArray(detail.errors)) return detail.errors.join("; ");
    if (Array.isArray(detail)) return detail.map((d: any) => d?.msg || JSON.stringify(d)).join("; ");
    if (detail && typeof detail === "object") return JSON.stringify(detail);
  } catch {
    /* not JSON */
  }
  const trimmed = (raw || "").trim();
  return trimmed ? trimmed.slice(0, 300) : `Request failed (HTTP ${status})`;
}

export async function api<T = any>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}/api/v1${path}`, {
      ...init,
      headers: init?.body instanceof FormData ? init.headers : { "Content-Type": "application/json", ...(init?.headers || {}) },
    });
  } catch {
    throw new ApiError(0, "Cannot reach the API server. Check that the backend is running.");
  }
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new ApiError(res.status, parseErrorDetail(text, res.status));
  }
  return res.json();
}

export const getDocs = (page = 1, pageSize = 50, q = "", status = "", fileType = "") =>
  api(
    `/documents?page=${page}&page_size=${pageSize}` +
      `${q ? `&q=${encodeURIComponent(q)}` : ""}` +
      `${status ? `&status=${encodeURIComponent(status)}` : ""}` +
      `${fileType ? `&file_type=${encodeURIComponent(fileType)}` : ""}`
  );
export const getDoc = (id: string) => api(`/documents/${id}`);
export const getDocResults = (id: string) => api(`/documents/${id}/results`);
export const getDocStatus = (id: string) => api(`/documents/${id}/status`);
export const getDocHistory = (id: string) => api(`/documents/${id}/history`);
export const deleteDoc = (id: string) => api(`/documents/${id}`, { method: "DELETE" });
export const getInvoices = (params = "", page = 1, pageSize = 100) =>
  api(`/invoices?page=${page}&page_size=${pageSize}${params}`);
export const getInvoice = (id: string) => api(`/invoices/${id}`);
export const getValidation = (id: string) => api(`/invoices/${id}/validation`);
export const patchInvoice = (id: string, body: any) =>
  api(`/invoices/${id}`, { method: "PATCH", body: JSON.stringify(body) });
export const getJobs = (status = "") => api(`/jobs?page_size=100${status ? `&status=${status}` : ""}`);
export const retryJob = (id: string) => api(`/jobs/${id}/retry`, { method: "POST" });
export const getStats = () => api(`/dashboard/stats`);
export const keywordSearch = (q: string, extra = "") => api(`/search?q=${encodeURIComponent(q)}&limit=30${extra}`);
export const semanticSearch = (
  q: string,
  filters: {
    supplier?: string;
    doc_type?: string;
    status?: string;
    date_from?: string;
    date_to?: string;
    min_total?: string;
    max_total?: string;
  } = {}
) => {
  const payload: Record<string, any> = { query: q, limit: 20 };
  Object.entries(filters).forEach(([k, v]) => {
    if (v !== undefined && v !== "") payload[k] = v;
  });
  return api(`/search/semantic`, { method: "POST", body: JSON.stringify(payload) });
};
export const runVerification = (a: string, b?: string) =>
  api(`/verification/run`, { method: "POST", body: JSON.stringify({ document_a_id: a, document_b_id: b || null }) });
export const getVerifications = () => api(`/verification/results?page_size=100`);
export const runValidation = (invoice_id?: string, document_id?: string) =>
  api(`/validation/run`, { method: "POST", body: JSON.stringify({ invoice_id: invoice_id || null, document_id: document_id || null }) });

export async function uploadFiles(files: FileList | File[], onProgress?: (p: number) => void) {
  const list = Array.from(files);
  const fd = new FormData();
  const single = list.length === 1;
  if (single) {
    fd.append("file", list[0]);
  } else {
    list.forEach((f) => fd.append("files", f));
  }
  const url = `${BASE}/api/v1/documents/upload${single ? "" : "/batch"}`;
  // XHR (not fetch) so the browser reports real upload progress.
  return new Promise<any>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText));
        } catch {
          resolve({});
        }
      } else {
        reject(new ApiError(xhr.status, parseErrorDetail(xhr.responseText, xhr.status)));
      }
    };
    xhr.onerror = () => reject(new ApiError(0, "Network error during upload. Check that the backend is running."));
    xhr.send(fd);
  });
}

// ---------- display formatting helpers ----------

export const money = (v: any) => (v === null || v === undefined || v === "" ? "—" : v);

/** "no_comparable_data" -> "No comparable data"; common acronyms keep their casing. */
const ACRONYMS: Record<string, string> = {
  pdf: "PDF", csv: "CSV", xlsx: "XLSX", xls: "XLS", ocr: "OCR", llm: "LLM", api: "API",
  id: "ID", mime: "MIME", sha256: "SHA-256", url: "URL",
};

export function humanize(value?: string | null): string {
  if (!value) return "";
  return String(value)
    .split("_")
    .map((w) => (w ? ACRONYMS[w.toLowerCase()] ?? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(" ");
}

/** Format a numeric string for display (money-style, fixed decimals). */
export function formatDecimal(value: any, decimals = 2): string {
  if (value === null || value === undefined || value === "") return "—";
  const n = Number(value);
  if (Number.isNaN(n)) return String(value);
  return n.toFixed(decimals);
}

/** Quantities keep meaningful precision but drop trailing zeros ("4.0000" -> "4"). */
export function formatQuantity(value: any): string {
  if (value === null || value === undefined || value === "") return "—";
  const n = Number(value);
  if (Number.isNaN(n)) return String(value);
  return Number.isInteger(n) ? String(n) : n.toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function formatDuration(seconds?: number | null): string {
  if (seconds === null || seconds === undefined) return "—";
  if (seconds < 1) return `${Math.round(seconds * 1000)} ms`;
  if (seconds < 60) return `${seconds.toFixed(2)} s`;
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `${m}m ${s}s`;
}

export function formatBytes(bytes?: number | null): string {
  if (bytes === null || bytes === undefined) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const STATUS_COLORS: Record<string, string> = {
  completed: "bg-green-100 text-green-800", valid: "bg-green-100 text-green-800",
  processing: "bg-blue-100 text-blue-800", queued: "bg-gray-100 text-gray-700",
  failed: "bg-red-100 text-red-800", error: "bg-red-100 text-red-800",
  invalid: "bg-red-100 text-red-800", warning: "bg-amber-100 text-amber-800",
  partial: "bg-amber-100 text-amber-800", mismatch: "bg-red-100 text-red-800",
  match: "bg-green-100 text-green-800", confirmed: "bg-red-100 text-red-800",
  probable: "bg-amber-100 text-amber-800", extracted: "bg-green-100 text-green-800",
  none: "bg-gray-100 text-gray-600", pending: "bg-blue-100 text-blue-800",
  no_comparable_data: "bg-amber-100 text-amber-800", uncertain: "bg-amber-100 text-amber-800",
  ambiguous: "bg-amber-100 text-amber-800", missing_record: "bg-red-100 text-red-800",
  missing: "bg-gray-100 text-gray-600", missing_one: "bg-amber-100 text-amber-800",
  missing_both: "bg-gray-100 text-gray-600", not_run: "bg-gray-100 text-gray-600",
  manual_review: "bg-amber-100 text-amber-800",
};
