import csv
from datetime import date, timedelta
from decimal import Decimal

from django.db.models import Q, Sum
from django.http import HttpResponse
from django.utils import timezone
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from .constants import CARTONS_PER_MASTER
from .dashboard import sums
from .models import DateVariety, IssueItem, ReceiptItem, StockMovement
from .money import money, percent
from .ledger import supplier_totals, customer_totals, supplier_totals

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


def split(cartons):
    """كراتين ← (ماستر كاملة، كراتين زيادة)"""
    return divmod(cartons, CARTONS_PER_MASTER)


# ======================================================================
# 1) جرد المخزون بالأصناف (الرصيد حتى تاريخ النهاية)
# ======================================================================
def stock_by_variety(p):
    db_rows = (
        base(p).filter(date__lte=p.date_to)
        .values('batch__variety_id')
        .annotate(c=Sum('cartons'), kg=Sum('weight_kg'),
                  sar=Sum('cost_value_sar'), egp=Sum('cost_value_egp'))
        .order_by()
    )
    data = {r['batch__variety_id']: r for r in db_rows}
    varieties = DateVariety.objects.filter(status=DateVariety.Status.ACTIVE)
    if p.variety:
        varieties = varieties.filter(pk=p.variety)
    rows = []
    for v in varieties.order_by('name_ar'):
        r = data.get(v.id, {})
        cartons = r.get('c') or 0
        masters, loose = split(cartons)
        rows.append({
            'variety': v.name_ar, 'code': v.code, 'min_stock': v.min_stock,
            'masters': masters, 'loose_cartons': loose, 'cartons': cartons,
            'weight_kg': r.get('kg') or ZERO,
            'value_sar': money(r.get('sar') or ZERO),
            'value_egp': money(r.get('egp') or ZERO),
            'alert': 'منخفض' if v.min_stock and cartons <= v.min_stock else 'جيد',
        })
    columns = [
        col('variety', 'الصنف'), col('code', 'الرمز'),
        col('min_stock', 'الحد الأدنى (كراتين)', 'number'),
        col('masters', 'الماستر', 'number'), col('loose_cartons', 'كراتين زيادة', 'number'),
        col('cartons', 'إجمالي الكراتين', 'number'), col('weight_kg', 'الوزن (كجم)', 'kg'),
        col('value_sar', 'القيمة (ريال)', 'money'), col('value_egp', 'القيمة (جنيه)', 'money'),
        col('alert', 'الحالة'),
    ]
    return build(columns, rows,
                 total_of(rows, ['cartons', 'weight_kg', 'value_sar', 'value_egp']))


# ======================================================================
# 2) جرد المخزون بالدفعات
# ======================================================================
def stock_by_batch(p):
    qs = (
        base(p).filter(date__lte=p.date_to)
        .values('batch_id', 'batch__code', 'batch__variety__name_ar',
                'batch__supplier__name', 'batch__receipt_date',
                'batch__cost_per_master', 'batch__exchange_rate')
        .annotate(
            rec_c=Sum('cartons', filter=Q(movement_type=T.RECEIPT)),
            rec_kg=Sum('weight_kg', filter=Q(movement_type=T.RECEIPT)),
            iss_c=Sum('cartons', filter=Q(movement_type=T.ISSUE)),
            iss_kg=Sum('weight_kg', filter=Q(movement_type=T.ISSUE)),
            bal_c=Sum('cartons'), bal_kg=Sum('weight_kg'),
            sar=Sum('cost_value_sar'), egp=Sum('cost_value_egp'),
        )
        .order_by('batch__receipt_date', 'batch_id')
    )
    rows = []
    for r in qs:
        if not p.include_empty and r['bal_c'] == 0 and r['bal_kg'] == 0:
            continue
        masters, loose = split(r['bal_c'])
        rows.append({
            'batch': r['batch__code'], 'variety': r['batch__variety__name_ar'],
            'supplier': r['batch__supplier__name'],
            'receipt_date': r['batch__receipt_date'],
            'cost_per_master': r['batch__cost_per_master'].quantize(Decimal('0.01')),
            'exchange_rate': r['batch__exchange_rate'],
            'received_cartons': r['rec_c'] or 0, 'received_kg': r['rec_kg'] or ZERO,
            'issued_cartons': -(r['iss_c'] or 0), 'issued_kg': -(r['iss_kg'] or ZERO),
            'balance_masters': masters, 'balance_loose': loose,
            'balance_cartons': r['bal_c'], 'balance_kg': r['bal_kg'],
            'value_sar': money(r['sar']), 'value_egp': money(r['egp']),
        })
    columns = [
        col('batch', 'الدفعة'), col('variety', 'الصنف'), col('supplier', 'المورد'),
        col('receipt_date', 'تاريخ الشحنة', 'date'),
        col('cost_per_master', 'سعر الماستر (ريال)', 'money'),
        col('exchange_rate', 'سعر الصرف', 'number'),
        col('received_cartons', 'وارد (كراتين)', 'number'), col('received_kg', 'وارد (كجم)', 'kg'),
        col('issued_cartons', 'صادر (كراتين)', 'number'), col('issued_kg', 'صادر (كجم)', 'kg'),
        col('balance_masters', 'الرصيد (ماستر)', 'number'),
        col('balance_loose', 'كراتين زيادة', 'number'),
        col('balance_cartons', 'الرصيد (كراتين)', 'number'),
        col('balance_kg', 'الرصيد (كجم)', 'kg'),
        col('value_sar', 'القيمة (ريال)', 'money'), col('value_egp', 'القيمة (جنيه)', 'money'),
    ]
    keys = ['received_cartons', 'received_kg', 'issued_cartons', 'issued_kg',
            'balance_cartons', 'balance_kg', 'value_sar', 'value_egp']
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
        'price_per_master': i.price_per_master, 'total_sar': i.line_cost_sar,
        'exchange_rate': i.receipt.exchange_rate, 'total_egp': i.line_cost_egp,
        'user': i.receipt.created_by.display_name,
    } for i in receipt_items(p)]
    columns = [
        col('date', 'تاريخ الشحنة', 'date'), col('reference', 'المرجع'),
        col('supplier', 'المورد'), col('variety', 'الصنف'), col('batch', 'الدفعة'),
        col('masters', 'الماستر', 'number'), col('cartons', 'الكراتين', 'number'),
        col('weight_kg', 'الوزن (كجم)', 'kg'),
        col('price_per_master', 'سعر الماستر (ريال)', 'money'),
        col('total_sar', 'الإجمالي (ريال)', 'money'),
        col('exchange_rate', 'سعر الصرف', 'number'),
        col('total_egp', 'الإجمالي (جنيه)', 'money'), col('user', 'سجلها'),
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
        revenue, cost = i.line_revenue, i.line_cost_egp
        rows.append({
            'date': i.issue.date, 'reference': i.issue.reference,
            'customer': i.issue.customer.name, 'variety': i.batch.variety.name_ar,
            'batch': i.batch.code, 'masters': i.masters, 'cartons': i.cartons,
            'total_cartons': i.total_cartons, 'weight_kg': i.weight_kg,
            'price_per_master': i.price_per_master, 'revenue': revenue,
            'cost': cost, 'profit': revenue - cost, 'percent': percent(revenue - cost, cost),
            'user': i.issue.created_by.display_name,
        })
    columns = [
        col('date', 'تاريخ البيع', 'date'), col('reference', 'المرجع'),
        col('customer', 'المشتري'), col('variety', 'الصنف'), col('batch', 'الدفعة'),
        col('masters', 'الماستر', 'number'), col('cartons', 'الكراتين', 'number'),
        col('total_cartons', 'إجمالي الكراتين', 'number'), col('weight_kg', 'الوزن (كجم)', 'kg'),
        col('price_per_master', 'سعر الماستر (جنيه)', 'money'),
        col('revenue', 'إجمالي البيع (جنيه)', 'money'),
        col('cost', 'التكلفة (جنيه)', 'money'), col('profit', 'الربح (جنيه)', 'money'),
        col('percent', 'نسبة الربح %', 'percent'), col('user', 'سجلها'),
    ]
    totals = total_of(rows, ['masters', 'cartons', 'total_cartons', 'weight_kg',
                             'revenue', 'cost', 'profit'])
    totals['percent'] = percent(totals['profit'], totals['cost'])
    return build(columns, rows, totals)


# ======================================================================
# 5) سجل تسليمات الموردين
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
        g['total_sar'] += i.line_cost_sar
        g['total_egp'] += i.line_cost_egp
        if g['last_delivery'] is None or i.receipt.date > g['last_delivery']:
            g['last_delivery'] = i.receipt.date
    rows = [{**g, 'deliveries': len(g['receipts'])}
            for g in sorted(groups.values(), key=lambda x: x['supplier'])]
    columns = [
        col('supplier', 'المورد'), col('deliveries', 'عدد الشحنات', 'number'),
        col('masters', 'الماستر', 'number'), col('cartons', 'الكراتين', 'number'),
        col('weight_kg', 'الوزن (كجم)', 'kg'), col('total_sar', 'الإجمالي (ريال)', 'money'),
        col('total_egp', 'الإجمالي (جنيه)', 'money'), col('last_delivery', 'آخر شحنة', 'date'),
    ]
    return build(columns, rows, total_of(
        rows, ['deliveries', 'masters', 'cartons', 'weight_kg', 'total_sar', 'total_egp']))


# ======================================================================
# 6) سجل الحركات
# ======================================================================
def movements_report(p):
    moves = in_range(base(p), p).select_related(
        'batch__variety', 'batch__supplier', 'created_by').order_by('date', 'id')
    rows = [{
        'date': m.date, 'reference': m.reference, 'type': m.get_movement_type_display(),
        'batch': m.batch.code, 'variety': m.batch.variety.name_ar,
        'supplier': m.batch.supplier.name, 'cartons': m.cartons,
        'weight_kg': m.weight_kg, 'value_egp': money(m.cost_value_egp),
        'user': m.created_by.display_name,
    } for m in moves]
    columns = [
        col('date', 'التاريخ', 'date'), col('reference', 'المرجع'), col('type', 'النوع'),
        col('batch', 'الدفعة'), col('variety', 'الصنف'), col('supplier', 'المورد'),
        col('cartons', 'الكراتين (بالإشارة)', 'number'),
        col('weight_kg', 'الوزن (بالإشارة)', 'kg'),
        col('value_egp', 'التكلفة (جنيه)', 'money'), col('user', 'المستخدم'),
    ]
    return build(columns, rows)


# ======================================================================
# 7) كشف الحركة: افتتاحي + وارد − صادر = ختامي (لكل صنف)
# ======================================================================
def movement_statement(p):
    before = Q(date__lt=p.date_from)
    after = Q(date__gte=p.date_from)
    db_rows = (
        base(p).filter(date__lte=p.date_to)
        .values('batch__variety__name_ar', 'batch__variety__code')
        .annotate(
            open_c=Sum('cartons', filter=before), open_kg=Sum('weight_kg', filter=before),
            rec_c=Sum('cartons', filter=after & Q(movement_type=T.RECEIPT)),
            rec_kg=Sum('weight_kg', filter=after & Q(movement_type=T.RECEIPT)),
            iss_c=Sum('cartons', filter=after & Q(movement_type=T.ISSUE)),
            iss_kg=Sum('weight_kg', filter=after & Q(movement_type=T.ISSUE)),
            close_c=Sum('cartons'), close_kg=Sum('weight_kg'),
        )
        .order_by('batch__variety__name_ar')
    )
    rows = [{
        'variety': r['batch__variety__name_ar'], 'code': r['batch__variety__code'],
        'opening_cartons': r['open_c'] or 0, 'opening_kg': r['open_kg'] or ZERO,
        'received_cartons': r['rec_c'] or 0, 'received_kg': r['rec_kg'] or ZERO,
        'issued_cartons': -(r['iss_c'] or 0), 'issued_kg': -(r['iss_kg'] or ZERO),
        'closing_cartons': r['close_c'], 'closing_kg': r['close_kg'],
    } for r in db_rows]
    columns = [
        col('variety', 'الصنف'), col('code', 'الرمز'),
        col('opening_cartons', 'افتتاحي (كراتين)', 'number'), col('opening_kg', 'افتتاحي (كجم)', 'kg'),
        col('received_cartons', 'وارد (كراتين)', 'number'), col('received_kg', 'وارد (كجم)', 'kg'),
        col('issued_cartons', 'صادر (كراتين)', 'number'), col('issued_kg', 'صادر (كجم)', 'kg'),
        col('closing_cartons', 'ختامي (كراتين)', 'number'), col('closing_kg', 'ختامي (كجم)', 'kg'),
    ]
    return build(columns, rows, total_of(rows, [c['key'] for c in columns[2:]]))


# ======================================================================
# 8) الأرباح والخسائر: ?group_by=shipment|supplier|customer|variety|batch|month
# ======================================================================
def group_key(item, group_by):
    batch = item.batch
    if group_by == 'supplier':
        return batch.supplier_id, batch.supplier.name
    if group_by == 'customer':
        return item.issue.customer_id, item.issue.customer.name
    if group_by == 'variety':
        return batch.variety_id, batch.variety.name_ar
    if group_by == 'batch':
        return batch.id, batch.code
    if group_by == 'month':
        month = item.issue.date.strftime('%Y-%m')
        return month, month
    rec = getattr(batch, 'receipt_item', None)   # الشحنة = إذن الاستلام اللي الدفعة جت منه
    if rec:
        return rec.receipt_id, f'{rec.receipt.reference} - {batch.supplier.name}'
    return f'batch-{batch.id}', batch.code


def profit_loss(p):
    groups = {}
    for item in issue_items(p):
        key, label = group_key(item, p.group_by)
        g = groups.setdefault(key, {
            'label': label, 'cartons': 0, 'weight_kg': ZERO, 'revenue': ZERO, 'cost': ZERO})
        g['cartons'] += item.total_cartons
        g['weight_kg'] += item.weight_kg
        g['revenue'] += item.line_revenue
        g['cost'] += item.line_cost_egp

    extras = {}
    if p.group_by == 'shipment':   # إجمالي الشحنة والمتبقي منها
        ids = [k for k in groups if isinstance(k, int)]
        for it in ReceiptItem.objects.filter(receipt_id__in=ids).select_related('receipt'):
            e = extras.setdefault(it.receipt_id, {
                'purchased_cartons': 0, 'purchase_cost': ZERO,
                'remaining_cartons': 0, 'remaining_value': ZERO})
            e['purchased_cartons'] += it.cartons
            e['purchase_cost'] += it.line_cost_egp
        stock = (
            StockMovement.objects
            .filter(batch__receipt_item__receipt_id__in=ids, date__lte=p.date_to)
            .values('batch__receipt_item__receipt_id')
            .annotate(c=Sum('cartons'), v=Sum('cost_value_egp')).order_by()
        )
        for r in stock:
            e = extras.get(r['batch__receipt_item__receipt_id'])
            if e:
                e['remaining_cartons'] += r['c']
                e['remaining_value'] += r['v']

    rows = []
    for key, g in sorted(groups.items(), key=lambda kv: str(kv[1]['label'])):
        profit = g['revenue'] - g['cost']
        row = {
            'group': g['label'], 'cartons': g['cartons'], 'weight_kg': g['weight_kg'],
            'revenue': money(g['revenue']), 'cost': money(g['cost']),
            'profit': money(profit), 'percent': percent(profit, g['cost']),
        }
        if p.group_by == 'shipment':
            e = extras.get(key, {})
            row.update({
                'purchased_cartons': e.get('purchased_cartons', 0),
                'purchase_cost': money(e.get('purchase_cost', ZERO)),
                'remaining_cartons': e.get('remaining_cartons', 0),
                'remaining_value': money(e.get('remaining_value', ZERO)),
            })
        rows.append(row)

    columns = [col('group', GROUP_LABELS[p.group_by])]
    if p.group_by == 'shipment':
        columns += [col('purchased_cartons', 'كراتين الشحنة', 'number'),
                    col('purchase_cost', 'تكلفة الشحنة (جنيه)', 'money')]
    columns += [
        col('cartons', 'الكراتين المباعة', 'number'), col('weight_kg', 'الوزن المباع (كجم)', 'kg'),
        col('revenue', 'إجمالي البيع (جنيه)', 'money'),
        col('cost', 'تكلفة المباع (جنيه)', 'money'),
        col('profit', 'الربح (جنيه)', 'money'), col('percent', 'نسبة الربح %', 'percent'),
    ]
    if p.group_by == 'shipment':
        columns += [col('remaining_cartons', 'المتبقي (كراتين)', 'number'),
                    col('remaining_value', 'قيمة المتبقي (جنيه)', 'money')]
    sum_keys = [c['key'] for c in columns[1:] if c['key'] != 'percent']
    totals = total_of(rows, sum_keys)
    totals['percent'] = percent(totals['profit'], totals['cost'])
    return build(columns, rows, totals)

# ======================================================================
# 9) أرصدة الموردين (لحد النهاردة، مش مرتبط بالفترة)
# ======================================================================
def supplier_balances(p):
    rows = [{
        'supplier': r['name'], 'shipments': r['shipments'],
        'purchases_sar': r['purchases_sar'], 'purchases_egp': r['purchases_egp'],
        'paid_sar': r['paid_sar'], 'remaining_sar': r['remaining_sar'],
    } for r in supplier_totals() if not p.supplier or r['id'] == p.supplier]
    columns = [
        col('supplier', 'المورد'), col('shipments', 'عدد الشحنات', 'number'),
        col('purchases_sar', 'إجمالي المشتريات (ريال)', 'money'),
        col('purchases_egp', 'المشتريات (جنيه)', 'money'),
        col('paid_sar', 'المدفوع (ريال)', 'money'),
        col('remaining_sar', 'المتبقي (ريال)', 'money'),
    ]
    return build(columns, rows, total_of(
        rows, ['shipments', 'purchases_sar', 'purchases_egp', 'paid_sar', 'remaining_sar']))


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
        col('collected_egp', 'المحصّل (جنيه)', 'money'),
        col('remaining_egp', 'المتبقي على العميل (جنيه)', 'money'),
    ]
    return build(columns, rows, total_of(
        rows, ['sales_count', 'sales_egp', 'collected_egp', 'remaining_egp']))


# ======================================================================
# التسجيل والـ Views
# ======================================================================
REPORTS = {
    'stock-by-variety': ('جرد المخزون بالأصناف', 'الرصيد لكل صنف مقارنة بالحد الأدنى', stock_by_variety),
    'stock-by-batch': ('جرد المخزون بالدفعات', 'الرصيد لكل دفعة', stock_by_batch),
    'receipts': ('تقرير الوارد', 'الشحنات الواردة خلال الفترة', receipts_report),
    'issues': ('تقرير الصادر', 'المبيعات والربح خلال الفترة', issues_report),
    'supplier-deliveries': ('سجل تسليمات الموردين', 'ما استلمناه من كل مورد', supplier_deliveries),
    'supplier-balances': ('أرصدة الموردين', 'المشتريات والمدفوع والمتبقي لكل مورد', supplier_balances),
    'customer-balances': ('أرصدة العملاء', 'المبيعات والمحصّل والمتبقي لكل عميل', customer_balances),
    'movements': ('تقرير سجل الحركات', 'كل حركات المخزن', movements_report),
    'movement-statement': ('كشف الحركة', 'افتتاحي / وارد / صادر / ختامي', movement_statement),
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
        return Response({
            'date_from': p.date_from, 'date_to': p.date_to,
            'received': sums(period.filter(movement_type=T.RECEIPT)),
            'issued': sums(period.filter(movement_type=T.ISSUE), negate=True),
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



