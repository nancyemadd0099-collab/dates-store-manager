import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, Pencil, Plus, Search, Users } from 'lucide-react';
import { useApiMutation, useCustomerBalancesQuery, useCustomersQuery, useInvalidateAll } from '@/api/hooks';
import { customersApi, handleMutationError, suppliersApi } from '@/api/resources';
import PageHeader from '@/components/ui/PageHeader';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import Modal from '@/components/ui/Modal';
import ServerTable from '@/components/ui/ServerTable';
import type { Column } from '@/components/ui/DataTable';
import { Checkbox, Field, Select, TextInput, Textarea } from '@/components/ui/Field';
import { toast } from '@/components/ui/Toast';
import { useDebounce } from '@/lib/useDebounce';
import { formatMoney, num } from '@/lib/format';
import type { Customer, CustomerBalance } from '@/types';
import DeleteAction from '@/components/ui/DeleteAction';

const PAGE_SIZE = 10;

interface CustomerForm {
  name: string;
  phone: string;
  address: string;
  notes: string;
  is_active: boolean;
}

const EMPTY: CustomerForm = { name: '', phone: '', address: '', notes: '', is_active: true };

// ---------------------------------------------------------------- نموذج الإضافة والتعديل
function CustomerFormModal({
  open,
  editing,
  onClose,
}: {
  open: boolean;
  editing: Customer | null;
  onClose: () => void;
}) {
  const invalidate = useInvalidateAll();
  const [form, setForm] = useState<CustomerForm>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const save = useApiMutation(
    (v: { id?: number; body: Partial<Customer> }) =>
      v.id ? customersApi.update(v.id, v.body) : customersApi.create(v.body),
    { onSuccess: () => invalidate() },
  );

  useEffect(() => {
    if (!open) return;
    setForm(
      editing
        ? {
            name: editing.name,
            phone: editing.phone,
            address: editing.address,
            notes: editing.notes,
            is_active: editing.is_active,
          }
        : EMPTY,
    );
    setErrors({});
  }, [open, editing]);

  const set = <K extends keyof CustomerForm>(key: K, value: CustomerForm[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  async function submit() {
    if (!form.name.trim()) {
      setErrors({ name: 'الاسم مطلوب' });
      return;
    }
    setErrors({});
    const body: Partial<Customer> = {
      name: form.name.trim(),
      phone: form.phone.trim(),
      address: form.address.trim(),
      notes: form.notes.trim(),
      is_active: form.is_active,
    };
    try {
      await save.mutateAsync({ id: editing?.id, body });
      toast('success', editing ? 'تم تحديث العميل' : 'تمت إضافة العميل', `«${body.name}»`);
      onClose();
    } catch (err) {
      setErrors(handleMutationError(err, 'تعذّر حفظ العميل'));
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'تعديل عميل' : 'إضافة عميل'}
      subtitle="بيانات العميل / التاجر (حسابه بالجنيه المصري)"
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={save.isPending}>
            إلغاء
          </Button>
          <Button onClick={submit} loading={save.isPending}>
            {editing ? 'حفظ التعديلات' : 'إضافة'}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="اسم العميل / التاجر" error={errors.name} required>
          <TextInput value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="مثال: الهدى للتجارة" />
        </Field>
        <Field label="الهاتف (اختياري)" error={errors.phone}>
          <TextInput value={form.phone} onChange={(e) => set('phone', e.target.value)} dir="ltr" placeholder="01xxxxxxxxx" />
        </Field>
        <div className="sm:col-span-2">
          <Field label="العنوان" error={errors.address}>
            <TextInput value={form.address} onChange={(e) => set('address', e.target.value)} placeholder="المدينة، المنطقة" />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="ملاحظات" error={errors.notes}>
            <Textarea value={form.notes} onChange={(e) => set('notes', e.target.value)} />
          </Field>
        </div>
        {editing && (
          <div className="sm:col-span-2">
            <Checkbox label="عميل نشط (يظهر في عمليات الصادر الجديدة)" checked={form.is_active} onChange={(v) => set('is_active', v)} />
          </div>
        )}
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- الصفحة
export default function CustomersPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [active, setActive] = useState('');
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);

  const debouncedSearch = useDebounce(search.trim());
  const query = useCustomersQuery({ search: debouncedSearch, is_active: active, page, page_size: PAGE_SIZE });

  // أرصدة العملاء (المبيعات والمحصّل والمتبقي) بتيجي من endpoint لوحده
  const balancesQuery = useCustomerBalancesQuery();
  const balances = useMemo(
    () => new Map<number, CustomerBalance>((balancesQuery.data ?? []).map((b) => [b.id, b])),
    [balancesQuery.data],
  );

  function openAdd() {
    setEditing(null);
    setFormOpen(true);
  }
  function openEdit(c: Customer) {
    setEditing(c);
    setFormOpen(true);
  }

  const columns: Column<Customer>[] = [
    {
      key: 'name',
      header: 'العميل',
      render: (c) => (
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gold-100 text-gold-700">
            <Users className="h-4 w-4" />
          </div>
          <div>
            <p className="font-semibold text-palm-900">{c.name}</p>
            <p className="text-xs text-sage-500" dir="ltr">
              {c.phone || '—'}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'sales',
      header: 'إجمالي المبيعات',
      render: (c) => {
        const b = balances.get(c.id);
        return b ? <span className="tabular-nums">{formatMoney(b.sales_egp)}</span> : <span className="text-sage-400">—</span>;
      },
    },
    {
      key: 'collected',
      header: 'المحصّل',
      render: (c) => {
        const b = balances.get(c.id);
        return b ? <span className="tabular-nums">{formatMoney(b.collected_egp)}</span> : <span className="text-sage-400">—</span>;
      },
    },
    {
      key: 'remaining',
      header: 'المتبقي على العميل',
      render: (c) => {
        const b = balances.get(c.id);
        if (!b) return <span className="text-sage-400">—</span>;
        const remaining = num(b.remaining_egp);
        return (
          <span className={`font-semibold tabular-nums ${remaining > 0 ? 'text-red-600' : 'text-palm-700'}`}>
            {formatMoney(remaining)}
          </span>
        );
      },
    },
    {
      key: 'status',
      header: 'الحالة',
      render: (c) => (
        <Badge tone={c.is_active ? 'palm' : 'gray'} size="sm">
          {c.is_active ? 'نشط' : 'غير نشط'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'left',
      render: (c) => (
        <div className="flex items-center justify-end gap-1">
          <button
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/customers/${c.id}`);
            }}
            className="rounded-md p-1.5 text-sage-500 hover:bg-sage-100 hover:text-palm-700"
            title="كشف الحساب"
            aria-label="كشف الحساب"
          >
            <Eye className="h-4 w-4" />
          </button>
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
          <DeleteAction
              title="حذف العميل نهائيًا"
              description={`هيتم حذف العميل «${c.name}» نهائيًا. الحذف بيشتغل بس لو مفيش أي مبيعات أو تحصيلات اتسجّلت معاه، وإلا اجعله غير نشط من التعديل بدلًا من الحذف.`}
              successMessage="تم حذف العميل"
              onDelete={() => customersApi.remove(c.id)}
            />
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="العملاء"
        description="العملاء والتجار اللي بنبيع لهم. اضغط على العميل لعرض كشف حسابه"
        action={
          <Button icon={<Plus className="h-4 w-4" />} onClick={openAdd}>
            إضافة عميل
          </Button>
        }
        filters={
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="min-w-[200px] flex-1">
              <TextInput
                icon={<Search className="h-4 w-4" />}
                placeholder="بحث بالاسم أو الهاتف…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <Select
              value={active}
              onChange={(e) => {
                setActive(e.target.value);
                setPage(1);
              }}
              className="w-32"
              aria-label="الحالة"
            >
              <option value="">الكل</option>
              <option value="true">نشط</option>
              <option value="false">غير نشط</option>
            </Select>
          </div>
        }
      />

      <ServerTable
        query={query}
        columns={columns}
        page={page}
        onPageChange={setPage}
        pageSize={PAGE_SIZE}
        onRowClick={(c) => navigate(`/customers/${c.id}`)}
        emptyIcon={<Users className="h-7 w-7" />}
        emptyTitle="لا يوجد عملاء مطابقون"
        emptyDescription="جرّب تغيير البحث أو الفلتر، أو أضف عميلًا جديدًا"
        emptyAction={
          <Button icon={<Plus className="h-4 w-4" />} onClick={openAdd}>
            إضافة عميل
          </Button>
        }
      />

      <CustomerFormModal open={formOpen} editing={editing} onClose={() => setFormOpen(false)} />
    </div>
  );
}