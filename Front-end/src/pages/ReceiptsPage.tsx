import { useMemo, useState } from 'react';
import { Plus, Search, PackagePlus, Trash2, FileText, CheckCircle2, Eye, ArrowRight } from 'lucide-react';
import { useStore } from '@/store/StoreContext';
import { useAuth } from '@/store/AuthContext';
import PageHeader from '@/components/ui/PageHeader';
import { Card, SectionHeader } from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import Modal from '@/components/ui/Modal';
import EmptyState from '@/components/ui/EmptyState';
import Pagination from '@/components/ui/Pagination';
import DataTable, { type Column } from '@/components/ui/DataTable';
import { Field, Select, TextInput, Textarea } from '@/components/ui/Field';
import { formatDateShort, formatKg, supplierName, userName, varietyName, genReference } from '@/lib/inventory';
import { toast } from '@/components/ui/Toast';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import type { QualityGrade, Receipt, ReceiptLine } from '@/types';

const PAGE_SIZE = 8;
const GRADES: QualityGrade[] = ['A级', 'ب', 'ج', 'غير محدد'];

export default function ReceiptsPage() {
  const store = useStore();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [viewTarget, setViewTarget] = useState<Receipt | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<Receipt | null>(null);

  // Next reference number
  const nextSeq = useMemo(() => {
    const year = 2026;
    const max = store.receipts
      .map((r) => parseInt(r.reference.split('-').pop() ?? '0', 10))
      .reduce((m, n) => Math.max(m, n), 0);
    return genReference('REC', year, max + 1);
  }, [store.receipts]);

  const filtered = useMemo(() => {
    let list = store.receipts.filter((r) =>
      r.reference.toLowerCase().includes(search.trim().toLowerCase()) ||
      (r.invoiceRef ?? '').toLowerCase().includes(search.trim().toLowerCase()),
    );
    if (statusFilter !== 'all') list = list.filter((r) => r.status === statusFilter);
    return list.sort((a, b) => b.date.localeCompare(a.date));
  }, [store.receipts, search, statusFilter]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const rows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const columns: Column<Receipt>[] = [
    { key: 'ref', header: 'المرجع', render: (r) => <span className="font-mono text-xs font-semibold text-palm-800" dir="ltr">{r.reference}</span> },
    { key: 'date', header: 'التاريخ', render: (r) => <span className="text-xs text-sage-600">{formatDateShort(r.date)}</span> },
    { key: 'supplier', header: 'المورّد', render: (r) => supplierName(r.supplierId) },
    {
      key: 'lines', header: 'الأصناف',
      render: (r) => (
        <div className="flex flex-wrap gap-1">
          {r.lines.slice(0, 3).map((l) => <Badge key={l.id} tone="gray" size="sm">{varietyName(l.varietyId)}</Badge>)}
          {r.lines.length > 3 && <Badge tone="gray" size="sm">+{r.lines.length - 3}</Badge>}
        </div>
      ),
    },
    {
      key: 'total', header: 'إجمالي الكمية',
      render: (r) => <span className="tabular-nums font-semibold text-palm-800">{formatKg(r.lines.reduce((s, l) => s + l.weightKg, 0))} كجم</span>,
    },
    { key: 'by', header: 'سجّله', render: (r) => <span className="text-xs text-sage-600">{userName(r.recordedById)}</span> },
    { key: 'status', header: 'الحالة', render: (r) => <Badge tone={r.status === 'confirmed' ? 'palm' : r.status === 'draft' ? 'gold' : 'red'} size="sm">{r.status === 'confirmed' ? 'مؤكد' : r.status === 'draft' ? 'مسودة' : 'ملغى'}</Badge> },
    {
      key: 'actions', header: '', align: 'left',
      render: (r) => (
        <div className="flex items-center justify-end gap-1">
          <button onClick={(e) => { e.stopPropagation(); setViewTarget(r); }} className="rounded-md p-1.5 text-sage-500 hover:bg-sage-100 hover:text-palm-700" title="عرض"><Eye className="h-4 w-4" /></button>
          {r.status === 'draft' && (
            <button onClick={(e) => { e.stopPropagation(); setConfirmTarget(r); }} className="rounded-md p-1.5 text-sage-500 hover:bg-palm-100 hover:text-palm-700" title="تأكيد"><CheckCircle2 className="h-4 w-4" /></button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="الوارد والاستلام"
        description="استلام شحنات التمور من الموردين — شحنة واحدة قد تحتوي عدة أصناف ودفعات"
        action={<Button icon={<Plus className="h-4 w-4" />} onClick={() => setFormOpen(true)}>استلام شحنة جديدة</Button>}
        filters={
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex-1 min-w-[200px]">
              <TextInput icon={<Search className="h-4 w-4" />} placeholder="بحث بالمرجع أو رقم الفاتورة…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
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
          <EmptyState icon={<PackagePlus className="h-7 w-7" />} title="لا توجد شحنات واردة" action={<Button icon={<Plus className="h-4 w-4" />} onClick={() => setFormOpen(true)}>استلام شحنة</Button>} />
        ) : (
          <>
            <DataTable columns={columns} rows={rows} onRowClick={(r) => setViewTarget(r)} />
            <Pagination page={currentPage} pageCount={pageCount} onChange={setPage} total={filtered.length} pageSize={PAGE_SIZE} />
          </>
        )}
      </Card>

      <ReceiptFormModal
        open={formOpen}
        nextRef={nextSeq}
        onClose={() => setFormOpen(false)}
        onSaved={(ref, status) => { toast('success', 'تم تسجيل الوارد', `أُنشئ ${ref} (${status === 'confirmed' ? 'مؤكد' : 'مسودة'})`); setFormOpen(false); }}
      />

      <ReceiptViewModal open={!!viewTarget} receipt={viewTarget} onClose={() => setViewTarget(null)} />

      <ConfirmDialog
        open={!!confirmTarget}
        title="تأكيد شحنة الوارد"
        description={`سيتم اعتماد «${confirmTarget?.reference ?? ''}» وتحديث أرصدة المخزون. لا يمكن التراجع عن هذا الإجراء.`}
        confirmLabel="اعتماد"
        onConfirm={() => {
          if (confirmTarget) { store.confirmReceipt(confirmTarget.id); toast('success', 'تم اعتماد الوارد', `أُعتمدت ${confirmTarget.reference} وتم تحديث الرصيد`); }
          setConfirmTarget(null);
        }}
        onClose={() => setConfirmTarget(null)}
      />
    </div>
  );
}

// ---- Receipt form ----
function ReceiptFormModal({ open, nextRef, onClose, onSaved }: {
  open: boolean;
  nextRef: string;
  onClose: () => void;
  onSaved: (ref: string, status: 'draft' | 'confirmed') => void;
}) {
  const store = useStore();
  const { user } = useAuth();
  const activeSuppliers = store.suppliers.filter((s) => s.active);
  const activeVarieties = store.varieties.filter((v) => v.active);

  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [supplierId, setSupplierId] = useState(activeSuppliers[0]?.id ?? '');
  const [invoiceRef, setInvoiceRef] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<Omit<ReceiptLine, 'id'>[]>([
    { varietyId: activeVarieties[0]?.id ?? '', batchCode: '', weightKg: 0, qualityGrade: 'غير محدد', notes: '' },
  ]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useMemo(() => {
    if (open) {
      setDate(new Date().toISOString().slice(0, 10));
      setSupplierId(activeSuppliers[0]?.id ?? '');
      setInvoiceRef(''); setNotes('');
      setLines([{ varietyId: activeVarieties[0]?.id ?? '', batchCode: '', weightKg: 0, qualityGrade: 'غير محدد', notes: '' }]);
      setErrors({}); setSaving(false);
    }
  }, [open]);

  const total = lines.reduce((s, l) => s + (Number(l.weightKg) || 0), 0);

  function updateLine(i: number, patch: Partial<Omit<ReceiptLine, 'id'>>) {
    setLines((prev) => prev.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  }
  function addLine() { setLines((prev) => [...prev, { varietyId: activeVarieties[0]?.id ?? '', batchCode: '', weightKg: 0, qualityGrade: 'غير محدد', notes: '' }]); }
  function removeLine(i: number) { setLines((prev) => prev.filter((_, idx) => idx !== i)); }

  function validate(): boolean {
    const errs: Record<string, string> = {};
    if (!supplierId) errs.supplier = 'المورّد مطلوب';
    if (!date) errs.date = 'التاريخ مطلوب';
    if (lines.length === 0) errs.lines = 'أضف صنفًا واحدًا على الأقل';
    lines.forEach((l, i) => {
      if (!l.varietyId) errs[`v${i}`] = 'الصنف مطلوب';
      if (!l.batchCode.trim()) errs[`b${i}`] = 'رقم الدفعة مطلوب';
      if (!l.weightKg || l.weightKg <= 0) errs[`w${i}`] = 'الوزن أكبر من صفر';
    });
    // duplicate batch code check
    const seen = new Set<string>();
    lines.forEach((l, i) => {
      if (l.batchCode && seen.has(l.batchCode)) errs[`b${i}`] = 'رقم دفعة مكرر';
      seen.add(l.batchCode);
    });
    setErrors(errs);
    return Object.keys(errs).length === 0;
  }

  function save(status: 'draft' | 'confirmed') {
    if (!validate()) { toast('error', 'توجد حقول غير مكتملة', 'راجع البنود المظللة بالأحمر'); return; }
    setSaving(true);
    store.addReceipt({
      reference: nextRef, date, supplierId, invoiceRef: invoiceRef || undefined,
      lines: lines.map((l, i) => ({ id: `rl_new_${i}_${Date.now()}`, ...l, weightKg: Number(l.weightKg) })),
      notes: notes || undefined, recordedById: user!.id, status,
    });
    setSaving(false);
    onSaved(nextRef, status);
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="استلام شحنة جديدة"
      subtitle={`المرجع: ${nextRef}`}
      size="xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>إلغاء</Button>
          <Button variant="secondary" onClick={() => save('draft')} disabled={saving}>حفظ كمسودة</Button>
          <Button icon={<CheckCircle2 className="h-4 w-4" />} onClick={() => save('confirmed')} disabled={saving}>اعتماد وتحديث الرصيد</Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="تاريخ الاستلام" error={errors.date} required>
            <TextInput type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="المورّد" error={errors.supplier} required>
            <Select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
              <option value="">اختر المورّد…</option>
              {activeSuppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </Field>
          <Field label="مرجع الفاتورة / التسليم (اختياري)">
            <TextInput value={invoiceRef} onChange={(e) => setInvoiceRef(e.target.value)} dir="ltr" placeholder="INV-1234" />
          </Field>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <h4 className="text-sm font-bold text-palm-900">بنود الشحنة</h4>
            <Button size="sm" variant="secondary" icon={<Plus className="h-3.5 w-3.5" />} onClick={addLine}>إضافة بند</Button>
          </div>

          <div className="space-y-3">
            {lines.map((l, i) => (
              <div key={i} className="rounded-lg border border-sage-200 bg-cream-50 p-3.5">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                  <div className="col-span-2 sm:col-span-1">
                    <label className="mb-1 block text-[11px] font-medium text-sage-600">الصنف</label>
                    <Select value={l.varietyId} onChange={(e) => updateLine(i, { varietyId: e.target.value })} className="text-xs">
                      <option value="">—</option>
                      {activeVarieties.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                    </Select>
                    {errors[`v${i}`] && <p className="mt-1 text-[10px] text-red-600">{errors[`v${i}`]}</p>}
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-sage-600">رقم الدفعة</label>
                    <TextInput value={l.batchCode} onChange={(e) => updateLine(i, { batchCode: e.target.value })} className="text-xs" placeholder="SKR-2609-01" dir="ltr" />
                    {errors[`b${i}`] && <p className="mt-1 text-[10px] text-red-600">{errors[`b${i}`]}</p>}
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-sage-600">الوزن (كجم)</label>
                    <TextInput type="number" min="0" step="0.1" value={l.weightKg || ''} onChange={(e) => updateLine(i, { weightKg: Number(e.target.value) })} className="text-xs" />
                    {errors[`w${i}`] && <p className="mt-1 text-[10px] text-red-600">{errors[`w${i}`]}</p>}
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-sage-600">الجودة</label>
                    <Select value={l.qualityGrade} onChange={(e) => updateLine(i, { qualityGrade: e.target.value as QualityGrade })} className="text-xs">
                      {GRADES.map((g) => <option key={g} value={g}>{g}</option>)}
                    </Select>
                  </div>
                  <div className="flex items-end">
                    {lines.length > 1 && (
                      <button onClick={() => removeLine(i)} className="rounded-md p-2 text-sage-400 hover:bg-red-50 hover:text-red-600" title="حذف"><Trash2 className="h-4 w-4" /></button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between rounded-lg bg-palm-50 px-4 py-3">
          <span className="text-sm font-medium text-palm-800">إجمالي الكمية المستلمة</span>
          <span className="text-lg font-bold text-palm-900 tabular-nums">{formatKg(total)} كجم</span>
        </div>

        <Field label="ملاحظات">
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="ملاحظات إضافية حول الشحنة…" />
        </Field>
      </div>
    </Modal>
  );
}

// ---- View modal ----
function ReceiptViewModal({ open, receipt, onClose }: { open: boolean; receipt: Receipt | null; onClose: () => void }) {
  if (!receipt) return null;
  const total = receipt.lines.reduce((s, l) => s + l.weightKg, 0);
  return (
    <Modal open={open} onClose={onClose} title={receipt.reference} subtitle={`شحنة واردة — ${formatDateShort(receipt.date)}`} size="lg">
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Info label="المورّد" value={supplierName(receipt.supplierId)} />
          <Info label="التاريخ" value={formatDateShort(receipt.date)} />
          <Info label="مرجع الفاتورة" value={receipt.invoiceRef ?? '—'} />
          <Info label="الحالة" value={receipt.status === 'confirmed' ? 'مؤكد' : receipt.status === 'draft' ? 'مسودة' : 'ملغى'} />
        </div>
        <div className="overflow-x-auto rounded-lg border border-sage-200">
          <table className="table-base">
            <thead><tr><th>الصنف</th><th>الدفعة</th><th>الوزن</th><th>الجودة</th><th>ملاحظات</th></tr></thead>
            <tbody>
              {receipt.lines.map((l) => (
                <tr key={l.id}>
                  <td className="font-medium">{varietyName(l.varietyId)}</td>
                  <td className="font-mono text-xs" dir="ltr">{l.batchCode}</td>
                  <td className="tabular-nums">{formatKg(l.weightKg)} كجم</td>
                  <td>{l.qualityGrade ?? '—'}</td>
                  <td className="text-xs text-sage-500">{l.notes ?? '—'}</td>
                </tr>
              ))}
              <tr className="bg-sage-50 font-semibold">
                <td colSpan={2} className="text-palm-900">الإجمالي</td>
                <td className="tabular-nums text-palm-900">{formatKg(total)} كجم</td>
                <td colSpan={2} />
              </tr>
            </tbody>
          </table>
        </div>
        {receipt.notes && <div className="rounded-lg bg-cream-50 p-3 text-sm text-sage-700">{receipt.notes}</div>}
        <p className="text-xs text-sage-500">سجّله: {userName(receipt.recordedById)}</p>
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
