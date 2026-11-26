from decimal import Decimal

from django.db.models import Count, DecimalField, ExpressionWrapper, F, Sum

from .models import (
    Customer, CustomerPayment, CustomerPaymentAllocation, Issue, Receipt,
    Supplier, SupplierPayment, SupplierPaymentAllocation,
)

from .money import money

ZERO = Decimal('0')


def receipt_status(total, paid):
    if paid <= 0:
        return 'unpaid'
    return 'paid' if paid >= total else 'partial'


def supplier_account(supplier):
    """كشف حساب مورد: الملخص + الشحنات + الدفعات + كشف بالرصيد الجاري"""
    receipts = list(
        Receipt.objects.filter(supplier=supplier)
        .prefetch_related('items').order_by('date', 'id'))
    paid_by_receipt = {
        r['receipt_id']: r['t']
        for r in SupplierPaymentAllocation.objects.filter(receipt__supplier=supplier)
        .values('receipt_id').annotate(t=Sum('amount')).order_by()
    }
    payments = list(
        SupplierPayment.objects.filter(supplier=supplier)
        .select_related('created_by').prefetch_related('allocations__receipt')
        .order_by('date', 'id'))

    shipments = []
    for r in receipts:
        total = r.total_cost_sar
        paid = paid_by_receipt.get(r.id, ZERO)
        shipments.append({
            'id': r.id, 'reference': r.reference, 'date': r.date,
            'total_cartons': r.total_cartons, 'total_weight_kg': r.total_weight_kg,
            'exchange_rate': r.exchange_rate, 'total_sar': money(total),
            'total_egp': r.total_cost_egp, 'paid_sar': money(paid),
            'remaining_sar': money(total - paid), 'status': receipt_status(total, paid),
        })

    payment_rows = [{
        'id': p.id, 'date': p.date, 'amount': money(p.amount), 'method': p.method,
        'method_display': p.get_method_display(), 'notes': p.notes,
        'allocations': [
            {'receipt': a.receipt_id, 'reference': a.receipt.reference, 'amount': a.amount}
            for a in p.allocations.all()],
        'allocated': money(p.allocated_amount),
        'unallocated': money(p.unallocated_amount),
        'created_by_name': p.created_by.display_name,
    } for p in payments]

    # كشف الحساب: الشحنات (مدين) والدفعات (دائن) مرتبين بالتاريخ ومعاهم الرصيد الجاري
    events = (
        [(s['date'], 0, s['id'], 'receipt', s) for s in shipments]
        + [(p['date'], 1, p['id'], 'payment', p) for p in payment_rows])
    events.sort(key=lambda e: (e[0], e[1], e[2]))
    balance, ledger = ZERO, []
    for day, _, _, kind, row in events:
        if kind == 'receipt':
            balance += row['total_sar']
            ledger.append({
                'date': day, 'type': 'receipt', 'type_display': 'شحنة',
                'reference': row['reference'],
                'description': f'شحنة {row["total_cartons"]} كرتونة',
                'debit': row['total_sar'], 'credit': ZERO, 'balance': money(balance)})
        else:
            balance -= row['amount']
            ledger.append({
                'date': day, 'type': 'payment', 'type_display': 'دفعة', 'reference': '',
                'description': (row['method_display'] + (f' - {row["notes"]}' if row['notes'] else '')),
                'debit': ZERO, 'credit': row['amount'], 'balance': money(balance)})

    purchases = sum((s['total_sar'] for s in shipments), ZERO)
    paid_total = sum((p['amount'] for p in payment_rows), ZERO)
    return {
        'supplier': {'id': supplier.id, 'name': supplier.name,
                     'phone': supplier.phone, 'is_active': supplier.is_active},
        'summary': {
            'shipments_count': len(shipments), 'payments_count': len(payment_rows),
            'total_purchases_sar': money(purchases),
            'total_purchases_egp': money(sum((s['total_egp'] for s in shipments), ZERO)),
            'total_paid_sar': money(paid_total),
            'remaining_sar': money(purchases - paid_total),
            'general_payments_sar': money(sum((p['unallocated'] for p in payment_rows), ZERO)),
        },
        'shipments': shipments, 'payments': payment_rows, 'ledger': ledger,
    }


def supplier_totals():
    """ملخص كل الموردين: الشحنات والمشتريات والمدفوع والمتبقي"""
    purchases = {}
    for r in Receipt.objects.prefetch_related('items'):
        p = purchases.setdefault(r.supplier_id, {'n': 0, 'sar': ZERO, 'egp': ZERO})
        p['n'] += 1
        p['sar'] += r.total_cost_sar
        p['egp'] += r.total_cost_egp
    paid = {
        r['supplier_id']: r['t']
        for r in SupplierPayment.objects.values('supplier_id')
        .annotate(t=Sum('amount')).order_by()
    }
    rows = []
    for s in Supplier.objects.order_by('name'):
        p = purchases.get(s.id, {})
        purchases_sar = p.get('sar') or ZERO
        paid_sar = paid.get(s.id, ZERO)
        rows.append({
            'id': s.id, 'name': s.name, 'is_active': s.is_active,
            'shipments': p.get('n') or 0,
            'purchases_sar': money(purchases_sar),
            'purchases_egp': money(p.get('egp') or ZERO),
            'paid_sar': money(paid_sar),
            'remaining_sar': money(purchases_sar - paid_sar),
        })
    return rows


def customer_account(customer):
    """كشف حساب عميل (بالجنيه): الملخص + الفواتير + التحصيلات + كشف بالرصيد الجاري"""
    issues = list(
        Issue.objects.filter(customer=customer)
        .prefetch_related('items').order_by('date', 'id'))
    paid_by_issue = {
        r['issue_id']: r['t']
        for r in CustomerPaymentAllocation.objects.filter(issue__customer=customer)
        .values('issue_id').annotate(t=Sum('amount')).order_by()
    }
    payments = list(
        CustomerPayment.objects.filter(customer=customer)
        .select_related('created_by').prefetch_related('allocations__issue')
        .order_by('date', 'id'))

    invoices = []
    for i in issues:
        total = i.total_revenue
        paid = paid_by_issue.get(i.id, ZERO)
        invoices.append({
            'id': i.id, 'reference': i.reference, 'date': i.date,
            'total_cartons': i.total_cartons, 'total_weight_kg': i.total_weight_kg,
            'total_egp': money(total), 'paid_egp': money(paid),
            'remaining_egp': money(total - paid), 'status': receipt_status(total, paid),
        })

    payment_rows = [{
        'id': p.id, 'date': p.date, 'amount': money(p.amount), 'method': p.method,
        'method_display': p.get_method_display(), 'notes': p.notes,
        'allocations': [
            {'issue': a.issue_id, 'reference': a.issue.reference, 'amount': a.amount}
            for a in p.allocations.all()],
        'allocated': money(p.allocated_amount),
        'unallocated': money(p.unallocated_amount),
        'created_by_name': p.created_by.display_name,
    } for p in payments]

    events = (
        [(v['date'], 0, v['id'], 'issue', v) for v in invoices]
        + [(p['date'], 1, p['id'], 'payment', p) for p in payment_rows])
    events.sort(key=lambda e: (e[0], e[1], e[2]))
    balance, ledger = ZERO, []
    for day, _, _, kind, row in events:
        if kind == 'issue':
            balance += row['total_egp']
            ledger.append({
                'date': day, 'type': 'issue', 'type_display': 'بيع',
                'reference': row['reference'],
                'description': f'بيع {row["total_cartons"]} كرتونة',
                'debit': row['total_egp'], 'credit': ZERO, 'balance': money(balance)})
        else:
            balance -= row['amount']
            ledger.append({
                'date': day, 'type': 'payment', 'type_display': 'تحصيل', 'reference': '',
                'description': (row['method_display'] + (f' - {row["notes"]}' if row['notes'] else '')),
                'debit': ZERO, 'credit': row['amount'], 'balance': money(balance)})

    sales = sum((v['total_egp'] for v in invoices), ZERO)
    collected = sum((p['amount'] for p in payment_rows), ZERO)
    return {
        'customer': {'id': customer.id, 'name': customer.name,
                     'phone': customer.phone, 'is_active': customer.is_active},
        'summary': {
            'sales_count': len(invoices), 'payments_count': len(payment_rows),
            'total_sales_egp': money(sales), 'total_collected_egp': money(collected),
            'remaining_egp': money(sales - collected),
            'general_payments_egp': money(sum((p['unallocated'] for p in payment_rows), ZERO)),
        },
        'invoices': invoices, 'payments': payment_rows, 'ledger': ledger,
    }


def customer_totals():
    """ملخص كل العملاء: المبيعات والمحصّل والمتبقي"""
    sales = {}
    for i in Issue.objects.prefetch_related('items'):
        s = sales.setdefault(i.customer_id, {'n': 0, 'egp': ZERO})
        s['n'] += 1
        s['egp'] += i.total_revenue
    collected = {
        r['customer_id']: r['t']
        for r in CustomerPayment.objects.values('customer_id')
        .annotate(t=Sum('amount')).order_by()
    }
    rows = []
    for c in Customer.objects.order_by('name'):
        s = sales.get(c.id, {})
        sales_egp = s.get('egp') or ZERO
        paid = collected.get(c.id, ZERO)
        rows.append({
            'id': c.id, 'name': c.name, 'is_active': c.is_active,
            'sales_count': s.get('n') or 0, 'sales_egp': money(sales_egp),
            'collected_egp': money(paid), 'remaining_egp': money(sales_egp - paid),
        })
    return rows


