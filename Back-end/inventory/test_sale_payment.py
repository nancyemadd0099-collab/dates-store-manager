from accounts.models import ActivityLog

from .models import Customer, CustomerPayment, Issue, Supplier
from .tests import D, InventoryBaseTest


class SalePaymentTests(InventoryBaseTest):
    """المدفوع وقت البيع ← تحصيل تلقائي مربوط بالعملية"""

    def setUp(self):
        super().setUp()
        self.batch = self.make_batch()    # 80 كرتونة (3.5 كجم)

    def sell(self, big=10, paid=None):
        payload = self.issue_payload(self.batch, big=big)    # 10 × 150 = 1500
        if paid is not None:
            payload['paid_amount'] = str(paid)
        return self.client.post('/api/issues/', payload, format='json')

    def test_paid_at_sale_creates_collection(self):
        r = self.sell(paid=500)
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(D(r.data['paid_amount']), D(500))
        self.assertEqual(D(r.data['total_paid']), D(500))
        self.assertEqual(D(r.data['remaining']), D(1000))
        pay = CustomerPayment.objects.get()
        self.assertEqual(
            (pay.customer_id, pay.amount, pay.source_issue_id),
            (self.customer.id, D(500), r.data['id']))
        self.assertEqual(pay.allocations.get().amount, D(500))
        listed = self.client.get('/api/customer-payments/').data['results'][0]
        self.assertEqual(listed['source_issue_reference'], r.data['reference'])

    def test_no_paid_means_no_collection(self):
        r = self.sell()
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(D(r.data['paid_amount']), D(0))
        self.assertEqual(D(r.data['remaining']), D(1500))
        self.assertEqual(CustomerPayment.objects.count(), 0)

    def test_fully_paid(self):
        r = self.sell(paid=1500)
        self.assertEqual(D(r.data['remaining']), D(0))
        acc = self.client.get(f'/api/customers/{self.customer.id}/account/').data
        self.assertEqual(acc['invoices'][0]['status'], 'paid')
        self.assertEqual(D(acc['summary']['remaining_egp']), D(0))

    def test_paid_cannot_exceed_total(self):
        r = self.sell(paid=1600)
        self.assertEqual(r.status_code, 400)
        self.assertEqual(Issue.objects.count(), 0)                # مفيش حاجة اتحفظت
        self.assertEqual(CustomerPayment.objects.count(), 0)
        self.assertEqual(self.stock(self.batch), (80, 0))

    def test_negative_paid_rejected(self):
        self.assertEqual(self.sell(paid=-5).status_code, 400)

    def test_edit_paid_updates_collection(self):
        r = self.sell(paid=500)
        url = f'/api/issues/{r.data["id"]}/'
        edit = self.client.patch(url, {'paid_amount': '800'}, format='json')
        self.assertEqual(edit.status_code, 200, edit.data)
        self.assertEqual(D(edit.data['remaining']), D(700))
        self.assertEqual(CustomerPayment.objects.count(), 1)      # نفس التحصيل اتعدّل
        self.assertEqual(CustomerPayment.objects.get().amount, D(800))
        zero = self.client.patch(url, {'paid_amount': '0'}, format='json')
        self.assertEqual(zero.status_code, 200, zero.data)
        self.assertEqual(CustomerPayment.objects.count(), 0)
        self.assertEqual(D(zero.data['remaining']), D(1500))

    def test_edit_total_below_paid_is_rejected(self):
        r = self.sell(paid=1000)
        url = f'/api/issues/{r.data["id"]}/'
        smaller = {'items': [{'batch': self.batch.id, 'big_cartons': 5, 'big_price': '150',
                              'small_cartons': 0, 'small_price': '90'}]}    # 750 أقل من 1000
        self.assertEqual(self.client.patch(url, smaller, format='json').status_code, 400)
        self.assertEqual(self.stock(self.batch), (70, 0))         # المخزن ما اتغيرش

    def test_edit_customer_moves_collection(self):
        r = self.sell(paid=500)
        other = Customer.objects.create(name='عميل آخر')
        edit = self.client.patch(
            f'/api/issues/{r.data["id"]}/', {'customer': other.id}, format='json')
        self.assertEqual(edit.status_code, 200, edit.data)
        self.assertEqual(CustomerPayment.objects.get().customer_id, other.id)

    def test_delete_issue_removes_its_collection(self):
        r = self.sell(paid=500)
        self.assertEqual(self.client.delete(f'/api/issues/{r.data["id"]}/').status_code, 204)
        self.assertEqual(CustomerPayment.objects.count(), 0)
        self.assertEqual(self.stock(self.batch), (80, 0))

    def test_auto_collection_is_managed_from_the_issue(self):
        self.sell(paid=500)
        url = f'/api/customer-payments/{CustomerPayment.objects.get().id}/'
        self.assertEqual(self.client.patch(url, {'notes': 'x'}, format='json').status_code, 400)
        self.assertEqual(self.client.delete(url).status_code, 400)
        self.assertEqual(CustomerPayment.objects.count(), 1)

    def test_other_collections_still_block_delete(self):
        r = self.sell(paid=500)
        extra = self.client.post('/api/customer-payments/', {
            'customer': self.customer.id, 'date': str(self.today), 'amount': '300',
            'method': 'cash', 'notes': '',
            'allocations': [{'issue': r.data['id'], 'amount': '300'}]}, format='json')
        self.assertEqual(extra.status_code, 201, extra.data)
        got = self.client.get(f'/api/issues/{r.data["id"]}/').data
        self.assertEqual(D(got['remaining']), D(700))             # 1500 − 500 − 300
        self.assertEqual(self.client.delete(f'/api/issues/{r.data["id"]}/').status_code, 400)


class DeleteMasterDataTests(InventoryBaseTest):
    """حذف المورّد والعميل نهائيًا: مسموح بس لو مفيش أي تعامل معاهم"""

    def test_unused_supplier_and_customer_can_be_deleted(self):
        s = Supplier.objects.create(name='مورد فاضي', contact_person='م', phone='0511111111')
        c = Customer.objects.create(name='عميل فاضي')
        self.assertEqual(self.client.delete(f'/api/suppliers/{s.id}/').status_code, 204)
        self.assertEqual(self.client.delete(f'/api/customers/{c.id}/').status_code, 204)
        self.assertFalse(Supplier.objects.filter(pk=s.id).exists())
        self.assertFalse(Customer.objects.filter(pk=c.id).exists())

    def test_supplier_with_receipt_cannot_be_deleted(self):
        self.make_batch()
        r = self.client.delete(f'/api/suppliers/{self.supplier.id}/')
        self.assertEqual(r.status_code, 400)
        self.assertTrue(Supplier.objects.filter(pk=self.supplier.id).exists())

    def test_customer_with_sale_cannot_be_deleted(self):
        batch = self.make_batch()
        self.post_issue(batch, big=1)
        r = self.client.delete(f'/api/customers/{self.customer.id}/')
        self.assertEqual(r.status_code, 400)
        self.assertTrue(Customer.objects.filter(pk=self.customer.id).exists())

    def test_customer_with_collection_cannot_be_deleted(self):
        self.client.post('/api/customer-payments/', {
            'customer': self.customer.id, 'date': str(self.today), 'amount': '100',
            'method': 'cash', 'notes': ''}, format='json')
        self.assertEqual(self.client.delete(f'/api/customers/{self.customer.id}/').status_code, 400)

    def test_supplier_can_be_deleted_after_its_receipt_is_deleted(self):
        r = self.post_receipt()
        self.assertEqual(self.client.delete(f'/api/receipts/{r.data["id"]}/').status_code, 204)
        self.assertEqual(self.client.delete(f'/api/suppliers/{self.supplier.id}/').status_code, 204)

    def test_delete_is_logged(self):
        c = Customer.objects.create(name='عميل فاضي')
        self.client.delete(f'/api/customers/{c.id}/')
        self.assertTrue(ActivityLog.objects.filter(kind='customer', action='delete').exists())
