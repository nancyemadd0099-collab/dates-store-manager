from decimal import Decimal

from .tests import D, InventoryBaseTest


class DashboardAndReportTests(InventoryBaseTest):

    def setUp(self):
        super().setUp()
        # 40 ماستر (160 كرتونة) بـ 500 ريال وسعر صرف 13 ← تكلفة الكرتونة 1625 جنيه
        self.batch = self.make_batch()
        # بيع 10 ماستر (40 كرتونة) بـ 8450 للماستر
        self.post_issue(self.batch, masters=10, weight='350')

    def get_report(self, key, **params):
        r = self.client.get(f'/api/reports/{key}/', params)
        self.assertEqual(r.status_code, 200, r.data)
        return r.data

    def test_dashboard(self):
        d = self.client.get('/api/dashboard/').data
        stock = d['kpis']['current_stock']
        self.assertEqual((stock['cartons'], stock['masters'], stock['loose_cartons']), (120, 30, 0))
        self.assertEqual(stock['weight_kg'], D(1050))
        self.assertEqual(d['kpis']['received']['cartons'], 160)
        self.assertEqual(d['kpis']['issued']['cartons'], 40)
        self.assertEqual(d['profit']['revenue'], D(84500))
        self.assertEqual(d['profit']['cost_of_sold'], D(65000))
        self.assertEqual(d['profit']['net_profit'], D(19500))
        self.assertEqual(d['profit']['profit_percent'], D(30))
        self.assertEqual(d['stock_value']['egp'], D(195000))     # 120 × 1625
        self.assertEqual(d['stock_value']['sar'], D(15000))      # 120 × 125
        self.assertEqual(d['purchases']['egp'], D(260000))
        self.assertEqual(len(d['chart']), 90)

    def test_low_stock_alert(self):
        d = self.client.get('/api/dashboard/').data
        alert = [a for a in d['low_stock'] if a['id'] == self.variety.id][0]
        self.assertEqual((alert['balance_cartons'], alert['min_stock'], alert['shortage']),
                         (120, 200, 80))
        # شحنة كبيرة تعدّي الحد الأدنى (200) ← الإنذار يختفي
        self.make_batch(masters=30, weight='1050')               # +120 كرتونة = 240
        d = self.client.get('/api/dashboard/').data
        self.assertFalse([a for a in d['low_stock'] if a['id'] == self.variety.id])

    def test_report_list_and_csv(self):
        self.assertEqual(len(self.client.get('/api/reports/').data), 10)
        r = self.client.get('/api/reports/receipts/', {'export': 'csv'})
        self.assertEqual(r.status_code, 200)
        self.assertIn('text/csv', r['Content-Type'])
        self.assertTrue(r.content.decode('utf-8-sig').startswith('تاريخ الشحنة'))

    def test_stock_by_variety(self):
        row = self.get_report('stock-by-variety')['rows'][0]
        self.assertEqual((row['cartons'], row['masters'], row['loose_cartons']), (120, 30, 0))
        self.assertEqual(row['value_egp'], D(195000))
        self.assertEqual(row['alert'], 'منخفض')                  # 120 أقل من 200

    def test_receipts_report(self):
        data = self.get_report('receipts')
        row = data['rows'][0]
        self.assertEqual((row['masters'], row['cartons']), (40, 160))
        self.assertEqual(row['total_sar'], D(20000))
        self.assertEqual(row['total_egp'], D(260000))
        self.assertEqual(data['totals']['total_egp'], D(260000))

    def test_issues_report_profit(self):
        data = self.get_report('issues')
        row = data['rows'][0]
        self.assertEqual(row['total_cartons'], 40)
        self.assertEqual((row['revenue'], row['cost'], row['profit']), (D(84500), D(65000), D(19500)))
        self.assertEqual(data['totals']['percent'], D(30))

    def test_profit_loss_by_shipment(self):
        row = self.get_report('profit-loss')['rows'][0]
        self.assertEqual(row['purchased_cartons'], 160)
        self.assertEqual(row['purchase_cost'], D(260000))
        self.assertEqual((row['revenue'], row['cost'], row['profit']), (D(84500), D(65000), D(19500)))
        self.assertEqual(row['percent'], D(30))
        self.assertEqual((row['remaining_cartons'], row['remaining_value']), (120, D(195000)))
        for group in ['supplier', 'customer', 'variety', 'batch', 'month']:
            self.assertEqual(self.get_report('profit-loss', group_by=group)['totals']['profit'], D(19500))

    def test_movement_statement_balances(self):
        row = self.get_report('movement-statement')['rows'][0]
        self.assertEqual(row['opening_cartons'] + row['received_cartons'] - row['issued_cartons'],
                         row['closing_cartons'])
        self.assertEqual(row['closing_cartons'], 120)

    def test_supplier_deliveries_and_movements(self):
        row = self.get_report('supplier-deliveries')['rows'][0]
        self.assertEqual((row['deliveries'], row['masters'], row['total_egp']), (1, 40, D(260000)))
        self.assertEqual(len(self.get_report('movements')['rows']), 2)   # وارد + صادر

    def test_invalid_params_rejected(self):
        self.assertEqual(self.client.get('/api/reports/profit-loss/', {'group_by': 'abc'}).status_code, 400)
        self.assertEqual(self.client.get('/api/reports/receipts/', {'date_from': '2026-13-01'}).status_code, 400)
        self.assertEqual(self.client.get('/api/reports/xyz/').status_code, 404)




