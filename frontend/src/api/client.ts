import axios from "axios";

export const api = axios.create({
  baseURL: (import.meta as any).env.VITE_API_BASE_URL || "http://localhost:8000/api/v1",
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("access_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      localStorage.removeItem("access_token");
      localStorage.removeItem("refresh_token");
      window.location.href = "/login";
    }
    return Promise.reject(error);
  }
);

// ─── Types ──────────────────────────────────────────────────

export interface JobQuote {
  job_id: string;
  document_page_count: number;
  selected_page_count: number;
  effective_pages: number;
  price_per_page: number;
  total_price: number;
  status: string;
}

export interface ShopDetails {
  id: string;
  name: string;
  shop_code: string;
  address: string | null;
  qr_code_url: string | null;
  is_active: boolean;
  created_at: string | null;
}

export interface PrinterInfo {
  id: string;
  name: string;
  status: string;
  supports_color: boolean;
  supports_duplex: boolean;
  paper_sizes: string[];
  last_heartbeat: string | null;
  queue_length?: number;
  estimated_wait_minutes?: number;
}

export interface PricingRule {
  id?: string;
  color_mode: "BW" | "COLOR";
  sided_mode: "SINGLE" | "DUPLEX";
  paper_size: string;
  price_per_page: number;
}

export interface QueueJob {
  job_id: string;
  status: string;
  printer_id: string | null;
  printer_name: string | null;
  queue_position: number | null;
  total_price: number;
  effective_pages: number;
  created_at: string | null;
  estimated_wait_minutes: number | null;
}

export interface DashboardSummary {
  today_revenue: number;
  today_jobs: number;
  waiting_jobs: number;
  completed_jobs: number;
  failed_jobs: number;
  paper_pages_used: number;
  printers_online: number;
  printers_offline: number;
  avg_waiting_time_seconds: number | null;
  most_used_printer: string | null;
}

// ─── Jobs ───────────────────────────────────────────────────

export async function getQuote(params: {
  shop_code: string;
  file: File;
  copies: number;
  color_mode: "BW" | "COLOR";
  sided_mode: "SINGLE" | "DUPLEX";
  paper_size: string;
  page_range: string;
  idempotency_key: string;
}): Promise<JobQuote> {
  const form = new FormData();
  form.append("file", params.file);
  const query = new URLSearchParams({
    shop_code: params.shop_code,
    copies: String(params.copies),
    color_mode: params.color_mode,
    sided_mode: params.sided_mode,
    paper_size: params.paper_size,
    page_range: params.page_range,
    idempotency_key: params.idempotency_key,
  });
  const { data } = await api.post(`/jobs/quote?${query.toString()}`, form);
  return data;
}

export async function createPaymentOrder(jobId: string) {
  const { data } = await api.post(`/payments/${jobId}/create-order`);
  return data as { razorpay_order_id: string; razorpay_key_id: string; amount: number; currency: string; mock_success?: boolean };
}

export interface JobStatusResult {
  job_id: string;
  status: string;
  printer_id: string | null;
  printer_name: string | null;
  queue_position: number | null;
  total_price: number;
  effective_pages: number;
}

export async function getJobStatus(jobId: string): Promise<JobStatusResult> {
  const { data } = await api.get(`/jobs/${jobId}/status`);
  return data;
}


// ─── Shop Management ────────────────────────────────────────

export async function getShopDetails(shopId: string): Promise<ShopDetails> {
  const { data } = await api.get(`/shops/${shopId}`);
  return data;
}

export async function updateShopDetails(shopId: string, payload: { name?: string; address?: string }) {
  const { data } = await api.put(`/shops/${shopId}`, payload);
  return data;
}

// ─── Printers ───────────────────────────────────────────────

export async function listPrinters(shopId: string): Promise<PrinterInfo[]> {
  const { data } = await api.get(`/shops/${shopId}/printers`);
  return data;
}

export async function addPrinter(shopId: string, payload: {
  name: string;
  supports_color: boolean;
  supports_duplex: boolean;
  paper_sizes: string[];
  is_large_format: boolean;
}) {
  const { data } = await api.post(`/shops/${shopId}/printers`, payload);
  return data;
}

export async function updatePrinter(shopId: string, printerId: string, payload: {
  name?: string;
  supports_color?: boolean;
  supports_duplex?: boolean;
  paper_sizes?: string[];
  is_large_format?: boolean;
}) {
  const { data } = await api.put(`/shops/${shopId}/printers/${printerId}`, payload);
  return data;
}

export async function deletePrinter(shopId: string, printerId: string) {
  const { data } = await api.delete(`/shops/${shopId}/printers/${printerId}`);
  return data;
}

export async function sendPrinterHeartbeat(printerId: string) {
  const { data } = await api.post(`/agent/printers/${printerId}/heartbeat`);
  return data;
}

// ─── Pricing ────────────────────────────────────────────────

export async function listPricingRules(shopId: string): Promise<PricingRule[]> {
  const { data } = await api.get(`/shops/${shopId}/pricing`);
  return data;
}

export async function upsertPricingRule(shopId: string, payload: {
  color_mode: "BW" | "COLOR";
  sided_mode: "SINGLE" | "DUPLEX";
  paper_size: string;
  price_per_page: number;
}) {
  const { data } = await api.post(`/shops/${shopId}/pricing`, payload);
  return data;
}

// ─── Dashboard ──────────────────────────────────────────────

export async function getDashboardSummary(shopId: string): Promise<DashboardSummary> {
  const { data } = await api.get(`/dashboard/shops/${shopId}/summary`);
  return data;
}

export async function getQueueJobs(shopId: string): Promise<QueueJob[]> {
  const { data } = await api.get(`/dashboard/shops/${shopId}/queue`);
  return data;
}

export async function getSuperAdminDashboard() {
  const { data } = await api.get(`/admin/dashboard`);
  return data;
}

export async function listShopAdmins() {
  const { data } = await api.get(`/admin/users`);
  return data;
}

export async function createShopAdmin(payload: { email: string; password: string; shop_name: string }) {
  const { data } = await api.post(`/admin/users`, payload);
  return data;
}
