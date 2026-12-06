from decimal import Decimal

# الماستر الواحد = 4 كراتين (ثابت حسب العميل)
CARTONS_PER_MASTER = 4

# وزن الكرتونة الكبيرة في الوارد (ثابت وإجباري حسب العميل)
BIG_CARTON_KG = Decimal('3.5')

# وزن الكرتونة الصغيرة الناتجة من التحويل
SMALL_CARTON_KG = Decimal('1')

# بادئة رقم مرجع عمليات التحويل (مثال: CNV-2026-0001)
CONVERSION_PREFIX = 'CNV'


def small_cartons_from_big(big_cartons):
    """
    كام كرتونة 1 كجم بتطلع من كراتين 3.5 كجم؟ (العدد × 3.5 مقرّبًا لتحت)
    مثال: 10 كراتين ← 35، و3 كراتين ← 10 (نص الكيلو الباقي مش بيتحسب)
    """
    return int(Decimal(big_cartons) * BIG_CARTON_KG / SMALL_CARTON_KG)
