import { useMemo, useState } from 'react';
import { Search, Warehouse, Eye, Printer } from 'lucide-react';
import { useStore } from '@/store/StoreContext';
import PageHeader from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import EmptyState from '@/components/ui/EmptyState';
import Pagination from '@/components/ui/Pagination';
import DataTable, { type Column } from '@/components/ui/DataTable';
import { Select, TextInput } from '@/components/ui/Field';
import Modal from '@/components/ui/Modal';
import { computeBatchBalances, formatDateShort, formatKg, supplierName, varietyName, MOVEMENT_TYPE_LABEL } from '@/lib/inventory';

const PAGE_SIZE = 10;

interface BatchRow {
  batchCode: string;
  varietyId: string;
  supplierId: string;
  receiptDate: string;
  receivedKg: number;
  issuedKg: number;
  lossKg: number;
  balance: number;
  qualityGrade?: string;
}

export default function InventoryPage() {
  const store = useStore();
  const [search, setSearch] = useState('');
  const [varietyFilter, setVarietyFilter] = useState('all');
  const [supplierFilter, setSupplierFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [viewBatch, setViewBatch] = useState<BatchRow | null>(null);

  const { balances: batchBalances, received: batchReceived } = useMemo(
    () => computeBatchBalances(store.movements), [store.movements],
  );

  const rows = useMemo<BatchRow[]>(() => {
    const byCode = new Map<string, BatchRow>();
    for (const b of store.batches) {
      byCode.set(b.batchCode, {
        batchCode: b.batchCode, varietyId: b.varietyId, supplierId: b.supplierId,
        receiptDate: b.receiptDate, receivedKg: b.receivedKg, issuedKg: 0, lossKg: 0,
        balance: batchBalances.get(b.batchCode) ?? 0, qualityGrade: b.qualityGrade,
      });
    }
    // accumulate issued & loss per batch from movements
    for (const m of store.movements) {
      if (m.status !== 'confirmed' || !m.batchCode) continue;
      const row = byCode.get(m.batchCode);
      if (!row) continue;
      if (m.type === 'issue') row.issuedKg += m.outgoingKg;
      else if (m.type === 'loss' || m.type === 'return' || m.type === 'adjustment') row.lossKg += m.lossAdjustmentKg;
    }
    return Array.from(byCode.values());
  }, [store.batches, store.movements, batchBalances]);

  const filtered = useMemo(() => {
    let list = rows.filter((r) =>
      r.batchCode.toLowerCase().includes(search.trim().toLowerCase()),
    );
    if (varietyFilter !== 'all') list = list.filter((r) => r.varietyId === varietyFilter);
    if (supplierFilter !== 'all') list = list.filter((r) => r.supplierId === supplierFilter);
    return list.sort((a, b) => b.balance - a.balance);
  }, [rows, search, varietyFilter, supplierFilter]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const tableRows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const totalBalance = filtered.reduce((s, r) => s + r.balance, 0);

  const columns: Column<BatchRow>[] = [
    { key: 'batch', header: 'رمز الدفعة', render: (r) => <span className="font-mono text-xs font-semibold text-palm-800" dir="ltr">{r.batchCode}</span> },
    { key: 'variety', header: 'الصنف', render: (r) => <span className="font-semibold">{varietyName(r.varietyId)}</span> },
    { key: 'supplier', header: 'المورّد', render: (r) => supplierName(r.supplierId) },
    { key: 'date', header: 'تاريخ الاستلام', render: (r) => <span className="text-xs text-sage-600">{formatDateShort(r.receiptDate)}</span> },
    { key: 'received', header: 'الوارد', render: (r) => <span className="tabular-nums">{formatKg(r.receivedKg)}</span> },
    { key: 'issued', header: 'الصادر', render: (r) => <span className="tabular-nums text-gold-700">{formatKg(r.issuedKg)}</span> },
    { key: 'loss', header: 'فاقد/تسوية', render: (r) => <span className="tabular-nums text-red-600">{formatKg(r.lossKg)}</span> },
    {
      key: 'balance', header: 'الرصيد المتاح',
      render: (r) => <span className={`tabular-nums font-bold ${r.balance < 0 ? 'text-red-600' : 'text-palm-800'}`}>{formatKg(r.balance)} كجم</span>,
    },
    { key: 'grade', header: 'الجودة', render: (r) => r.qualityGrade ? <Badge tone="olive" size="sm">{r.qualityGrade}</Badge> : '—' },
    {
      key: 'actions', header: '', align: 'left',
      render: (r) => (
        <button onClick={() => setViewBatch(r)} className="rounded-md p-1.5 text-sage-500 hover:bg-sage-100 hover:text-palm-700" title="تتبع">
          <Eye className="h-4 w-4" />
        </button>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="رصيد المخزن والدفعات"
        description="عرض الأرصدة الحالية لكل دفعة مع تتبع كامل من الاستلام حتى الصادر والفاقد"
        filters={
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex-1 min-w-[200px]">
              <TextInput icon={<Search className="h-4 w-4" />} placeholder="بحث برمز الدفعة…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
            </div>
            <Select value={varietyFilter} onChange={(e) => { setVarietyFilter(e.target.value); setPage(1); }} className="w-40">
              <option value="all">كل الأصناف</option>
              {store.varieties.filter((v) => v.active).map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
            </Select>
            <Select value={supplierFilter} onChange={(e) => { setSupplierFilter(e.target.value); setPage(1); }} className="w-48">
              <option value="all">كل الموردين</option>
              {store.suppliers.filter((s) => s.active).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </div>
        }
      />

      <div className="mb-4 flex items-center justify-between rounded-xl bg-palm-800 px-5 py-3.5 text-cream-50">
        <div className="flex items-center gap-2.5">
          <Warehouse className="h-5 w-5 text-gold-300" />
          <span className="text-sm font-medium">إجمالي رصيد المخزن (الدفعات المعروضة)</span>
        </div>
        <span className="text-xl font-bold tabular-nums text-gold-300">{formatKg(totalBalance)} كجم</span>
      </div>

      <Card>
        {filtered.length === 0 ? (
          <EmptyState icon={<Warehouse className="h-7 w-7" />} title="لا توجد دفعات مطابقة" description="جرّب تعديل عوامل التصفية" />
        ) : (
          <>
            <DataTable columns={columns} rows={tableRows} onRowClick={(r) => setViewBatch(r)} />
            <Pagination page={currentPage} pageCount={pageCount} onChange={setPage} total={filtered.length} pageSize={PAGE_SIZE} />
          </>
        )}
      </Card>

      <BatchTraceModal batch={viewBatch} onClose={() => setViewBatch(null)} />
    </div>
  );
}

function BatchTraceModal({ batch, onClose }: { batch: BatchRow | null; onClose: () => void }) {
  const store = useStore();
  if (!batch) return null;

  const movements = store.movements
    .filter((m) => m.batchCode === batch.batchCode)
    .sort((a, b) => a.date.localeCompare(b.date));

  return (
    <Modal
      open={!!batch}
      onClose={onClose}
      title={`تتبع الدفعة ${batch.batchCode}`}
      subtitle={`${varietyName(batch.varietyId)} — ${supplierName(batch.supplierId)}`}
      size="lg"
      footer={
        <div className="flex w-full items-center justify-between">
          <span className="text-sm text-sage-600">الرصيد الحالي: <span className="font-bold text-palm-800">{formatKg(batch.balance)} كجم</span></span>
          <Button variant="secondary" icon={<Printer className="h-4 w-4" />} onClick={() => window.print()}>طباعة</Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Info label="الوارد" value={`${formatKg(batch.receivedKg)} كجم`} />
          <Info label="الصادر" value={`${formatKg(batch.issuedKg)} كجم`} />
          <Info label="فاقد/تسوية" value={`${formatKg(batch.lossKg)} كجم`} />
          <Info label="تاريخ الاستلام" value={formatDateShort(batch.receiptDate)} />
        </div>
        <div>
          <h4 className="mb-2 text-sm font-bold text-palm-900">السجل الكامل لحركات الدفعة</h4>
          <div className="overflow-x-auto rounded-lg border border-sage-200">
            <table className="table-base">
              <thead><tr><th>المرجع</th><th>النوع</th><th>التاريخ</th><th>وارد</th><th>صادر</th><th>فاقد/تسوية</th><th>الحالة</th></tr></thead>
              <tbody>
                {movements.map((m) => (
                  <tr key={m.id}>
                    <td className="font-mono text-xs" dir="ltr">{m.reference}</td>
                    <td>{MOVEMENT_TYPE_LABEL[m.type]}</td>
                    <td className="text-xs text-sage-500">{formatDateShort(m.date)}</td>
                    <td className="tabular-nums text-palm-700">{m.incomingKg || '—'}</td>
                    <td className="tabular-nums text-gold-700">{m.outgoingKg || '—'}</td>
                    <td className="tabular-nums text-red-600">{m.lossAdjustmentKg || '—'}</td>
                    <td><Badge tone={m.status === 'confirmed' ? 'palm' : 'gold'} size="sm">{m.status === 'confirmed' ? 'مؤكد' : 'مسودة'}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </Modal>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-cream-50 px-3 py-2.5">
      <p className="text-xs text-sage-500">{label}</p>
      <p className="mt-0.5 text-sm font-semibold text-palm-900">{value}</p>
    </div>
  );
}
