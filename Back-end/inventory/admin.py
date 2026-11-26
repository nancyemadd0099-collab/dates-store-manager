from django.contrib import admin

from .models import (
    AppSettings, Batch, Customer, DateVariety, Issue, IssueItem,
    Receipt, ReceiptItem, StockMovement, Supplier, SupplierPayment,
    SupplierPaymentAllocation, CustomerPayment, CustomerPaymentAllocation, 
)


class ReadOnlyAdmin(admin.ModelAdmin):
    """للعرض فقط: الإنشاء بيتم من التطبيق عشان المخزن يتحدّث صح"""

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(DateVariety)
class DateVarietyAdmin(admin.ModelAdmin):
    list_display = ('name_ar', 'code', 'min_stock', 'status')
    list_filter = ('status',)
    search_fields = ('name_ar', 'name_en', 'code')


@admin.register(Supplier)
class SupplierAdmin(admin.ModelAdmin):
    list_display = ('name', 'supplier_type', 'country', 'phone', 'is_active')
    list_filter = ('supplier_type', 'country', 'is_active')
    search_fields = ('name', 'contact_person', 'phone')


@admin.register(Customer)
class CustomerAdmin(admin.ModelAdmin):
    list_display = ('name', 'phone', 'is_active')
    search_fields = ('name', 'phone')


class ReceiptItemInline(admin.TabularInline):
    model = ReceiptItem
    extra = 0
    exclude = ('batch',)


@admin.register(Receipt)
class ReceiptAdmin(ReadOnlyAdmin):
    list_display = ('reference', 'date', 'supplier', 'exchange_rate', 'created_by')
    inlines = [ReceiptItemInline]


class IssueItemInline(admin.TabularInline):
    model = IssueItem
    extra = 0


@admin.register(Issue)
class IssueAdmin(ReadOnlyAdmin):
    list_display = ('reference', 'date', 'customer', 'created_by')
    inlines = [IssueItemInline]


@admin.register(Batch)
class BatchAdmin(ReadOnlyAdmin):
    list_display = (
        'code', 'variety', 'supplier', 'cost_per_master',
        'exchange_rate', 'initial_masters', 'initial_weight_kg',
    )
    list_filter = ('variety', 'supplier')


@admin.register(StockMovement)
class StockMovementAdmin(ReadOnlyAdmin):
    list_display = ('reference', 'movement_type', 'batch', 'cartons', 'weight_kg', 'date')
    list_filter = ('movement_type',)


@admin.register(AppSettings)
class AppSettingsAdmin(admin.ModelAdmin):
    list_display = ('facility_name', 'default_unit', 'default_min_stock')

class SupplierPaymentAllocationInline(admin.TabularInline):
    model = SupplierPaymentAllocation
    extra = 0


@admin.register(SupplierPayment)
class SupplierPaymentAdmin(ReadOnlyAdmin):
    list_display = ('supplier', 'date', 'amount', 'method', 'created_by')
    inlines = [SupplierPaymentAllocationInline]

class CustomerPaymentAllocationInline(admin.TabularInline):
    model = CustomerPaymentAllocation
    extra = 0


@admin.register(CustomerPayment)
class CustomerPaymentAdmin(ReadOnlyAdmin):
    list_display = ('customer', 'date', 'amount', 'method', 'created_by')
    inlines = [CustomerPaymentAllocationInline]

