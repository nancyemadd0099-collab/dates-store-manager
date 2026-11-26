import { useMemo, useState } from 'react';
import { Plus, Search, Truck, Eye, Pencil, Phone, Mail, MapPin, ArrowRight } from 'lucide-react';
import { useStore } from '@/store/StoreContext';
import PageHeader from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import Modal from '@/components/ui/Modal';
import EmptyState from '@/components/ui/EmptyState';
import Pagination from '@/components/ui/Pagination';
import DataTable, { type Column } from '@/components/ui/DataTable';
import { Field, Select, TextInput, Textarea } from '@/components/ui/Field';
import { formatDateShort, formatKg, SUPPLIER_TYPE_LABEL } from '@/lib/inventory';
import { toast } from '@/components/ui/Toast';
import type { Supplier, SupplierType } from '@/types';

const PAGE_SIZE = 8;
const TYPES: SupplierType[] = ['company', 'farmer', 'other'];

export default function SuppliersPage({ onOpenDetail }: { onOpenDetail: (id: string) => void }) {
  const store = useStore();
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | SupplierType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [page, setPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);

  // Totals received per supplier (confirmed receipts)
  const receivedBySupplier = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of store.receipts) {
      if (r.status !== 'confirmed') continue;
      const total = r.lines.reduce((s, l) => s + l.weightKg, 0);
      map.set(r.supplierId, (map.get(r.supplierId) ?? 0) + total);
    }
    return map;
  }, [store.receipts]);

  const filtered = useMemo(() => {
    let list = store.suppliers.filter((s) =>
      s.name.includes(search.trim()) || s.contactName.includes(search.trim()) || s.phone.includes(search.trim()),
    );
    if (typeFilter !== 'all') list = list.filter((s) => s.type === typeFilter);
    if (statusFilter !== 'all') list = list.filter((s) => s.active === (statusFilter === 'active'));
    return list;
  }, [store.suppliers, search, typeFilter, statusFilter]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const rows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const columns: Column<Supplier>[] = [
    {
      key: 'name', header: 'المورّد',
      render: (s) => (
        <button onClick={() => onOpenDetail(s.id)} className="flex items-center gap-3 text-right">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-olive-100 text-olive-700"><Truck className="h-4 w-4" /></div>
          <div>
            <p className="font-semibold text-palm-900 hover:text-palm-700">{s.name}</p>
            <p className="text-xs text-sage-500">{s.contactName}</p>
          </div>
        </button>
      ),
    },
    { key: 'type', header: 'النوع', render: (s) => <Badge tone="olive" size="sm">{SUPPLIER_TYPE_LABEL[s.type]}</Badge> },
    { key: 'country', header: 'الدولة', render: (s) => <span className="text-palm-800">{s.country}</span> },
    { key: 'phone', header: 'الهاتف', render: (s) => <span className="font-mono text-xs" dir="ltr">{s.phone}</span> },
    { key: 'received', header: 'إجمالي الوارد', render: (s) => <span className="tabular-nums font-semibold text-palm-800">{formatKg(receivedBySupplier.get(s.id) ?? 0)} كجم</span> },
    { key: 'status', header: 'الحالة', render: (s) => <Badge tone={s.active ? 'palm' : 'gray'} size="sm">{s.active ? 'نشط' : 'غير نشط'}</Badge> },
    {
      key: 'actions', header: '', align: 'left',
      render: (s) => (
        <div className="flex items-center justify-end gap-1">
          <button onClick={() => onOpenDetail(s.id)} className="rounded-md p-1.5 text-sage-500 hover:bg-sage-100 hover:text-palm-700" title="عرض"><Eye className="h-4 w-4" /></button>
          <button onClick={() => openEdit(s)} className="rounded-md p-1.5 text-sage-500 hover:bg-sage-100 hover:text-palm-700" title="تعديل"><Pencil className="h-4 w-4" /></button>
        </div>
      ),
    },
  ];

  function openAdd() { setEditing(null); setModalOpen(true); }
  function openEdit(s: Supplier) { setEditing(s); setModalOpen(true); }

  return (
    <div>
      <PageHeader
        title="الموردون"
        description="إدارة الموردين والشركات المزارعة — بالأساس موردين سعوديين مع إمكانية إضافة آخرين"
        action={<Button icon={<Plus className="h-4 w-4" />} onClick={openAdd}>إضافة مورّد</Button>}
        filters={
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex-1 min-w-[200px]">
              <TextInput icon={<Search className="h-4 w-4" />} placeholder="بحث بالاسم أو الهاتف…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
            </div>
            <Select value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value as 'all' | SupplierType); setPage(1); }} className="w-36">
              <option value="all">كل الأنواع</option>
              {TYPES.map((t) => <option key={t} value={t}>{SUPPLIER_TYPE_LABEL[t]}</option>)}
            </Select>
            <Select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value as 'all' | 'active' | 'inactive'); setPage(1); }} className="w-32">
              <option value="all">الكل</option>
              <option value="active">نشط</option>
              <option value="inactive">غير نشط</option>
            </Select>
          </div>
        }
      />

      <Card>
        {filtered.length === 0 ? (
          <EmptyState icon={<Truck className="h-7 w-7" />} title="لا يوجد موردون" action={<Button icon={<Plus className="h-4 w-4" />} onClick={openAdd}>إضافة مورّد</Button>} />
        ) : (
          <>
            <DataTable columns={columns} rows={rows} onRowClick={(s) => onOpenDetail(s.id)} />
            <Pagination page={currentPage} pageCount={pageCount} onChange={setPage} total={filtered.length} pageSize={PAGE_SIZE} />
          </>
        )}
      </Card>

      <SupplierFormModal
        open={modalOpen}
        editing={editing}
        onClose={() => setModalOpen(false)}
        onSave={(data) => {
          if (editing) { store.updateSupplier(editing.id, data); toast('success', 'تم تحديث المورّد', `حُفظت تعديلات «${data.name}»`); }
          else { store.addSupplier({ ...data, active: true }); toast('success', 'تمت إضافة المورّد', `أُضيف «${data.name}»`); }
          setModalOpen(false);
        }}
      />
    </div>
  );
}

function SupplierFormModal({ open, editing, onClose, onSave }: {
  open: boolean;
  editing: Supplier | null;
  onClose: () => void;
  onSave: (data: Omit<Supplier, 'id' | 'createdAt'>) => void;
}) {
  const [form, setForm] = useState<Omit<Supplier, 'id' | 'createdAt' | 'active'>>({
    name: '', type: 'company', country: 'السعودية', contactName: '', phone: '', email: '', address: '', notes: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  useMemo(() => {
    if (open) {
      setForm({
        name: editing?.name ?? '',
        type: editing?.type ?? 'company',
        country: editing?.country ?? 'السعودية',
        contactName: editing?.contactName ?? '',
        phone: editing?.phone ?? '',
        email: editing?.email ?? '',
        address: editing?.address ?? '',
        notes: editing?.notes ?? '',
      });
      setErrors({});
    }
  }, [open, editing]);

  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));

  function submit() {
    const errs: Record<string, string> = {};
    if (!form.name.trim()) errs.name = 'الاسم مطلوب';
    if (!form.contactName.trim()) errs.contactName = 'اسم المسؤول مطلوب';
    if (!form.phone.trim()) errs.phone = 'الهاتف مطلوب';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    onSave({ ...form, active: editing?.active ?? true });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'تعديل مورّد' : 'إضافة مورّد'}
      size="lg"
      footer={<><Button variant="secondary" onClick={onClose}>إلغاء</Button><Button onClick={submit}>{editing ? 'حفظ' : 'إضافة'}</Button></>}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="اسم المورّد / الشركة" error={errors.name} required>
          <TextInput value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="مثال: مزارع القصيم" />
        </Field>
        <Field label="نوع المورّد">
          <Select value={form.type} onChange={(e) => set('type', e.target.value)}>
            {TYPES.map((t) => <option key={t} value={t}>{SUPPLIER_TYPE_LABEL[t]}</option>)}
          </Select>
        </Field>
        <Field label="الدولة">
          <TextInput value={form.country} onChange={(e) => set('country', e.target.value)} />
        </Field>
        <Field label="اسم المسؤول" error={errors.contactName} required>
          <TextInput value={form.contactName} onChange={(e) => set('contactName', e.target.value)} />
        </Field>
        <Field label="الهاتف" error={errors.phone} required>
          <TextInput value={form.phone} onChange={(e) => set('phone', e.target.value)} dir="ltr" placeholder="0501234567" />
        </Field>
        <Field label="البريد (اختياري)">
          <TextInput value={form.email} onChange={(e) => set('email', e.target.value)} dir="ltr" placeholder="info@example.com" />
        </Field>
        <div className="sm:col-span-2">
          <Field label="العنوان">
            <TextInput value={form.address} onChange={(e) => set('address', e.target.value)} placeholder="المدينة، المنطقة" />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="ملاحظات">
            <Textarea value={form.notes} onChange={(e) => set('notes', e.target.value)} />
          </Field>
        </div>
      </div>
    </Modal>
  );
}

export function SupplierDetailPage({ id, onBack }: { id: string; onBack: () => void }) {
  const store = useStore();
  const s = store.suppliers.find((x) => x.id === id);

  const receipts = useMemo(() => store.receipts.filter((r) => r.supplierId === id), [store.receipts, id]);
  const totalReceived = useMemo(
    () => receipts.filter((r) => r.status === 'confirmed').reduce((sum, r) => sum + r.lines.reduce((a, l) => a + l.weightKg, 0), 0),
    [receipts],
  );

  if (!s) return <EmptyState title="المورّد غير موجود" action={<Button onClick={onBack}>رجوع</Button>} />;

  return (
    <div className="space-y-5">
      <button onClick={onBack} className="inline-flex items-center gap-1.5 text-sm font-medium text-palm-600 hover:text-palm-800">
        <ArrowRight className="h-4 w-4" /> رجوع إلى الموردين
      </button>

      <Card className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-olive-100 text-olive-700"><Truck className="h-7 w-7" /></div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-palm-900">{s.name}</h1>
                <Badge tone="olive" size="sm">{SUPPLIER_TYPE_LABEL[s.type]}</Badge>
                <Badge tone={s.active ? 'palm' : 'gray'} size="sm">{s.active ? 'نشط' : 'غير نشط'}</Badge>
              </div>
              <p className="mt-1 text-sm text-sage-500">{s.country} · {s.contactName}</p>
            </div>
          </div>
          <div className="rounded-xl bg-sage-50 px-5 py-3 text-center">
            <p className="text-xs text-sage-500">إجمالي الكميات الواردة</p>
            <p className="mt-0.5 text-2xl font-bold text-palm-800 tabular-nums">{formatKg(totalReceived)}</p>
            <p className="text-[11px] text-sage-400">كجم</p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex items-center gap-2.5 rounded-lg border border-sage-100 bg-cream-50 px-3.5 py-2.5">
            <Phone className="h-4 w-4 text-palm-600" />
            <span className="font-mono text-sm" dir="ltr">{s.phone}</span>
          </div>
          {s.email && (
            <div className="flex items-center gap-2.5 rounded-lg border border-sage-100 bg-cream-50 px-3.5 py-2.5">
              <Mail className="h-4 w-4 text-palm-600" />
              <span className="text-sm" dir="ltr">{s.email}</span>
            </div>
          )}
          {s.address && (
            <div className="flex items-center gap-2.5 rounded-lg border border-sage-100 bg-cream-50 px-3.5 py-2.5">
              <MapPin className="h-4 w-4 text-palm-600" />
              <span className="text-sm">{s.address}</span>
            </div>
          )}
        </div>
        {s.notes && <p className="mt-3 text-sm text-sage-700">{s.notes}</p>}
      </Card>

      <Card className="p-5">
        <h2 className="mb-4 text-base font-bold text-palm-900">سجل الوارد من هذا المورّد</h2>
        {receipts.length === 0 ? (
          <EmptyState title="لا يوجد وارد" description="لم يُستلم بعد أي شحنة من هذا المورّد" />
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead><tr><th>المرجع</th><th>التاريخ</th><th>الأصناف</th><th>الكمية</th><th>الحالة</th></tr></thead>
              <tbody>
                {receipts.map((r) => {
                  const total = r.lines.reduce((a, l) => a + l.weightKg, 0);
                  return (
                    <tr key={r.id}>
                      <td className="font-mono text-xs" dir="ltr">{r.reference}</td>
                      <td className="text-xs text-sage-500">{formatDateShort(r.date)}</td>
                      <td>{r.lines.map((l) => store.varieties.find((v) => v.id === l.varietyId)?.name).join('، ')}</td>
                      <td className="tabular-nums font-semibold">{formatKg(total)} كجم</td>
                      <td><Badge tone={r.status === 'confirmed' ? 'palm' : r.status === 'draft' ? 'gold' : 'red'} size="sm">{r.status === 'confirmed' ? 'مؤكد' : r.status === 'draft' ? 'مسودة' : 'ملغى'}</Badge></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
