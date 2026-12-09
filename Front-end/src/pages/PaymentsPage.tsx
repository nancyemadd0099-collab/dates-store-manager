import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Eye, Pencil, Plus, Search, Trash2, Wallet } from 'lucide-react';
import { useApiMutation, useInvalidateAll, usePaymentsQuery } from '@/api/hooks';
import { useCustomerOptions } from '@/api/pickers';
import { customersApi, handleMutationError, paymentsApi } from '@/api/resources';
import PageHeader from '@/components/ui/PageHeader';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import Modal from '@/components/ui/Modal';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import ServerTable from '@/components/ui/ServerTable';
import type { Column } from '@/components/ui/DataTable';
import { Field, Select, TextInput, Textarea } from '@/components/ui/Field';
import { toast } from '@/components/ui/Toast';
import { useDebounce } from '@/lib/useDebounce';
import { PAYMENT_METHOD_LABEL, formatDate, formatMoney, num, todayISO } from '@/lib/format';
import type { CustomerPayment, CustomerPaymentWrite, PaymentMethod } from '@/types';

const PAGE_SIZE = 10;
const METHODS: PaymentMethod[] = ['cash', 'bank_transfer', 'cheque', 'other'];
const METHOD_TONE = { cash: 'palm', bank_transfer: 'blue', cheque: 'gold', other: 'gray' } as const;
const round2 = (n: number) => Math.round(n * 100) / 100;

interface PayForm {
  date: string;
  customer: string;
  amount: string;
  method: PaymentMethod;
  notes: string;
}

// ---------------------------------------------------------------- نموذج الإضافة والتعديل
function PaymentFormModal({
  open,
  editing,
  presetCustomer,
  onClose,
}: {
  open: boolean;
  editing: CustomerPayment | null;
  presetCustomer: number | null;
  onClose: () => void;
}) {
  const invalidate = useInvalidateAll();
  const customersQ = useCustomerOptions(true);

  const [form, setForm] = useState<PayForm>({ date: '', customer: '', amount: '', method: 'cash', notes: '' });
  const [alloc, setAlloc] = useState<Record<number, string>>({}); // رقم الفاتورة ← المبلغ الموزّع
  const [errors, setErrors] = useState<Record<string, string>>({});

  const save = useApiMutation(
    (v: { id?: number; body: CustomerPaymentWrite }) =>
      v.id ? paymentsApi.update(v.id, v.body) : paymentsApi.create(v.body),
    { onSuccess: () => invalidate() },
  );

  const customerId = Number(form.customer) || 0;

  // فواتير العميل (بنجيبها طازة كل مرة عشان المتبقي يكون دقيق)
  const accountQ = useQuery({
    queryKey: ['payform', 'account', customerId],
    queryFn: () => customersApi.account(customerId),
    enabled: open && customerId > 0,
    staleTime: 0,
    gcTime: 0,
  });

  const customerChoices = useMemo(() => {
    const list = (customersQ.data ?? []).map((c) => ({ id: c.id, name: c.name }));
    if (editing && !list.some((c) => c.id === editing.customer)) {
      list.unshift({ id: editing.customer, name: editing.customer_name });
    }
    return list;
  }, [customersQ.data, editing]);

  // الفواتير المستحقة. في التعديل: المبلغ اللي التحصيل ده موزّعه على الفاتورة بيرجع للمتبقي
  const invoices = useMemo(() => {
    const own = new Map<number, number>();
    if (editing && editing.customer === customerId) {
      for (const a of editing.allocations) own.set(a.issue, (own.get(a.issue) ?? 0) + num(a.amount));
    }
    return (accountQ.data?.invoices ?? [])
      .map((inv) => ({ ...inv, eff: round2(num(inv.remaining_egp) + (own.get(inv.id) ?? 0)) }))
      .filter((inv) => inv.eff > 0.004);
  }, [accountQ.data, editing, customerId]);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setForm({
        date: editing.date,
        customer: String(editing.customer),
        amount: String(num(editing.amount)),
        method: editing.method,
        notes: editing.notes,
      });
      setAlloc(Object.fromEntries(editing.allocations.map((a) => [a.issue, String(num(a.amount))])));
    } else {
      setForm({
        date: todayISO(),
        customer: presetCustomer ? String(presetCustomer) : '',
        amount: '',
        method: 'cash',
        notes: '',
      });
      setAlloc({});
    }
    setErrors({});
  }, [open, editing, presetCustomer]);

  const set = <K extends keyof PayForm>(key: K, value: PayForm[K]) => setForm((f) => ({ ...f, [key]: value }));

  const amount = num(form.amount);
  const allocated = round2(invoices.reduce((sum, inv) => sum + num(alloc[inv.id]), 0));
  const general = round2(amount - allocated);

  // توزيع تلقائي: الفواتير الأقدم الأول
  function autoDistribute() {
    let left = round2(amount);
    const next: Record<number, string> = {};
    for (const inv of [...invoices].sort((a, b) => a.date.localeCompare(b.date))) {
      if (left <= 0) break;
      const take = Math.min(inv.eff, left);
      next[inv.id] = String(round2(take));
      left = round2(left - take);
    }
    setAlloc(next);
  }

  function validate() {
    const errs: Record<string, string> = {};
    if (!form.date) errs.date = 'التاريخ مطلوب';
    if (!form.customer) errs.customer = 'العميل مطلوب';
    if (!(amount > 0)) errs.amount = 'اكتب مبلغًا أكبر من صفر';
    let sum = 0;
    for (const inv of invoices) {
      const raw = alloc[inv.id];
      if (raw === undefined || raw === '') continue;
      const v = num(raw);
      if (v < 0) errs[`alloc.${inv.id}`] = 'المبلغ لا يمكن أن يكون سالبًا';
      else if (v > inv.eff + 0.005) errs[`alloc.${inv.id}`] = `المتبقي على الفاتورة ${formatMoney(inv.eff)} بس`;
      sum += v;
    }
    if (sum > amount + 0.005) errs.allocations = 'مجموع التوزيع أكبر من مبلغ التحصيل';
    return errs;
  }

  async function submit() {
    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length) return;

    const body: CustomerPaymentWrite = {
      customer: Number(form.customer),
      date: form.date,
      amount: form.amount,
      method: form.method,
      notes: form.notes.trim(),
      allocations: invoices
        .filter((inv) => num(alloc[inv.id]) > 0)
        .map((inv) => ({ issue: inv.id, amount: String(round2(num(alloc[inv.id]))) })),
    };

    try {
      await save.mutateAsync({ id: editing?.id, body });
      toast('success', editing ? 'تم تعديل التحصيل' : 'تم تسجيل التحصيل', formatMoney(form.amount));
      onClose();
    } catch (err) {
      setErrors(handleMutationError(err, 'تعذّر حفظ التحصيل'));
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'تعديل تحصيل' : 'تسجيل تحصيل جديد'}
      subtitle="المبلغ المستلم من العميل (بالجنيه المصري)"
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={save.isPending}>
            إلغاء
          </Button>
          <Button onClick={submit} loading={save.isPending} icon={<Wallet className="h-4 w-4" />}>
            {editing ? 'حفظ التعديلات' : 'حفظ التحصيل'}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {errors.non_field_errors && (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {errors.non_field_errors}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="تاريخ التحصيل" error={errors.date} required>
            <TextInput type="date" value={form.date} onChange={(e) => set('date', e.target.value)} />
          </Field>
          <Field label="العميل" error={errors.customer} required>
            <Select
              value={form.customer}
              onChange={(e) => {
                set('customer', e.target.value);
                setAlloc({}); // الفواتير بتتغير مع العميل
              }}
            >
              <option value="">اختر العميل…</option>
              {customerChoices.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="المبلغ (جنيه)" error={errors.amount} required>
            <TextInput
              type="number"
              min="0"
              step="0.01"
              value={form.amount}
              onChange={(e) => set('amount', e.target.value)}
              dir="ltr"
              placeholder="0.00"
            />
          </Field>
          <Field label="طريقة الدفع" error={errors.method}>
            <Select value={form.method} onChange={(e) => set('method', e.target.value as PaymentMethod)}>
              {METHODS.map((m) => (
                <option key={m} value={m}>
                  {PAYMENT_METHOD_LABEL[m]}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        {/* توزيع التحصيل على الفواتير */}
        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-palm-900">توزيع التحصيل على الفواتير (اختياري)</h4>
              <p className="text-xs text-sage-500">اللي مش هتوزعه بيتسجل كتحصيل عام على حساب العميل</p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={autoDistribute} disabled={!invoices.length || !(amount > 0)}>
                توزيع تلقائي (الأقدم أولًا)
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setAlloc({})} disabled={!Object.keys(alloc).length}>
                مسح التوزيع
              </Button>
            </div>
          </div>

          {!customerId ? (
            <p className="rounded-lg border border-dashed border-sage-300 px-4 py-6 text-center text-sm text-sage-500">
              اختر العميل علشان تظهر فواتيره المستحقة
            </p>
          ) : accountQ.isFetching && !accountQ.data ? (
            <p className="rounded-lg border border-dashed border-sage-300 px-4 py-6 text-center text-sm text-sage-500">
              جارٍ تحميل فواتير العميل…
            </p>
          ) : accountQ.isError ? (
            <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              تعذّر تحميل فواتير العميل. تقدر تسجّل التحصيل كمبلغ عام وتوزّعه بعدين
            </p>
          ) : invoices.length === 0 ? (
            <p className="rounded-lg border border-dashed border-sage-300 px-4 py-6 text-center text-sm text-sage-500">
              لا توجد فواتير مستحقة على هذا العميل. التحصيل هيتسجل كمبلغ عام على الحساب
            </p>
          ) : (
            <div className="space-y-2">
              {invoices.map((inv) => (
                <div key={inv.id} className="rounded-lg border border-sage-200 bg-cream-50 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-semibold text-palm-800" dir="ltr">
                        {inv.reference}
                      </p>
                      <p className="text-xs text-sage-500">
                        {formatDate(inv.date)} · الإجمالي {formatMoney(inv.total_egp)}
                      </p>
                    </div>
                    <div className="text-xs text-sage-600">
                      المتبقي: <span className="font-bold tabular-nums text-red-600">{formatMoney(inv.eff)}</span>
                    </div>
                    <div className="w-36">
                      <TextInput
                        type="number"
                        min="0"
                        step="0.01"
                        max={inv.eff}
                        value={alloc[inv.id] ?? ''}
                        onChange={(e) => setAlloc((a) => ({ ...a, [inv.id]: e.target.value }))}
                        placeholder="المبلغ الموزّع"
                        className="text-xs"
                        dir="ltr"
                        aria-label={`المبلغ الموزّع على ${inv.reference}`}
                      />
                    </div>
                  </div>
                  {errors[`alloc.${inv.id}`] && (
                    <p className="mt-1.5 text-[11px] font-medium text-red-600">{errors[`alloc.${inv.id}`]}</p>
                  )}
                </div>
              ))}
            </div>
          )}
          {errors.allocations && <p className="mt-2 text-xs font-medium text-red-600">{errors.allocations}</p>}
        </div>

        <div className="grid grid-cols-3 gap-3 rounded-lg bg-palm-50 px-4 py-3">
          <div>
            <p className="text-[11px] text-palm-700">مبلغ التحصيل</p>
            <p className="font-bold tabular-nums text-palm-900">{formatMoney(amount)}</p>
          </div>
          <div>
            <p className="text-[11px] text-palm-700">الموزّع على فواتير</p>
            <p className="font-bold tabular-nums text-palm-900">{formatMoney(allocated)}</p>
          </div>
          <div>
            <p className="text-[11px] text-palm-700">تحصيل عام (من غير توزيع)</p>
            <p className={`font-bold tabular-nums ${general < 0 ? 'text-red-600' : 'text-palm-900'}`}>{formatMoney(general)}</p>
          </div>
        </div>

        <Field label="ملاحظات" error={errors.notes}>
          <Textarea value={form.notes} onChange={(e) => set('notes', e.target.value)} placeholder="مثال: دفعة تحت الحساب…" />
        </Field>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- نافذة العرض
function PaymentViewModal({
  payment,
  onClose,
  onEdit,
  onDelete,
}: {
  payment: CustomerPayment | null;
  onClose: () => void;
  onEdit: (p: CustomerPayment) => void;
  onDelete: (p: CustomerPayment) => void;
}) {
  if (!payment) return null;
  const auto = !!payment.source_issue;
  return (
    <Modal
      open
      onClose={onClose}
      title={`تحصيل من ${payment.customer_name}`}
      subtitle={formatDate(payment.date)}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إغلاق
          </Button>
          {!auto && (
            <>
              <Button variant="secondary" icon={<Pencil className="h-4 w-4" />} onClick={() => onEdit(payment)}>
                تعديل
              </Button>
              <Button variant="danger" icon={<Trash2 className="h-4 w-4" />} onClick={() => onDelete(payment)}>
                حذف
              </Button>
            </>
          )}
        </>
      }
    >
      <div className="space-y-4">
        {auto && (
          <div className="rounded-lg border border-gold-200 bg-gold-50 px-3.5 py-2.5 text-xs text-gold-800">
            التحصيل ده اتسجّل تلقائي من عملية البيع{' '}
            <span className="font-mono font-semibold" dir="ltr">
              {payment.source_issue_reference}
            </span>
            . لتعديله أو حذفه، عدّل المدفوع من عملية البيع نفسها.
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          {[
            ['المبلغ', formatMoney(payment.amount)],
            ['طريقة الدفع', payment.method_display],
            ['الموزّع على فواتير', formatMoney(payment.allocated_amount)],
            ['تحصيل عام', formatMoney(payment.unallocated_amount)],
            ['التاريخ', formatDate(payment.date)],
            ['سجّله', payment.created_by_name],
          ].map(([label, value]) => (
            <div key={label} className="rounded-lg bg-cream-50 px-3 py-2.5">
              <p className="text-xs text-sage-500">{label}</p>
              <p className="mt-0.5 text-sm font-semibold text-palm-900">{value}</p>
            </div>
          ))}
        </div>

        {payment.allocations.length > 0 && (
          <div className="overflow-x-auto rounded-lg border border-sage-200">
            <table className="table-base">
              <thead>
                <tr>
                  <th>الفاتورة</th>
                  <th>المبلغ الموزّع</th>
                </tr>
              </thead>
              <tbody>
                {payment.allocations.map((a) => (
                  <tr key={a.id}>
                    <td className="font-mono text-xs" dir="ltr">
                      {a.issue_reference}
                    </td>
                    <td className="tabular-nums">{formatMoney(a.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {payment.notes && <div className="rounded-lg bg-cream-50 p-3 text-sm text-sage-700">{payment.notes}</div>}
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- الصفحة
export default function PaymentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [customer, setCustomer] = useState('');
  const [method, setMethod] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerPayment | null>(null);
  const [preset, setPreset] = useState<number | null>(null);
  const [viewTarget, setViewTarget] = useState<CustomerPayment | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CustomerPayment | null>(null);

  // جاي من زرار "تسجيل تحصيل" في صفحة العميل (/payments?customer=ID): نفتح النموذج والعميل مختار
  useEffect(() => {
    const c = Number(searchParams.get('customer'));
    if (c > 0) {
      setEditing(null);
      setPreset(c);
      setFormOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const debouncedSearch = useDebounce(search.trim());
  const allCustomers = useCustomerOptions(false);
  const query = usePaymentsQuery({
    search: debouncedSearch,
    customer,
    method,
    date__gte: from,
    date__lte: to,
    page,
    page_size: PAGE_SIZE,
  });

  const invalidate = useInvalidateAll();
  const remove = useApiMutation((id: number) => paymentsApi.remove(id), { onSuccess: () => invalidate() });

  function openAdd() {
    setEditing(null);
    setPreset(null);
    setFormOpen(true);
  }
  function openEdit(p: CustomerPayment) {
    setViewTarget(null);
    setEditing(p);
    setFormOpen(true);
  }
  function askDelete(p: CustomerPayment) {
    setViewTarget(null);
    setDeleteTarget(p);
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      await remove.mutateAsync(deleteTarget.id);
      toast('success', 'تم حذف التحصيل', deleteTarget.customer_name);
    } catch (err) {
      handleMutationError(err, 'تعذّر حذف التحصيل');
    }
    setDeleteTarget(null);
  }

  const columns: Column<CustomerPayment>[] = [
    { key: 'date', header: 'التاريخ', render: (p) => <span className="text-xs text-sage-600">{formatDate(p.date)}</span> },
        {
      key: 'customer',
      header: 'العميل',
      render: (p) => (
        <div>
          <p className="font-medium">{p.customer_name}</p>
          {p.source_issue && (
            <Badge tone="gold" size="sm">
              مدفوع وقت البيع <span dir="ltr">{p.source_issue_reference}</span>
            </Badge>
          )}
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'المبلغ',
      render: (p) => <span className="font-semibold tabular-nums text-palm-800">{formatMoney(p.amount)}</span>,
    },
    {
      key: 'method',
      header: 'الطريقة',
      render: (p) => (
        <Badge tone={METHOD_TONE[p.method]} size="sm">
          {p.method_display}
        </Badge>
      ),
    },
    {
      key: 'invoices',
      header: 'موزّع على',
      render: (p) =>
        p.allocations.length ? (
          <span className="font-mono text-xs" dir="ltr">
            {p.allocations.map((a) => a.issue_reference).join('، ')}
          </span>
        ) : (
          <span className="text-sage-400">—</span>
        ),
    },
    {
      key: 'general',
      header: 'تحصيل عام',
      render: (p) =>
        num(p.unallocated_amount) > 0 ? (
          <span className="tabular-nums">{formatMoney(p.unallocated_amount)}</span>
        ) : (
          <span className="text-sage-400">—</span>
        ),
    },
    { key: 'by', header: 'المسجِّل', render: (p) => <span className="text-xs text-sage-600">{p.created_by_name}</span> },
    {
      key: 'actions',
      header: '',
      align: 'left',
      render: (p) => (
        <div className="flex items-center justify-end gap-1">
          <button
            onClick={(e) => {
              e.stopPropagation();
              setViewTarget(p);
            }}
            className="rounded-md p-1.5 text-sage-500 hover:bg-sage-100 hover:text-palm-700"
            title="عرض"
            aria-label="عرض"
          >
            <Eye className="h-4 w-4" />
          </button>
          {/* التحصيل التلقائي (المدفوع وقت البيع) بيتعدّل ويتمسح من عملية البيع نفسها */}
          {!p.source_issue && (
            <>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  openEdit(p);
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
                  askDelete(p);
                }}
                className="rounded-md p-1.5 text-sage-500 hover:bg-red-50 hover:text-red-600"
                title="حذف"
                aria-label="حذف"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="تحصيلات العملاء"
        description="المبالغ اللي استلمناها من العملاء. تقدر توزّع التحصيل على فواتير معينة أو تسجّله كمبلغ عام على الحساب"
        action={
          <Button icon={<Plus className="h-4 w-4" />} onClick={openAdd}>
            تسجيل تحصيل
          </Button>
        }
        filters={
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="min-w-[200px] flex-1">
              <TextInput
                icon={<Search className="h-4 w-4" />}
                placeholder="بحث باسم العميل أو الملاحظات…"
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
            <Select
              value={method}
              onChange={(e) => {
                setMethod(e.target.value);
                setPage(1);
              }}
              className="w-40"
              aria-label="طريقة الدفع"
            >
              <option value="">كل الطرق</option>
              {METHODS.map((m) => (
                <option key={m} value={m}>
                  {PAYMENT_METHOD_LABEL[m]}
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
        onRowClick={(p) => setViewTarget(p)}
        emptyIcon={<Wallet className="h-7 w-7" />}
        emptyTitle="لا توجد تحصيلات"
        emptyDescription="جرّب تغيير الفلتر، أو سجّل تحصيلًا جديدًا"
        emptyAction={
          <Button icon={<Plus className="h-4 w-4" />} onClick={openAdd}>
            تسجيل تحصيل
          </Button>
        }
      />

      <PaymentFormModal open={formOpen} editing={editing} presetCustomer={preset} onClose={() => setFormOpen(false)} />
      <PaymentViewModal payment={viewTarget} onClose={() => setViewTarget(null)} onEdit={openEdit} onDelete={askDelete} />

      <ConfirmDialog
        open={!!deleteTarget}
        title="حذف التحصيل"
        description={`هيتم حذف تحصيل ${deleteTarget?.customer_name ?? ''} بمبلغ ${deleteTarget ? formatMoney(deleteTarget.amount) : ''}، وترجع المبالغ المتبقية على الفواتير اللي كان موزّع عليها.`}
        confirmLabel="حذف التحصيل"
        tone="danger"
        onConfirm={confirmDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
