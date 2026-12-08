import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  BookText,
  FileText,
  Phone,
  Plus,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { useCustomerAccountQuery } from '@/api/hooks';
import { toApiError } from '@/api/errors';
import { Card, SectionHeader } from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';
import DataTable, { type Column } from '@/components/ui/DataTable';
import EmptyState from '@/components/ui/EmptyState';
import ErrorState from '@/components/ui/ErrorState';
import Skeleton from '@/components/ui/Skeleton';
import StatCard from '@/components/ui/StatCard';
import { INVOICE_STATUS_LABEL, formatDate, formatMoney, formatNumber, num } from '@/lib/format';
import type { CustomerAccount } from '@/types';

type Invoice = CustomerAccount['invoices'][number];
type PaymentRow = CustomerAccount['payments'][number];
type LedgerRow = CustomerAccount['ledger'][number];

const INVOICE_TONE = { unpaid: 'red', partial: 'gold', paid: 'palm' } as const;

function BackLink() {
  return (
    <Link to="/customers" className="inline-flex items-center gap-1.5 text-sm font-medium text-palm-600 hover:text-palm-800">
      <ArrowRight className="h-4 w-4" /> رجوع إلى العملاء
    </Link>
  );
}

const Money = ({ value }: { value: string | number }) => (
  <span className="tabular-nums">{formatMoney(value)}</span>
);

const invoiceColumns: Column<Invoice>[] = [
  {
    key: 'ref',
    header: 'المرجع',
    render: (r) => (
      <span className="font-mono text-xs font-semibold text-palm-800" dir="ltr">
        {r.reference}
      </span>
    ),
  },
  { key: 'date', header: 'التاريخ', render: (r) => <span className="text-xs text-sage-600">{formatDate(r.date)}</span> },
  { key: 'big', header: 'كراتين 3.5 كجم', render: (r) => <span className="tabular-nums">{formatNumber(r.total_big_cartons)}</span> },
  { key: 'small', header: 'كراتين 1 كجم', render: (r) => <span className="tabular-nums">{formatNumber(r.total_small_cartons)}</span> },
  { key: 'total', header: 'الإجمالي', render: (r) => <Money value={r.total_egp} /> },
  { key: 'paid', header: 'المدفوع', render: (r) => <Money value={r.paid_egp} /> },
  {
    key: 'remaining',
    header: 'المتبقي',
    render: (r) => (
      <span className={`font-semibold tabular-nums ${num(r.remaining_egp) > 0 ? 'text-red-600' : 'text-palm-700'}`}>
        {formatMoney(r.remaining_egp)}
      </span>
    ),
  },
  {
    key: 'status',
    header: 'الحالة',
    render: (r) => (
      <Badge tone={INVOICE_TONE[r.status]} size="sm">
        {INVOICE_STATUS_LABEL[r.status]}
      </Badge>
    ),
  },
];

const paymentColumns: Column<PaymentRow>[] = [
  { key: 'date', header: 'التاريخ', render: (r) => <span className="text-xs text-sage-600">{formatDate(r.date)}</span> },
  {
    key: 'amount',
    header: 'المبلغ',
    render: (r) => <span className="font-semibold tabular-nums text-palm-800">{formatMoney(r.amount)}</span>,
  },
  { key: 'method', header: 'الطريقة', render: (r) => r.method_display },
  {
    key: 'invoices',
    header: 'موزّع على',
    render: (r) =>
      r.allocations.length ? (
        <span className="font-mono text-xs" dir="ltr">
          {r.allocations.map((a) => a.reference).join('، ')}
        </span>
      ) : (
        <span className="text-sage-400">—</span>
      ),
  },
  { key: 'allocated', header: 'الموزّع', render: (r) => <Money value={r.allocated} /> },
  {
    key: 'unallocated',
    header: 'تحصيل عام',
    render: (r) => (num(r.unallocated) > 0 ? <Money value={r.unallocated} /> : <span className="text-sage-400">—</span>),
  },
  { key: 'notes', header: 'ملاحظات', render: (r) => <span className="text-xs text-sage-600">{r.notes || '—'}</span> },
  { key: 'by', header: 'سجّله', render: (r) => <span className="text-xs text-sage-600">{r.created_by_name}</span> },
];

const ledgerColumns: Column<LedgerRow>[] = [
  { key: 'date', header: 'التاريخ', render: (r) => <span className="text-xs text-sage-600">{formatDate(r.date)}</span> },
  {
    key: 'type',
    header: 'النوع',
    render: (r) => (
      <Badge tone={r.type === 'issue' ? 'gold' : 'palm'} size="sm">
        {r.type_display}
      </Badge>
    ),
  },
  {
    key: 'ref',
    header: 'المرجع',
    render: (r) =>
      r.reference ? (
        <span className="font-mono text-xs" dir="ltr">
          {r.reference}
        </span>
      ) : (
        <span className="text-sage-400">—</span>
      ),
  },
  { key: 'desc', header: 'البيان', render: (r) => <span className="text-xs text-sage-700">{r.description}</span> },
  {
    key: 'debit',
    header: 'مدين (عليه)',
    render: (r) => (num(r.debit) ? <Money value={r.debit} /> : <span className="text-sage-400">—</span>),
  },
  {
    key: 'credit',
    header: 'دائن (له)',
    render: (r) => (num(r.credit) ? <Money value={r.credit} /> : <span className="text-sage-400">—</span>),
  },
  {
    key: 'balance',
    header: 'الرصيد',
    render: (r) => (
      <span className={`font-semibold tabular-nums ${num(r.balance) > 0 ? 'text-red-600' : 'text-palm-700'}`}>
        {formatMoney(r.balance)}
      </span>
    ),
  },
];

export default function CustomerDetailPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const { data, isPending, isError, error, refetch } = useCustomerAccountQuery(id);

  if (!id || (isError && toApiError(error).status === 404)) {
    return (
      <div className="space-y-5">
        <BackLink />
        <Card>
          <EmptyState icon={<Users className="h-7 w-7" />} title="العميل غير موجود" />
        </Card>
      </div>
    );
  }

  if (isPending) {
    return (
      <div className="space-y-5">
        <BackLink />
        <Skeleton className="h-32" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="space-y-5">
        <BackLink />
        <Card>
          <ErrorState error={error} onRetry={() => refetch()} />
        </Card>
      </div>
    );
  }

  const { customer, summary: s, invoices, payments, ledger } = data;
  const remaining = num(s.remaining_egp);

  return (
    <div className="space-y-5">
      <BackLink />

      <Card className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gold-100 text-gold-700">
              <Users className="h-7 w-7" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold text-palm-900">{customer.name}</h2>
                <Badge tone={customer.is_active ? 'palm' : 'gray'} size="sm">
                  {customer.is_active ? 'نشط' : 'غير نشط'}
                </Badge>
              </div>
              {customer.phone && (
                <p className="mt-1 flex items-center gap-1.5 text-sm text-sage-500">
                  <Phone className="h-3.5 w-3.5" />
                  <span dir="ltr">{customer.phone}</span>
                </p>
              )}
            </div>
          </div>
          {/* صفحة التحصيلات بتتبني في المرحلة 4 وهتقرا العميل من الرابط */}
          <Link to={`/payments?customer=${customer.id}`} className="btn-primary">
            <Plus className="h-4 w-4" />
            تسجيل تحصيل
          </Link>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="إجمالي المبيعات"
          icon={TrendingUp}
          items={[{ value: num(s.total_sales_egp), format: (n) => formatMoney(n) }]}
          sub={`${formatNumber(s.sales_count)} عملية بيع`}
        />
        <StatCard
          label="المحصّل"
          icon={Wallet}
          delay={60}
          items={[{ value: num(s.total_collected_egp), format: (n) => formatMoney(n) }]}
          sub={`${formatNumber(s.payments_count)} عملية تحصيل`}
        />
        <StatCard
          label="المتبقي على العميل"
          icon={AlertTriangle}
          tone={remaining > 0 ? 'red' : 'palm'}
          delay={120}
          items={[{ value: remaining, format: (n) => formatMoney(n) }]}
        />
        <StatCard
          label="تحصيلات عامة"
          icon={Banknote}
          tone="gold"
          delay={180}
          items={[{ value: num(s.general_payments_egp), format: (n) => formatMoney(n) }]}
          sub="مبالغ مش مربوطة بفاتورة معينة"
        />
      </div>

      <Card className="p-5">
        <SectionHeader title="فواتير البيع" subtitle="كل عمليات الصادر لهذا العميل" icon={<FileText className="h-5 w-5" />} />
        <div className="mt-4">
          <DataTable
            columns={invoiceColumns}
            rows={invoices}
            emptyState={<EmptyState title="لا توجد فواتير" description="لم يتم البيع لهذا العميل بعد" />}
          />
        </div>
      </Card>

      <Card className="p-5">
        <SectionHeader title="التحصيلات" subtitle="المبالغ المستلمة من العميل" icon={<Wallet className="h-5 w-5" />} />
        <div className="mt-4">
          <DataTable
            columns={paymentColumns}
            rows={payments}
            emptyState={<EmptyState title="لا توجد تحصيلات" description="لم يتم تحصيل أي مبلغ من هذا العميل بعد" />}
          />
        </div>
      </Card>

      <Card className="p-5">
        <SectionHeader title="كشف الحساب" subtitle="الحركات بالترتيب مع الرصيد الجاري" icon={<BookText className="h-5 w-5" />} />
        <div className="mt-4">
          <DataTable
            columns={ledgerColumns}
            rows={ledger}
            emptyState={<EmptyState title="لا توجد حركات" />}
          />
        </div>
      </Card>
    </div>
  );
}