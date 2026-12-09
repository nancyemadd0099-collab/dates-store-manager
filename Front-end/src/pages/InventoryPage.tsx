import { useMemo, useState } from 'react';
import { Eye, Search, Warehouse } from 'lucide-react';
import { useBatchesQuery, useBatchesSummaryQuery, useMovementsQuery } from '@/api/hooks';
import { useSupplierOptions, useVarietyOptions } from '@/api/pickers';
import PageHeader from '@/components/ui/PageHeader';
import Badge from '@/components/ui/Badge';
import Drawer from '@/components/ui/Drawer';
import DataTable, { type Column } from '@/components/ui/DataTable';
import EmptyState from '@/components/ui/EmptyState';
import ErrorState from '@/components/ui/ErrorState';
import ServerTable from '@/components/ui/ServerTable';
import Signed from '@/components/ui/Signed';
import Skeleton from '@/components/ui/Skeleton';
import { Checkbox, Select, TextInput } from '@/components/ui/Field';
import { useDebounce } from '@/lib/useDebounce';
import { formatDate, formatMoney, formatNumber, num } from '@/lib/format';
import type { Batch, Movement, MovementType } from '@/types';

const PAGE_SIZE = 10;
const MOVEMENT_TONE: Record<MovementType, 'palm' | 'gold' | 'blue'> = {
  receipt: 'palm',
  issue: 'gold',
  conversion: 'blue',
};

/** رصيد: أحمر لو صفر */
function Balance({ value }: { value: number }) {
  return (
    <span className={`font-bold tabular-nums ${value > 0 ? 'text-palm-800' : 'text-red-600'}`}>{formatNumber(value)}</span>
  );
}

function Tile({ label, value, tone = 'cream' }: { label: string; value: string; tone?: 'cream' | 'palm' | 'gold' }) {
  const bg = tone === 'palm' ? 'bg-palm-50' : tone === 'gold' ? 'bg-gold-50' : 'bg-cream-100';
  return (
    <div className={`rounded-lg px-3 py-2.5 ${bg}`}>
      <p className="text-xs text-sage-500">{label}</p>
      <p className="mt-0.5 text-sm font-semibold tabular-nums text-palm-900">{value}</p>
    </div>
  );
}

// ---------------------------------------------------------------- متابعة الدفعة
interface TraceRow extends Movement {
  runBig: number;
  runSmall: number;
}

function BatchTrace({ batch }: { batch: Batch }) {
  const q = useMovementsQuery({ batch: batch.id, ordering: 'date,id', page_size: 500 });

  // الرصيد الجاري بعد كل حركة (بنجمع الحركات بالترتيب)
  const rows = useMemo<TraceRow[]>(() => {
    let big = 0;
    let small = 0;
    return (q.data?.results ?? []).map((m) => {
      big += m.cartons_big;
      small += m.cartons_small;
      return { ...m, runBig: big, runSmall: small };
    });
  }, [q.data]);

  const columns: Column<TraceRow>[] = [
    {
      key: 'ref',
      header: 'المرجع',
      render: (m) => (
        <span className="font-mono text-xs" dir="ltr">
          {m.reference}
        </span>
      ),
    },
    { key: 'date', header: 'التاريخ', render: (m) => <span className="text-xs text-sage-600">{formatDate(m.date)}</span> },
    {
      key: 'type',
      header: 'النوع',
      render: (m) => (
        <Badge tone={MOVEMENT_TONE[m.movement_type]} size="sm">
          {m.type_display}
        </Badge>
      ),
    },
    { key: 'big', header: '3.5 كجم', render: (m) => <Signed value={m.cartons_big} /> },
    { key: 'small', header: '1 كجم', render: (m) => <Signed value={m.cartons_small} /> },
    { key: 'runBig', header: 'الرصيد (3.5)', render: (m) => <span className="font-semibold tabular-nums">{formatNumber(m.runBig)}</span> },
    { key: 'runSmall', header: 'الرصيد (1)', render: (m) => <span className="font-semibold tabular-nums">{formatNumber(m.runSmall)}</span> },
    { key: 'by', header: 'المستخدم', render: (m) => <span className="text-xs text-sage-600">{m.user_name}</span> },
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Tile label="تاريخ الاستلام" value={formatDate(batch.receipt_date)} />
        <Tile label="سعر الصرف" value={formatNumber(batch.exchange_rate, 4)} />
        <Tile label="تكلفة الدفعة (جنيه)" value={formatMoney(batch.total_cost_egp)} />
        <Tile label="الوارد (3.5 كجم)" value={formatNumber(batch.received_big)} />
        <Tile
          label="التحويل (فُتح ← ناتج)"
          value={batch.converted_big ? `${formatNumber(batch.converted_big)} ← ${formatNumber(batch.converted_small)}` : '—'}
        />
        <Tile label="الصادر (3.5 / 1 كجم)" value={`${formatNumber(batch.issued_big)} / ${formatNumber(batch.issued_small)}`} />
        <Tile label="الرصيد (3.5 كجم)" value={formatNumber(batch.balance_big)} tone="palm" />
        <Tile label="الرصيد (1 كجم)" value={formatNumber(batch.balance_small)} tone="palm" />
        <Tile label="قيمة المخزون الحالي" value={formatMoney(batch.stock_value_egp)} tone="gold" />
      </div>

      <div>
        <h4 className="mb-2 text-sm font-bold text-palm-900">السجل الكامل لحركات الدفعة</h4>
        {q.isPending ? (
          <Skeleton className="h-40" />
        ) : q.isError && !q.data ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : (
          <div className="overflow-hidden rounded-lg border border-sage-200 bg-white">
            <DataTable columns={columns} rows={rows} emptyState={<EmptyState title="لا توجد حركات" />} />
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- الصفحة
export default function InventoryPage() {
  const [search, setSearch] = useState('');
  const [variety, setVariety] = useState('');
  const [supplier, setSupplier] = useState('');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [page, setPage] = useState(1);
  const [trace, setTrace] = useState<Batch | null>(null);

  const debouncedSearch = useDebounce(search.trim());
  const varieties = useVarietyOptions(false);
  const suppliers = useSupplierOptions(false);

  // نفس الفلاتر للجدول وللملخص اللي فوقه
  const filters = { search: debouncedSearch, variety, supplier, available: onlyAvailable ? 'true' : '' };
  const query = useBatchesQuery({ ...filters, ordering: '-receipt_date', page, page_size: PAGE_SIZE });
  const summary = useBatchesSummaryQuery(filters);

  const resetPage = () => setPage(1);

  const columns: Column<Batch>[] = [
    {
      key: 'code',
      header: 'رمز الدفعة',
      render: (b) => (
        <span className="font-mono text-xs font-semibold text-palm-800" dir="ltr">
          {b.code}
        </span>
      ),
    },
    { key: 'variety', header: 'الصنف', render: (b) => <span className="font-medium">{b.variety_name}</span> },
    { key: 'supplier', header: 'المورّد', render: (b) => b.supplier_name },
    { key: 'date', header: 'تاريخ الاستلام', render: (b) => <span className="text-xs text-sage-600">{formatDate(b.receipt_date)}</span> },
    { key: 'received', header: 'الوارد (3.5 كجم)', render: (b) => <span className="tabular-nums">{formatNumber(b.received_big)}</span> },
    {
      key: 'converted',
      header: 'التحويل',
      render: (b) =>
        b.converted_big ? (
          <span className="text-xs tabular-nums text-sage-700">
            فُتح {formatNumber(b.converted_big)} ← {formatNumber(b.converted_small)}
          </span>
        ) : (
          <span className="text-sage-400">—</span>
        ),
    },
    {
      key: 'issued',
      header: 'الصادر',
      render: (b) =>
        b.issued_big || b.issued_small ? (
          <span className="text-xs tabular-nums text-sage-700">
            3.5: {formatNumber(b.issued_big)} · 1: {formatNumber(b.issued_small)}
          </span>
        ) : (
          <span className="text-sage-400">—</span>
        ),
    },
    { key: 'balBig', header: 'الرصيد (3.5 كجم)', render: (b) => <Balance value={b.balance_big} /> },
    { key: 'balSmall', header: 'الرصيد (1 كجم)', render: (b) => <Balance value={b.balance_small} /> },
    { key: 'value', header: 'قيمة المخزون', render: (b) => <span className="tabular-nums">{formatMoney(b.stock_value_egp)}</span> },
    {
      key: 'actions',
      header: '',
      align: 'left',
      render: (b) => (
        <button
          onClick={(e) => {
            e.stopPropagation();
            setTrace(b);
          }}
          className="rounded-md p-1.5 text-sage-500 hover:bg-sage-100 hover:text-palm-700"
          title="متابعة الدفعة"
          aria-label="متابعة الدفعة"
        >
          <Eye className="h-4 w-4" />
        </button>
      ),
    },
  ];

  const s = summary.data;

  return (
    <div>
      <PageHeader
        title="رصيد المخزن والدفعات"
        description="كل دفعة ليها رصيدين منفصلين: كراتين 3.5 كجم وكراتين 1 كجم. اضغط على الدفعة لمتابعة حركاتها من الاستلام لحد الصادر"
        filters={
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="min-w-[200px] flex-1">
              <TextInput
                icon={<Search className="h-4 w-4" />}
                placeholder="بحث برمز الدفعة أو الصنف أو المورّد…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  resetPage();
                }}
              />
            </div>
            <Select
              value={variety}
              onChange={(e) => {
                setVariety(e.target.value);
                resetPage();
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
                resetPage();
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
            <Checkbox
              label="المتاح فقط"
              checked={onlyAvailable}
              onChange={(v) => {
                setOnlyAvailable(v);
                resetPage();
              }}
            />
          </div>
        }
      />

      {/* ملخص الدفعات المعروضة (بيتأثر بالفلاتر) */}
      <div className="mb-4 grid grid-cols-2 gap-4 rounded-xl bg-palm-800 px-5 py-4 text-cream-50 sm:grid-cols-4">
        {summary.isPending ? (
          Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-10 !bg-palm-700/60" />)
        ) : s ? (
          <>
            <div>
              <p className="text-xs text-palm-200">عدد الدفعات</p>
              <p className="mt-0.5 text-xl font-bold tabular-nums">{formatNumber(s.batches_count)}</p>
            </div>
            <div>
              <p className="text-xs text-palm-200">إجمالي كراتين 3.5 كجم</p>
              <p className="mt-0.5 text-xl font-bold tabular-nums text-gold-300">{formatNumber(s.total_big_cartons)}</p>
            </div>
            <div>
              <p className="text-xs text-palm-200">إجمالي كراتين 1 كجم</p>
              <p className="mt-0.5 text-xl font-bold tabular-nums text-gold-300">{formatNumber(s.total_small_cartons)}</p>
            </div>
            <div>
              <p className="text-xs text-palm-200">قيمة المخزون</p>
              <p className="mt-0.5 text-xl font-bold tabular-nums">{formatMoney(num(s.value_egp))}</p>
            </div>
          </>
        ) : (
          <p className="col-span-full text-sm text-palm-200">تعذّر تحميل الملخص</p>
        )}
      </div>

      <ServerTable
        query={query}
        columns={columns}
        page={page}
        onPageChange={setPage}
        pageSize={PAGE_SIZE}
        onRowClick={(b) => setTrace(b)}
        emptyIcon={<Warehouse className="h-7 w-7" />}
        emptyTitle="لا توجد دفعات مطابقة"
        emptyDescription="جرّب تغيير الفلتر، أو سجّل شحنة جديدة من صفحة الوارد"
      />

      <Drawer
        open={!!trace}
        onClose={() => setTrace(null)}
        title={trace ? `متابعة الدفعة ${trace.code}` : ''}
        subtitle={trace ? `${trace.variety_name} — ${trace.supplier_name}` : undefined}
      >
        {trace && <BatchTrace batch={trace} />}
      </Drawer>
    </div>
  );
}