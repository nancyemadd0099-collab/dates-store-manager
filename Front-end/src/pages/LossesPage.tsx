import { useMemo, useState } from 'react';
import { Plus, Search, AlertTriangle, CheckCircle2, Eye, Printer } from 'lucide-react';
import { useStore } from '@/store/StoreContext';
import { useAuth } from '@/store/AuthContext';
import PageHeader from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import Modal from '@/components/ui/Modal';
import EmptyState from '@/components/ui/EmptyState';
import Pagination from '@/components/ui/Pagination';
import DataTable, { type Column } from '@/components/ui/DataTable';
import { Field, Select, TextInput, Textarea } from '@/components/ui/Field';
import { formatDateShort, formatKg, genReference, userName, varietyName, LOSS_KIND_LABEL } from '@/lib/inventory';
import { toast } from '@/components/ui/Toast';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import type { LossKind, LossRecord } from '@/types';

const PAGE_SIZE = 8;
const KINDS: LossKind[] = ['damaged', 'missing', 'spoilage', 'supplier_return', 'customer_return', 'correction'];

export default function LossesPage() {
  const store = useStore();
  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [viewTarget, setViewTarget] = useState<LossRecord | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<LossRecord | null>(null);

  const nextSeq = useMemo(() => {
    const max = store.losses.map((l) => parseInt(l.reference.split('-').pop() ?? '0', 10)).reduce((m, n) => Math.max(m, n), 0);
    return genReference('LSS', 2026, max + 1);
  }, [store.losses]);

  const filtered = useMemo(() => {
    let list = store.losses.filter((l) =>
      l.reference.toLowerCase().includes(search.trim().toLowerCase()) ||
      l.reason.includes(search.trim()),
    );
    if (kindFilter !== 'all') list = list.filter((l) => l.kind === kindFilter);
    if (statusFilter !== 'all') list = list.filter((l) => l.status === statusFilter);
    return list.sort((a, b) => b.date.localeCompare(a.date));
  }, [store.losses, search, kindFilter, statusFilter]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const rows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  // Totals
  const totals = useMemo(() => {
    let dmg = 0, ret = 0, adj = 0;
    for (const l of store.losses) {
      if (l.status !== 'confirmed') continue;
      if (l.kind === 'correction') adj += l.weightKg;
      else if (l.kind.includes('return')) ret += l.weightKg;
      else dmg += l.weightKg;
    }
    return { dmg, ret, adj };
  }, [store.losses]);

  const columns: Column<LossRecord>[] = [
    { key: 'ref', header: 'المرجع', render: (l) => <span className="font-mono text-xs font-semibold text-palm-800" dir="ltr">{l.reference}</span> },
    { key: 'date', header: 'التاريخ', render: (l) => <span className="text-xs text-sage-600">{formatDateShort(l.date)}</span> },
    {
      key: 'kind', header: 'النوع',
      render: (l) => {
        const tone = l.kind === 'correction' ? 'blue' : l.kind.includes('return') ? 'olive' : 'red';
        return <Badge tone={tone as 'blue' | 'olive' | 'red'} size="sm">{LOSS_KIND_LABEL[l.kind]}</Badge>;
      },
    },
    { key: 'variety', header: 'الصنف', render: (l) => varietyName(l.varietyId) },
    { key: 'batch', header: 'الدفعة', render: (l) => <span className="font-mono text-xs" dir="ltr">{l.batchCode ?? '—'}</span> },
    { key: 'qty', header: 'الكمية', render: (l) => <span className={`tabular-nums font-semibold ${l.weightKg < 0 ? 'text-blue-600' : 'text-red-600'}`}>{formatKg(l.weightKg)} كجم</span> },
    { key: 'reason', header: 'السبب', render: (l) => <span className="text-xs text-sage-600">{l.reason}</span> },
    { key: 'by', header: 'سجّله', render: (l) => <span className="text-xs text-sage-600">{userName(l.recordedById)}</span> },
    { key: 'status', header: 'الحالة', render: (l) => <Badge tone={l.status === 'confirmed' ? 'palm' : 'gold'} size="sm">{l.status === 'confirmed' ? 'مؤكد' : 'مسودة'}</Badge> },
    {
      key: 'actions', header: '', align: 'left',
      render: (l) => (
        <div className="flex items-center justify-end gap-1">
          <button onClick={(e) => { e.stopPropagation(); setViewTarget(l); }} className="rounded-md p-1.5 text-sage-500 hover:bg-sage-100 hover:text-palm-700" title="عرض"><Eye className="h-4 w-4" /></button>
          {l.status === 'draft' && (
            <button onClick={(e) => { e.stopPropagation(); setConfirmTarget(l); }} className="rounded-md p-1.5 text-sage-500 hover:bg-palm-100 hover:text-palm-700" title="اعتماد"><CheckCircle2 className="h-4 w-4" /></button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="الفاقد والتسويات"
        description="تسجيل التالف والمفقود والفساد والمرتجعات وتصحيحات الجرد — مع سجلّ قابل للتدقيق"
        action={<Button icon={<Plus className="h-4 w-4" />} onClick={() => setFormOpen(true)}>تسجيل فاقد/تسوية</Button>}
        filters={
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex-1 min-w-[200px]">
              <TextInput icon={<Search className="h-4 w-4" />} placeholder="بحث بالمرجع أو السبب…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
            </div>
            <Select value={kindFilter} onChange={(e) => { setKindFilter(e.target.value); setPage(1); }} className="w-40">
              <option value="all">كل الأنواع</option>
              {KINDS.map((k) => <option key={k} value={k}>{LOSS_KIND_LABEL[k]}</option>)}
            </Select>
            <Select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} className="w-32">
              <option value="all">كل الحالات</option>
              <option value="draft">مسودة</option>
              <option value="confirmed">مؤكد</option>
            </Select>
          </div>
        }
      />

      {/* Summary cards */}
      <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-sage-600">إجمالي الفاقد/التالف</p>
              <p className="mt-1 text-xl font-bold text-red-600 tabular-nums">{formatKg(totals.dmg)} كجم</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-red-100 text-red-600"><AlertTriangle className="h-5 w-5" /></div>
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-sage-600">إجمالي المرتجعات</p>
              <p className="mt-1 text-xl font-bold text-olive-700 tabular-nums">{formatKg(totals.ret)} كجم</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-olive-100 text-olive-700"><Printer className="h-5 w-5" /></div>
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-sage-600">إجمالي التسويات</p>
              <p className="mt-1 text-xl font-bold text-blue-600 tabular-nums">{formatKg(totals.adj)} كجم</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100 text-blue-600"><CheckCircle2 className="h-5 w-5" /></div>
          </div>
        </Card>
      </div>

      <Card>
        {filtered.length === 0 ? (
          <EmptyState icon={<AlertTriangle className="h-7 w-7" />} title="لا توجد سجلات فاقد" action={<Button icon={<Plus className="h-4 w-4" />} onClick={() => setFormOpen(true)}>تسجيل فاقد</Button>} />
        ) : (
          <>
            <DataTable columns={columns} rows={rows} onRowClick={(l) => setViewTarget(l)} />
            <Pagination page={currentPage} pageCount={pageCount} onChange={setPage} total={filtered.length} pageSize={PAGE_SIZE} />
          </>
        )}
      </Card>

      <LossFormModal
        open={formOpen}
        nextRef={nextSeq}
        onClose={() => setFormOpen(false)}
        onSaved={(ref, status) => { toast('success', 'تم التسجيل', `أُنشئ ${ref} (${status === 'confirmed' ? 'مؤكد' : 'مسودة'})`); setFormOpen(false); }}
      />

      <LossViewModal open={!!viewTarget} loss={viewTarget} onClose={() => setViewTarget(null)} />

      <ConfirmDialog
        open={!!confirmTarget}
        title="اعتماد سجل الفاقد/التسوية"
        description={`سيتم اعتماد «${confirmTarget?.reference ?? ''}» وتحديث الرصيد. لا يمكن حذفه لاحقًا.`}
        confirmLabel="اعتماد"
        onConfirm={() => {
          if (confirmTarget) { store.confirmLoss(confirmTarget.id); toast('success', 'تم الاعتماد', `أُعتمد ${confirmTarget.reference}`); }
          setConfirmTarget(null);
        }}
        onClose={() => setConfirmTarget(null)}
      />
    </div>
  );
}

// ---- Form ----
function LossFormModal({ open, nextRef, onClose, onSaved }: {
  open: boolean;
  nextRef: string;
  onClose: () => void;
  onSaved: (ref: string, status: 'draft' | 'confirmed') => void;
}) {
  const store = useStore();
  const { user } = useAuth();
  const activeVarieties = store.varieties.filter((v) => v.active);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [kind, setKind] = useState<LossKind>('damaged');
  const [varietyId, setVarietyId] = useState(activeVarieties[0]?.id ?? '');
  const [batchCode, setBatchCode] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  useMemo(() => {
    if (open) {
      setDate(new Date().toISOString().slice(0, 10));
      setKind('damaged'); setVarietyId(activeVarieties[0]?.id ?? ''); setBatchCode('');
      setWeightKg(''); setReason(''); setNotes(''); setErrors({});
    }
  }, [open]);

  const batches = store.batches.filter((b) => b.varietyId === varietyId);

  function validate() {
    const errs: Record<string, string> = {};
    if (!varietyId) errs.variety = 'الصنف مطلوب';
    if (!weightKg || Number(weightKg) === 0) errs.weight = 'الكمية مطلوبة (أكبر أو أقل من صفر)';
    if (!reason.trim()) errs.reason = 'السبب مطلوب';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  }

  function save(status: 'draft' | 'confirmed') {
    if (!validate()) { toast('error', 'توجد حقول ناقصة'); return; }
    store.addLoss({
      reference: nextRef, date, kind, varietyId,
      batchCode: batchCode || undefined, weightKg: Number(weightKg),
      reason: reason.trim(), notes: notes || undefined,
      recordedById: user!.id, status,
    });
    onSaved(nextRef, status);
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="تسجيل فاقد/تسوية"
      subtitle={`المرجع: ${nextRef}`}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>إلغاء</Button>
          <Button variant="secondary" onClick={() => save('draft')}>حفظ كمسودة</Button>
          <Button icon={<CheckCircle2 className="h-4 w-4" />} onClick={() => save('confirmed')}>اعتماد وتحديث الرصيد</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="النوع">
            <Select value={kind} onChange={(e) => setKind(e.target.value as LossKind)}>
              {KINDS.map((k) => <option key={k} value={k}>{LOSS_KIND_LABEL[k]}</option>)}
            </Select>
          </Field>
          <Field label="التاريخ" error={errors.date} required>
            <TextInput type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="الصنف" error={errors.variety} required>
            <Select value={varietyId} onChange={(e) => { setVarietyId(e.target.value); setBatchCode(''); }}>
              <option value="">—</option>
              {activeVarieties.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
            </Select>
          </Field>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="رقم الدفعة (اختياري)">
            <Select value={batchCode} onChange={(e) => setBatchCode(e.target.value)}>
              <option value="">—</option>
              {batches.map((b) => <option key={b.batchCode} value={b.batchCode}>{b.batchCode}</option>)}
            </Select>
          </Field>
          <Field label="الكمية (كجم)" error={errors.weight} required hint="سالب للتصحيح الزائد، موجب للفاقد">
            <TextInput type="number" step="0.1" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} placeholder="مثال: 25" />
          </Field>
        </div>
        <Field label="السبب" error={errors.reason} required>
          <TextInput value={reason} onChange={(e) => setReason(e.target.value)} placeholder="مثال: تلف بسبب الرطوبة" />
        </Field>
        <Field label="ملاحظات">
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

// ---- View ----
function LossViewModal({ open, loss, onClose }: { open: boolean; loss: LossRecord | null; onClose: () => void }) {
  if (!loss) return null;
  return (
    <Modal open={open} onClose={onClose} title={loss.reference} subtitle={`فاقد/تسوية — ${formatDateShort(loss.date)}`} size="md">
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Info label="النوع" value={LOSS_KIND_LABEL[loss.kind]} />
          <Info label="الصنف" value={varietyName(loss.varietyId)} />
          <Info label="الدفعة" value={loss.batchCode ?? '—'} />
          <Info label="الكمية" value={`${formatKg(loss.weightKg)} كجم`} />
          <Info label="السبب" value={loss.reason} />
          <Info label="الحالة" value={loss.status === 'confirmed' ? 'مؤكد' : 'مسودة'} />
        </div>
        {loss.notes && <div className="rounded-lg bg-cream-50 p-3 text-sm text-sage-700">{loss.notes}</div>}
        <p className="text-xs text-sage-500">سجّله: {userName(loss.recordedById)}</p>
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
