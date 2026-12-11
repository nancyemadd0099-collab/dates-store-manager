import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import axios from "axios";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/client";
import { apiErrorMessage } from "@/api/errors";
import { tokenStore } from "@/api/tokenStore";
import { toAuthUser, type ApiUser, type AuthUser } from "@/types/auth";

interface LoginResult {
  ok: boolean;
  error?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  /** true وقت فتح الموقع لحد ما نتحقق من الجلسة المحفوظة */
  loading: boolean;
  login: (username: string, password: string, remember?: boolean) => Promise<LoginResult>;
  logout: () => void;
  /** بعد تعديل بيانات حسابي: نجيب الاسم والإيميل من جديد */
  reloadUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AuthUser | null>(null);
  // لو فيه توكن محفوظ، نبدأ بـ loading لحد ما نتأكد إنه لسه صالح
  const [loading, setLoading] = useState<boolean>(() => tokenStore.hasTokens());

  // 1) وقت فتح الموقع: نتحقق من الجلسة المحفوظة ونجيب بيانات المستخدم
  useEffect(() => {
    if (!tokenStore.hasTokens()) return;
    let cancelled = false;
    api
      .get<ApiUser>("/auth/me/")
      .then((res) => {
        if (!cancelled) setUser(toAuthUser(res.data));
      })
      .catch((error) => {
        // نمسح التوكن فقط لو فعلًا مرفوض (مش لو الباك اند واقف مؤقتًا)
        if (axios.isAxiosError(error) && error.response?.status === 401) {
          tokenStore.clear();
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // 2) لو الجلسة خلصت أثناء الشغل (التجديد فشل): نرجّع لصفحة الدخول
  useEffect(() => {
    const onExpired = () => {
      setUser(null);
      queryClient.clear();
    };
    window.addEventListener("auth:expired", onExpired);
    return () => window.removeEventListener("auth:expired", onExpired);
  }, [queryClient]);

  const login = useCallback(
    async (username: string, password: string, remember = true): Promise<LoginResult> => {
      try {
        const { data } = await api.post<{ access: string; refresh: string }>(
          "/auth/login/",
          { username: username.trim(), password, remember }
        );
        tokenStore.set(data.access, data.refresh, remember);
        const me = await api.get<ApiUser>("/auth/me/");
        setUser(toAuthUser(me.data));
        return { ok: true };
      } catch (error) {
        tokenStore.clear();
        if (axios.isAxiosError(error) && error.response?.status === 401) {
          return { ok: false, error: "اسم المستخدم أو كلمة المرور غير صحيحة" };
        }
        return { ok: false, error: apiErrorMessage(error, "فشل تسجيل الدخول") };
      }
    },
    []
  );

  const logout = useCallback(() => {
    tokenStore.clear();
    setUser(null);
    queryClient.clear();
  }, [queryClient]);

  const reloadUser = useCallback(async () => {
    const me = await api.get<ApiUser>("/auth/me/");
    setUser(toAuthUser(me.data));
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, logout, reloadUser }),
    [user, loading, login, logout, reloadUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}