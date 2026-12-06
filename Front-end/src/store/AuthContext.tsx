// import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
// import { DEMO_USERS } from '@/data/mockData';
// import type { User } from '@/types';

// // PROTOTYPE authentication — clearly labeled. Not secure. No backend.
// // Real authentication is enforced by Django REST Framework in production.

// interface AuthState {
//   user: User | null;
//   isAuthed: boolean;
//   login: (username: string, password: string) => Promise<{ ok: boolean; error?: string }>;
//   logout: () => void;
// }

// const STORAGE_KEY = 'demo_auth_uid';

// const AuthContext = createContext<AuthState | null>(null);

// export function AuthProvider({ children }: { children: ReactNode }) {
//   const [user, setUser] = useState<User | null>(() => {
//     try {
//       const saved = sessionStorage.getItem(STORAGE_KEY);
//       if (saved) return DEMO_USERS.find((u) => u.id === saved) ?? null;
//     } catch { /* ignore */ }
//     return null;
//   });

//   const login = useCallback(async (username: string, password: string) => {
//     // Simulate network latency
//     await new Promise((r) => setTimeout(r, 750));
//     const match = DEMO_USERS.find((u) => u.username === username.trim().toLowerCase());
//     // PROTOTYPE: any non-empty password is accepted for known users.
//     if (match && password.length > 0) {
//       setUser(match);
//       try { sessionStorage.setItem(STORAGE_KEY, match.id); } catch { /* ignore */ }
//       return { ok: true };
//     }
//     return { ok: false, error: 'اسم المستخدم أو كلمة المرور غير صحيحة' };
//   }, []);

//   const logout = useCallback(() => {
//     setUser(null);
//     try { sessionStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
//   }, []);

//   const value = useMemo<AuthState>(() => ({
//     user, isAuthed: !!user, login, logout,
//   }), [user, login, logout]);

//   return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
// }

// export function useAuth() {
//   const ctx = useContext(AuthContext);
//   if (!ctx) throw new Error('useAuth must be used within AuthProvider');
//   return ctx;
// }

// =============================  Real =============================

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
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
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
    const onExpired = () => setUser(null);
    window.addEventListener("auth:expired", onExpired);
    return () => window.removeEventListener("auth:expired", onExpired);
  }, []);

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
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, logout }),
    [user, loading, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}





