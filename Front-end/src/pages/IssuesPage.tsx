import { useMemo, useState } from 'react';
import { Plus, Search, PackageMinus, Trash2, CheckCircle2, Eye, Printer } from 'lucide-react';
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
import {
  computeBatchBalances, formatDateShort, formatKg, genReference,
  userName, varietyName, DEST_TYPE_LABEL,
} from '@/lib/inventory';
import { toast } from '@/components/ui/Toast';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import type { Issue, IssueDestinationType, IssueLine } from '@/types';

const PAGE_SIZE = 8;
const DEST_TYPES: IssueDestinationType[] = ['customer', 'company', 'transfer', 'other'];

export default function IssuesPage() {
  const store = useStore();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [viewTarget, setViewTarget] = useState<Issue | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<Issue | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Issue | null>(null);

  const nextSeq = useMemo(() => {
    const year = 2026;
    const max = store.issues
      .map((r) => parseInt(r.reference.split('-').pop() ?? '0', 10))
      .reduce((m, n) => Math.max(m, n), 0);
    return genReference('ISS', year, max + 1);
  }, [store.issues]);

  const filtered = useMemo(() => {
    let list = store.issues.filter((i) =>
      i.reference.toLowerCase().includes(search.trim().toLowerCase()) ||
      i.destination.toLowerCase().includes(search.trim()),
    );
    if (statusFilter !== 'all') list = list.filter((i) => i.status === statusFilter);
    return list.sort((a, b) => b.date.localeCompare(a.date));
  }, [store.issues, search, statusFilter]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const rows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const columns: Column<Issue>[] = [
    { key: 'ref', header: 'المرجع', render: (i) => <span className="font-mono text-xs font-semibold text-palm-800" dir="ltr">{i.reference}</span> },
    { key: 'date', header: 'التاريخ', render: (i) => <span className="text-xs text-sage-600">{formatDateShort(i.date)}</span> },
    { key: 'dest', header: 'الجهة المستلمة', render: (i) => i.destination },
    { key: 'type', header: 'النوع', render: (i) => <Badge tone="gold" size="sm">{DEST_TYPE_LABEL[i.destinationType]}</Badge> },
    {
      key: 'lines', header: 'الأصناف',
      render: (i) => (
        <div className="flex flex-wrap gap-1">
          {i.lines.slice(0, 3).map((l) => <Badge key={l.id} tone="gray" size="sm">{varietyName(l.varietyId)}</Badge>)}
          {i.lines.length > 3 && <Badge tone="gray" size="sm">+{i.lines.length - 3}</Badge>}
        </div>
      ),
    },
    {
      key: 'total', header: 'إجمالي الكمية',
      render: (i) => <span className="tabular-nums font-semibold text-gold-800">{formatKg(i.lines.reduce((s, l) => s + l.weightKg, 0))} كجم</span>,
    },
    { key: 'by', header: 'سجّله', render: (i) => <span className="text-xs text-sage-600">{userName(i.recordedById)}</span> },
    { key: 'status', header: 'الحالة', render: (i) => <Badge tone={i.status === 'confirmed' ? 'palm' : i.status === 'draft' ? 'gold' : 'red'} size="sm">{i.status === 'confirmed' ? 'مؤكد' : i.status === 'draft' ? 'مسودة' : 'ملغى'}</Badge> },
    {
      key: 'actions', header: '', align: 'left',
      render: (i) => (
        <div className="flex items-center justify-end gap-1">
          <button onClick={(e) => { e.stopPropagation(); setViewTarget(i); }} className="rounded-md p-1.5 text-sage-500 hover:bg-sage-100 hover:text-palm-700" title="عرض"><Eye className="h-4 w-4" /></button>
          {i.status === 'draft' && (
            <button onClick={(e) => { e.stopPropagation(); setConfirmTarget(i); }} className="rounded-md p-1.5 text-sage-500 hover:bg-palm-100 hover:text-palm-700" title="تأكيد"><CheckCircle2 className="h-4 w-4" /></button>
          )}
          {i.status === 'confirmed' && (
            <button onClick={(e) => { e.stopPropagation(); setCancelTarget(i); }} className="rounded-md p-1.5 text-sage-500 hover:bg-red-50 hover:text-red-600" title="إلغاء/عكس">إلغاء</button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="الصادر"
        description="إصدار وإرسال التمور إلى العملاء أو الشركات أو التحويلات — مع التحقق من الرصيد المتاح"
        action={<Button icon={<Plus className="h-4 w-4" />} onClick={() => setFormOpen(true)}>صادر جديد</Button>}
        filters={
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex-1 min-w-[200px]">
              <TextInput icon={<Search className="h-4 w-4" />} placeholder="بحث بالمرجع أو الجهة…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
            </div>
            <Select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} className="w-36">
              <option value="all">كل الحالات</option>
              <option value="draft">مسودة</option>
              <option value="confirmed">مؤكد</option>
              <option value="cancelled">ملغى</option>
            </Select>
          </div>
        }
      />

      <Card>
        {filtered.length === 0 ? (
          <EmptyState icon={<PackageMinus className="h-7 w-7" />} title="لا توجد عمليات صادر" action={<Button icon={<Plus className="h-4 w-4" />} onClick={() => setFormOpen(true)}>صادر جديد</Button>} />
        ) : (
          <>
            <DataTable columns={columns} rows={rows} onRowClick={(i) => setViewTarget(i)} />
            <Pagination page={currentPage} pageCount={pageCount} onChange={setPage} total={filtered.length} pageSize={PAGE_SIZE} />
          </>
        )}
      </Card>

      <IssueFormModal
        open={formOpen}
        nextRef={nextSeq}
        onClose={() => setFormOpen(false)}
        onSaved={(ref, status) => { toast('success', 'تم تسجيل الصادر', `أُنشئ ${ref} (${status === 'confirmed' ? 'مؤكد' : 'مسودة'})`); setFormOpen(false); }}
      />

      <IssueViewModal open={!!viewTarget} issue={viewTarget} onClose={() => setViewTarget(null)} />

      <ConfirmDialog
        open={!!confirmTarget}
        title="تأكيد عملية الصادر"
        description={`سيتم اعتماد «${confirmTarget?.reference ?? ''}» وخصم الكميات من أرصدة المخزون. لا يمكن حذفها لاحقًا — استخدم الإلغاء/العكس بدلاً من ذلك.`}
        confirmLabel="اعتماد"
        onConfirm={() => {
          if (confirmTarget) { store.confirmIssue(confirmTarget.id); toast('success', 'تم اعتماد الصادر', `أُعتمدت ${confirmTarget.reference} وتم خصم الرصيد`); }
          setConfirmTarget(null);
        }}
        onClose={() => setConfirmTarget(null)}
      />

      <ConfirmDialog
        open={!!cancelTarget}
        title="إلغاء/عكس عملية صادر مؤكدة"
        description={`سيتم إلغاء «${cancelTarget?.reference ?? ''}». في النظام النهائي يُسجَّل عكس الحركة. لن يُحذف السجل الأصلي.`}
        confirmLabel="إلغاء العملية"
        tone="danger"
        onConfirm={() => {
          if (cancelTarget) { store.cancelIssue(cancelTarget.id); toast('info', 'تم إلغاء الصادر', `أُلغيت ${cancelTarget.reference}`); }
          setCancelTarget(null);
        }}
        onClose={() => setCancelTarget(null)}
      />
    </div>
  );
}

// ---- Issue form ----
function IssueFormModal({ open, nextRef, onClose, onSaved }: {
  open: boolean;
  nextRef: string;
  onClose: () => void;
  onSaved: (ref: string, status: 'draft' | 'confirmed') => void;
}) {
  const store = useStore();
  const { user } = useAuth();
  const activeVarieties = store.varieties.filter((v) => v.active);
  const { balances: batchBalances, received: batchReceived } = useMemo(() => computeBatchBalances(store.movements), [store.movements]);
  const varietyBalances = useMemo(() => {
    const m = new Map<string, number>();
    for (const b of store.batches) m.set(b.varietyId, (m.get(b.varietyId) ?? 0) + (batchBalances.get(b.batchCode) ?? 0));
    return m;
  }, [store.batches, batchBalances]);

  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [destination, setDestination] = useState('');
  const [destType, setDestType] = useState<IssueDestinationType>('customer');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<Omit<IssueLine, 'id'>[]>([{ varietyId: activeVarieties[0]?.id ?? '', batchCode: '', weightKg: 0, reason: '', notes: '' }]);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useMemo(() => {
    if (open) {
      setDate(new Date().toISOString().slice(0, 10));
      setDestination(''); setDestType('customer'); setNotes('');
      setLines([{ varietyId: activeVarieties[0]?.id ?? '', batchCode: '', weightKg: 0, reason: '', notes: '' }]);
      setErrors({});
    }
  }, [open]);

  const total = lines.reduce((s, l) => s + (Number(l.weightKg) || 0), 0);

  function updateLine(i: number, patch: Partial<Omit<IssueLine, 'id'>>) {
    setLines((prev) => prev.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  }
  function addLine() { setLines((prev) => [...prev, { varietyId: activeVarieties[0]?.id ?? '', batchCode: '', weightKg: 0, reason: '', notes: '' }]); }
  function removeLine(i: number) { setLines((prev) => prev.filter((_, idx) => idx !== i)); }

  function validate(): boolean {
    const errs: Record<string, string> = {};
    if (!destination.trim()) errs.destination = 'الجهة المستلمة مطلوبة';
    if (!date) errs.date = 'التاريخ مطلوب';
    if (lines.length === 0) errs.lines = 'أضف بندًا واحدًا على الأقل';
    lines.forEach((l, i) => {
      if (!l.varietyId) errs[`v${i}`] = 'الصنف مطلوب';
      if (!l.weightKg || l.weightKg <= 0) errs[`w${i}`] = 'الكمية أكبر من صفر';
      if (l.batchCode) {
        const avail = batchBalances.get(l.batchCode) ?? 0;
        if (l.weightKg > avail) errs[`w${i}`] = `الكمية تتجاوز المتاح (${formatKg(avail)} كجم)`;
      } else {
        const avail = varietyBalances.get(l.varietyId) ?? 0;
        if (l.weightKg > avail) errs[`w${i}`] = `الكمية تتجاوز المتاح (${formatKg(avail)} كجم)`;
      }
    });
    setErrors(errs);
    return Object.keys(errs).length === 0;
  }

  function save(status: 'draft' | 'confirmed') {
    if (!validate()) { toast('error', 'توجد حقول غير مكتملة', 'راجع البنود المظللة بالأحمر'); return; }
    store.addIssue({
      reference: nextRef, date, destination: destination.trim(), destinationType: destType,
      lines: lines.map((l, i) => ({ id: `il_new_${i}_${Date.now()}`, ...l, weightKg: Number(l.weightKg) })),
      notes: notes || undefined, recordedById: user!.id, status,
    });
    onSaved(nextRef, status);
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="صادر جديد"
      subtitle={`المرجع: ${nextRef}`}
      size="xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>إلغاء</Button>
          <Button variant="secondary" onClick={() => save('draft')}>حفظ كمسودة</Button>
          <Button icon={<CheckCircle2 className="h-4 w-4" />} onClick={() => save('confirmed')}>اعتماد وخصم الرصيد</Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="تاريخ الإصدار" error={errors.date} required>
            <TextInput type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="الجهة المستلمة" error={errors.destination} required>
            <TextInput value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="مثال: أسواق التمور الحديثة" />
          </Field>
          <Field label="نوع الجهة">
            <Select value={destType} onChange={(e) => setDestType(e.target.value as IssueDestinationType)}>
              {DEST_TYPES.map((t) => <option key={t} value={t}>{DEST_TYPE_LABEL[t]}</option>)}
            </Select>
          </Field>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <h4 className="text-sm font-bold text-palm-900">بنود الصادر</h4>
            <Button size="sm" variant="secondary" icon={<Plus className="h-3.5 w-3.5" />} onClick={addLine}>إضافة بند</Button>
          </div>

          <div className="space-y-3">
            {lines.map((l, i) => {
              const batches = store.batches.filter((b) => b.varietyId === l.varietyId);
              const avail = l.batchCode ? (batchBalances.get(l.batchCode) ?? 0) : (varietyBalances.get(l.varietyId) ?? 0);
              return (
                <div key={i} className="rounded-lg border border-sage-200 bg-cream-50 p-3.5">
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-sage-600">الصنف</label>
                      <Select value={l.varietyId} onChange={(e) => updateLine(i, { varietyId: e.target.value, batchCode: '' })} className="text-xs">
                        <option value="">—</option>
                        {activeVarieties.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                      </Select>
                      {errors[`v${i}`] && <p className="mt-1 text-[10px] text-red-600">{errors[`v${i}`]}</p>}
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-sage-600">الدفعة</label>
                      <Select value={l.batchCode ?? ''} onChange={(e) => updateLine(i, { batchCode: e.target.value })} className="text-xs">
                        <option value="">—</option>
                        {batches.map((b) => <option key={b.batchCode} value={b.batchCode}>{b.batchCode}</option>)}
                      </Select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-sage-600">الكمية (كجم)</label>
                      <TextInput type="number" min="0" step="0.1" value={l.weightKg || ''} onChange={(e) => updateLine(i, { weightKg: Number(e.target.value) })} className="text-xs" />
                      {errors[`w${i}`] && <p className="mt-1 text-[10px] text-red-600">{errors[`w${i}`]}</p>}
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-sage-600">المتاح</label>
                      <div className="rounded-md border border-sage-200 bg-white px-2.5 py-1.5 text-xs tabular-nums text-palm-700">{formatKg(avail)} كجم</div>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-sage-600">السبب/المرجع</label>
                      <TextInput value={l.reason ?? ''} onChange={(e) => updateLine(i, { reason: e.target.value })} className="text-xs" placeholder="بيع/تحويل" />
                    </div>
                    <div className="flex items-end">
                      {lines.length > 1 && (
                        <button onClick={() => removeLine(i)} className="rounded-md p-2 text-sage-400 hover:bg-red-50 hover:text-red-600" title="حذف"><Trash2 className="h-4 w-4" /></button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between rounded-lg bg-gold-50 px-4 py-3">
          <span className="text-sm font-medium text-gold-800">إجمالي الكمية الصادرة</span>
          <span className="text-lg font-bold text-gold-900 tabular-nums">{formatKg(total)} كجم</span>
        </div>

        <Field label="ملاحظات">
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="ملاحظات إضافية…" />
        </Field>
      </div>
    </Modal>
  );
}

// ---- View modal ----
function IssueViewModal({ open, issue, onClose }: { open: boolean; issue: Issue | null; onClose: () => void }) {
  if (!issue) return null;
  const total = issue.lines.reduce((s, l) => s + l.weightKg, 0);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={issue.reference}
      subtitle={`صادر — ${formatDateShort(issue.date)}`}
      size="lg"
      footer={
        <div className="flex w-full items-center justify-between">
          <span className="text-xs text-sage-500">سجّله: {userName(issue.recordedById)}</span>
          <Button variant="secondary" icon={<Printer className="h-4 w-4" />} onClick={() => window.print()}>طباعة</Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Info label="الجهة" value={issue.destination} />
          <Info label="النوع" value={DEST_TYPE_LABEL[issue.destinationType]} />
          <Info label="التاريخ" value={formatDateShort(issue.date)} />
          <Info label="الحالة" value={issue.status === 'confirmed' ? 'مؤكد' : issue.status === 'draft' ? 'مسودة' : 'ملغى'} />
        </div>
        <div className="overflow-x-auto rounded-lg border border-sage-200">
          <table className="table-base">
            <thead><tr><th>الصنف</th><th>الدفعة</th><th>الكمية</th><th>السبب</th></tr></thead>
            <tbody>
              {issue.lines.map((l) => (
                <tr key={l.id}>
                  <td className="font-medium">{varietyName(l.varietyId)}</td>
                  <td className="font-mono text-xs" dir="ltr">{l.batchCode ?? '—'}</td>
                  <td className="tabular-nums">{formatKg(l.weightKg)} كجم</td>
                  <td className="text-xs text-sage-500">{l.reason ?? '—'}</td>
                </tr>
              ))}
              <tr className="bg-sage-50 font-semibold">
                <td colSpan={2} className="text-palm-900">الإجمالي</td>
                <td className="tabular-nums text-palm-900">{formatKg(total)} كجم</td>
                <td />
              </tr>
            </tbody>
          </table>
        </div>
        {issue.notes && <div className="rounded-lg bg-cream-50 p-3 text-sm text-sage-700">{issue.notes}</div>}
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
