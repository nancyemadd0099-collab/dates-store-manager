from decimal import Decimal

from django.db.models import (
    DecimalField, ExpressionWrapper, F, IntegerField, Q, Sum, Value,
)
from django.db.models.functions import Coalesce
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import filters, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.exceptions import ValidationError

from .filtersets import StockMovementFilter
from .ledger import customer_account, customer_totals
from .models import (
    Batch, Conversion, Customer, CustomerPayment, DateVariety, Issue, Receipt,
    StockMovement, Supplier,
)
from .money import money
from .serializers import (
    BatchSerializer, ConversionSerializer, CustomerPaymentSerializer,
    CustomerSerializer, DateVarietySerializer, IssueSerializer, ReceiptSerializer,
    StockMovementSerializer, SupplierSerializer,
)
from .services import (
    delete_conversion, delete_customer, delete_customer_payment, delete_issue,
    delete_receipt, delete_supplier,
)

BACKENDS = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
INT = IntegerField()
MONEY = DecimalField(max_digits=18, decimal_places=4)
T = StockMovement.MovementType
# الصادر والتحويل بيخصموا كراتين 3.5 كجم، فبنعكس الإشارة عشان نجمعهم كرقم موجب
NEG_BIG = ExpressionWrapper(-F('movements__cartons_big'), output_field=INT)
NEG_SMALL = ExpressionWrapper(-F('movements__cartons_small'), output_field=INT)


def isum(expr, **kwargs):
    return Coalesce(Sum(expr, **kwargs), Value(0), output_field=INT)


# ------------------------------------------------------------ الأصناف
class DateVarietyViewSet(viewsets.ModelViewSet):
    queryset = DateVariety.objects.all()
    serializer_class = DateVarietySerializer
    filter_backends = BACKENDS
    filterset_fields = ['status']
    search_fields = ['name_ar', 'name_en', 'code']
    ordering_fields = ['name_ar', 'code', 'min_stock', 'created_at']
    http_method_names = ['get', 'post', 'put', 'patch', 'head', 'options']

    @action(detail=True, methods=['post'])
    def archive(self, request, pk=None):
        variety = self.get_object()
        variety.status = DateVariety.Status.ARCHIVED
        variety.save(update_fields=['status'])
        return Response(self.get_serializer(variety).data)


# ------------------------------------------------------------ الموردون والعملاء
class SupplierViewSet(viewsets.ModelViewSet):
    queryset = Supplier.objects.all()
    serializer_class = SupplierSerializer
    filter_backends = BACKENDS
    filterset_fields = ['supplier_type', 'country', 'is_active']
    search_fields = ['name', 'contact_person', 'phone']
    ordering_fields = ['name', 'created_at']
    http_method_names = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options']

    def perform_destroy(self, instance):
        delete_supplier(self.request.user, instance)   # بيترفض لو عليه شحنات


class CustomerViewSet(viewsets.ModelViewSet):
    queryset = Customer.objects.all()
    serializer_class = CustomerSerializer
    filter_backends = BACKENDS
    filterset_fields = ['is_active']
    search_fields = ['name', 'phone']
    ordering_fields = ['name', 'created_at']
    http_method_names = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options']

    def perform_destroy(self, instance):
        delete_customer(self.request.user, instance)   # بيترفض لو عليه مبيعات أو تحصيلات

    @action(detail=False, methods=['get'])
    def balances(self, request):
        """أرصدة كل العملاء: المبيعات والمحصّل والمتبقي"""
        return Response(customer_totals())

    @action(detail=True, methods=['get'])
    def account(self, request, pk=None):
        """كشف حساب عميل: الفواتير والتحصيلات والرصيد الجاري"""
        return Response(customer_account(self.get_object()))

# ------------------------------------------------------------ الوارد
class ReceiptViewSet(viewsets.ModelViewSet):
    """أي مستخدم يسجّل ويعدّل ويحذف (الصلاحيات متساوية). التعديل مرفوض لو الدفعة اتباع منها"""
    queryset = (
        Receipt.objects.select_related('supplier', 'created_by')
        .prefetch_related('items__variety', 'items__batch')
    )
    serializer_class = ReceiptSerializer
    filter_backends = BACKENDS
    filterset_fields = {'supplier': ['exact'], 'date': ['gte', 'lte']}
    search_fields = ['reference', 'invoice_ref', 'supplier__name', 'delivered_by']
    ordering_fields = ['date', 'reference']

    def perform_destroy(self, instance):
        delete_receipt(self.request.user, instance)


# ------------------------------------------------------------ التحويل
class ConversionViewSet(viewsets.ModelViewSet):
    """تحويل كراتين 3.5 كجم ← 1 كجم. أي مستخدم يسجّل ويعدّل ويحذف (الصلاحيات متساوية)"""
    queryset = Conversion.objects.select_related('batch__variety', 'created_by')
    serializer_class = ConversionSerializer
    filter_backends = BACKENDS
    filterset_fields = {
        'batch': ['exact'], 'batch__variety': ['exact'], 'date': ['gte', 'lte']}
    search_fields = ['reference', 'batch__code', 'batch__variety__name_ar']
    ordering_fields = ['date', 'reference']

    def perform_destroy(self, instance):
        delete_conversion(self.request.user, instance)


# ------------------------------------------------------------ الصادر
class IssueViewSet(viewsets.ModelViewSet):
    queryset = (
        Issue.objects.select_related('customer', 'created_by', 'sale_payment')
        .prefetch_related('items__batch__variety', 'payment_allocations')
    )
    serializer_class = IssueSerializer
    filter_backends = BACKENDS
    filterset_fields = {'customer': ['exact'], 'date': ['gte', 'lte']}
    search_fields = ['reference', 'customer__name']
    ordering_fields = ['date', 'reference']

    def perform_destroy(self, instance):
        delete_issue(self.request.user, instance)

# ------------------------------------------------------------ الدفعات والرصيد
class BatchViewSet(viewsets.ReadOnlyModelViewSet):
    """رصيد المخزن والدفعات (قراءة فقط): رصيدين لكل دفعة، كراتين 3.5 كجم وكراتين 1 كجم"""
    serializer_class = BatchSerializer
    filter_backends = BACKENDS
    filterset_fields = ['variety', 'supplier']
    search_fields = ['code', 'variety__name_ar', 'supplier__name']
    ordering_fields = ['receipt_date', 'code', 'balance_big', 'balance_small']

    def get_queryset(self):
        qs = Batch.objects.select_related('variety', 'supplier').annotate(
            received_big=isum('movements__cartons_big',
                              filter=Q(movements__movement_type=T.RECEIPT)),
            converted_big=isum(NEG_BIG, filter=Q(movements__movement_type=T.CONVERSION)),
            converted_small=isum('movements__cartons_small',
                                 filter=Q(movements__movement_type=T.CONVERSION)),
            issued_big=isum(NEG_BIG, filter=Q(movements__movement_type=T.ISSUE)),
            issued_small=isum(NEG_SMALL, filter=Q(movements__movement_type=T.ISSUE)),
            balance_big=isum('movements__cartons_big'),
            balance_small=isum('movements__cartons_small'),
            stock_value_egp=Coalesce(
                Sum('movements__cost_value_egp'), Value(Decimal('0')), output_field=MONEY),
        )
        # /api/batches/?variety=1&available=true ← الدفعات اللي فيها كراتين متاحة للبيع
        if self.request.query_params.get('available') == 'true':
            qs = qs.filter(Q(balance_big__gt=0) | Q(balance_small__gt=0))
        return qs.order_by('receipt_date', 'id')

    @action(detail=False, methods=['get'])
    def summary(self, request):
        """إجمالي رصيد الدفعات المعروضة (بعد تطبيق الفلاتر)"""
        rows = list(self.filter_queryset(self.get_queryset()))
        return Response({
            'batches_count': len(rows),
            'total_big_cartons': sum(b.balance_big for b in rows),
            'total_small_cartons': sum(b.balance_small for b in rows),
            'value_egp': money(sum((b.stock_value_egp for b in rows), Decimal('0'))),
        })


# ------------------------------------------------------------ سجل الحركات
class StockMovementViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = StockMovement.objects.select_related(
        'batch__variety', 'batch__supplier', 'created_by')
    serializer_class = StockMovementSerializer
    filter_backends = BACKENDS
    filterset_class = StockMovementFilter
    search_fields = ['reference', 'batch__code', 'batch__variety__name_ar']
    ordering_fields = ['date', 'id']


# ------------------------------------------------------------ تحصيلات العملاء
class CustomerPaymentViewSet(viewsets.ModelViewSet):
    queryset = (
        CustomerPayment.objects.select_related('customer', 'created_by', 'source_issue')
        .prefetch_related('allocations__issue')
    )
    serializer_class = CustomerPaymentSerializer
    filter_backends = BACKENDS
    filterset_fields = {'customer': ['exact'], 'method': ['exact'], 'date': ['gte', 'lte']}
    search_fields = ['notes', 'customer__name']
    ordering_fields = ['date', 'amount']

    def perform_destroy(self, instance):
        if instance.source_issue_id:
            raise ValidationError(
                'هذا التحصيل اتسجّل تلقائي من عملية البيع. عدّل أو احذف المدفوع من عملية البيع نفسها')
        delete_customer_payment(self.request.user, instance)

