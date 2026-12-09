from collections import defaultdict
from decimal import Decimal

from django.db import transaction
from django.db.models import ProtectedError, Sum
from rest_framework.exceptions import ValidationError

from accounts.activity import log_activity

from .constants import CARTONS_PER_MASTER
from .models import (
    Batch, Conversion, Customer, CustomerPayment, CustomerPaymentAllocation,
    DateVariety, Issue, IssueItem, PaymentMethod, Receipt, ReceiptItem,
    StockMovement, Supplier,
)

T = StockMovement.MovementType
TWO_PLACES = Decimal('0.01')


def generate_batch_code(variety, date):
    """مثال: SKRF-2611-01 (رمز الصنف - سنة وشهر الشحنة - رقم تسلسلي).
    بناخد أكبر رقم موجود + 1 (مش عدد الدفعات)، فالثغرات بعد الحذف مبتعملش تكرار"""
    prefix = f'{variety.code}-{date:%y%m}-'
    codes = Batch.objects.filter(code__startswith=prefix).values_list('code', flat=True)
    last = max((int(code[len(prefix):]) for code in codes), default=0)
    return f'{prefix}{last + 1:02d}'


# ======================================================================
# أدوات مشتركة للمخزن
# ======================================================================
def check_stock(batch, big, small):
    """بيتأكد إن رصيد الدفعة من كل نوع كرتونة يكفي المطلوب"""
    stock = batch.current_stock()
    if big > stock['cartons_big']:
        raise ValidationError(
            f'المطلوب من الدفعة {batch.code} هو {big} كرتونة (3.5 كجم)، '
            f'والمتاح {stock["cartons_big"]} فقط')
    if small > stock['cartons_small']:
        raise ValidationError(
            f'المطلوب من الدفعة {batch.code} هو {small} كرتونة (1 كجم)، '
            f'والمتاح {stock["cartons_small"]} فقط')


def ensure_not_negative(batch_ids):
    """بعد أي تعديل أو حذف: رصيد الدفعة (بأي نوع) ميبقاش بالسالب"""
    for batch in Batch.objects.filter(pk__in=set(batch_ids)):
        stock = batch.current_stock()
        if stock['cartons_big'] < 0 or stock['cartons_small'] < 0:
            raise ValidationError(
                f'هذا الإجراء هيخلي رصيد الدفعة {batch.code} بالسالب '
                '(في كراتين منها اتباعت أو اتحولت)')


def lock_batches(batch_ids):
    """قفل الدفعات بترتيب ثابت (تجنب Deadlock لو اتنين شغالين في نفس اللحظة)"""
    return {
        b.pk: b for b in
        Batch.objects.select_for_update().filter(pk__in=set(batch_ids)).order_by('pk')
    }


# ======================================================================
# الموردون والعملاء (الحذف النهائي لو مفيش أي تعامل معاهم)
# ======================================================================
@transaction.atomic
def delete_supplier(user, supplier):
    name = supplier.name
    try:
        supplier.delete()
    except ProtectedError:
        raise ValidationError(
            'لا يمكن حذف هذا المورّد لأنه مسجّل عليه شحنات. اجعله غير نشط بدلًا من الحذف')
    log_activity(user, 'delete', 'supplier', '', f'حذف المورّد {name}')


@transaction.atomic
def delete_customer(user, customer):
    name = customer.name
    try:
        customer.delete()
    except ProtectedError:
        raise ValidationError(
            'لا يمكن حذف هذا العميل لأنه مسجّل عليه مبيعات أو تحصيلات. اجعله غير نشط بدلًا من الحذف')
    log_activity(user, 'delete', 'customer', '', f'حذف العميل {name}')


# ======================================================================
# الوارد
# ======================================================================
def _clear_receipt(receipt):
    """
    بيمسح دفعات الشحنة وحركاتها (قبل التعديل أو الحذف).
    ممنوع لو اتباع أو اتحوّل من أي دفعة فيها.
    """
    batch_ids = list(
        receipt.items.exclude(batch=None).values_list('batch_id', flat=True))
    lock_batches(batch_ids)
    touched = (
        StockMovement.objects.filter(batch_id__in=batch_ids)
        .exclude(movement_type=T.RECEIPT).exists()
    )
    if touched:
        raise ValidationError(
            'لا يمكن تعديل أو حذف هذه الشحنة لأنه تم البيع أو التحويل منها')
    StockMovement.objects.filter(batch_id__in=batch_ids).delete()
    receipt.items.all().delete()
    Batch.objects.filter(pk__in=batch_ids).delete()


@transaction.atomic
def save_receipt(user, data, instance=None):
    """حفظ شحنة (جديدة أو معدّلة) وتحديث المخزن في نفس العملية"""
    data = dict(data)
    items = data.pop('items')

    if instance is None:
        receipt = Receipt.objects.create(created_by=user, **data)
        action, verb = 'create', 'سجّل'
    else:
        receipt = Receipt.objects.select_for_update().get(pk=instance.pk)
        _clear_receipt(receipt)
        for attr, value in data.items():
            setattr(receipt, attr, value)
        receipt.save()
        action, verb = 'update', 'عدّل'

    for item in items:
        # قفل صف الصنف عشان رمز الدفعة ميتكررش لو اتنين سجلوا في نفس اللحظة
        DateVariety.objects.select_for_update().get(pk=item['variety'].pk)
        batch = Batch.objects.create(
            code=generate_batch_code(item['variety'], receipt.date),
            variety=item['variety'],
            supplier=receipt.supplier,
            receipt_date=receipt.date,
            total_cost_sar=item['total_price_sar'],
            exchange_rate=receipt.exchange_rate,   # سعر صرف الشحنة دي بالذات
            initial_masters=item['masters'],
        )
        ReceiptItem.objects.create(receipt=receipt, batch=batch, **item)
        StockMovement.objects.create(
            batch=batch, movement_type=T.RECEIPT,
            cartons_big=item['masters'] * CARTONS_PER_MASTER,   # وارد = موجب
            cartons_small=0,
            cost_value_egp=batch.total_cost_egp,
            reference=receipt.reference, date=receipt.date,
            created_by=receipt.created_by,
        )

    log_activity(user, action, 'receipt', receipt.reference,
                 f'{verb} شحنة واردة {receipt.reference}')
    return Receipt.objects.get(pk=receipt.pk)


@transaction.atomic
def delete_receipt(user, receipt):
    receipt = Receipt.objects.select_for_update().get(pk=receipt.pk)
    reference = receipt.reference
    _clear_receipt(receipt)
    receipt.delete()
    log_activity(user, 'delete', 'receipt', reference, f'حذف شحنة واردة {reference}')


# ======================================================================
# التحويل (كراتين 3.5 كجم ← كراتين 1 كجم)
# ======================================================================
@transaction.atomic
def save_conversion(user, data, instance=None):
    """
    حفظ تحويل (جديد أو معدّل). بيخصم كراتين 3.5 كجم ويزود كراتين 1 كجم
    على نفس الدفعة. عدد الكراتين الناتجة بيتحسب تلقائي جوه الموديل.
    """
    data = dict(data)
    ids = set()
    if 'batch' in data:
        ids.add(data['batch'].pk)
    if instance is not None:
        ids.add(instance.batch_id)
    lock_batches(ids)

    if instance is None:
        conversion = Conversion.objects.create(created_by=user, **data)
        action, verb = 'create', 'سجّل'
    else:
        conversion = Conversion.objects.select_for_update().get(pk=instance.pk)
        StockMovement.objects.filter(
            reference=conversion.reference, movement_type=T.CONVERSION).delete()
        for attr, value in data.items():
            setattr(conversion, attr, value)
        conversion.save()
        action, verb = 'update', 'عدّل'

    batch = Batch.objects.get(pk=conversion.batch_id)
    check_stock(batch, conversion.big_cartons, 0)   # لازم يكون عندي كراتين كبيرة تكفي
    StockMovement.objects.create(
        batch=batch, movement_type=T.CONVERSION,
        cartons_big=-conversion.big_cartons,         # بتنقص
        cartons_small=conversion.small_cartons,      # وبتزيد
        cost_value_egp=Decimal('0'),                 # التكلفة بتنتقل، مش بتتغير
        reference=conversion.reference, date=conversion.date,
        created_by=conversion.created_by,
    )
    # لو اتعدّل ونقل لدفعة تانية: الدفعة القديمة ممكن يبقى كراتينها الصغيرة اتباعت
    ensure_not_negative(ids | {conversion.batch_id})

    log_activity(user, action, 'conversion', conversion.reference,
                 f'{verb} تحويل كراتين {conversion.reference}')
    return Conversion.objects.get(pk=conversion.pk)


@transaction.atomic
def delete_conversion(user, conversion):
    conversion = Conversion.objects.select_for_update().get(pk=conversion.pk)
    lock_batches([conversion.batch_id])
    reference, batch_id = conversion.reference, conversion.batch_id
    StockMovement.objects.filter(
        reference=reference, movement_type=T.CONVERSION).delete()
    conversion.delete()
    ensure_not_negative([batch_id])   # لو الكراتين الصغيرة اتباعت: الحذف مرفوض
    log_activity(user, 'delete', 'conversion', reference, f'حذف تحويل كراتين {reference}')


# ======================================================================
# الصادر
# ======================================================================
def _sync_sale_payment(user, issue, paid):
    """
    التحصيل التلقائي المربوط بعملية البيع (المبلغ المدفوع وقت البيع).
    paid=None ← سيبه زي ما هو (في التعديل لما المدفوع ما يتبعتش).
    paid=0 ← يتمسح التحصيل التلقائي لو موجود.
    """
    sale = CustomerPayment.objects.select_for_update().filter(source_issue=issue).first()
    if paid is None:
        paid = sale.amount if sale else Decimal('0')
    if paid > issue.total_revenue:
        raise ValidationError('المبلغ المدفوع أكبر من السعر النهائي للعملية')

    if paid <= 0:
        if sale:
            sale.delete()   # توزيعه بيتمسح معاه
        return

    if sale is None:
        sale = CustomerPayment.objects.create(
            customer=issue.customer, date=issue.date, amount=paid,
            method=PaymentMethod.CASH, notes=f'مدفوع وقت البيع {issue.reference}',
            created_by=user, source_issue=issue,
        )
    else:
        sale.customer = issue.customer
        sale.date = issue.date
        sale.amount = paid
        sale.save()
        sale.allocations.all().delete()
    CustomerPaymentAllocation.objects.create(payment=sale, issue=issue, amount=paid)


@transaction.atomic
def save_issue(user, data, instance=None):
    """
    حفظ عملية بيع (جديدة أو معدّلة) وخصم المخزن في نفس العملية.
    في التعديل: بنرجّع كمياتها القديمة الأول وبعدين نتحقق من الجديدة.
    """
    data = dict(data)
    items = data.pop('items')
    paid = data.pop('paid_amount', None)   # المدفوع وقت البيع (اختياري)

    if instance is None:
        issue = Issue.objects.create(created_by=user, **data)
        action, verb = 'create', 'سجّل'
    else:
        issue = Issue.objects.select_for_update().get(pk=instance.pk)
        StockMovement.objects.filter(
            reference=issue.reference, movement_type=T.ISSUE).delete()
        issue.items.all().delete()
        for attr, value in data.items():
            setattr(issue, attr, value)
        issue.save()
        action, verb = 'update', 'عدّل'

    # 1) نجمع المطلوب من كل دفعة (نفس الدفعة ممكن تتكرر في أكتر من بند)
    req_big, req_small = defaultdict(int), defaultdict(int)
    for item in items:
        req_big[item['batch'].pk] += item['big_cartons']
        req_small[item['batch'].pk] += item['small_cartons']

    # 2) نقفل الدفعات ونتأكد إن الرصيد يكفي (لكل نوع كرتونة)
    batches = lock_batches(req_big)
    for batch_id, batch in batches.items():
        check_stock(batch, req_big[batch_id], req_small[batch_id])
    unit_costs = {
        bid: (b.big_unit_cost_egp, b.small_unit_cost_egp()) for bid, b in batches.items()}

    # 3) نسجل البنود وحركات الصادر (والتكلفة بتتخزن وقت البيع)
    for item in items:
        batch = batches[item['batch'].pk]
        big_cost, small_cost = unit_costs[batch.pk]
        cost = (item['big_cartons'] * big_cost
                + item['small_cartons'] * small_cost).quantize(TWO_PLACES)
        obj = IssueItem.objects.create(issue=issue, cost_egp=cost, **item)
        StockMovement.objects.create(
            batch=batch, movement_type=T.ISSUE,
            cartons_big=-obj.big_cartons,                # صادر = سالب
            cartons_small=-obj.small_cartons,
            cost_value_egp=-cost,
            revenue_value=obj.line_revenue,              # إيراد البيع بالجنيه
            reference=issue.reference, date=issue.date,
            created_by=issue.created_by,
        )

    # 4) المدفوع وقت البيع ← تحصيل تلقائي مربوط بالعملية (بيظهر في تحصيلات العملاء)
    _sync_sale_payment(user, issue, paid)

    if instance is not None:
        allocs = list(issue.payment_allocations.select_related('payment'))
        if any(a.payment.customer_id != issue.customer_id for a in allocs):
            raise ValidationError(
                'لا يمكن تغيير العميل لأن على العملية تحصيلات مربوطة بالعميل الحالي')
        if sum((a.amount for a in allocs), Decimal('0')) > issue.total_revenue:
            raise ValidationError(
                'إجمالي العملية بعد التعديل أقل من التحصيلات المربوطة بها')

    log_activity(user, action, 'issue', issue.reference,
                 f'{verb} عملية بيع {issue.reference}')
    return Issue.objects.get(pk=issue.pk)


@transaction.atomic
def delete_issue(user, issue):
    issue = Issue.objects.select_for_update().get(pk=issue.pk)
    # التحصيل التلقائي (المدفوع وقت البيع) بيتمسح مع العملية. أي تحصيلات تانية بتمنع الحذف
    others = issue.payment_allocations.exclude(payment__source_issue=issue)
    if others.exists():
        raise ValidationError(
            'لا يمكن حذف هذه العملية لأن عليها تحصيلات مربوطة. عدّل أو احذف التحصيلات أولًا')
    reference = issue.reference
    StockMovement.objects.filter(reference=reference, movement_type=T.ISSUE).delete()
    CustomerPayment.objects.filter(source_issue=issue).delete()
    issue.delete()   # البنود بتتمسح معاها، والكراتين بترجع للمخزن
    log_activity(user, 'delete', 'issue', reference, f'حذف عملية بيع {reference}')


# ======================================================================
# تحصيلات العملاء
# ======================================================================
@transaction.atomic
def save_customer_payment(user, data, instance=None):
    """حفظ تحصيل (جديد أو معدّل) مع توزيعه على الفواتير. أي خطأ بيلغي الكل"""
    data = dict(data)
    allocations = data.pop('allocations', [])

    if instance is None:
        payment = CustomerPayment.objects.create(created_by=user, **data)
        action, verb = 'create', 'سجّل'
    else:
        payment = CustomerPayment.objects.select_for_update().get(pk=instance.pk)
        payment.allocations.all().delete()
        for attr, value in data.items():
            setattr(payment, attr, value)
        payment.save()
        action, verb = 'update', 'عدّل'

    issue_ids = sorted(a['issue'].pk for a in allocations)
    issues = {i.pk: i for i in Issue.objects.select_for_update().filter(pk__in=issue_ids)}

    seen, total_allocated = set(), Decimal('0')
    for item in allocations:
        issue = issues[item['issue'].pk]
        if issue.pk in seen:
            raise ValidationError('لا يمكن تكرار نفس العملية في التحصيل الواحد')
        seen.add(issue.pk)
        if issue.customer_id != payment.customer_id:
            raise ValidationError(f'العملية {issue.reference} ليست لهذا العميل')

        paid_before = issue.payment_allocations.aggregate(t=Sum('amount'))['t'] or Decimal('0')
        remaining = issue.total_revenue - paid_before
        if item['amount'] > remaining:
            raise ValidationError(
                f'المبلغ المخصص للعملية {issue.reference} ({item["amount"]} جنيه) '
                f'أكبر من المتبقي عليها ({remaining} جنيه)')
        CustomerPaymentAllocation.objects.create(
            payment=payment, issue=issue, amount=item['amount'])
        total_allocated += item['amount']

    if total_allocated > payment.amount:
        raise ValidationError('مجموع المبالغ المخصصة للفواتير أكبر من مبلغ التحصيل')

    log_activity(user, action, 'customer_payment', str(payment.pk),
                 f'{verb} تحصيل {payment.amount} جنيه من العميل {payment.customer.name}')
    return CustomerPayment.objects.get(pk=payment.pk)


@transaction.atomic
def delete_customer_payment(user, payment):
    payment = CustomerPayment.objects.select_for_update().get(pk=payment.pk)
    name, amount = payment.customer.name, payment.amount
    payment.delete()   # توزيعه بيتمسح معاه، والمتبقي على الفواتير بيرجع
    log_activity(user, 'delete', 'customer_payment', '',
                 f'حذف تحصيل {amount} جنيه من العميل {name}')
