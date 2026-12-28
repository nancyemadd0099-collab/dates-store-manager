from decimal import Decimal

from rest_framework import serializers

from .constants import BIG_CARTON_KG, CARTONS_PER_MASTER
from .models import (
    AppSettings, Batch, Conversion, Customer, CustomerPayment,
    CustomerPaymentAllocation, DateVariety, Issue, IssueItem, Receipt,
    ReceiptItem, StockMovement, Supplier,
)
from .money import money, percent
from .services import save_conversion, save_customer_payment, save_issue, save_receipt


# ------------------------------------------------------------ الأصناف
class DateVarietySerializer(serializers.ModelSerializer):
    class Meta:
        model = DateVariety
        fields = (
            'id', 'name_ar', 'name_en', 'code', 'quality_grade',
            'min_stock', 'description', 'status', 'created_at',
        )
        read_only_fields = ('id', 'created_at')

    def validate_code(self, value):
        return value.strip().upper()

    def create(self, validated_data):
        if 'min_stock' not in validated_data:
            validated_data['min_stock'] = AppSettings.load().default_min_stock
        return super().create(validated_data)


# ------------------------------------------------------------ الموردون والعملاء
class SupplierSerializer(serializers.ModelSerializer):
    class Meta:
        model = Supplier
        fields = (
            'id', 'name', 'supplier_type', 'country', 'contact_person',
            'phone', 'email', 'address', 'notes', 'is_active', 'created_at',
        )
        read_only_fields = ('id', 'created_at')


class CustomerSerializer(serializers.ModelSerializer):
    class Meta:
        model = Customer
        fields = ('id', 'name', 'phone', 'address', 'notes', 'is_active', 'created_at')
        read_only_fields = ('id', 'created_at')


# ------------------------------------------------------------ الوارد
class ReceiptItemSerializer(serializers.ModelSerializer):
    variety_name = serializers.CharField(source='variety.name_ar', read_only=True)
    variety_code = serializers.CharField(source='variety.code', read_only=True)
    batch_code = serializers.CharField(source='batch.code', read_only=True, allow_null=True)
    cartons = serializers.IntegerField(read_only=True)  # تلقائي = الماستر × 4
    weight_kg = serializers.DecimalField(              # تلقائي = الكراتين × 3.5
        max_digits=18, decimal_places=2, read_only=True)
    line_cost_egp = serializers.DecimalField(max_digits=18, decimal_places=2, read_only=True)

    class Meta:
        model = ReceiptItem
        fields = (
            'id', 'variety', 'variety_name', 'variety_code', 'masters', 'cartons',
            'weight_kg', 'total_price_sar', 'line_cost_egp', 'batch', 'batch_code',
        )
        read_only_fields = ('id', 'batch')

    def validate_variety(self, value):
        if value.status != DateVariety.Status.ACTIVE:
            raise serializers.ValidationError('هذا الصنف غير نشط')
        return value


class ReceiptSerializer(serializers.ModelSerializer):
    items = ReceiptItemSerializer(many=True)
    supplier_name = serializers.CharField(source='supplier.name', read_only=True)
    created_by_name = serializers.CharField(source='created_by.display_name', read_only=True)
    total_masters = serializers.IntegerField(read_only=True)
    total_cartons = serializers.IntegerField(read_only=True)
    total_weight_kg = serializers.DecimalField(max_digits=18, decimal_places=2, read_only=True)
    total_cost_sar = serializers.DecimalField(max_digits=18, decimal_places=2, read_only=True)
    total_cost_egp = serializers.DecimalField(max_digits=18, decimal_places=2, read_only=True)
    total_cost_with_fridge_egp = serializers.DecimalField(
        max_digits=18, decimal_places=2, read_only=True)

    class Meta:
        model = Receipt
        fields = (
            'id', 'reference', 'date', 'supplier', 'supplier_name', 'exchange_rate',
            'fridge_cost_egp', 'invoice_ref', 'delivered_by', 'notes', 'items',
            'total_masters', 'total_cartons', 'total_weight_kg',
            'total_cost_sar', 'total_cost_egp', 'total_cost_with_fridge_egp',
            'created_by', 'created_by_name',
        )
        # created_by بيتحط تلقائي من المستخدم الحالي، ومينفعش يتبعت من الفرونت
        read_only_fields = ('id', 'reference', 'created_by')

    def validate_supplier(self, value):
        if not value.is_active:
            raise serializers.ValidationError('هذا المورد غير نشط')
        return value

    def validate_items(self, value):
        if not value:
            raise serializers.ValidationError('أضف بندًا واحدًا على الأقل')
        return value

    def create(self, validated_data):
        return save_receipt(self.context['request'].user, validated_data)

    def update(self, instance, validated_data):
        if 'items' not in validated_data:  # تعديل جزئي: نعيد بناء الشحنة بنفس بنودها
            validated_data['items'] = [
                {'variety': i.variety, 'masters': i.masters,
                 'total_price_sar': i.total_price_sar}
                for i in instance.items.all()
            ]
        return save_receipt(self.context['request'].user, validated_data, instance)


# ------------------------------------------------------------ الدفعات والرصيد
class BatchSerializer(serializers.ModelSerializer):
    variety_name = serializers.CharField(source='variety.name_ar', read_only=True)
    supplier_name = serializers.CharField(source='supplier.name', read_only=True)
    initial_cartons = serializers.IntegerField(read_only=True)
    initial_weight_kg = serializers.DecimalField(max_digits=18, decimal_places=2, read_only=True)
    total_cost_egp = serializers.DecimalField(max_digits=18, decimal_places=2, read_only=True)
    # الأرقام دي جاية من annotate في الـ view
    received_big = serializers.IntegerField(read_only=True)     # وارد (3.5 كجم)
    converted_big = serializers.IntegerField(read_only=True)    # اتفتح للتحويل (3.5 كجم)
    converted_small = serializers.IntegerField(read_only=True)  # ناتج التحويل (1 كجم)
    issued_big = serializers.IntegerField(read_only=True)
    issued_small = serializers.IntegerField(read_only=True)
    balance_big = serializers.IntegerField(read_only=True)      # الرصيد: كراتين 3.5 كجم
    balance_small = serializers.IntegerField(read_only=True)    # الرصيد: كراتين 1 كجم
    stock_value_egp = serializers.DecimalField(max_digits=18, decimal_places=2, read_only=True)

    class Meta:
        model = Batch
        fields = (
            'id', 'code', 'variety', 'variety_name', 'supplier', 'supplier_name',
            'receipt_date', 'total_cost_sar', 'total_cost_egp', 'exchange_rate',
            'initial_masters', 'initial_cartons', 'initial_weight_kg',
            'received_big', 'converted_big', 'converted_small',
            'issued_big', 'issued_small', 'balance_big', 'balance_small',
            'stock_value_egp',
        )
        read_only_fields = fields


# ------------------------------------------------------------ التحويل
class ConversionSerializer(serializers.ModelSerializer):
    # اختياري: لو اتبعت لازم يطابق صنف الدفعة (بيمنع اختيار صنف ودفعة مش لبعض)
    variety = serializers.PrimaryKeyRelatedField(
        queryset=DateVariety.objects.all(), write_only=True, required=False)
    variety_id = serializers.IntegerField(source='batch.variety_id', read_only=True)
    variety_name = serializers.CharField(source='batch.variety.name_ar', read_only=True)
    batch_code = serializers.CharField(source='batch.code', read_only=True)
    created_by_name = serializers.CharField(source='created_by.display_name', read_only=True)

    class Meta:
        model = Conversion
        fields = (
            'id', 'reference', 'date', 'variety', 'variety_id', 'variety_name',
            'batch', 'batch_code', 'big_cartons', 'small_cartons',
            'conversion_cost_egp', 'notes', 'created_by', 'created_by_name',
        )
        read_only_fields = ('id', 'reference', 'small_cartons', 'created_by')

    def validate(self, attrs):
        variety = attrs.pop('variety', None)
        batch = attrs.get('batch')
        if variety and batch and variety.pk != batch.variety_id:
            raise serializers.ValidationError('الدفعة دي مش من الصنف المختار')
        return attrs

    def create(self, validated_data):
        return save_conversion(self.context['request'].user, validated_data)

    def update(self, instance, validated_data):
        return save_conversion(self.context['request'].user, validated_data, instance)


# ------------------------------------------------------------ الصادر
class IssueItemSerializer(serializers.ModelSerializer):
    variety = serializers.PrimaryKeyRelatedField(
        queryset=DateVariety.objects.all(), write_only=True, required=False)
    variety_id = serializers.IntegerField(source='batch.variety_id', read_only=True)
    variety_name = serializers.CharField(source='batch.variety.name_ar', read_only=True)
    batch_code = serializers.CharField(source='batch.code', read_only=True)
    line_revenue = serializers.DecimalField(max_digits=18, decimal_places=2, read_only=True)
    line_cost_egp = serializers.DecimalField(max_digits=18, decimal_places=2, read_only=True)

    class Meta:
        model = IssueItem
        fields = (
            'id', 'variety', 'variety_id', 'variety_name', 'batch', 'batch_code',
            'big_cartons', 'big_price', 'small_cartons', 'small_price',
            'line_revenue', 'line_cost_egp', 'note',
        )
        read_only_fields = ('id',)

    def validate(self, attrs):
        variety = attrs.pop('variety', None)
        batch = attrs.get('batch')
        if variety and batch and variety.pk != batch.variety_id:
            raise serializers.ValidationError('الدفعة دي مش من الصنف المختار')
        # بيع بنوع واحد أو الاتنين، بس لازم كرتونة واحدة على الأقل
        if attrs.get('big_cartons', 0) + attrs.get('small_cartons', 0) < 1:
            raise serializers.ValidationError(
                'أدخل عدد كراتين 3.5 كجم أو كراتين 1 كجم (واحد منهم على الأقل)')
        return attrs


class IssueSerializer(serializers.ModelSerializer):
    items = IssueItemSerializer(many=True)
    customer_name = serializers.CharField(source='customer.name', read_only=True)
    created_by_name = serializers.CharField(source='created_by.display_name', read_only=True)
    total_big_cartons = serializers.IntegerField(read_only=True)
    total_small_cartons = serializers.IntegerField(read_only=True)
    total_revenue = serializers.DecimalField(max_digits=18, decimal_places=2, read_only=True)
    # المدفوع وقت البيع: بيتسجل تلقائي كتحصيل مربوط بالعملية. والباقي بيتحسب
    paid_amount = serializers.DecimalField(
        max_digits=14, decimal_places=2, min_value=Decimal('0'), required=False)
    total_paid = serializers.DecimalField(max_digits=18, decimal_places=2, read_only=True)
    remaining = serializers.DecimalField(max_digits=18, decimal_places=2, read_only=True)
    profit = serializers.SerializerMethodField()

    class Meta:
        model = Issue
        fields = (
            'id', 'reference', 'date', 'customer', 'customer_name', 'notes', 'items',
            'total_big_cartons', 'total_small_cartons', 'total_revenue',
            'paid_amount', 'total_paid', 'remaining', 'profit',
            'created_by', 'created_by_name',
        )
        read_only_fields = ('id', 'reference', 'created_by')

    def get_profit(self, obj):
        """الربح بالجنيه = الإيراد − التكلفة (تكلفة التحويل والثلاجة بتتخصم في الداشبورد وتقرير الأرباح)"""
        items = list(obj.items.all())
        revenue = sum((i.line_revenue for i in items), Decimal('0'))
        cost = sum((i.cost_egp for i in items), Decimal('0'))
        profit = revenue - cost
        return {
            'currency': 'EGP', 'revenue': money(revenue), 'cost': money(cost),
            'profit': money(profit), 'percent': percent(profit, cost),
        }

    def validate_customer(self, value):
        if not value.is_active:
            raise serializers.ValidationError('هذا العميل غير نشط')
        return value

    def validate_items(self, value):
        if not value:
            raise serializers.ValidationError('أضف بندًا واحدًا على الأقل')
        return value

    def create(self, validated_data):
        return save_issue(self.context['request'].user, validated_data)

    def update(self, instance, validated_data):
        if 'items' not in validated_data:
            validated_data['items'] = [
                {'batch': i.batch, 'big_cartons': i.big_cartons, 'big_price': i.big_price,
                 'small_cartons': i.small_cartons, 'small_price': i.small_price,
                 'note': i.note}
                for i in instance.items.all()
            ]
        return save_issue(self.context['request'].user, validated_data, instance)

# ------------------------------------------------------------ الحركات
class StockMovementSerializer(serializers.ModelSerializer):
    batch_code = serializers.CharField(source='batch.code', read_only=True)
    variety_name = serializers.CharField(source='batch.variety.name_ar', read_only=True)
    supplier_name = serializers.CharField(source='batch.supplier.name', read_only=True)
    type_display = serializers.CharField(source='get_movement_type_display', read_only=True)
    user_name = serializers.CharField(source='created_by.display_name', read_only=True)

    class Meta:
        model = StockMovement
        # الكراتين بالإشارة: زيادة (+) ونقص (−)
        fields = (
            'id', 'reference', 'date', 'movement_type', 'type_display',
            'batch', 'batch_code', 'variety_name', 'supplier_name',
            'cartons_big', 'cartons_small', 'cost_value_egp', 'revenue_value',
            'user_name',
        )
        read_only_fields = fields


# ------------------------------------------------------------ تحصيلات العملاء
class CustomerAllocationSerializer(serializers.ModelSerializer):
    issue_reference = serializers.CharField(source='issue.reference', read_only=True)

    class Meta:
        model = CustomerPaymentAllocation
        fields = ('id', 'issue', 'issue_reference', 'amount')
        read_only_fields = ('id',)


class CustomerPaymentSerializer(serializers.ModelSerializer):
    allocations = CustomerAllocationSerializer(many=True, required=False)
    customer_name = serializers.CharField(source='customer.name', read_only=True)
    method_display = serializers.CharField(source='get_method_display', read_only=True)
    created_by_name = serializers.CharField(source='created_by.display_name', read_only=True)
    allocated_amount = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    unallocated_amount = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    # لو التحصيل اتسجّل تلقائي من عملية بيع (المدفوع وقت البيع)
    source_issue = serializers.IntegerField(source='source_issue_id', read_only=True)
    source_issue_reference = serializers.CharField(
        source='source_issue.reference', read_only=True, default='')

    class Meta:
        model = CustomerPayment
        fields = (
            'id', 'customer', 'customer_name', 'date', 'amount', 'method',
            'method_display', 'notes', 'allocations', 'allocated_amount',
            'unallocated_amount', 'source_issue', 'source_issue_reference',
            'created_by', 'created_by_name',
        )
        read_only_fields = ('id', 'created_by')

    def create(self, validated_data):
        return save_customer_payment(self.context['request'].user, validated_data)

    def update(self, instance, validated_data):
        if instance.source_issue_id:
            raise serializers.ValidationError(
                'هذا التحصيل اتسجّل تلقائي من عملية البيع. عدّل المدفوع من عملية البيع نفسها')
        if 'allocations' not in validated_data:
            validated_data['allocations'] = [
                {'issue': a.issue, 'amount': a.amount} for a in instance.allocations.all()
            ]
        return save_customer_payment(self.context['request'].user, validated_data, instance)
# ------------------------------------------------------------ الإعدادات
class AppSettingsSerializer(serializers.ModelSerializer):
    cartons_per_master = serializers.SerializerMethodField()
    big_carton_kg = serializers.SerializerMethodField()

    class Meta:
        model = AppSettings
        fields = (
            'facility_name', 'logo', 'default_unit', 'date_format',
            'receipt_prefix', 'issue_prefix', 'default_min_stock',
            'cartons_per_master', 'big_carton_kg',
        )

    def get_cartons_per_master(self, obj):
        return CARTONS_PER_MASTER  # ثابت (للعرض فقط)

    def get_big_carton_kg(self, obj):
        return str(BIG_CARTON_KG)  # ثابت (للعرض فقط)

    def validate(self, attrs):
        inst = self.instance
        if attrs.get('receipt_prefix', inst.receipt_prefix) == attrs.get(
                'issue_prefix', inst.issue_prefix):
            raise serializers.ValidationError('بادئات الترقيم يجب أن تكون مختلفة')
        return attrs
