import { useEffect, useMemo, useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { Eye, PackageMinus, Pencil, Plus, Printer, Search, Trash2 } from 'lucide-react';
import { useApiMutation, useInvalidateAll, useIssuesQuery } from '@/api/hooks';
import { useCustomerOptions, useVarietyOptions } from '@/api/pickers';
import { batchesApi, handleMutationError, issuesApi } from '@/api/resources';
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
import { formatDate, formatMoney, formatNumber, num, todayISO } from '@/lib/format';
import type { Batch, Issue, IssueItem, IssueWrite } from '@/types';

const PAGE_SIZE = 10;

interface HeaderForm {
  date: string;
  customer: string;
  notes: string;
  paid: string; // المدفوع وقت البيع
}

interface ItemForm {
  key: number;
  variety: string;
  batch: string;
  big: string; // عدد كراتين 3.5 كجم
  bigPrice: string; // سعر الكرتونة 3.5 كجم
  small: string; // عدد كراتين 1 كجم
  smallPrice: string; // سعر الكرتونة 1 كجم
}

let itemKey = 0;
const newItem = (): ItemForm => ({ key: ++itemKey, variety: '', batch: '', big: '', bigPrice: '', small: '', smallPrice: '' });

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
function IssueFormModal({
  open,
  editing,
  onClose,
}: {
  open: boolean;
  editing: Issue | null;
  onClose: () => void;
}) {
  const invalidate = useInvalidateAll();
  const customersQ = useCustomerOptions(true);
  const varietiesQ = useVarietyOptions(true);

  const [header, setHeader] = useState<HeaderForm>({ date: '', customer: '', notes: '', paid: '' });
  const [items, setItems] = useState<ItemForm[]>([newItem()]);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const save = useApiMutation(
    (v: { id?: number; body: Partial<IssueWrite> }) =>
      v.id ? issuesApi.update(v.id, v.body) : issuesApi.create(v.body as IssueWrite),
    { onSuccess: () => invalidate() },
  );

  // دفعات كل صنف مختار (بنجيبها مرة لكل صنف). في الإضافة: اللي فيها رصيد بس. في التعديل: كل الدفعات
  const varietyIds = useMemo(
    () => Array.from(new Set(items.map((i) => Number(i.variety)).filter(Boolean))).sort((a, b) => a - b),
    [items],
  );
  const availableOnly = !editing;
  const batchResults = useQueries({
    queries: varietyIds.map((vid) => ({
      queryKey: ['pick', 'batches', vid, availableOnly],
      queryFn: async () =>
        (await batchesApi.list({ variety: vid, available: availableOnly ? 'true' : '', page_size: 500 })).results,
      staleTime: 0,
      enabled: open,
    })),
  });
  const batchesOf = (vid: number): Batch[] => {
    const idx = varietyIds.indexOf(vid);
    return idx >= 0 ? (batchResults[idx]?.data ?? []) : [];
  };
  const isLoadingBatches = (vid: number) => {
    const idx = varietyIds.indexOf(vid);
    return idx >= 0 ? !!batchResults[idx]?.isFetching : false;
  };
  const batchById = new Map<number, Batch>();
  batchResults.forEach((r) => r.data?.forEach((b) => batchById.set(b.id, b)));

  // في التعديل: كميات العملية القديمة بترجع للرصيد قبل ما نتحقق من الجديدة (زي ما السيرفر بيعمل)
  const returned = useMemo(() => {
    const m = new Map<number, { big: number; small: number }>();
    for (const it of editing?.items ?? []) {
      const r = m.get(it.batch) ?? { big: 0, small: 0 };
      r.big += it.big_cartons;
      r.small += it.small_cartons;
      m.set(it.batch, r);
    }
    return m;
  }, [editing]);
  const availableOf = (b: Batch) => {
    const r = returned.get(b.id);
    return { big: b.balance_big + (r?.big ?? 0), small: b.balance_small + (r?.small ?? 0) };
  };

  // لو العميل أو الصنف اتعطّل بعد العملية: يفضل ظاهر في القايمة وقت التعديل
  const customerChoices = useMemo(() => {
    const list = (customersQ.data ?? []).map((c) => ({ id: c.id, name: c.name }));
    if (editing && !list.some((c) => c.id === editing.customer)) {
      list.unshift({ id: editing.customer, name: editing.customer_name });
    }
    return list;
  }, [customersQ.data, editing]);

  const varietyChoices = useMemo(() => {
    const list = (varietiesQ.data ?? []).map((v) => ({ id: v.id, name: v.name_ar }));
    for (const it of editing?.items ?? []) {
      if (!list.some((v) => v.id === it.variety_id)) list.push({ id: it.variety_id, name: it.variety_name });
    }
    return list;
  }, [varietiesQ.data, editing]);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      const paid = num(editing.paid_amount);
      setHeader({
        date: editing.date,
        customer: String(editing.customer),
        notes: editing.notes,
        paid: paid ? String(paid) : '',
      });
      setItems(
        editing.items.map((i) => ({
          key: ++itemKey,
          variety: String(i.variety_id),
          batch: String(i.batch),
          big: i.big_cartons ? String(i.big_cartons) : '',
          bigPrice: i.big_cartons ? String(num(i.big_price)) : '',
          small: i.small_cartons ? String(i.small_cartons) : '',
          smallPrice: i.small_cartons ? String(num(i.small_price)) : '',
        })),
      );
    } else {
      setHeader({ date: todayISO(), customer: '', notes: '', paid: '' });
      setItems([newItem()]);
    }
    setErrors({});
  }, [open, editing]);

  const setH = <K extends keyof HeaderForm>(key: K, value: HeaderForm[K]) =>
    setHeader((h) => ({ ...h, [key]: value }));
  const updateItem = (key: number, patch: Partial<ItemForm>) =>
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, ...patch } : it)));

  // الحسابات التلقائية (للعرض فقط)
  const calc = items.map((it) => {
    const big = Number(it.big) || 0;
    const small = Number(it.small) || 0;
    return { big, small, total: big * num(it.bigPrice) + small * num(it.smallPrice) };
  });
  const totals = calc.reduce(
    (t, c) => ({ big: t.big + c.big, small: t.small + c.small, total: t.total + c.total }),
    { big: 0, small: 0, total: 0 },
  );

  // المدفوع والباقي. في التعديل: أي تحصيلات تانية اتسجّلت على العملية من صفحة التحصيلات بتتحسب في الباقي
  const otherPaid = editing ? Math.max(0, num(editing.total_paid) - num(editing.paid_amount)) : 0;
  const paid = num(header.paid);
  const remaining = totals.total - paid - otherPaid;

  function validate() {
    const errs: Record<string, string> = {};
    const put = (key: string, msg: string) => {
      if (!errs[key]) errs[key] = msg;
    };
    if (!header.date) errs.date = 'التاريخ مطلوب';
    if (!header.customer) errs.customer = 'العميل مطلوب';

    if (header.paid !== '' && paid < 0) errs.paid_amount = 'المبلغ المدفوع لا يمكن أن يكون سالبًا';
    else if (paid + otherPaid > totals.total + 0.005) errs.paid_amount = 'المبلغ المدفوع أكبر من السعر النهائي';

    const used = new Map<number, { big: number; small: number }>();
    items.forEach((it, i) => {
      const big = Number(it.big) || 0;
      const small = Number(it.small) || 0;
      if (!it.variety) put(`items.${i}.variety`, 'الصنف مطلوب');
      if (!it.batch) put(`items.${i}.batch`, 'الدفعة مطلوبة');
      if (it.big !== '' && (!Number.isInteger(Number(it.big)) || Number(it.big) < 0)) {
        put(`items.${i}.big_cartons`, 'اكتب رقمًا صحيحًا (0 أو أكتر)');
      }
      if (it.small !== '' && (!Number.isInteger(Number(it.small)) || Number(it.small) < 0)) {
        put(`items.${i}.small_cartons`, 'اكتب رقمًا صحيحًا (0 أو أكتر)');
      }
      if (big + small < 1) {
        put(`items.${i}.non_field_errors`, 'أدخل عدد كراتين 3.5 كجم أو كراتين 1 كجم (واحد منهم على الأقل)');
      }
      if (big > 0 && (it.bigPrice === '' || num(it.bigPrice) < 0)) put(`items.${i}.big_price`, 'اكتب سعر الكرتونة');
      if (small > 0 && (it.smallPrice === '' || num(it.smallPrice) < 0)) put(`items.${i}.small_price`, 'اكتب سعر الكرتونة');

      // الرصيد: بنجمع اللي اتطلب من نفس الدفعة في كل البنود
      const batch = it.batch ? batchById.get(Number(it.batch)) : undefined;
      if (batch) {
        const u = used.get(batch.id) ?? { big: 0, small: 0 };
        u.big += big;
        u.small += small;
        used.set(batch.id, u);
        const av = availableOf(batch);
        if (u.big > av.big) put(`items.${i}.big_cartons`, `المتاح ${formatNumber(av.big)} كرتونة (3.5 كجم) بس`);
        if (u.small > av.small) put(`items.${i}.small_cartons`, `المتاح ${formatNumber(av.small)} كرتونة (1 كجم) بس`);
      }
    });
    return errs;
  }

  async function submit() {
    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length) return;

    const body: Partial<IssueWrite> = {
      date: header.date,
      notes: header.notes.trim(),
      paid_amount: header.paid === '' ? '0' : header.paid,
      items: items.map((it) => ({
        batch: Number(it.batch),
        big_cartons: Number(it.big) || 0,
        big_price: it.bigPrice === '' ? '0' : it.bigPrice,
        small_cartons: Number(it.small) || 0,
        small_price: it.smallPrice === '' ? '0' : it.smallPrice,
      })),
    };
    // في التعديل: لو العميل ما اتغيرش منبعتوش (السيرفر بيرفض العميل المعطّل)
    if (!editing || String(editing.customer) !== header.customer) body.customer = Number(header.customer);

    try {
      const saved = await save.mutateAsync({ id: editing?.id, body });
      toast('success', editing ? 'تم تعديل عملية البيع' : 'تم تسجيل عملية البيع', saved.reference);
      onClose();
    } catch (err) {
      setErrors(handleMutationError(err, 'تعذّر حفظ عملية البيع'));
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? `تعديل عملية البيع ${editing.reference}` : 'عملية بيع جديدة'}
      subtitle="الحفظ بيخصم الكراتين من رصيد المخزن فورًا"
      size="xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={save.isPending}>
            إلغاء
          </Button>
          <Button onClick={submit} loading={save.isPending} icon={<PackageMinus className="h-4 w-4" />}>
            {editing ? 'حفظ التعديلات' : 'حفظ وخصم الرصيد'}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {(errors.non_field_errors || errors.items) && (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {errors.non_field_errors ?? errors.items}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="تاريخ البيع" error={errors.date} required>
            <TextInput type="date" value={header.date} onChange={(e) => setH('date', e.target.value)} />
          </Field>
          <Field label="اسم الشركة / العميل" error={errors.customer} required>
            <Select value={header.customer} onChange={(e) => setH('customer', e.target.value)}>
              <option value="">اختر العميل…</option>
              {customerChoices.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <h4 className="text-sm font-bold text-palm-900">بنود البيع</h4>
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
              const vid = Number(it.variety) || 0;
              const list = vid ? batchesOf(vid) : [];
              const batch = it.batch ? batchById.get(Number(it.batch)) : undefined;
              const av = batch ? availableOf(batch) : null;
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
                        onChange={(e) => updateItem(it.key, { variety: e.target.value, batch: '' })}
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
                    <div className="col-span-2">
                      <label className={itemLabel}>الدفعة</label>
                      <Select
                        value={it.batch}
                        onChange={(e) => updateItem(it.key, { batch: e.target.value })}
                        disabled={!vid}
                        className="text-xs"
                      >
                        <option value="">{vid ? 'اختر الدفعة…' : 'اختر الصنف أولًا'}</option>
                        {list.map((b) => {
                          const a = availableOf(b);
                          return (
                            <option key={b.id} value={b.id}>
                              {b.code} — 3.5 كجم: {formatNumber(a.big)} · 1 كجم: {formatNumber(a.small)}
                            </option>
                          );
                        })}
                      </Select>
                      {vid > 0 && !isLoadingBatches(vid) && list.length === 0 && (
                        <p className="mt-1 text-[11px] text-sage-500">لا توجد دفعات متاحة لهذا الصنف</p>
                      )}
                      <ErrorText text={errors[`items.${i}.batch`]} />
                    </div>

                    <div>
                      <label className={itemLabel}>عدد كراتين 3.5 كجم</label>
                      <TextInput
                        type="number"
                        min="0"
                        step="1"
                        value={it.big}
                        onChange={(e) => updateItem(it.key, { big: e.target.value })}
                        className="text-xs"
                      />
                      <ErrorText text={errors[`items.${i}.big_cartons`]} />
                    </div>
                    <div>
                      <label className={itemLabel}>سعر الكرتونة 3.5 كجم (جنيه)</label>
                      <TextInput
                        type="number"
                        min="0"
                        step="0.01"
                        value={it.bigPrice}
                        onChange={(e) => updateItem(it.key, { bigPrice: e.target.value })}
                        className="text-xs"
                        dir="ltr"
                      />
                      <ErrorText text={errors[`items.${i}.big_price`]} />
                    </div>
                    <div>
                      <label className={itemLabel}>عدد كراتين 1 كجم</label>
                      <TextInput
                        type="number"
                        min="0"
                        step="1"
                        value={it.small}
                        onChange={(e) => updateItem(it.key, { small: e.target.value })}
                        className="text-xs"
                      />
                      <ErrorText text={errors[`items.${i}.small_cartons`]} />
                    </div>
                    <div>
                      <label className={itemLabel}>سعر الكرتونة 1 كجم (جنيه)</label>
                      <TextInput
                        type="number"
                        min="0"
                        step="0.01"
                        value={it.smallPrice}
                        onChange={(e) => updateItem(it.key, { smallPrice: e.target.value })}
                        className="text-xs"
                        dir="ltr"
                      />
                      <ErrorText text={errors[`items.${i}.small_price`]} />
                    </div>
                  </div>
                  <ErrorText text={errors[`items.${i}.non_field_errors`]} />

                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <Readout label="المتاح (3.5 كجم)" value={av ? formatNumber(av.big) : '—'} />
                    <Readout label="المتاح (1 كجم)" value={av ? formatNumber(av.small) : '—'} />
                    <Readout label="السعر النهائي للبند (تلقائي)" value={formatMoney(c.total)} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 rounded-lg bg-gold-50 px-4 py-3">
          <div>
            <p className="text-[11px] text-gold-800">كراتين 3.5 كجم</p>
            <p className="font-bold tabular-nums text-gold-900">{formatNumber(totals.big)}</p>
          </div>
          <div>
            <p className="text-[11px] text-gold-800">كراتين 1 كجم</p>
            <p className="font-bold tabular-nums text-gold-900">{formatNumber(totals.small)}</p>
          </div>
          <div>
            <p className="text-[11px] text-gold-800">السعر النهائي</p>
            <p className="font-bold tabular-nums text-gold-900">{formatMoney(totals.total)}</p>
          </div>
        </div>

        {/* المدفوع والباقي */}
        <div className="rounded-lg border border-sage-200 bg-cream-50 p-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field
              label="دفع كام (جنيه)"
              error={errors.paid_amount}
              hint="المبلغ المدفوع وقت البيع. بيتسجّل تلقائي في تحصيلات العملاء"
            >
              <TextInput
                type="number"
                min="0"
                step="0.01"
                value={header.paid}
                onChange={(e) => setH('paid', e.target.value)}
                placeholder="0"
                dir="ltr"
              />
            </Field>
            <div>
              <label className="label">باقي كام (تلقائي)</label>
              <div
                className={`rounded-lg border px-3.5 py-2.5 text-lg font-bold tabular-nums ${
                  remaining > 0.004
                    ? 'border-red-200 bg-red-50 text-red-600'
                    : 'border-palm-200 bg-palm-50 text-palm-800'
                }`}
              >
                {formatMoney(remaining)}
              </div>
              <p className="mt-1 text-xs text-sage-500">السعر النهائي − المدفوع</p>
            </div>
          </div>
          {otherPaid > 0 && (
            <p className="mt-3 text-xs text-sage-600">
              فيه تحصيلات تانية مسجّلة على العملية دي بقيمة {formatMoney(otherPaid)} وهي متحسوبة في الباقي.
            </p>
          )}
        </div>

        <Field label="ملاحظات" error={errors.notes}>
          <Textarea value={header.notes} onChange={(e) => setH('notes', e.target.value)} placeholder="ملاحظات إضافية…" />
        </Field>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- نافذة العرض
function IssueViewModal({
  issue,
  onClose,
  onEdit,
  onDelete,
}: {
  issue: Issue | null;
  onClose: () => void;
  onEdit: (i: Issue) => void;
  onDelete: (i: Issue) => void;
}) {
  if (!issue) return null;
  const totalCost = issue.items.reduce((sum, i) => sum + num(i.line_cost_egp), 0);
  const remaining = num(issue.remaining);

  return (
    <Modal
      open
      onClose={onClose}
      title={issue.reference}
      subtitle={`عملية بيع — ${formatDate(issue.date)}`}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إغلاق
          </Button>
          <Button variant="secondary" icon={<Printer className="h-4 w-4" />} onClick={printInvoice}>
            طباعة الفاتورة
          </Button>
          <Button variant="secondary" icon={<Pencil className="h-4 w-4" />} onClick={() => onEdit(issue)}>
            تعديل
          </Button>
          <Button variant="danger" icon={<Trash2 className="h-4 w-4" />} onClick={() => onDelete(issue)}>
            حذف
          </Button>
        </>
      }
    >
      <InvoicePrint
        title="فاتورة بيع"
        reference={issue.reference}
        date={issue.date}
        meta={[
          ['العميل', issue.customer_name],
          ['التاريخ', formatDate(issue.date)],
        ]}
        columns={['الصنف', 'كراتين 3.5 كجم', 'سعر الكرتونة', 'كراتين 1 كجم', 'سعر الكرتونة', 'الإجمالي']}
        rows={issue.items.map((i) => [
          i.variety_name,
          formatNumber(i.big_cartons),
          i.big_cartons ? formatMoney(i.big_price) : '—',
          formatNumber(i.small_cartons),
          i.small_cartons ? formatMoney(i.small_price) : '—',
          formatMoney(i.line_revenue),
        ])}
        totals={[
          'الإجمالي',
          formatNumber(issue.total_big_cartons),
          '',
          formatNumber(issue.total_small_cartons),
          '',
          formatMoney(issue.total_revenue),
        ]}
        summary={[
          ['إجمالي الفاتورة', formatMoney(issue.total_revenue)],
          ['المدفوع', formatMoney(issue.total_paid)],
          ['الباقي', formatMoney(remaining)],
        ]}
        notes={issue.notes}
        signatures={['توقيع المستلم', 'توقيع البائع']}
      />
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {[
            ['العميل', issue.customer_name],
            ['التاريخ', formatDate(issue.date)],
            ['سجّلها', issue.created_by_name],
            ['المدفوع', formatMoney(issue.total_paid)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-lg bg-cream-50 px-3 py-2.5">
              <p className="text-xs text-sage-500">{label}</p>
              <p className="mt-0.5 text-sm font-semibold text-palm-900">{value}</p>
            </div>
          ))}
          <div className={`rounded-lg px-3 py-2.5 ${remaining > 0.004 ? 'bg-red-50' : 'bg-palm-50'}`}>
            <p className="text-xs text-sage-500">الباقي</p>
            <p className={`mt-0.5 text-sm font-bold tabular-nums ${remaining > 0.004 ? 'text-red-600' : 'text-palm-800'}`}>
              {formatMoney(remaining)}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg border border-sage-200">
          <table className="table-base">
            <thead>
              <tr>
                <th>الصنف</th>
                <th>الدفعة</th>
                <th>كراتين 3.5 كجم</th>
                <th>سعر الكرتونة</th>
                <th>كراتين 1 كجم</th>
                <th>سعر الكرتونة</th>
                <th>السعر النهائي</th>
                <th title="تكلفة شراء الكراتين المباعة في البند ده (من تكلفة الدفعة)">التكلفة</th>
              </tr>
            </thead>
            <tbody>
              {issue.items.map((i) => (
                <tr key={i.id}>
                  <td className="font-medium">{i.variety_name}</td>
                  <td className="font-mono text-xs" dir="ltr">
                    {i.batch_code}
                  </td>
                  <td className="tabular-nums">{formatNumber(i.big_cartons)}</td>
                  <td className="tabular-nums">{i.big_cartons ? formatMoney(i.big_price) : '—'}</td>
                  <td className="tabular-nums">{formatNumber(i.small_cartons)}</td>
                  <td className="tabular-nums">{i.small_cartons ? formatMoney(i.small_price) : '—'}</td>
                  <td className="font-semibold tabular-nums">{formatMoney(i.line_revenue)}</td>
                  <td className="tabular-nums text-sage-600">{formatMoney(i.line_cost_egp)}</td>
                </tr>
              ))}
              <tr className="bg-sage-50 font-semibold">
                <td colSpan={2}>الإجمالي</td>
                <td className="tabular-nums">{formatNumber(issue.total_big_cartons)}</td>
                <td />
                <td className="tabular-nums">{formatNumber(issue.total_small_cartons)}</td>
                <td />
                <td className="tabular-nums text-palm-900">{formatMoney(issue.total_revenue)}</td>
                <td className="tabular-nums">{formatMoney(totalCost)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {issue.notes && <div className="rounded-lg bg-cream-50 p-3 text-sm text-sage-700">{issue.notes}</div>}
      </div>
    </Modal>
  );
}

// أسعار الكراتين في الجدول: سعر واحد لو كل البنود بنفس السعر، وإلا "متعدد"
function priceCell(items: IssueItem[], kind: 'big' | 'small') {
  const used = items.filter((i) => (kind === 'big' ? i.big_cartons : i.small_cartons) > 0);
  const prices = Array.from(new Set(used.map((i) => num(kind === 'big' ? i.big_price : i.small_price))));
  if (prices.length === 0) return <span className="text-sage-400">—</span>;
  if (prices.length === 1) return <span className="tabular-nums">{formatMoney(prices[0])}</span>;
  return (
    <Badge tone="gray" size="sm">
      متعدد
    </Badge>
  );
}

// ---------------------------------------------------------------- الصفحة
export default function IssuesPage() {
  const [search, setSearch] = useState('');
  const [customer, setCustomer] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Issue | null>(null);
  const [viewTarget, setViewTarget] = useState<Issue | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Issue | null>(null);

  const debouncedSearch = useDebounce(search.trim());
  const allCustomers = useCustomerOptions(false); // للفلتر: كل العملاء حتى غير النشطين
  const query = useIssuesQuery({
    search: debouncedSearch,
    customer,
    date__gte: from,
    date__lte: to,
    page,
    page_size: PAGE_SIZE,
  });

  const invalidate = useInvalidateAll();
  const remove = useApiMutation((id: number) => issuesApi.remove(id), { onSuccess: () => invalidate() });

  function openAdd() {
    setEditing(null);
    setFormOpen(true);
  }
  function openEdit(i: Issue) {
    setViewTarget(null);
    setEditing(i);
    setFormOpen(true);
  }
  function askDelete(i: Issue) {
    setViewTarget(null);
    setDeleteTarget(i);
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      await remove.mutateAsync(deleteTarget.id);
      toast('success', 'تم حذف عملية البيع', deleteTarget.reference);
    } catch (err) {
      handleMutationError(err, 'تعذّر حذف عملية البيع'); // مثلًا: عليها تحصيلات تانية مربوطة
    }
    setDeleteTarget(null);
  }

  const columns: Column<Issue>[] = [
    {
      key: 'ref',
      header: 'المرجع',
      render: (i) => (
        <span className="font-mono text-xs font-semibold text-palm-800" dir="ltr">
          {i.reference}
        </span>
      ),
    },
    { key: 'date', header: 'التاريخ', render: (i) => <span className="text-xs text-sage-600">{formatDate(i.date)}</span> },
    { key: 'customer', header: 'الشركة / العميل', render: (i) => <span className="font-medium">{i.customer_name}</span> },
    {
      key: 'variety',
      header: 'الصنف',
      render: (i) => {
        const names = Array.from(new Set(i.items.map((x) => x.variety_name)));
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
    { key: 'big', header: 'كراتين 3.5 كجم', render: (i) => <span className="tabular-nums">{formatNumber(i.total_big_cartons)}</span> },
    { key: 'bigPrice', header: 'سعر الكرتونة 3.5', render: (i) => priceCell(i.items, 'big') },
    { key: 'small', header: 'كراتين 1 كجم', render: (i) => <span className="tabular-nums">{formatNumber(i.total_small_cartons)}</span> },
    { key: 'smallPrice', header: 'سعر الكرتونة 1', render: (i) => priceCell(i.items, 'small') },
    {
      key: 'total',
      header: 'السعر النهائي',
      render: (i) => <span className="font-semibold tabular-nums text-palm-800">{formatMoney(i.total_revenue)}</span>,
    },
    { key: 'paid', header: 'المدفوع', render: (i) => <span className="tabular-nums">{formatMoney(i.total_paid)}</span> },
    {
      key: 'remaining',
      header: 'الباقي',
      render: (i) => (
        <span className={`font-semibold tabular-nums ${num(i.remaining) > 0.004 ? 'text-red-600' : 'text-palm-700'}`}>
          {formatMoney(i.remaining)}
        </span>
      ),
    },
    { key: 'by', header: 'المسجِّل', render: (i) => <span className="text-xs text-sage-600">{i.created_by_name}</span> },
    {
      key: 'actions',
      header: '',
      align: 'left',
      render: (i) => (
        <div className="flex items-center justify-end gap-1">
          <button
            onClick={(e) => {
              e.stopPropagation();
              setViewTarget(i);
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
              openEdit(i);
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
              askDelete(i);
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
        title="الصادر"
        description="البيع بالكرتونة بسعرين: كراتين 3.5 كجم وكراتين 1 كجم. السعر النهائي والباقي على العميل بيتحسبوا تلقائي، والمدفوع بيتسجّل في تحصيلات العملاء"
        action={
          <Button icon={<Plus className="h-4 w-4" />} onClick={openAdd}>
            عملية بيع جديدة
          </Button>
        }
        filters={
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="min-w-[200px] flex-1">
              <TextInput
                icon={<Search className="h-4 w-4" />}
                placeholder="بحث بالمرجع أو اسم العميل…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <Select
              value={customer}
              onChange={(e) => {
                setCustomer(e.target.value);
                setPage(1);
              }}
              className="w-48"
              aria-label="العميل"
            >
              <option value="">كل العملاء</option>
              {(allCustomers.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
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
        pageSize={PAGE_SIZE}
        onRowClick={(i) => setViewTarget(i)}
        emptyIcon={<PackageMinus className="h-7 w-7" />}
        emptyTitle="لا توجد عمليات بيع"
        emptyDescription="جرّب تغيير البحث أو الفلتر، أو سجّل عملية بيع جديدة"
        emptyAction={
          <Button icon={<Plus className="h-4 w-4" />} onClick={openAdd}>
            عملية بيع جديدة
          </Button>
        }
      />

      <IssueFormModal open={formOpen} editing={editing} onClose={() => setFormOpen(false)} />
      <IssueViewModal issue={viewTarget} onClose={() => setViewTarget(null)} onEdit={openEdit} onDelete={askDelete} />

      <ConfirmDialog
        open={!!deleteTarget}
        title="حذف عملية البيع"
        description={`هيتم حذف العملية ${deleteTarget?.reference ?? ''} وتحصيلها التلقائي (المدفوع وقت البيع)، وترجع الكراتين لرصيد المخزن. الحذف بيترفض لو عليها تحصيلات تانية اتسجّلت من صفحة التحصيلات (احذفها أو عدّلها الأول).`}
        confirmLabel="حذف العملية"
        tone="danger"
        onConfirm={confirmDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
