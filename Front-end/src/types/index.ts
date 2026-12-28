// أنواع الردود والطلبات الحقيقية من الباك اند.
// كل الأرقام العشرية (DecimalField) بتيجي كنص: استخدمي num() من lib/format قبل الحساب.

export type Decimal = string;

/** باراميترات القوايم: search, page, page_size, ordering وأي فلتر */
export type ListParams = Record<string, string | number | boolean | null | undefined>;

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

// ---------------------------------------------------------------- الأصناف والموردون والعملاء
export type VarietyStatus = 'active' | 'suspended' | 'archived';
export type QualityGrade = '' | 'A+' | 'A' | 'B' | 'C';

export interface Variety {
  id: number;
  name_ar: string;
  name_en: string;
  code: string;
  quality_grade: QualityGrade;
  min_stock: number; // بعدد كراتين 3.5 كجم
  description: string;
  status: VarietyStatus;
  created_at: string;
}

export type SupplierType = 'company' | 'farm' | 'individual';

export interface Supplier {
  id: number;
  name: string;
  supplier_type: SupplierType;
  country: string;
  contact_person: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  is_active: boolean;
  created_at: string;
}

export interface Customer {
  id: number;
  name: string;
  phone: string;
  address: string;
  notes: string;
  is_active: boolean;
  created_at: string;
}

// ---------------------------------------------------------------- الوارد
export interface ReceiptItem {
  id: number;
  variety: number;
  variety_name: string;
  variety_code: string;
  masters: number;
  cartons: number; // تلقائي: الماستر × 4
  weight_kg: Decimal; // تلقائي: الكراتين × 3.5
  total_price_sar: Decimal;
  line_cost_egp: Decimal;
  batch: number | null;
  batch_code: string | null;
}

export interface Receipt {
  id: number;
  reference: string;
  date: string;
  supplier: number;
  supplier_name: string;
  exchange_rate: Decimal;
  invoice_ref: string;
  delivered_by: string;
  notes: string;
  items: ReceiptItem[];
  total_masters: number;
  total_cartons: number;
  total_weight_kg: Decimal;
  total_cost_sar: Decimal;
  total_cost_egp: Decimal;
  fridge_cost_egp: Decimal;
  total_cost_with_fridge_egp: Decimal;
  created_by: number;
  created_by_name: string;
}

export interface ReceiptItemWrite {
  variety: number;
  masters: number;
  total_price_sar: string | number;
}

export interface ReceiptWrite {
  date: string;
  supplier: number;
  exchange_rate: string | number;
  fridge_cost_egp?: string | number;
  invoice_ref?: string;
  delivered_by?: string;
  notes?: string;
  items: ReceiptItemWrite[];
}

// ---------------------------------------------------------------- الدفعات
export interface Batch {
  id: number;
  code: string;
  variety: number;
  variety_name: string;
  supplier: number;
  supplier_name: string;
  receipt_date: string;
  total_cost_sar: Decimal;
  total_cost_egp: Decimal;
  exchange_rate: Decimal;
  initial_masters: number;
  initial_cartons: number;
  initial_weight_kg: Decimal;
  received_big: number;
  converted_big: number;
  converted_small: number;
  issued_big: number;
  issued_small: number;
  balance_big: number; // رصيد كراتين 3.5 كجم
  balance_small: number; // رصيد كراتين 1 كجم
  stock_value_egp: Decimal;
}

export interface BatchesSummary {
  batches_count: number;
  total_big_cartons: number;
  total_small_cartons: number;
  value_egp: Decimal;
}

// ---------------------------------------------------------------- التحويل
export interface Conversion {
  id: number;
  reference: string;
  date: string;
  variety_id: number;
  variety_name: string;
  batch: number;
  batch_code: string;
  big_cartons: number;
  small_cartons: number; // تلقائي: الكراتين الكبيرة × 3.5 (مقرّبة لتحت)
  conversion_cost_egp: Decimal;
  notes: string;
  created_by: number;
  created_by_name: string;
}

export interface ConversionWrite {
  date: string;
  batch: number;
  big_cartons: number;
  conversion_cost_egp: string | number;
  notes?: string;
  variety?: number; // اختياري: لازم يطابق صنف الدفعة
}

// ---------------------------------------------------------------- الصادر
export interface IssueItem {
  id: number;
  variety_id: number;
  variety_name: string;
  batch: number;
  batch_code: string;
  big_cartons: number;
  big_price: Decimal;
  small_cartons: number;
  small_price: Decimal;
  line_revenue: Decimal;
  line_cost_egp: Decimal;
  note: string;
}

export interface IssueProfit {
  currency: string;
  revenue: Decimal;
  cost: Decimal;
  profit: Decimal;
  percent: Decimal | null;
}

export interface Issue {
  id: number;
  reference: string;
  date: string;
  customer: number;
  customer_name: string;
  notes: string;
  items: IssueItem[];
  total_big_cartons: number;
  total_small_cartons: number;
  total_revenue: Decimal;
  paid_amount: Decimal; // المدفوع وقت البيع
  total_paid: Decimal; // كل المدفوع على العملية
  remaining: Decimal; // الباقي على العميل
  profit: IssueProfit;
  created_by: number;
  created_by_name: string;
}

export interface IssueItemWrite {
  batch: number;
  variety?: number; // اختياري: لازم يطابق صنف الدفعة
  big_cartons: number;
  big_price: string | number;
  small_cartons: number;
  small_price: string | number;
  note?: string;
}

export interface IssueWrite {
  date: string;
  customer: number;
  notes?: string;
  paid_amount?: string | number;
  items: IssueItemWrite[];
}

// ---------------------------------------------------------------- الحركات
export type MovementType = 'receipt' | 'issue' | 'conversion';

export interface Movement {
  id: number;
  reference: string;
  date: string;
  movement_type: MovementType;
  type_display: string;
  batch: number;
  batch_code: string;
  variety_name: string;
  supplier_name: string;
  cartons_big: number; // بالإشارة: + داخل، - خارج
  cartons_small: number;
  cost_value_egp: Decimal;
  revenue_value: Decimal | null;
  user_name: string;
}

// ---------------------------------------------------------------- تحصيلات العملاء
export type PaymentMethod = 'cash' | 'bank_transfer' | 'cheque' | 'other';

export interface PaymentAllocation {
  id: number;
  issue: number;
  issue_reference: string;
  amount: Decimal;
}

export interface CustomerPayment {
  id: number;
  customer: number;
  customer_name: string;
  date: string;
  amount: Decimal;
  method: PaymentMethod;
  method_display: string;
  notes: string;
  allocations: PaymentAllocation[];
  allocated_amount: Decimal;
  unallocated_amount: Decimal;
  source_issue: number | null; // لو اتسجّل تلقائي من عملية بيع
  source_issue_reference: string;
  created_by: number;
  created_by_name: string;
}

export interface CustomerPaymentWrite {
  customer: number;
  date: string;
  amount: string | number;
  method: PaymentMethod;
  notes?: string;
  allocations?: { issue: number; amount: string | number }[];
}

export type InvoiceStatus = 'unpaid' | 'partial' | 'paid';

export interface CustomerBalance {
  id: number;
  name: string;
  is_active: boolean;
  sales_count: number;
  sales_egp: Decimal;
  collected_egp: Decimal;
  remaining_egp: Decimal;
}

export interface CustomerAccount {
  customer: { id: number; name: string; phone: string; is_active: boolean };
  summary: {
    sales_count: number;
    payments_count: number;
    total_sales_egp: Decimal;
    total_collected_egp: Decimal;
    remaining_egp: Decimal;
    general_payments_egp: Decimal;
  };
  invoices: {
    id: number;
    reference: string;
    date: string;
    total_big_cartons: number;
    total_small_cartons: number;
    total_egp: Decimal;
    paid_egp: Decimal;
    remaining_egp: Decimal;
    status: InvoiceStatus;
  }[];
  payments: {
    id: number;
    date: string;
    amount: Decimal;
    method: PaymentMethod;
    method_display: string;
    notes: string;
    allocations: { issue: number; reference: string; amount: Decimal }[];
    allocated: Decimal;
    unallocated: Decimal;
    created_by_name: string;
  }[];
  ledger: {
    date: string;
    type: 'issue' | 'payment';
    type_display: string;
    reference: string;
    description: string;
    debit: Decimal;
    credit: Decimal;
    balance: Decimal;
  }[];
}

// ---------------------------------------------------------------- الداشبورد
export interface StockPair {
  big_cartons: number;
  small_cartons: number;
}

export interface DashboardData {
  period: { days: number; date_from: string; date_to: string };
  kpis: {
    current_stock: StockPair;
    received: StockPair;
    issued: StockPair;
    converted: StockPair;
  };
  stock_value: { egp: Decimal };
  purchases: { egp: Decimal };
  profit: {
    currency: string;
    revenue: Decimal;
    cost_of_sold: Decimal;
    conversion_cost: Decimal;
    fridge_cost: Decimal;
    net_profit: Decimal;
    profit_percent: Decimal | null;
  };
  counts: { varieties: number; suppliers: number; customers: number; batches_in_stock: number };
  stock_by_variety: {
    variety: number;
    name: string;
    code: string;
    big_cartons: number;
    small_cartons: number;
    min_stock: number;
  }[];
  chart: {
    date: string;
    received_big: number;
    issued_big: number;
    issued_small: number;
    converted_big: number;
    converted_small: number;
  }[];
  low_stock: {
    id: number;
    name: string;
    code: string;
    balance_big: number;
    min_stock: number;
    shortage: number;
  }[];
  recent_movements: Movement[];
}

// ---------------------------------------------------------------- التقارير
export type ReportColumnKind = 'text' | 'date' | 'number' | 'kg' | 'money' | 'percent';

export interface ReportListItem {
  key: string;
  title: string;
  description: string;
}

export interface ReportColumn {
  key: string;
  label: string;
  kind: ReportColumnKind;
}

export type ReportRow = Record<string, string | number | null>;

export interface ReportData {
  key: string;
  title: string;
  filters: {
    date_from: string;
    date_to: string;
    variety: number | null;
    supplier: number | null;
    customer: number | null;
    group_by: string;
  };
  columns: ReportColumn[];
  rows: ReportRow[];
  totals: ReportRow | null;
}

export interface ReportSummary {
  date_from: string;
  date_to: string;
  received: StockPair;
  issued: StockPair;
  converted: StockPair & { cost_egp: Decimal };
  closing_stock: StockPair;
}

// ---------------------------------------------------------------- الإعدادات والمستخدمون والسجل
export interface Settings {
  facility_name: string;
  logo: string | null;
  default_unit: string;
  date_format: string;
  receipt_prefix: string;
  issue_prefix: string;
  default_min_stock: number;
  cartons_per_master: number; // للقراءة فقط (4)
  big_carton_kg: string; // للقراءة فقط ("3.5")
}

export interface AppUser {
  id: number;
  username: string;
  email: string;
  display_name: string;
  is_active: boolean;
  last_login: string | null;
  date_joined: string;
}

export interface UserCreateWrite {
  username: string;
  email: string;
  display_name?: string;
  password: string;
}

export interface UserPatchWrite {
  username?: string;
  email?: string;
  display_name?: string;
  is_active?: boolean;
}

export interface ActivityLogEntry {
  id: number;
  user: number | null;
  user_name: string;
  action: 'create' | 'update' | 'confirm' | 'delete';
  action_display: string;
  kind: string;
  reference: string;
  description: string;
  created_at: string;
}
