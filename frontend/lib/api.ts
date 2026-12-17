const BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export async function api<T = any>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}/api/v1${path}`, {
    ...init,
    headers: init?.body instanceof FormData ? init.headers : { "Content-Type": "application/json", ...(init?.headers || {}) },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`${res.status}: ${text.slice(0, 300)}`);
  }
  return res.json();
}

export const getDocs = (page = 1, pageSize = 50, q = "", status = "") =>
  api(`/documents?page=${page}&page_size=${pageSize}${q ? `&q=${encodeURIComponent(q)}` : ""}${status ? `&status=${status}` : ""}`);
export const getDoc = (id: string) => api(`/documents/${id}`);
export const getDocResults = (id: string) => api(`/documents/${id}/results`);
export const getDocStatus = (id: string) => api(`/documents/${id}/status`);
export const deleteDoc = (id: string) => api(`/documents/${id}`, { method: "DELETE" });
export const getInvoices = (params = "") => api(`/invoices?page_size=100${params}`);
export const getInvoice = (id: string) => api(`/invoices/${id}`);
export const getValidation = (id: string) => api(`/invoices/${id}/validation`);
export const patchInvoice = (id: string, body: any) =>
  api(`/invoices/${id}`, { method: "PATCH", body: JSON.stringify(body) });
export const getJobs = () => api(`/jobs?page_size=100`);
export const retryJob = (id: string) => api(`/jobs/${id}/retry`, { method: "POST" });
export const getStats = () => api(`/dashboard/stats`);
export const keywordSearch = (q: string, extra = "") => api(`/search?q=${encodeURIComponent(q)}&limit=30${extra}`);
export const semanticSearch = (q: string) =>
  api(`/search/semantic`, { method: "POST", body: JSON.stringify({ query: q, limit: 20 }) });
export const runVerification = (a: string, b?: string) =>
  api(`/verification/run`, { method: "POST", body: JSON.stringify({ document_a_id: a, document_b_id: b || null }) });
export const getVerifications = () => api(`/verification/results?page_size=100`);
export const runValidation = (invoice_id?: string, document_id?: string) =>
  api(`/validation/run`, { method: "POST", body: JSON.stringify({ invoice_id: invoice_id || null, document_id: document_id || null }) });

export async function uploadFiles(files: FileList | File[], onProgress?: (p: number) => void) {
  const list = Array.from(files);
  const fd = new FormData();
  if (list.length === 1) {
    fd.append("file", list[0]);
    return api("/documents/upload", { method: "POST", body: fd });
  }
  list.forEach((f) => fd.append("files", f));
  return api("/documents/upload/batch", { method: "POST", body: fd });
}

export const money = (v: any) => (v === null || v === undefined || v === "" ? "—" : v);
export const STATUS_COLORS: Record<string, string> = {
  completed: "bg-green-100 text-green-800", valid: "bg-green-100 text-green-800",
  processing: "bg-blue-100 text-blue-800", queued: "bg-gray-100 text-gray-700",
  failed: "bg-red-100 text-red-800", invalid: "bg-red-100 text-red-800",
  warning: "bg-amber-100 text-amber-800", partial: "bg-amber-100 text-amber-800",
  mismatch: "bg-red-100 text-red-800", match: "bg-green-100 text-green-800",
  confirmed: "bg-red-100 text-red-800", probable: "bg-amber-100 text-amber-800",
};
