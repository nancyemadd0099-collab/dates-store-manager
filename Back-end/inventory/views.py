from decimal import Decimal

from django.db.models import (
    DecimalField, ExpressionWrapper, F, IntegerField, Q, Sum, Value,
)
from django.db.models.functions import Coalesce
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import filters, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from .ledger import supplier_account, supplier_totals, customer_account, customer_totals

from accounts.permissions import AdminCanModify, IsAdminOrReadOnly

from .constants import CARTONS_PER_MASTER
from .filtersets import StockMovementFilter
from .models import (
    Batch, Customer, DateVariety, Issue, Receipt, StockMovement, Supplier, SupplierPayment, CustomerPayment
)
from .money import money
from .serializers import (
    BatchSerializer, CustomerSerializer, DateVarietySerializer, IssueSerializer,
    ReceiptSerializer, StockMovementSerializer, SupplierSerializer, SupplierPaymentSerializer, CustomerPaymentSerializer, 
)
from .services import delete_issue, delete_receipt, delete_supplier_payment, delete_customer_payment

BACKENDS = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
INT = IntegerField()
DEC = DecimalField(max_digits=18, decimal_places=2)
MONEY = DecimalField(max_digits=18, decimal_places=4)
T = StockMovement.MovementType
# الصادر مخزن بالسالب، فبنعكس إشارته عشان نجمعه كرقم موجب
NEG_CARTONS = ExpressionWrapper(-F('movements__cartons'), output_field=INT)
NEG_KG = ExpressionWrapper(-F('movements__weight_kg'), output_field=DEC)


def isum(expr, **kwargs):
    return Coalesce(Sum(expr, **kwargs), Value(0), output_field=INT)


def dsum(expr, **kwargs):
    return Coalesce(Sum(expr, **kwargs), Value(Decimal('0')), output_field=DEC)


# ------------------------------------------------------------ الأصناف
class DateVarietyViewSet(viewsets.ModelViewSet):
    queryset = DateVariety.objects.all()
    serializer_class = DateVarietySerializer
    permission_classes = [IsAdminOrReadOnly]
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
    http_method_names = ['get', 'post', 'put', 'patch', 'head', 'options']
    @action(detail=False, methods=['get'])
    def balances(self, request):
        """أرصدة كل الموردين: المشتريات والمدفوع والمتبقي"""
        return Response(supplier_totals())

    @action(detail=True, methods=['get'])
    def account(self, request, pk=None):
        """كشف حساب مورد: الشحنات والدفعات والرصيد الجاري"""
        return Response(supplier_account(self.get_object()))


class CustomerViewSet(viewsets.ModelViewSet):
    queryset = Customer.objects.all()
    serializer_class = CustomerSerializer
    filter_backends = BACKENDS
    filterset_fields = ['is_active']
    search_fields = ['name', 'phone']
    ordering_fields = ['name', 'created_at']
    http_method_names = ['get', 'post', 'put', 'patch', 'head', 'options']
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
    """أي مستخدم يسجّل، والتعديل والحذف لمدير النظام فقط (ومرفوض لو اتباع منها)"""
    queryset = (
        Receipt.objects.select_related('supplier', 'created_by')
        .prefetch_related('items__variety', 'items__batch')
    )
    serializer_class = ReceiptSerializer
    permission_classes = [AdminCanModify]
    filter_backends = BACKENDS
    filterset_fields = {'supplier': ['exact'], 'date': ['gte', 'lte']}
    search_fields = ['reference', 'invoice_ref', 'supplier__name', 'delivered_by']
    ordering_fields = ['date', 'reference']

    def perform_destroy(self, instance):
        delete_receipt(self.request.user, instance)


# ------------------------------------------------------------ الصادر
class IssueViewSet(viewsets.ModelViewSet):
    queryset = (
        Issue.objects.select_related('customer', 'created_by')
        .prefetch_related('items__batch__variety')
    )
    serializer_class = IssueSerializer
    permission_classes = [AdminCanModify]
    filter_backends = BACKENDS
    filterset_fields = {'customer': ['exact'], 'date': ['gte', 'lte']}
    search_fields = ['reference', 'customer__name']
    ordering_fields = ['date', 'reference']

    def perform_destroy(self, instance):
        delete_issue(self.request.user, instance)


# ------------------------------------------------------------ الدفعات والرصيد
class BatchViewSet(viewsets.ReadOnlyModelViewSet):
    """رصيد المخزن والدفعات (قراءة فقط): الأساس كراتين، والماستر بيتحسب منها"""
    serializer_class = BatchSerializer
    filter_backends = BACKENDS
    filterset_fields = ['variety', 'supplier']
    search_fields = ['code', 'variety__name_ar', 'supplier__name']
    ordering_fields = ['receipt_date', 'code', 'balance_cartons', 'balance_kg']

    def get_queryset(self):
        qs = Batch.objects.select_related('variety', 'supplier').annotate(
            received_cartons=isum('movements__cartons',
                                  filter=Q(movements__movement_type=T.RECEIPT)),
            received_kg=dsum('movements__weight_kg',
                             filter=Q(movements__movement_type=T.RECEIPT)),
            issued_cartons=isum(NEG_CARTONS, filter=Q(movements__movement_type=T.ISSUE)),
            issued_kg=dsum(NEG_KG, filter=Q(movements__movement_type=T.ISSUE)),
            balance_cartons=isum('movements__cartons'),
            balance_kg=dsum('movements__weight_kg'),
            stock_value_sar=Coalesce(
                Sum('movements__cost_value_sar'), Value(Decimal('0')), output_field=MONEY),
            stock_value_egp=Coalesce(
                Sum('movements__cost_value_egp'), Value(Decimal('0')), output_field=MONEY),
        )
        # /api/batches/?variety=1&available=true ← الدفعات اللي فيها كراتين متاحة للبيع
        if self.request.query_params.get('available') == 'true':
            qs = qs.filter(balance_cartons__gt=0)
        return qs.order_by('receipt_date', 'id')

    @action(detail=False, methods=['get'])
    def summary(self, request):
        """إجمالي رصيد الدفعات المعروضة (بعد تطبيق الفلاتر)"""
        rows = list(self.filter_queryset(self.get_queryset()))
        cartons = sum(b.balance_cartons for b in rows)
        return Response({
            'batches_count': len(rows),
            'total_cartons': cartons,
            'total_masters': cartons // CARTONS_PER_MASTER,
            'loose_cartons': cartons % CARTONS_PER_MASTER,
            'total_weight_kg': sum((b.balance_kg for b in rows), Decimal('0')),
            'value_sar': money(sum((b.stock_value_sar for b in rows), Decimal('0'))),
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

# ------------------------------------------------------------ مدفوعات الموردين
class SupplierPaymentViewSet(viewsets.ModelViewSet):
    """أي مستخدم يسجّل دفعة، والتعديل والحذف لمدير النظام فقط"""
    queryset = (
        SupplierPayment.objects.select_related('supplier', 'created_by')
        .prefetch_related('allocations__receipt')
    )
    serializer_class = SupplierPaymentSerializer
    permission_classes = [AdminCanModify]
    filter_backends = BACKENDS
    filterset_fields = {'supplier': ['exact'], 'method': ['exact'], 'date': ['gte', 'lte']}
    search_fields = ['notes', 'supplier__name']
    ordering_fields = ['date', 'amount']

    def perform_destroy(self, instance):
        delete_supplier_payment(self.request.user, instance)

# ------------------------------------------------------------ تحصيلات العملاء
class CustomerPaymentViewSet(viewsets.ModelViewSet):
    """أي مستخدم يسجّل تحصيل، والتعديل والحذف لمدير النظام فقط"""
    queryset = (
        CustomerPayment.objects.select_related('customer', 'created_by')
        .prefetch_related('allocations__issue')
    )
    serializer_class = CustomerPaymentSerializer
    permission_classes = [AdminCanModify]
    filter_backends = BACKENDS
    filterset_fields = {'customer': ['exact'], 'method': ['exact'], 'date': ['gte', 'lte']}
    search_fields = ['notes', 'customer__name']
    ordering_fields = ['date', 'amount']

    def perform_destroy(self, instance):
        delete_customer_payment(self.request.user, instance)


