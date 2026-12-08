import { useEffect, useState } from 'react';
import { Archive, Pencil, Plus, Search, Trees } from 'lucide-react';
import { useApiMutation, useInvalidateAll, useVarietiesQuery } from '@/api/hooks';
import { handleMutationError, varietiesApi } from '@/api/resources';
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
import { VARIETY_STATUS_LABEL, formatDate, formatNumber } from '@/lib/format';
import type { QualityGrade, Variety, VarietyStatus } from '@/types';

const PAGE_SIZE = 10;

const GRADES: { value: QualityGrade; label: string }[] = [
  { value: '', label: 'غير محدد' },
  { value: 'A+', label: 'A+' },
  { value: 'A', label: 'A' },
  { value: 'B', label: 'B' },
  { value: 'C', label: 'C' },
];

const STATUS_TONE = { active: 'palm', suspended: 'gold', archived: 'gray' } as const;

interface VarietyForm {
  name_ar: string;
  name_en: string;
  code: string;
  quality_grade: QualityGrade;
  min_stock: string;
  description: string;
  status: VarietyStatus;
}

const EMPTY: VarietyForm = {
  name_ar: '',
  name_en: '',
  code: '',
  quality_grade: '',
  min_stock: '',
  description: '',
  status: 'active',
};

// ---------------------------------------------------------------- نموذج الإضافة والتعديل
function VarietyFormModal({
  open,
  editing,
  onClose,
}: {
  open: boolean;
  editing: Variety | null;
  onClose: () => void;
}) {
  const invalidate = useInvalidateAll();
  const [form, setForm] = useState<VarietyForm>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const save = useApiMutation(
    (v: { id?: number; body: Partial<Variety> }) =>
      v.id ? varietiesApi.update(v.id, v.body) : varietiesApi.create(v.body),
    { onSuccess: () => invalidate() },
  );

  // كل ما النافذة تتفتح: نملّا الحقول (أو نفضّيها)
  useEffect(() => {
    if (!open) return;
    setForm(
      editing
        ? {
            name_ar: editing.name_ar,
            name_en: editing.name_en,
            code: editing.code,
            quality_grade: editing.quality_grade,
            min_stock: String(editing.min_stock),
            description: editing.description,
            status: editing.status,
          }
        : EMPTY,
    );
    setErrors({});
  }, [open, editing]);

  const set = <K extends keyof VarietyForm>(key: K, value: VarietyForm[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  function validate() {
    const errs: Record<string, string> = {};
    if (!form.name_ar.trim()) errs.name_ar = 'الاسم مطلوب';
    const code = form.code.trim();
    if (!code) errs.code = 'الرمز مطلوب';
    else if (!/^[A-Za-z0-9]+$/.test(code)) errs.code = 'الرمز حروف إنجليزية وأرقام فقط';
    else if (code.length > 10) errs.code = 'الرمز 10 خانات على الأكثر';
    if (form.min_stock !== '' && (!Number.isInteger(Number(form.min_stock)) || Number(form.min_stock) < 0)) {
      errs.min_stock = 'اكتب رقمًا صحيحًا (0 أو أكتر)';
    }
    return errs;
  }

  async function submit() {
    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length) return;

    const body: Partial<Variety> = {
      name_ar: form.name_ar.trim(),
      name_en: form.name_en.trim(),
      code: form.code.trim().toUpperCase(),
      quality_grade: form.quality_grade,
      description: form.description.trim(),
      status: form.status,
    };
    // لو الحد الأدنى فاضي، السيرفر بياخد الافتراضي من الإعدادات
    if (form.min_stock !== '') body.min_stock = Number(form.min_stock);

    try {
      await save.mutateAsync({ id: editing?.id, body });
      toast('success', editing ? 'تم تحديث الصنف' : 'تمت إضافة الصنف', `«${body.name_ar}»`);
      onClose();
    } catch (err) {
      setErrors(handleMutationError(err, 'تعذّر حفظ الصنف'));
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'تعديل صنف' : 'إضافة صنف جديد'}
      subtitle="بيانات صنف البلح"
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
        <Field label="اسم الصنف (عربي)" error={errors.name_ar} required>
          <TextInput
            value={form.name_ar}
            onChange={(e) => set('name_ar', e.target.value)}
            placeholder="مثال: سكري ملكي فاخر"
          />
        </Field>
        <Field label="الاسم بالإنجليزية (اختياري)" error={errors.name_en}>
          <TextInput
            value={form.name_en}
            onChange={(e) => set('name_en', e.target.value)}
            placeholder="Sukkari Royal"
            dir="ltr"
          />
        </Field>
        <Field
          label="رمز الصنف"
          error={errors.code}
          required
          hint="بيدخل في رمز الدفعة (مثال: SKRF-2611-01). حروف إنجليزية وأرقام بس"
        >
          <TextInput
            value={form.code}
            onChange={(e) => set('code', e.target.value.toUpperCase())}
            placeholder="SKRF"
            dir="ltr"
            maxLength={10}
          />
        </Field>
        <Field label="درجة الجودة" error={errors.quality_grade}>
          <Select value={form.quality_grade} onChange={(e) => set('quality_grade', e.target.value as QualityGrade)}>
            {GRADES.map((g) => (
              <option key={g.value} value={g.value}>
                {g.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="الحد الأدنى للمخزون (كراتين 3.5 كجم)"
          error={errors.min_stock}
          hint="تنبيه لما رصيد كراتين 3.5 كجم ينزل عنه. سيبيه فاضي للقيمة الافتراضية"
        >
          <TextInput
            type="number"
            min="0"
            step="1"
            value={form.min_stock}
            onChange={(e) => set('min_stock', e.target.value)}
            placeholder="200"
          />
        </Field>
        {editing && (
          <Field label="الحالة" error={errors.status}>
            <Select value={form.status} onChange={(e) => set('status', e.target.value as VarietyStatus)}>
              {(Object.keys(VARIETY_STATUS_LABEL) as VarietyStatus[]).map((s) => (
                <option key={s} value={s}>
                  {VARIETY_STATUS_LABEL[s]}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <div className="sm:col-span-2">
          <Field label="الوصف" error={errors.description}>
            <Textarea
              value={form.description}
              onChange={(e) => set('description', e.target.value)}
              placeholder="وصف مختصر للصنف…"
            />
          </Field>
        </div>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- الصفحة
export default function VarietiesPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Variety | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Variety | null>(null);

  const debouncedSearch = useDebounce(search.trim());
  const query = useVarietiesQuery({ search: debouncedSearch, status, page, page_size: PAGE_SIZE });

  const invalidate = useInvalidateAll();
  const archive = useApiMutation((id: number) => varietiesApi.archive(id), {
    onSuccess: () => invalidate(),
  });

  function openAdd() {
    setEditing(null);
    setFormOpen(true);
  }
  function openEdit(v: Variety) {
    setEditing(v);
    setFormOpen(true);
  }

  async function confirmArchive() {
    if (!archiveTarget) return;
    try {
      await archive.mutateAsync(archiveTarget.id);
      toast('info', 'تمت الأرشفة', `أُرشف «${archiveTarget.name_ar}»`);
    } catch (err) {
      handleMutationError(err, 'تعذّرت الأرشفة');
    }
    setArchiveTarget(null);
  }

  const columns: Column<Variety>[] = [
    {
      key: 'name',
      header: 'الصنف',
      render: (v) => (
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-palm-100 text-palm-700">
            <Trees className="h-4 w-4" />
          </div>
          <div>
            <p className="font-semibold text-palm-900">{v.name_ar}</p>
            <p className="text-xs text-sage-500" dir="ltr">
              {v.name_en || '—'}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'code',
      header: 'الرمز',
      render: (v) => (
        <span className="font-mono text-xs font-semibold text-palm-800" dir="ltr">
          {v.code}
        </span>
      ),
    },
    {
      key: 'grade',
      header: 'الجودة',
      render: (v) =>
        v.quality_grade ? (
          <Badge tone="olive" size="sm">
            {v.quality_grade}
          </Badge>
        ) : (
          <span className="text-sage-400">—</span>
        ),
    },
    {
      key: 'min',
      header: 'الحد الأدنى',
      render: (v) => (
        <span className="tabular-nums">
          {formatNumber(v.min_stock)} <span className="text-xs text-sage-400">كرتونة (3.5 كجم)</span>
        </span>
      ),
    },
    {
      key: 'status',
      header: 'الحالة',
      render: (v) => (
        <Badge tone={STATUS_TONE[v.status]} size="sm">
          {VARIETY_STATUS_LABEL[v.status]}
        </Badge>
      ),
    },
    {
      key: 'created',
      header: 'تاريخ الإضافة',
      render: (v) => <span className="text-xs text-sage-500">{formatDate(v.created_at)}</span>,
    },
    {
      key: 'actions',
      header: '',
      align: 'left',
      render: (v) => (
        <div className="flex items-center justify-end gap-1">
          <button
            onClick={(e) => {
              e.stopPropagation();
              openEdit(v);
            }}
            className="rounded-md p-1.5 text-sage-500 hover:bg-sage-100 hover:text-palm-700"
            title="تعديل"
            aria-label="تعديل"
          >
            <Pencil className="h-4 w-4" />
          </button>
          {v.status !== 'archived' && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                setArchiveTarget(v);
              }}
              className="rounded-md p-1.5 text-sage-500 hover:bg-red-50 hover:text-red-600"
              title="أرشفة"
              aria-label="أرشفة"
            >
              <Archive className="h-4 w-4" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="أصناف البلح"
        description="الأصناف المعتمدة. رمز الصنف بيدخل في رمز كل دفعة، والحد الأدنى بيعدّ بكراتين 3.5 كجم"
        action={
          <Button icon={<Plus className="h-4 w-4" />} onClick={openAdd}>
            إضافة صنف
          </Button>
        }
        filters={
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="min-w-[200px] flex-1">
              <TextInput
                icon={<Search className="h-4 w-4" />}
                placeholder="بحث بالاسم أو الرمز…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <Select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className="w-40"
              aria-label="الحالة"
            >
              <option value="">كل الحالات</option>
              <option value="active">نشط</option>
              <option value="suspended">موقوف</option>
              <option value="archived">مؤرشف</option>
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
        onRowClick={openEdit}
        emptyIcon={<Trees className="h-7 w-7" />}
        emptyTitle="لا توجد أصناف مطابقة"
        emptyDescription="جرّب تغيير البحث أو الفلتر، أو أضيفي صنفًا جديدًا"
        emptyAction={
          <Button icon={<Plus className="h-4 w-4" />} onClick={openAdd}>
            إضافة صنف
          </Button>
        }
      />

      <VarietyFormModal open={formOpen} editing={editing} onClose={() => setFormOpen(false)} />

      <ConfirmDialog
        open={!!archiveTarget}
        title="أرشفة الصنف"
        description={`هيتأرشف صنف «${archiveTarget?.name_ar ?? ''}». مش هيظهر في عمليات الوارد الجديدة، لكن سجله وحركاته القديمة بتفضل محفوظة. تقدري ترجّعيه من التعديل.`}
        confirmLabel="أرشفة"
        tone="danger"
        onConfirm={confirmArchive}
        onClose={() => setArchiveTarget(null)}
      />
    </div>
  );
}