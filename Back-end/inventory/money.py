from decimal import Decimal


def money(value):
    """تقريب المبلغ لخانتين عشريتين"""
    return value.quantize(Decimal('0.01'))


def percent(profit, base):
    """النسبة المئوية. لو الأساس صفر نرجّع None بدل ما نقسم على صفر"""
    if not base:
        return None
    return (profit / base * 100).quantize(Decimal('0.01'))


