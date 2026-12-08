// قواعد العمل الثابتة (نفس اللي في الباك اند)
export const CARTONS_PER_MASTER = 4; // الماستر = 4 كراتين
export const BIG_CARTON_KG = 3.5; // وزن الكرتونة الكبيرة
export const SMALL_CARTON_KG = 1; // وزن الكرتونة الصغيرة

/** كام كرتونة 1 كجم بتطلع من كراتين 3.5 كجم؟ (العدد × 3.5 لأقرب رقم صحيح لتحت) */
export function smallFromBig(big: number): number {
  if (!Number.isFinite(big) || big <= 0) return 0;
  return Math.floor((big * BIG_CARTON_KG) / SMALL_CARTON_KG);
}
