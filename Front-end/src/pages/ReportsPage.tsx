import { useMemo, useState } from 'react';
import { BarChart3, Printer, FileDown, Warehouse, ArrowDownToLine, ArrowUpFromLine, AlertTriangle, History } from 'lucide-react';
import { useStore } from '@/store/StoreContext';
import PageHeader from '@/components/ui/PageHeader';
import { Card, SectionHeader } from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import { Select } from '@/components/ui/Field';
import { BarChart, DonutChart } from '@/components/ui/Charts';
import {
  computeBatchBalances, computeVarietyBalances, formatDateShort, formatKg,
  inRange, MOVEMENT_TYPE_LABEL, supplierName, totalsForRange, varietyName,
  type DateRange,
} from '@/lib/inventory';

type ReportType =
  | 'inventory_variety'
  | 'inventory_batch'
  | 'incoming'
  | 'outgoing'
  | 'losses'
  | 'returns'
  | 'supplier_history'
  | 'movement_history'
  | 'balance_sheet';

const REPORTS: { id: ReportType; label: string; desc: string; icon: typeof Warehouse }[] = [
  { id: 'inventory_variety', label: 'جرد المخزون بالأصناف', desc: 'الرصيد الحالي لكل صنف', icon: Warehouse },
  { id: 'inventory_batch', label: 'جرد المخزون بالدفعات', desc: 'الرصيد الحالي لكل دفعة', icon: Warehouse },
  { id: 'incoming', label: 'تقرير الوارد', desc: 'الكميات الواردة خلال الفترة', icon: ArrowDownToLine },
  { id: 'outgoing', label: 'تقرير الصادر', desc: 'الكميات الصادرة خلال الفترة', icon: ArrowUpFromLine },
  { id: 'losses', label: 'تقرير الفاقد والتالف', desc: 'الخسائر والتلف خلال الفترة', icon: AlertTriangle },
  { id: 'returns', label: 'المرتجعات والتسويات', desc: 'المرتجعات والتسويات خلال الفترة', icon: AlertTriangle },
  { id: 'supplier_history', label: 'سجل تسليمات الموردين', desc: 'تاريخ استلام الموردين', icon: History },
  { id: 'movement_history', label: 'تقرير سجل الحركات', desc: 'كل حركات المخزون', icon: History },
  { id: 'balance_sheet', label: 'كشف الحركة (افتتاحي/وارد/صادر/ختامي)', desc: 'ميزان الحركة خلال الفترة', icon: BarChart3 },
];

const DEFAULT_RANGE: DateRange = { from: '2026-09-01', to: '2026-10-25' };

export default function ReportsPage() {
  const store = useStore();
  const [report, setReport] = useState<ReportType>('inventory_variety');
  const [from, setFrom] = useState(DEFAULT_RANGE.from);
  const [to, setTo] = useState(DEFAULT_RANGE.to);
  const [varietyFilter, setVarietyFilter] = useState('all');
  const [supplierFilter, setSupplierFilter] = useState('all');

  const range = useMemo(() => ({ from, to }), [from, to]);

  const varietyBalances = useMemo(() => computeVarietyBalances(store.movements), [store.movements]);
  const { balances: batchBalances } = useMemo(() => computeBatchBalances(store.movements), [store.movements]);
  const totals = useMemo(() => totalsForRange(store.movements, range), [store.movements, range]);

  // Filtered movements
  const ranged = useMemo(() => {
    return store.movements.filter((m) => {
      if (m.status !== 'confirmed') return false;
      if (!inRange(m.date, range)) return false;
      if (varietyFilter !== 'all' && m.varietyId !== varietyFilter) return false;
      return true;
    });
  }, [store.movements, range, varietyFilter]);

  function exportCsv(filename: string, rows: (string | number)[][]) {
    const header = rows[0]?.join(',') ?? '';
    const body = rows.slice(1).map((r) => r.map((c) => (typeof c === 'string' && c.includes(',')) ? `"${c}"` : c).join(',')).join('\n');
    const csv = '\uFEFF' + header + '\n' + body;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="التقارير"
        description="تقارير شاملة للمخزون والحركات — مع تصفية حسب الفترة والصنف والمورّد"
        action={
          <>
            <Button variant="secondary" icon={<FileDown className="h-4 w-4" />} onClick={() => exportCsv('report.csv', buildCsv())}>تصدير CSV</Button>
            <Button variant="secondary" icon={<Printer className="h-4 w-4" />} onClick={() => window.print()}>طباعة</Button>
          </>
        }
      />

      {/* Filters */}
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div>
            <label className="label">من تاريخ</label>
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="input" />
          </div>
          <div>
            <label className="label">إلى تاريخ</label>
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="input" />
          </div>
          <div>
            <label className="label">الصنف</label>
            <Select value={varietyFilter} onChange={(e) => setVarietyFilter(e.target.value)}>
              <option value="all">كل الأصناف</option>
              {store.varieties.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
            </Select>
          </div>
          <div>
            <label className="label">المورّد</label>
            <Select value={supplierFilter} onChange={(e) => setSupplierFilter(e.target.value)}>
              <option value="all">كل الموردين</option>
              {store.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </div>
        </div>
      </Card>

      {/* Report selector */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {REPORTS.map((r) => {
          const Icon = r.icon;
          const active = report === r.id;
          return (
            <button
              key={r.id}
              onClick={() => setReport(r.id)}
              className={`card card-hover p-3.5 text-right transition-all ${active ? 'border-palm-400 bg-palm-50 ring-1 ring-palm-300' : ''}`}
            >
              <div className={`mb-2 flex h-9 w-9 items-center justify-center rounded-lg ${active ? 'bg-palm-700 text-cream-50' : 'bg-sage-100 text-palm-700'}`}>
                <Icon className="h-4.5 w-4.5" />
              </div>
              <p className={`text-sm font-semibold ${active ? 'text-palm-900' : 'text-palm-800'}`}>{r.label}</p>
              <p className="mt-0.5 text-[11px] text-sage-500">{r.desc}</p>
            </button>
          );
        })}
      </div>

      {/* Summary cards for period */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs text-sage-600">الوارد (الفترة)</p>
          <p className="mt-1 text-xl font-bold text-palm-700 tabular-nums">{formatKg(totals.incoming)} كجم</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-sage-600">الصادر (الفترة)</p>
          <p className="mt-1 text-xl font-bold text-gold-800 tabular-nums">{formatKg(totals.outgoing)} كجم</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-sage-600">الفاقد (الفترة)</p>
          <p className="mt-1 text-xl font-bold text-red-600 tabular-nums">{formatKg(totals.loss)} كجم</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-sage-600">إجمالي الرصيد الحالي</p>
          <p className="mt-1 text-xl font-bold text-palm-900 tabular-nums">{formatKg(Array.from(varietyBalances.values()).reduce((s, v) => s + v, 0))} كجم</p>
        </Card>
      </div>

      {/* Report body */}
      <Card className="p-5">
        <ReportBody
          report={report}
          range={range}
          varietyBalances={varietyBalances}
          batchBalances={batchBalances}
          ranged={ranged}
          supplierFilter={supplierFilter}
        />
      </Card>

      <p className="text-center text-xs text-sage-400">
        البيانات بيانات نموذجية. تُحسب الأرصدة من الحركات المؤكدة فقط لتفادي الازدواج.
      </p>
    </div>
  );

  function buildCsv(): (string | number)[][] {
    // Re-uses the same data the current report shows.
    switch (report) {
      case 'inventory_variety':
        return [['الصنف', 'الرمز', 'الرصيد (كجم)', 'الحد الأدنى', 'الحالة'],
          ...store.varieties.map((v) => [v.name, v.code, formatKg(varietyBalances.get(v.id) ?? 0), v.minStockThreshold ?? '', v.active ? 'نشط' : 'مؤرشف'])];
      case 'inventory_batch':
        return [['الدفعة', 'الصنف', 'المورّد', 'الوارد', 'الرصيد'],
          ...store.batches.map((b) => [b.batchCode, varietyName(b.varietyId), supplierName(b.supplierId), formatKg(b.receivedKg), formatKg(batchBalances.get(b.batchCode) ?? 0)])];
      case 'incoming':
        return [['المرجع', 'التاريخ', 'الصنف', 'الدفعة', 'الكمية'],
          ...ranged.filter((m) => m.type === 'receipt').map((m) => [m.reference, m.date, varietyName(m.varietyId), m.batchCode ?? '', m.incomingKg])];
      case 'outgoing':
        return [['المرجع', 'التاريخ', 'الصنف', 'الدفعة', 'الكمية'],
          ...ranged.filter((m) => m.type === 'issue').map((m) => [m.reference, m.date, varietyName(m.varietyId), m.batchCode ?? '', m.outgoingKg])];
      case 'losses':
        return [['المرجع', 'التاريخ', 'الصنف', 'الكمية'],
          ...ranged.filter((m) => m.type === 'loss').map((m) => [m.reference, m.date, varietyName(m.varietyId), m.lossAdjustmentKg])];
      case 'returns':
        return [['المرجع', 'التاريخ', 'الصنف', 'الكمية'],
          ...ranged.filter((m) => m.type === 'return' || m.type === 'adjustment').map((m) => [m.reference, m.date, varietyName(m.varietyId), m.lossAdjustmentKg])];
      case 'supplier_history':
        return [['المرجع', 'التاريخ', 'المورّد', 'الإجمالي'],
          ...store.receipts.filter((r) => inRange(r.date, range) && (supplierFilter === 'all' || r.supplierId === supplierFilter)).map((r) => [r.reference, r.date, supplierName(r.supplierId), formatKg(r.lines.reduce((s, l) => s + l.weightKg, 0))])];
      case 'movement_history':
        return [['المرجع', 'التاريخ', 'النوع', 'الصنف', 'وارد', 'صادر', 'فاقد'],
          ...ranged.map((m) => [m.reference, m.date, MOVEMENT_TYPE_LABEL[m.type], varietyName(m.varietyId), m.incomingKg, m.outgoingKg, m.lossAdjustmentKg])];
      case 'balance_sheet':
        return [['الصنف', 'افتتاحي', 'وارد', 'صادر', 'فاقد', 'ختامي'],
          ...store.varieties.map((v) => {
            const ms = ranged.filter((m) => m.varietyId === v.id);
            const opening = (varietyBalances.get(v.id) ?? 0) - ms.reduce((s, m) => s + m.incomingKg - m.outgoingKg - m.lossAdjustmentKg, 0);
            const inc = ms.reduce((s, m) => s + m.incomingKg, 0);
            const out = ms.reduce((s, m) => s + m.outgoingKg, 0);
            const loss = ms.reduce((s, m) => s + m.lossAdjustmentKg, 0);
            return [v.name, formatKg(opening), formatKg(inc), formatKg(out), formatKg(loss), formatKg(opening + inc - out - loss)];
          })];
    }
  }
}

function ReportBody({ report, range, varietyBalances, batchBalances, ranged, supplierFilter }: {
  report: ReportType;
  range: DateRange;
  varietyBalances: Map<string, number>;
  batchBalances: Map<string, number>;
  ranged: import('@/types').Movement[];
  supplierFilter: string;
}) {
  const store = useStore();

  switch (report) {
    case 'inventory_variety': {
      const palette = ['#2d502e', '#386438', '#4a7d49', '#c08f2d', '#d4a73f', '#a47224', '#758b72'];
      const dist = store.varieties
        .map((v, i) => ({ label: v.name, value: Math.max(varietyBalances.get(v.id) ?? 0, 0), color: palette[i % palette.length] }))
        .filter((d) => d.value > 0)
        .sort((a, b) => b.value - a.value);
      return (
        <>
          <SectionHeader title="جرد المخزون بالأصناف" subtitle="الرصيد الحالي لكل صنف" />
          <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead><tr><th>الصنف</th><th>الرصيد (كجم)</th><th>الحد الأدنى</th><th>الحالة</th></tr></thead>
                <tbody>
                  {store.varieties.map((v) => {
                    const b = varietyBalances.get(v.id) ?? 0;
                    const low = v.minStockThreshold && b < v.minStockThreshold;
                    return (
                      <tr key={v.id}>
                        <td className="font-medium">{v.name}</td>
                        <td className={`tabular-nums font-semibold ${low ? 'text-red-600' : 'text-palm-800'}`}>{formatKg(b)}</td>
                        <td>{v.minStockThreshold ? formatKg(v.minStockThreshold) : '—'}</td>
                        <td><Badge tone={v.active ? 'palm' : 'gray'} size="sm">{v.active ? 'نشط' : 'مؤرشف'}</Badge></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div>{dist.length ? <DonutChart data={dist} /> : <p className="py-8 text-center text-sm text-sage-500">لا يوجد رصيد</p>}</div>
          </div>
        </>
      );
    }

    case 'inventory_batch':
      return (
        <>
          <SectionHeader title="جرد المخزون بالدفعات" subtitle="الرصيد المتاح لكل دفعة" />
          <div className="mt-4 overflow-x-auto">
            <table className="table-base">
              <thead><tr><th>الدفعة</th><th>الصنف</th><th>المورّد</th><th>الوارد</th><th>الرصيد المتاح</th></tr></thead>
              <tbody>
                {store.batches.map((b) => (
                  <tr key={b.batchCode}>
                    <td className="font-mono text-xs" dir="ltr">{b.batchCode}</td>
                    <td>{varietyName(b.varietyId)}</td>
                    <td>{supplierName(b.supplierId)}</td>
                    <td className="tabular-nums">{formatKg(b.receivedKg)}</td>
                    <td className="tabular-nums font-semibold text-palm-800">{formatKg(batchBalances.get(b.batchCode) ?? 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      );

    case 'incoming': {
      const rows = ranged.filter((m) => m.type === 'receipt');
      const total = rows.reduce((s, m) => s + m.incomingKg, 0);
      return (
        <>
          <SectionHeader title="تقرير الوارد" subtitle={`${formatDateShort(range.from)} — ${formatDateShort(range.to)}`} />
          <div className="mb-4 rounded-lg bg-palm-50 px-4 py-3 text-sm font-medium text-palm-800">إجمالي الوارد: <span className="font-bold">{formatKg(total)} كجم</span></div>
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead><tr><th>المرجع</th><th>التاريخ</th><th>الصنف</th><th>الدفعة</th><th>الكمية</th></tr></thead>
              <tbody>
                {rows.map((m) => (
                  <tr key={m.id}>
                    <td className="font-mono text-xs" dir="ltr">{m.reference}</td>
                    <td className="text-xs text-sage-600">{formatDateShort(m.date)}</td>
                    <td>{varietyName(m.varietyId)}</td>
                    <td className="font-mono text-xs" dir="ltr">{m.batchCode}</td>
                    <td className="tabular-nums font-semibold">{formatKg(m.incomingKg)} كجم</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      );
    }

    case 'outgoing': {
      const rows = ranged.filter((m) => m.type === 'issue');
      const total = rows.reduce((s, m) => s + m.outgoingKg, 0);
      return (
        <>
          <SectionHeader title="تقرير الصادر" subtitle={`${formatDateShort(range.from)} — ${formatDateShort(range.to)}`} />
          <div className="mb-4 rounded-lg bg-gold-50 px-4 py-3 text-sm font-medium text-gold-800">إجمالي الصادر: <span className="font-bold">{formatKg(total)} كجم</span></div>
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead><tr><th>المرجع</th><th>التاريخ</th><th>الصنف</th><th>الدفعة</th><th>الكمية</th></tr></thead>
              <tbody>
                {rows.map((m) => (
                  <tr key={m.id}>
                    <td className="font-mono text-xs" dir="ltr">{m.reference}</td>
                    <td className="text-xs text-sage-600">{formatDateShort(m.date)}</td>
                    <td>{varietyName(m.varietyId)}</td>
                    <td className="font-mono text-xs" dir="ltr">{m.batchCode}</td>
                    <td className="tabular-nums font-semibold text-gold-800">{formatKg(m.outgoingKg)} كجم</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      );
    }

    case 'losses': {
      const rows = ranged.filter((m) => m.type === 'loss');
      return (
        <>
          <SectionHeader title="تقرير الفاقد والتالف" subtitle={`${formatDateShort(range.from)} — ${formatDateShort(range.to)}`} />
          <div className="mt-4 overflow-x-auto">
            <table className="table-base">
              <thead><tr><th>المرجع</th><th>التاريخ</th><th>الصنف</th><th>الدفعة</th><th>الكمية</th><th>المرجعية</th></tr></thead>
              <tbody>
                {rows.map((m) => (
                  <tr key={m.id}>
                    <td className="font-mono text-xs" dir="ltr">{m.reference}</td>
                    <td className="text-xs text-sage-600">{formatDateShort(m.date)}</td>
                    <td>{varietyName(m.varietyId)}</td>
                    <td className="font-mono text-xs" dir="ltr">{m.batchCode ?? '—'}</td>
                    <td className="tabular-nums text-red-600">{formatKg(m.lossAdjustmentKg)} كجم</td>
                    <td className="text-xs">{m.documentRef ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      );
    }

    case 'returns': {
      const rows = ranged.filter((m) => m.type === 'return' || m.type === 'adjustment');
      return (
        <>
          <SectionHeader title="المرتجعات والتسويات" subtitle={`${formatDateShort(range.from)} — ${formatDateShort(range.to)}`} />
          <div className="mt-4 overflow-x-auto">
            <table className="table-base">
              <thead><tr><th>المرجع</th><th>التاريخ</th><th>النوع</th><th>الصنف</th><th>الكمية</th></tr></thead>
              <tbody>
                {rows.map((m) => (
                  <tr key={m.id}>
                    <td className="font-mono text-xs" dir="ltr">{m.reference}</td>
                    <td className="text-xs text-sage-600">{formatDateShort(m.date)}</td>
                    <td>{MOVEMENT_TYPE_LABEL[m.type]}</td>
                    <td>{varietyName(m.varietyId)}</td>
                    <td className="tabular-nums">{formatKg(m.lossAdjustmentKg)} كجم</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      );
    }

    case 'supplier_history': {
      const receipts = store.receipts.filter((r) => inRange(r.date, range) && (supplierFilter === 'all' || r.supplierId === supplierFilter));
      return (
        <>
          <SectionHeader title="سجل تسليمات الموردين" subtitle={`${formatDateShort(range.from)} — ${formatDateShort(range.to)}`} />
          <div className="mt-4 overflow-x-auto">
            <table className="table-base">
              <thead><tr><th>المرجع</th><th>التاريخ</th><th>المورّد</th><th>عدد الأصناف</th><th>الإجمالي</th><th>الحالة</th></tr></thead>
              <tbody>
                {receipts.map((r) => (
                  <tr key={r.id}>
                    <td className="font-mono text-xs" dir="ltr">{r.reference}</td>
                    <td className="text-xs text-sage-600">{formatDateShort(r.date)}</td>
                    <td>{supplierName(r.supplierId)}</td>
                    <td>{r.lines.length}</td>
                    <td className="tabular-nums font-semibold">{formatKg(r.lines.reduce((s, l) => s + l.weightKg, 0))} كجم</td>
                    <td><Badge tone={r.status === 'confirmed' ? 'palm' : 'gold'} size="sm">{r.status === 'confirmed' ? 'مؤكد' : 'مسودة'}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      );
    }

    case 'movement_history':
      return (
        <>
          <SectionHeader title="تقرير سجل الحركات" subtitle={`${formatDateShort(range.from)} — ${formatDateShort(range.to)}`} />
          <div className="mt-4 overflow-x-auto">
            <table className="table-base">
              <thead><tr><th>المرجع</th><th>التاريخ</th><th>النوع</th><th>الصنف</th><th>وارد</th><th>صادر</th><th>فاقد</th></tr></thead>
              <tbody>
                {ranged.map((m) => (
                  <tr key={m.id}>
                    <td className="font-mono text-xs" dir="ltr">{m.reference}</td>
                    <td className="text-xs text-sage-600">{formatDateShort(m.date)}</td>
                    <td>{MOVEMENT_TYPE_LABEL[m.type]}</td>
                    <td>{varietyName(m.varietyId)}</td>
                    <td className="tabular-nums text-palm-700">{m.incomingKg || '—'}</td>
                    <td className="tabular-nums text-gold-700">{m.outgoingKg || '—'}</td>
                    <td className="tabular-nums text-red-600">{m.lossAdjustmentKg || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      );

    case 'balance_sheet': {
      const rows = store.varieties.map((v) => {
        const ms = ranged.filter((m) => m.varietyId === v.id);
        const closing = varietyBalances.get(v.id) ?? 0;
        const inc = ms.reduce((s, m) => s + m.incomingKg, 0);
        const out = ms.reduce((s, m) => s + m.outgoingKg, 0);
        const loss = ms.reduce((s, m) => s + m.lossAdjustmentKg, 0);
        const opening = closing - inc + out + loss;
        return { v, opening, inc, out, loss, closing };
      });
      const totalOpen = rows.reduce((s, r) => s + r.opening, 0);
      const totalIn = rows.reduce((s, r) => s + r.inc, 0);
      const totalOut = rows.reduce((s, r) => s + r.out, 0);
      const totalLoss = rows.reduce((s, r) => s + r.loss, 0);
      const totalClose = rows.reduce((s, r) => s + r.closing, 0);
      return (
        <>
          <SectionHeader title="كشف الحركة" subtitle={`افتتاحي/وارد/صادر/فاقد/ختامي — ${formatDateShort(range.from)} — ${formatDateShort(range.to)}`} />
          <div className="mt-4 overflow-x-auto">
            <table className="table-base">
              <thead><tr><th>الصنف</th><th>افتتاحي</th><th>وارد</th><th>صادر</th><th>فاقد/تسوية</th><th>ختامي</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.v.id}>
                    <td className="font-medium">{r.v.name}</td>
                    <td className="tabular-nums">{formatKg(r.opening)}</td>
                    <td className="tabular-nums text-palm-700">{formatKg(r.inc)}</td>
                    <td className="tabular-nums text-gold-700">{formatKg(r.out)}</td>
                    <td className="tabular-nums text-red-600">{formatKg(r.loss)}</td>
                    <td className="tabular-nums font-bold text-palm-900">{formatKg(r.closing)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-sage-50 font-bold">
                <tr>
                  <td>الإجمالي</td>
                  <td className="tabular-nums">{formatKg(totalOpen)}</td>
                  <td className="tabular-nums text-palm-700">{formatKg(totalIn)}</td>
                  <td className="tabular-nums text-gold-700">{formatKg(totalOut)}</td>
                  <td className="tabular-nums text-red-600">{formatKg(totalLoss)}</td>
                  <td className="tabular-nums">{formatKg(totalClose)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <div className="mt-5">
            <BarChart
              data={[
                { label: 'افتتاحي', value: totalOpen, color: '#758b72' },
                { label: 'وارد', value: totalIn, color: '#386438' },
                { label: 'صادر', value: totalOut, color: '#c08f2d' },
                { label: 'فاقد', value: totalLoss, color: '#dc2626' },
                { label: 'ختامي', value: totalClose, color: '#2d502e' },
              ]}
              formatValue={(n) => formatKg(n)}
            />
          </div>
        </>
      );
    }
  }
}
