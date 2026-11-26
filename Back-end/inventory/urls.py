from django.urls import path
from rest_framework.routers import DefaultRouter

from .settings_views import AppSettingsView, BackupExportView
from .views import (
    BatchViewSet, CustomerViewSet, DateVarietyViewSet, IssueViewSet,
    ReceiptViewSet, StockMovementViewSet, SupplierViewSet, SupplierPaymentViewSet, CustomerPaymentViewSet,
)

from .dashboard import DashboardView
from .reports import ReportListView, ReportSummaryView, ReportView

router = DefaultRouter()
router.register('varieties', DateVarietyViewSet, basename='variety')
router.register('suppliers', SupplierViewSet, basename='supplier')
router.register('customers', CustomerViewSet, basename='customer')
router.register('receipts', ReceiptViewSet, basename='receipt')
router.register('batches', BatchViewSet, basename='batch')
router.register('issues', IssueViewSet, basename='issue')
router.register('movements', StockMovementViewSet, basename='movement')
router.register('supplier-payments', SupplierPaymentViewSet, basename='supplier-payment')
router.register('customer-payments', CustomerPaymentViewSet, basename='customer-payment')


urlpatterns = [
    path('dashboard/', DashboardView.as_view(), name='dashboard'),
    path('reports/', ReportListView.as_view(), name='report-list'),
    path('reports/summary/', ReportSummaryView.as_view(), name='report-summary'),
    path('reports/<str:report_type>/', ReportView.as_view(), name='report'),
    path('settings/', AppSettingsView.as_view(), name='settings'),
    path('backup/export/', BackupExportView.as_view(), name='backup-export'),
    *router.urls,
]





