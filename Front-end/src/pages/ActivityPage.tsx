import { useState } from 'react';
import { ClipboardList, Search } from 'lucide-react';
import { useActivityQuery, useUsersQuery } from '@/api/hooks';
import PageHeader from '@/components/ui/PageHeader';
import Badge from '@/components/ui/Badge';
import ServerTable from '@/components/ui/ServerTable';
import type { Column } from '@/components/ui/DataTable';
import { Select, TextInput } from '@/components/ui/Field';
import { useDebounce } from '@/lib/useDebounce';
import { formatDateTime } from '@/lib/format';
import type { ActivityLogEntry } from '@/types';

const PAGE_SIZE = 15;

const ACTIONS: { value: ActivityLogEntry['action']; label: string }[] = [
  { value: 'create', label: 'تسجيل' },
  { value: 'update', label: 'تعديل' },
  { value: 'confirm', label: 'اعتماد' },
  { value: 'delete', label: 'حذف' },
];
const ACTION_TONE = { create: 'palm', update: 'gold', confirm: 'blue', delete: 'red' } as const;

const KINDS: Record<string, string> = {
  receipt: 'وارد',
  issue: 'صادر',
  conversion: 'تحويل',
  customer_payment: 'تحصيل',
  customer: 'عميل',
  supplier: 'مورّد',
  user: 'مستخدم',
  settings: 'إعدادات',
};

export default function ActivityPage() {
  const [search, setSearch] = useState('');
  const [user, setUser] = useState('');
  const [action, setAction] = useState('');
  const [kind, setKind] = useState('');
  const [page, setPage] = useState(1);

  const debouncedSearch = useDebounce(search.trim());
  const users = useUsersQuery({ page_size: 500 });
  const query = useActivityQuery({ search: debouncedSearch, user, action, kind, page, page_size: PAGE_SIZE });

  const reset = () => setPage(1);

  const columns: Column<ActivityLogEntry>[] = [
    {
      key: 'time',
      header: 'الوقت',
      render: (a) => <span className="whitespace-nowrap text-xs text-sage-600">{formatDateTime(a.created_at)}</span>,
    },
    { key: 'user', header: 'المستخدم', render: (a) => <span className="font-medium">{a.user_name || '—'}</span> },
    {
      key: 'action',
      header: 'الإجراء',
      render: (a) => (
        <Badge tone={ACTION_TONE[a.action]} size="sm">
          {a.action_display}
        </Badge>
      ),
    },
    {
      key: 'kind',
      header: 'النوع',
      render: (a) => (
        <Badge tone="gray" size="sm">
          {KINDS[a.kind] ?? a.kind}
        </Badge>
      ),
    },
    {
      key: 'ref',
      header: 'المرجع',
      render: (a) =>
        a.reference ? (
          <span className="font-mono text-xs" dir="ltr">
            {a.reference}
          </span>
        ) : (
          <span className="text-sage-400">—</span>
        ),
    },
    { key: 'desc', header: 'الوصف', render: (a) => <span className="text-sm text-palm-800">{a.description}</span> },
  ];

  return (
    <div>
      <PageHeader
        title="سجل النشاط"
        description="مين عمل إيه وإمتى: كل عملية تسجيل أو تعديل أو حذف بتتسجّل هنا ومبتتمسحش"
        filters={
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="min-w-[200px] flex-1">
              <TextInput
                icon={<Search className="h-4 w-4" />}
                placeholder="بحث بالمرجع أو الوصف…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  reset();
                }}
              />
            </div>
            <Select
              value={user}
              onChange={(e) => {
                setUser(e.target.value);
                reset();
              }}
              className="w-44"
              aria-label="المستخدم"
            >
              <option value="">كل المستخدمين</option>
              {(users.data?.results ?? []).map((u) => (
                <option key={u.id} value={u.id}>
                  {u.display_name || u.username}
                </option>
              ))}
            </Select>
            <Select
              value={action}
              onChange={(e) => {
                setAction(e.target.value);
                reset();
              }}
              className="w-36"
              aria-label="الإجراء"
            >
              <option value="">كل الإجراءات</option>
              {ACTIONS.map((a) => (
                <option key={a.value} value={a.value}>
                  {a.label}
                </option>
              ))}
            </Select>
            <Select
              value={kind}
              onChange={(e) => {
                setKind(e.target.value);
                reset();
              }}
              className="w-36"
              aria-label="النوع"
            >
              <option value="">كل الأنواع</option>
              {Object.entries(KINDS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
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
        emptyIcon={<ClipboardList className="h-7 w-7" />}
        emptyTitle="لا يوجد نشاط مسجّل"
        emptyDescription="جرّب تغيير الفلتر"
      />
    </div>
  );
}