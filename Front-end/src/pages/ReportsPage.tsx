import { useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Boxes,
  ClipboardList,
  FileDown,
  FileText,
  Printer,
  History,
  Layers,
  PackageMinus,
  PackagePlus,
  Repeat,
  TrendingUp,
  Truck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useReportQuery, useReportSummaryQuery, useReportsListQuery, useSettingsQuery } from '@/api/hooks';
import { useCustomerOptions, useSupplierOptions, useVarietyOptions } from '@/api/pickers';
import { handleMutationError, reportsApi } from '@/api/resources';
import PageHeader from '@/components/ui/PageHeader';
import Button from '@/components/ui/Button';
import { Card, SectionHeader } from '@/components/ui/Card';
import EmptyState from '@/components/ui/EmptyState';
import ErrorState from '@/components/ui/ErrorState';
import Skeleton from '@/components/ui/Skeleton';
import StatCard from '@/components/ui/StatCard';
import ReportTable from '@/components/reports/ReportTable';
import { Checkbox, Field, Select, TextInput } from '@/components/ui/Field';
import { toast } from '@/components/ui/Toast';
import { mediaPath } from '@/lib/media';
import BrandImage from '@/components/ui/BrandImage';
import { BRAND } from '@/config/brand';
import { formatDate, formatMoney, formatNumber, num, todayISO } from '@/lib/format';

const ICONS: Record<string, LucideIcon> = {
  'stock-by-variety': Boxes,
  'stock-by-batch': Layers,
  receipts: PackagePlus,
  issues: PackageMinus,
  conversions: Repeat,
  'supplier-deliveries': Truck,
  'customer-balances': Users,
  movements: History,
  'movement-statement': ClipboardList,
  'profit-loss': TrendingUp,
};

const GROUPS: { value: string; label: string }[] = [
  { value: 'shipment', label: 'الشحنة' },
  { value: 'supplier', label: 'المورّد' },
  { value: 'customer', label: 'العميل' },
  { value: 'variety', label: 'الصنف' },
  { value: 'batch', label: 'الدفعة' },
  { value: 'month', label: 'الشهر' },
];

const SHOW_CUSTOMER = ['issues', 'profit-loss', 'customer-balances'];
const DATE_HINT: Record<string, string> = {
  'stock-by-variety': 'الرصيد بيتحسب حتى تاريخ «إلى» بس',
  'stock-by-batch': 'الرصيد بيتحسب حتى تاريخ «إلى» بس',
  'customer-balances': 'الأرصدة لحد النهاردة، ومش مرتبطة بالفترة',
};

export default function ReportsPage() {
  const [key, setKey] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [variety, setVariety] = useState('');
  const [supplier, setSupplier] = useState('');
  const [customer, setCustomer] = useState('');
  const [groupBy, setGroupBy] = useState('shipment');
  const [includeEmpty, setIncludeEmpty] = useState(false);
  const [exporting, setExporting] = useState(false);

  const settingsQ = useSettingsQuery();
  const facilityName = settingsQ.data?.facility_name || BRAND.name;
  const logo = mediaPath(settingsQ.data?.logo);
  const listQ = useReportsListQuery();
  const varieties = useVarietyOptions(false);
  const suppliers = useSupplierOptions(false);
  const customers = useCustomerOptions(false);

  const reports = listQ.data ?? [];
  const activeKey = key || reports[0]?.key || '';
  const active = reports.find((r) => r.key === activeKey);
  const datesInvalid = !!from && !!to && from > to;

  const baseParams = { date_from: from, date_to: to, variety, supplier };
  const params = {
    ...baseParams,
    customer: SHOW_CUSTOMER.includes(activeKey) ? customer : '',
    group_by: activeKey === 'profit-loss' ? groupBy : '',
    include_empty: activeKey === 'stock-by-batch' && includeEmpty ? 'true' : '',
  };

  const reportQ = useReportQuery(datesInvalid ? '' : activeKey, params);
  const summaryQ = useReportSummaryQuery(baseParams, !datesInvalid);

  // لو بنبدّل تقرير: ما نعرضش جدول التقرير القديم تحت عنوان الجديد
  const data = reportQ.data;
  const switching = reportQ.isPlaceholderData && data?.key !== activeKey;

  async function exportCsv() {
    setExporting(true);
    try {
      const blob = await reportsApi.exportCsv(activeKey, params);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${activeKey}-${todayISO()}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast('success', 'تم تصدير التقرير', 'الملف بيفتح في Excel');
    } catch (err) {
      handleMutationError(err, 'تعذّر تصدير الملف');
    } finally {
      setExporting(false);
    }
  }

  const s = summaryQ.data;

  return (
    <div className="space-y-6 print:space-y-0">
      {/* ترويسة الطباعة: بتظهر في الورق بس */}
      <div className="print-header hidden print:block">
        <div className="print-header-row">
          <div className="print-brand">
            <BrandImage uploaded={logo} className="print-logo" />
            <div>
              <div className="print-facility">{facilityName}</div>
              <div className="print-sub">{BRAND.tagline}</div>
            </div>
          </div>
          <div className="print-meta">
            <div>تاريخ الطباعة: {formatDate(todayISO())}</div>
          </div>
        </div>
        <h1 className="print-title">{data?.title ?? active?.title ?? 'التقرير'}</h1>
        {data && !switching && (
          <p className="print-period">
            الفترة: {formatDate(data.filters.date_from)} — {formatDate(data.filters.date_to)} · {formatNumber(data.rows.length)} صف
          </p>
        )}
      </div>

      <div className="space-y-6 print:hidden">
      <PageHeader
        title="التقارير"
        description="تقارير المخزون والمبيعات والأرباح. كل المبالغ بالجنيه المصري (ما عدا الوارد: بالريال وبالجنيه)"
        action={
          <>
            <Button
              variant="secondary"
              icon={<Printer className="h-4 w-4" />}
              onClick={() => window.print()}
              disabled={!data || datesInvalid || switching || data.rows.length === 0}
            >
              طباعة
            </Button>
            <Button
              variant="secondary"
              icon={<FileDown className="h-4 w-4" />}
              onClick={exportCsv}
              loading={exporting}
              disabled={!data || datesInvalid || switching}
            >
              تصدير CSV
            </Button>
          </>
        }
      />

      {/* اختيار التقرير */}
      {listQ.isPending ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {Array.from({ length: 10 }, (_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : listQ.isError ? (
        <Card>
          <ErrorState error={listQ.error} onRetry={() => listQ.refetch()} />
        </Card>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {reports.map((r) => {
            const Icon = ICONS[r.key] ?? FileText;
            const isActive = r.key === activeKey;
            return (
              <button
                key={r.key}
                onClick={() => setKey(r.key)}
                aria-pressed={isActive}
                className={`card card-hover p-3.5 text-right transition-all ${
                  isActive ? 'border-palm-400 bg-palm-50 ring-1 ring-palm-300' : ''
                }`}
              >
                <div
                  className={`mb-2 flex h-9 w-9 items-center justify-center rounded-lg ${
                    isActive ? 'bg-palm-700 text-cream-50' : 'bg-sage-100 text-palm-700'
                  }`}
                >
                  <Icon className="h-[18px] w-[18px]" />
                </div>
                <p className="text-sm font-semibold text-palm-900">{r.title}</p>
                <p className="mt-0.5 text-[11px] text-sage-500">{r.description}</p>
              </button>
            );
          })}
        </div>
      )}

      {/* الفلاتر */}
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="من تاريخ">
            <TextInput type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field label="إلى تاريخ" error={datesInvalid ? 'تاريخ البداية بعد تاريخ النهاية' : undefined}>
            <TextInput type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </Field>
          <Field label="الصنف">
            <Select value={variety} onChange={(e) => setVariety(e.target.value)}>
              <option value="">كل الأصناف</option>
              {(varieties.data ?? []).map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name_ar}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="المورّد">
            <Select value={supplier} onChange={(e) => setSupplier(e.target.value)}>
              <option value="">كل الموردين</option>
              {(suppliers.data ?? []).map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </Select>
          </Field>
          {SHOW_CUSTOMER.includes(activeKey) && (
            <Field label="العميل">
              <Select value={customer} onChange={(e) => setCustomer(e.target.value)}>
                <option value="">كل العملاء</option>
                {(customers.data ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {activeKey === 'profit-loss' && (
            <Field label="تجميع الأرباح حسب">
              <Select value={groupBy} onChange={(e) => setGroupBy(e.target.value)}>
                {GROUPS.map((g) => (
                  <option key={g.value} value={g.value}>
                    {g.label}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {activeKey === 'stock-by-batch' && (
            <div className="flex items-end pb-2.5">
              <Checkbox label="إظهار الدفعات الخالصة (رصيدها صفر)" checked={includeEmpty} onChange={setIncludeEmpty} />
            </div>
          )}
        </div>
        <p className="mt-3 text-xs text-sage-500">
          {DATE_HINT[activeKey] ?? 'لو سبت التواريخ فاضية، التقرير بيعرض آخر 90 يوم'}
        </p>
      </Card>

      {/* ملخص الفترة */}
      {!datesInvalid && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {summaryQ.isPending ? (
            Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-32" />)
          ) : s ? (
            <>
              <StatCard
                label="الوارد خلال الفترة"
                icon={ArrowDownToLine}
                items={[{ label: 'كراتين 3.5 كجم', value: s.received.big_cartons }]}
              />
              <StatCard
                label="الصادر خلال الفترة"
                icon={ArrowUpFromLine}
                tone="gold"
                delay={60}
                items={[
                  { label: 'كراتين 3.5 كجم', value: s.issued.big_cartons },
                  { label: 'كراتين 1 كجم', value: s.issued.small_cartons },
                ]}
              />
              <StatCard
                label="التحويل خلال الفترة"
                icon={Repeat}
                tone="blue"
                delay={120}
                items={[
                  { label: 'فُتحت (3.5 كجم)', value: s.converted.big_cartons },
                  { label: 'ناتجة (1 كجم)', value: s.converted.small_cartons },
                ]}
                sub={`تكلفة التحويل: ${formatMoney(num(s.converted.cost_egp))}`}
              />
              <StatCard
                label="الرصيد الختامي"
                icon={Boxes}
                delay={180}
                items={[
                  { label: 'كراتين 3.5 كجم', value: s.closing_stock.big_cartons },
                  { label: 'كراتين 1 كجم', value: s.closing_stock.small_cartons },
                ]}
                sub={`حتى ${formatDate(s.date_to)}`}
              />
            </>
          ) : null}
        </div>
      )}

      </div>

      {/* التقرير نفسه */}
      <Card className="p-5 print:border-0 print:p-0 print:shadow-none">
        <div className="print:hidden">
        <SectionHeader
          title={data?.title ?? active?.title ?? 'التقرير'}
          subtitle={
            data && !switching
              ? `الفترة: ${formatDate(data.filters.date_from)} — ${formatDate(data.filters.date_to)} · ${formatNumber(data.rows.length)} صف`
              : active?.description
          }
          icon={<FileText className="h-5 w-5" />}
        />
        </div>
        <div className="mt-4 print:mt-2">
          {datesInvalid ? (
            <EmptyState title="الفترة غير صحيحة" description="تاريخ البداية لازم يكون قبل تاريخ النهاية" />
          ) : reportQ.isPending || switching ? (
            <div className="space-y-3">
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} className="h-10" />
              ))}
            </div>
          ) : reportQ.isError && !data ? (
            <ErrorState error={reportQ.error} onRetry={() => reportQ.refetch()} />
          ) : data && data.rows.length === 0 ? (
            <EmptyState title="لا توجد بيانات" description="مفيش بيانات تطابق الفلاتر والفترة المحددة" />
          ) : data ? (
            <ReportTable data={data} dimmed={reportQ.isPlaceholderData} />
          ) : null}
        </div>
        <div className="print-footer hidden print:flex">
          <span>المسؤول: ........................</span>
          <span>التوقيع: ........................</span>
        </div>
      </Card>
    </div>
  );
}