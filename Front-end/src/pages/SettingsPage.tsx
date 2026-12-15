import { useEffect, useRef, useState } from 'react';
import { Building2, Database, Download, Hash, Image as ImageIcon, Lock, Save, Upload } from 'lucide-react';
import { useInvalidateAll, useSettingsQuery } from '@/api/hooks';
import { handleMutationError, settingsApi } from '@/api/resources';
import PageHeader from '@/components/ui/PageHeader';
import Button from '@/components/ui/Button';
import { Card, SectionHeader } from '@/components/ui/Card';
import ErrorState from '@/components/ui/ErrorState';
import Skeleton from '@/components/ui/Skeleton';
import { Field, TextInput } from '@/components/ui/Field';
import { toast } from '@/components/ui/Toast';
import { BRAND } from '@/config/brand';
import { mediaPath } from '@/lib/media';
import BrandImage from '@/components/ui/BrandImage';
import { todayISO } from '@/lib/format';

const PREFIX_RE = /^[A-Z0-9]{2,6}$/;
const MAX_LOGO_BYTES = 2 * 1024 * 1024;

interface SettingsForm {
  facility_name: string;
  receipt_prefix: string;
  issue_prefix: string;
  default_min_stock: string;
}

export default function SettingsPage() {
  const invalidate = useInvalidateAll();
  const q = useSettingsQuery();
  const data = q.data;
  const fileRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState<SettingsForm>({
    facility_name: '',
    receipt_prefix: '',
    issue_prefix: '',
    default_min_stock: '',
  });
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [backingUp, setBackingUp] = useState(false);

  // كل ما البيانات توصل من السيرفر (أول مرة أو بعد الحفظ): نملّا الحقول
  useEffect(() => {
    if (!data) return;
    setForm({
      facility_name: data.facility_name,
      receipt_prefix: data.receipt_prefix,
      issue_prefix: data.issue_prefix,
      default_min_stock: String(data.default_min_stock),
    });
    setLogoFile(null);
    if (fileRef.current) fileRef.current.value = '';
  }, [data]);

  // معاينة الشعار المختار قبل الحفظ
  useEffect(() => {
    if (!logoFile) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(logoFile);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [logoFile]);

  const set = <K extends keyof SettingsForm>(key: K, value: SettingsForm[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  function pickLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrors((x) => ({ ...x, logo: 'اختر ملف صورة (PNG أو JPG)' }));
      e.target.value = '';
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      setErrors((x) => ({ ...x, logo: 'حجم الصورة أكبر من 2 ميجا' }));
      e.target.value = '';
      return;
    }
    setErrors((x) => {
      const next = { ...x };
      delete next.logo;
      return next;
    });
    setLogoFile(file);
  }

  const dirty =
    !!data &&
    (!!logoFile ||
      form.facility_name !== data.facility_name ||
      form.receipt_prefix !== data.receipt_prefix ||
      form.issue_prefix !== data.issue_prefix ||
      form.default_min_stock !== String(data.default_min_stock));

  async function save() {
    const errs: Record<string, string> = {};
    const name = form.facility_name.trim();
    const rp = form.receipt_prefix.trim().toUpperCase();
    const ip = form.issue_prefix.trim().toUpperCase();
    if (!name) errs.facility_name = 'اسم المنشأة مطلوب';
    if (!PREFIX_RE.test(rp)) errs.receipt_prefix = 'من 2 إلى 6 حروف إنجليزية كبيرة أو أرقام';
    if (!PREFIX_RE.test(ip)) errs.issue_prefix = 'من 2 إلى 6 حروف إنجليزية كبيرة أو أرقام';
    if (!errs.receipt_prefix && !errs.issue_prefix && rp === ip) {
      errs.non_field_errors = 'بادئة الوارد والصادر لازم تكون مختلفة';
    }
    const min = Number(form.default_min_stock);
    if (form.default_min_stock === '' || !Number.isInteger(min) || min < 0) {
      errs.default_min_stock = 'اكتب رقمًا صحيحًا (0 أو أكتر)';
    }
    setErrors(errs);
    if (Object.keys(errs).length) return;

    const fd = new FormData();
    fd.append('facility_name', name);
    fd.append('receipt_prefix', rp);
    fd.append('issue_prefix', ip);
    fd.append('default_min_stock', String(min));
    if (logoFile) fd.append('logo', logoFile);

    setSaving(true);
    try {
      await settingsApi.update(fd);
      await invalidate(); // الاسم والشعار في القايمة الجانبية بيتحدّثوا
      toast('success', 'تم حفظ الإعدادات');
    } catch (err) {
      setErrors(handleMutationError(err, 'تعذّر حفظ الإعدادات'));
    } finally {
      setSaving(false);
    }
  }

  async function backup() {
    setBackingUp(true);
    try {
      const blob = await settingsApi.backup();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `backup-${todayISO()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast('success', 'تم تنزيل النسخة الاحتياطية');
    } catch (err) {
      handleMutationError(err, 'تعذّر تنزيل النسخة الاحتياطية');
    } finally {
      setBackingUp(false);
    }
  }

  const logoSrc = preview ?? mediaPath(data?.logo);

  return (
    <div className="space-y-6">
      <PageHeader
        title="الإعدادات"
        description="اسم المنشأة والشعار وترقيم المستندات، والنسخة الاحتياطية"
        action={
          <Button icon={<Save className="h-4 w-4" />} onClick={save} loading={saving} disabled={!dirty || saving}>
            حفظ الإعدادات
          </Button>
        }
      />

      {q.isPending ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-56" />
          ))}
        </div>
      ) : q.isError && !data ? (
        <Card>
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        </Card>
      ) : data ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* بيانات المنشأة */}
          <Card className="p-5">
            <SectionHeader
              title="بيانات المنشأة"
              subtitle="الاسم والشعار بيظهروا في القايمة الجانبية"
              icon={<Building2 className="h-5 w-5" />}
            />
            <div className="mt-4 space-y-4">
              <Field
                label="اسم المنشأة"
                error={errors.facility_name}
                required
                hint={`الاسم الافتراضي: ${BRAND.name}`}
              >
                <TextInput value={form.facility_name} onChange={(e) => set('facility_name', e.target.value)} />
              </Field>

              <Field label="الشعار" error={errors.logo} hint="صورة PNG أو JPG، بحد أقصى 2 ميجا">
                <div className="flex items-center gap-4">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-palm-700 text-gold-400">
                    {preview ? (
                      <img src={preview} alt="الشعار" className="h-full w-full object-cover" />
                    ) : (
                      <BrandImage
                        uploaded={mediaPath(data?.logo)}
                        className="h-full w-full object-cover"
                        fallback={<ImageIcon className="h-7 w-7" />}
                      />
                    )}
                  </div>
                  <div>
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/*"
                      onChange={pickLogo}
                      className="hidden"
                      id="logo-input"
                    />
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={<Upload className="h-4 w-4" />}
                      onClick={() => fileRef.current?.click()}
                    >
                      {logoSrc ? 'تغيير الشعار' : 'رفع شعار'}
                    </Button>
                    {logoFile && <p className="mt-1.5 text-xs text-sage-600">{logoFile.name} (هيتحفظ مع الحفظ)</p>}
                  </div>
                </div>
              </Field>
            </div>
          </Card>

          {/* الترقيم والحد الأدنى */}
          <Card className="p-5">
            <SectionHeader
              title="ترقيم المستندات والحد الأدنى"
              subtitle="بادئات المراجع والحد الأدنى الافتراضي للأصناف الجديدة"
              icon={<Hash className="h-5 w-5" />}
            />
            <div className="mt-4 space-y-4">
              {errors.non_field_errors && (
                <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                  {errors.non_field_errors}
                </div>
              )}
              <div className="grid grid-cols-2 gap-4">
                <Field label="بادئة الوارد" error={errors.receipt_prefix} required>
                  <TextInput
                    value={form.receipt_prefix}
                    onChange={(e) => set('receipt_prefix', e.target.value.toUpperCase())}
                    dir="ltr"
                    maxLength={6}
                  />
                </Field>
                <Field label="بادئة الصادر" error={errors.issue_prefix} required>
                  <TextInput
                    value={form.issue_prefix}
                    onChange={(e) => set('issue_prefix', e.target.value.toUpperCase())}
                    dir="ltr"
                    maxLength={6}
                  />
                </Field>
              </div>
              <p className="text-xs text-sage-500">
                مثال: <span dir="ltr">{form.receipt_prefix || 'REC'}-2026-0001</span>. التغيير بيتطبق على المستندات
                الجديدة بس، والقديمة بتفضل بأرقامها. وكل بادئة جديدة بتبدأ العدّ من 0001.
              </p>
              <Field
                label="الحد الأدنى الافتراضي (كراتين 3.5 كجم)"
                error={errors.default_min_stock}
                hint="بيتطبق على الأصناف الجديدة اللي ما اتحددلهاش حد أدنى"
              >
                <TextInput
                  type="number"
                  min="0"
                  step="1"
                  value={form.default_min_stock}
                  onChange={(e) => set('default_min_stock', e.target.value)}
                />
              </Field>
            </div>
          </Card>

          {/* ثوابت النظام */}
          <Card className="p-5">
            <SectionHeader
              title="ثوابت النظام"
              subtitle="قيم ثابتة حسب نظام العمل (للقراءة فقط)"
              icon={<Lock className="h-5 w-5" />}
            />
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-center justify-between rounded-lg bg-cream-50 px-3.5 py-2.5">
                <dt className="text-sage-600">الماستر الواحد</dt>
                <dd className="font-semibold text-palm-900">{data.cartons_per_master} كراتين</dd>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-cream-50 px-3.5 py-2.5">
                <dt className="text-sage-600">وزن الكرتونة الكبيرة (وارد)</dt>
                <dd className="font-semibold text-palm-900">{data.big_carton_kg} كجم</dd>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-cream-50 px-3.5 py-2.5">
                <dt className="text-sage-600">وزن الكرتونة الصغيرة (ناتج التحويل)</dt>
                <dd className="font-semibold text-palm-900">1 كجم</dd>
              </div>
            </dl>
          </Card>

          {/* النسخة الاحتياطية */}
          <Card className="p-5">
            <SectionHeader
              title="النسخة الاحتياطية"
              subtitle="تنزيل نسخة من بيانات المخزن"
              icon={<Database className="h-5 w-5" />}
            />
            <div className="mt-4 space-y-3">
              <p className="text-sm leading-relaxed text-sage-700">
                بتنزّل ملف JSON فيه الأصناف والموردين والعملاء والشحنات والدفعات والمبيعات والتحصيلات والحركات
                والإعدادات. المستخدمين وكلمات المرور وصورة الشعار مش داخلين فيه. احتفظ بالملف في مكان آمن بعيد عن
                الجهاز.
              </p>
              <Button
                variant="secondary"
                icon={<Download className="h-4 w-4" />}
                onClick={backup}
                loading={backingUp}
              >
                تنزيل نسخة احتياطية
              </Button>
            </div>
          </Card>
        </div>
      ) : null}
    </div>
  );
}