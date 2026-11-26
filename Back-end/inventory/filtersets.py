import django_filters

from .models import StockMovement


class StockMovementFilter(django_filters.FilterSet):
    # ?date_from=2026-11-01&date_to=2026-11-30
    date_from = django_filters.DateFilter(field_name='date', lookup_expr='gte')
    date_to = django_filters.DateFilter(field_name='date', lookup_expr='lte')
    # فلترة عن طريق جداول مرتبطة (الصنف والمورد بتوع الدفعة)
    variety = django_filters.NumberFilter(field_name='batch__variety')
    supplier = django_filters.NumberFilter(field_name='batch__supplier')

    class Meta:
        model = StockMovement
        fields = ['movement_type', 'batch', 'created_by']