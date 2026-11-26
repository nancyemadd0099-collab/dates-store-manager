from .models import Customer, CustomerPayment
from .tests import D, InventoryBaseTest


class CustomerAccountTests(InventoryBaseTest):

    def setUp(self):
        super().setUp()
        self.batch = self.make_batch()                                              # 40 ماستر
        self.i1 = self.post_issue(self.batch, masters=10, weight='350').data['id']  # 84500 جنيه
        self.i2 = self.post_issue(self.batch, masters=5, weight='175').data['id']   # 42250 جنيه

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
            'items': [{'batch': self.batch.id, 'masters': 1, 'cartons': 0,
                       'weight_kg': '35', 'price_per_master': '8450'}],
        }, format='json')
        return other, r.data['id']

    def test_summary_without_payments(self):
        s = self.account()['summary']
        self.assertEqual(s['sales_count'], 2)
        self.assertEqual(s['total_sales_egp'], D(126750))
        self.assertEqual((s['total_collected_egp'], s['remaining_egp']), (D(0), D(126750)))

    def test_collection_split_across_invoices(self):
        r = self.collect(50000, [(self.i1, 40000), (self.i2, 10000)])
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(D(r.data['unallocated_amount']), D(0))
        acc = self.account()
        a1, a2 = acc['invoices']
        self.assertEqual((a1['paid_egp'], a1['remaining_egp'], a1['status']), (D(40000), D(44500), 'partial'))
        self.assertEqual((a2['paid_egp'], a2['remaining_egp'], a2['status']), (D(10000), D(32250), 'partial'))
        self.assertEqual(acc['summary']['remaining_egp'], D(76750))

    def test_general_collection(self):
        r = self.collect(3000)
        self.assertEqual(D(r.data['unallocated_amount']), D(3000))
        acc = self.account()
        self.assertEqual(acc['summary']['remaining_egp'], D(123750))
        self.assertEqual(acc['summary']['general_payments_egp'], D(3000))
        self.assertEqual([v['remaining_egp'] for v in acc['invoices']], [D(84500), D(42250)])

    def test_fully_paid_invoice(self):
        self.collect(84500, [(self.i1, 84500)])
        self.assertEqual(self.account()['invoices'][0]['status'], 'paid')

    def test_ledger_running_balance(self):
        self.collect(50000, [(self.i1, 40000), (self.i2, 10000)])
        ledger = self.account()['ledger']
        self.assertEqual([row['type'] for row in ledger], ['issue', 'issue', 'payment'])
        self.assertEqual([row['balance'] for row in ledger], [D(84500), D(126750), D(76750)])

    def test_allocation_validation(self):
        other, other_issue = self.other_customer_issue()
        self.assertEqual(self.collect(100000, [(self.i1, 90000)]).status_code, 400)   # أكتر من الفاتورة
        self.assertEqual(self.collect(50000, [(self.i1, 40000), (self.i2, 20000)]).status_code, 400)  # أكتر من التحصيل
        self.assertEqual(self.collect(20000, [(self.i1, 5000), (self.i1, 5000)]).status_code, 400)    # فاتورة مكررة
        self.assertEqual(self.collect(1000, [(other_issue, 1000)]).status_code, 400)  # فاتورة عميل تاني
        self.assertEqual(CustomerPayment.objects.count(), 0)

        self.assertEqual(self.collect(80000, [(self.i1, 80000)]).status_code, 201)
        self.assertEqual(self.collect(5000, [(self.i1, 5000)]).status_code, 400)       # باقي 4500 بس
        self.assertEqual(self.collect(4500, [(self.i1, 4500)]).status_code, 201)

    def test_permissions(self):
        self.client.force_authenticate(self.manager)
        r = self.collect(1000)
        self.assertEqual(r.status_code, 201, r.data)
        url = f'/api/customer-payments/{r.data["id"]}/'
        self.assertEqual(self.client.patch(url, {'notes': 'x'}, format='json').status_code, 403)
        self.assertEqual(self.client.delete(url).status_code, 403)
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.patch(url, {'notes': 'x'}, format='json').status_code, 200)
        self.assertEqual(self.client.delete(url).status_code, 204)
        self.assertEqual(self.account()['summary']['total_collected_egp'], D(0))

    def test_admin_edit_allocations(self):
        p = self.collect(50000, [(self.i1, 40000)]).data
        e = self.client.patch(
            f'/api/customer-payments/{p["id"]}/',
            {'allocations': [{'issue': self.i2, 'amount': '30000'}]}, format='json')
        self.assertEqual(e.status_code, 200, e.data)
        a1, a2 = self.account()['invoices']
        self.assertEqual((a1['remaining_egp'], a2['remaining_egp'], a2['status']),
                         (D(84500), D(12250), 'partial'))

    def test_sale_rules_with_linked_collections(self):
        other, _ = self.other_customer_issue()
        self.collect(10000, [(self.i1, 10000)])
        stock_before = self.batch.current_stock()['cartons']
        url = f'/api/issues/{self.i1}/'
        self.assertEqual(self.client.delete(url).status_code, 400)
        self.assertEqual(self.client.patch(url, {'customer': other.id}, format='json').status_code, 400)
        small = {'items': [{'batch': self.batch.id, 'masters': 1, 'cartons': 0,
                            'weight_kg': '35', 'price_per_master': '8450'}]}   # 8450 أقل من المربوط
        self.assertEqual(self.client.patch(url, small, format='json').status_code, 400)
        self.assertEqual(self.batch.current_stock()['cartons'], stock_before)  # المخزن ما اتغيرش
        self.assertEqual(self.client.patch(url, {'notes': 'تعديل'}, format='json').status_code, 200)

    def test_balances_and_report(self):
        self.collect(50000, [(self.i1, 40000), (self.i2, 10000)])
        rows = self.client.get('/api/customers/balances/').data
        row = [r for r in rows if r['id'] == self.customer.id][0]
        self.assertEqual((row['sales_count'], row['sales_egp'], row['collected_egp'], row['remaining_egp']),
                         (2, D(126750), D(50000), D(76750)))
        report = self.client.get('/api/reports/customer-balances/').data
        self.assertEqual(report['totals']['remaining_egp'], D(76750))



