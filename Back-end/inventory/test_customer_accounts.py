from .models import Customer, CustomerPayment
from .tests import D, InventoryBaseTest


class CustomerAccountTests(InventoryBaseTest):

    def setUp(self):
        super().setUp()
        self.batch = self.make_batch()                                    # 80 كرتونة (3.5)
        self.i1 = self.post_issue(self.batch, big=10).data['id']         # 1500 جنيه
        self.i2 = self.post_issue(self.batch, big=5).data['id']          # 750 جنيه

    def collect(self, amount, allocations=None, customer=None):
        return self.client.post('/api/customer-payments/', {
            'customer': (customer or self.customer).id, 'date': str(self.today),
            'amount': str(amount), 'method': 'cash', 'notes': '',
            'allocations': [{'issue': iid, 'amount': str(a)} for iid, a in (allocations or [])],
        }, format='json')

    def account(self):
        r = self.client.get(f'/api/customers/{self.customer.id}/account/')
        self.assertEqual(r.status_code, 200, r.data)
        return r.data

    def other_customer_issue(self):
        other = Customer.objects.create(name='عميل آخر')
        r = self.client.post('/api/issues/', {
            'date': str(self.today), 'customer': other.id,
            'items': [{'batch': self.batch.id, 'big_cartons': 1, 'big_price': '150',
                       'small_cartons': 0, 'small_price': '90'}],
        }, format='json')
        return other, r.data['id']

    def test_summary_without_payments(self):
        s = self.account()['summary']
        self.assertEqual(s['sales_count'], 2)
        self.assertEqual(s['total_sales_egp'], D(2250))
        self.assertEqual((s['total_collected_egp'], s['remaining_egp']), (D(0), D(2250)))

    def test_collection_split_across_invoices(self):
        r = self.collect(1000, [(self.i1, 800), (self.i2, 200)])
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(D(r.data['unallocated_amount']), D(0))
        acc = self.account()
        a1, a2 = acc['invoices']
        self.assertEqual((a1['paid_egp'], a1['remaining_egp'], a1['status']), (D(800), D(700), 'partial'))
        self.assertEqual((a2['paid_egp'], a2['remaining_egp'], a2['status']), (D(200), D(550), 'partial'))
        self.assertEqual(acc['summary']['remaining_egp'], D(1250))

    def test_general_collection(self):
        r = self.collect(300)
        self.assertEqual(D(r.data['unallocated_amount']), D(300))
        acc = self.account()
        self.assertEqual(acc['summary']['remaining_egp'], D(1950))
        self.assertEqual(acc['summary']['general_payments_egp'], D(300))
        self.assertEqual([v['remaining_egp'] for v in acc['invoices']], [D(1500), D(750)])

    def test_fully_paid_invoice(self):
        self.collect(1500, [(self.i1, 1500)])
        self.assertEqual(self.account()['invoices'][0]['status'], 'paid')

    def test_ledger_running_balance(self):
        self.collect(1000, [(self.i1, 800), (self.i2, 200)])
        ledger = self.account()['ledger']
        self.assertEqual([row['type'] for row in ledger], ['issue', 'issue', 'payment'])
        self.assertEqual([row['balance'] for row in ledger], [D(1500), D(2250), D(1250)])

    def test_allocation_validation(self):
        other, other_issue = self.other_customer_issue()
        self.assertEqual(self.collect(2000, [(self.i1, 1600)]).status_code, 400)   # أكتر من الفاتورة
        self.assertEqual(self.collect(1000, [(self.i1, 600), (self.i2, 500)]).status_code, 400)  # أكتر من التحصيل
        self.assertEqual(self.collect(1000, [(self.i1, 300), (self.i1, 300)]).status_code, 400)  # فاتورة مكررة
        self.assertEqual(self.collect(100, [(other_issue, 100)]).status_code, 400)  # فاتورة عميل تاني
        self.assertEqual(CustomerPayment.objects.count(), 0)

        self.assertEqual(self.collect(1200, [(self.i1, 1200)]).status_code, 201)
        self.assertEqual(self.collect(400, [(self.i1, 400)]).status_code, 400)      # باقي 300 بس
        self.assertEqual(self.collect(300, [(self.i1, 300)]).status_code, 201)

    def test_both_users_can_edit_and_delete(self):
        self.client.force_authenticate(self.partner)
        r = self.collect(100)
        self.assertEqual(r.status_code, 201, r.data)
        url = f'/api/customer-payments/{r.data["id"]}/'
        self.assertEqual(self.client.patch(url, {'notes': 'x'}, format='json').status_code, 200)
        self.assertEqual(self.client.delete(url).status_code, 204)
        self.assertEqual(self.account()['summary']['total_collected_egp'], D(0))

    def test_admin_edit_allocations(self):
        p = self.collect(1500, [(self.i1, 1000)]).data
        e = self.client.patch(
            f'/api/customer-payments/{p["id"]}/',
            {'allocations': [{'issue': self.i2, 'amount': '500'}]}, format='json')
        self.assertEqual(e.status_code, 200, e.data)
        a1, a2 = self.account()['invoices']
        self.assertEqual((a1['remaining_egp'], a2['remaining_egp'], a2['status']),
                         (D(1500), D(250), 'partial'))

    def test_sale_rules_with_linked_collections(self):
        other, _ = self.other_customer_issue()
        self.collect(500, [(self.i1, 500)])
        stock_before = self.stock(self.batch)
        url = f'/api/issues/{self.i1}/'
        self.assertEqual(self.client.delete(url).status_code, 400)
        self.assertEqual(self.client.patch(url, {'customer': other.id}, format='json').status_code, 400)
        small = {'items': [{'batch': self.batch.id, 'big_cartons': 1, 'big_price': '150',
                            'small_cartons': 0, 'small_price': '90'}]}   # 150 أقل من المربوط 500
        self.assertEqual(self.client.patch(url, small, format='json').status_code, 400)
        self.assertEqual(self.stock(self.batch), stock_before)           # المخزن ما اتغيرش
        self.assertEqual(self.client.patch(url, {'notes': 'تعديل'}, format='json').status_code, 200)

    def test_balances_and_report(self):
        self.collect(1000, [(self.i1, 800), (self.i2, 200)])
        rows = self.client.get('/api/customers/balances/').data
        row = [r for r in rows if r['id'] == self.customer.id][0]
        self.assertEqual((row['sales_count'], row['sales_egp'], row['collected_egp'], row['remaining_egp']),
                         (2, D(2250), D(1000), D(1250)))
        report = self.client.get('/api/reports/customer-balances/').data
        self.assertEqual(report['totals']['remaining_egp'], D(1250))
