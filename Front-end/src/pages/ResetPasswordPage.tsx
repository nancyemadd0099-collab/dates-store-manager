import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Lock, ShieldCheck, CheckCircle2 } from "lucide-react";
import { meApi } from "@/api/resources";
import { toApiError } from "@/api/errors";
import { Field, TextInput } from "@/components/ui/Field";
import Button from "@/components/ui/Button";
import { validatePassword } from "@/lib/password";
import PasswordChecklist from "@/components/ui/PasswordChecklist";

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const uid = params.get("uid") ?? "";
  const token = params.get("token") ?? "";

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [success, setSuccess] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const errors: Record<string, string> = {};
    const pwError = validatePassword(newPassword);
    if (pwError) errors.new_password = pwError;
    if (confirmPassword !== newPassword) errors.confirm_password = "كلمتا المرور غير متطابقتين";
    if (Object.keys(errors).length) {
      setFieldErrors(errors);
      return;
    }

    setLoading(true);
    try {
      await meApi.confirmPasswordReset({ uid, token, new_password: newPassword, confirm_password: confirmPassword });
      setSuccess(true);
      setTimeout(() => navigate("/login"), 2500);
    } catch (err) {
      const apiErr = toApiError(err);
      setFieldErrors(apiErr.fields);
      setFormError(apiErr.message ?? "تعذّر إعادة تعيين كلمة المرور");
    } finally {
      setLoading(false);
    }
  }

  if (!uid || !token) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream-100 p-6">
        <div className="card max-w-md p-6 text-center sm:p-8">
          <h1 className="text-xl font-bold text-palm-900">رابط غير صالح</h1>
          <p className="mt-2 text-sm text-sage-600">
            رابط إعادة تعيين كلمة المرور غير صالح أو ناقص. اطلب رابطًا جديدًا.
          </p>
          <Link to="/forgot-password" className="btn btn-primary mt-6 w-full text-center">
            طلب رابط جديد
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-cream-100 p-6">
      <div className="w-full max-w-md">
        <div className="card p-6 sm:p-8">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-palm-700 text-gold-400">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-palm-900">تعيين كلمة مرور جديدة</h1>
              <p className="text-xs text-sage-600">أدخل كلمة المرور الجديدة لحسابك</p>
            </div>
          </div>

          {success ? (
            <div className="animate-fade-in">
              <div className="flex items-start gap-2 rounded-lg border border-palm-200 bg-palm-50 px-3.5 py-3 text-sm text-palm-800">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-palm-600" />
                <span>تم تغيير كلمة المرور بنجاح. جارٍ تحويلك لتسجيل الدخول…</span>
              </div>
              <Link to="/login" className="btn btn-primary mt-6 w-full text-center">
                تسجيل الدخول الآن
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {formError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700 animate-fade-in">
                  {formError}
                </div>
              )}
              <Field label="كلمة المرور الجديدة" error={fieldErrors.new_password}>
                <TextInput
                  type={showPwd ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="new-password"
                  disabled={loading}
                />
                <PasswordChecklist value={newPassword} />
              </Field>
              <Field label="تأكيد كلمة المرور" error={fieldErrors.confirm_password}>
                <TextInput
                  type={showPwd ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="new-password"
                  disabled={loading}
                />
              </Field>
              <label className="flex items-center gap-2 text-sm text-sage-700">
                <input
                  type="checkbox"
                  checked={showPwd}
                  onChange={(e) => setShowPwd(e.target.checked)}
                  className="h-4 w-4 accent-palm-700"
                />
                إظهار كلمة المرور
              </label>
              <Button type="submit" size="lg" className="w-full" loading={loading} disabled={loading}>
                <ShieldCheck className="h-4 w-4" />
                حفظ كلمة المرور
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
