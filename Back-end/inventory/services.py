from collections import defaultdict
from decimal import Decimal

from django.db import transaction
from rest_framework.exceptions import ValidationError

from django.db.models import Sum
from accounts.activity import log_activity

from .constants import CARTONS_PER_MASTER
from .models import (
    Batch, DateVariety, Issue, IssueItem, Receipt, ReceiptItem, StockMovement,
    SupplierPayment, SupplierPaymentAllocation, CustomerPayment, CustomerPaymentAllocation,
)

T = StockMovement.MovementType
FOUR_PLACES = Decimal('0.0001')


def generate_batch_code(variety, date):
    """مثال: SKRF-2611-01 (رمز الصنف - سنة وشهر الشحنة - رقم تسلسلي).
    بناخد أكبر رقم موجود + 1 (مش عدد الدفعات)، فالثغرات بعد الحذف مبتعملش تكرار"""
    prefix = f'{variety.code}-{date:%y%m}-'
    codes = Batch.objects.filter(code__startswith=prefix).values_list('code', flat=True)
    last = max((int(code[len(prefix):]) for code in codes), default=0)
    return f'{prefix}{last + 1:02d}'

# ======================================================================
# الوارد
# ======================================================================
def _clear_receipt(receipt):
    """
    بيمسح دفعات الشحنة وحركاتها (قبل التعديل أو الحذف).
    ممنوع لو اتباع من أي دفعة فيها.
    """
    batch_ids = list(
        receipt.items.exclude(batch=None).values_list('batch_id', flat=True))
    Batch.objects.select_for_update().filter(pk__in=batch_ids)  # قفل الدفعات
    list(Batch.objects.select_for_update().filter(pk__in=batch_ids))
    sold = (
        StockMovement.objects.filter(batch_id__in=batch_ids)
        .exclude(movement_type=T.RECEIPT).exists()
    )
    if sold:
        raise ValidationError('لا يمكن تعديل أو حذف هذه الشحنة لأنه تم البيع منها')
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
            cost_per_master=item['price_per_master'],
            exchange_rate=receipt.exchange_rate,   # سعر صرف الشحنة دي بالذات
            initial_masters=item['masters'],
            initial_weight_kg=item['weight_kg'],
        )
        ReceiptItem.objects.create(receipt=receipt, batch=batch, **item)
        StockMovement.objects.create(
            batch=batch, movement_type=T.RECEIPT,
            cartons=item['masters'] * CARTONS_PER_MASTER,   # وارد = موجب
            weight_kg=item['weight_kg'],
            cost_value_sar=batch.total_cost_sar,
            cost_value_egp=batch.total_cost_egp,
            reference=receipt.reference, date=receipt.date,
            created_by=receipt.created_by,
        )
    if instance is not None:
        allocs = list(receipt.payment_allocations.select_related('payment'))
        if any(a.payment.supplier_id != receipt.supplier_id for a in allocs):
            raise ValidationError(
                'لا يمكن تغيير المورد لأن على الشحنة دفعات مربوطة بالمورد الحالي')
        if sum((a.amount for a in allocs), Decimal('0')) > receipt.total_cost_sar:
            raise ValidationError(
                'إجمالي الشحنة بعد التعديل أقل من الدفعات المربوطة بها')

    log_activity(user, action, 'receipt', receipt.reference,
                 f'{verb} شحنة واردة {receipt.reference}')
    return Receipt.objects.get(pk=receipt.pk)


@transaction.atomic
def delete_receipt(user, receipt):
    if receipt.payment_allocations.exists():
        raise ValidationError(
            'لا يمكن حذف هذه الشحنة لأن عليها دفعات مربوطة. عدّل أو احذف الدفعات أولًا')
    receipt = Receipt.objects.select_for_update().get(pk=receipt.pk)
    reference = receipt.reference
    _clear_receipt(receipt)
    receipt.delete()
    log_activity(user, 'delete', 'receipt', reference, f'حذف شحنة واردة {reference}')


# ======================================================================
# الصادر
# ======================================================================
def check_stock(batch, cartons, weight_kg):
    """بيتأكد إن رصيد الدفعة (كراتين ووزن) يكفي المطلوب"""
    stock = batch.current_stock()
    if cartons > stock['cartons']:
        raise ValidationError(
            f'المطلوب من الدفعة {batch.code} هو {cartons} كرتونة، '
            f'والمتاح {stock["cartons"]} كرتونة فقط'
        )
    if weight_kg > stock['weight_kg']:
        raise ValidationError(
            f'المطلوب من الدفعة {batch.code} هو {weight_kg} كجم، '
            f'والمتاح {stock["weight_kg"]} كجم فقط'
        )


@transaction.atomic
def save_issue(user, data, instance=None):
    """
    حفظ عملية بيع (جديدة أو معدّلة) وخصم المخزن في نفس العملية.
    في التعديل: بنرجّع كمياتها القديمة الأول وبعدين نتحقق من الجديدة.
    """
    data = dict(data)
    items = data.pop('items')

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
    req_cartons = defaultdict(int)
    req_weight = defaultdict(Decimal)
    for item in items:
        req_cartons[item['batch'].pk] += item['masters'] * CARTONS_PER_MASTER + item['cartons']
        req_weight[item['batch'].pk] += item['weight_kg']

    # 2) نقفل الدفعات بترتيب ثابت (تجنب Deadlock) ونتأكد إن الرصيد يكفي
    batches = {}
    for batch_id in sorted(req_cartons):
        batch = Batch.objects.select_for_update().get(pk=batch_id)
        check_stock(batch, req_cartons[batch_id], req_weight[batch_id])
        batches[batch_id] = batch

    # 3) نسجل البنود وحركات الصادر
    for item in items:
        batch = batches[item['batch'].pk]
        obj = IssueItem.objects.create(issue=issue, **item)
        cartons = obj.total_cartons
        StockMovement.objects.create(
            batch=batch, movement_type=T.ISSUE,
            cartons=-cartons,                                   # صادر = سالب
            weight_kg=-obj.weight_kg,
            cost_value_sar=-(cartons * batch.cost_per_carton_sar).quantize(FOUR_PLACES),
            cost_value_egp=-(cartons * batch.cost_per_carton_egp).quantize(FOUR_PLACES),
            revenue_value=obj.line_revenue,                     # إيراد البيع بالجنيه
            reference=issue.reference, date=issue.date,
            created_by=issue.created_by,
        )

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
    if issue.payment_allocations.exists():
        raise ValidationError(
            'لا يمكن حذف هذه العملية لأن عليها تحصيلات مربوطة. عدّل أو احذف التحصيلات أولًا')
    reference = issue.reference
    StockMovement.objects.filter(reference=reference, movement_type=T.ISSUE).delete()
    issue.delete()   # البنود بتتمسح معاها، والكراتين بترجع للمخزن
    log_activity(user, 'delete', 'issue', reference, f'حذف عملية بيع {reference}')

# ======================================================================
# مدفوعات الموردين
# ======================================================================
@transaction.atomic
def save_supplier_payment(user, data, instance=None):
    """
    حفظ دفعة (جديدة أو معدّلة) مع توزيعها على الشحنات.
    أي خطأ في أي توزيع بيلغي الدفعة كلها.
    """
    data = dict(data)
    allocations = data.pop('allocations', [])

    if instance is None:
        payment = SupplierPayment.objects.create(created_by=user, **data)
        action, verb = 'create', 'سجّل'
    else:
        payment = SupplierPayment.objects.select_for_update().get(pk=instance.pk)
        payment.allocations.all().delete()   # بنحسب من الأول من غير توزيعها القديم
        for attr, value in data.items():
            setattr(payment, attr, value)
        payment.save()
        action, verb = 'update', 'عدّل'

    # نقفل الشحنات المذكورة عشان مفيش دفعتين يتخطوا المتبقي في نفس اللحظة
    receipt_ids = sorted(a['receipt'].pk for a in allocations)
    receipts = {
        r.pk: r for r in Receipt.objects.select_for_update().filter(pk__in=receipt_ids)}

    seen, total_allocated = set(), Decimal('0')
    for item in allocations:
        receipt = receipts[item['receipt'].pk]
        if receipt.pk in seen:
            raise ValidationError('لا يمكن تكرار نفس الشحنة في الدفعة الواحدة')
        seen.add(receipt.pk)
        if receipt.supplier_id != payment.supplier_id:
            raise ValidationError(f'الشحنة {receipt.reference} ليست لهذا المورد')

        paid_before = receipt.payment_allocations.aggregate(t=Sum('amount'))['t'] or Decimal('0')
        remaining = receipt.total_cost_sar - paid_before
        if item['amount'] > remaining:
            raise ValidationError(
                f'المبلغ المخصص للشحنة {receipt.reference} ({item["amount"]} ريال) '
                f'أكبر من المتبقي عليها ({remaining} ريال)')
        SupplierPaymentAllocation.objects.create(
            payment=payment, receipt=receipt, amount=item['amount'])
        total_allocated += item['amount']

    if total_allocated > payment.amount:
        raise ValidationError('مجموع المبالغ المخصصة للشحنات أكبر من مبلغ الدفعة')

    log_activity(user, action, 'supplier_payment', str(payment.pk),
                 f'{verb} دفعة {payment.amount} ريال للمورد {payment.supplier.name}')
    return SupplierPayment.objects.get(pk=payment.pk)


@transaction.atomic
def delete_supplier_payment(user, payment):
    payment = SupplierPayment.objects.select_for_update().get(pk=payment.pk)
    name, amount = payment.supplier.name, payment.amount
    payment.delete()   # توزيعها بيتمسح معاها، والمتبقي على الشحنات بيرجع
    log_activity(user, 'delete', 'supplier_payment', '', f'حذف دفعة {amount} ريال للمورد {name}')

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



