import { api } from "@/api/client";
import { toApiError } from "@/api/errors";
import { toast } from "@/components/ui/Toast";
import type {
  Paginated,
  ListParams,
  Variety,
  Supplier,
  Customer,
  CustomerBalance,
  CustomerAccount,
  Receipt,
  ReceiptWrite,
  Conversion,
  ConversionWrite,
  Issue,
  IssueWrite,
  Batch,
  BatchesSummary,
  Movement,
  CustomerPayment,
  CustomerPaymentWrite,
  DashboardData,
  ReportListItem,
  ReportData,
  ReportSummary,
  Settings,
  AppUser,
  UserCreateWrite,
  UserPatchWrite,
  ActivityLogEntry,
} from "@/types";

// ---------- مساعدات عامة ----------

export function cleanParams(params: ListParams): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "" && value !== null) {
      out[key] = String(value);
    }
  }
  return out;
}

export async function listResource<T>(
  url: string,
  params: ListParams
): Promise<Paginated<T>> {
  const { data } = await api.get<Paginated<T>>(url, { params: cleanParams(params) });
  return data;
}

/** يعرض رسالة الخطأ كتوست ويعيد أخطاء الحقول للفورم */
export function handleMutationError(error: unknown, fallback: string): Record<string, string> {
  const err = toApiError(error);
  toast("error", err.message ?? fallback);
  return err.fields;
}

// ---------- الأصناف ----------
export const varietiesApi = {
  list: (params: ListParams) => listResource<Variety>("/varieties/", params),
  get: (id: number) => api.get<Variety>(`/varieties/${id}/`).then((r) => r.data),
  create: (payload: Partial<Variety>) => api.post<Variety>("/varieties/", payload).then((r) => r.data),
  update: (id: number, payload: Partial<Variety>) => api.patch<Variety>(`/varieties/${id}/`, payload).then((r) => r.data),
  archive: (id: number) => api.post<Variety>(`/varieties/${id}/archive/`).then((r) => r.data),
};

// ---------- الموردون ----------
export const suppliersApi = {
  list: (params: ListParams) => listResource<Supplier>("/suppliers/", params),
  get: (id: number) => api.get<Supplier>(`/suppliers/${id}/`).then((r) => r.data),
  create: (payload: Partial<Supplier>) => api.post<Supplier>("/suppliers/", payload).then((r) => r.data),
  update: (id: number, payload: Partial<Supplier>) => api.patch<Supplier>(`/suppliers/${id}/`, payload).then((r) => r.data),
  remove: (id: number) => api.delete(`/suppliers/${id}/`),
};

// ---------- العملاء ----------
export const customersApi = {
  list: (params: ListParams) => listResource<Customer>("/customers/", params),
  get: (id: number) => api.get<Customer>(`/customers/${id}/`).then((r) => r.data),
  create: (payload: Partial<Customer>) => api.post<Customer>("/customers/", payload).then((r) => r.data),
  update: (id: number, payload: Partial<Customer>) => api.patch<Customer>(`/customers/${id}/`, payload).then((r) => r.data),
  remove: (id: number) => api.delete(`/customers/${id}/`),
  balances: () => api.get<CustomerBalance[]>("/customers/balances/").then((r) => r.data),
  account: (id: number) => api.get<CustomerAccount>(`/customers/${id}/account/`).then((r) => r.data),
};

// ---------- الوارد ----------
export const receiptsApi = {
  list: (params: ListParams) => listResource<Receipt>("/receipts/", params),
  get: (id: number) => api.get<Receipt>(`/receipts/${id}/`).then((r) => r.data),
  create: (payload: ReceiptWrite) => api.post<Receipt>("/receipts/", payload).then((r) => r.data),
  update: (id: number, payload: Partial<ReceiptWrite>) => api.patch<Receipt>(`/receipts/${id}/`, payload).then((r) => r.data),
  remove: (id: number) => api.delete(`/receipts/${id}/`),
};

// ---------- التحويل ----------
export const conversionsApi = {
  list: (params: ListParams) => listResource<Conversion>("/conversions/", params),
  get: (id: number) => api.get<Conversion>(`/conversions/${id}/`).then((r) => r.data),
  create: (payload: ConversionWrite) => api.post<Conversion>("/conversions/", payload).then((r) => r.data),
  update: (id: number, payload: Partial<ConversionWrite>) => api.patch<Conversion>(`/conversions/${id}/`, payload).then((r) => r.data),
  remove: (id: number) => api.delete(`/conversions/${id}/`),
};

// ---------- الصادر ----------
export const issuesApi = {
  list: (params: ListParams) => listResource<Issue>("/issues/", params),
  get: (id: number) => api.get<Issue>(`/issues/${id}/`).then((r) => r.data),
  create: (payload: IssueWrite) => api.post<Issue>("/issues/", payload).then((r) => r.data),
  update: (id: number, payload: Partial<IssueWrite>) => api.patch<Issue>(`/issues/${id}/`, payload).then((r) => r.data),
  remove: (id: number) => api.delete(`/issues/${id}/`),
};

// ---------- الدفعات ----------
export const batchesApi = {
  list: (params: ListParams) => listResource<Batch>("/batches/", params),
  get: (id: number) => api.get<Batch>(`/batches/${id}/`).then((r) => r.data),
    summary: (params: ListParams = {}) =>
    api.get<BatchesSummary>("/batches/summary/", { params: cleanParams(params) }).then((r) => r.data),
};

// ---------- الحركات ----------
export const movementsApi = {
  list: (params: ListParams) => listResource<Movement>("/movements/", params),
};

// ---------- تحصيلات العملاء ----------
export const paymentsApi = {
  list: (params: ListParams) => listResource<CustomerPayment>("/customer-payments/", params),
  get: (id: number) => api.get<CustomerPayment>(`/customer-payments/${id}/`).then((r) => r.data),
  create: (payload: CustomerPaymentWrite) => api.post<CustomerPayment>("/customer-payments/", payload).then((r) => r.data),
  update: (id: number, payload: Partial<CustomerPaymentWrite>) => api.patch<CustomerPayment>(`/customer-payments/${id}/`, payload).then((r) => r.data),
  remove: (id: number) => api.delete(`/customer-payments/${id}/`),
};

// ---------- لوحة التحكم ----------
export const dashboardApi = {
  get: (days: number) => api.get<DashboardData>("/dashboard/", { params: { days } }).then((r) => r.data),
};

// ---------- التقارير ----------
export const reportsApi = {
  list: () => api.get<ReportListItem[]>("/reports/").then((r) => r.data),
  summary: (params: ListParams) =>
    api.get<ReportSummary>("/reports/summary/", { params: cleanParams(params) }).then((r) => r.data),
  get: (key: string, params: ListParams) => api.get<ReportData>(`/reports/${key}/`, { params: cleanParams(params) }).then((r) => r.data),
  exportCsv: async (key: string, params: ListParams): Promise<Blob> => {
    const res = await api.get(`/reports/${key}/`, {
      params: cleanParams({ ...params, export: "csv" }),
      responseType: "blob",
    });
    return res.data as Blob;
  },
};

// ---------- الإعدادات ----------
export const settingsApi = {
  get: () => api.get<Settings>("/settings/").then((r) => r.data),
  update: (payload: FormData) =>
    api.patch<Settings>("/settings/", payload, {
      headers: { "Content-Type": "multipart/form-data" },
    }).then((r) => r.data),
  backup: async (): Promise<Blob> => {
    const res = await api.get("/backup/export/", { responseType: "blob" });
    return res.data as Blob;
  },
};

// ---------- المستخدمون ----------
export const usersApi = {
  list: (params: ListParams) => listResource<AppUser>("/users/", params),
  create: (payload: UserCreateWrite) => api.post<AppUser>("/users/", payload).then((r) => r.data),
  update: (id: number, payload: UserPatchWrite) => api.patch<AppUser>(`/users/${id}/`, payload).then((r) => r.data),
  setPassword: (id: number, payload: { new_password: string; confirm_password: string }) =>
    api.post(`/users/${id}/set-password/`, payload),
};

// ---------- سجل النشاط ----------
export const activityApi = {
  list: (params: ListParams) => listResource<ActivityLogEntry>("/activity/", params),
};

// ---------- الحساب ----------
export const meApi = {
  update: (payload: { display_name?: string; email?: string }) =>
    api.patch<AppUser>("/auth/me/", payload).then((r) => r.data),
  changePassword: (payload: { old_password: string; new_password: string; confirm_password: string }) =>
    api.post("/auth/change-password/", payload),
  requestPasswordReset: (email: string) =>
    api.post<{ detail: string }>("/auth/password-reset/request/", { email }).then((r) => r.data),
  confirmPasswordReset: (payload: { uid: string; token: string; new_password: string; confirm_password: string }) =>
    api.post("/auth/password-reset/confirm/", payload),
};
