import { Link, useParams } from 'react-router-dom';
import { ArrowRight, Boxes, Mail, MapPin, PackagePlus, Phone, Truck, Wallet } from 'lucide-react';
import { useReceiptsQuery, useSupplierQuery } from '@/api/hooks';
import { toApiError } from '@/api/errors';
import { Card, SectionHeader } from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';
import DataTable, { type Column } from '@/components/ui/DataTable';
import EmptyState from '@/components/ui/EmptyState';
import ErrorState from '@/components/ui/ErrorState';
import Skeleton from '@/components/ui/Skeleton';
import StatCard from '@/components/ui/StatCard';
import { SUPPLIER_TYPE_LABEL, formatDate, formatMoney, formatNumber, num } from '@/lib/format';
import type { Receipt } from '@/types';

function BackLink() {
  return (
    <Link to="/suppliers" className="inline-flex items-center gap-1.5 text-sm font-medium text-palm-600 hover:text-palm-800">
      <ArrowRight className="h-4 w-4" /> رجوع إلى الموردين
    </Link>
  );
}

function InfoTile({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2.5 rounded-lg border border-sage-100 bg-cream-50 px-3.5 py-2.5 text-sm text-palm-900">
      <span className="text-palm-600">{icon}</span>
      <span className="min-w-0 break-words">{children}</span>
    </div>
  );
}

export default function SupplierDetailPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);

  const supplierQuery = useSupplierQuery(id);
  // كل شحنات المورّد (الحد الأقصى للصفحة 500)
  const receiptsQuery = useReceiptsQuery({ supplier: id, ordering: '-date', page_size: 500 });

  if (!id || (supplierQuery.isError && toApiError(supplierQuery.error).status === 404)) {
    return (
      <div className="space-y-5">
        <BackLink />
        <Card>
          <EmptyState icon={<Truck className="h-7 w-7" />} title="المورّد غير موجود" />
        </Card>
      </div>
    );
  }

  if (supplierQuery.isPending) {
    return (
      <div className="space-y-5">
        <BackLink />
        <Skeleton className="h-40" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (supplierQuery.isError || !supplierQuery.data) {
    return (
      <div className="space-y-5">
        <BackLink />
        <Card>
          <ErrorState error={supplierQuery.error} onRetry={() => supplierQuery.refetch()} />
        </Card>
      </div>
    );
  }

  const s = supplierQuery.data;
  const receipts = receiptsQuery.data?.results ?? [];
//   const totalCartons = receipts.reduce((sum, r) => sum + r.total_cartons, 0);
//   const totalSar = receipts.reduce((sum, r) => sum + num(r.total_cost_sar), 0);
//   const totalEgp = receipts.reduce((sum, r) => sum + num(r.total_cost_egp), 0);

const totalCartons = receipts.reduce(
  (sum: number, r: Receipt) => sum + r.total_cartons,
  0
);

const totalSar = receipts.reduce(
  (sum: number, r: Receipt) => sum + num(r.total_cost_sar),
  0
);

const totalEgp = receipts.reduce(
  (sum: number, r: Receipt) => sum + num(r.total_cost_egp),
  0
);
  const columns: Column<Receipt>[] = [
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
    {
      key: 'items',
      header: 'الأصناف',
      render: (r) => Array.from(new Set(r.items.map((i) => i.variety_name))).join('، ') || '—',
    },
    {
      key: 'cartons',
      header: 'الكراتين (3.5 كجم)',
      render: (r) => <span className="tabular-nums">{formatNumber(r.total_cartons)}</span>,
    },
    {
      key: 'sar',
      header: 'السعر بالريال',
      render: (r) => <span className="tabular-nums">{formatMoney(r.total_cost_sar, 'SAR')}</span>,
    },
    {
      key: 'rate',
      header: 'سعر الصرف',
      render: (r) => <span className="tabular-nums">{formatNumber(r.exchange_rate, 4)}</span>,
    },
    {
      key: 'egp',
      header: 'السعر بالجنيه',
      render: (r) => <span className="font-semibold tabular-nums text-palm-800">{formatMoney(r.total_cost_egp)}</span>,
    },
  ];

  return (
    <div className="space-y-5">
      <BackLink />

      <Card className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-olive-100 text-olive-700">
              <Truck className="h-7 w-7" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold text-palm-900">{s.name}</h2>
                <Badge tone="olive" size="sm">
                  {SUPPLIER_TYPE_LABEL[s.supplier_type]}
                </Badge>
                <Badge tone={s.is_active ? 'palm' : 'gray'} size="sm">
                  {s.is_active ? 'نشط' : 'غير نشط'}
                </Badge>
              </div>
              <p className="mt-1 text-sm text-sage-500">المسؤول: {s.contact_person}</p>
            </div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <InfoTile icon={<Phone className="h-4 w-4" />}>
            <span className="font-mono" dir="ltr">
              {s.phone}
            </span>
          </InfoTile>
          {s.email && (
            <InfoTile icon={<Mail className="h-4 w-4" />}>
              <span dir="ltr">{s.email}</span>
            </InfoTile>
          )}
          <InfoTile icon={<MapPin className="h-4 w-4" />}>
            {[s.country, s.address].filter(Boolean).join(' — ')}
          </InfoTile>
        </div>
        {s.notes && <p className="mt-4 text-sm leading-relaxed text-sage-700">{s.notes}</p>}
      </Card>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="عدد الشحنات"
          icon={PackagePlus}
          items={[{ value: receiptsQuery.data?.count ?? 0 }]}
        />
        <StatCard label="إجمالي الكراتين (3.5 كجم)" icon={Boxes} tone="gold" delay={60} items={[{ value: totalCartons }]} />
        <StatCard
          label="إجمالي المشتريات"
          icon={Wallet}
          delay={120}
          items={[{ value: totalEgp, format: (n) => formatMoney(n) }]}
          sub={formatMoney(totalSar, 'SAR')}
        />
      </div>

      <Card className="p-5">
        <SectionHeader title="سجل الوارد من هذا المورّد" subtitle="كل الشحنات المستلمة منه" icon={<PackagePlus className="h-5 w-5" />} />
        <div className="mt-4">
          {receiptsQuery.isPending ? (
            <Skeleton className="h-32" />
          ) : receiptsQuery.isError && !receiptsQuery.data ? (
            <ErrorState error={receiptsQuery.error} onRetry={() => receiptsQuery.refetch()} />
          ) : (
            <DataTable
              columns={columns}
              rows={receipts}
              emptyState={<EmptyState title="لا توجد شحنات" description="لم يتم استلام أي شحنة من هذا المورّد بعد" />}
            />
          )}
        </div>
      </Card>
    </div>
  );
}