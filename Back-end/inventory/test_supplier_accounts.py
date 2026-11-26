from .models import Supplier, SupplierPayment
from .tests import D, InventoryBaseTest


class SupplierAccountTests(InventoryBaseTest):

    def setUp(self):
        super().setUp()
        self.r1 = self.post_receipt().data['id']                          # 40 × 500 = 20000 ريال
        self.r2 = self.post_receipt(masters=20, weight='700').data['id']  # 20 × 500 = 10000 ريال

    def pay(self, amount, allocations=None, supplier=None):
        return self.client.post('/api/supplier-payments/', {
            'supplier': (supplier or self.supplier).id, 'date': str(self.today),
            'amount': str(amount), 'method': 'bank_transfer', 'notes': '',
            'allocations': [{'receipt': rid, 'amount': str(a)} for rid, a in (allocations or [])],
        }, format='json')

    def account(self):
        r = self.client.get(f'/api/suppliers/{self.supplier.id}/account/')
        self.assertEqual(r.status_code, 200, r.data)
        return r.data

    def other_supplier_receipt(self):
        other = Supplier.objects.create(name='مورد آخر', contact_person='م', phone='0511111111')
        r = self.client.post('/api/receipts/', {
            'date': str(self.today), 'supplier': other.id, 'exchange_rate': '13',
            'items': [{'variety': self.variety.id, 'masters': 4,
                       'weight_kg': '140', 'price_per_master': '500'}],
        }, format='json')
        return other, r.data['id']

    def test_summary_without_payments(self):
        s = self.account()['summary']
        self.assertEqual(s['shipments_count'], 2)
        self.assertEqual(s['total_purchases_sar'], D(30000))
        self.assertEqual(s['total_purchases_egp'], D(390000))        # × 13
        self.assertEqual((s['total_paid_sar'], s['remaining_sar']), (D(0), D(30000)))

    def test_payment_split_across_shipments(self):
        r = self.pay(12000, [(self.r1, 10000), (self.r2, 2000)])
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(D(r.data['allocated_amount']), D(12000))
        self.assertEqual(D(r.data['unallocated_amount']), D(0))
        acc = self.account()
        s1, s2 = acc['shipments']
        self.assertEqual((s1['paid_sar'], s1['remaining_sar'], s1['status']), (D(10000), D(10000), 'partial'))
        self.assertEqual((s2['paid_sar'], s2['remaining_sar'], s2['status']), (D(2000), D(8000), 'partial'))
        self.assertEqual((acc['summary']['total_paid_sar'], acc['summary']['remaining_sar']),
                         (D(12000), D(18000)))

    def test_general_payment_reduces_only_total_balance(self):
        r = self.pay(3000)
        self.assertEqual(D(r.data['unallocated_amount']), D(3000))
        acc = self.account()
        self.assertEqual(acc['summary']['remaining_sar'], D(27000))
        self.assertEqual(acc['summary']['general_payments_sar'], D(3000))
        self.assertEqual([s['remaining_sar'] for s in acc['shipments']], [D(20000), D(10000)])

    def test_fully_paid_shipment(self):
        self.pay(20000, [(self.r1, 20000)])
        self.assertEqual(self.account()['shipments'][0]['status'], 'paid')

    def test_ledger_running_balance(self):
        self.pay(12000, [(self.r1, 10000), (self.r2, 2000)])
        ledger = self.account()['ledger']
        self.assertEqual([row['type'] for row in ledger], ['receipt', 'receipt', 'payment'])
        self.assertEqual([row['balance'] for row in ledger], [D(20000), D(30000), D(18000)])

    def test_allocation_validation(self):
        other, other_receipt = self.other_supplier_receipt()
        self.assertEqual(self.pay(30000, [(self.r1, 25000)]).status_code, 400)   # أكتر من قيمة الشحنة
        self.assertEqual(self.pay(12000, [(self.r1, 10000), (self.r2, 3000)]).status_code, 400)  # أكتر من الدفعة
        self.assertEqual(self.pay(20000, [(self.r1, 5000), (self.r1, 5000)]).status_code, 400)    # شحنة مكررة
        self.assertEqual(self.pay(1000, [(other_receipt, 1000)]).status_code, 400)   # شحنة مورد تاني
        self.assertEqual(SupplierPayment.objects.count(), 0)                         # مفيش حاجة اتحفظت

        self.assertEqual(self.pay(15000, [(self.r1, 15000)]).status_code, 201)
        self.assertEqual(self.pay(6000, [(self.r1, 6000)]).status_code, 400)         # باقي 5000 بس
        self.assertEqual(self.pay(5000, [(self.r1, 5000)]).status_code, 201)

    def test_permissions(self):
        self.client.force_authenticate(self.manager)
        r = self.pay(1000)
        self.assertEqual(r.status_code, 201, r.data)
        url = f'/api/supplier-payments/{r.data["id"]}/'
        self.assertEqual(self.client.patch(url, {'notes': 'x'}, format='json').status_code, 403)
        self.assertEqual(self.client.delete(url).status_code, 403)

        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.patch(url, {'notes': 'x'}, format='json').status_code, 200)
        self.assertEqual(self.client.delete(url).status_code, 204)
        self.assertEqual(self.account()['summary']['total_paid_sar'], D(0))

    def test_admin_edit_allocations(self):
        p = self.pay(12000, [(self.r1, 10000)]).data
        e = self.client.patch(
            f'/api/supplier-payments/{p["id"]}/',
            {'allocations': [{'receipt': self.r2, 'amount': '10000'}]}, format='json')
        self.assertEqual(e.status_code, 200, e.data)
        s1, s2 = self.account()['shipments']
        self.assertEqual((s1['remaining_sar'], s2['remaining_sar'], s2['status']),
                         (D(20000), D(0), 'paid'))

    def test_receipt_rules_with_linked_payments(self):
        other, _ = self.other_supplier_receipt()
        self.pay(10000, [(self.r1, 10000)])
        url = f'/api/receipts/{self.r1}/'
        self.assertEqual(self.client.delete(url).status_code, 400)
        small = {'items': [{'variety': self.variety.id, 'masters': 10,
                            'weight_kg': '350', 'price_per_master': '500'}]}   # 5000 أقل من المربوط
        self.assertEqual(self.client.patch(url, small, format='json').status_code, 400)
        self.assertEqual(self.client.patch(url, {'supplier': other.id}, format='json').status_code, 400)
        self.assertEqual(self.client.patch(url, {'exchange_rate': '14'}, format='json').status_code, 200)

    def test_balances_and_report(self):
        self.pay(12000, [(self.r1, 10000), (self.r2, 2000)])
        rows = self.client.get('/api/suppliers/balances/').data
        row = [r for r in rows if r['id'] == self.supplier.id][0]
        self.assertEqual((row['shipments'], row['purchases_sar'], row['paid_sar'], row['remaining_sar']),
                         (2, D(30000), D(12000), D(18000)))
        report = self.client.get('/api/reports/supplier-balances/').data
        self.assertEqual(report['totals']['remaining_sar'], D(18000))





