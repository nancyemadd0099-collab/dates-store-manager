from datetime import timedelta
from decimal import Decimal

from django.db.models import DecimalField, IntegerField, Sum, Value
from django.db.models.functions import Coalesce
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView

from .constants import CARTONS_PER_MASTER
from .models import Batch, Customer, DateVariety, StockMovement, Supplier
from .money import money, percent
from .serializers import StockMovementSerializer

T = StockMovement.MovementType
ZERO = Decimal('0')


def sums(queryset, negate=False):
    """مجموع الكراتين والوزن (negate للصادر لأنه مخزن بالسالب)، والماستر بيتحسب من الكراتين"""
    agg = queryset.aggregate(c=Sum('cartons'), kg=Sum('weight_kg'))
    cartons, kg = agg['c'] or 0, agg['kg'] or ZERO
    if negate:
        cartons, kg = -cartons, -kg
    return {
        'cartons': cartons,
        'masters': cartons // CARTONS_PER_MASTER,
        'loose_cartons': cartons % CARTONS_PER_MASTER,
        'weight_kg': kg,
    }


class DashboardView(APIView):
    """GET /api/dashboard/?days=90"""

    def get(self, request):
        try:
            days = int(request.query_params.get('days', 90))
        except ValueError:
            days = 90
        days = max(1, min(days, 366))

        today = timezone.localdate()
        start = today - timedelta(days=days - 1)
        all_moves = StockMovement.objects.all()
        in_period = all_moves.filter(date__gte=start, date__lte=today)
        receipts_p = in_period.filter(movement_type=T.RECEIPT)
        issues_p = in_period.filter(movement_type=T.ISSUE)

        # ---- الأرباح (بالجنيه): الإيراد − تكلفة المباع (بسعر صرف شحنة كل دفعة)
        revenue = issues_p.aggregate(t=Sum('revenue_value'))['t'] or ZERO
        cost = -(issues_p.aggregate(t=Sum('cost_value_egp'))['t'] or ZERO)
        net = revenue - cost
        purchases = receipts_p.aggregate(sar=Sum('cost_value_sar'), egp=Sum('cost_value_egp'))
        stock_value = all_moves.aggregate(sar=Sum('cost_value_sar'), egp=Sum('cost_value_egp'))

        # ---- الأصناف: الرصيد بالكراتين مقارنة بالحد الأدنى (للدونات والإنذار)
        varieties = (
            DateVariety.objects.filter(status=DateVariety.Status.ACTIVE)
            .annotate(
                balance_cartons=Coalesce(
                    Sum('batches__movements__cartons'), Value(0), output_field=IntegerField()),
                balance_kg=Coalesce(
                    Sum('batches__movements__weight_kg'), Value(ZERO),
                    output_field=DecimalField(max_digits=18, decimal_places=2)),
            )
            .order_by('name_ar')
        )
        stock_by_variety, low_stock = [], []
        for v in varieties:
            masters, loose = divmod(v.balance_cartons, CARTONS_PER_MASTER)
            if v.balance_cartons > 0:
                stock_by_variety.append({
                    'variety': v.id, 'name': v.name_ar, 'code': v.code,
                    'cartons': v.balance_cartons, 'masters': masters,
                    'loose_cartons': loose, 'weight_kg': v.balance_kg,
                    'min_stock': v.min_stock,
                })
            # الإنذار: الرصيد وصل للحد الأدنى أو نزل عنه
            if v.min_stock and v.balance_cartons <= v.min_stock:
                low_stock.append({
                    'id': v.id, 'name': v.name_ar, 'code': v.code,
                    'balance_cartons': v.balance_cartons, 'min_stock': v.min_stock,
                    'shortage': max(v.min_stock - v.balance_cartons, 0),
                })
        stock_by_variety.sort(key=lambda x: -x['cartons'])

        # ---- الرسم البياني: الوارد مقابل الصادر يوم بيوم (بالكراتين)
        rows = (
            in_period.values('date', 'movement_type')
            .annotate(c=Sum('cartons'), kg=Sum('weight_kg')).order_by()
        )
        by_day = {}
        for r in rows:
            d = by_day.setdefault(r['date'], {
                'received_cartons': 0, 'received_kg': ZERO,
                'issued_cartons': 0, 'issued_kg': ZERO})
            if r['movement_type'] == T.RECEIPT:
                d['received_cartons'] += r['c']
                d['received_kg'] += r['kg']
            else:
                d['issued_cartons'] += -r['c']
                d['issued_kg'] += -r['kg']
        empty = {'received_cartons': 0, 'received_kg': ZERO, 'issued_cartons': 0, 'issued_kg': ZERO}
        chart = []
        for i in range(days):
            day = start + timedelta(days=i)
            chart.append({'date': day, **by_day.get(day, empty)})

        recent = StockMovement.objects.select_related(
            'batch__variety', 'batch__supplier', 'created_by')[:8]

        return Response({
            'period': {'days': days, 'date_from': start, 'date_to': today},
            'kpis': {
                'current_stock': sums(all_moves),
                'received': sums(receipts_p),
                'issued': sums(issues_p, negate=True),
            },
            'stock_value': {
                'sar': money(stock_value['sar'] or ZERO),
                'egp': money(stock_value['egp'] or ZERO),
            },
            'purchases': {
                'sar': money(purchases['sar'] or ZERO),
                'egp': money(purchases['egp'] or ZERO),
            },
            'profit': {
                'currency': 'EGP',
                'revenue': money(revenue),
                'cost_of_sold': money(cost),
                'net_profit': money(net),
                'profit_percent': percent(net, cost),
            },
            'counts': {
                'varieties': varieties.count(),
                'suppliers': Supplier.objects.filter(is_active=True).count(),
                'customers': Customer.objects.filter(is_active=True).count(),
                'batches_in_stock': (
                    Batch.objects.annotate(bal=Sum('movements__cartons'))
                    .filter(bal__gt=0).count()
                ),
            },
            'stock_by_variety': stock_by_variety,
            'chart': chart,
            'low_stock': low_stock,
            'recent_movements': StockMovementSerializer(recent, many=True).data,
        })




    