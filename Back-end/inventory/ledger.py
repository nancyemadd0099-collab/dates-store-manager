from decimal import Decimal

from django.db.models import Sum

from .models import Customer, CustomerPayment, CustomerPaymentAllocation, Issue
from .money import money

ZERO = Decimal('0')


def invoice_status(total, paid):
    if paid <= 0:
        return 'unpaid'
    return 'paid' if paid >= total else 'partial'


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
            'total_big_cartons': i.total_big_cartons,
            'total_small_cartons': i.total_small_cartons,
            'total_egp': money(total), 'paid_egp': money(paid),
            'remaining_egp': money(total - paid), 'status': invoice_status(total, paid),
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
                'description': (f'بيع {row["total_big_cartons"]} كرتونة (3.5 كجم) '
                                f'و{row["total_small_cartons"]} كرتونة (1 كجم)'),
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
