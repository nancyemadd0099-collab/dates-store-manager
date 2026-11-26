import { useMemo, useState } from "react";
import {
  Boxes,
  ArrowDownToLine,
  ArrowUpFromLine,
  AlertTriangle,
  Trees,
  Truck,
  Layers,
  TrendingUp,
  TrendingDown,
  Info,
  ArrowLeft,
  History,
} from "lucide-react";
import { useStore } from "@/store/StoreContext";
import { useAuth } from "@/store/AuthContext";
import { Card, SectionHeader } from "@/components/ui/Card";
import Badge from "@/components/ui/Badge";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { AreaLineChart, DonutChart } from "@/components/ui/Charts";
import {
  buildTimeSeries,
  computeVarietyBalances,
  formatDateShort,
  formatKg,
  MOVEMENT_TYPE_LABEL,
  supplierName,
  totalsForRange,
  userName,
  varietyName,
} from "@/lib/inventory";
import { Select } from "@/components/ui/Field";

interface DashboardPageProps {
  onNavigate: (id: string, param?: string) => void;
}

const RANGE_PRESETS = [
  { value: "30", label: "آخر 30 يومًا" },
  { value: "90", label: "آخر 90 يومًا" },
  { value: "365", label: "آخر سنة" },
];

export default function DashboardPage({ onNavigate }: DashboardPageProps) {
  const store = useStore();
  const { user } = useAuth();
  const [rangeDays, setRangeDays] = useState("90");

  const range = useMemo(() => {
    const to = new Date("2026-10-25");
    const from = new Date(to);
    from.setDate(from.getDate() - Number(rangeDays));
    return {
      from: from.toISOString().slice(0, 10),
      to: to.toISOString().slice(0, 10),
    };
  }, [rangeDays]);

  const balances = useMemo(
    () => computeVarietyBalances(store.movements),
    [store.movements],
  );
  const totalBalance = useMemo(
    () => Array.from(balances.values()).reduce((s, v) => s + v, 0),
    [balances],
  );

  const totals = useMemo(
    () => totalsForRange(store.movements, range),
    [store.movements, range],
  );
  const timeSeries = useMemo(
    () => buildTimeSeries(store.movements, range),
    [store.movements, range],
  );

  const activeVarieties = store.varieties.filter((v) => v.active).length;
  const activeSuppliers = store.suppliers.filter((s) => s.active).length;
  const activeBatches = store.batches.length;

  const lowStock = useMemo(() => {
    return store.varieties
      .filter((v) => v.active && v.minStockThreshold)
      .map((v) => ({ variety: v, balance: balances.get(v.id) ?? 0 }))
      .filter((x) => x.balance < (x.variety.minStockThreshold ?? 0))
      .sort((a, b) => a.balance - b.balance);
  }, [store.varieties, balances]);

  const pending = useMemo(() => {
    const drafts = [
      ...store.receipts
        .filter((r) => r.status === "draft")
        .map((r) => ({ ref: r.reference, kind: "وارد", date: r.date })),
      ...store.issues
        .filter((i) => i.status === "draft")
        .map((i) => ({ ref: i.reference, kind: "صادر", date: i.date })),
      ...store.losses
        .filter((l) => l.status === "draft")
        .map((l) => ({ ref: l.reference, kind: "فاقد", date: l.date })),
    ];
    return drafts;
  }, [store.receipts, store.issues, store.losses]);

  const recentMovements = useMemo(
    () => store.movements.filter((m) => m.status === "confirmed").slice(0, 6),
    [store.movements],
  );

  // Donut distribution
  const distribution = useMemo(() => {
    const palette = [
      "#2d502e",
      "#386438",
      "#4a7d49",
      "#c08f2d",
      "#d4a73f",
      "#a47224",
      "#758b72",
    ];
    return store.varieties
      .map((v, i) => ({
        label: v.name,
        value: Math.max(balances.get(v.id) ?? 0, 0),
        color: palette[i % palette.length],
      }))
      .filter((d) => d.value > 0)
      .sort((a, b) => b.value - a.value)
      .slice(0, 7);
  }, [store.varieties, balances]);

  const stats = [
    {
      key: "balance",
      label: "إجمالي الرصيد الحالي",
      value: formatKg(totalBalance),
      unit: "كجم",
      icon: Boxes,
      tone: "palm",
      sub: "كل الأصناف",
    },
    {
      key: "in",
      label: "إجمالي الوارد",
      value: formatKg(totals.incoming),
      unit: "كجم",
      icon: ArrowDownToLine,
      tone: "palm",
      sub: `خلال ${rangeDays} يوم`,
    },
    {
      key: "out",
      label: "إجمالي الصادر",
      value: formatKg(totals.outgoing),
      unit: "كجم",
      icon: ArrowUpFromLine,
      tone: "gold",
      sub: `خلال ${rangeDays} يوم`,
    },
    {
      key: "loss",
      label: "إجمالي الفاقد",
      value: formatKg(totals.loss),
      unit: "كجم",
      icon: AlertTriangle,
      tone: "red",
      sub: `خلال ${rangeDays} يوم`,
    },
  ];

  const secondaryStats = [
    {
      label: "أصناف البلح",
      value: activeVarieties,
      icon: Trees,
      to: "varieties",
    },
    { label: "الموردون", value: activeSuppliers, icon: Truck, to: "suppliers" },
    {
      label: "الدفعات بالمخزن",
      value: activeBatches,
      icon: Layers,
      to: "inventory",
    },
  ];

  // **********************************************************

  return (
    <div className="space-y-6">
      {/* Welcome */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-palm-900">
            مرحبًا، {user?.displayName}
          </h2>
          <p className="mt-1 text-sm text-sage-600">
            نظرة عامة على مخزون التمور وحركات المخزن — بيانات نموذجية لأغراض
            العرض.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select
            value={rangeDays}
            onChange={(e) => setRangeDays(e.target.value)}
            className="w-40"
          >
            {RANGE_PRESETS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {/* Primary stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((s) => {
          const Icon = s.icon;
          const toneCls =
            s.tone === "palm"
              ? "bg-palm-100 text-palm-700"
              : s.tone === "gold"
                ? "bg-gold-100 text-gold-700"
                : "bg-red-100 text-red-600";
          return (
            <Card key={s.key} hover className="p-5">
              <div className="flex items-start justify-between">
                <div>
                  {/* اجمالي الرصيد الحالى ، ...... */}
                  <p className="text-sm text-sage-600">{s.label}</p> 
                  <p className="mt-2 text-2xl font-bold text-palm-900 tabular-nums">
                    {s.value} {/* الرقم  */}
                    <span className="mr-1 text-sm font-medium text-sage-500">
                      {s.unit} {/* الوحدة  */}
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-sage-500">{s.sub}</p>
                </div>
                {/* icons */}
                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-xl ${toneCls}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Secondary stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {secondaryStats.map((s) => {
          const Icon = s.icon;
          return (
            <button
              key={s.label}
              onClick={() => onNavigate(s.to)}
              className="card card-hover p-4 text-right"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sage-100 text-palm-700">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm text-sage-600">{s.label}</p>
                    <p className="text-xl font-bold text-palm-900 tabular-nums">
                      {s.value}
                    </p>
                  </div>
                </div>
                <ArrowLeft className="h-4 w-4 text-sage-400" />
              </div>
            </button>
          );
        })}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <SectionHeader
            title="الوارد مقابل الصادر"
            subtitle={`الحركة خلال ${rangeDays} يومًا`}
            icon={<TrendingUp className="h-5 w-5" />}
          />
          <div className="mt-5">
            <AreaLineChart data={timeSeries} />
          </div>
        </Card>

        <Card className="p-5">
          <SectionHeader
            title="توزيع الرصيد"
            subtitle="حسب صنف البلح"
            icon={<Boxes className="h-5 w-5" />}
          />
          <div className="mt-5">
            {distribution.length > 0 ? (
              <DonutChart data={distribution} />
            ) : (
              <p className="py-8 text-center text-sm text-sage-500">
                لا يوجد رصيد متاح
              </p>
            )}
          </div>
        </Card>
      </div>

      {/* Alerts row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Low stock */}
        <Card className="p-5">
          <SectionHeader
            title="تنبيهات نقص المخزون"
            subtitle="أصناف أقل من الحد الأدنى المحدد"
            icon={<AlertTriangle className="h-5 w-5" />}
            action={
              <Badge tone={lowStock.length ? "red" : "gray"}>
                {lowStock.length} صنف
              </Badge>
            }
          />
          <div className="mt-4 space-y-2">
            {lowStock.length === 0 ? (
              <p className="py-6 text-center text-sm text-sage-500">
                جميع الأصناف ضمن الحدود الآمنة
              </p>
            ) : (
              lowStock.slice(0, 5).map((x) => (
                <div
                  key={x.variety.id}
                  className="flex items-center justify-between rounded-lg border border-red-100 bg-red-50/50 px-3.5 py-2.5"
                >
                  <div>
                    <p className="text-sm font-semibold text-palm-900">
                      {x.variety.name}
                    </p>
                    <p className="text-xs text-sage-500">
                      الحد الأدنى: {formatKg(x.variety.minStockThreshold ?? 0)}{" "}
                      كجم
                    </p>
                  </div>
                  <div className="text-left">
                    <p className="text-sm font-bold text-red-600 tabular-nums">
                      {formatKg(x.balance)} كجم
                    </p>
                    <p className="text-[11px] text-sage-500">الرصيد الحالي</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>

        {/* Pending transactions */}
        <Card className="p-5">
          <SectionHeader
            title="حركات بانتظار الاعتماد"
            subtitle="مسودات تحتاج مراجعة وتأكيد"
            icon={<Info className="h-5 w-5" />}
            action={
              <Badge tone={pending.length ? "gold" : "gray"}>
                {pending.length} حركة
              </Badge>
            }
          />
          <div className="mt-4 space-y-2">
            {pending.length === 0 ? (
              <p className="py-6 text-center text-sm text-sage-500">
                لا توجد حركات معلّقة
              </p>
            ) : (
              pending.map((p) => (
                <div
                  key={p.ref}
                  className="flex items-center justify-between rounded-lg border border-gold-100 bg-gold-50/40 px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-2.5">
                    <Badge tone="gold" size="sm">
                      {p.kind}
                    </Badge>
                    <span className="font-mono text-sm text-palm-900" dir="ltr">
                      {p.ref}
                    </span>
                  </div>
                  <span className="text-xs text-sage-500">
                    {formatDateShort(p.date)}
                  </span>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* Recent movements */}
      <Card className="p-5">
        <SectionHeader
          title="آخر الحركات المسجلة"
          subtitle="أحدث العمليات المؤكدة على المخزون"
          icon={<History className="h-5 w-5" />}
          action={
            <button
              onClick={() => onNavigate("movements")}
              className="text-sm font-medium text-palm-600 hover:text-palm-800 hover:underline"
            >
              عرض الكل
            </button>
          }
        />
        <div className="mt-4 overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>المرجع</th>
                <th>النوع</th>
                <th>الصنف</th>
                <th>الدفعة</th>
                <th>وارد</th>
                <th>صادر</th>
                <th>فاقد/تسوية</th>
                <th>المستخدم</th>
                <th>التاريخ</th>
              </tr>
            </thead>
            <tbody>
              {recentMovements.map((m) => (
                <tr key={m.id}>
                  <td className="font-mono text-xs" dir="ltr">
                    {m.reference}
                  </td>
                  <td>
                    <Badge
                      tone={
                        m.type === "receipt"
                          ? "palm"
                          : m.type === "issue"
                            ? "gold"
                            : m.type === "loss"
                              ? "red"
                              : "olive"
                      }
                      size="sm"
                    >
                      {MOVEMENT_TYPE_LABEL[m.type]}
                    </Badge>
                  </td>
                  <td>{varietyName(m.varietyId)}</td>
                  <td className="font-mono text-xs" dir="ltr">
                    {m.batchCode ?? "—"}
                  </td>
                  <td className="tabular-nums text-palm-700">
                    {m.incomingKg ? formatKg(m.incomingKg) : "—"}
                  </td>
                  <td className="tabular-nums text-gold-700">
                    {m.outgoingKg ? formatKg(m.outgoingKg) : "—"}
                  </td>
                  <td className="tabular-nums text-red-600">
                    {m.lossAdjustmentKg ? formatKg(m.lossAdjustmentKg) : "—"}
                  </td>
                  <td className="text-xs">{userName(m.recordedById)}</td>
                  <td className="text-xs text-sage-500">
                    {formatDateShort(m.date)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
