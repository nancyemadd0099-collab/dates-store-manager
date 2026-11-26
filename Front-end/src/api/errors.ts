import axios from "axios";

function extractMessage(data: unknown): string | null {
  if (!data) return null;
  if (typeof data === "string") return data;
  if (Array.isArray(data)) return data.map(String).join("، ");
  if (typeof data === "object") {
    const obj = data as Record<string, unknown>;
    if (typeof obj.detail === "string") return obj.detail;
    // أخطاء الحقول: { "password": ["رسالة"] } ← ناخد أول رسالة
    return extractMessage(Object.values(obj)[0]);
  }
  return null;
}

export function apiErrorMessage(
  error: unknown,
  fallback = "حدث خطأ غير متوقع"
): string {
  if (!axios.isAxiosError(error)) return fallback;
  if (!error.response) {
    return "تعذّر الاتصال بالخادم. تأكد من تشغيل الباك اند أو من الاتصال بالإنترنت";
  }
  const { status, data } = error.response;
  if (status === 429) return "محاولات كثيرة. حاول مرة أخرى بعد دقيقة";
  if (status >= 500) return "حدث خطأ في الخادم. حاول لاحقًا";
  return extractMessage(data) ?? fallback;
}


