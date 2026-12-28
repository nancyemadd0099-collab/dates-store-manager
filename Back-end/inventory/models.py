from decimal import Decimal

from django.conf import settings
from django.core.validators import MinValueValidator, RegexValidator
from django.db import models, transaction
from django.db.models import Sum

from .constants import (
    BIG_CARTON_KG, CARTONS_PER_MASTER, small_cartons_from_big, CONVERSION_PREFIX,
)

TWO_PLACES = Decimal('0.01')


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
    # الحد الأدنى بعدد كراتين 3.5 كجم: لو الرصيد نزل عنه يظهر إنذار
    min_stock = models.PositiveIntegerField('الحد الأدنى (كراتين 3.5 كجم)', default=200)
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
    """العميل / التاجر اللي بنبيع له (حسابه بالجنيه)"""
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

    facility_name = models.CharField('اسم المنشأة', max_length=150, default='الشافعى للتمور')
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
        'الحد الأدنى الافتراضي (كراتين 3.5 كجم)', default=200,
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
    """
    دفعة: صنف واحد جه من مورد في شحنة واحدة، بسعر وسعر صرف ثابتين.
    لكل دفعة رصيدين: كراتين 3.5 كجم (من الوارد) وكراتين 1 كجم (من التحويل).
    """
    code = models.CharField('رمز الدفعة', max_length=30, unique=True)
    variety = models.ForeignKey(
        DateVariety, on_delete=models.PROTECT, related_name='batches',
    )
    supplier = models.ForeignKey(
        Supplier, on_delete=models.PROTECT, related_name='batches',
    )
    receipt_date = models.DateField('تاريخ الشحنة')
    total_cost_sar = models.DecimalField(
        'إجمالي سعر الدفعة (ريال)', max_digits=14, decimal_places=2,
    )
    exchange_rate = models.DecimalField(
        'سعر صرف الريال بالجنيه', max_digits=12, decimal_places=4,
    )
    initial_masters = models.PositiveIntegerField('عدد الماستر الأولي')
    # نصيب الدفعة من تكلفة تخزين الثلاجة للشحنة (جنيه). بيدخل في تكلفة الدفعة
    fridge_cost_egp = models.DecimalField(
        'نصيب الدفعة من تكلفة الثلاجة (جنيه)', max_digits=14, decimal_places=2, default=0,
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
    def initial_weight_kg(self):
        """الوزن الأولي = الكراتين × 3.5 (للعرض فقط، مش بيدخل في الرصيد)"""
        return self.initial_cartons * BIG_CARTON_KG

    @property
    def total_cost_egp(self):
        """إجمالي الدفعة بالجنيه = (السعر بالريال × سعر الصرف) + نصيبها من الثلاجة"""
        return ((self.total_cost_sar * self.exchange_rate) + self.fridge_cost_egp).quantize(TWO_PLACES)

    @property
    def big_unit_cost_egp(self):
        """تكلفة كرتونة 3.5 كجم بالجنيه (من غير تقريب عشان المجموع يطلع مظبوط)"""
        return self.total_cost_egp / self.initial_cartons

    def small_unit_cost_egp(self):
        """
        تكلفة كرتونة 1 كجم = تكلفة الكراتين اللي اتفتحت ÷ عدد الكراتين الناتجة
        (متوسط كل التحويلات اللي حصلت على الدفعة). صفر لو مفيش تحويل.
        """
        agg = self.conversions.aggregate(big=Sum('big_cartons'), small=Sum('small_cartons'))
        if not agg['small']:
            return Decimal('0')
        return agg['big'] * self.big_unit_cost_egp / agg['small']

    def current_stock(self):
        """الرصيد = مجموع حركات الدفعة، لكل نوع كرتونة لوحده"""
        agg = self.movements.aggregate(big=Sum('cartons_big'), small=Sum('cartons_small'))
        return {
            'cartons_big': agg['big'] or 0,      # كراتين 3.5 كجم
            'cartons_small': agg['small'] or 0,  # كراتين 1 كجم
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
    # تكلفة تخزين الشحنة في الثلاجة (بالجنيه) بيدفعها صاحب المخزن، وبتتخصم من الأرباح
    fridge_cost_egp = models.DecimalField(
        'تكلفة الثلاجة (جنيه)', max_digits=14, decimal_places=2, default=0,
        validators=[MinValueValidator(Decimal('0'))],
    )
    delivered_by = models.CharField('اسم المُسلِّم', max_length=100, blank=True)
    notes = models.TextField('ملاحظات', blank=True)
    # بيتسجل تلقائي باسم المستخدم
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
        return self.total_masters * CARTONS_PER_MASTER

    @property
    def total_weight_kg(self):
        return sum((i.weight_kg for i in self.items.all()), Decimal('0'))

    @property
    def total_cost_sar(self):
        return sum((i.total_price_sar for i in self.items.all()), Decimal('0'))

    @property
    def total_cost_egp(self):
        """تكلفة الشراء بالجنيه (من غير الثلاجة)"""
        return (self.total_cost_sar * self.exchange_rate).quantize(TWO_PLACES)

    @property
    def total_cost_with_fridge_egp(self):
        return (self.total_cost_egp + self.fridge_cost_egp).quantize(TWO_PLACES)


class ReceiptItem(models.Model):
    """بند في الشحنة: صنف + عدد ماستر + السعر الكلي للبند بالريال"""
    receipt = models.ForeignKey(
        Receipt, on_delete=models.CASCADE, related_name='items',
    )
    variety = models.ForeignKey(DateVariety, on_delete=models.PROTECT)
    masters = models.PositiveIntegerField(
        'عدد الماستر', validators=[MinValueValidator(1)],
    )
    total_price_sar = models.DecimalField(
        'السعر الكلي (ريال)', max_digits=14, decimal_places=2,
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
    def weight_kg(self):
        """الوزن الكلي = الكراتين × 3.5 (تلقائي، مبيتكتبش)"""
        return self.cartons * BIG_CARTON_KG

    @property
    def line_cost_sar(self):
        return self.total_price_sar

    @property
    def line_cost_egp(self):
        return (self.total_price_sar * self.receipt.exchange_rate).quantize(TWO_PLACES)


class StockMovement(models.Model):
    """
    دفتر حركات المخزن. الكميات بالإشارة: زيادة (+) ونقص (−).
    - وارد: كراتين 3.5 كجم (+)
    - تحويل: كراتين 3.5 كجم (−) وكراتين 1 كجم (+) في نفس الحركة
    - صادر: كراتين 3.5 كجم (−) و/أو كراتين 1 كجم (−)
    """

    class MovementType(models.TextChoices):
        RECEIPT = 'receipt', 'وارد'
        ISSUE = 'issue', 'صادر'
        CONVERSION = 'conversion', 'تحويل'

    batch = models.ForeignKey(
        Batch, on_delete=models.PROTECT, related_name='movements',
    )
    movement_type = models.CharField(max_length=12, choices=MovementType.choices)
    cartons_big = models.IntegerField('كراتين 3.5 كجم (بالإشارة)', default=0)
    cartons_small = models.IntegerField('كراتين 1 كجم (بالإشارة)', default=0)
    # قيمة الحركة بتكلفة الدفعة بالجنيه، بالإشارة (الوارد +، والصادر −، والتحويل 0)
    cost_value_egp = models.DecimalField(max_digits=18, decimal_places=4, default=0)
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
        return f'{self.reference} ({self.cartons_big} / {self.cartons_small})'


class Conversion(models.Model):
    """
    تحويل كراتين 3.5 كجم إلى كراتين 1 كجم (على دفعة معينة).
    عدد الكراتين الناتجة تلقائي، وتكلفة التحويل مصروف بيتخصم من الربح.
    """
    reference = models.CharField(
        'المرجع', max_length=20, unique=True, editable=False,
    )
    date = models.DateField('تاريخ التحويل')
    batch = models.ForeignKey(
        Batch, on_delete=models.PROTECT, related_name='conversions',
    )
    big_cartons = models.PositiveIntegerField(
        'كراتين 3.5 كجم المفتوحة', validators=[MinValueValidator(1)],
    )
    # تلقائي: big_cartons × 3.5 مقرّبًا لتحت (بتتحسب في save)
    small_cartons = models.PositiveIntegerField(
        'كراتين 1 كجم الناتجة', editable=False,
    )
    conversion_cost_egp = models.DecimalField(
        'تكلفة التحويل (جنيه)', max_digits=14, decimal_places=2,
        default=Decimal('0'), validators=[MinValueValidator(Decimal('0'))],
    )
    notes = models.TextField('ملاحظات', blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='conversions',
    )

    class Meta:
        ordering = ['-date', '-id']
        verbose_name = 'تحويل كراتين'
        verbose_name_plural = 'تحويل الكراتين'

    def save(self, *args, **kwargs):
        self.small_cartons = small_cartons_from_big(self.big_cartons)
        if not self.reference:
            self.reference = DocumentSequence.next_reference(
                CONVERSION_PREFIX, self.date.year)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.reference

    @property
    def variety(self):
        """الصنف بييجي من الدفعة (كل دفعة صنف واحد)"""
        return self.batch.variety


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
    def total_big_cartons(self):
        return sum((i.big_cartons for i in self.items.all()), 0)

    @property
    def total_small_cartons(self):
        return sum((i.small_cartons for i in self.items.all()), 0)

    @property
    def total_revenue(self):
        """إجمالي البيع بالجنيه"""
        return sum((i.line_revenue for i in self.items.all()), Decimal('0'))

    @property
    def paid_amount(self):
        """المدفوع وقت البيع (التحصيل التلقائي المربوط بالعملية)"""
        payment = getattr(self, 'sale_payment', None)
        return payment.amount if payment else Decimal('0')

    @property
    def total_paid(self):
        """كل المدفوع على العملية (التلقائي + أي تحصيلات تانية اتوزعت عليها)"""
        return sum((a.amount for a in self.payment_allocations.all()), Decimal('0'))

    @property
    def remaining(self):
        """الباقي على العميل = السعر النهائي − المدفوع"""
        return self.total_revenue - self.total_paid


class IssueItem(models.Model):
    """بند بيع: دفعة + كراتين 3.5 كجم وسعرها + كراتين 1 كجم وسعرها (بالجنيه)"""
    issue = models.ForeignKey(
        Issue, on_delete=models.CASCADE, related_name='items',
    )
    batch = models.ForeignKey(
        Batch, on_delete=models.PROTECT, related_name='issue_items',
    )
    big_cartons = models.PositiveIntegerField('عدد كراتين 3.5 كجم', default=0)
    big_price = models.DecimalField(
        'سعر الكرتونة 3.5 كجم (جنيه)', max_digits=14, decimal_places=2,
        default=Decimal('0'), validators=[MinValueValidator(Decimal('0'))],
    )
    small_cartons = models.PositiveIntegerField('عدد كراتين 1 كجم', default=0)
    small_price = models.DecimalField(
        'سعر الكرتونة 1 كجم (جنيه)', max_digits=14, decimal_places=2,
        default=Decimal('0'), validators=[MinValueValidator(Decimal('0'))],
    )
    # تكلفة المباع بالجنيه: بتتحسب وتتخزن وقت حفظ البيع (القيمة وقتها)
    cost_egp = models.DecimalField(
        'تكلفة المباع (جنيه)', max_digits=18, decimal_places=2,
        default=Decimal('0'), editable=False,
    )
    note = models.CharField('ملاحظة', max_length=100, blank=True)

    def __str__(self):
        return f'{self.issue.reference} / {self.batch.code}'

    @property
    def variety(self):
        """الصنف بييجي من الدفعة"""
        return self.batch.variety

    @property
    def line_revenue(self):
        """السعر النهائي = (كراتين 3.5 × سعرها) + (كراتين 1 × سعرها)"""
        return (
            self.big_cartons * self.big_price + self.small_cartons * self.small_price
        ).quantize(TWO_PLACES)

    @property
    def line_cost_egp(self):
        return self.cost_egp


class PaymentMethod(models.TextChoices):
    """طرق الدفع (هنزودها في الآخر لو العميل طلب)"""
    CASH = 'cash', 'نقدي'
    BANK_TRANSFER = 'bank_transfer', 'تحويل بنكي'
    CHEQUE = 'cheque', 'شيك'
    OTHER = 'other', 'أخرى'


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
    # لو التحصيل ده اتسجّل تلقائي من عملية بيع (المدفوع وقت البيع): رقم العملية.
    # التحصيلات دي بتتعدّل وتتمسح من عملية البيع نفسها
    source_issue = models.OneToOneField(
        Issue, on_delete=models.CASCADE, null=True, blank=True,
        editable=False, related_name='sale_payment',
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
