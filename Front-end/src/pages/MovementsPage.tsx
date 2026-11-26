import { useMemo, useState } from 'react';
import { Search, History, Printer, Eye } from 'lucide-react';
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
import {
  formatDateShort, formatDateTime, formatKg, MOVEMENT_TYPE_LABEL, userName, varietyName,
} from '@/lib/inventory';
import type { Movement } from '@/types';

const PAGE_SIZE = 12;
const TYPES = ['receipt', 'issue', 'loss', 'return', 'adjustment'];
const STATUSES = ['confirmed', 'draft', 'cancelled'];

export default function MovementsPage() {
  const store = useStore();
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [varietyFilter, setVarietyFilter] = useState('all');
  const [userFilter, setUserFilter] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [view, setView] = useState<Movement | null>(null);

  const filtered = useMemo(() => {
    let list = store.movements.filter((m) =>
      m.reference.toLowerCase().includes(search.trim().toLowerCase()) ||
      (m.batchCode ?? '').toLowerCase().includes(search.trim().toLowerCase()),
    );
    if (typeFilter !== 'all') list = list.filter((m) => m.type === typeFilter);
    if (statusFilter !== 'all') list = list.filter((m) => m.status === statusFilter);
    if (varietyFilter !== 'all') list = list.filter((m) => m.varietyId === varietyFilter);
    if (userFilter !== 'all') list = list.filter((m) => m.recordedById === userFilter);
    if (from) list = list.filter((m) => m.date >= from);
    if (to) list = list.filter((m) => m.date <= to);
    return list.sort((a, b) => (a.date < b.date ? 1 : -1));
  }, [store.movements, search, typeFilter, statusFilter, varietyFilter, userFilter, from, to]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const rows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const columns: Column<Movement>[] = [
    { key: 'ref', header: 'المرجع', render: (m) => <span className="font-mono text-xs font-semibold text-palm-800" dir="ltr">{m.reference}</span> },
    { key: 'date', header: 'التاريخ', render: (m) => <span className="text-xs text-sage-600">{formatDateShort(m.date)}</span> },
    {
      key: 'type', header: 'النوع',
      render: (m) => <Badge tone={m.type === 'receipt' ? 'palm' : m.type === 'issue' ? 'gold' : m.type === 'loss' ? 'red' : m.type === 'return' ? 'olive' : 'blue'} size="sm">{MOVEMENT_TYPE_LABEL[m.type]}</Badge>,
    },
    { key: 'variety', header: 'الصنف', render: (m) => varietyName(m.varietyId) },
    { key: 'batch', header: 'الدفعة', render: (m) => <span className="font-mono text-xs" dir="ltr">{m.batchCode ?? '—'}</span> },
    { key: 'in', header: 'وارد', render: (m) => <span className="tabular-nums text-palm-700">{m.incomingKg ? formatKg(m.incomingKg) : '—'}</span> },
    { key: 'out', header: 'صادر', render: (m) => <span className="tabular-nums text-gold-700">{m.outgoingKg ? formatKg(m.outgoingKg) : '—'}</span> },
    { key: 'loss', header: 'فاقد/تسوية', render: (m) => <span className="tabular-nums text-red-600">{m.lossAdjustmentKg ? formatKg(m.lossAdjustmentKg) : '—'}</span> },
    { key: 'by', header: 'المستخدم', render: (m) => <span className="text-xs text-sage-600">{userName(m.recordedById)}</span> },
    { key: 'status', header: 'الحالة', render: (m) => <Badge tone={m.status === 'confirmed' ? 'palm' : m.status === 'draft' ? 'gold' : 'red'} size="sm">{m.status === 'confirmed' ? 'مؤكد' : m.status === 'draft' ? 'مسودة' : 'ملغى'}</Badge> },
    {
      key: 'actions', header: '', align: 'left',
      render: (m) => (
        <button onClick={(e) => { e.stopPropagation(); setView(m); }} className="rounded-md p-1.5 text-sage-500 hover:bg-sage-100 hover:text-palm-700" title="عرض">
          <Eye className="h-4 w-4" />
        </button>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="سجل الحركات"
        description="دفتر حركة المخزون الكامل — قابل للبحث والتصفية والطباعة"
        action={<Button variant="secondary" icon={<Printer className="h-4 w-4" />} onClick={() => window.print()}>طباعة</Button>}
        filters={
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex-1 min-w-[200px]">
                <TextInput icon={<Search className="h-4 w-4" />} placeholder="بحث بالمرجع أو الدفعة…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
              </div>
              <Select value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }} className="w-32">
                <option value="all">كل الأنواع</option>
                {TYPES.map((t) => <option key={t} value={t}>{MOVEMENT_TYPE_LABEL[t]}</option>)}
              </Select>
              <Select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} className="w-32">
                <option value="all">كل الحالات</option>
                {STATUSES.map((s) => <option key={s} value={s}>{s === 'confirmed' ? 'مؤكد' : s === 'draft' ? 'مسودة' : 'ملغى'}</option>)}
              </Select>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Select value={varietyFilter} onChange={(e) => { setVarietyFilter(e.target.value); setPage(1); }} className="w-40">
                <option value="all">كل الأصناف</option>
                {store.varieties.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
              </Select>
              <Select value={userFilter} onChange={(e) => { setUserFilter(e.target.value); setPage(1); }} className="w-40">
                <option value="all">كل المستخدمين</option>
                {store.users.map((u) => <option key={u.id} value={u.id}>{u.displayName}</option>)}
              </Select>
              <TextInput type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} className="w-40" />
              <TextInput type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} className="w-40" />
            </div>
          </div>
        }
      />

      <Card>
        {filtered.length === 0 ? (
          <EmptyState icon={<History className="h-7 w-7" />} title="لا توجد حركات" description="لا توجد حركات مطابقة لعوامل التصفية" />
        ) : (
          <>
            <DataTable columns={columns} rows={rows} onRowClick={(m) => setView(m)} />
            <Pagination page={currentPage} pageCount={pageCount} onChange={setPage} total={filtered.length} pageSize={PAGE_SIZE} />
          </>
        )}
      </Card>

      <Modal
        open={!!view}
        onClose={() => setView(null)}
        title={view?.reference ?? ''}
        subtitle={view ? `${MOVEMENT_TYPE_LABEL[view.type]} — ${formatDateShort(view.date)}` : ''}
        size="md"
        footer={<Button variant="secondary" onClick={() => setView(null)}>إغلاق</Button>}
      >
        {view && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Info label="النوع" value={MOVEMENT_TYPE_LABEL[view.type]} />
              <Info label="الصنف" value={varietyName(view.varietyId)} />
              <Info label="الدفعة" value={view.batchCode ?? '—'} />
              <Info label="التاريخ" value={formatDateTime(view.date)} />
              <Info label="وارد" value={view.incomingKg ? `${formatKg(view.incomingKg)} كجم` : '—'} />
              <Info label="صادر" value={view.outgoingKg ? `${formatKg(view.outgoingKg)} كجم` : '—'} />
              <Info label="فاقد/تسوية" value={view.lossAdjustmentKg ? `${formatKg(view.lossAdjustmentKg)} كجم` : '—'} />
              <Info label="الحالة" value={view.status === 'confirmed' ? 'مؤكد' : view.status === 'draft' ? 'مسودة' : 'ملغى'} />
              <Info label="مستند مرجعي" value={view.documentRef ?? '—'} />
              <Info label="سجّله" value={userName(view.recordedById)} />
            </div>
            {view.notes && <div className="rounded-lg bg-cream-50 p-3 text-sm text-sage-700">{view.notes}</div>}
          </div>
        )}
      </Modal>
    </div>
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
