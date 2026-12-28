import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowLeft,
  ArrowUpFromLine,
  Boxes,
  History,
  Layers,
  Repeat,
  Trees,
  TrendingUp,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';
import { useDashboardQuery } from '@/api/hooks';
import { useAuth } from '@/store/AuthContext';
import { Card, SectionHeader } from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';
import EmptyState from '@/components/ui/EmptyState';
import ErrorState from '@/components/ui/ErrorState';
import Skeleton from '@/components/ui/Skeleton';
import StatCard from '@/components/ui/StatCard';
import { AreaLineChart } from '@/components/ui/Charts';
import { Select } from '@/components/ui/Field';
import { formatDate, formatMoney, formatNumber, formatPercent, num } from '@/lib/format';
import type { DashboardData, MovementType } from '@/types';

const PERIODS = [
  { value: '30', label: 'آخر 30 يومًا' },
  { value: '90', label: 'آخر 90 يومًا' },
  { value: '365', label: 'آخر سنة' },
];

const MOVEMENT_TONE: Record<MovementType, 'palm' | 'gold' | 'blue'> = {
  receipt: 'palm',
  issue: 'gold',
  conversion: 'blue',
};

/** رقم بالإشارة: أخضر للزيادة وأحمر للنقص */
function Signed({ value }: { value: number }) {
  if (!value) return <span className="text-sage-400">—</span>;
  return (
    <span
      dir="ltr"
      className={`inline-block font-semibold tabular-nums ${value > 0 ? 'text-palm-700' : 'text-red-600'}`}
    >
      {value > 0 ? `+${formatNumber(value)}` : formatNumber(value)}
    </span>
  );
}

function Bar({ value, max, className, ready }: { value: number; max: number; className: string; ready: boolean }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-sage-100">
      <div
        className={`h-full rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none ${className}`}
        style={{ width: ready ? `${pct}%` : '0%' }}
      />
    </div>
  );
}

/** أرصدة كل صنف: كراتين 3.5 كجم (أخضر) وكراتين 1 كجم (دهبي)، وخط الحد الأدنى */
function StockByVariety({ rows }: { rows: DashboardData['stock_by_variety'] }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, []);

  if (rows.length === 0) {
    return <EmptyState icon={<Boxes className="h-7 w-7" />} title="لا يوجد رصيد حاليًا" />;
  }

  const max = Math.max(1, ...rows.flatMap((r) => [r.big_cartons, r.small_cartons, r.min_stock]));

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-sage-600">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-palm-600" /> كراتين 3.5 كجم
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-gold-500" /> كراتين 1 كجم
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-0.5 bg-red-500" /> الحد الأدنى
        </span>
      </div>
      <div className="space-y-4">
        {rows.map((r) => (
          <div key={r.variety} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-sm font-semibold text-palm-900">{r.name}</p>
              <p className="text-xs tabular-nums text-sage-600">
                3.5 كجم: <span className="font-semibold text-palm-800">{formatNumber(r.big_cartons)}</span>
                {' · '}1 كجم: <span className="font-semibold text-gold-700">{formatNumber(r.small_cartons)}</span>
              </p>
            </div>
            <div className="relative">
              <Bar value={r.big_cartons} max={max} className="bg-palm-600" ready={ready} />
              {r.min_stock > 0 && (
                <span
                  className="absolute -top-0.5 h-3.5 w-0.5 bg-red-500"
                  style={{ insetInlineStart: `${Math.min(100, (r.min_stock / max) * 100)}%` }}
                  title={`الحد الأدنى: ${r.min_stock}`}
                />
              )}
            </div>
            <Bar value={r.small_cartons} max={max} className="bg-gold-500" ready={ready} />
          </div>
        ))}
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-32" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Skeleton className="h-72 lg:col-span-2" />
        <Skeleton className="h-72" />
      </div>
      <Skeleton className="h-64" />
    </div>
  );
}

function DashboardBody({ data, fading }: { data: DashboardData; fading: boolean }) {
  const k = data.kpis;
  const p = data.profit;
  const net = num(p.net_profit);

  const series = useMemo(
    () => data.chart.map((d) => ({ date: d.date, incoming: d.received_big, outgoing: d.issued_big })),
    [data.chart],
  );

  const links = [
    { label: 'أصناف البلح', value: data.counts.varieties, to: '/varieties', icon: Trees },
    { label: 'الموردون', value: data.counts.suppliers, to: '/suppliers', icon: Truck },
    { label: 'العملاء', value: data.counts.customers, to: '/customers', icon: Users },
    { label: 'الدفعات بالمخزن', value: data.counts.batches_in_stock, to: '/inventory', icon: Layers },
  ];

  return (
    <div className={`space-y-6 transition-opacity ${fading ? 'opacity-60' : ''}`}>
      {/* كروت الأرقام */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          label="الرصيد الحالي"
          icon={Boxes}
          delay={0}
          items={[
            { label: 'كراتين 3.5 كجم', value: k.current_stock.big_cartons },
            { label: 'كراتين 1 كجم', value: k.current_stock.small_cartons },
          ]}
          sub={`${formatNumber(data.counts.batches_in_stock)} دفعة بالمخزن`}
        />
        <StatCard
          label="الوارد خلال الفترة"
          icon={ArrowDownToLine}
          delay={60}
          items={[{ label: 'كراتين 3.5 كجم', value: k.received.big_cartons }]}
          sub={`المشتريات: ${formatMoney(data.purchases.egp)}`}
        />
        <StatCard
          label="الصادر خلال الفترة"
          icon={ArrowUpFromLine}
          tone="gold"
          delay={120}
          items={[
            { label: 'كراتين 3.5 كجم', value: k.issued.big_cartons },
            { label: 'كراتين 1 كجم', value: k.issued.small_cartons },
          ]}
        />
        <StatCard
          label="التحويل خلال الفترة"
          icon={Repeat}
          tone="blue"
          delay={180}
          items={[
            { label: 'فُتحت (3.5 كجم)', value: k.converted.big_cartons },
            { label: 'ناتجة (1 كجم)', value: k.converted.small_cartons },
          ]}
        />
        <StatCard
          label="صافي الربح"
          icon={TrendingUp}
          tone={net >= 0 ? 'palm' : 'red'}
          delay={240}
          items={[{ value: net, format: (n) => formatMoney(n) }]}
          sub={`نسبة الربح: ${formatPercent(p.profit_percent)}`}
        />
        <StatCard
          label="قيمة المخزون"
          icon={Wallet}
          tone="gold"
          delay={300}
          items={[{ value: num(data.stock_value.egp), format: (n) => formatMoney(n) }]}
          sub="بتكلفة الشراء"
        />
      </div>

      {/* روابط سريعة */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {links.map((l) => {
          const Icon = l.icon;
          return (
            <Link key={l.to} to={l.to} className="card card-hover flex items-center justify-between gap-3 p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sage-100 text-palm-700">
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm text-sage-600">{l.label}</p>
                  <p className="text-xl font-bold tabular-nums text-palm-900">{formatNumber(l.value)}</p>
                </div>
              </div>
              <ArrowLeft className="h-4 w-4 text-sage-400" />
            </Link>
          );
        })}
      </div>

      {/* الرسم وتفصيل الربح */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <SectionHeader
            title="الوارد مقابل الصادر"
            subtitle={`كراتين 3.5 كجم · ${formatDate(data.period.date_from)} — ${formatDate(data.period.date_to)}`}
            icon={<TrendingUp className="h-5 w-5" />}
          />
          <div className="mt-5">
            <AreaLineChart data={series} />
          </div>
        </Card>

        <Card className="p-5">
          <SectionHeader title="تفصيل الربح" subtitle="بالجنيه المصري" icon={<Wallet className="h-5 w-5" />} />
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-sage-600">إجمالي البيع</dt>
              <dd className="font-semibold tabular-nums text-palm-900">{formatMoney(p.revenue)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-sage-600">تكلفة المباع</dt>
              <dd className="font-semibold tabular-nums text-red-600">− {formatMoney(p.cost_of_sold)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-sage-600">تكلفة التحويل</dt>
              <dd className="font-semibold tabular-nums text-red-600">− {formatMoney(p.conversion_cost)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-sage-600">تكلفة الثلاجة</dt>
              <dd className="font-semibold tabular-nums text-red-600">− {formatMoney(p.fridge_cost)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-sage-200 pt-3">
              <dt className="font-semibold text-palm-900">صافي الربح</dt>
              <dd className={`text-base font-bold tabular-nums ${net >= 0 ? 'text-palm-700' : 'text-red-600'}`}>
                {formatMoney(net)}
              </dd>
            </div>
          </dl>
          <p className="mt-4 text-xs leading-relaxed text-sage-500">
            صافي الربح = إجمالي البيع − تكلفة المباع − تكلفة التحويل.
          </p>
        </Card>
      </div>

      {/* أرصدة الأصناف وتنبيهات النقص */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <SectionHeader title="الرصيد حسب الصنف" subtitle="كراتين 3.5 كجم وكراتين 1 كجم" icon={<Boxes className="h-5 w-5" />} />
          <div className="mt-5">
            <StockByVariety rows={data.stock_by_variety} />
          </div>
        </Card>

        <Card className="p-5">
          <SectionHeader
            title="تنبيهات نقص المخزون"
            subtitle="رصيد كراتين 3.5 كجم عند الحد الأدنى أو أقل"
            icon={<AlertTriangle className="h-5 w-5" />}
            action={<Badge tone={data.low_stock.length ? 'red' : 'gray'}>{data.low_stock.length} صنف</Badge>}
          />
          <div className="mt-4 space-y-2">
            {data.low_stock.length === 0 ? (
              <p className="py-6 text-center text-sm text-sage-500">كل الأصناف فوق الحد الأدنى</p>
            ) : (
              data.low_stock.slice(0, 6).map((x) => (
                <div
                  key={x.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-red-100 bg-red-50/50 px-3.5 py-2.5"
                >
                  <div>
                    <p className="text-sm font-semibold text-palm-900">{x.name}</p>
                    <p className="text-xs text-sage-500">الحد الأدنى: {formatNumber(x.min_stock)} كرتونة</p>
                  </div>
                  <div className="text-left">
                    <p className="text-sm font-bold tabular-nums text-red-600">{formatNumber(x.balance_big)} كرتونة</p>
                    <p className="text-[11px] text-sage-500">النقص: {formatNumber(x.shortage)}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* آخر الحركات */}
      <Card className="p-5">
        <SectionHeader
          title="آخر الحركات"
          subtitle="أحدث العمليات على المخزن"
          icon={<History className="h-5 w-5" />}
          action={
            <Link to="/movements" className="text-sm font-medium text-palm-600 hover:text-palm-800 hover:underline">
              عرض الكل
            </Link>
          }
        />
        {data.recent_movements.length === 0 ? (
          <EmptyState title="لا توجد حركات بعد" description="هتظهر هنا أول ما يتسجّل وارد أو صادر أو تحويل" />
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>المرجع</th>
                  <th>النوع</th>
                  <th>الصنف</th>
                  <th>الدفعة</th>
                  <th>كراتين 3.5 كجم</th>
                  <th>كراتين 1 كجم</th>
                  <th>المستخدم</th>
                  <th>التاريخ</th>
                </tr>
              </thead>
              <tbody>
                {data.recent_movements.map((m) => (
                  <tr key={m.id}>
                    <td className="font-mono text-xs" dir="ltr">
                      {m.reference}
                    </td>
                    <td>
                      <Badge tone={MOVEMENT_TONE[m.movement_type]} size="sm">
                        {m.type_display}
                      </Badge>
                    </td>
                    <td>{m.variety_name}</td>
                    <td className="font-mono text-xs" dir="ltr">
                      {m.batch_code}
                    </td>
                    <td>
                      <Signed value={m.cartons_big} />
                    </td>
                    <td>
                      <Signed value={m.cartons_small} />
                    </td>
                    <td className="text-xs">{m.user_name}</td>
                    <td className="text-xs text-sage-500">{formatDate(m.date)}</td>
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

function greeting() {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return 'صباح الخير ☀️';
  if (h >= 12 && h < 18) return 'نهارك سعيد 🌴';
  return 'مساء الخير 🌙';
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [days, setDays] = useState('90');
  const { data, isPending, isError, error, refetch, isPlaceholderData } = useDashboardQuery(Number(days));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-palm-900">
              {greeting()}، <span className="text-gradient">{user?.name}</span>
          </h2>
          <p className="mt-1 text-sm text-sage-600">نظرة عامة على المخزون والأرباح خلال الفترة المحددة</p>
        </div>
        <Select value={days} onChange={(e) => setDays(e.target.value)} className="w-44" aria-label="الفترة">
          {PERIODS.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </Select>
      </div>

      {isPending ? (
        <DashboardSkeleton />
      ) : isError && !data ? (
        <Card>
          <ErrorState error={error} onRetry={() => refetch()} />
        </Card>
      ) : data ? (
        <DashboardBody data={data} fading={isPlaceholderData} />
      ) : null}
    </div>
  );
}