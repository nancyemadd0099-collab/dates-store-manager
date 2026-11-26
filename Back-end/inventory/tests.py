from decimal import Decimal

from django.utils import timezone
from rest_framework.test import APITestCase

from accounts.models import User

from .models import (
    Batch, Customer, DateVariety, Issue, ReceiptItem, StockMovement, Supplier,
)


def D(value):
    return Decimal(str(value))


class InventoryBaseTest(APITestCase):

    def setUp(self):
        self.today = timezone.localdate()
        self.admin = User.objects.create_user(
            'admin1', password='Pass#12345x', role=User.Role.ADMIN)
        self.manager = User.objects.create_user(
            'manager1', password='Pass#12345x', role=User.Role.WAREHOUSE_MANAGER)
        self.supplier = Supplier.objects.create(
            name='مورد تجربة', contact_person='مسؤول', phone='0500000000')
        self.customer = Customer.objects.create(name='تاجر تجربة')
        self.variety = DateVariety.objects.create(name_ar='سكري ملكي فاخر', code='SKRF')
        self.client.force_authenticate(self.admin)

    # ---------- دوال مساعدة ----------
    def post_receipt(self, masters=40, weight='1400', price='500', rate='13'):
        return self.client.post('/api/receipts/', {
            'date': str(self.today), 'supplier': self.supplier.id, 'exchange_rate': rate,
            'items': [{'variety': self.variety.id, 'masters': masters,
                       'weight_kg': weight, 'price_per_master': price}],
        }, format='json')

    def make_batch(self, **kwargs):
        r = self.post_receipt(**kwargs)
        self.assertEqual(r.status_code, 201, r.data)
        return ReceiptItem.objects.get(receipt_id=r.data['id']).batch

    def issue_payload(self, batch, masters=0, cartons=0, weight='350', price='8450'):
        return {
            'date': str(self.today), 'customer': self.customer.id,
            'items': [{'batch': batch.id, 'masters': masters, 'cartons': cartons,
                       'weight_kg': weight, 'price_per_master': price}],
        }

    def post_issue(self, batch, **kwargs):
        return self.client.post('/api/issues/', self.issue_payload(batch, **kwargs), format='json')


class ReceiptTests(InventoryBaseTest):

    def test_receipt_updates_stock_immediately(self):
        r = self.client.post('/api/receipts/', {
            'date': str(self.today), 'supplier': self.supplier.id, 'exchange_rate': '13',
            'created_by': self.manager.id,   # لازم يتجاهل: بيتسجل باسم المستخدم الحالي
            'items': [{'variety': self.variety.id, 'masters': 40,
                       'weight_kg': '1400', 'price_per_master': '500'}],
        }, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['reference'], f'REC-{self.today.year}-0001')
        self.assertEqual(r.data['created_by'], self.admin.id)
        self.assertEqual(r.data['total_masters'], 40)
        self.assertEqual(r.data['total_cartons'], 160)               # 40 × 4
        self.assertEqual(D(r.data['total_cost_sar']), D(20000))      # 40 × 500
        self.assertEqual(D(r.data['total_cost_egp']), D(260000))     # × 13

        batch = ReceiptItem.objects.get(receipt_id=r.data['id']).batch
        stock = batch.current_stock()
        self.assertEqual((stock['cartons'], stock['masters']), (160, 40))
        self.assertEqual(stock['weight_kg'], D(1400))
        move = StockMovement.objects.get()
        self.assertEqual(move.cost_value_egp, D(260000))

    def test_exchange_rate_is_required(self):
        r = self.client.post('/api/receipts/', {
            'date': str(self.today), 'supplier': self.supplier.id,
            'items': [{'variety': self.variety.id, 'masters': 4,
                       'weight_kg': '140', 'price_per_master': '500'}],
        }, format='json')
        self.assertEqual(r.status_code, 400)

    def test_manager_can_create_but_not_edit_or_delete(self):
        self.client.force_authenticate(self.manager)
        r = self.post_receipt()
        self.assertEqual(r.status_code, 201, r.data)
        url = f'/api/receipts/{r.data["id"]}/'
        self.assertEqual(self.client.patch(url, {'notes': 'x'}, format='json').status_code, 403)
        self.assertEqual(self.client.delete(url).status_code, 403)

    def test_admin_edit_rebuilds_stock(self):
        r = self.post_receipt()
        url = f'/api/receipts/{r.data["id"]}/'
        edit = self.client.patch(url, {'exchange_rate': '14'}, format='json')
        self.assertEqual(edit.status_code, 200, edit.data)
        self.assertEqual(D(edit.data['total_cost_egp']), D(280000))   # 20000 × 14
        self.assertEqual(StockMovement.objects.count(), 1)            # مفيش حركات مكررة
        self.assertEqual(StockMovement.objects.get().cost_value_egp, D(280000))

        more = self.client.patch(url, {'items': [{
            'variety': self.variety.id, 'masters': 50,
            'weight_kg': '1750', 'price_per_master': '500'}]}, format='json')
        self.assertEqual(more.status_code, 200, more.data)
        self.assertEqual(Batch.objects.get().current_stock()['cartons'], 200)

    def test_cannot_edit_or_delete_after_sale(self):
        batch = self.make_batch()
        receipt_id = ReceiptItem.objects.get(batch=batch).receipt_id
        self.assertEqual(self.post_issue(batch, masters=1, weight='35').status_code, 201)
        url = f'/api/receipts/{receipt_id}/'
        self.assertEqual(self.client.patch(url, {'notes': 'x'}, format='json').status_code, 400)
        self.assertEqual(self.client.delete(url).status_code, 400)
        self.assertEqual(batch.current_stock()['cartons'], 156)   # المخزن ما اتغيرش

    def test_admin_can_delete_unsold_receipt(self):
        r = self.post_receipt()
        self.assertEqual(self.client.delete(f'/api/receipts/{r.data["id"]}/').status_code, 204)
        self.assertEqual(Batch.objects.count(), 0)
        self.assertEqual(StockMovement.objects.count(), 0)

    def test_batch_codes_stay_unique_after_edit_and_delete(self):
        first = self.post_receipt()
        second = self.post_receipt()
        edit = self.client.patch(
            f'/api/receipts/{first.data["id"]}/', {'exchange_rate': '14'}, format='json')
        self.assertEqual(edit.status_code, 200, edit.data)
        self.assertEqual(self.client.delete(f'/api/receipts/{second.data["id"]}/').status_code, 204)
        third = self.post_receipt()
        self.assertEqual(third.status_code, 201, third.data)
        codes = list(Batch.objects.values_list('code', flat=True))
        self.assertEqual(len(codes), len(set(codes)))   # مفيش رمز دفعة متكرر


class IssueTests(InventoryBaseTest):

    def test_profit_and_stock(self):
        """40 ماستر بـ 500 ريال وسعر صرف 13 ← تكلفة الكرتونة 1625 جنيه"""
        batch = self.make_batch()
        r = self.post_issue(batch, masters=10, weight='350')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['total_cartons'], 40)
        p = r.data['profit']
        self.assertEqual(D(p['revenue']), D(84500))    # 10 × 8450
        self.assertEqual(D(p['cost']), D(65000))       # 40 × 1625
        self.assertEqual(D(p['profit']), D(19500))
        self.assertEqual(D(p['percent']), D(30))
        stock = batch.current_stock()
        self.assertEqual((stock['cartons'], stock['masters'], stock['loose_cartons']), (120, 30, 0))
        self.assertEqual(stock['weight_kg'], D(1050))
        move = StockMovement.objects.get(reference=r.data['reference'])
        self.assertEqual(move.cartons, -40)
        self.assertEqual(move.revenue_value, D(84500))
        self.assertEqual(move.cost_value_egp, D(-65000))

    def test_cartons_only(self):
        batch = self.make_batch()
        r = self.post_issue(batch, masters=0, cartons=3, weight='10.5')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['total_cartons'], 3)
        self.assertEqual(D(r.data['total_revenue']), D('6337.50'))    # 3 ÷ 4 × 8450
        self.assertEqual(D(r.data['profit']['percent']), D(30))
        stock = batch.current_stock()
        self.assertEqual((stock['cartons'], stock['masters'], stock['loose_cartons']), (157, 39, 1))

    def test_masters_and_cartons_together(self):
        batch = self.make_batch()
        r = self.post_issue(batch, masters=2, cartons=3, weight='80')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['total_cartons'], 11)                 # (2 × 4) + 3
        self.assertEqual(D(r.data['total_revenue']), D('23237.50'))
        self.assertEqual(batch.current_stock()['cartons'], 149)

    def test_requires_some_quantity(self):
        batch = self.make_batch()
        self.assertEqual(self.post_issue(batch, masters=0, cartons=0).status_code, 400)

    def test_cannot_sell_more_than_available(self):
        batch = self.make_batch()   # 160 كرتونة، 1400 كجم
        self.assertEqual(self.post_issue(batch, masters=41, weight='1400').status_code, 400)
        self.assertEqual(self.post_issue(batch, cartons=161, weight='10').status_code, 400)
        self.assertEqual(self.post_issue(batch, masters=10, weight='5000').status_code, 400)
        self.assertEqual(Issue.objects.count(), 0)                    # مفيش حاجة اتحفظت
        self.assertEqual(batch.current_stock()['cartons'], 160)

    def test_inactive_customer_rejected(self):
        batch = self.make_batch()
        Customer.objects.filter(pk=self.customer.pk).update(is_active=False)
        self.assertEqual(self.post_issue(batch, masters=1, weight='35').status_code, 400)

    def test_manager_can_create_but_not_edit_or_delete(self):
        batch = self.make_batch()
        self.client.force_authenticate(self.manager)
        r = self.post_issue(batch, masters=1, weight='35')
        self.assertEqual(r.status_code, 201, r.data)
        url = f'/api/issues/{r.data["id"]}/'
        self.assertEqual(self.client.patch(url, {'notes': 'x'}, format='json').status_code, 403)
        self.assertEqual(self.client.delete(url).status_code, 403)

    def test_admin_edit_and_delete_restock(self):
        batch = self.make_batch()
        r = self.post_issue(batch, masters=10, weight='350')
        url = f'/api/issues/{r.data["id"]}/'
        edit = self.client.patch(url, {'items': [{
            'batch': batch.id, 'masters': 5, 'cartons': 0,
            'weight_kg': '175', 'price_per_master': '8450'}]}, format='json')
        self.assertEqual(edit.status_code, 200, edit.data)
        self.assertEqual(batch.current_stock()['cartons'], 140)       # 160 − 20
        self.assertEqual(StockMovement.objects.filter(reference=r.data['reference']).count(), 1)
        self.assertEqual(self.client.delete(url).status_code, 204)
        self.assertEqual(batch.current_stock()['cartons'], 160)       # رجعت كلها

    def test_empty_batch_is_not_available(self):
        batch = self.make_batch()
        self.post_issue(batch, masters=40, weight='1400')
        self.assertEqual(self.client.get('/api/batches/?available=true').data['count'], 0)
        every = self.client.get('/api/batches/')
        self.assertEqual(every.data['count'], 1)
        self.assertEqual(every.data['results'][0]['balance_cartons'], 0)

    def test_batch_list_shows_masters_and_cartons(self):
        batch = self.make_batch()
        self.post_issue(batch, cartons=3, weight='10.5')
        row = self.client.get('/api/batches/').data['results'][0]
        self.assertEqual(row['balance_cartons'], 157)
        self.assertEqual((row['balance_masters'], row['balance_loose_cartons']), (39, 1))
        self.assertEqual(D(row['stock_value_egp']), D(157 * 1625))


class GeneralTests(InventoryBaseTest):

    def test_permissions(self):
        self.client.force_authenticate(self.manager)
        self.assertEqual(self.client.get('/api/users/').status_code, 403)
        new = {'name_ar': 'صنف جديد', 'code': 'TST'}
        self.assertEqual(self.client.post('/api/varieties/', new, format='json').status_code, 403)
        self.assertEqual(
            self.client.patch('/api/settings/', {'facility_name': 'س'}, format='json').status_code, 403)
        self.assertEqual(self.client.get('/api/customers/').status_code, 200)
        r = self.client.post('/api/customers/', {'name': 'عميل جديد'}, format='json')
        self.assertEqual(r.status_code, 201, r.data)

    def test_new_variety_gets_default_min_stock(self):
        r = self.client.post('/api/varieties/', {'name_ar': 'صنف', 'code': 'TST'}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['min_stock'], 200)    # الحد الأدنى 200 كرتونة

    def test_page_size(self):
        for i in range(12):
            DateVariety.objects.create(name_ar=f'صنف {i}', code=f'T{i:02d}')
        default = self.client.get('/api/varieties/')
        self.assertEqual(default.data['count'], 13)
        self.assertEqual(len(default.data['results']), 10)
        everything = self.client.get('/api/varieties/?page_size=100')
        self.assertEqual(len(everything.data['results']), 13)




