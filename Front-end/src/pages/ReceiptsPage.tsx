import { useEffect, useMemo, useState } from 'react';
import { Eye, PackagePlus, Pencil, Plus, Printer, Search, Trash2 } from 'lucide-react';
import { useApiMutation, useInvalidateAll, useReceiptsQuery } from '@/api/hooks';
import { useSupplierOptions, useVarietyOptions } from '@/api/pickers';
import { handleMutationError, receiptsApi } from '@/api/resources';
import PageHeader from '@/components/ui/PageHeader';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import InvoicePrint from '@/components/print/InvoicePrint';
import { printInvoice } from '@/lib/printInvoice';
import DateRange from '@/components/ui/DateRange';
import Modal from '@/components/ui/Modal';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import ServerTable from '@/components/ui/ServerTable';
import type { Column } from '@/components/ui/DataTable';
import { Field, Select, TextInput, Textarea } from '@/components/ui/Field';
import { toast } from '@/components/ui/Toast';
import { useDebounce } from '@/lib/useDebounce';
import { useMediaQuery } from '@/lib/useMediaQuery';
import { BIG_CARTON_KG, CARTONS_PER_MASTER } from '@/lib/rules';
import { formatDate, formatKg, formatMoney, formatNumber, num, todayISO } from '@/lib/format';
import type { Receipt, ReceiptWrite } from '@/types';

const PAGE_SIZE = 10;
const MOBILE_PAGE_SIZE = 3; // على الموبايل (عرض البطاقات): 3 شحنات في الصفحة

interface HeaderForm {
  date: string;
  supplier: string;
  exchange_rate: string;
  fridge_cost_egp: string;
  invoice_ref: string;
  delivered_by: string;
  notes: string;
}

interface ItemForm {
  key: number;
  variety: string;
  masters: string;
  price: string; // السعر الكلي للبند بالريال
}

const EMPTY_HEADER: HeaderForm = {
  date: '',
  supplier: '',
  exchange_rate: '',
  fridge_cost_egp: '',
  invoice_ref: '',
  delivered_by: '',
  notes: '',
};

let itemKey = 0;
const newItem = (): ItemForm => ({ key: ++itemKey, variety: '', masters: '', price: '' });

function Readout({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-sage-200 bg-white px-2.5 py-1.5">
      <p className="text-[10px] text-sage-500">{label}</p>
      <p className="text-xs font-semibold tabular-nums text-palm-800">{value}</p>
    </div>
  );
}

function ErrorText({ text }: { text?: string }) {
  return text ? <p className="mt-1 text-[11px] font-medium text-red-600">{text}</p> : null;
}

const itemLabel = 'mb-1 block text-[11px] font-medium text-sage-600';

// ---------------------------------------------------------------- نموذج الإضافة والتعديل
function ReceiptFormModal({
  open,
  editing,
  onClose,
}: {
  open: boolean;
  editing: Receipt | null;
  onClose: () => void;
}) {
  const invalidate = useInvalidateAll();
  const suppliersQ = useSupplierOptions(true);
  const varietiesQ = useVarietyOptions(true);

  const [header, setHeader] = useState<HeaderForm>(EMPTY_HEADER);
  const [items, setItems] = useState<ItemForm[]>([newItem()]);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const save = useApiMutation(
    (v: { id?: number; body: ReceiptWrite }) =>
      v.id ? receiptsApi.update(v.id, v.body) : receiptsApi.create(v.body),
    { onSuccess: () => invalidate() },
  );

  // لو الشحنة بتتعدّل ومورّدها أو صنفها اتعطّل بعد كده: نسيبه ظاهر في القايمة
  const supplierChoices = useMemo(() => {
    const list = (suppliersQ.data ?? []).map((s) => ({ id: s.id, name: s.name }));
    if (editing && !list.some((s) => s.id === editing.supplier)) {
      list.unshift({ id: editing.supplier, name: editing.supplier_name });
    }
    return list;
  }, [suppliersQ.data, editing]);

  const varietyChoices = useMemo(() => {
    const list = (varietiesQ.data ?? []).map((v) => ({ id: v.id, name: v.name_ar }));
    for (const it of editing?.items ?? []) {
      if (!list.some((v) => v.id === it.variety)) list.push({ id: it.variety, name: it.variety_name });
    }
    return list;
  }, [varietiesQ.data, editing]);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setHeader({
        date: editing.date,
        supplier: String(editing.supplier),
        exchange_rate: String(num(editing.exchange_rate)),
        fridge_cost_egp: num(editing.fridge_cost_egp) ? String(num(editing.fridge_cost_egp)) : '',
        invoice_ref: editing.invoice_ref,
        delivered_by: editing.delivered_by,
        notes: editing.notes,
      });
      setItems(
        editing.items.map((i) => ({
          key: ++itemKey,
          variety: String(i.variety),
          masters: String(i.masters),
          price: String(num(i.total_price_sar)),
        })),
      );
    } else {
      setHeader({ ...EMPTY_HEADER, date: todayISO() });
      setItems([newItem()]);
    }
    setErrors({});
  }, [open, editing]);

  const setH = <K extends keyof HeaderForm>(key: K, value: HeaderForm[K]) =>
    setHeader((h) => ({ ...h, [key]: value }));
  const updateItem = (key: number, patch: Partial<ItemForm>) =>
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, ...patch } : it)));

  // الحسابات التلقائية (للعرض بس، والسيرفر بيحسبها تاني)
  const rate = num(header.exchange_rate);
  const calc = items.map((it) => {
    const masters = Number(it.masters) || 0;
    const cartons = masters * CARTONS_PER_MASTER;
    const sar = num(it.price);
    return { masters, cartons, weight: cartons * BIG_CARTON_KG, sar, egp: sar * rate };
  });
  const totals = calc.reduce(
    (t, c) => ({
      masters: t.masters + c.masters,
      cartons: t.cartons + c.cartons,
      weight: t.weight + c.weight,
      sar: t.sar + c.sar,
      egp: t.egp + c.egp,
    }),
    { masters: 0, cartons: 0, weight: 0, sar: 0, egp: 0 },
  );

  function validate() {
    const errs: Record<string, string> = {};
    if (!header.date) errs.date = 'التاريخ مطلوب';
    if (!header.supplier) errs.supplier = 'المورّد مطلوب';
    if (!(num(header.exchange_rate) > 0)) errs.exchange_rate = 'اكتب سعر صرف أكبر من صفر';
    if (header.fridge_cost_egp !== '' && num(header.fridge_cost_egp) < 0) errs.fridge_cost_egp = 'التكلفة لازم تكون 0 أو أكتر';
    items.forEach((it, i) => {
      if (!it.variety) errs[`items.${i}.variety`] = 'الصنف مطلوب';
      const m = Number(it.masters);
      if (!it.masters || !Number.isInteger(m) || m < 1) {
        errs[`items.${i}.masters`] = 'عدد الماستر لازم رقم صحيح (1 أو أكتر)';
      }
      if (it.price === '' || num(it.price) < 0) errs[`items.${i}.total_price_sar`] = 'السعر مطلوب (0 أو أكتر)';
    });
    return errs;
  }

  async function submit() {
    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length) return;

    const body: ReceiptWrite = {
      date: header.date,
      supplier: Number(header.supplier),
      exchange_rate: header.exchange_rate,
      fridge_cost_egp: header.fridge_cost_egp === '' ? '0' : header.fridge_cost_egp,
      invoice_ref: header.invoice_ref.trim(),
      delivered_by: header.delivered_by.trim(),
      notes: header.notes.trim(),
      items: items.map((it) => ({
        variety: Number(it.variety),
        masters: Number(it.masters),
        total_price_sar: it.price,
      })),
    };

    try {
      const saved = await save.mutateAsync({ id: editing?.id, body });
      toast('success', editing ? 'تم تعديل الشحنة' : 'تم تسجيل الشحنة', saved.reference);
      onClose();
    } catch (err) {
      setErrors(handleMutationError(err, 'تعذّر حفظ الشحنة'));
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? `تعديل الشحنة ${editing.reference}` : 'استلام شحنة جديدة'}
      subtitle="الحفظ بيحدّث رصيد المخزن فورًا"
      size="xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={save.isPending}>
            إلغاء
          </Button>
          <Button onClick={submit} loading={save.isPending} icon={<PackagePlus className="h-4 w-4" />}>
            {editing ? 'حفظ التعديلات' : 'حفظ وتحديث الرصيد'}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {editing && (
          <div className="rounded-lg border border-gold-200 bg-gold-50 px-3.5 py-2.5 text-xs text-gold-800">
            تعديل الشحنة بيعيد بناء دفعاتها. التعديل بيترفض لو اتباع أو اتحوّل كراتين من دفعاتها.
          </div>
        )}
        {(errors.non_field_errors || errors.items) && (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {errors.non_field_errors ?? errors.items}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="تاريخ الاستلام" error={errors.date} required>
            <TextInput type="date" value={header.date} onChange={(e) => setH('date', e.target.value)} />
          </Field>
          <Field label="اسم الشركة / المورّد" error={errors.supplier} required>
            <Select value={header.supplier} onChange={(e) => setH('supplier', e.target.value)}>
              <option value="">اختر المورّد…</option>
              {supplierChoices.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="سعر تحويل الريال للجنيه"
            error={errors.exchange_rate}
            required
            hint="1 ريال = كام جنيه (بيتحفظ مع الشحنة دي بس)"
          >
            <TextInput
              type="number"
              min="0"
              step="0.0001"
              value={header.exchange_rate}
              onChange={(e) => setH('exchange_rate', e.target.value)}
              placeholder="مثال: 13.5"
              dir="ltr"
            />
          </Field>
          <Field
            label="تكلفة الثلاجة (اختياري)"
            error={errors.fridge_cost_egp}
            hint="بالجنيه: بيدفعها صاحب المخزن للشحنة دي، وبتتخصم من الأرباح"
          >
            <TextInput
              type="number"
              min="0"
              step="0.01"
              value={header.fridge_cost_egp}
              onChange={(e) => setH('fridge_cost_egp', e.target.value)}
              placeholder="مثال: 3000"
              dir="ltr"
            />
          </Field>
          <Field label="مرجع الفاتورة (اختياري)" error={errors.invoice_ref}>
            <TextInput
              value={header.invoice_ref}
              onChange={(e) => setH('invoice_ref', e.target.value)}
              maxLength={50}
              dir="ltr"
              placeholder="INV-1234"
            />
          </Field>
          <Field label="اسم المُسلِّم (اختياري)" error={errors.delivered_by}>
            <TextInput
              value={header.delivered_by}
              onChange={(e) => setH('delivered_by', e.target.value)}
              maxLength={100}
            />
          </Field>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <h4 className="text-sm font-bold text-palm-900">بنود الشحنة</h4>
            <Button
              size="sm"
              variant="secondary"
              icon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => setItems((prev) => [...prev, newItem()])}
            >
              إضافة بند
            </Button>
          </div>

          <div className="space-y-3">
            {items.map((it, i) => {
              const c = calc[i];
              return (
                <div key={it.key} className="rounded-lg border border-sage-200 bg-cream-50 p-3.5">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="text-xs font-semibold text-sage-600">بند {i + 1}</span>
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setItems((prev) => prev.filter((x) => x.key !== it.key))}
                        className="rounded-md p-1.5 text-sage-400 hover:bg-red-50 hover:text-red-600"
                        title="حذف البند"
                        aria-label="حذف البند"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="col-span-2">
                      <label className={itemLabel}>الصنف</label>
                      <Select
                        value={it.variety}
                        onChange={(e) => updateItem(it.key, { variety: e.target.value })}
                        className="text-xs"
                      >
                        <option value="">اختر الصنف…</option>
                        {varietyChoices.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.name}
                          </option>
                        ))}
                      </Select>
                      <ErrorText text={errors[`items.${i}.variety`]} />
                    </div>
                    <div>
                      <label className={itemLabel}>عدد الماستر</label>
                      <TextInput
                        type="number"
                        min="1"
                        step="1"
                        value={it.masters}
                        onChange={(e) => updateItem(it.key, { masters: e.target.value })}
                        className="text-xs"
                      />
                      <ErrorText text={errors[`items.${i}.masters`]} />
                    </div>
                    <div>
                      <label className={itemLabel}>السعر بالريال (إجمالي البند)</label>
                      <TextInput
                        type="number"
                        min="0"
                        step="0.01"
                        value={it.price}
                        onChange={(e) => updateItem(it.key, { price: e.target.value })}
                        className="text-xs"
                        dir="ltr"
                      />
                      <ErrorText text={errors[`items.${i}.total_price_sar`]} />
                    </div>
                  </div>
                  <ErrorText text={errors[`items.${i}.non_field_errors`]} />

                  {/* قيم تلقائية: للقراءة بس */}
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <Readout label="عدد الكراتين (تلقائي)" value={formatNumber(c.cartons)} />
                    <Readout label="الوزن الكلي (تلقائي)" value={formatKg(c.weight)} />
                    <Readout label="السعر بالجنيه (تلقائي)" value={formatMoney(c.egp)} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 rounded-lg bg-palm-50 px-4 py-3 sm:grid-cols-3 lg:grid-cols-6">
          <div>
            <p className="text-[11px] text-palm-700">إجمالي الماستر</p>
            <p className="font-bold tabular-nums text-palm-900">{formatNumber(totals.masters)}</p>
          </div>
          <div>
            <p className="text-[11px] text-palm-700">إجمالي الكراتين</p>
            <p className="font-bold tabular-nums text-palm-900">{formatNumber(totals.cartons)}</p>
          </div>
          <div>
            <p className="text-[11px] text-palm-700">الوزن الكلي</p>
            <p className="font-bold tabular-nums text-palm-900">{formatKg(totals.weight)}</p>
          </div>
          <div>
            <p className="text-[11px] text-palm-700">الإجمالي بالريال</p>
            <p className="font-bold tabular-nums text-palm-900">{formatMoney(totals.sar, 'SAR')}</p>
          </div>
          <div>
            <p className="text-[11px] text-palm-700">الإجمالي بالجنيه</p>
            <p className="font-bold tabular-nums text-palm-900">{formatMoney(totals.egp)}</p>
          </div>
          <div>
            <p className="text-[11px] text-palm-700">الإجمالي شامل الثلاجة</p>
            <p className="font-bold tabular-nums text-palm-900">{formatMoney(totals.egp + num(header.fridge_cost_egp))}</p>
          </div>
        </div>

        <Field label="ملاحظات" error={errors.notes}>
          <Textarea
            value={header.notes}
            onChange={(e) => setH('notes', e.target.value)}
            placeholder="ملاحظات إضافية عن الشحنة…"
          />
        </Field>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- نافذة العرض
function ReceiptViewModal({
  receipt,
  onClose,
  onEdit,
  onDelete,
}: {
  receipt: Receipt | null;
  onClose: () => void;
  onEdit: (r: Receipt) => void;
  onDelete: (r: Receipt) => void;
}) {
  if (!receipt) return null;
  const info: [string, string][] = [
    ['المورّد', receipt.supplier_name],
    ['تاريخ الاستلام', formatDate(receipt.date)],
    ['سعر التحويل', `${formatNumber(receipt.exchange_rate, 4)} جنيه لكل ريال`],
    ['تكلفة الثلاجة', num(receipt.fridge_cost_egp) ? formatMoney(receipt.fridge_cost_egp) : '—'],
    ['مرجع الفاتورة', receipt.invoice_ref || '—'],
    ['المُسلِّم', receipt.delivered_by || '—'],
    ['سجّلها', receipt.created_by_name],
  ];

  return (
    <Modal
      open
      onClose={onClose}
      title={receipt.reference}
      subtitle={`شحنة واردة — ${formatDate(receipt.date)}`}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إغلاق
          </Button>
          <Button variant="secondary" icon={<Printer className="h-4 w-4" />} onClick={printInvoice}>
            طباعة الفاتورة
          </Button>
          <Button variant="secondary" icon={<Pencil className="h-4 w-4" />} onClick={() => onEdit(receipt)}>
            تعديل
          </Button>
          <Button variant="danger" icon={<Trash2 className="h-4 w-4" />} onClick={() => onDelete(receipt)}>
            حذف
          </Button>
        </>
      }
    >
      <InvoicePrint
        title="فاتورة مورّد (شحنة واردة)"
        reference={receipt.reference}
        date={receipt.date}
        meta={info.filter(([k]) => k !== 'تكلفة الثلاجة')}
        columns={['الصنف', 'الماستر', 'الكراتين', 'الوزن', 'السعر بالريال', 'السعر بالجنيه']}
        rows={receipt.items.map((i) => [
          i.variety_name,
          formatNumber(i.masters),
          formatNumber(i.cartons),
          formatKg(i.weight_kg),
          formatMoney(i.total_price_sar, 'SAR'),
          formatMoney(i.line_cost_egp),
        ])}
        totals={[
          'الإجمالي',
          formatNumber(receipt.total_masters),
          formatNumber(receipt.total_cartons),
          formatKg(receipt.total_weight_kg),
          formatMoney(receipt.total_cost_sar, 'SAR'),
          formatMoney(receipt.total_cost_egp),
        ]}
        notes={receipt.notes}
        signatures={['توقيع المُسلِّم', 'توقيع المستلم']}
      />
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {info.map(([label, value]) => (
            <div key={label} className="rounded-lg bg-cream-50 px-3 py-2.5">
              <p className="text-xs text-sage-500">{label}</p>
              <p className="mt-0.5 text-sm font-semibold text-palm-900">{value}</p>
            </div>
          ))}
        </div>

        <div className="overflow-x-auto rounded-lg border border-sage-200">
          <table className="table-base">
            <thead>
              <tr>
                <th>الصنف</th>
                <th>الدفعة</th>
                <th>الماستر</th>
                <th>الكراتين</th>
                <th>الوزن</th>
                <th>السعر بالريال</th>
                <th>السعر بالجنيه</th>
              </tr>
            </thead>
            <tbody>
              {receipt.items.map((i) => (
                <tr key={i.id}>
                  <td className="font-medium">{i.variety_name}</td>
                  <td className="font-mono text-xs" dir="ltr">
                    {i.batch_code ?? '—'}
                  </td>
                  <td className="tabular-nums">{formatNumber(i.masters)}</td>
                  <td className="tabular-nums">{formatNumber(i.cartons)}</td>
                  <td className="tabular-nums">{formatKg(i.weight_kg)}</td>
                  <td className="tabular-nums">{formatMoney(i.total_price_sar, 'SAR')}</td>
                  <td className="tabular-nums">{formatMoney(i.line_cost_egp)}</td>
                </tr>
              ))}
              <tr className="bg-sage-50 font-semibold">
                <td colSpan={2}>الإجمالي</td>
                <td className="tabular-nums">{formatNumber(receipt.total_masters)}</td>
                <td className="tabular-nums">{formatNumber(receipt.total_cartons)}</td>
                <td className="tabular-nums">{formatKg(receipt.total_weight_kg)}</td>
                <td className="tabular-nums">{formatMoney(receipt.total_cost_sar, 'SAR')}</td>
                <td className="tabular-nums text-palm-900">{formatMoney(receipt.total_cost_egp)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {receipt.notes && <div className="rounded-lg bg-cream-50 p-3 text-sm text-sage-700">{receipt.notes}</div>}
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- الصفحة
export default function ReceiptsPage() {
  const [search, setSearch] = useState('');
  const [supplier, setSupplier] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  // نفس حد الـ md اللي DataTable بيبدّل عنده بين الجدول والبطاقات
  const isMobile = useMediaQuery('(max-width: 767px)');
  const pageSize = isMobile ? MOBILE_PAGE_SIZE : PAGE_SIZE;
  useEffect(() => setPage(1), [pageSize]);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Receipt | null>(null);
  const [viewTarget, setViewTarget] = useState<Receipt | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Receipt | null>(null);

  const debouncedSearch = useDebounce(search.trim());
  const allSuppliers = useSupplierOptions(false); // للفلتر: كل الموردين حتى غير النشطين
  const query = useReceiptsQuery({
    search: debouncedSearch,
    supplier,
    date__gte: from,
    date__lte: to,
    page,
    page_size: pageSize, // الترتيب من الباك اند: الأحدث الأول (-date, -id)
  });

  const invalidate = useInvalidateAll();
  const remove = useApiMutation((id: number) => receiptsApi.remove(id), { onSuccess: () => invalidate() });

  function openAdd() {
    setEditing(null);
    setFormOpen(true);
  }
  function openEdit(r: Receipt) {
    setViewTarget(null);
    setEditing(r);
    setFormOpen(true);
  }
  function askDelete(r: Receipt) {
    setViewTarget(null);
    setDeleteTarget(r);
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      await remove.mutateAsync(deleteTarget.id);
      toast('success', 'تم حذف الشحنة', deleteTarget.reference);
    } catch (err) {
      handleMutationError(err, 'تعذّر حذف الشحنة'); // مثلًا: اتباع منها
    }
    setDeleteTarget(null);
  }

  const columns: Column<Receipt>[] = [
    {
      key: 'ref',
      header: 'المرجع',
      render: (r) => (
        <span className="font-mono text-xs font-semibold text-palm-800" dir="ltr">
          {r.reference}
        </span>
      ),
    },
    { key: 'date', header: 'التاريخ', render: (r) => <span className="text-xs text-sage-600">{formatDate(r.date)}</span> },
    { key: 'supplier', header: 'الشركة / المورّد', render: (r) => <span className="font-medium">{r.supplier_name}</span> },
    {
      key: 'variety',
      header: 'الصنف',
      render: (r) => {
        const names = Array.from(new Set(r.items.map((i) => i.variety_name)));
        return (
          <div className="flex flex-wrap gap-1">
            {names.slice(0, 2).map((n) => (
              <Badge key={n} tone="gray" size="sm">
                {n}
              </Badge>
            ))}
            {names.length > 2 && (
              <Badge tone="gray" size="sm">
                +{names.length - 2}
              </Badge>
            )}
          </div>
        );
      },
    },
    { key: 'masters', header: 'الماستر', render: (r) => <span className="tabular-nums">{formatNumber(r.total_masters)}</span> },
    { key: 'cartons', header: 'الكراتين (3.5 كجم)', render: (r) => <span className="tabular-nums">{formatNumber(r.total_cartons)}</span> },
    { key: 'weight', header: 'الوزن الكلي', render: (r) => <span className="tabular-nums">{formatKg(r.total_weight_kg)}</span> },
    { key: 'sar', header: 'السعر بالريال', render: (r) => <span className="tabular-nums">{formatMoney(r.total_cost_sar, 'SAR')}</span> },
    { key: 'rate', header: 'سعر التحويل', render: (r) => <span className="tabular-nums">{formatNumber(r.exchange_rate, 4)}</span> },
    {
      key: 'egp',
      header: 'السعر بالجنيه',
      render: (r) => <span className="font-semibold tabular-nums text-palm-800">{formatMoney(r.total_cost_egp)}</span>,
    },
    { key: 'by', header: 'المسجِّل', render: (r) => <span className="text-xs text-sage-600">{r.created_by_name}</span> },
    {
      key: 'actions',
      header: '',
      align: 'left',
      render: (r) => (
        <div className="flex items-center justify-end gap-1">
          <button
            onClick={(e) => {
              e.stopPropagation();
              setViewTarget(r);
            }}
            className="rounded-md p-1.5 text-sage-500 hover:bg-sage-100 hover:text-palm-700"
            title="عرض"
            aria-label="عرض"
          >
            <Eye className="h-4 w-4" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              openEdit(r);
            }}
            className="rounded-md p-1.5 text-sage-500 hover:bg-sage-100 hover:text-palm-700"
            title="تعديل"
            aria-label="تعديل"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              askDelete(r);
            }}
            className="rounded-md p-1.5 text-sage-500 hover:bg-red-50 hover:text-red-600"
            title="حذف"
            aria-label="حذف"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="الوارد والاستلام"
        description="استلام شحنات التمور من الموردين. الكراتين والوزن والسعر بالجنيه بيتحسبوا تلقائي، وكل شحنة بتفتح دفعات جديدة في المخزن"
        action={
          <Button icon={<Plus className="h-4 w-4" />} onClick={openAdd}>
            استلام شحنة جديدة
          </Button>
        }
        filters={
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="min-w-[200px] flex-1">
              <TextInput
                icon={<Search className="h-4 w-4" />}
                placeholder="بحث بالمرجع أو الفاتورة أو المورّد…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <Select
              value={supplier}
              onChange={(e) => {
                setSupplier(e.target.value);
                setPage(1);
              }}
              className="w-48"
              aria-label="المورّد"
            >
              <option value="">كل الموردين</option>
              {(allSuppliers.data ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
            <DateRange
              from={from}
              to={to}
              onFromChange={(v) => {
                setFrom(v);
                setPage(1);
              }}
              onToChange={(v) => {
                setTo(v);
                setPage(1);
              }}
            />
          </div>
        }
      />

      <ServerTable
        query={query}
        columns={columns}
        page={page}
        onPageChange={setPage}
        pageSize={pageSize}
        compactPaginationOnMobile
        onRowClick={(r) => setViewTarget(r)}
        emptyIcon={<PackagePlus className="h-7 w-7" />}
        emptyTitle="لا توجد شحنات واردة"
        emptyDescription="جرّب تغيير البحث أو الفلتر، أو سجّل شحنة جديدة"
      />

      <ReceiptFormModal open={formOpen} editing={editing} onClose={() => setFormOpen(false)} />
      <ReceiptViewModal receipt={viewTarget} onClose={() => setViewTarget(null)} onEdit={openEdit} onDelete={askDelete} />

      <ConfirmDialog
        open={!!deleteTarget}
        title="حذف الشحنة"
        description={`هيتم حذف الشحنة ${deleteTarget?.reference ?? ''} ودفعاتها وحركاتها من المخزن، ولا يمكن التراجع. الحذف بيترفض لو اتباع أو اتحوّل كراتين من دفعاتها.`}
        confirmLabel="حذف الشحنة"
        tone="danger"
        onConfirm={confirmDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}