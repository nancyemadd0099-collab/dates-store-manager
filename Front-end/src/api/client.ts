import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { tokenStore } from "./tokenStore";

// "/api" نسبي: الـ proxy في التطوير وNginx في الإنتاج بيوصلوه للباك اند
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? "/api",
  headers: { "Content-Type": "application/json" },
});

// 1) قبل كل طلب: نضيف التوكن
api.interceptors.request.use((config) => {
  const token = tokenStore.getAccess();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// 2) لو الرد 401 (التوكن انتهى): نجدده مرة واحدة ونعيد الطلب
let refreshing: Promise<string> | null = null;

async function refreshAccessToken(): Promise<string> {
  const refresh = tokenStore.getRefresh();
  if (!refresh) throw new Error("no refresh token");
  // axios العادي (مش api) عشان الـ interceptors ما تدخلش في حلقة
  const { data } = await axios.post(`${api.defaults.baseURL}/auth/refresh/`, {
    refresh,
  });
  tokenStore.setAccess(data.access);
  return data.access as string;
}

type RetriableConfig = InternalAxiosRequestConfig & { _retry?: boolean };

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as RetriableConfig | undefined;
    const url = original?.url ?? "";
    const isAuthCall = url.includes("/auth/login/") || url.includes("/auth/refresh/");

    if (
      error.response?.status === 401 &&
      original &&
      !original._retry &&
      !isAuthCall &&
      tokenStore.getRefresh()
    ) {
      original._retry = true; // عشان منعيدش المحاولة للأبد
      try {
        // لو أكتر من طلب فشلوا في نفس اللحظة، كلهم بيستنوا نفس عملية التجديد
        if (!refreshing) {
          refreshing = refreshAccessToken().finally(() => {
            refreshing = null;
          });
        }
        const newAccess = await refreshing;
        original.headers.Authorization = `Bearer ${newAccess}`;
        return api(original);
      } catch {
        // التجديد فشل (الجلسة خلصت): نمسح التوكن ونبلّغ التطبيق يرجّع لصفحة الدخول
        tokenStore.clear();
        window.dispatchEvent(new Event("auth:expired"));
      }
    }
    return Promise.reject(error);
  }
);


