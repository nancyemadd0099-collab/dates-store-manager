import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  Eye,
  EyeOff,
  Lock,
  User as UserIcon,
  Loader2,
  ShieldCheck,
  AlertCircle,
  Leaf,
} from "lucide-react";
import { useAuth } from "@/store/AuthContext";
import Button from "@/components/ui/Button";
import { Checkbox, Field, TextInput } from "@/components/ui/Field";
import { BRAND } from "@/config/brand";

export default function LoginPage() {
  const { login } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [remember, setRemember] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState({ user: false, pass: false });

  const userErr =
    touched.user && !username.trim() ? "الرجاء إدخال اسم المستخدم" : "";
  const passErr = touched.pass && !password ? "الرجاء إدخال كلمة المرور" : "";

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setTouched({ user: true, pass: true });
    if (!username.trim() || !password) {
      setError("الرجاء تعبئة جميع الحقول");
      return;
    }
    setLoading(true);
    setError(null);
    const res = await login(username, password, remember);
    setLoading(false);
    if (!res.ok) setError(res.error ?? "فشل تسجيل الدخول");
  }

  return (
    <div className="min-h-screen bg-cream-100">
      <div className="grid min-h-screen lg:grid-cols-2">
        {/* Right panel (RTL: first) — Brand & illustration */}
        <div className="relative hidden overflow-hidden bg-palm-800 lg:flex lg:flex-col lg:justify-between lg:p-12">
          {/* Decorative palm leaves */}
          <div className="pointer-events-none absolute -top-10 -right-10 opacity-20">
            <Leaf className="h-72 w-72 text-palm-300" strokeWidth={1} />
          </div>
          <div className="pointer-events-none absolute bottom-10 -left-12 opacity-10">
            <Leaf className="h-96 w-96 text-palm-200" strokeWidth={1} />
          </div>
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-palm-900/40 via-transparent to-palm-900/30" />

          <div className="relative z-10 flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gold-500 text-palm-950 shadow-lg">
              <svg viewBox="0 0 64 64" className="h-8 w-8" fill="currentColor">
                <path d="M32 8c-1 3 .8 5.6 1.8 7-2.4-1-5.4-1-7.6.6 1 4.8 5 8.4 9.4 8.4 5 0 9-3.8 9.6-8.8-2.2-1.4-5-1.6-7.4-.6.8-2.4.8-4.8-.2-6.6z" />
                <rect x="30" y="26" width="4" height="22" rx="2" />
                <ellipse cx="24" cy="46" rx="6" ry="8" />
                <ellipse cx="40" cy="46" rx="6" ry="8" />
              </svg>
            </div>
            <div>
              <h1 className="text-xl font-bold text-cream-50">{BRAND.name}</h1>
              <p className="text-sm text-palm-200">
                نظام إدارة المخزون والحركات
              </p>
            </div>
          </div>

          {/* Center hero */}
          <div className="relative z-10 my-10">
            <h2 className="text-3xl font-bold leading-snug text-cream-50 text-balance">
              إدارة احترافية لمخزون التمور
              <span className="mt-1 block text-gold-300">
                استلام، تخزين، وصرف بدقة وتتبّع كامل
              </span>
            </h2>
            <p className="mt-4 max-w-md text-palm-200">
              تابع الأصناف والدفعات، سجّل الوارد والصادر، تابع الأصناف والدفعات، سجّل الوارد والصادر وتحويل الكراتين، وراقب الأرباح — كل ذلك من لوحة واحدة متكاملة.
              — كل ذلك من لوحة واحدة متكاملة.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              {[
                { icon: "📦", label: "تتبّع الدفعات" },
                { icon: "🚚", label: "إدارة الوارد والصادر" },
                { icon: "📊", label: "تقارير دقيقة" },
              ].map((f) => (
                <div
                  key={f.label}
                  className="flex items-center gap-2 rounded-lg border border-palm-600/60 bg-palm-700/40 px-3.5 py-2.5 text-sm text-cream-50 backdrop-blur-sm"
                >
                  <span className="text-base">{f.icon}</span>
                  <span className="font-medium">{f.label}</span>
                </div>
              ))}
            </div>
          </div>

          <p className="relative z-10 text-xs text-palm-300"></p>
        </div>

        {/* Left panel (RTL: second) — Login form */}
        <div className="flex items-center justify-center p-6 sm:p-10">
          <div className="w-full max-w-md">
            {/* Mobile brand */}
            <div className="mb-8 flex items-center justify-center gap-3 lg:hidden">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-palm-700 text-gold-400">
                <svg
                  viewBox="0 0 64 64"
                  className="h-7 w-7"
                  fill="currentColor"
                >
                  <path d="M32 8c-1 3 .8 5.6 1.8 7-2.4-1-5.4-1-7.6.6 1 4.8 5 8.4 9.4 8.4 5 0 9-3.8 9.6-8.8-2.2-1.4-5-1.6-7.4-.6.8-2.4.8-4.8-.2-6.6z" />
                  <rect x="30" y="26" width="4" height="22" rx="2" />
                  <ellipse cx="24" cy="46" rx="6" ry="8" />
                  <ellipse cx="40" cy="46" rx="6" ry="8" />
                </svg>
              </div>
              <div>
                <h1 className="text-lg font-bold text-palm-900">{BRAND.name}</h1>
                <p className="text-xs text-sage-600">نظام إدارة المخزون</p>
              </div>
            </div>

            <div className="card p-6 sm:p-8">
              <h2 className="text-2xl font-bold text-palm-900">تسجيل الدخول</h2>
              <p className="mt-1.5 text-sm text-sage-600">
                أهلًا بك، سجّل دخولك لإدارة المخزون وحركات المخزن
              </p>

              {error && (
                <div className="mt-5 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700 animate-fade-in">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <form
                onSubmit={handleSubmit}
                className="mt-6 space-y-4"
                noValidate
              >
                <Field
                  label="اسم المستخدم"
                  error={userErr}
                >
                  <TextInput
                    icon={<UserIcon className="h-4 w-4" />}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    onBlur={() => setTouched((t) => ({ ...t, user: true }))}
                    placeholder="ahmed"
                    autoComplete="username"
                    disabled={loading}
                  />
                </Field>

                <Field label="كلمة المرور" error={passErr}>
                  <div className="relative">
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sage-400">
                      <Lock className="h-4 w-4" />
                    </span>
                    <input
                      type={showPwd ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      onBlur={() => setTouched((t) => ({ ...t, pass: true }))}
                      placeholder="••••••••"
                      autoComplete="current-password"
                      disabled={loading}
                      className="input px-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPwd((s) => !s)}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-sage-400 transition-colors hover:text-palm-700"
                      tabIndex={-1}
                      aria-label={
                        showPwd ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"
                      }
                    >
                      {showPwd ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </Field>

                <div className="flex items-center justify-between">
                  <Checkbox
                    label="تذكّرني"
                    checked={remember}
                    onChange={setRemember}
                  />
                  <Link
                    to="/forgot-password"
                    className="text-xs font-medium text-palm-600 hover:text-palm-800 hover:underline"
                  >
                    نسيت كلمة المرور؟
                  </Link>
                </div>

                <Button
                  type="submit"
                  size="lg"
                  className="w-full"
                  disabled={loading}
                  loading={loading}
                >
                  {!loading && <ShieldCheck className="h-4 w-4" />}
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> جارٍ الدخول…
                    </>
                  ) : (
                    "دخول إلى النظام"
                  )}
                </Button>
              </form>
            </div>

            <p className="mt-6 text-center text-xs text-sage-500">
              لا يوجد تسجيل عام. النظام مخصص لصاحب المخزن فقط.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
