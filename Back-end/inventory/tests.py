from decimal import Decimal

from django.utils import timezone
from rest_framework.test import APITestCase

from accounts.models import User

from .models import (
    Batch, Conversion, Customer, DateVariety, Issue, ReceiptItem, StockMovement, Supplier,
)

T = StockMovement.MovementType


def D(value):
    return Decimal(str(value))


class InventoryBaseTest(APITestCase):
    """
    المثال الأساسي: شحنة 20 ماستر ← 80 كرتونة (3.5 كجم) ← 280 كجم
    بسعر كلي 250 ريال وسعر صرف 15 ← 3750 جنيه ← تكلفة الكرتونة 46.875
    """

    def setUp(self):
        self.today = timezone.localdate()
        # مستخدمين بصلاحيات متساوية (مدير المخزن وشريكه)
        self.user = User.objects.create_user('user1', password='Pass#12345x')
        self.partner = User.objects.create_user('user2', password='Pass#12345x')
        self.supplier = Supplier.objects.create(
            name='مورد تجربة', contact_person='مسؤول', phone='0500000000')
        self.customer = Customer.objects.create(name='تاجر تجربة')
        self.variety = DateVariety.objects.create(name_ar='سكري ملكي فاخر', code='SKRF')
        self.client.force_authenticate(self.user)

    # ---------- دوال مساعدة ----------
    def post_receipt(self, masters=20, price='250', rate='15', variety=None):
        return self.client.post('/api/receipts/', {
            'date': str(self.today), 'supplier': self.supplier.id, 'exchange_rate': rate,
            'items': [{'variety': (variety or self.variety).id, 'masters': masters,
                       'total_price_sar': price}],
        }, format='json')

    def make_batch(self, **kwargs):
        r = self.post_receipt(**kwargs)
        self.assertEqual(r.status_code, 201, r.data)
        return ReceiptItem.objects.get(receipt_id=r.data['id']).batch

    def post_conversion(self, batch, big=10, cost='0', **extra):
        return self.client.post('/api/conversions/', {
            'date': str(self.today), 'batch': batch.id, 'big_cartons': big,
            'conversion_cost_egp': cost, **extra,
        }, format='json')

    def issue_payload(self, batch, big=0, small=0, big_price='150', small_price='90'):
        return {
            'date': str(self.today), 'customer': self.customer.id,
            'items': [{'batch': batch.id, 'big_cartons': big, 'big_price': big_price,
                       'small_cartons': small, 'small_price': small_price}],
        }

    def post_issue(self, batch, **kwargs):
        return self.client.post('/api/issues/', self.issue_payload(batch, **kwargs), format='json')

    def stock(self, batch):
        s = batch.current_stock()
        return s['cartons_big'], s['cartons_small']


class ReceiptTests(InventoryBaseTest):

    def test_receipt_updates_stock_immediately(self):
        r = self.client.post('/api/receipts/', {
            'date': str(self.today), 'supplier': self.supplier.id, 'exchange_rate': '15',
            'created_by': self.partner.id,   # لازم يتجاهل: بيتسجل باسم المستخدم الحالي
            'items': [{'variety': self.variety.id, 'masters': 20, 'total_price_sar': '250'}],
        }, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['reference'], f'REC-{self.today.year}-0001')
        self.assertEqual(r.data['created_by'], self.user.id)
        self.assertEqual(r.data['total_masters'], 20)
        self.assertEqual(r.data['total_cartons'], 80)                   # 20 × 4
        self.assertEqual(D(r.data['total_weight_kg']), D(280))          # 80 × 3.5
        self.assertEqual(D(r.data['total_cost_sar']), D(250))
        self.assertEqual(D(r.data['total_cost_egp']), D(3750))          # 250 × 15

        batch = ReceiptItem.objects.get(receipt_id=r.data['id']).batch
        self.assertEqual(self.stock(batch), (80, 0))
        move = StockMovement.objects.get()
        self.assertEqual((move.cartons_big, move.cartons_small), (80, 0))
        self.assertEqual(move.cost_value_egp, D(3750))
        self.assertEqual(batch.big_unit_cost_egp, D('46.875'))

    def test_fridge_cost_is_shipment_expense_deducted_from_profit(self):
        # الثلاجة مصروف على الشحنة كلها: متتقسمش على الأصناف ومبتغيّرش تكلفة الكرتونة
        v2 = DateVariety.objects.create(name_ar='صقعي', code='SQE')
        r = self.client.post('/api/receipts/', {
            'date': str(self.today), 'supplier': self.supplier.id, 'exchange_rate': '15',
            'fridge_cost_egp': '3000',
            'items': [
                {'variety': self.variety.id, 'masters': 20, 'total_price_sar': '250'},
                {'variety': v2.id, 'masters': 10, 'total_price_sar': '100'},
            ],
        }, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(D(r.data['fridge_cost_egp']), D(3000))
        self.assertEqual(D(r.data['total_cost_egp']), D(5250))              # الشراء بس
        self.assertEqual(D(r.data['total_cost_with_fridge_egp']), D(8250))
        b1 = ReceiptItem.objects.get(receipt_id=r.data['id'], variety=self.variety).batch
        self.assertEqual(b1.total_cost_egp, D(3750))                        # من غير ثلاجة
        self.assertEqual(b1.big_unit_cost_egp, D('46.875'))
        i = self.post_issue(b1, big=10, big_price='150')
        self.assertEqual(i.status_code, 201, i.data)
        self.assertEqual(D(i.data['profit']['cost']), D('468.75'))          # تكلفة الكرتونة زي ما هي

        # الداشبورد: الربح = 1500 - 468.75 - 3000
        d = self.client.get('/api/dashboard/').data['profit']
        self.assertEqual(D(d['fridge_cost']), D(3000))
        self.assertEqual(D(d['net_profit']), D('1500') - D('468.75') - D(3000))

        # تقرير الأرباح بالشحنة
        rep = self.client.get('/api/reports/profit-loss/?group_by=shipment').data
        self.assertEqual(D(rep['totals']['fridge_cost']), D(3000))
        self.assertEqual(D(rep['totals']['profit']), D('1500') - D('468.75') - D(3000))

    def test_fridge_cost_default_zero_and_not_negative(self):
        r = self.post_receipt()
        self.assertEqual(D(r.data['fridge_cost_egp']), D(0))
        self.assertEqual(D(r.data['total_cost_with_fridge_egp']), D(3750))
        bad = self.client.post('/api/receipts/', {
            'date': str(self.today), 'supplier': self.supplier.id, 'exchange_rate': '15',
            'fridge_cost_egp': '-5',
            'items': [{'variety': self.variety.id, 'masters': 4, 'total_price_sar': '50'}],
        }, format='json')
        self.assertEqual(bad.status_code, 400)

    def test_edit_receipt_updates_fridge_cost(self):
        r = self.post_receipt()
        e = self.client.patch(f"/api/receipts/{r.data['id']}/", {'fridge_cost_egp': '800'}, format='json')
        self.assertEqual(e.status_code, 200, e.data)
        batch = ReceiptItem.objects.get(receipt_id=r.data['id']).batch
        self.assertEqual(D(e.data['fridge_cost_egp']), D(800))
        self.assertEqual(StockMovement.objects.get(batch=batch).cost_value_egp, D(3750))   # الشراء ما اتغيرش

    def test_weight_is_calculated_not_entered(self):
        r = self.client.post('/api/receipts/', {
            'date': str(self.today), 'supplier': self.supplier.id, 'exchange_rate': '15',
            'items': [{'variety': self.variety.id, 'masters': 20,
                       'total_price_sar': '250', 'weight_kg': '999'}],
        }, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(D(r.data['items'][0]['weight_kg']), D(280))    # الـ 999 اتتجاهل

    def test_exchange_rate_is_required(self):
        r = self.client.post('/api/receipts/', {
            'date': str(self.today), 'supplier': self.supplier.id,
            'items': [{'variety': self.variety.id, 'masters': 4, 'total_price_sar': '50'}],
        }, format='json')
        self.assertEqual(r.status_code, 400)

    def test_both_users_can_edit_and_delete(self):
        self.client.force_authenticate(self.partner)
        r = self.post_receipt()
        self.assertEqual(r.status_code, 201, r.data)
        url = f'/api/receipts/{r.data["id"]}/'
        self.assertEqual(self.client.patch(url, {'notes': 'x'}, format='json').status_code, 200)
        self.assertEqual(self.client.delete(url).status_code, 204)

    def test_edit_rebuilds_stock(self):
        r = self.post_receipt()
        url = f'/api/receipts/{r.data["id"]}/'
        edit = self.client.patch(url, {'exchange_rate': '16'}, format='json')
        self.assertEqual(edit.status_code, 200, edit.data)
        self.assertEqual(D(edit.data['total_cost_egp']), D(4000))        # 250 × 16
        self.assertEqual(StockMovement.objects.count(), 1)               # مفيش حركات مكررة
        self.assertEqual(StockMovement.objects.get().cost_value_egp, D(4000))

        more = self.client.patch(url, {'items': [{
            'variety': self.variety.id, 'masters': 30, 'total_price_sar': '375'}]}, format='json')
        self.assertEqual(more.status_code, 200, more.data)
        self.assertEqual(self.stock(Batch.objects.get()), (120, 0))

    def test_cannot_edit_or_delete_after_sale(self):
        batch = self.make_batch()
        receipt_id = ReceiptItem.objects.get(batch=batch).receipt_id
        self.assertEqual(self.post_issue(batch, big=1).status_code, 201)
        url = f'/api/receipts/{receipt_id}/'
        self.assertEqual(self.client.patch(url, {'notes': 'x'}, format='json').status_code, 400)
        self.assertEqual(self.client.delete(url).status_code, 400)
        self.assertEqual(self.stock(batch), (79, 0))                     # المخزن ما اتغيرش

    def test_cannot_edit_or_delete_after_conversion(self):
        batch = self.make_batch()
        receipt_id = ReceiptItem.objects.get(batch=batch).receipt_id
        self.assertEqual(self.post_conversion(batch, big=2).status_code, 201)
        url = f'/api/receipts/{receipt_id}/'
        self.assertEqual(self.client.patch(url, {'notes': 'x'}, format='json').status_code, 400)
        self.assertEqual(self.client.delete(url).status_code, 400)

    def test_can_delete_unsold_receipt(self):
        r = self.post_receipt()
        self.assertEqual(self.client.delete(f'/api/receipts/{r.data["id"]}/').status_code, 204)
        self.assertEqual(Batch.objects.count(), 0)
        self.assertEqual(StockMovement.objects.count(), 0)

    def test_batch_codes_stay_unique_after_edit_and_delete(self):
        first = self.post_receipt()
        second = self.post_receipt()
        edit = self.client.patch(
            f'/api/receipts/{first.data["id"]}/', {'exchange_rate': '16'}, format='json')
        self.assertEqual(edit.status_code, 200, edit.data)
        self.assertEqual(self.client.delete(f'/api/receipts/{second.data["id"]}/').status_code, 204)
        third = self.post_receipt()
        self.assertEqual(third.status_code, 201, third.data)
        codes = list(Batch.objects.values_list('code', flat=True))
        self.assertEqual(len(codes), len(set(codes)))   # مفيش رمز دفعة متكرر


class ConversionTests(InventoryBaseTest):

    def test_conversion_moves_stock(self):
        batch = self.make_batch()
        r = self.post_conversion(batch, big=10, cost='200')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['reference'], f'CNV-{self.today.year}-0001')
        self.assertEqual(r.data['small_cartons'], 35)                    # 10 × 3.5
        self.assertEqual(r.data['variety_id'], self.variety.id)
        self.assertEqual(self.stock(batch), (70, 35))
        move = StockMovement.objects.get(movement_type=T.CONVERSION)
        self.assertEqual((move.cartons_big, move.cartons_small), (-10, 35))

    def test_small_cartons_are_rounded_down(self):
        batch = self.make_batch()
        r = self.post_conversion(batch, big=3)
        self.assertEqual(r.data['small_cartons'], 10)                    # 10.5 ← 10
        self.assertEqual(self.stock(batch), (77, 10))

    def test_small_cartons_cannot_be_entered(self):
        batch = self.make_batch()
        r = self.post_conversion(batch, big=10, small_cartons=999)
        self.assertEqual(r.data['small_cartons'], 35)

    def test_cannot_convert_more_than_available(self):
        batch = self.make_batch()
        self.assertEqual(self.post_conversion(batch, big=81).status_code, 400)
        self.assertEqual(Conversion.objects.count(), 0)
        self.assertEqual(self.stock(batch), (80, 0))

    def test_variety_must_match_batch(self):
        batch = self.make_batch()
        other = DateVariety.objects.create(name_ar='صنف تاني', code='OTH')
        r = self.post_conversion(batch, big=5, variety=other.id)
        self.assertEqual(r.status_code, 400)
        ok = self.post_conversion(batch, big=5, variety=self.variety.id)
        self.assertEqual(ok.status_code, 201, ok.data)

    def test_both_users_can_edit_and_delete(self):
        batch = self.make_batch()
        self.client.force_authenticate(self.partner)
        r = self.post_conversion(batch, big=2)
        self.assertEqual(r.status_code, 201, r.data)
        url = f'/api/conversions/{r.data["id"]}/'
        self.assertEqual(self.client.patch(url, {'notes': 'x'}, format='json').status_code, 200)
        self.assertEqual(self.client.delete(url).status_code, 204)

    def test_edit_and_delete(self):
        batch = self.make_batch()
        r = self.post_conversion(batch, big=10)
        url = f'/api/conversions/{r.data["id"]}/'
        edit = self.client.patch(url, {'big_cartons': 5}, format='json')
        self.assertEqual(edit.status_code, 200, edit.data)
        self.assertEqual(edit.data['small_cartons'], 17)                 # 17.5 ← 17
        self.assertEqual(self.stock(batch), (75, 17))
        self.assertEqual(StockMovement.objects.filter(movement_type=T.CONVERSION).count(), 1)
        self.assertEqual(self.client.delete(url).status_code, 204)
        self.assertEqual(self.stock(batch), (80, 0))

    def test_cannot_delete_after_small_cartons_sold(self):
        batch = self.make_batch()
        r = self.post_conversion(batch, big=10)                          # 35 كرتونة 1 كجم
        self.assertEqual(self.post_issue(batch, small=30).status_code, 201)
        url = f'/api/conversions/{r.data["id"]}/'
        self.assertEqual(self.client.delete(url).status_code, 400)
        self.assertEqual(self.stock(batch), (70, 5))                     # المخزن ما اتغيرش


class IssueTests(InventoryBaseTest):

    def test_client_example_revenue_profit_and_stock(self):
        """10 كراتين (3.5) × 150 + 20 كرتونة (1 كجم) × 90 = 3300 جنيه"""
        batch = self.make_batch()
        self.assertEqual(self.post_conversion(batch, big=10).status_code, 201)   # 35 صغيرة
        r = self.post_issue(batch, big=10, small=20)
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual((r.data['total_big_cartons'], r.data['total_small_cartons']), (10, 20))
        self.assertEqual(D(r.data['total_revenue']), D(3300))
        p = r.data['profit']
        # التكلفة = 10 × 46.875 + 20 × (468.75 ÷ 35) = 736.61
        self.assertEqual(D(p['revenue']), D(3300))
        self.assertEqual(D(p['cost']), D('736.61'))
        self.assertEqual(D(p['profit']), D('2563.39'))
        self.assertEqual(self.stock(batch), (60, 15))
        move = StockMovement.objects.get(reference=r.data['reference'])
        self.assertEqual((move.cartons_big, move.cartons_small), (-10, -20))
        self.assertEqual(move.revenue_value, D(3300))

    def test_big_cartons_only(self):
        batch = self.make_batch()
        r = self.post_issue(batch, big=10)
        self.assertEqual(r.status_code, 201, r.data)
        p = r.data['profit']
        self.assertEqual(D(p['revenue']), D(1500))
        self.assertEqual(D(p['cost']), D('468.75'))                      # 10 × 46.875
        self.assertEqual(D(p['profit']), D('1031.25'))
        self.assertEqual(D(p['percent']), D(220))
        self.assertEqual(self.stock(batch), (70, 0))

    def test_cannot_sell_small_cartons_without_conversion(self):
        batch = self.make_batch()
        self.assertEqual(self.post_issue(batch, small=5).status_code, 400)
        self.assertEqual(Issue.objects.count(), 0)

    def test_requires_some_quantity(self):
        batch = self.make_batch()
        self.assertEqual(self.post_issue(batch, big=0, small=0).status_code, 400)

    def test_cannot_sell_more_than_available(self):
        batch = self.make_batch()
        self.assertEqual(self.post_issue(batch, big=81).status_code, 400)
        self.assertEqual(Issue.objects.count(), 0)                       # مفيش حاجة اتحفظت
        self.assertEqual(self.stock(batch), (80, 0))

    def test_variety_must_match_batch(self):
        batch = self.make_batch()
        other = DateVariety.objects.create(name_ar='صنف تاني', code='OTH')
        payload = self.issue_payload(batch, big=1)
        payload['items'][0]['variety'] = other.id
        self.assertEqual(self.client.post('/api/issues/', payload, format='json').status_code, 400)

    def test_inactive_customer_rejected(self):
        batch = self.make_batch()
        Customer.objects.filter(pk=self.customer.pk).update(is_active=False)
        self.assertEqual(self.post_issue(batch, big=1).status_code, 400)

    def test_both_users_can_edit_and_delete(self):
        batch = self.make_batch()
        self.client.force_authenticate(self.partner)
        r = self.post_issue(batch, big=1)
        self.assertEqual(r.status_code, 201, r.data)
        url = f'/api/issues/{r.data["id"]}/'
        self.assertEqual(self.client.patch(url, {'notes': 'x'}, format='json').status_code, 200)
        self.assertEqual(self.client.delete(url).status_code, 204)

    def test_edit_and_delete_restock(self):
        batch = self.make_batch()
        r = self.post_issue(batch, big=10)
        url = f'/api/issues/{r.data["id"]}/'
        edit = self.client.patch(url, {'items': [{
            'batch': batch.id, 'big_cartons': 5, 'big_price': '150',
            'small_cartons': 0, 'small_price': '90'}]}, format='json')
        self.assertEqual(edit.status_code, 200, edit.data)
        self.assertEqual(self.stock(batch), (75, 0))
        self.assertEqual(StockMovement.objects.filter(reference=r.data['reference']).count(), 1)
        self.assertEqual(self.client.delete(url).status_code, 204)
        self.assertEqual(self.stock(batch), (80, 0))                     # رجعت كلها

    def test_empty_batch_is_not_available(self):
        batch = self.make_batch()
        self.post_issue(batch, big=80)
        self.assertEqual(self.client.get('/api/batches/?available=true').data['count'], 0)
        every = self.client.get('/api/batches/')
        self.assertEqual(every.data['count'], 1)
        self.assertEqual(every.data['results'][0]['balance_big'], 0)

    def test_batch_list_shows_both_balances(self):
        batch = self.make_batch()
        self.post_conversion(batch, big=10)
        self.post_issue(batch, big=10, small=20)
        row = self.client.get('/api/batches/').data['results'][0]
        self.assertEqual((row['balance_big'], row['balance_small']), (60, 15))
        self.assertEqual((row['received_big'], row['converted_big'], row['converted_small']),
                         (80, 10, 35))
        self.assertEqual((row['issued_big'], row['issued_small']), (10, 20))


class GeneralTests(InventoryBaseTest):

    def test_login_required_for_everything(self):
        self.client.force_authenticate(None)
        for url in ['/api/varieties/', '/api/receipts/', '/api/issues/', '/api/conversions/',
                    '/api/batches/', '/api/customers/', '/api/dashboard/', '/api/reports/']:
            self.assertEqual(self.client.get(url).status_code, 401, url)

    def test_any_user_can_manage_varieties_and_settings(self):
        self.client.force_authenticate(self.partner)
        new = {'name_ar': 'صنف جديد', 'code': 'TST'}
        r = self.client.post('/api/varieties/', new, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        s = self.client.patch('/api/settings/', {'facility_name': 'مخزن'}, format='json')
        self.assertEqual(s.status_code, 200, s.data)

    def test_new_variety_gets_default_min_stock(self):
        r = self.client.post('/api/varieties/', {'name_ar': 'صنف', 'code': 'TST'}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['min_stock'], 200)    # الحد الأدنى 200 كرتونة (3.5 كجم)

    def test_page_size(self):
        for i in range(12):
            DateVariety.objects.create(name_ar=f'صنف {i}', code=f'T{i:02d}')
        default = self.client.get('/api/varieties/')
        self.assertEqual(default.data['count'], 13)
        self.assertEqual(len(default.data['results']), 10)
        everything = self.client.get('/api/varieties/?page_size=100')
        self.assertEqual(len(everything.data['results']), 13)
        