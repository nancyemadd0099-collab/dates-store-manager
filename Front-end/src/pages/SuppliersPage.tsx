import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, Pencil, Plus, Search, Truck } from 'lucide-react';
import { useApiMutation, useInvalidateAll, useSuppliersQuery } from '@/api/hooks';
import { handleMutationError, suppliersApi } from '@/api/resources';
import PageHeader from '@/components/ui/PageHeader';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import Modal from '@/components/ui/Modal';
import ServerTable from '@/components/ui/ServerTable';
import type { Column } from '@/components/ui/DataTable';
import { Checkbox, Field, Select, TextInput, Textarea } from '@/components/ui/Field';
import { toast } from '@/components/ui/Toast';
import { useDebounce } from '@/lib/useDebounce';
import { SUPPLIER_TYPE_LABEL } from '@/lib/format';
import type { Supplier, SupplierType } from '@/types';
import DeleteAction from '@/components/ui/DeleteAction';

const PAGE_SIZE = 10;
const TYPES: SupplierType[] = ['company', 'farm', 'individual'];

interface SupplierForm {
  name: string;
  supplier_type: SupplierType;
  country: string;
  contact_person: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  is_active: boolean;
}

const EMPTY: SupplierForm = {
  name: '',
  supplier_type: 'company',
  country: 'السعودية',
  contact_person: '',
  phone: '',
  email: '',
  address: '',
  notes: '',
  is_active: true,
};

// ---------------------------------------------------------------- نموذج الإضافة والتعديل
function SupplierFormModal({
  open,
  editing,
  onClose,
}: {
  open: boolean;
  editing: Supplier | null;
  onClose: () => void;
}) {
  const invalidate = useInvalidateAll();
  const [form, setForm] = useState<SupplierForm>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const save = useApiMutation(
    (v: { id?: number; body: Partial<Supplier> }) =>
      v.id ? suppliersApi.update(v.id, v.body) : suppliersApi.create(v.body),
    { onSuccess: () => invalidate() },
  );

  useEffect(() => {
    if (!open) return;
    setForm(
      editing
        ? {
            name: editing.name,
            supplier_type: editing.supplier_type,
            country: editing.country,
            contact_person: editing.contact_person,
            phone: editing.phone,
            email: editing.email,
            address: editing.address,
            notes: editing.notes,
            is_active: editing.is_active,
          }
        : EMPTY,
    );
    setErrors({});
  }, [open, editing]);

  const set = <K extends keyof SupplierForm>(key: K, value: SupplierForm[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  function validate() {
    const errs: Record<string, string> = {};
    if (!form.name.trim()) errs.name = 'الاسم مطلوب';
    if (!form.contact_person.trim()) errs.contact_person = 'اسم المسؤول مطلوب';
    if (!form.phone.trim()) errs.phone = 'الهاتف مطلوب';
    const email = form.email.trim();
    if (email && !/^\S+@\S+\.\S+$/.test(email)) errs.email = 'البريد غير صحيح';
    return errs;
  }

  async function submit() {
    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length) return;

    const body: Partial<Supplier> = {
      name: form.name.trim(),
      supplier_type: form.supplier_type,
      country: form.country.trim() || 'السعودية',
      contact_person: form.contact_person.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      address: form.address.trim(),
      notes: form.notes.trim(),
      is_active: form.is_active,
    };

    try {
      await save.mutateAsync({ id: editing?.id, body });
      toast('success', editing ? 'تم تحديث المورّد' : 'تمت إضافة المورّد', `«${body.name}»`);
      onClose();
    } catch (err) {
      setErrors(handleMutationError(err, 'تعذّر حفظ المورّد'));
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'تعديل مورّد' : 'إضافة مورّد'}
      subtitle="بيانات المورّد (حسابه بالريال السعودي)"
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
        <Field label="اسم المورّد / الشركة" error={errors.name} required>
          <TextInput value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="مثال: الندى للتمور" />
        </Field>
        <Field label="نوع المورّد" error={errors.supplier_type}>
          <Select value={form.supplier_type} onChange={(e) => set('supplier_type', e.target.value as SupplierType)}>
            {TYPES.map((t) => (
              <option key={t} value={t}>
                {SUPPLIER_TYPE_LABEL[t]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="اسم المسؤول" error={errors.contact_person} required>
          <TextInput value={form.contact_person} onChange={(e) => set('contact_person', e.target.value)} />
        </Field>
        <Field label="الهاتف" error={errors.phone} required>
          <TextInput
            value={form.phone}
            onChange={(e) => set('phone', e.target.value)}
            dir="ltr"
            placeholder="05xxxxxxxx"
          />
        </Field>
        <Field label="الدولة" error={errors.country}>
          <TextInput value={form.country} onChange={(e) => set('country', e.target.value)} />
        </Field>
        <Field label="البريد الإلكتروني (اختياري)" error={errors.email}>
          <TextInput
            value={form.email}
            onChange={(e) => set('email', e.target.value)}
            dir="ltr"
            placeholder="info@example.com"
          />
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
            <Checkbox label="مورّد نشط (يظهر في عمليات الوارد الجديدة)" checked={form.is_active} onChange={(v) => set('is_active', v)} />
          </div>
        )}
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- الصفحة
export default function SuppliersPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [active, setActive] = useState('');
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);

  const debouncedSearch = useDebounce(search.trim());
  const query = useSuppliersQuery({
    search: debouncedSearch,
    supplier_type: type,
    is_active: active,
    page,
    page_size: PAGE_SIZE,
  });

  function openAdd() {
    setEditing(null);
    setFormOpen(true);
  }
  function openEdit(s: Supplier) {
    setEditing(s);
    setFormOpen(true);
  }

  const columns: Column<Supplier>[] = [
    {
      key: 'name',
      header: 'المورّد',
      render: (s) => (
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-olive-100 text-olive-700">
            <Truck className="h-4 w-4" />
          </div>
          <div>
            <p className="font-semibold text-palm-900">{s.name}</p>
            <p className="text-xs text-sage-500">{s.contact_person}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'النوع',
      render: (s) => (
        <Badge tone="olive" size="sm">
          {SUPPLIER_TYPE_LABEL[s.supplier_type]}
        </Badge>
      ),
    },
    { key: 'country', header: 'الدولة', render: (s) => <span className="text-palm-800">{s.country}</span> },
    {
      key: 'phone',
      header: 'الهاتف',
      render: (s) => (
        <span className="font-mono text-xs" dir="ltr">
          {s.phone}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'الحالة',
      render: (s) => (
        <Badge tone={s.is_active ? 'palm' : 'gray'} size="sm">
          {s.is_active ? 'نشط' : 'غير نشط'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'left',
      render: (s) => (
        <div className="flex items-center justify-end gap-1">
          <button
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/suppliers/${s.id}`);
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
              openEdit(s);
            }}
            className="rounded-md p-1.5 text-sage-500 hover:bg-sage-100 hover:text-palm-700"
            title="تعديل"
            aria-label="تعديل"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <DeleteAction
              title="حذف المورّد نهائيًا"
              description={`هيتم حذف المورّد «${s.name}» نهائيًا. الحذف بيشتغل بس لو مفيش أي شحنة اتسجّلت معاه، وإلا اجعله غير نشط من التعديل بدلًا من الحذف.`}
              successMessage="تم حذف المورّد"
              onDelete={() => suppliersApi.remove(s.id)}
          />
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="الموردون"
        description="الموردون والشركات اللي بنستلم منها الشحنات"
        action={
          <Button icon={<Plus className="h-4 w-4" />} onClick={openAdd}>
            إضافة مورّد
          </Button>
        }
        filters={
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="min-w-[200px] flex-1">
              <TextInput
                icon={<Search className="h-4 w-4" />}
                placeholder="بحث بالاسم أو المسؤول أو الهاتف…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <Select
              value={type}
              onChange={(e) => {
                setType(e.target.value);
                setPage(1);
              }}
              className="w-36"
              aria-label="النوع"
            >
              <option value="">كل الأنواع</option>
              {TYPES.map((t) => (
                <option key={t} value={t}>
                  {SUPPLIER_TYPE_LABEL[t]}
                </option>
              ))}
            </Select>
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
        onRowClick={(s) => navigate(`/suppliers/${s.id}`)}
        emptyIcon={<Truck className="h-7 w-7" />}
        emptyTitle="لا يوجد موردون مطابقون"
        emptyDescription="جرّب تغيير البحث أو الفلتر، أو أضف مورّدًا جديدًا"
        emptyAction={
          <Button icon={<Plus className="h-4 w-4" />} onClick={openAdd}>
            إضافة مورّد
          </Button>
        }
      />

      <SupplierFormModal open={formOpen} editing={editing} onClose={() => setFormOpen(false)} />
    </div>
  );
}