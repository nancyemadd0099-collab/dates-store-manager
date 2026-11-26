from decimal import Decimal

from django.conf import settings
from django.core.validators import MinValueValidator, RegexValidator
from django.db import models, transaction
from django.db.models import Sum

from .constants import CARTONS_PER_MASTER


class QualityGrade(models.TextChoices):
    UNSPECIFIED = '', 'غير محدد'
    A_PLUS = 'A+', 'A+'
    A = 'A', 'A'
    B = 'B', 'B'
    C = 'C', 'C'


class DateVariety(models.Model):
    """صنف البلح"""

    class Status(models.TextChoices):
        ACTIVE = 'active', 'نشط'
        SUSPENDED = 'suspended', 'موقوف'
        ARCHIVED = 'archived', 'مؤرشف'

    name_ar = models.CharField('الاسم بالعربي', max_length=100)
    name_en = models.CharField('الاسم بالإنجليزي', max_length=100, blank=True)
    code = models.CharField('الرمز', max_length=10, unique=True)
    quality_grade = models.CharField(
        'درجة الجودة', max_length=2,
        choices=QualityGrade.choices, blank=True, default='',
    )
    # الحد الأدنى بالكراتين: لو الرصيد نزل عنه يظهر إنذار
    min_stock = models.PositiveIntegerField('الحد الأدنى (كراتين)', default=200)
    description = models.TextField('الوصف', blank=True)
    status = models.CharField(
        'الحالة', max_length=10, choices=Status.choices, default=Status.ACTIVE,
    )
    created_at = models.DateTimeField('تاريخ الإضافة', auto_now_add=True)

    class Meta:
        ordering = ['name_ar']
        verbose_name = 'صنف'
        verbose_name_plural = 'الأصناف'

    def __str__(self):
        return f'{self.name_ar} ({self.code})'


class Supplier(models.Model):
    """المورّد (حسابه بالريال)"""

    class SupplierType(models.TextChoices):
        COMPANY = 'company', 'شركة'
        FARM = 'farm', 'مزرعة'
        INDIVIDUAL = 'individual', 'فرد'

    name = models.CharField('اسم المورد / الشركة', max_length=150)
    supplier_type = models.CharField(
        'النوع', max_length=12,
        choices=SupplierType.choices, default=SupplierType.COMPANY,
    )
    country = models.CharField('الدولة', max_length=60, default='السعودية')
    contact_person = models.CharField('اسم المسؤول', max_length=100)
    phone = models.CharField('الهاتف', max_length=30)
    email = models.EmailField('البريد الإلكتروني', blank=True)
    address = models.CharField('العنوان', max_length=255, blank=True)
    notes = models.TextField('ملاحظات', blank=True)
    is_active = models.BooleanField('نشط', default=True)
    created_at = models.DateTimeField('تاريخ الإضافة', auto_now_add=True)

    class Meta:
        ordering = ['name']
        verbose_name = 'مورد'
        verbose_name_plural = 'الموردون'

    def __str__(self):
        return self.name


class Customer(models.Model):
    """العميل / التاجر اللي بنبيع له (حسابه بالجنيه، منفصل عن الموردين)"""
    name = models.CharField('اسم العميل / التاجر', max_length=150)
    phone = models.CharField('الهاتف', max_length=30, blank=True)
    address = models.CharField('العنوان', max_length=255, blank=True)
    notes = models.TextField('ملاحظات', blank=True)
    is_active = models.BooleanField('نشط', default=True)
    created_at = models.DateTimeField('تاريخ الإضافة', auto_now_add=True)

    class Meta:
        ordering = ['name']
        verbose_name = 'عميل'
        verbose_name_plural = 'العملاء'

    def __str__(self):
        return self.name


class DocumentSequence(models.Model):
    """عدّاد الأرقام المرجعية (REC-2026-0001)، بيبدأ من جديد كل سنة"""
    prefix = models.CharField(max_length=10)
    year = models.PositiveIntegerField()
    last_number = models.PositiveIntegerField(default=0)

    class Meta:
        unique_together = ('prefix', 'year')

    @classmethod
    def next_reference(cls, prefix, year):
        with transaction.atomic():
            seq, _ = cls.objects.select_for_update().get_or_create(
                prefix=prefix, year=year,
            )
            seq.last_number += 1
            seq.save(update_fields=['last_number'])
        return f'{prefix}-{year}-{seq.last_number:04d}'


PREFIX_VALIDATOR = RegexValidator(
    r'^[A-Z0-9]{2,6}$', 'حروف إنجليزية كبيرة وأرقام فقط (من 2 إلى 6 خانات)',
)


class AppSettings(models.Model):
    """إعدادات النظام: صف واحد فقط (pk=1)"""

    class Unit(models.TextChoices):
        KG = 'kg', 'كيلوجرام (كجم)'
        TON = 'ton', 'طن'

    class DateFormat(models.TextChoices):
        GREGORIAN_AR = 'gregorian_ar', 'تقويم ميلادي (عربي)'
        GREGORIAN_EN = 'gregorian_en', 'تقويم ميلادي (إنجليزي)'

    facility_name = models.CharField('اسم المنشأة', max_length=150, default='مخزن التمور')
    logo = models.ImageField('الشعار', upload_to='logo/', blank=True, null=True)
    default_unit = models.CharField(
        'وحدة الوزن للعرض', max_length=3, choices=Unit.choices, default=Unit.KG,
    )
    date_format = models.CharField(
        'تنسيق التاريخ', max_length=12,
        choices=DateFormat.choices, default=DateFormat.GREGORIAN_AR,
    )
    receipt_prefix = models.CharField(
        'بادئة الوارد', max_length=6, default='REC', validators=[PREFIX_VALIDATOR],
    )
    issue_prefix = models.CharField(
        'بادئة الصادر', max_length=6, default='ISS', validators=[PREFIX_VALIDATOR],
    )
    default_min_stock = models.PositiveIntegerField(
        'الحد الأدنى الافتراضي (كراتين)', default=200,
    )

    class Meta:
        verbose_name = 'إعدادات النظام'
        verbose_name_plural = 'إعدادات النظام'

    def save(self, *args, **kwargs):
        self.pk = 1  # دايمًا صف واحد
        super().save(*args, **kwargs)

    @classmethod
    def load(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj

    def __str__(self):
        return self.facility_name


class Batch(models.Model):
    """دفعة: ماستر من صنف واحد جت من مورد في شحنة واحدة، بسعر وسعر صرف ثابتين"""
    code = models.CharField('رمز الدفعة', max_length=30, unique=True)
    variety = models.ForeignKey(
        DateVariety, on_delete=models.PROTECT, related_name='batches',
    )
    supplier = models.ForeignKey(
        Supplier, on_delete=models.PROTECT, related_name='batches',
    )
    receipt_date = models.DateField('تاريخ الشحنة')
    cost_per_master = models.DecimalField(
        'سعر شراء الماستر (ريال)', max_digits=14, decimal_places=4,
    )
    exchange_rate = models.DecimalField(
        'سعر صرف الريال بالجنيه', max_digits=12, decimal_places=4,
    )
    initial_masters = models.PositiveIntegerField('عدد الماستر الأولي')
    initial_weight_kg = models.DecimalField(
        'الوزن الأولي (كجم)', max_digits=12, decimal_places=2,
    )

    class Meta:
        ordering = ['receipt_date', 'id']
        verbose_name = 'دفعة'
        verbose_name_plural = 'الدفعات'

    def __str__(self):
        return self.code

    @property
    def initial_cartons(self):
        return self.initial_masters * CARTONS_PER_MASTER

    @property
    def total_cost_sar(self):
        return (self.cost_per_master * self.initial_masters).quantize(Decimal('0.01'))

    @property
    def total_cost_egp(self):
        # عدد الماستر × سعر الماستر بالريال × سعر الصرف
        return (self.total_cost_sar * self.exchange_rate).quantize(Decimal('0.01'))

    @property
    def cost_per_carton_sar(self):
        return self.cost_per_master / CARTONS_PER_MASTER

    @property
    def cost_per_carton_egp(self):
        """تكلفة الكرتونة بالجنيه: بنخصم منها وقت البيع عشان نحسب الربح"""
        return self.cost_per_master * self.exchange_rate / CARTONS_PER_MASTER

    def current_stock(self):
        """الرصيد = مجموع حركات الدفعة بالكراتين (والماستر بيتحسب منها)"""
        agg = self.movements.aggregate(
            cartons=Sum('cartons'), weight_kg=Sum('weight_kg'),
        )
        cartons = agg['cartons'] or 0
        return {
            'cartons': cartons,
            'masters': cartons // CARTONS_PER_MASTER,        # ماستر كاملة
            'loose_cartons': cartons % CARTONS_PER_MASTER,   # كراتين زيادة
            'weight_kg': agg['weight_kg'] or Decimal('0'),
        }


class Receipt(models.Model):
    """شحنة واردة من مورد (الشراء بالريال). الحفظ بيأثر على المخزن مباشرة"""
    reference = models.CharField(
        'المرجع', max_length=20, unique=True, editable=False,
    )
    date = models.DateField('تاريخ الشحنة')
    supplier = models.ForeignKey(
        Supplier, on_delete=models.PROTECT, related_name='receipts',
    )
    # بيكتبه المستخدم في كل شحنة: 1 ريال = كام جنيه
    exchange_rate = models.DecimalField(
        'سعر صرف الريال بالجنيه', max_digits=12, decimal_places=4,
        validators=[MinValueValidator(Decimal('0.0001'))],
    )
    invoice_ref = models.CharField('مرجع الفاتورة', max_length=50, blank=True)
    delivered_by = models.CharField('اسم المُسلِّم', max_length=100, blank=True)
    notes = models.TextField('ملاحظات', blank=True)
    # بيتسجل تلقائي باسم المستخدم الفاتح السيستم
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='receipts',
    )

    class Meta:
        ordering = ['-date', '-id']
        verbose_name = 'شحنة واردة'
        verbose_name_plural = 'الوارد والاستلام'

    def save(self, *args, **kwargs):
        if not self.reference:
            prefix = AppSettings.load().receipt_prefix
            self.reference = DocumentSequence.next_reference(prefix, self.date.year)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.reference

    @property
    def total_masters(self):
        return sum((i.masters for i in self.items.all()), 0)

    @property
    def total_cartons(self):
        return self.total_masters * CARTONS_PER_MASTER  # أوتوماتيك

    @property
    def total_weight_kg(self):
        return sum((i.weight_kg for i in self.items.all()), Decimal('0'))

    @property
    def total_cost_sar(self):
        return sum((i.line_cost_sar for i in self.items.all()), Decimal('0'))

    @property
    def total_cost_egp(self):
        return (self.total_cost_sar * self.exchange_rate).quantize(Decimal('0.01'))


class ReceiptItem(models.Model):
    """بند في الشحنة: صنف + عدد ماستر + الوزن الإجمالي + سعر الماستر (ريال)"""
    receipt = models.ForeignKey(
        Receipt, on_delete=models.CASCADE, related_name='items',
    )
    variety = models.ForeignKey(DateVariety, on_delete=models.PROTECT)
    masters = models.PositiveIntegerField(
        'عدد الماستر', validators=[MinValueValidator(1)],
    )
    weight_kg = models.DecimalField(
        'الوزن الإجمالي (كجم)', max_digits=12, decimal_places=2,
        validators=[MinValueValidator(Decimal('0.01'))],
    )
    price_per_master = models.DecimalField(
        'سعر الماستر (ريال)', max_digits=14, decimal_places=2,
        validators=[MinValueValidator(Decimal('0'))],
    )
    # بتتربط تلقائيًا لما الشحنة تتحفظ
    batch = models.OneToOneField(
        Batch, on_delete=models.PROTECT, null=True, blank=True,
        related_name='receipt_item',
    )

    def __str__(self):
        return f'{self.receipt.reference} / {self.variety.code}'

    @property
    def cartons(self):
        return self.masters * CARTONS_PER_MASTER

    @property
    def line_cost_sar(self):
        return (Decimal(self.masters) * self.price_per_master).quantize(Decimal('0.01'))

    @property
    def line_cost_egp(self):
        return (self.line_cost_sar * self.receipt.exchange_rate).quantize(Decimal('0.01'))


class StockMovement(models.Model):
    """
    دفتر حركات المخزن. الكراتين والقيم بالإشارة: وارد (+) وصادر (−).
    الرصيد دايمًا = مجموع الكراتين، والماستر بيتحسب منها (كل 4 كراتين = ماستر).
    """

    class MovementType(models.TextChoices):
        RECEIPT = 'receipt', 'وارد'
        ISSUE = 'issue', 'صادر'

    batch = models.ForeignKey(
        Batch, on_delete=models.PROTECT, related_name='movements',
    )
    movement_type = models.CharField(max_length=12, choices=MovementType.choices)
    cartons = models.IntegerField('الكراتين (بالإشارة)')
    weight_kg = models.DecimalField('الوزن كجم (بالإشارة)', max_digits=12, decimal_places=2)
    # قيمة الحركة بتكلفة الدفعة بالريال وبالجنيه (بسعر صرف الشحنة)، بالإشارة
    cost_value_sar = models.DecimalField(max_digits=18, decimal_places=4)
    cost_value_egp = models.DecimalField(max_digits=18, decimal_places=4)
    # للصادر فقط: إيراد البيع بالجنيه
    revenue_value = models.DecimalField(
        max_digits=18, decimal_places=4, null=True, blank=True,
    )
    reference = models.CharField('المرجع', max_length=20)
    date = models.DateField()
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT,
        related_name='stock_movements',
    )

    class Meta:
        ordering = ['-date', '-id']
        verbose_name = 'حركة مخزن'
        verbose_name_plural = 'حركات المخزن'
        indexes = [models.Index(fields=['batch', 'movement_type'])]

    def __str__(self):
        return f'{self.reference} ({self.cartons} كرتونة)'


class Issue(models.Model):
    """عملية بيع لعميل (البيع بالجنيه). الحفظ بيخصم من المخزن مباشرة"""
    reference = models.CharField(
        'المرجع', max_length=20, unique=True, editable=False,
    )
    date = models.DateField('تاريخ البيع')
    customer = models.ForeignKey(
        Customer, on_delete=models.PROTECT, related_name='issues',
    )
    notes = models.TextField('ملاحظات', blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='issues',
    )

    class Meta:
        ordering = ['-date', '-id']
        verbose_name = 'عملية بيع'
        verbose_name_plural = 'الصادر'

    def save(self, *args, **kwargs):
        if not self.reference:
            prefix = AppSettings.load().issue_prefix
            self.reference = DocumentSequence.next_reference(prefix, self.date.year)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.reference

    @property
    def total_masters(self):
        """الماستر اللي اتكتب في خانة الماستر"""
        return sum((i.masters for i in self.items.all()), 0)

    @property
    def loose_cartons(self):
        """الكراتين اللي اتكتبت في خانة الكراتين"""
        return sum((i.cartons for i in self.items.all()), 0)

    @property
    def total_cartons(self):
        """الإجمالي = (الماستر × 4) + الكراتين"""
        return sum((i.total_cartons for i in self.items.all()), 0)

    @property
    def total_weight_kg(self):
        return sum((i.weight_kg for i in self.items.all()), Decimal('0'))

    @property
    def total_revenue(self):
        """إجمالي البيع بالجنيه"""
        return sum((i.line_revenue for i in self.items.all()), Decimal('0'))


class IssueItem(models.Model):
    """بند بيع: دفعة + ماستر + كراتين (مستقلين) + الوزن + سعر بيع الماستر (جنيه)"""
    issue = models.ForeignKey(
        Issue, on_delete=models.CASCADE, related_name='items',
    )
    batch = models.ForeignKey(
        Batch, on_delete=models.PROTECT, related_name='issue_items',
    )
    masters = models.PositiveIntegerField('عدد الماستر المباعة', default=0)
    cartons = models.PositiveIntegerField('عدد الكراتين المباعة', default=0)
    weight_kg = models.DecimalField(
        'الوزن (كجم)', max_digits=12, decimal_places=2,
        validators=[MinValueValidator(Decimal('0.01'))],
    )
    price_per_master = models.DecimalField(
        'سعر بيع الماستر (جنيه)', max_digits=14, decimal_places=2,
        validators=[MinValueValidator(Decimal('0'))],
    )
    note = models.CharField('ملاحظة', max_length=100, blank=True)

    def __str__(self):
        return f'{self.issue.reference} / {self.batch.code}'

    @property
    def total_cartons(self):
        """(عدد الماسترات × 4) + عدد الكراتين. مثال: 2 ماستر و3 كراتين = 11"""
        return self.masters * CARTONS_PER_MASTER + self.cartons

    @property
    def line_revenue(self):
        """الإيراد = إجمالي الكراتين ÷ 4 × سعر الماستر"""
        return (
            Decimal(self.total_cartons) / CARTONS_PER_MASTER * self.price_per_master
        ).quantize(Decimal('0.01'))

    @property
    def line_cost_egp(self):
        """التكلفة بالجنيه (بسعر صرف شحنة الدفعة) = إجمالي الكراتين × تكلفة الكرتونة"""
        return (self.total_cartons * self.batch.cost_per_carton_egp).quantize(
            Decimal('0.01'))

class PaymentMethod(models.TextChoices):
    """طرق الدفع (هنزودها في الآخر لو العميل طلب)"""
    CASH = 'cash', 'نقدي'
    BANK_TRANSFER = 'bank_transfer', 'تحويل بنكي'
    CHEQUE = 'cheque', 'شيك'
    OTHER = 'other', 'أخرى'


class SupplierPayment(models.Model):
    """دفعة للمورد (بالريال). ممكن تتوزع على شحنات، واللي مش متوزع دفعة عامة"""
    supplier = models.ForeignKey(
        Supplier, on_delete=models.PROTECT, related_name='payments',
    )
    date = models.DateField('تاريخ الدفع')
    amount = models.DecimalField(
        'المبلغ (ريال)', max_digits=14, decimal_places=2,
        validators=[MinValueValidator(Decimal('0.01'))],
    )
    method = models.CharField(
        'طريقة الدفع', max_length=20,
        choices=PaymentMethod.choices, default=PaymentMethod.CASH,
    )
    notes = models.TextField('ملاحظات', blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT,
        related_name='supplier_payments',
    )

    class Meta:
        ordering = ['-date', '-id']
        verbose_name = 'دفعة مورد'
        verbose_name_plural = 'مدفوعات الموردين'

    def __str__(self):
        return f'{self.supplier} - {self.amount}'

    @property
    def allocated_amount(self):
        """الجزء المتوزع على شحنات"""
        return sum((a.amount for a in self.allocations.all()), Decimal('0'))

    @property
    def unallocated_amount(self):
        """الجزء العام على الحساب (مش مربوط بشحنة)"""
        return self.amount - self.allocated_amount


class SupplierPaymentAllocation(models.Model):
    """توزيع جزء من دفعة على شحنة معينة"""
    payment = models.ForeignKey(
        SupplierPayment, on_delete=models.CASCADE, related_name='allocations',
    )
    receipt = models.ForeignKey(
        Receipt, on_delete=models.PROTECT, related_name='payment_allocations',
    )
    amount = models.DecimalField(
        'المبلغ المخصص (ريال)', max_digits=14, decimal_places=2,
        validators=[MinValueValidator(Decimal('0.01'))],
    )

    class Meta:
        unique_together = ('payment', 'receipt')

    def __str__(self):
        return f'{self.receipt.reference}: {self.amount}'

class CustomerPayment(models.Model):
    """تحصيل من عميل (بالجنيه). ممكن يتوزع على فواتير بيع، واللي مش متوزع تحصيل عام"""
    customer = models.ForeignKey(
        Customer, on_delete=models.PROTECT, related_name='payments',
    )
    date = models.DateField('تاريخ التحصيل')
    amount = models.DecimalField(
        'المبلغ (جنيه)', max_digits=14, decimal_places=2,
        validators=[MinValueValidator(Decimal('0.01'))],
    )
    method = models.CharField(
        'طريقة الدفع', max_length=20,
        choices=PaymentMethod.choices, default=PaymentMethod.CASH,
    )
    notes = models.TextField('ملاحظات', blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT,
        related_name='customer_payments',
    )

    class Meta:
        ordering = ['-date', '-id']
        verbose_name = 'تحصيل عميل'
        verbose_name_plural = 'تحصيلات العملاء'

    def __str__(self):
        return f'{self.customer} - {self.amount}'

    @property
    def allocated_amount(self):
        return sum((a.amount for a in self.allocations.all()), Decimal('0'))

    @property
    def unallocated_amount(self):
        return self.amount - self.allocated_amount


class CustomerPaymentAllocation(models.Model):
    """توزيع جزء من تحصيل على فاتورة بيع معينة"""
    payment = models.ForeignKey(
        CustomerPayment, on_delete=models.CASCADE, related_name='allocations',
    )
    issue = models.ForeignKey(
        Issue, on_delete=models.PROTECT, related_name='payment_allocations',
    )
    amount = models.DecimalField(
        'المبلغ المخصص (جنيه)', max_digits=14, decimal_places=2,
        validators=[MinValueValidator(Decimal('0.01'))],
    )

    class Meta:
        unique_together = ('payment', 'issue')

    def __str__(self):
        return f'{self.issue.reference}: {self.amount}'


