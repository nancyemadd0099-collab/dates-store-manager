import { useEffect, useState } from 'react';
import { KeyRound, Save, UserCircle } from 'lucide-react';
import { useInvalidateAll } from '@/api/hooks';
import { handleMutationError, meApi } from '@/api/resources';
import { useAuth } from '@/store/AuthContext';
import PageHeader from '@/components/ui/PageHeader';
import Button from '@/components/ui/Button';
import { Card, SectionHeader } from '@/components/ui/Card';
import { Field, TextInput } from '@/components/ui/Field';
import PasswordInput from '@/components/ui/PasswordInput';
import PasswordChecklist from '@/components/ui/PasswordChecklist';
import { toast } from '@/components/ui/Toast';
import { validatePassword } from '@/lib/password';

const EMAIL_RE = /^\S+@\S+\.\S+$/;

export default function AccountPage() {
  const { user, reloadUser } = useAuth();
  const invalidate = useInvalidateAll();

  // ---- بياناتي
  const [profile, setProfile] = useState({ display_name: '', email: '' });
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>({});
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    if (user) setProfile({ display_name: user.name, email: user.email });
  }, [user]);

  async function saveProfile() {
    const errs: Record<string, string> = {};
    if (!profile.email.trim()) errs.email = 'البريد الإلكتروني مطلوب (علشان استعادة كلمة المرور)';
    else if (!EMAIL_RE.test(profile.email.trim())) errs.email = 'البريد غير صحيح';
    setProfileErrors(errs);
    if (Object.keys(errs).length) return;

    setSavingProfile(true);
    try {
      await meApi.update({ display_name: profile.display_name.trim(), email: profile.email.trim() });
      await reloadUser();
      await invalidate();
      toast('success', 'تم تحديث بياناتك');
    } catch (err) {
      setProfileErrors(handleMutationError(err, 'تعذّر تحديث البيانات'));
    } finally {
      setSavingProfile(false);
    }
  }

  // ---- تغيير كلمة المرور
  const [pw, setPw] = useState({ old: '', next: '', confirm: '' });
  const [pwErrors, setPwErrors] = useState<Record<string, string>>({});
  const [savingPw, setSavingPw] = useState(false);

  async function changePassword() {
    const errs: Record<string, string> = {};
    if (!pw.old) errs.old_password = 'اكتب كلمة المرور الحالية';
    const strength = validatePassword(pw.next);
    if (strength) errs.new_password = strength;
    if (pw.next !== pw.confirm) errs.confirm_password = 'كلمتا المرور غير متطابقتين';
    setPwErrors(errs);
    if (Object.keys(errs).length) return;

    setSavingPw(true);
    try {
      await meApi.changePassword({
        old_password: pw.old,
        new_password: pw.next,
        confirm_password: pw.confirm,
      });
      setPw({ old: '', next: '', confirm: '' });
      toast('success', 'تم تغيير كلمة المرور');
    } catch (err) {
      setPwErrors(handleMutationError(err, 'تعذّر تغيير كلمة المرور'));
    } finally {
      setSavingPw(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="حسابي" description="بياناتك الشخصية وكلمة المرور" />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <SectionHeader title="بياناتي" subtitle="الاسم والبريد الإلكتروني" icon={<UserCircle className="h-5 w-5" />} />
          <div className="mt-4 space-y-4">
            <Field label="اسم المستخدم (للدخول)" hint="مش بيتغيّر من هنا">
              <TextInput value={user?.username ?? ''} readOnly dir="ltr" className="bg-sage-50" />
            </Field>
            <Field label="الاسم المعروض" error={profileErrors.display_name}>
              <TextInput
                value={profile.display_name}
                onChange={(e) => setProfile((p) => ({ ...p, display_name: e.target.value }))}
              />
            </Field>
            <Field label="البريد الإلكتروني" error={profileErrors.email} required hint="بيتبعت عليه رابط استعادة كلمة المرور">
              <TextInput
                type="email"
                value={profile.email}
                onChange={(e) => setProfile((p) => ({ ...p, email: e.target.value }))}
                dir="ltr"
              />
            </Field>
            <div className="flex justify-end">
              <Button icon={<Save className="h-4 w-4" />} onClick={saveProfile} loading={savingProfile}>
                حفظ بياناتي
              </Button>
            </div>
          </div>
        </Card>

        <Card className="p-5">
          <SectionHeader title="تغيير كلمة المرور" subtitle="اكتب القديمة ثم الجديدة" icon={<KeyRound className="h-5 w-5" />} />
          <div className="mt-4 space-y-4">
            {pwErrors.non_field_errors && (
              <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {pwErrors.non_field_errors}
              </div>
            )}
            <Field label="كلمة المرور الحالية" error={pwErrors.old_password} required>
              <PasswordInput
                value={pw.old}
                onChange={(v) => setPw((p) => ({ ...p, old: v }))}
                autoComplete="current-password"
                label="كلمة المرور الحالية"
                disabled={savingPw}
              />
            </Field>
            <Field label="كلمة المرور الجديدة" error={pwErrors.new_password} required>
              <PasswordInput
                value={pw.next}
                onChange={(v) => setPw((p) => ({ ...p, next: v }))}
                label="كلمة المرور الجديدة"
                disabled={savingPw}
              />
              <PasswordChecklist value={pw.next} />
            </Field>
            <Field label="تأكيد كلمة المرور الجديدة" error={pwErrors.confirm_password} required>
              <PasswordInput
                value={pw.confirm}
                onChange={(v) => setPw((p) => ({ ...p, confirm: v }))}
                label="تأكيد كلمة المرور الجديدة"
                disabled={savingPw}
              />
            </Field>
            <div className="flex justify-end">
              <Button icon={<KeyRound className="h-4 w-4" />} onClick={changePassword} loading={savingPw}>
                تغيير كلمة المرور
              </Button>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
