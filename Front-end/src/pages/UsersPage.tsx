import { Shield, Activity, UserCircle } from 'lucide-react';
import { useStore } from '@/store/StoreContext';
import { useAuth } from '@/store/AuthContext';
import PageHeader from '@/components/ui/PageHeader';
import { Card, SectionHeader } from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';
import DataTable, { type Column } from '@/components/ui/DataTable';
import { formatDateTime, formatDateShort, formatKg, ROLE_LABEL, userName } from '@/lib/inventory';
import type { ActivityEvent, User } from '@/types';

export default function UsersPage() {
  const store = useStore();
  const { user } = useAuth();

  const userColumns: Column<User>[] = [
    {
      key: 'user', header: 'المستخدم',
      render: (u) => (
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-palm-700 text-sm font-bold text-cream-50">{u.displayName.charAt(0)}</div>
          <div>
            <p className="font-semibold text-palm-900">{u.displayName}</p>
            <p className="text-xs text-sage-500" dir="ltr">{u.username}</p>
          </div>
        </div>
      ),
    },
    { key: 'role', header: 'الدور', render: (u) => <Badge tone={u.role === 'administrator' ? 'gold' : 'olive'} size="sm"><Shield className="h-3 w-3" /> {ROLE_LABEL[u.role]}</Badge> },
    { key: 'status', header: 'الحالة', render: (u) => <Badge tone={u.active ? 'palm' : 'gray'} size="sm">{u.active ? 'نشط' : 'غير نشط'}</Badge> },
    { key: 'last', header: 'آخر دخول', render: (u) => <span className="text-xs text-sage-600">{u.lastLogin ? formatDateTime(u.lastLogin) : '—'}</span> },
    { key: 'created', header: 'تاريخ الإنشاء', render: (u) => <span className="text-xs text-sage-500">{formatDateShort(u.createdAt)}</span> },
  ];

  const activityColumns: Column<ActivityEvent>[] = [
    {
      key: 'user', header: 'المستخدم',
      render: (a) => (
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-sage-100 text-xs font-bold text-palm-700">{userName(a.userId).charAt(0)}</div>
          <span className="text-sm font-medium text-palm-900">{userName(a.userId)}</span>
        </div>
      ),
    },
    { key: 'action', header: 'الإجراء', render: (a) => <Badge tone="gray" size="sm">{a.action}</Badge> },
    { key: 'target', header: 'العنصر', render: (a) => <span className="font-mono text-xs text-palm-700" dir="ltr">{a.target}</span> },
    { key: 'at', header: 'الوقت', render: (a) => <span className="text-xs text-sage-600">{formatDateTime(a.at)}</span> },
  ];

  // Per-user contribution stats
  const userStats = store.users.map((u) => {
    const receipts = store.receipts.filter((r) => r.recordedById === u.id).length;
    const issues = store.issues.filter((i) => i.recordedById === u.id).length;
    const losses = store.losses.filter((l) => l.recordedById === u.id).length;
    return { user: u, receipts, issues, losses, total: receipts + issues + losses };
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="المستخدمون"
        description="مستخدمو النظام المصرّح لهم — صاحب المخزن وشريكه فقط. لا يوجد تسجيل عام."
      />

      <Card className="p-5">
        <div className="mb-4 flex items-center gap-3 rounded-lg border border-gold-200 bg-gold-50/60 px-4 py-3">
          <UserCircle className="h-5 w-5 text-gold-700" />
          <div className="text-sm text-gold-800">
            <strong>أنت تتصفح بحساب:</strong> {user?.displayName} ({user ? ROLE_LABEL[user.role] : ''}).
            في النظام النهائي تُطبَّق الصلاحيات على الخادم، وليس في الواجهة فقط.
          </div>
        </div>
        <DataTable columns={userColumns} rows={store.users} />
      </Card>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {userStats.map(({ user: u, receipts, issues, losses, total }) => (
          <Card key={u.id} className="p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-palm-700 text-sm font-bold text-cream-50">{u.displayName.charAt(0)}</div>
                <div>
                  <p className="font-semibold text-palm-900">{u.displayName}</p>
                  <p className="text-xs text-sage-500">{ROLE_LABEL[u.role]}</p>
                </div>
              </div>
              <span className="text-2xl font-bold text-palm-800 tabular-nums">{total}</span>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-palm-50 py-2">
                <p className="text-xs text-sage-600">وارد</p>
                <p className="text-sm font-bold text-palm-700">{receipts}</p>
              </div>
              <div className="rounded-lg bg-gold-50 py-2">
                <p className="text-xs text-sage-600">صادر</p>
                <p className="text-sm font-bold text-gold-800">{issues}</p>
              </div>
              <div className="rounded-lg bg-red-50 py-2">
                <p className="text-xs text-sage-600">فاقد</p>
                <p className="text-sm font-bold text-red-600">{losses}</p>
              </div>
            </div>
          </Card>
        ))}
      </div>

      <Card className="p-5">
        <SectionHeader title="سجل النشاط" subtitle="أحدث العمليات المسجّلة لكل مستخدم" icon={<Activity className="h-5 w-5" />} />
        <div className="mt-4">
          {store.activity.length === 0 ? (
            <p className="py-6 text-center text-sm text-sage-500">لا يوجد نشاط مسجّل</p>
          ) : (
            <DataTable columns={activityColumns} rows={store.activity} />
          )}
        </div>
      </Card>
    </div>
  );
}
