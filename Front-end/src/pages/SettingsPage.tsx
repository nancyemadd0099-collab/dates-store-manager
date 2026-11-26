import { useState } from 'react';
import { Building2, Settings as SettingsIcon, Database, Save, FileDown } from 'lucide-react';
import PageHeader from '@/components/ui/PageHeader';
import { Card, SectionHeader } from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import { Field, TextInput, Select, Textarea } from '@/components/ui/Field';
import { toast } from '@/components/ui/Toast';

export default function SettingsPage() {
  const [businessName, setBusinessName] = useState('مخزن التمور');
  const [unit, setUnit] = useState('kg');
  const [dateFormat, setDateFormat] = useState('ar');
  const [recPrefix, setRecPrefix] = useState('REC');
  const [issPrefix, setIssPrefix] = useState('ISS');
  const [lssPrefix, setLssPrefix] = useState('LSS');
  const [defaultThreshold, setDefaultThreshold] = useState('100');

  function save() {
    toast('success', 'تم حفظ الإعدادات', 'سيتم تطبيق الإعدادات على الجلسة الحالية (نموذج أولي)');
  }

  function exportData() {
    const data = {
      varieties: 'sample', suppliers: 'sample', receipts: 'sample', issues: 'sample', losses: 'sample', movements: 'sample',
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'warehouse-demo-export.json'; a.click();
    URL.revokeObjectURL(url);
    toast('success', 'تم تصدير البيانات', 'تم تنزيل ملف نموذجي للعرض');
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="الإعدادات"
        description="إعدادات النظام العامة — الاسم، الوحدة، الترقيم، والنسخ الاحتياطي"
        action={<Button icon={<Save className="h-4 w-4" />} onClick={save}>حفظ الإعدادات</Button>}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Business */}
        <Card className="p-5">
          <SectionHeader title="بيانات المنشأة" subtitle="الاسم والشعار" icon={<Building2 className="h-5 w-5" />} />
          <div className="mt-4 space-y-4">
            <Field label="اسم المنشأة">
              <TextInput value={businessName} onChange={(e) => setBusinessName(e.target.value)} />
            </Field>
            <Field label="الشعار" hint="رفع شعار المنشأة (متاح في الإصدار الكامل)">
              <div className="flex items-center gap-3">
                <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-palm-700 text-gold-400">
                  <svg viewBox="0 0 64 64" className="h-8 w-8" fill="currentColor">
                    <path d="M32 8c-1 3 .8 5.6 1.8 7-2.4-1-5.4-1-7.6.6 1 4.8 5 8.4 9.4 8.4 5 0 9-3.8 9.6-8.8-2.2-1.4-5-1.6-7.4-.6.8-2.4.8-4.8-.2-6.6z" />
                    <rect x="30" y="26" width="4" height="22" rx="2" />
                    <ellipse cx="24" cy="46" rx="6" ry="8" />
                    <ellipse cx="40" cy="46" rx="6" ry="8" />
                  </svg>
                </div>
                <Button variant="secondary" size="sm">تغيير الشعار</Button>
              </div>
            </Field>
          </div>
        </Card>

        {/* Units & format */}
        <Card className="p-5">
          <SectionHeader title="الوحدات والتنسيق" subtitle="الوحدة الافتراضية وتنسيق التاريخ" icon={<SettingsIcon className="h-5 w-5" />} />
          <div className="mt-4 space-y-4">
            <Field label="الوحدة الافتراضية">
              <Select value={unit} onChange={(e) => setUnit(e.target.value)}>
                <option value="kg">كيلوجرام (كجم)</option>
                <option value="g">جرام (جم)</option>
                <option value="ton">طن</option>
              </Select>
            </Field>
            <Field label="تنسيق التاريخ">
              <Select value={dateFormat} onChange={(e) => setDateFormat(e.target.value)}>
                <option value="ar">تقويم ميلادي (عربي)</option>
                <option value="iso">ISO (YYYY-MM-DD)</option>
              </Select>
            </Field>
          </div>
        </Card>

        {/* Numbering */}
        <Card className="p-5">
          <SectionHeader title="تفضيلات الترقيم" subtitle="بادئات مراجع الوارد والصادر والفاقد" icon={<SettingsIcon className="h-5 w-5" />} />
          <div className="mt-4 grid grid-cols-2 gap-3">
            <Field label="بادئة الوارد">
              <TextInput value={recPrefix} onChange={(e) => setRecPrefix(e.target.value)} dir="ltr" />
            </Field>
            <Field label="بادئة الصادر">
              <TextInput value={issPrefix} onChange={(e) => setIssPrefix(e.target.value)} dir="ltr" />
            </Field>
            <Field label="بادئة الفاقد">
              <TextInput value={lssPrefix} onChange={(e) => setLssPrefix(e.target.value)} dir="ltr" />
            </Field>
            <Field label="الحد الأدنى الافتراضي (كجم)">
              <TextInput type="number" value={defaultThreshold} onChange={(e) => setDefaultThreshold(e.target.value)} />
            </Field>
          </div>
          <p className="mt-3 text-xs text-sage-500">
            مثال: {recPrefix}-2026-0001 — يُولّد التسلسل تلقائيًا لكل سنة.
          </p>
        </Card>

        {/* Backup */}
        <Card className="p-5">
          <SectionHeader title="النسخ والتصدير" subtitle="نسخ احتياطي وتصدير البيانات" icon={<Database className="h-5 w-5" />} />
          <div className="mt-4 space-y-3">
            <p className="text-sm text-sage-700">
              في الإصدار النهائي تُدار النسخ الاحتياطية من الخادم (Django/PostgreSQL). في هذا النموذج يمكنك تصدير عيّنة JSON للمعاينة.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" icon={<FileDown className="h-4 w-4" />} onClick={exportData}>تصدير عيّنة JSON</Button>
              <Button variant="ghost" onClick={() => toast('info', 'النسخ الاحتياطي', 'متاح في الإصدار الكامل عبر لوحة الإدارة')}>نسخ احتياطي</Button>
            </div>
          </div>
        </Card>

        {/* Account */}
        <Card className="p-5 lg:col-span-2">
          <SectionHeader title="إعدادات الحساب" subtitle="تفضيلات المستخدم الحالي" icon={<SettingsIcon className="h-5 w-5" />} />
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="الاسم المعروض"><TextInput defaultValue="أحمد القحطاني" /></Field>
            <Field label="البريد الإلكتروني"><TextInput defaultValue="ahmed@example.com" dir="ltr" /></Field>
            <Field label="كلمة المرور الجديدة"><TextInput type="password" placeholder="••••••••" /></Field>
            <Field label="تأكيد كلمة المرور"><TextInput type="password" placeholder="••••••••" /></Field>
          </div>
          <div className="mt-4 flex justify-end">
            <Button variant="secondary" onClick={() => toast('info', 'تغيير كلمة المرور', 'تتطلب مصادقة الخادم في الإصدار الكامل')}>تحديث كلمة المرور</Button>
          </div>
        </Card>
      </div>

      <p className="text-center text-xs text-sage-400">
        الإعدادات محفوظة في ذاكرة الجلسة الحالية (نموذج أولي). تُحفظ بشكل دائم في الإصدار الكامل عبر Django REST.
      </p>
    </div>
  );
}
