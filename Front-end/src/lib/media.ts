/** رابط الصورة المرفوعة كمسار نسبي (/media/...) عشان يشتغل من نفس الدومين في التطوير والإنتاج */
export function mediaPath(url?: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url, window.location.origin).pathname;
  } catch {
    return url;
  }
}