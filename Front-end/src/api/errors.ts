import axios from "axios";

interface FieldErrors {
  fields: Record<string, string>;
  message: string | null;
  status?: number;
}

function extractMessage(data: unknown): string | null {
  if (!data) return null;
  if (typeof data === "string") return data;
  if (Array.isArray(data)) {
    const parts = data.map((d) => extractMessage(d)).filter(Boolean);
    return parts.length ? parts.join("، ") : null;
  }
  if (typeof data === "object") {
    const obj = data as Record<string, unknown>;
    if (typeof obj.detail === "string") return obj.detail;
    return extractMessage(Object.values(obj)[0]);
  }
  return null;
}

/** استخراج أخطاء الحقول، بما فيها المتداخلة: { items: [{ masters: ["msg"] }] } → { "items.0.masters": "msg" } */
export function extractFieldErrors(data: unknown): Record<string, string> {
  const out: Record<string, string> = {};

  const walk = (value: unknown, path: string) => {
    if (Array.isArray(value)) {
      if (value.every((x) => typeof x === "string")) {
        if (path && value.length) out[path] = value.join("، ");
        return;
      }
      value.forEach((item, i) => walk(item, path ? `${path}.${i}` : String(i)));
      return;
    }
    if (value && typeof value === "object") {
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        if (!path && k === "detail") continue;
        walk(v, path ? `${path}.${k}` : k);
      }
      return;
    }
    if (typeof value === "string" && path) out[path] = value;
  };

  if (data && typeof data === "object" && !Array.isArray(data)) walk(data, "");
  return out;
}

/**
 * تحويل أي خطأ API لرسالة عربية.
 * - أخطاء الحقول → تُعرض بجانب الحقل AND كتوست
 * - قائمة رسائل / detail → رسالة قاعدة عمل → توست
 */
export function toApiError(error: unknown): FieldErrors {
  if (axios.isAxiosError(error)) {
    if (!error.response) {
      return {
        fields: {},
        message: "تعذّر الاتصال بالخادم. تأكد من تشغيل الباك اند أو من الاتصال بالإنترنت",
      };
    }
    const { status, data } = error.response;
    if (status === 401) {
      return { fields: {}, message: "انتهت صلاحية الجلسة. الرجاء تسجيل الدخول مرة أخرى", status };
    }
    if (status === 403) {
      return { fields: {}, message: "ليس لديك صلاحية لتنفيذ هذا الإجراء", status };
    }
    if (status === 404) {
      return { fields: {}, message: "العنصر المطلوب غير موجود", status };
    }
    if (status === 429) {
      return { fields: {}, message: "محاولات كثيرة، حاول بعد دقيقة", status };
    }
    if (status >= 500) {
      return { fields: {}, message: "حدث خطأ في الخادم", status };
    }
    const fields = extractFieldErrors(data);
    const message = extractMessage(data);
    return { fields, message, status };
  }
  return { fields: {}, message: "حدث خطأ غير متوقع" };
}

/** رسالة عربية واحدة (للتوست) */
export function apiErrorMessage(error: unknown, fallback = "حدث خطأ غير متوقع"): string {
  if (!axios.isAxiosError(error)) return fallback;
  if (!error.response) {
    return "تعذّر الاتصال بالخادم. تأكد من تشغيل الباك اند أو من الاتصال بالإنترنت";
  }
  const { status, data } = error.response;
  if (status === 429) return "محاولات كثيرة، حاول بعد دقيقة";
  if (status >= 500) return "حدث خطأ في الخادم";
  return extractMessage(data) ?? fallback;
}
