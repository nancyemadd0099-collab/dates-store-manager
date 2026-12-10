import { useEffect, useState } from 'react';
import { KeyRound, Pencil, Plus, Power, Search, UserCog } from 'lucide-react';
import { useApiMutation, useInvalidateAll, useUsersQuery } from '@/api/hooks';
import { handleMutationError, usersApi } from '@/api/resources';
import { useAuth } from '@/store/AuthContext';
import PageHeader from '@/components/ui/PageHeader';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import Modal from '@/components/ui/Modal';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import ServerTable from '@/components/ui/ServerTable';
import type { Column } from '@/components/ui/DataTable';
import { Checkbox, Field, Select, TextInput } from '@/components/ui/Field';
import PasswordInput from '@/components/ui/PasswordInput';
import PasswordChecklist from '@/components/ui/PasswordChecklist';
import { toast } from '@/components/ui/Toast';
import { useDebounce } from '@/lib/useDebounce';
import { formatDate, formatDateTime } from '@/lib/format';
import { validatePassword } from '@/lib/password';
import type { AppUser, UserCreateWrite, UserPatchWrite } from '@/types';

const PAGE_SIZE = 10;
const USERNAME_RE = /^[\p{L}\p{N}_.@+-]+$/u;
const EMAIL_RE = /^\S+@\S+\.\S+$/;

interface UserForm {
  username: string;
  email: string;
  display_name: string;
  password: string;
  is_active: boolean;
}

const EMPTY: UserForm = { username: '', email: '', display_name: '', password: '', is_active: true };

// ---------------------------------------------------------------- إضافة وتعديل مستخدم
function UserFormModal({
  open,
  editing,
  onClose,
}: {
  open: boolean;
  editing: AppUser | null;
  onClose: () => void;
}) {
  const { user: me, reloadUser } = useAuth();
  const invalidate = useInvalidateAll();
  const isSelf = !!editing && editing.id === me?.id;
  const [form, setForm] = useState<UserForm>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const save = useApiMutation(
    (v: { id?: number; body: UserCreateWrite | UserPatchWrite }) =>
      v.id ? usersApi.update(v.id, v.body as UserPatchWrite) : usersApi.create(v.body as UserCreateWrite),
    { onSuccess: () => invalidate() },
  );

  useEffect(() => {
    if (!open) return;
    setForm(
      editing
        ? {
            username: editing.username,
            email: editing.email,
            display_name: editing.display_name,
            password: '',
            is_active: editing.is_active,
          }
        : EMPTY,
    );
    setErrors({});
  }, [open, editing]);

  const set = <K extends keyof UserForm>(key: K, value: UserForm[K]) => setForm((f) => ({ ...f, [key]: value }));

  function validate() {
    const errs: Record<string, string> = {};
    const username = form.username.trim();
    if (!username) errs.username = 'اسم المستخدم مطلوب';
    else if (!USERNAME_RE.test(username)) errs.username = 'حروف وأرقام و . _ - + @ بس، من غير مسافات';
    const email = form.email.trim();
    if (!email) errs.email = 'البريد الإلكتروني مطلوب';
    else if (!EMAIL_RE.test(email)) errs.email = 'البريد غير صحيح';
    if (!editing) {
      const pw = validatePassword(form.password);
      if (pw) errs.password = pw;
    }
    return errs;
  }

  async function submit() {
    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length) return;

    const common = {
      username: form.username.trim().toLowerCase(),
      email: form.email.trim(),
      display_name: form.display_name.trim(),
    };
    try {
      if (editing) {
        await save.mutateAsync({ id: editing.id, body: { ...common, is_active: form.is_active } });
        if (isSelf) await reloadUser(); // بياناتي اتغيّرت: نحدّث الاسم فوق
        toast('success', 'تم تحديث المستخدم', common.username);
      } else {
        await save.mutateAsync({ body: { ...common, password: form.password } });
        toast('success', 'تمت إضافة المستخدم', common.username);
      }
      onClose();
    } catch (err) {
      setErrors(handleMutationError(err, 'تعذّر حفظ المستخدم'));
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'تعديل مستخدم' : 'إضافة مستخدم'}
      subtitle={editing ? editing.username : 'هيقدر يدخل النظام باسم المستخدم وكلمة المرور'}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={save.isPending}>
            إلغاء
          </Button>
          <Button onClick={submit} loading={save.isPending}>
            {editing ? 'حفظ التعديلات' : 'إضافة المستخدم'}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field
          label="اسم المستخدم (للدخول)"
          error={errors.username}
          required
          hint="حروف وأرقام بس، من غير مسافات. بيتحول لحروف صغيرة"
        >
          <TextInput
            value={form.username}
            onChange={(e) => set('username', e.target.value)}
            dir="ltr"
            placeholder="مثال: ahmed"
            autoComplete="off"
          />
        </Field>
        <Field label="الاسم المعروض" error={errors.display_name}>
          <TextInput
            value={form.display_name}
            onChange={(e) => set('display_name', e.target.value)}
            placeholder="مثال: أحمد الشافعى"
          />
        </Field>
        <div className="sm:col-span-2">
          <Field
            label="البريد الإلكتروني"
            error={errors.email}
            required
            hint="بيتبعت عليه رابط استعادة كلمة المرور"
          >
            <TextInput
              type="email"
              value={form.email}
              onChange={(e) => set('email', e.target.value)}
              dir="ltr"
              placeholder="name@example.com"
              autoComplete="off"
            />
          </Field>
        </div>
        {!editing && (
          <div className="sm:col-span-2">
            <Field label="كلمة المرور" error={errors.password} required>
              <PasswordInput value={form.password} onChange={(v) => set('password', v)} />
              <PasswordChecklist value={form.password} />
            </Field>
          </div>
        )}
        {editing && (
          <div className="sm:col-span-2">
            <Checkbox
              label={isSelf ? 'مستخدم نشط (مش ممكن تعطّل حسابك بنفسك)' : 'مستخدم نشط (يقدر يدخل النظام)'}
              checked={form.is_active}
              onChange={(v) => set('is_active', v)}
              disabled={isSelf}
            />
          </div>
        )}
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- تعيين كلمة مرور جديدة
function SetPasswordModal({ target, onClose }: { target: AppUser | null; onClose: () => void }) {
  const [pw, setPw] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (target) {
      setPw('');
      setConfirm('');
      setErrors({});
    }
  }, [target]);

  if (!target) return null;

  async function submit() {
    if (!target) return;
    const errs: Record<string, string> = {};
    const pwError = validatePassword(pw);
    if (pwError) errs.new_password = pwError;
    if (pw !== confirm) errs.confirm_password = 'كلمتا المرور غير متطابقتين';
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setSaving(true);
    try {
      await usersApi.setPassword(target.id, { new_password: pw, confirm_password: confirm });
      toast('success', 'تم تعيين كلمة المرور الجديدة', target.display_name || target.username);
      onClose();
    } catch (err) {
      setErrors(handleMutationError(err, 'تعذّر تعيين كلمة المرور'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="تعيين كلمة مرور جديدة"
      subtitle={`للمستخدم: ${target.display_name || target.username}`}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            إلغاء
          </Button>
          <Button onClick={submit} loading={saving} icon={<KeyRound className="h-4 w-4" />}>
            حفظ كلمة المرور
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="rounded-lg border border-gold-200 bg-gold-50 px-3.5 py-2.5 text-xs text-gold-800">
          استخدم ده لو المستخدم نسي كلمة المرور ومش قادر يستعيدها بالإيميل. كلمة المرور القديمة هتبطل فورًا.
        </p>
        {errors.non_field_errors && (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {errors.non_field_errors}
          </div>
        )}
        <Field label="كلمة المرور الجديدة" error={errors.new_password} required>
          <PasswordInput value={pw} onChange={setPw} disabled={saving} />
          <PasswordChecklist value={pw} />
        </Field>
        <Field label="تأكيد كلمة المرور" error={errors.confirm_password} required>
          <PasswordInput value={confirm} onChange={setConfirm} disabled={saving} label="تأكيد كلمة المرور" />
        </Field>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- الصفحة
export default function UsersPage() {
  const { user: me } = useAuth();
  const invalidate = useInvalidateAll();
  const [search, setSearch] = useState('');
  const [active, setActive] = useState('');
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<AppUser | null>(null);
  const [passwordTarget, setPasswordTarget] = useState<AppUser | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<AppUser | null>(null);

  const debouncedSearch = useDebounce(search.trim());
  const query = useUsersQuery({ search: debouncedSearch, is_active: active, page, page_size: PAGE_SIZE });

  const toggle = useApiMutation((u: AppUser) => usersApi.update(u.id, { is_active: !u.is_active }), {
    onSuccess: () => invalidate(),
  });

  function openAdd() {
    setEditing(null);
    setFormOpen(true);
  }
  function openEdit(u: AppUser) {
    setEditing(u);
    setFormOpen(true);
  }

  async function setActiveState(u: AppUser) {
    try {
      await toggle.mutateAsync(u);
      toast('success', u.is_active ? 'تم تعطيل المستخدم' : 'تم تفعيل المستخدم', u.username);
    } catch (err) {
      handleMutationError(err, 'تعذّر تغيير حالة المستخدم');
    }
    setDeactivateTarget(null);
  }

  const columns: Column<AppUser>[] = [
    {
      key: 'user',
      header: 'المستخدم',
      render: (u) => (
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-palm-700 text-sm font-bold text-cream-50">
            {(u.display_name || u.username).charAt(0)}
          </div>
          <div>
            <p className="font-semibold text-palm-900">
              {u.display_name || u.username}
              {u.id === me?.id && (
                <span className="mr-2 align-middle">
                  <Badge tone="gold" size="sm">
                    أنت
                  </Badge>
                </span>
              )}
            </p>
            <p className="text-xs text-sage-500" dir="ltr">
              @{u.username}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'email',
      header: 'البريد الإلكتروني',
      render: (u) => (
        <span className="text-xs" dir="ltr">
          {u.email || '—'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'الحالة',
      render: (u) => (
        <Badge tone={u.is_active ? 'palm' : 'gray'} size="sm">
          {u.is_active ? 'نشط' : 'معطّل'}
        </Badge>
      ),
    },
    {
      key: 'last',
      header: 'آخر دخول',
      render: (u) => <span className="text-xs text-sage-600">{u.last_login ? formatDateTime(u.last_login) : '—'}</span>,
    },
    {
      key: 'joined',
      header: 'تاريخ الإنشاء',
      render: (u) => <span className="text-xs text-sage-500">{formatDate(u.date_joined)}</span>,
    },
    {
      key: 'actions',
      header: '',
      align: 'left',
      render: (u) => (
        <div className="flex items-center justify-end gap-1">
          <button
            onClick={(e) => {
              e.stopPropagation();
              openEdit(u);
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
              setPasswordTarget(u);
            }}
            className="rounded-md p-1.5 text-sage-500 hover:bg-gold-50 hover:text-gold-700"
            title="تعيين كلمة مرور جديدة"
            aria-label="تعيين كلمة مرور جديدة"
          >
            <KeyRound className="h-4 w-4" />
          </button>
          {u.id !== me?.id && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                if (u.is_active) setDeactivateTarget(u);
                else setActiveState(u);
              }}
              className={`rounded-md p-1.5 text-sage-500 ${
                u.is_active ? 'hover:bg-red-50 hover:text-red-600' : 'hover:bg-palm-100 hover:text-palm-700'
              }`}
              title={u.is_active ? 'تعطيل' : 'تفعيل'}
              aria-label={u.is_active ? 'تعطيل' : 'تفعيل'}
            >
              <Power className="h-4 w-4" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="المستخدمون"
        description="الأشخاص اللي يقدروا يدخلوا النظام. أي مستخدم عنده كل الصلاحيات، ومفيش حذف: التعطيل بيمنع الدخول وبيحافظ على السجل"
        action={
          <Button icon={<Plus className="h-4 w-4" />} onClick={openAdd}>
            إضافة مستخدم
          </Button>
        }
        filters={
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="min-w-[200px] flex-1">
              <TextInput
                icon={<Search className="h-4 w-4" />}
                placeholder="بحث باسم المستخدم أو الاسم أو البريد…"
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
              className="w-36"
              aria-label="الحالة"
            >
              <option value="">الكل</option>
              <option value="true">نشط</option>
              <option value="false">معطّل</option>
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
        emptyIcon={<UserCog className="h-7 w-7" />}
        emptyTitle="لا يوجد مستخدمون مطابقون"
        emptyDescription="جرّب تغيير البحث أو الفلتر"
      />

      <UserFormModal open={formOpen} editing={editing} onClose={() => setFormOpen(false)} />
      <SetPasswordModal target={passwordTarget} onClose={() => setPasswordTarget(null)} />

      <ConfirmDialog
        open={!!deactivateTarget}
        title="تعطيل المستخدم"
        description={`«${deactivateTarget?.display_name || deactivateTarget?.username || ''}» مش هيقدر يدخل النظام بعد التعطيل، وسجل عملياته القديمة بيفضل محفوظ. تقدر تفعّله تاني في أي وقت.`}
        confirmLabel="تعطيل"
        tone="danger"
        onConfirm={() => deactivateTarget && setActiveState(deactivateTarget)}
        onClose={() => setDeactivateTarget(null)}
      />
    </div>
  );
}