import { useState } from 'react';
import { History, Search } from 'lucide-react';
import { useMovementsQuery } from '@/api/hooks';
import { useSupplierOptions, useVarietyOptions } from '@/api/pickers';
import PageHeader from '@/components/ui/PageHeader';
import Badge from '@/components/ui/Badge';
import ServerTable from '@/components/ui/ServerTable';
import Signed from '@/components/ui/Signed';
import type { Column } from '@/components/ui/DataTable';
import { Select, TextInput } from '@/components/ui/Field';
import { useDebounce } from '@/lib/useDebounce';
import { MOVEMENT_TYPE_LABEL, formatDate, formatMoney, num } from '@/lib/format';
import type { Movement, MovementType } from '@/types';

const PAGE_SIZE = 15;
const TYPES: MovementType[] = ['receipt', 'issue', 'conversion'];
const TONE: Record<MovementType, 'palm' | 'gold' | 'blue'> = { receipt: 'palm', issue: 'gold', conversion: 'blue' };

const money = (v: string | number | null) =>
  v === null || num(v) === 0 ? <span className="text-sage-400">—</span> : <span className="tabular-nums">{formatMoney(v)}</span>;

export default function MovementsPage() {
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [variety, setVariety] = useState('');
  const [supplier, setSupplier] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);

  const debouncedSearch = useDebounce(search.trim());
  const varieties = useVarietyOptions(false);
  const suppliers = useSupplierOptions(false);

  const query = useMovementsQuery({
    search: debouncedSearch,
    movement_type: type,
    variety,
    supplier,
    date_from: from,
    date_to: to,
    page,
    page_size: PAGE_SIZE,
  });

  const reset = () => setPage(1);

  const columns: Column<Movement>[] = [
    {
      key: 'ref',
      header: 'المرجع',
      render: (m) => (
        <span className="font-mono text-xs font-semibold text-palm-800" dir="ltr">
          {m.reference}
        </span>
      ),
    },
    { key: 'date', header: 'التاريخ', render: (m) => <span className="text-xs text-sage-600">{formatDate(m.date)}</span> },
    {
      key: 'type',
      header: 'النوع',
      render: (m) => (
        <Badge tone={TONE[m.movement_type]} size="sm">
          {m.type_display}
        </Badge>
      ),
    },
    { key: 'variety', header: 'الصنف', render: (m) => m.variety_name },
    {
      key: 'batch',
      header: 'الدفعة',
      render: (m) => (
        <span className="font-mono text-xs" dir="ltr">
          {m.batch_code}
        </span>
      ),
    },
    { key: 'supplier', header: 'المورّد', render: (m) => <span className="text-xs text-sage-600">{m.supplier_name}</span> },
    { key: 'big', header: 'كراتين 3.5 كجم', render: (m) => <Signed value={m.cartons_big} /> },
    { key: 'small', header: 'كراتين 1 كجم', render: (m) => <Signed value={m.cartons_small} /> },
    { key: 'cost', header: 'قيمة التكلفة', render: (m) => money(m.cost_value_egp) },
    { key: 'revenue', header: 'قيمة البيع', render: (m) => money(m.revenue_value) },
    { key: 'by', header: 'المستخدم', render: (m) => <span className="text-xs text-sage-600">{m.user_name}</span> },
  ];

  return (
    <div>
      <PageHeader
        title="سجل الحركات"
        description="دفتر حركة المخزن الكامل: وارد وصادر وتحويل. الأرقام بالإشارة: الأخضر زيادة في الرصيد والأحمر نقص"
        filters={
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="min-w-[200px] flex-1">
                <TextInput
                  icon={<Search className="h-4 w-4" />}
                  placeholder="بحث بالمرجع أو الدفعة أو الصنف…"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    reset();
                  }}
                />
              </div>
              <Select
                value={type}
                onChange={(e) => {
                  setType(e.target.value);
                  reset();
                }}
                className="w-36"
                aria-label="النوع"
              >
                <option value="">كل الأنواع</option>
                {TYPES.map((t) => (
                  <option key={t} value={t}>
                    {MOVEMENT_TYPE_LABEL[t]}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Select
                value={variety}
                onChange={(e) => {
                  setVariety(e.target.value);
                  reset();
                }}
                className="w-44"
                aria-label="الصنف"
              >
                <option value="">كل الأصناف</option>
                {(varieties.data ?? []).map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name_ar}
                  </option>
                ))}
              </Select>
              <Select
                value={supplier}
                onChange={(e) => {
                  setSupplier(e.target.value);
                  reset();
                }}
                className="w-48"
                aria-label="المورّد"
              >
                <option value="">كل الموردين</option>
                {(suppliers.data ?? []).map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </Select>
              <TextInput
                type="date"
                value={from}
                onChange={(e) => {
                  setFrom(e.target.value);
                  reset();
                }}
                className="w-40"
                aria-label="من تاريخ"
              />
              <TextInput
                type="date"
                value={to}
                onChange={(e) => {
                  setTo(e.target.value);
                  reset();
                }}
                className="w-40"
                aria-label="إلى تاريخ"
              />
            </div>
          </div>
        }
      />

      <ServerTable
        query={query}
        columns={columns}
        page={page}
        onPageChange={setPage}
        pageSize={PAGE_SIZE}
        emptyIcon={<History className="h-7 w-7" />}
        emptyTitle="لا توجد حركات"
        emptyDescription="جرّب تغيير الفلتر أو الفترة"
      />
    </div>
  );
}