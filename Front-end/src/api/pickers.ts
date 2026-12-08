import { useQuery } from '@tanstack/react-query';
import { batchesApi, customersApi, suppliersApi, varietiesApi } from '@/api/resources';

// القوايم المنسدلة بتجيب كل الصفوف مرة واحدة (الحد الأقصى للصفحة 500)
const ALL = 500;

export function useVarietyOptions(activeOnly = true) {
  return useQuery({
    queryKey: ['pick', 'varieties', activeOnly],
    queryFn: async () => (await varietiesApi.list({ status: activeOnly ? 'active' : '', page_size: ALL })).results,
    staleTime: 60_000,
  });
}

export function useSupplierOptions(activeOnly = true) {
  return useQuery({
    queryKey: ['pick', 'suppliers', activeOnly],
    queryFn: async () => (await suppliersApi.list({ is_active: activeOnly ? 'true' : '', page_size: ALL })).results,
    staleTime: 60_000,
  });
}

export function useCustomerOptions(activeOnly = true) {
  return useQuery({
    queryKey: ['pick', 'customers', activeOnly],
    queryFn: async () => (await customersApi.list({ is_active: activeOnly ? 'true' : '', page_size: ALL })).results,
    staleTime: 60_000,
  });
}

/** دفعات صنف معين (بعد ما المستخدم يختار الصنف). الأرصدة بتتجدد في كل مرة */
export function useBatchOptions(varietyId: number | null, availableOnly = true) {
  return useQuery({
    queryKey: ['pick', 'batches', varietyId, availableOnly],
    queryFn: async () =>
      (
        await batchesApi.list({
          variety: varietyId,
          available: availableOnly ? 'true' : '',
          page_size: ALL,
        })
      ).results,
    enabled: !!varietyId,
    staleTime: 0,
  });
}
