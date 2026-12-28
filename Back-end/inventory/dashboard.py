from datetime import timedelta
from decimal import Decimal

from django.db.models import IntegerField, Q, Sum, Value
from django.db.models.functions import Coalesce
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import (
    Batch, Conversion, Customer, DateVariety, Receipt, StockMovement, Supplier,
)
from .money import money, percent
from .serializers import StockMovementSerializer

T = StockMovement.MovementType
ZERO = Decimal('0')


def sums(queryset, negate=False):
    """مجموع كراتين 3.5 كجم وكراتين 1 كجم (negate للصادر لأنه مخزن بالسالب)"""
    agg = queryset.aggregate(big=Sum('cartons_big'), small=Sum('cartons_small'))
    big, small = agg['big'] or 0, agg['small'] or 0
    if negate:
        big, small = -big, -small
    return {'big_cartons': big, 'small_cartons': small}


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
        conversions_p = Conversion.objects.filter(date__gte=start, date__lte=today)

        # ---- الأرباح (بالجنيه): الإيراد − تكلفة المباع − تكلفة التحويل
        revenue = issues_p.aggregate(t=Sum('revenue_value'))['t'] or ZERO
        cost = -(issues_p.aggregate(t=Sum('cost_value_egp'))['t'] or ZERO)
        conv = conversions_p.aggregate(
            big=Sum('big_cartons'), small=Sum('small_cartons'), cost=Sum('conversion_cost_egp'))
        conversion_cost = conv['cost'] or ZERO
        # تكلفة الثلاجة: مصروف على الشحنة بتاريخ الاستلام، بيتخصم من الربح
        fridge_cost = (
            Receipt.objects.filter(date__gte=start, date__lte=today)
            .aggregate(t=Sum('fridge_cost_egp'))['t'] or ZERO)
        total_cost = cost + conversion_cost + fridge_cost
        net = revenue - total_cost
        purchases_egp = receipts_p.aggregate(t=Sum('cost_value_egp'))['t'] or ZERO
        stock_value_egp = all_moves.aggregate(t=Sum('cost_value_egp'))['t'] or ZERO

        # ---- الأصناف: الرصيد بالكراتين مقارنة بالحد الأدنى (كراتين 3.5 كجم)
        varieties = (
            DateVariety.objects.filter(status=DateVariety.Status.ACTIVE)
            .annotate(
                balance_big=Coalesce(
                    Sum('batches__movements__cartons_big'), Value(0), output_field=IntegerField()),
                balance_small=Coalesce(
                    Sum('batches__movements__cartons_small'), Value(0), output_field=IntegerField()),
            )
            .order_by('name_ar')
        )
        stock_by_variety, low_stock = [], []
        for v in varieties:
            if v.balance_big > 0 or v.balance_small > 0:
                stock_by_variety.append({
                    'variety': v.id, 'name': v.name_ar, 'code': v.code,
                    'big_cartons': v.balance_big, 'small_cartons': v.balance_small,
                    'min_stock': v.min_stock,
                })
            # الإنذار: رصيد كراتين 3.5 كجم وصل للحد الأدنى أو نزل عنه
            if v.min_stock and v.balance_big <= v.min_stock:
                low_stock.append({
                    'id': v.id, 'name': v.name_ar, 'code': v.code,
                    'balance_big': v.balance_big, 'min_stock': v.min_stock,
                    'shortage': max(v.min_stock - v.balance_big, 0),
                })
        stock_by_variety.sort(key=lambda x: -(x['big_cartons'] + x['small_cartons']))

        # ---- الرسم البياني: الحركة يوم بيوم
        rows = (
            in_period.values('date', 'movement_type')
            .annotate(big=Sum('cartons_big'), small=Sum('cartons_small')).order_by()
        )
        empty = {'received_big': 0, 'issued_big': 0, 'issued_small': 0,
                 'converted_big': 0, 'converted_small': 0}
        by_day = {}
        for r in rows:
            d = by_day.setdefault(r['date'], dict(empty))
            if r['movement_type'] == T.RECEIPT:
                d['received_big'] += r['big']
            elif r['movement_type'] == T.ISSUE:
                d['issued_big'] += -r['big']
                d['issued_small'] += -r['small']
            else:
                d['converted_big'] += -r['big']
                d['converted_small'] += r['small']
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
                'converted': {'big_cartons': conv['big'] or 0, 'small_cartons': conv['small'] or 0},
            },
            'stock_value': {'egp': money(stock_value_egp)},
            'purchases': {'egp': money(purchases_egp)},
            'profit': {
                'currency': 'EGP',
                'revenue': money(revenue),
                'cost_of_sold': money(cost),
                'conversion_cost': money(conversion_cost),
                'fridge_cost': money(fridge_cost),
                'net_profit': money(net),
                'profit_percent': percent(net, total_cost),
            },
            'counts': {
                'varieties': varieties.count(),
                'suppliers': Supplier.objects.filter(is_active=True).count(),
                'customers': Customer.objects.filter(is_active=True).count(),
                'batches_in_stock': (
                    Batch.objects
                    .annotate(big=Sum('movements__cartons_big'),
                              small=Sum('movements__cartons_small'))
                    .filter(Q(big__gt=0) | Q(small__gt=0)).count()
                ),
            },
            'stock_by_variety': stock_by_variety,
            'chart': chart,
            'low_stock': low_stock,
            'recent_movements': StockMovementSerializer(recent, many=True).data,
        })
