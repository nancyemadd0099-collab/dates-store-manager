import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { KeyRound, Mail, CheckCircle2 } from "lucide-react";
import { meApi } from "@/api/resources";
import { apiErrorMessage } from "@/api/errors";
import { Field, TextInput } from "@/components/ui/Field";
import Button from "@/components/ui/Button";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentMessage, setSentMessage] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!email.trim()) {
      setError("الرجاء إدخال البريد الإلكتروني");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await meApi.requestPasswordReset(email.trim());
      setSentMessage(res.detail);
    } catch (err) {
      setError(apiErrorMessage(err, "تعذّر إرسال رابط الاستعادة"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-cream-100 p-6">
      <div className="w-full max-w-md">
        <div className="card p-6 sm:p-8">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-palm-700 text-gold-400">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-palm-900">استعادة كلمة المرور</h1>
              <p className="text-xs text-sage-600">سنرسل رابط إعادة التعيين إلى بريدك</p>
            </div>
          </div>

          {sentMessage ? (
            <div className="animate-fade-in">
              <div className="flex items-start gap-2 rounded-lg border border-palm-200 bg-palm-50 px-3.5 py-3 text-sm text-palm-800">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-palm-600" />
                <span>{sentMessage}</span>
              </div>
              <Link to="/login" className="btn btn-primary mt-6 w-full text-center">
                العودة لتسجيل الدخول
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700 animate-fade-in">
                  {error}
                </div>
              )}
              <Field label="البريد الإلكتروني">
                <TextInput
                  icon={<Mail className="h-4 w-4" />}
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  autoComplete="email"
                  disabled={loading}
                />
              </Field>
              <Button type="submit" size="lg" className="w-full" loading={loading} disabled={loading}>
                إرسال رابط الاستعادة
              </Button>
              <p className="text-center text-sm">
                <Link to="/login" className="font-medium text-palm-600 hover:text-palm-800 hover:underline">
                  العودة لتسجيل الدخول
                </Link>
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
