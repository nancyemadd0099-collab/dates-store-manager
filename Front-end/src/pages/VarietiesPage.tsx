import { useMemo, useState } from 'react';
import { Plus, Search, Trees, Eye, Pencil, Archive, ArrowRight, ArrowLeft } from 'lucide-react';
import { useStore } from '@/store/StoreContext';
import PageHeader from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import Modal from '@/components/ui/Modal';
import EmptyState from '@/components/ui/EmptyState';
import Pagination from '@/components/ui/Pagination';
import DataTable, { type Column } from '@/components/ui/DataTable';
import { Field, Select, TextInput, Textarea, Checkbox } from '@/components/ui/Field';
import { computeVarietyBalances, formatDateShort, formatKg } from '@/lib/inventory';
import { toast } from '@/components/ui/Toast';
import type { DateVariety, QualityGrade } from '@/types';
import ConfirmDialog from '@/components/ui/ConfirmDialog';

const PAGE_SIZE = 8;
const GRADES: QualityGrade[] = ['A级', 'ب', 'ج', 'غير محدد'];

interface VarietiesPageProps {
  onOpenDetail: (id: string) => void;
}

export default function VarietiesPage({ onOpenDetail }: VarietiesPageProps) {
  const store = useStore();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [gradeFilter, setGradeFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'name' | 'balance' | 'recent'>('name');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DateVariety | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<DateVariety | null>(null);

  const balances = useMemo(() => computeVarietyBalances(store.movements), [store.movements]);

  const filtered = useMemo(() => {
    let list = store.varieties.filter((v) =>
      v.name.includes(search.trim()) || v.code.toLowerCase().includes(search.trim().toLowerCase()) || (v.nameEn ?? '').toLowerCase().includes(search.trim().toLowerCase()),
    );
    if (statusFilter !== 'all') list = list.filter((v) => v.active === (statusFilter === 'active'));
    if (gradeFilter !== 'all') list = list.filter((v) => (v.qualityGrade ?? 'غير محدد') === gradeFilter);
    list = [...list].sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name, 'ar');
      if (sortBy === 'balance') return (balances.get(b.id) ?? 0) - (balances.get(a.id) ?? 0);
      return b.createdAt.localeCompare(a.createdAt);
    });
    return list;
  }, [store.varieties, search, statusFilter, gradeFilter, sortBy, balances]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const rows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const columns: Column<DateVariety>[] = [
    {
      key: 'name', header: 'الصنف',
      render: (v) => (
        <button onClick={() => onOpenDetail(v.id)} className="flex items-center gap-3 text-right">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-palm-100 text-palm-700"><Trees className="h-4 w-4" /></div>
          <div>
            <p className="font-semibold text-palm-900 hover:text-palm-700">{v.name}</p>
            <p className="text-xs text-sage-500" dir="ltr">{v.nameEn ?? '—'}</p>
          </div>
        </button>
      ),
    },
    { key: 'code', header: 'الرمز', render: (v) => <span className="font-mono text-xs text-palm-700" dir="ltr">{v.code}</span> },
    { key: 'grade', header: 'الجودة', render: (v) => v.qualityGrade ? <Badge tone="olive" size="sm">{v.qualityGrade}</Badge> : <span className="text-sage-400">—</span> },
    {
      key: 'balance', header: 'الرصيد الحالي',
      render: (v) => {
        const b = balances.get(v.id) ?? 0;
        const isLow = v.minStockThreshold && b < v.minStockThreshold;
        return (
          <span className={`tabular-nums font-semibold ${isLow ? 'text-red-600' : 'text-palm-800'}`}>
            {formatKg(b)} <span className="text-xs text-sage-400">كجم</span>
          </span>
        );
      },
    },
    { key: 'threshold', header: 'الحد الأدنى', render: (v) => v.minStockThreshold ? <span className="text-sage-600 tabular-nums">{formatKg(v.minStockThreshold)}</span> : <span className="text-sage-400">—</span> },
    { key: 'status', header: 'الحالة', render: (v) => <Badge tone={v.active ? 'palm' : 'gray'} size="sm">{v.active ? 'نشط' : 'مؤرشف'}</Badge> },
    { key: 'created', header: 'تاريخ الإضافة', render: (v) => <span className="text-xs text-sage-500">{formatDateShort(v.createdAt)}</span> },
    {
      key: 'actions', header: '', align: 'left',
      render: (v) => (
        <div className="flex items-center justify-end gap-1">
          <button onClick={() => onOpenDetail(v.id)} className="rounded-md p-1.5 text-sage-500 hover:bg-sage-100 hover:text-palm-700" title="عرض"><Eye className="h-4 w-4" /></button>
          <button onClick={() => openEdit(v)} className="rounded-md p-1.5 text-sage-500 hover:bg-sage-100 hover:text-palm-700" title="تعديل"><Pencil className="h-4 w-4" /></button>
          {v.active && (
            <button onClick={() => setArchiveTarget(v)} className="rounded-md p-1.5 text-sage-500 hover:bg-red-50 hover:text-red-600" title="أرشفة"><Archive className="h-4 w-4" /></button>
          )}
        </div>
      ),
    },
  ];

  function openAdd() { setEditing(null); setModalOpen(true); }
  function openEdit(v: DateVariety) { setEditing(v); setModalOpen(true); }

  return (
    <div>
      <PageHeader
        title="أصناف البلح"
        description="إدارة أصناف التمور المخزّنة — سكري، خلاص، مجدول، عجوة، صقعي وغيرها"
        action={<Button icon={<Plus className="h-4 w-4" />} onClick={openAdd}>إضافة صنف</Button>}
        filters={
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex-1 min-w-[200px]">
              <TextInput icon={<Search className="h-4 w-4" />} placeholder="بحث بالاسم أو الرمز…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
            </div>
            <Select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value as 'all' | 'active' | 'inactive'); setPage(1); }} className="w-32">
              <option value="all">الكل</option>
              <option value="active">نشط</option>
              <option value="inactive">مؤرشف</option>
            </Select>
            <Select value={gradeFilter} onChange={(e) => { setGradeFilter(e.target.value); setPage(1); }} className="w-36">
              <option value="all">كل الدرجات</option>
              {GRADES.map((g) => <option key={g} value={g}>{g}</option>)}
            </Select>
            <Select value={sortBy} onChange={(e) => setSortBy(e.target.value as 'name' | 'balance' | 'recent')} className="w-40">
              <option value="name">ترتيب: الاسم</option>
              <option value="balance">ترتيب: الرصيد</option>
              <option value="recent">ترتيب: الأحدث</option>
            </Select>
          </div>
        }
      />

      <Card>
        {filtered.length === 0 ? (
          <EmptyState
            icon={<Trees className="h-7 w-7" />}
            title="لا توجد أصناف مطابقة"
            description="جرّب تعديل عوامل التصفية أو أضف صنفًا جديدًا"
            action={<Button icon={<Plus className="h-4 w-4" />} onClick={openAdd}>إضافة صنف</Button>}
          />
        ) : (
          <>
            <DataTable columns={columns} rows={rows} onRowClick={(v) => onOpenDetail(v.id)} />
            <Pagination page={currentPage} pageCount={pageCount} onChange={setPage} total={filtered.length} pageSize={PAGE_SIZE} />
          </>
        )}
      </Card>

      <VarietyFormModal
        open={modalOpen}
        editing={editing}
        onClose={() => setModalOpen(false)}
        onSave={(data) => {
          if (editing) {
            store.updateVariety(editing.id, data);
            toast('success', 'تم تحديث الصنف', `تم حفظ تعديلات «${data.name}»`);
          } else {
            store.addVariety({ ...data, active: true });
            toast('success', 'تمت إضافة الصنف', `أُضيف صنف «${data.name}» بنجاح`);
          }
          setModalOpen(false);
        }}
      />

      <ConfirmDialog
        open={!!archiveTarget}
        title="أرشفة الصنف"
        description={`سيتم تأرشفة صنف «${archiveTarget?.name ?? ''}». لن يظهر في عمليات الإدخال الجديدة لكن يبقى سجلّه محفوظًا.`}
        confirmLabel="أرشفة"
        tone="danger"
        onConfirm={() => {
          if (archiveTarget) { store.archiveVariety(archiveTarget.id); toast('info', 'تمت الأرشفة', `أُرشِف «${archiveTarget.name}»`); }
          setArchiveTarget(null);
        }}
        onClose={() => setArchiveTarget(null)}
      />
    </div>
  );
}

// ---- Form modal ----
function VarietyFormModal({ open, editing, onClose, onSave }: {
  open: boolean;
  editing: DateVariety | null;
  onClose: () => void;
  onSave: (data: Omit<DateVariety, 'id' | 'createdAt'>) => void;
}) {
  const [name, setName] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [qualityGrade, setQualityGrade] = useState<string>('غير محدد');
  const [minStockThreshold, setMinStockThreshold] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Sync when opening
  useMemo(() => {
    if (open) {
      setName(editing?.name ?? '');
      setNameEn(editing?.nameEn ?? '');
      setCode(editing?.code ?? '');
      setDescription(editing?.description ?? '');
      setQualityGrade(editing?.qualityGrade ?? 'غير محدد');
      setMinStockThreshold(editing?.minStockThreshold?.toString() ?? '');
      setErrors({});
    }
  }, [open, editing]);

  function submit() {
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = 'الاسم مطلوب';
    if (!code.trim()) errs.code = 'الرمز مطلوب';
    setErrors(errs);
    if (Object.keys(errs).length) return;

    onSave({
      name: name.trim(),
      nameEn: nameEn.trim() || undefined,
      code: code.trim().toUpperCase(),
      description: description.trim() || undefined,
      qualityGrade: qualityGrade === 'غير محدد' ? undefined : (qualityGrade as QualityGrade),
      minStockThreshold: minStockThreshold ? Number(minStockThreshold) : undefined,
      active: editing?.active ?? true,
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'تعديل صنف' : 'إضافة صنف جديد'}
      subtitle="أدخل بيانات صنف البلح"
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>إلغاء</Button>
          <Button onClick={submit}>{editing ? 'حفظ التعديلات' : 'إضافة'}</Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="اسم الصنف (عربي)" error={errors.name} required>
          <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="مثال: سكري" />
        </Field>
        <Field label="الاسم بالإنجليزية (اختياري)">
          <TextInput value={nameEn} onChange={(e) => setNameEn(e.target.value)} placeholder="Sukkari" dir="ltr" />
        </Field>
        <Field label="رمز الصنف" error={errors.code} required hint="رمز قصير يُستخدم في المراجع">
          <TextInput value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="SKR" dir="ltr" />
        </Field>
        <Field label="درجة الجودة">
          <Select value={qualityGrade} onChange={(e) => setQualityGrade(e.target.value)}>
            {GRADES.map((g) => <option key={g} value={g}>{g}</option>)}
          </Select>
        </Field>
        <Field label="الحد الأدنى للمخزون (كجم)" hint="تنبيه عند انخفاض الرصيد عنه">
          <TextInput type="number" min="0" value={minStockThreshold} onChange={(e) => setMinStockThreshold(e.target.value)} placeholder="200" />
        </Field>
        <div className="sm:col-span-2">
          <Field label="الوصف">
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="وصف مختصر للصنف…" />
          </Field>
        </div>
        {editing && (
          <div className="sm:col-span-2">
            <Checkbox label="صنف نشط" checked={editing.active} onChange={() => {}} />
          </div>
        )}
      </div>
    </Modal>
  );
}

// ---- Detail page ----
export function VarietyDetailPage({ id, onBack }: { id: string; onBack: () => void }) {
  const store = useStore();
  const v = store.varieties.find((x) => x.id === id);
  const balances = useMemo(() => computeVarietyBalances(store.movements), [store.movements]);
  const balance = v ? balances.get(v.id) ?? 0 : 0;
  const history = useMemo(
    () => store.movements.filter((m) => m.varietyId === id && m.status === 'confirmed').slice(0, 20),
    [store.movements, id],
  );

  if (!v) {
    return <EmptyState title="الصنف غير موجود" action={<Button onClick={onBack}>رجوع</Button>} />;
  }

  const isLow = v.minStockThreshold && balance < v.minStockThreshold;

  return (
    <div className="space-y-5">
      <button onClick={onBack} className="inline-flex items-center gap-1.5 text-sm font-medium text-palm-600 hover:text-palm-800">
        <ArrowRight className="h-4 w-4" /> رجوع إلى الأصناف
      </button>

      <Card className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-palm-100 text-palm-700">
              <Trees className="h-7 w-7" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-palm-900">{v.name}</h1>
                <Badge tone={v.active ? 'palm' : 'gray'} size="sm">{v.active ? 'نشط' : 'مؤرشف'}</Badge>
              </div>
              <p className="mt-1 text-sm text-sage-500" dir="ltr">{v.nameEn ?? '—'} · {v.code}</p>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-lg bg-sage-50 px-4 py-2.5">
              <p className="text-xs text-sage-500">الرصيد الحالي</p>
              <p className={`mt-0.5 text-lg font-bold tabular-nums ${isLow ? 'text-red-600' : 'text-palm-800'}`}>{formatKg(balance)}</p>
              <p className="text-[11px] text-sage-400">كجم</p>
            </div>
            <div className="rounded-lg bg-sage-50 px-4 py-2.5">
              <p className="text-xs text-sage-500">الحد الأدنى</p>
              <p className="mt-0.5 text-lg font-bold text-palm-800 tabular-nums">{formatKg(v.minStockThreshold ?? 0)}</p>
              <p className="text-[11px] text-sage-400">كجم</p>
            </div>
            <div className="rounded-lg bg-sage-50 px-4 py-2.5">
              <p className="text-xs text-sage-500">الدرجة</p>
              <p className="mt-0.5 text-lg font-bold text-palm-800">{v.qualityGrade ?? '—'}</p>
            </div>
          </div>
        </div>
        {v.description && <p className="mt-4 text-sm leading-relaxed text-sage-700">{v.description}</p>}
      </Card>

      <Card className="p-5">
        <h2 className="mb-4 text-base font-bold text-palm-900">سجل الحركات لهذا الصنف</h2>
        {history.length === 0 ? (
          <EmptyState title="لا توجد حركات" description="لم تُسجَّل بعد أي حركات لهذا الصنف" />
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr><th>المرجع</th><th>النوع</th><th>الدفعة</th><th>وارد</th><th>صادر</th><th>فاقد/تسوية</th><th>التاريخ</th></tr>
              </thead>
              <tbody>
                {history.map((m) => (
                  <tr key={m.id}>
                    <td className="font-mono text-xs" dir="ltr">{m.reference}</td>
                    <td>{m.type === 'receipt' ? 'وارد' : m.type === 'issue' ? 'صادر' : m.type === 'loss' ? 'فاقد' : m.type === 'return' ? 'مرتجع' : 'تسوية'}</td>
                    <td className="font-mono text-xs" dir="ltr">{m.batchCode ?? '—'}</td>
                    <td className="tabular-nums text-palm-700">{m.incomingKg || '—'}</td>
                    <td className="tabular-nums text-gold-700">{m.outgoingKg || '—'}</td>
                    <td className="tabular-nums text-red-600">{m.lossAdjustmentKg || '—'}</td>
                    <td className="text-xs text-sage-500">{formatDateShort(m.date)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
