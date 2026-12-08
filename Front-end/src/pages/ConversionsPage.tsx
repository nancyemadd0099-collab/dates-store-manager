import { useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, Repeat, Search, Trash2 } from 'lucide-react';
import { useApiMutation, useConversionsQuery, useInvalidateAll } from '@/api/hooks';
import { useBatchOptions, useVarietyOptions } from '@/api/pickers';
import { conversionsApi, handleMutationError } from '@/api/resources';
import PageHeader from '@/components/ui/PageHeader';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import ServerTable from '@/components/ui/ServerTable';
import type { Column } from '@/components/ui/DataTable';
import { Field, Select, TextInput, Textarea } from '@/components/ui/Field';
import { toast } from '@/components/ui/Toast';
import { useDebounce } from '@/lib/useDebounce';
import { smallFromBig } from '@/lib/rules';
import { formatDate, formatMoney, formatNumber, num, todayISO } from '@/lib/format';
import type { Conversion, ConversionWrite } from '@/types';

const PAGE_SIZE = 10;

interface ConvForm {
  date: string;
  variety: string;
  batch: string;
  big_cartons: string;
  conversion_cost: string;
  notes: string;
}

const EMPTY: ConvForm = { date: '', variety: '', batch: '', big_cartons: '', conversion_cost: '', notes: '' };

// ---------------------------------------------------------------- نموذج الإضافة والتعديل
function ConversionFormModal({
  open,
  editing,
  onClose,
}: {
  open: boolean;
  editing: Conversion | null;
  onClose: () => void;
}) {
  const invalidate = useInvalidateAll();
  const varietiesQ = useVarietyOptions(true);
  const [form, setForm] = useState<ConvForm>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const varietyId = form.variety ? Number(form.variety) : null;
  // في الإضافة: الدفعات اللي فيها رصيد بس. في التعديل: كل دفعات الصنف
  const batchesQ = useBatchOptions(varietyId, !editing);
  const batches = batchesQ.data ?? [];

  const save = useApiMutation(
    (v: { id?: number; body: ConversionWrite }) =>
      v.id ? conversionsApi.update(v.id, v.body) : conversionsApi.create(v.body),
    { onSuccess: () => invalidate() },
  );

  const varietyChoices = useMemo(() => {
    const list = (varietiesQ.data ?? []).map((v) => ({ id: v.id, name: v.name_ar }));
    if (editing && !list.some((v) => v.id === editing.variety_id)) {
      list.push({ id: editing.variety_id, name: editing.variety_name });
    }
    return list;
  }, [varietiesQ.data, editing]);

  useEffect(() => {
    if (!open) return;
    setForm(
      editing
        ? {
            date: editing.date,
            variety: String(editing.variety_id),
            batch: String(editing.batch),
            big_cartons: String(editing.big_cartons),
            conversion_cost: String(num(editing.conversion_cost_egp)),
            notes: editing.notes,
          }
        : { ...EMPTY, date: todayISO() },
    );
    setErrors({});
  }, [open, editing]);

  const set = <K extends keyof ConvForm>(key: K, value: ConvForm[K]) => setForm((f) => ({ ...f, [key]: value }));

  const selected = batches.find((b) => String(b.id) === form.batch) ?? null;
  // في التعديل: كراتين التحويل نفسه بترجع للرصيد قبل الحساب
  const available = selected
    ? selected.balance_big + (editing && editing.batch === selected.id ? editing.big_cartons : 0)
    : 0;
  const big = Number(form.big_cartons) || 0;
  const small = smallFromBig(big);

  function validate() {
    const errs: Record<string, string> = {};
    if (!form.date) errs.date = 'التاريخ مطلوب';
    if (!form.variety) errs.variety = 'الصنف مطلوب';
    if (!form.batch) errs.batch = 'الدفعة مطلوبة';
    const n = Number(form.big_cartons);
    if (!form.big_cartons || !Number.isInteger(n) || n < 1) {
      errs.big_cartons = 'اكتب عدد كراتين صحيح (1 أو أكتر)';
    } else if (selected && n > available) {
      errs.big_cartons = `المتاح ${formatNumber(available)} كرتونة (3.5 كجم) بس`;
    }
    if (form.conversion_cost !== '' && num(form.conversion_cost) < 0) {
      errs.conversion_cost_egp = 'التكلفة لا يمكن أن تكون سالبة';
    }
    return errs;
  }

  async function submit() {
    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length) return;

    const body: ConversionWrite = {
      date: form.date,
      batch: Number(form.batch),
      big_cartons: Number(form.big_cartons),
      conversion_cost_egp: form.conversion_cost === '' ? '0' : form.conversion_cost,
      notes: form.notes.trim(),
    };

    try {
      const saved = await save.mutateAsync({ id: editing?.id, body });
      toast('success', editing ? 'تم تعديل التحويل' : 'تم تسجيل التحويل', saved.reference);
      onClose();
    } catch (err) {
      setErrors(handleMutationError(err, 'تعذّر حفظ التحويل'));
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? `تعديل التحويل ${editing.reference}` : 'تحويل كراتين جديد'}
      subtitle="فتح كراتين 3.5 كجم وتعبئتها في كراتين 1 كجم"
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={save.isPending}>
            إلغاء
          </Button>
          <Button onClick={submit} loading={save.isPending} icon={<Repeat className="h-4 w-4" />}>
            {editing ? 'حفظ التعديلات' : 'حفظ التحويل'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {errors.non_field_errors && (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {errors.non_field_errors}
          </div>
        )}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="تاريخ التحويل" error={errors.date} required>
            <TextInput type="date" value={form.date} onChange={(e) => set('date', e.target.value)} />
          </Field>
          <Field label="الصنف" error={errors.variety} required>
            <Select
              value={form.variety}
              onChange={(e) => setForm((f) => ({ ...f, variety: e.target.value, batch: '' }))}
            >
              <option value="">اختر الصنف…</option>
              {varietyChoices.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </Select>
          </Field>
          <div className="sm:col-span-2">
            <Field
              label="الدفعة"
              error={errors.batch}
              required
              hint={
                !form.variety
                  ? 'اختر الصنف الأول'
                  : batchesQ.isFetching
                    ? 'جارٍ تحميل الدفعات…'
                    : batches.length === 0
                      ? 'لا توجد دفعات متاحة لهذا الصنف'
                      : undefined
              }
            >
              <Select value={form.batch} onChange={(e) => set('batch', e.target.value)} disabled={!form.variety}>
                <option value="">{form.variety ? 'اختر الدفعة…' : 'اختر الصنف أولًا'}</option>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — 3.5 كجم: {formatNumber(b.balance_big)} · 1 كجم: {formatNumber(b.balance_small)}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field
            label="عدد كراتين 3.5 كجم المفتوحة"
            error={errors.big_cartons}
            required
            hint={selected ? `المتاح للتحويل: ${formatNumber(available)} كرتونة` : undefined}
          >
            <TextInput
              type="number"
              min="1"
              step="1"
              value={form.big_cartons}
              onChange={(e) => set('big_cartons', e.target.value)}
            />
          </Field>
          <div>
            <label className="label">عدد كراتين 1 كجم الناتجة (تلقائي)</label>
            <div className="rounded-lg border border-palm-200 bg-palm-50 px-3.5 py-2.5 text-lg font-bold tabular-nums text-palm-800">
              {formatNumber(small)}
            </div>
            <p className="mt-1 text-xs text-sage-500">
              العدد بيتحسب = الكراتين × 3.5 لأقرب رقم صحيح لتحت (مثلًا 10 ← 35، و3 ← 10)
            </p>
          </div>
          <div className="sm:col-span-2">
            <Field
              label="تكلفة التحويل (جنيه)"
              error={errors.conversion_cost_egp}
              hint="مصروف التعبئة والعمالة. بيتخصم من الربح"
            >
              <TextInput
                type="number"
                min="0"
                step="0.01"
                value={form.conversion_cost}
                onChange={(e) => set('conversion_cost', e.target.value)}
                placeholder="0"
                dir="ltr"
              />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="ملاحظات" error={errors.notes}>
              <Textarea value={form.notes} onChange={(e) => set('notes', e.target.value)} />
            </Field>
          </div>
        </div>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- الصفحة
export default function ConversionsPage() {
  const [search, setSearch] = useState('');
  const [variety, setVariety] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Conversion | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Conversion | null>(null);

  const debouncedSearch = useDebounce(search.trim());
  const allVarieties = useVarietyOptions(false);
  const query = useConversionsQuery({
    search: debouncedSearch,
    batch__variety: variety,
    date__gte: from,
    date__lte: to,
    page,
    page_size: PAGE_SIZE,
  });

  const invalidate = useInvalidateAll();
  const remove = useApiMutation((id: number) => conversionsApi.remove(id), { onSuccess: () => invalidate() });

  function openAdd() {
    setEditing(null);
    setFormOpen(true);
  }
  function openEdit(c: Conversion) {
    setEditing(c);
    setFormOpen(true);
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      await remove.mutateAsync(deleteTarget.id);
      toast('success', 'تم حذف التحويل', deleteTarget.reference);
    } catch (err) {
      handleMutationError(err, 'تعذّر حذف التحويل'); // مثلًا: الكراتين الصغيرة اتباعت
    }
    setDeleteTarget(null);
  }

  const columns: Column<Conversion>[] = [
    {
      key: 'ref',
      header: 'المرجع',
      render: (c) => (
        <span className="font-mono text-xs font-semibold text-palm-800" dir="ltr">
          {c.reference}
        </span>
      ),
    },
    { key: 'date', header: 'التاريخ', render: (c) => <span className="text-xs text-sage-600">{formatDate(c.date)}</span> },
    { key: 'variety', header: 'الصنف', render: (c) => <span className="font-medium">{c.variety_name}</span> },
    {
      key: 'batch',
      header: 'الدفعة',
      render: (c) => (
        <span className="font-mono text-xs" dir="ltr">
          {c.batch_code}
        </span>
      ),
    },
    {
      key: 'big',
      header: 'كراتين 3.5 كجم المفتوحة',
      render: (c) => <span className="tabular-nums">{formatNumber(c.big_cartons)}</span>,
    },
    {
      key: 'small',
      header: 'كراتين 1 كجم الناتجة',
      render: (c) => <span className="font-semibold tabular-nums text-palm-800">{formatNumber(c.small_cartons)}</span>,
    },
    {
      key: 'cost',
      header: 'تكلفة التحويل',
      render: (c) => <span className="tabular-nums">{formatMoney(c.conversion_cost_egp)}</span>,
    },
    { key: 'by', header: 'المسجِّل', render: (c) => <span className="text-xs text-sage-600">{c.created_by_name}</span> },
    {
      key: 'actions',
      header: '',
      align: 'left',
      render: (c) => (
        <div className="flex items-center justify-end gap-1">
          <button
            onClick={(e) => {
              e.stopPropagation();
              openEdit(c);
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
              setDeleteTarget(c);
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
        title="تحويل الكراتين"
        description="فتح كراتين 3.5 كجم وتعبئتها في كراتين 1 كجم. عدد الكراتين الناتجة بيتحسب تلقائي، وتكلفة التحويل بتتخصم من الربح"
        action={
          <Button icon={<Plus className="h-4 w-4" />} onClick={openAdd}>
            تحويل جديد
          </Button>
        }
        filters={
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="min-w-[200px] flex-1">
              <TextInput
                icon={<Search className="h-4 w-4" />}
                placeholder="بحث بالمرجع أو الدفعة أو الصنف…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <Select
              value={variety}
              onChange={(e) => {
                setVariety(e.target.value);
                setPage(1);
              }}
              className="w-44"
              aria-label="الصنف"
            >
              <option value="">كل الأصناف</option>
              {(allVarieties.data ?? []).map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name_ar}
                </option>
              ))}
            </Select>
            <TextInput
              type="date"
              value={from}
              onChange={(e) => {
                setFrom(e.target.value);
                setPage(1);
              }}
              className="w-40"
              aria-label="من تاريخ"
            />
            <TextInput
              type="date"
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                setPage(1);
              }}
              className="w-40"
              aria-label="إلى تاريخ"
            />
          </div>
        }
      />

      <ServerTable
        query={query}
        columns={columns}
        page={page}
        onPageChange={setPage}
        pageSize={PAGE_SIZE}
        onRowClick={openEdit}
        emptyIcon={<Repeat className="h-7 w-7" />}
        emptyTitle="لا توجد عمليات تحويل"
        emptyDescription="جرّب تغيير الفلتر، أو سجّل تحويلًا جديدًا"
        emptyAction={
          <Button icon={<Plus className="h-4 w-4" />} onClick={openAdd}>
            تحويل جديد
          </Button>
        }
      />

      <ConversionFormModal open={formOpen} editing={editing} onClose={() => setFormOpen(false)} />

      <ConfirmDialog
        open={!!deleteTarget}
        title="حذف التحويل"
        description={`هيتم حذف التحويل ${deleteTarget?.reference ?? ''} وترجع كراتين 3.5 كجم للدفعة. الحذف بيترفض لو الكراتين الناتجة (1 كجم) اتباعت.`}
        confirmLabel="حذف التحويل"
        tone="danger"
        onConfirm={confirmDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}