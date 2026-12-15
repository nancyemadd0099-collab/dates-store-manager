import {
  QueryClient,
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { UseMutationResult } from "@tanstack/react-query";
import type { ListParams } from "@/types";
import {
  varietiesApi,
  suppliersApi,
  customersApi,
  receiptsApi,
  conversionsApi,
  issuesApi,
  batchesApi,
  movementsApi,
  paymentsApi,
  dashboardApi,
  reportsApi,
  settingsApi,
  usersApi,
  activityApi,
} from "@/api/resources";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: true,
      refetchInterval: 15_000,
      refetchIntervalInBackground: false,
      staleTime: 10_000,
    },
  },
});

/** مفاتيح الاستعلامات */
export const qk = {
  varieties: (p?: ListParams) => ["varieties", p ?? {}] as const,
  variety: (id: number) => ["variety", id] as const,
  suppliers: (p?: ListParams) => ["suppliers", p ?? {}] as const,
  supplier: (id: number) => ["supplier", id] as const,
  customers: (p?: ListParams) => ["customers", p ?? {}] as const,
  customer: (id: number) => ["customer", id] as const,
  customerBalances: (p?: ListParams) => ["customer-balances", p ?? {}] as const,
  customerAccount: (id: number) => ["customer-account", id] as const,
  receipts: (p?: ListParams) => ["receipts", p ?? {}] as const,
  receipt: (id: number) => ["receipt", id] as const,
  conversions: (p?: ListParams) => ["conversions", p ?? {}] as const,
  issues: (p?: ListParams) => ["issues", p ?? {}] as const,
  issue: (id: number) => ["issue", id] as const,
  batches: (p?: ListParams) => ["batches", p ?? {}] as const,
  batchesSummary: (p?: ListParams) => ["batches-summary", p ?? {}] as const,
  reportSummary: (p?: ListParams) => ["report-summary", p ?? {}] as const,
  movements: (p?: ListParams) => ["movements", p ?? {}] as const,
  payments: (p?: ListParams) => ["customer-payments", p ?? {}] as const,
  payment: (id: number) => ["customer-payment", id] as const,
  dashboard: (days: number) => ["dashboard", days] as const,
  reports: () => ["reports"] as const,
  report: (key: string, p?: ListParams) => ["report", key, p ?? {}] as const,
  settings: () => ["settings"] as const,
  users: (p?: ListParams) => ["users", p ?? {}] as const,
  activity: (p?: ListParams) => ["activity", p ?? {}] as const,
};

/** بعد أي حفظ/تعديل/حذف: نحدّث كل البيانات المعروضة عشان الأرقام تفضل متطابقة في كل الشاشات */
export function useInvalidateAll(): () => Promise<void> {
  const qc = useQueryClient();
  return () => qc.invalidateQueries();
}

/** أي حركة تؤثر على المخزن → الداشبورد + الدفعات + الحركات + التقارير + حسابات العملاء */
export function useInvalidateStock(): () => Promise<void> {
  const qc = useQueryClient();
  return async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["dashboard"] }),
      qc.invalidateQueries({ queryKey: ["batches"] }),
      qc.invalidateQueries({ queryKey: ["batches-summary"] }),
      qc.invalidateQueries({ queryKey: ["movements"] }),
      qc.invalidateQueries({ queryKey: ["report"] }),
      qc.invalidateQueries({ queryKey: ["customer-balances"] }),
      qc.invalidateQueries({ queryKey: ["customer-account"] }),
    ]);
  };
}

// ---------- هوكس الاستعلام ----------
// القوايم بتستخدم keepPreviousData: الجدول القديم يفضل ظاهر لحد ما الصفحة الجديدة توصل.

export function useVarietiesQuery(params: ListParams) {
  return useQuery({
    queryKey: qk.varieties(params),
    queryFn: () => varietiesApi.list(params),
    placeholderData: keepPreviousData,
  });
}
export function useVarietyQuery(id: number) {
  return useQuery({ queryKey: qk.variety(id), queryFn: () => varietiesApi.get(id), enabled: !!id });
}
export function useSuppliersQuery(params: ListParams) {
  return useQuery({
    queryKey: qk.suppliers(params),
    queryFn: () => suppliersApi.list(params),
    placeholderData: keepPreviousData,
  });
}
export function useSupplierQuery(id: number) {
  return useQuery({ queryKey: qk.supplier(id), queryFn: () => suppliersApi.get(id), enabled: !!id });
}
export function useCustomersQuery(params: ListParams) {
  return useQuery({
    queryKey: qk.customers(params),
    queryFn: () => customersApi.list(params),
    placeholderData: keepPreviousData,
  });
}
export function useCustomerQuery(id: number) {
  return useQuery({ queryKey: qk.customer(id), queryFn: () => customersApi.get(id), enabled: !!id });
}
export function useCustomerBalancesQuery(params: ListParams = {}) {
  return useQuery({ queryKey: qk.customerBalances(params), queryFn: () => customersApi.balances() });
}
export function useCustomerAccountQuery(id: number) {
  return useQuery({ queryKey: qk.customerAccount(id), queryFn: () => customersApi.account(id), enabled: !!id });
}
export function useReceiptsQuery(params: ListParams) {
  return useQuery({
    queryKey: qk.receipts(params),
    queryFn: () => receiptsApi.list(params),
    placeholderData: keepPreviousData,
  });
}
export function useReceiptQuery(id: number) {
  return useQuery({ queryKey: qk.receipt(id), queryFn: () => receiptsApi.get(id), enabled: !!id });
}
export function useConversionsQuery(params: ListParams) {
  return useQuery({
    queryKey: qk.conversions(params),
    queryFn: () => conversionsApi.list(params),
    placeholderData: keepPreviousData,
  });
}
export function useIssuesQuery(params: ListParams) {
  return useQuery({
    queryKey: qk.issues(params),
    queryFn: () => issuesApi.list(params),
    placeholderData: keepPreviousData,
  });
}
export function useIssueQuery(id: number) {
  return useQuery({ queryKey: qk.issue(id), queryFn: () => issuesApi.get(id), enabled: !!id });
}
export function useBatchesQuery(params: ListParams) {
  return useQuery({
    queryKey: qk.batches(params),
    queryFn: () => batchesApi.list(params),
    placeholderData: keepPreviousData,
  });
}
export function useBatchesSummaryQuery(params: ListParams = {}) {
  return useQuery({
    queryKey: qk.batchesSummary(params),
    queryFn: () => batchesApi.summary(params),
    placeholderData: keepPreviousData,
  });
}
export function useMovementsQuery(params: ListParams) {
  return useQuery({
    queryKey: qk.movements(params),
    queryFn: () => movementsApi.list(params),
    placeholderData: keepPreviousData,
  });
}
export function usePaymentsQuery(params: ListParams) {
  return useQuery({
    queryKey: qk.payments(params),
    queryFn: () => paymentsApi.list(params),
    placeholderData: keepPreviousData,
  });
}
export function useDashboardQuery(days: number) {
  return useQuery({
    queryKey: qk.dashboard(days),
    queryFn: () => dashboardApi.get(days),
    placeholderData: keepPreviousData, // الأرقام القديمة تفضل ظاهرة لحد ما الجديدة توصل
  });
}
export function useReportsListQuery() {
  return useQuery({ queryKey: qk.reports(), queryFn: () => reportsApi.list() });
}
export function useReportQuery(key: string, params: ListParams) {
  return useQuery({
    queryKey: qk.report(key, params),
    queryFn: () => reportsApi.get(key, params),
    enabled: !!key,
    placeholderData: keepPreviousData,
  });
}
export function useReportSummaryQuery(params: ListParams, enabled = true) {
  return useQuery({
    queryKey: qk.reportSummary(params),
    queryFn: () => reportsApi.summary(params),
    enabled,
    placeholderData: keepPreviousData,
  });
}
export function useSettingsQuery() {
  return useQuery({ queryKey: qk.settings(), queryFn: () => settingsApi.get() });
}
export function useUsersQuery(params: ListParams) {
  return useQuery({
    queryKey: qk.users(params),
    queryFn: () => usersApi.list(params),
    placeholderData: keepPreviousData,
  });
}
export function useActivityQuery(params: ListParams) {
  return useQuery({
    queryKey: qk.activity(params),
    queryFn: () => activityApi.list(params),
    placeholderData: keepPreviousData,
  });
}

/** هوك عام للعمليات (create/update/delete) */
export function useApiMutation<TData, TVars>(
  fn: (vars: TVars) => Promise<TData>,
  opts?: { onSuccess?: (data: TData, vars: TVars) => void | Promise<void> }
): UseMutationResult<TData, unknown, TVars> {
  return useMutation({ mutationFn: fn, onSuccess: opts?.onSuccess });
}
