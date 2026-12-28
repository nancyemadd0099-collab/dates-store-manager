import csv
from datetime import date, timedelta
from decimal import Decimal

from django.db.models import Q, Sum
from django.http import HttpResponse
from django.utils import timezone
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from .dashboard import sums
from .ledger import customer_totals
from .models import (
    Batch, Conversion, DateVariety, IssueItem, Receipt, ReceiptItem, StockMovement,
)
from .money import money, percent

T = StockMovement.MovementType
ZERO = Decimal('0')
GROUP_LABELS = {
    'shipment': 'الشحنة', 'supplier': 'المورد', 'customer': 'العميل',
    'variety': 'الصنف', 'batch': 'الدفعة', 'month': 'الشهر',
}


# ======================================================================
# أدوات مشتركة
# ======================================================================
def parse_date(value, default, name):
    if not value:
        return default
    try:
        return date.fromisoformat(value)
    except ValueError:
        raise ValidationError({name: 'صيغة التاريخ غير صحيحة، استخدم YYYY-MM-DD'})


def parse_id(value, name):
    if not value:
        return None
    try:
        return int(value)
    except ValueError:
        raise ValidationError({name: 'رقم غير صحيح'})


class Params:
    """فلاتر التقرير (كلها اختيارية)"""

    def __init__(self, request):
        q = request.query_params
        self.date_to = parse_date(q.get('date_to'), timezone.localdate(), 'date_to')
        self.date_from = parse_date(
            q.get('date_from'), self.date_to - timedelta(days=89), 'date_from')
        if self.date_from > self.date_to:
            raise ValidationError('تاريخ البداية بعد تاريخ النهاية')
        self.variety = parse_id(q.get('variety'), 'variety')
        self.supplier = parse_id(q.get('supplier'), 'supplier')
        self.customer = parse_id(q.get('customer'), 'customer')
        self.group_by = q.get('group_by', 'shipment')
        if self.group_by not in GROUP_LABELS:
            raise ValidationError({'group_by': 'قيمة غير مدعومة'})
        self.include_empty = q.get('include_empty') == 'true'


def col(key, label, kind='text'):
    """تعريف عمود. kind: text/date/number/kg/money/percent (لتنسيق الفرونت)"""
    return {'key': key, 'label': label, 'kind': kind}


def base(p):
    """كل حركات المخزن، مفلترة بالصنف والمورد لو متحددين"""
    qs = StockMovement.objects.all()
    if p.variety:
        qs = qs.filter(batch__variety_id=p.variety)
    if p.supplier:
        qs = qs.filter(batch__supplier_id=p.supplier)
    return qs


def in_range(qs, p):
    return qs.filter(date__gte=p.date_from, date__lte=p.date_to)


def total_of(rows, keys):
    return {k: sum((r[k] for r in rows), 0) for k in keys}


def build(columns, rows, totals=None):
    if totals is not None:
        totals = {columns[0]['key']: 'الإجمالي', **totals}
    return {'columns': columns, 'rows': rows, 'totals': totals}


# ======================================================================
# 1) جرد المخزون بالأصناف (الرصيد حتى تاريخ النهاية)
# ======================================================================
def stock_by_variety(p):
    db_rows = (
        base(p).filter(date__lte=p.date_to)
        .values('batch__variety_id')
        .annotate(b=Sum('cartons_big'), s=Sum('cartons_small'), egp=Sum('cost_value_egp'))
        .order_by()
    )
    data = {r['batch__variety_id']: r for r in db_rows}
    varieties = DateVariety.objects.filter(status=DateVariety.Status.ACTIVE)
    if p.variety:
        varieties = varieties.filter(pk=p.variety)
    rows = []
    for v in varieties.order_by('name_ar'):
        r = data.get(v.id, {})
        big = r.get('b') or 0
        rows.append({
            'variety': v.name_ar, 'code': v.code, 'min_stock': v.min_stock,
            'big_cartons': big, 'small_cartons': r.get('s') or 0,
            'value_egp': money(r.get('egp') or ZERO),
            'alert': 'منخفض' if v.min_stock and big <= v.min_stock else 'جيد',
        })
    columns = [
        col('variety', 'الصنف'), col('code', 'الرمز'),
        col('min_stock', 'الحد الأدنى (كراتين 3.5 كجم)', 'number'),
        col('big_cartons', 'كراتين 3.5 كجم', 'number'),
        col('small_cartons', 'كراتين 1 كجم', 'number'),
        col('value_egp', 'القيمة (جنيه)', 'money'), col('alert', 'الحالة'),
    ]
    return build(columns, rows, total_of(rows, ['big_cartons', 'small_cartons', 'value_egp']))


# ======================================================================
# 2) جرد المخزون بالدفعات
# ======================================================================
def stock_by_batch(p):
    qs = (
        base(p).filter(date__lte=p.date_to)
        .values('batch_id', 'batch__code', 'batch__variety__name_ar',
                'batch__supplier__name', 'batch__receipt_date', 'batch__exchange_rate')
        .annotate(
            rec_b=Sum('cartons_big', filter=Q(movement_type=T.RECEIPT)),
            conv_b=Sum('cartons_big', filter=Q(movement_type=T.CONVERSION)),
            conv_s=Sum('cartons_small', filter=Q(movement_type=T.CONVERSION)),
            iss_b=Sum('cartons_big', filter=Q(movement_type=T.ISSUE)),
            iss_s=Sum('cartons_small', filter=Q(movement_type=T.ISSUE)),
            bal_b=Sum('cartons_big'), bal_s=Sum('cartons_small'),
            egp=Sum('cost_value_egp'),
        )
        .order_by('batch__receipt_date', 'batch_id')
    )
    rows = []
    for r in qs:
        if not p.include_empty and r['bal_b'] == 0 and r['bal_s'] == 0:
            continue
        rows.append({
            'batch': r['batch__code'], 'variety': r['batch__variety__name_ar'],
            'supplier': r['batch__supplier__name'],
            'receipt_date': r['batch__receipt_date'],
            'exchange_rate': r['batch__exchange_rate'],
            'received_big': r['rec_b'] or 0,
            'converted_big': -(r['conv_b'] or 0), 'converted_small': r['conv_s'] or 0,
            'issued_big': -(r['iss_b'] or 0), 'issued_small': -(r['iss_s'] or 0),
            'balance_big': r['bal_b'], 'balance_small': r['bal_s'],
            'value_egp': money(r['egp']),
        })
    columns = [
        col('batch', 'الدفعة'), col('variety', 'الصنف'), col('supplier', 'المورد'),
        col('receipt_date', 'تاريخ الشحنة', 'date'), col('exchange_rate', 'سعر الصرف', 'number'),
        col('received_big', 'وارد (كراتين 3.5)', 'number'),
        col('converted_big', 'اتفتح للتحويل (كراتين 3.5)', 'number'),
        col('converted_small', 'ناتج التحويل (كراتين 1 كجم)', 'number'),
        col('issued_big', 'صادر (كراتين 3.5)', 'number'),
        col('issued_small', 'صادر (كراتين 1 كجم)', 'number'),
        col('balance_big', 'الرصيد (كراتين 3.5)', 'number'),
        col('balance_small', 'الرصيد (كراتين 1 كجم)', 'number'),
        col('value_egp', 'القيمة (جنيه)', 'money'),
    ]
    keys = ['received_big', 'converted_big', 'converted_small', 'issued_big',
            'issued_small', 'balance_big', 'balance_small', 'value_egp']
    return build(columns, rows, total_of(rows, keys))


# ======================================================================
# 3) تقرير الوارد
# ======================================================================
def receipt_items(p):
    items = ReceiptItem.objects.filter(
        receipt__date__gte=p.date_from, receipt__date__lte=p.date_to,
    ).select_related('receipt__supplier', 'receipt__created_by', 'variety', 'batch')
    if p.variety:
        items = items.filter(variety_id=p.variety)
    if p.supplier:
        items = items.filter(receipt__supplier_id=p.supplier)
    return items.order_by('receipt__date', 'receipt_id', 'id')


def receipts_report(p):
    rows = [{
        'date': i.receipt.date, 'reference': i.receipt.reference,
        'supplier': i.receipt.supplier.name, 'variety': i.variety.name_ar,
        'batch': i.batch.code if i.batch else '',
        'masters': i.masters, 'cartons': i.cartons, 'weight_kg': i.weight_kg,
        'total_sar': i.total_price_sar, 'exchange_rate': i.receipt.exchange_rate,
        'total_egp': i.line_cost_egp, 'user': i.receipt.created_by.display_name,
    } for i in receipt_items(p)]
    columns = [
        col('date', 'تاريخ الشحنة', 'date'), col('reference', 'المرجع'),
        col('supplier', 'المورد'), col('variety', 'الصنف'), col('batch', 'الدفعة'),
        col('masters', 'الماستر', 'number'), col('cartons', 'الكراتين (3.5 كجم)', 'number'),
        col('weight_kg', 'الوزن (كجم)', 'kg'),
        col('total_sar', 'السعر الكلي (ريال)', 'money'),
        col('exchange_rate', 'سعر الصرف', 'number'),
        col('total_egp', 'السعر الكلي (جنيه)', 'money'), col('user', 'سجلها'),
    ]
    return build(columns, rows, total_of(
        rows, ['masters', 'cartons', 'weight_kg', 'total_sar', 'total_egp']))


# ======================================================================
# 4) تقرير الصادر (مع الربح لكل بند)
# ======================================================================
def issue_items(p):
    items = IssueItem.objects.filter(
        issue__date__gte=p.date_from, issue__date__lte=p.date_to,
    ).select_related('issue__customer', 'issue__created_by', 'batch__variety',
                     'batch__supplier', 'batch__receipt_item__receipt')
    if p.variety:
        items = items.filter(batch__variety_id=p.variety)
    if p.supplier:
        items = items.filter(batch__supplier_id=p.supplier)
    if p.customer:
        items = items.filter(issue__customer_id=p.customer)
    return items.order_by('issue__date', 'issue_id', 'id')


def issues_report(p):
    rows = []
    for i in issue_items(p):
        revenue, cost = i.line_revenue, i.cost_egp
        rows.append({
            'date': i.issue.date, 'reference': i.issue.reference,
            'customer': i.issue.customer.name, 'variety': i.batch.variety.name_ar,
            'batch': i.batch.code,
            'big_cartons': i.big_cartons, 'big_price': i.big_price,
            'small_cartons': i.small_cartons, 'small_price': i.small_price,
            'revenue': revenue, 'cost': cost, 'profit': revenue - cost,
            'percent': percent(revenue - cost, cost),
            'user': i.issue.created_by.display_name,
        })
    columns = [
        col('date', 'تاريخ البيع', 'date'), col('reference', 'المرجع'),
        col('customer', 'المشتري'), col('variety', 'الصنف'), col('batch', 'الدفعة'),
        col('big_cartons', 'كراتين 3.5 كجم', 'number'),
        col('big_price', 'سعر الكرتونة 3.5 (جنيه)', 'money'),
        col('small_cartons', 'كراتين 1 كجم', 'number'),
        col('small_price', 'سعر الكرتونة 1 كجم (جنيه)', 'money'),
        col('revenue', 'السعر النهائي (جنيه)', 'money'),
        col('cost', 'التكلفة (جنيه)', 'money'), col('profit', 'الربح (جنيه)', 'money'),
        col('percent', 'نسبة الربح %', 'percent'), col('user', 'سجلها'),
    ]
    totals = total_of(rows, ['big_cartons', 'small_cartons', 'revenue', 'cost', 'profit'])
    totals['percent'] = percent(totals['profit'], totals['cost'])
    return build(columns, rows, totals)


# ======================================================================
# 5) تقرير التحويل
# ======================================================================
def conversions_in_range(p):
    qs = Conversion.objects.filter(
        date__gte=p.date_from, date__lte=p.date_to,
    ).select_related('batch__variety', 'batch__supplier',
                     'batch__receipt_item__receipt', 'created_by')
    if p.variety:
        qs = qs.filter(batch__variety_id=p.variety)
    if p.supplier:
        qs = qs.filter(batch__supplier_id=p.supplier)
    return qs.order_by('date', 'id')


def conversions_report(p):
    rows = [{
        'date': c.date, 'reference': c.reference, 'variety': c.batch.variety.name_ar,
        'batch': c.batch.code, 'big_cartons': c.big_cartons,
        'small_cartons': c.small_cartons, 'conversion_cost_egp': c.conversion_cost_egp,
        'user': c.created_by.display_name,
    } for c in conversions_in_range(p)]
    columns = [
        col('date', 'تاريخ التحويل', 'date'), col('reference', 'المرجع'),
        col('variety', 'الصنف'), col('batch', 'الدفعة'),
        col('big_cartons', 'كراتين 3.5 كجم المفتوحة', 'number'),
        col('small_cartons', 'كراتين 1 كجم الناتجة', 'number'),
        col('conversion_cost_egp', 'تكلفة التحويل (جنيه)', 'money'), col('user', 'سجلها'),
    ]
    return build(columns, rows, total_of(
        rows, ['big_cartons', 'small_cartons', 'conversion_cost_egp']))


# ======================================================================
# 6) سجل تسليمات الموردين
# ======================================================================
def supplier_deliveries(p):
    groups = {}
    for i in receipt_items(p):
        g = groups.setdefault(i.receipt.supplier_id, {
            'supplier': i.receipt.supplier.name, 'receipts': set(), 'masters': 0,
            'cartons': 0, 'weight_kg': ZERO, 'total_sar': ZERO, 'total_egp': ZERO,
            'last_delivery': None})
        g['receipts'].add(i.receipt_id)
        g['masters'] += i.masters
        g['cartons'] += i.cartons
        g['weight_kg'] += i.weight_kg
        g['total_sar'] += i.total_price_sar
        g['total_egp'] += i.line_cost_egp
        if g['last_delivery'] is None or i.receipt.date > g['last_delivery']:
            g['last_delivery'] = i.receipt.date
    rows = [{**g, 'deliveries': len(g['receipts'])}
            for g in sorted(groups.values(), key=lambda x: x['supplier'])]
    columns = [
        col('supplier', 'المورد'), col('deliveries', 'عدد الشحنات', 'number'),
        col('masters', 'الماستر', 'number'), col('cartons', 'الكراتين (3.5 كجم)', 'number'),
        col('weight_kg', 'الوزن (كجم)', 'kg'), col('total_sar', 'الإجمالي (ريال)', 'money'),
        col('total_egp', 'الإجمالي (جنيه)', 'money'), col('last_delivery', 'آخر شحنة', 'date'),
    ]
    return build(columns, rows, total_of(
        rows, ['deliveries', 'masters', 'cartons', 'weight_kg', 'total_sar', 'total_egp']))


# ======================================================================
# 7) سجل الحركات
# ======================================================================
def movements_report(p):
    moves = in_range(base(p), p).select_related(
        'batch__variety', 'batch__supplier', 'created_by').order_by('date', 'id')
    rows = [{
        'date': m.date, 'reference': m.reference, 'type': m.get_movement_type_display(),
        'batch': m.batch.code, 'variety': m.batch.variety.name_ar,
        'supplier': m.batch.supplier.name, 'cartons_big': m.cartons_big,
        'cartons_small': m.cartons_small, 'value_egp': money(m.cost_value_egp),
        'user': m.created_by.display_name,
    } for m in moves]
    columns = [
        col('date', 'التاريخ', 'date'), col('reference', 'المرجع'), col('type', 'النوع'),
        col('batch', 'الدفعة'), col('variety', 'الصنف'), col('supplier', 'المورد'),
        col('cartons_big', 'كراتين 3.5 كجم (بالإشارة)', 'number'),
        col('cartons_small', 'كراتين 1 كجم (بالإشارة)', 'number'),
        col('value_egp', 'التكلفة (جنيه)', 'money'), col('user', 'المستخدم'),
    ]
    return build(columns, rows)


# ======================================================================
# 8) كشف الحركة: افتتاحي + وارد/تحويل − صادر = ختامي (لكل صنف ولكل نوع كرتونة)
# ======================================================================
def movement_statement(p):
    before = Q(date__lt=p.date_from)
    after = Q(date__gte=p.date_from)
    db_rows = (
        base(p).filter(date__lte=p.date_to)
        .values('batch__variety__name_ar', 'batch__variety__code')
        .annotate(
            open_b=Sum('cartons_big', filter=before),
            open_s=Sum('cartons_small', filter=before),
            rec_b=Sum('cartons_big', filter=after & Q(movement_type=T.RECEIPT)),
            conv_b=Sum('cartons_big', filter=after & Q(movement_type=T.CONVERSION)),
            conv_s=Sum('cartons_small', filter=after & Q(movement_type=T.CONVERSION)),
            iss_b=Sum('cartons_big', filter=after & Q(movement_type=T.ISSUE)),
            iss_s=Sum('cartons_small', filter=after & Q(movement_type=T.ISSUE)),
            close_b=Sum('cartons_big'), close_s=Sum('cartons_small'),
        )
        .order_by('batch__variety__name_ar')
    )
    rows = [{
        'variety': r['batch__variety__name_ar'], 'code': r['batch__variety__code'],
        'opening_big': r['open_b'] or 0, 'received_big': r['rec_b'] or 0,
        'converted_big': -(r['conv_b'] or 0), 'issued_big': -(r['iss_b'] or 0),
        'closing_big': r['close_b'],
        'opening_small': r['open_s'] or 0, 'converted_small': r['conv_s'] or 0,
        'issued_small': -(r['iss_s'] or 0), 'closing_small': r['close_s'],
    } for r in db_rows]
    columns = [
        col('variety', 'الصنف'), col('code', 'الرمز'),
        col('opening_big', 'افتتاحي (3.5 كجم)', 'number'),
        col('received_big', 'وارد (3.5 كجم)', 'number'),
        col('converted_big', 'اتفتح للتحويل (3.5 كجم)', 'number'),
        col('issued_big', 'صادر (3.5 كجم)', 'number'),
        col('closing_big', 'ختامي (3.5 كجم)', 'number'),
        col('opening_small', 'افتتاحي (1 كجم)', 'number'),
        col('converted_small', 'ناتج التحويل (1 كجم)', 'number'),
        col('issued_small', 'صادر (1 كجم)', 'number'),
        col('closing_small', 'ختامي (1 كجم)', 'number'),
    ]
    return build(columns, rows, total_of(rows, [c['key'] for c in columns[2:]]))


# ======================================================================
# 9) الأرباح والخسائر: ?group_by=shipment|supplier|customer|variety|batch|month
#    الربح = الإيراد − تكلفة المباع − تكلفة التحويل
# ======================================================================
BATCH_GROUPS = ('shipment', 'supplier', 'variety', 'batch')


def new_group(label):
    return {
        'label': label, 'sold_big': 0, 'sold_small': 0, 'revenue': ZERO, 'cost': ZERO,
        'conversion_cost': ZERO, 'fridge_cost': ZERO, 'remaining_big': 0, 'remaining_small': 0,
        'remaining_value': ZERO,
    }


def batch_group(batch, group_by):
    if group_by == 'supplier':
        return batch.supplier_id, batch.supplier.name
    if group_by == 'variety':
        return batch.variety_id, batch.variety.name_ar
    if group_by == 'batch':
        return batch.id, batch.code
    rec = getattr(batch, 'receipt_item', None)   # الشحنة = إذن الاستلام اللي الدفعة جت منه
    if rec:
        return rec.receipt_id, f'{rec.receipt.reference} - {batch.supplier.name}'
    return f'batch-{batch.id}', batch.code


def item_group(item, group_by):
    if group_by == 'customer':
        return item.issue.customer_id, item.issue.customer.name
    if group_by == 'month':
        month = item.issue.date.strftime('%Y-%m')
        return month, month
    return batch_group(item.batch, group_by)


def profit_loss(p):
    groups = {}

    def group(key, label):
        return groups.setdefault(key, new_group(label))

    for item in issue_items(p):
        key, label = item_group(item, p.group_by)
        g = group(key, label)
        g['sold_big'] += item.big_cartons
        g['sold_small'] += item.small_cartons
        g['revenue'] += item.line_revenue
        g['cost'] += item.cost_egp

    # تكلفة التحويل مصروف بيتخصم من الربح
    for conv in conversions_in_range(p):
        if p.group_by == 'customer':
            key, label = 'conversion-costs', 'تكلفة التحويل (غير مرتبطة بعميل)'
        elif p.group_by == 'month':
            key = label = conv.date.strftime('%Y-%m')
        else:
            key, label = batch_group(conv.batch, p.group_by)
        group(key, label)['conversion_cost'] += conv.conversion_cost_egp

    # تكلفة الثلاجة مصروف على الشحنة كلها (مش مرتبط بصنف) وبيتخصم من الربح.
    # لو الفلتر على صنف معين منحسبهاش لأنها مش بتتقسم على الأصناف.
    if not p.variety:
        fridge_qs = Receipt.objects.filter(
            date__gte=p.date_from, date__lte=p.date_to, fridge_cost_egp__gt=0,
        ).select_related('supplier')
        if p.supplier:
            fridge_qs = fridge_qs.filter(supplier_id=p.supplier)
        for rec in fridge_qs:
            if p.group_by == 'shipment':
                key, label = rec.id, f'{rec.reference} - {rec.supplier.name}'
            elif p.group_by == 'supplier':
                key, label = rec.supplier_id, rec.supplier.name
            elif p.group_by == 'month':
                key = label = rec.date.strftime('%Y-%m')
            else:
                key, label = 'fridge-costs', 'تكلفة الثلاجة (غير مرتبطة بالصنف أو العميل)'
            group(key, label)['fridge_cost'] += rec.fridge_cost_egp

    # المتبقي في المخزن (عدد الكراتين من كل نوع) لكل مجموعة
    if p.group_by in BATCH_GROUPS:
        stock = (
            base(p).filter(date__lte=p.date_to).values('batch_id')
            .annotate(b=Sum('cartons_big'), s=Sum('cartons_small'),
                      v=Sum('cost_value_egp')).order_by()
        )
        batches = Batch.objects.select_related(
            'variety', 'supplier', 'receipt_item__receipt',
        ).in_bulk([r['batch_id'] for r in stock])
        for r in stock:
            if not (r['b'] or r['s']):
                continue
            key, label = batch_group(batches[r['batch_id']], p.group_by)
            g = group(key, label)
            g['remaining_big'] += r['b']
            g['remaining_small'] += r['s']
            g['remaining_value'] += r['v']

    extras = {}
    if p.group_by == 'shipment':   # إجمالي الشحنة (اللي اتشترى)
        ids = [k for k in groups if isinstance(k, int)]
        for it in ReceiptItem.objects.filter(receipt_id__in=ids):
            e = extras.setdefault(it.receipt_id, {'purchased_big': 0, 'purchase_cost': ZERO})
            e['purchased_big'] += it.cartons
            e['purchase_cost'] += it.line_cost_egp

    rows = []
    for key, g in sorted(groups.items(), key=lambda kv: str(kv[1]['label'])):
        total_cost = g['cost'] + g['conversion_cost'] + g['fridge_cost']
        profit = g['revenue'] - total_cost
        row = {
            'group': g['label'], 'sold_big': g['sold_big'], 'sold_small': g['sold_small'],
            'revenue': money(g['revenue']), 'cost': money(g['cost']),
            'conversion_cost': money(g['conversion_cost']),
            'fridge_cost': money(g['fridge_cost']),
            'profit': money(profit), 'percent': percent(profit, total_cost),
        }
        if p.group_by == 'shipment':
            e = extras.get(key, {})
            row['purchased_big'] = e.get('purchased_big', 0)
            row['purchase_cost'] = money(e.get('purchase_cost', ZERO))
        if p.group_by in BATCH_GROUPS:
            row.update({
                'remaining_big': g['remaining_big'], 'remaining_small': g['remaining_small'],
                'remaining_value': money(g['remaining_value']),
            })
        rows.append(row)

    columns = [col('group', GROUP_LABELS[p.group_by])]
    if p.group_by == 'shipment':
        columns += [col('purchased_big', 'كراتين الشحنة (3.5 كجم)', 'number'),
                    col('purchase_cost', 'تكلفة الشحنة (جنيه)', 'money')]
    columns += [
        col('sold_big', 'المباع (كراتين 3.5 كجم)', 'number'),
        col('sold_small', 'المباع (كراتين 1 كجم)', 'number'),
        col('revenue', 'إجمالي البيع (جنيه)', 'money'),
        col('cost', 'تكلفة المباع (جنيه)', 'money'),
        col('conversion_cost', 'تكلفة التحويل (جنيه)', 'money'),
        col('fridge_cost', 'تكلفة الثلاجة (جنيه)', 'money'),
        col('profit', 'الربح (جنيه)', 'money'), col('percent', 'نسبة الربح %', 'percent'),
    ]
    if p.group_by in BATCH_GROUPS:
        columns += [col('remaining_big', 'المتبقي (كراتين 3.5 كجم)', 'number'),
                    col('remaining_small', 'المتبقي (كراتين 1 كجم)', 'number'),
                    col('remaining_value', 'قيمة المتبقي (جنيه)', 'money')]
    sum_keys = [c['key'] for c in columns[1:] if c['key'] != 'percent']
    totals = total_of(rows, sum_keys)
    totals['percent'] = percent(
        totals['profit'], totals['cost'] + totals['conversion_cost'] + totals['fridge_cost'])
    return build(columns, rows, totals)


# ======================================================================
# 10) أرصدة العملاء (لحد النهاردة، مش مرتبط بالفترة)
# ======================================================================
def customer_balances(p):
    rows = [{
        'customer': r['name'], 'sales_count': r['sales_count'],
        'sales_egp': r['sales_egp'], 'collected_egp': r['collected_egp'],
        'remaining_egp': r['remaining_egp'],
    } for r in customer_totals() if not p.customer or r['id'] == p.customer]
    columns = [
        col('customer', 'العميل'), col('sales_count', 'عدد العمليات', 'number'),
        col('sales_egp', 'إجمالي المبيعات (جنيه)', 'money'),
        col('collected_egp', 'المدفوع(جنيه)', 'money'),
        col('remaining_egp', 'المتبقي على العميل (جنيه)', 'money'),
    ]
    return build(columns, rows, total_of(
        rows, ['sales_count', 'sales_egp', 'collected_egp', 'remaining_egp']))


# ======================================================================
# التسجيل والـ Views
# ======================================================================
REPORTS = {
    'stock-by-variety': ('جرد المخزون بالأصناف', 'الرصيد لكل صنف (كراتين 3.5 كجم و1 كجم)', stock_by_variety),
    'stock-by-batch': ('جرد المخزون بالدفعات', 'الرصيد لكل دفعة', stock_by_batch),
    'receipts': ('تقرير الوارد', 'الشحنات الواردة خلال الفترة', receipts_report),
    'issues': ('تقرير الصادر', 'المبيعات والربح خلال الفترة', issues_report),
    'conversions': ('تقرير التحويل', 'تحويل كراتين 3.5 كجم إلى 1 كجم', conversions_report),
    'supplier-deliveries': ('سجل تسليمات الموردين', 'ما استلمناه من كل مورد', supplier_deliveries),
    'customer-balances': ('أرصدة العملاء', 'المبيعات والمدفوعوالمتبقي لكل عميل', customer_balances),
    'movements': ('تقرير سجل الحركات', 'كل حركات المخزن', movements_report),
    'movement-statement': ('كشف الحركة', 'افتتاحي / وارد / تحويل / صادر / ختامي', movement_statement),
    'profit-loss': ('الأرباح والخسائر', 'الربح ونسبته بالشحنة أو المورد أو العميل أو الصنف', profit_loss),
}


def to_csv(result, filename):
    response = HttpResponse(content_type='text/csv; charset=utf-8')
    response['Content-Disposition'] = f'attachment; filename="{filename}"'
    response.write('\ufeff')  # BOM عشان Excel يقرأ العربي صح
    writer = csv.writer(response)
    keys = [c['key'] for c in result['columns']]
    writer.writerow([c['label'] for c in result['columns']])
    for row in result['rows']:
        writer.writerow([row.get(k, '') for k in keys])
    if result['totals']:
        writer.writerow([result['totals'].get(k, '') for k in keys])
    return response


class ReportListView(APIView):
    """GET /api/reports/ ← قايمة التقارير"""

    def get(self, request):
        return Response([
            {'key': key, 'title': title, 'description': desc}
            for key, (title, desc, _) in REPORTS.items()
        ])


class ReportSummaryView(APIView):
    """GET /api/reports/summary/ ← أرقام أعلى الصفحة"""

    def get(self, request):
        p = Params(request)
        qs = base(p)
        period = in_range(qs, p)
        conv = conversions_in_range(p).aggregate(
            big=Sum('big_cartons'), small=Sum('small_cartons'), cost=Sum('conversion_cost_egp'))
        return Response({
            'date_from': p.date_from, 'date_to': p.date_to,
            'received': sums(period.filter(movement_type=T.RECEIPT)),
            'issued': sums(period.filter(movement_type=T.ISSUE), negate=True),
            'converted': {
                'big_cartons': conv['big'] or 0, 'small_cartons': conv['small'] or 0,
                'cost_egp': money(conv['cost'] or ZERO),
            },
            'closing_stock': sums(qs.filter(date__lte=p.date_to)),
        })


class ReportView(APIView):
    """GET /api/reports/<نوع>/?date_from=&date_to=&variety=&supplier=&customer=&export=csv"""

    def get(self, request, report_type):
        if report_type not in REPORTS:
            raise NotFound('تقرير غير موجود')
        title, _, builder = REPORTS[report_type]
        p = Params(request)
        result = {
            'key': report_type, 'title': title,
            'filters': {
                'date_from': p.date_from, 'date_to': p.date_to, 'variety': p.variety,
                'supplier': p.supplier, 'customer': p.customer, 'group_by': p.group_by,
            },
            **builder(p),
        }
        # export مش format: لأن DRF بيحجز ?format= لاختيار شكل الرد
        if request.query_params.get('export') == 'csv':
            return to_csv(result, f'{report_type}-{p.date_to}.csv')
        return Response(result)

