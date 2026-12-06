from .tests import D, InventoryBaseTest


class DashboardAndReportTests(InventoryBaseTest):

    def setUp(self):
        super().setUp()
        # 80 كرتونة (3.5) بتكلفة 3750 جنيه
        self.batch = self.make_batch()
        # تحويل 10 كراتين ← 35 كرتونة (1 كجم) بتكلفة تحويل 200 جنيه
        self.post_conversion(self.batch, big=10, cost='200')
        # بيع 10 كراتين (3.5) × 150 + 20 كرتونة (1 كجم) × 90 = 3300
        self.post_issue(self.batch, big=10, small=20)
        # الرصيد دلوقتي: 60 كرتونة (3.5) و15 كرتونة (1 كجم)، وتكلفة المباع 736.61

    def get_report(self, key, **params):
        r = self.client.get(f'/api/reports/{key}/', params)
        self.assertEqual(r.status_code, 200, r.data)
        return r.data

    def test_dashboard(self):
        d = self.client.get('/api/dashboard/').data
        self.assertEqual(d['kpis']['current_stock'], {'big_cartons': 60, 'small_cartons': 15})
        self.assertEqual(d['kpis']['received']['big_cartons'], 80)
        self.assertEqual(d['kpis']['issued'], {'big_cartons': 10, 'small_cartons': 20})
        self.assertEqual(d['kpis']['converted'], {'big_cartons': 10, 'small_cartons': 35})
        self.assertEqual(d['profit']['revenue'], D(3300))
        self.assertEqual(d['profit']['cost_of_sold'], D('736.61'))
        self.assertEqual(d['profit']['conversion_cost'], D(200))
        self.assertEqual(d['profit']['net_profit'], D('2363.39'))        # 3300 − 736.61 − 200
        self.assertEqual(d['stock_value']['egp'], D('3013.39'))          # 3750 − 736.61
        self.assertEqual(d['purchases']['egp'], D(3750))
        self.assertEqual(len(d['chart']), 90)

    def test_low_stock_alert(self):
        d = self.client.get('/api/dashboard/').data
        alert = [a for a in d['low_stock'] if a['id'] == self.variety.id][0]
        self.assertEqual((alert['balance_big'], alert['min_stock'], alert['shortage']),
                         (60, 200, 140))
        # شحنة كبيرة تعدّي الحد الأدنى (200) ← الإنذار يختفي
        self.make_batch(masters=40, price='500')                         # +160 = 220
        d = self.client.get('/api/dashboard/').data
        self.assertFalse([a for a in d['low_stock'] if a['id'] == self.variety.id])

    def test_report_list_and_csv(self):
        self.assertEqual(len(self.client.get('/api/reports/').data), 10)
        r = self.client.get('/api/reports/receipts/', {'export': 'csv'})
        self.assertEqual(r.status_code, 200)
        self.assertIn('text/csv', r['Content-Type'])
        self.assertTrue(r.content.decode('utf-8-sig').startswith('تاريخ الشحنة'))

    def test_report_summary(self):
        s = self.client.get('/api/reports/summary/').data
        self.assertEqual(s['received']['big_cartons'], 80)
        self.assertEqual(s['issued'], {'big_cartons': 10, 'small_cartons': 20})
        self.assertEqual(s['converted']['cost_egp'], D(200))
        self.assertEqual(s['closing_stock'], {'big_cartons': 60, 'small_cartons': 15})

    def test_stock_by_variety(self):
        data = self.get_report('stock-by-variety')
        row = data['rows'][0]
        self.assertEqual((row['big_cartons'], row['small_cartons']), (60, 15))
        self.assertEqual(row['value_egp'], D('3013.39'))
        self.assertEqual(row['alert'], 'منخفض')                         # 60 أقل من 200
        self.assertEqual(data['totals']['big_cartons'], 60)

    def test_stock_by_batch(self):
        row = self.get_report('stock-by-batch')['rows'][0]
        self.assertEqual((row['received_big'], row['converted_big'], row['converted_small']),
                         (80, 10, 35))
        self.assertEqual((row['issued_big'], row['issued_small']), (10, 20))
        self.assertEqual((row['balance_big'], row['balance_small']), (60, 15))

    def test_receipts_report(self):
        data = self.get_report('receipts')
        row = data['rows'][0]
        self.assertEqual((row['masters'], row['cartons']), (20, 80))
        self.assertEqual(row['weight_kg'], D(280))
        self.assertEqual((row['total_sar'], row['total_egp']), (D(250), D(3750)))
        self.assertEqual(data['totals']['total_egp'], D(3750))

    def test_issues_report_profit(self):
        data = self.get_report('issues')
        row = data['rows'][0]
        self.assertEqual((row['big_cartons'], row['small_cartons']), (10, 20))
        self.assertEqual((row['revenue'], row['cost'], row['profit']),
                         (D(3300), D('736.61'), D('2563.39')))
        self.assertEqual(data['totals']['revenue'], D(3300))

    def test_conversions_report(self):
        data = self.get_report('conversions')
        row = data['rows'][0]
        self.assertEqual((row['big_cartons'], row['small_cartons']), (10, 35))
        self.assertEqual(row['conversion_cost_egp'], D(200))
        self.assertEqual(data['totals']['conversion_cost_egp'], D(200))

    def test_profit_loss_by_shipment(self):
        data = self.get_report('profit-loss')
        row = data['rows'][0]
        self.assertEqual((row['sold_big'], row['sold_small']), (10, 20))
        self.assertEqual((row['revenue'], row['cost'], row['conversion_cost']),
                         (D(3300), D('736.61'), D(200)))
        self.assertEqual(row['profit'], D('2363.39'))
        self.assertEqual((row['purchased_big'], row['purchase_cost']), (80, D(3750)))
        self.assertEqual((row['remaining_big'], row['remaining_small']), (60, 15))
        self.assertEqual(row['remaining_value'], D('3013.39'))
        # نفس إجمالي الربح بأي تجميع (العميل والشهر بيحسبوا تكلفة التحويل برضو)
        for group in ['supplier', 'customer', 'variety', 'batch', 'month']:
            totals = self.get_report('profit-loss', group_by=group)['totals']
            self.assertEqual(totals['profit'], D('2363.39'), group)

    def test_movement_statement_balances(self):
        row = self.get_report('movement-statement')['rows'][0]
        self.assertEqual(
            row['opening_big'] + row['received_big'] - row['converted_big'] - row['issued_big'],
            row['closing_big'])
        self.assertEqual(
            row['opening_small'] + row['converted_small'] - row['issued_small'],
            row['closing_small'])
        self.assertEqual((row['closing_big'], row['closing_small']), (60, 15))

    def test_supplier_deliveries_and_movements(self):
        row = self.get_report('supplier-deliveries')['rows'][0]
        self.assertEqual((row['deliveries'], row['masters'], row['total_egp']), (1, 20, D(3750)))
        self.assertEqual(len(self.get_report('movements')['rows']), 3)   # وارد + تحويل + صادر

    def test_invalid_params_rejected(self):
        self.assertEqual(self.client.get('/api/reports/profit-loss/', {'group_by': 'abc'}).status_code, 400)
        self.assertEqual(self.client.get('/api/reports/receipts/', {'date_from': '2026-13-01'}).status_code, 400)
        self.assertEqual(self.client.get('/api/reports/xyz/').status_code, 404)
