from decimal import Decimal

from rest_framework import serializers

from .constants import CARTONS_PER_MASTER

from .models import (
    AppSettings, Batch, Customer, DateVariety, Issue, IssueItem, Receipt,
    ReceiptItem, StockMovement, Supplier, SupplierPayment,
    SupplierPaymentAllocation, CustomerPayment, CustomerPaymentAllocation,
)
from .money import money, percent
from .services import save_issue, save_receipt, save_supplier_payment, save_customer_payment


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
    cartons = serializers.IntegerField(read_only=True)  # أوتوماتيك = الماستر × 4
    line_cost_sar = serializers.DecimalField(max_digits=18, decimal_places=2, read_only=True)
    line_cost_egp = serializers.DecimalField(max_digits=18, decimal_places=2, read_only=True)

    class Meta:
        model = ReceiptItem
        fields = (
            'id', 'variety', 'variety_name', 'variety_code', 'masters', 'cartons',
            'weight_kg', 'price_per_master', 'line_cost_sar', 'line_cost_egp',
            'batch', 'batch_code',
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

    class Meta:
        model = Receipt
        fields = (
            'id', 'reference', 'date', 'supplier', 'supplier_name', 'exchange_rate',
            'invoice_ref', 'delivered_by', 'notes', 'items',
            'total_masters', 'total_cartons', 'total_weight_kg',
            'total_cost_sar', 'total_cost_egp', 'created_by', 'created_by_name',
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
                 'weight_kg': i.weight_kg, 'price_per_master': i.price_per_master}
                for i in instance.items.all()
            ]
        return save_receipt(self.context['request'].user, validated_data, instance)


# ------------------------------------------------------------ الدفعات والرصيد
class BatchSerializer(serializers.ModelSerializer):
    variety_name = serializers.CharField(source='variety.name_ar', read_only=True)
    supplier_name = serializers.CharField(source='supplier.name', read_only=True)
    initial_cartons = serializers.IntegerField(read_only=True)
    # الأرقام دي جاية من annotate في الـ view (الأساس كراتين)
    received_cartons = serializers.IntegerField(read_only=True)
    received_kg = serializers.DecimalField(max_digits=18, decimal_places=2, read_only=True)
    issued_cartons = serializers.IntegerField(read_only=True)
    issued_kg = serializers.DecimalField(max_digits=18, decimal_places=2, read_only=True)
    balance_cartons = serializers.IntegerField(read_only=True)
    balance_masters = serializers.SerializerMethodField()        # ماستر كاملة
    balance_loose_cartons = serializers.SerializerMethodField()  # كراتين زيادة
    balance_kg = serializers.DecimalField(max_digits=18, decimal_places=2, read_only=True)
    stock_value_sar = serializers.DecimalField(max_digits=18, decimal_places=2, read_only=True)
    stock_value_egp = serializers.DecimalField(max_digits=18, decimal_places=2, read_only=True)

    class Meta:
        model = Batch
        fields = (
            'id', 'code', 'variety', 'variety_name', 'supplier', 'supplier_name',
            'receipt_date', 'cost_per_master', 'exchange_rate',
            'initial_masters', 'initial_cartons', 'initial_weight_kg',
            'received_cartons', 'received_kg', 'issued_cartons', 'issued_kg',
            'balance_cartons', 'balance_masters', 'balance_loose_cartons',
            'balance_kg', 'stock_value_sar', 'stock_value_egp',
        )
        read_only_fields = fields

    def get_balance_masters(self, obj):
        return obj.balance_cartons // CARTONS_PER_MASTER

    def get_balance_loose_cartons(self, obj):
        return obj.balance_cartons % CARTONS_PER_MASTER


# ------------------------------------------------------------ الصادر
class IssueItemSerializer(serializers.ModelSerializer):
    batch_code = serializers.CharField(source='batch.code', read_only=True)
    variety_name = serializers.CharField(source='batch.variety.name_ar', read_only=True)
    total_cartons = serializers.IntegerField(read_only=True)  # (ماستر × 4) + كراتين
    line_revenue = serializers.DecimalField(max_digits=18, decimal_places=2, read_only=True)
    line_cost_egp = serializers.DecimalField(max_digits=18, decimal_places=2, read_only=True)

    class Meta:
        model = IssueItem
        fields = (
            'id', 'batch', 'batch_code', 'variety_name', 'masters', 'cartons',
            'total_cartons', 'weight_kg', 'price_per_master', 'note',
            'line_revenue', 'line_cost_egp',
        )
        read_only_fields = ('id',)

    def validate(self, attrs):
        # بيع بالماستر فقط أو بالكرتونة فقط أو بالاثنين، بس لازم واحد منهم على الأقل
        if attrs.get('masters', 0) + attrs.get('cartons', 0) < 1:
            raise serializers.ValidationError(
                'أدخل عدد الماستر أو عدد الكراتين (واحد منهم على الأقل)')
        return attrs


class IssueSerializer(serializers.ModelSerializer):
    items = IssueItemSerializer(many=True)
    customer_name = serializers.CharField(source='customer.name', read_only=True)
    created_by_name = serializers.CharField(source='created_by.display_name', read_only=True)
    total_masters = serializers.IntegerField(read_only=True)
    loose_cartons = serializers.IntegerField(read_only=True)
    total_cartons = serializers.IntegerField(read_only=True)
    total_weight_kg = serializers.DecimalField(max_digits=18, decimal_places=2, read_only=True)
    total_revenue = serializers.DecimalField(max_digits=18, decimal_places=2, read_only=True)
    profit = serializers.SerializerMethodField()

    class Meta:
        model = Issue
        fields = (
            'id', 'reference', 'date', 'customer', 'customer_name', 'notes', 'items',
            'total_masters', 'loose_cartons', 'total_cartons', 'total_weight_kg',
            'total_revenue', 'profit', 'created_by', 'created_by_name',
        )
        read_only_fields = ('id', 'reference', 'created_by')

    def get_profit(self, obj):
        """الربح بالجنيه = الإيراد − التكلفة (بسعر صرف شحنة كل دفعة)"""
        items = list(obj.items.all())
        revenue = sum((i.line_revenue for i in items), Decimal('0'))
        cost = sum((i.line_cost_egp for i in items), Decimal('0'))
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
                {'batch': i.batch, 'masters': i.masters, 'cartons': i.cartons,
                 'weight_kg': i.weight_kg, 'price_per_master': i.price_per_master,
                 'note': i.note}
                for i in instance.items.all()
            ]
        return save_issue(self.context['request'].user, validated_data, instance)

# ------------------------------------------------------------ مدفوعات الموردين
class AllocationSerializer(serializers.ModelSerializer):
    receipt_reference = serializers.CharField(source='receipt.reference', read_only=True)

    class Meta:
        model = SupplierPaymentAllocation
        fields = ('id', 'receipt', 'receipt_reference', 'amount')
        read_only_fields = ('id',)


class SupplierPaymentSerializer(serializers.ModelSerializer):
    allocations = AllocationSerializer(many=True, required=False)
    supplier_name = serializers.CharField(source='supplier.name', read_only=True)
    method_display = serializers.CharField(source='get_method_display', read_only=True)
    created_by_name = serializers.CharField(source='created_by.display_name', read_only=True)
    allocated_amount = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    unallocated_amount = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)

    class Meta:
        model = SupplierPayment
        fields = (
            'id', 'supplier', 'supplier_name', 'date', 'amount', 'method',
            'method_display', 'notes', 'allocations', 'allocated_amount',
            'unallocated_amount', 'created_by', 'created_by_name',
        )
        read_only_fields = ('id', 'created_by')

    def create(self, validated_data):
        return save_supplier_payment(self.context['request'].user, validated_data)

    def update(self, instance, validated_data):
        if 'allocations' not in validated_data:   # تعديل جزئي: نفس التوزيع الحالي
            validated_data['allocations'] = [
                {'receipt': a.receipt, 'amount': a.amount}
                for a in instance.allocations.all()
            ]
        return save_supplier_payment(self.context['request'].user, validated_data, instance)


# ------------------------------------------------------------ الحركات
class StockMovementSerializer(serializers.ModelSerializer):
    batch_code = serializers.CharField(source='batch.code', read_only=True)
    variety_name = serializers.CharField(source='batch.variety.name_ar', read_only=True)
    supplier_name = serializers.CharField(source='batch.supplier.name', read_only=True)
    type_display = serializers.CharField(source='get_movement_type_display', read_only=True)
    user_name = serializers.CharField(source='created_by.display_name', read_only=True)

    class Meta:
        model = StockMovement
        # cartons و weight_kg و cost_value بالإشارة: وارد (+) وصادر (−)
        fields = (
            'id', 'reference', 'date', 'movement_type', 'type_display',
            'batch', 'batch_code', 'variety_name', 'supplier_name',
            'cartons', 'weight_kg', 'cost_value_sar', 'cost_value_egp',
            'revenue_value', 'user_name',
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

    class Meta:
        model = CustomerPayment
        fields = (
            'id', 'customer', 'customer_name', 'date', 'amount', 'method',
            'method_display', 'notes', 'allocations', 'allocated_amount',
            'unallocated_amount', 'created_by', 'created_by_name',
        )
        read_only_fields = ('id', 'created_by')

    def create(self, validated_data):
        return save_customer_payment(self.context['request'].user, validated_data)

    def update(self, instance, validated_data):
        if 'allocations' not in validated_data:
            validated_data['allocations'] = [
                {'issue': a.issue, 'amount': a.amount} for a in instance.allocations.all()
            ]
        return save_customer_payment(self.context['request'].user, validated_data, instance)


# ------------------------------------------------------------ الإعدادات
class AppSettingsSerializer(serializers.ModelSerializer):
    cartons_per_master = serializers.SerializerMethodField()

    class Meta:
        model = AppSettings
        fields = (
            'facility_name', 'logo', 'default_unit', 'date_format',
            'receipt_prefix', 'issue_prefix', 'default_min_stock', 'cartons_per_master',
        )

    def get_cartons_per_master(self, obj):
        return CARTONS_PER_MASTER  # ثابت (للعرض فقط)

    def validate(self, attrs):
        inst = self.instance
        if attrs.get('receipt_prefix', inst.receipt_prefix) == attrs.get(
                'issue_prefix', inst.issue_prefix):
            raise serializers.ValidationError('بادئات الترقيم يجب أن تكون مختلفة')
        return attrs



