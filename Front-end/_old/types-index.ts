/**
 * أنواع مطابقة لاستجابات الـ API الحقيقية.
 * حقول Decimal بترجع كنص — بنستخدم Number() عند العرض.
 */

// ---------- مشترك ----------
export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface ListParams {
  page?: number;
  page_size?: number;
  search?: string;
  ordering?: string;
  [key: string]: string | number | boolean | undefined;
}

// ---------- الأصناف ----------
export type VarietyStatus = "active" | "suspended" | "archived";
export type QualityGrade = "" | "A+" | "A" | "B" | "C";

export interface Variety {
  id: number;
  name_ar: string;
  name_en: string;
  code: string;
  quality_grade: QualityGrade;
  min_stock: number;
  description: string;
  status: VarietyStatus;
  created_at: string;
}

export interface VarietyWrite {
  name_ar: string;
  name_en: string;
  code: string;
  quality_grade: QualityGrade;
  min_stock: number;
  description: string;
  status: VarietyStatus;
}

// ---------- الموردون ----------
export type SupplierType = "company" | "farm" | "individual";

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

export interface SupplierWrite {
  name: string;
  supplier_type: SupplierType;
  country?: string;
  contact_person?: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
  is_active: boolean;
}

// ---------- العملاء ----------
export interface Customer {
  id: number;
  name: string;
  phone: string;
  address: string;
  notes: string;
  is_active: boolean;
  created_at: string;
}

export interface CustomerWrite {
  name: string;
  phone?: string;
  address?: string;
  notes?: string;
  is_active: boolean;
}

export interface CustomerBalance {
  id: number;
  name: string;
  is_active: boolean;
  sales_count: number;
  sales_egp: number;
  collected_egp: number;
  remaining_egp: number;
}

export interface CustomerInvoice {
  id: number;
  reference: string;
  date: string;
  total_big_cartons: number;
  total_small_cartons: number;
  total_egp: number;
  paid_egp: number;
  remaining_egp: number;
  status: "unpaid" | "partial" | "paid";
}

export interface PaymentAllocationInfo {
  id: number;
  issue: number;
  reference: string;
  amount: number;
}

export interface CustomerPaymentInfo {
  id: number;
  date: string;
  amount: number;
  method: string;
  method_display: string;
  notes: string;
  allocations: PaymentAllocationInfo[];
  allocated: number;
  unallocated: number;
  created_by_name: string;
}

export interface LedgerEntry {
  date: string;
  type: "issue" | "payment";
  type_display: string;
  reference: string;
  description: string;
  debit: number;
  credit: number;
  balance: number;
}

export interface CustomerAccount {
  customer: Pick<Customer, "id" | "name" | "phone" | "is_active">;
  summary: {
    sales_count: number;
    payments_count: number;
    total_sales_egp: number;
    total_collected_egp: number;
    remaining_egp: number;
    general_payments_egp: number;
  };
  invoices: CustomerInvoice[];
  payments: CustomerPaymentInfo[];
  ledger: LedgerEntry[];
}

// ---------- الوارد ----------
export interface ReceiptItem {
  id: number;
  variety: number;
  variety_name: string;
  variety_code: string;
  masters: number;
  cartons: number;
  weight_kg: number;
  total_price_sar: number;
  line_cost_egp: number;
  batch: number;
  batch_code: string;
}

export interface Receipt {
  id: number;
  reference: string;
  date: string;
  supplier: number;
  supplier_name: string;
  exchange_rate: number;
  invoice_ref: string;
  delivered_by: string;
  notes: string;
  items: ReceiptItem[];
  total_masters: number;
  total_cartons: number;
  total_weight_kg: number;
  total_cost_sar: number;
  total_cost_egp: number;
  created_by: number;
  created_by_name: string;
}

export interface ReceiptItemWrite {
  variety: number;
  masters: number;
  total_price_sar: number;
}

export interface ReceiptWrite {
  date: string;
  supplier: number;
  exchange_rate: number;
  invoice_ref?: string;
  delivered_by?: string;
  notes?: string;
  items: ReceiptItemWrite[];
}

// ---------- التحويل ----------
export interface Conversion {
  id: number;
  reference: string;
  date: string;
  variety_id: number;
  variety_name: string;
  batch: number;
  batch_code: string;
  big_cartons: number;
  small_cartons: number;
  conversion_cost_egp: number;
  notes: string;
  created_by: number;
  created_by_name: string;
}

export interface ConversionWrite {
  date: string;
  batch: number;
  big_cartons: number;
  conversion_cost_egp: number;
  notes?: string;
  variety?: number;
}

// ---------- الصادر ----------
export interface IssueItem {
  id: number;
  variety_id: number;
  variety_name: string;
  batch: number;
  batch_code: string;
  big_cartons: number;
  big_price: number;
  small_cartons: number;
  small_price: number;
  line_revenue: number;
  line_cost_egp: number;
  note: string;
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
  total_revenue: number;
  profit: {
    currency: string;
    revenue: number;
    cost: number;
    profit: number;
    percent: number;
  };
  created_by: number;
  created_by_name: string;
}

export interface IssueItemWrite {
  batch: number;
  variety?: number;
  big_cartons: number;
  big_price: number;
  small_cartons: number;
  small_price: number;
  note?: string;
}

export interface IssueWrite {
  date: string;
  customer: number;
  notes?: string;
  items: IssueItemWrite[];
}

// ---------- الدفعات ----------
export interface Batch {
  id: number;
  code: string;
  variety: number;
  variety_name: string;
  supplier: number;
  supplier_name: string;
  receipt_date: string;
  total_cost_sar: number;
  total_cost_egp: number;
  exchange_rate: number;
  initial_masters: number;
  initial_cartons: number;
  initial_weight_kg: number;
  received_big: number;
  converted_big: number;
  converted_small: number;
  issued_big: number;
  issued_small: number;
  balance_big: number;
  balance_small: number;
  stock_value_egp: number;
}

export interface BatchesSummary {
  batches_count: number;
  total_big_cartons: number;
  total_small_cartons: number;
  value_egp: number;
}

// ---------- الحركات ----------
export type MovementType = "receipt" | "issue" | "conversion";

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
  cartons_big: number;
  cartons_small: number;
  cost_value_egp: number;
  revenue_value: number;
  user_name: string;
}

// ---------- تحصيلات العملاء ----------
export type PaymentMethod = "cash" | "bank_transfer" | "cheque" | "other";

export interface CustomerPayment {
  id: number;
  customer: number;
  customer_name: string;
  date: string;
  amount: number;
  method: PaymentMethod;
  method_display: string;
  notes: string;
  allocations: PaymentAllocationInfo[];
  allocated_amount: number;
  unallocated_amount: number;
  created_by: number;
  created_by_name: string;
}

export interface CustomerPaymentWrite {
  customer: number;
  date: string;
  amount: number;
  method: PaymentMethod;
  notes?: string;
  allocations: { issue: number; amount: number }[];
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: "نقدي",
  bank_transfer: "تحويل بنكي",
  cheque: "شيك",
  other: "أخرى",
};

// ---------- لوحة التحكم ----------
export interface DashboardData {
  period: { days: number; date_from: string; date_to: string };
  kpis: {
    current_stock: { big_cartons: number; small_cartons: number };
    received: { big_cartons: number; small_cartons: number };
    issued: { big_cartons: number; small_cartons: number };
    converted: { big_cartons: number; small_cartons: number };
  };
  stock_value: { egp: number };
  purchases: { egp: number };
  profit: {
    currency: string;
    revenue: number;
    cost_of_sold: number;
    conversion_cost: number;
    net_profit: number;
    profit_percent: number;
  };
  counts: {
    varieties: number;
    suppliers: number;
    customers: number;
    batches_in_stock: number;
  };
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

// ---------- التقارير ----------
export type ReportColumnKind = "text" | "date" | "number" | "kg" | "money" | "percent";

export interface ReportColumn {
  key: string;
  label: string;
  kind: ReportColumnKind;
}

export interface ReportListItem {
  key: string;
  title: string;
  description: string;
}

export interface ReportData {
  key: string;
  title: string;
  filters: Record<string, unknown>;
  columns: ReportColumn[];
  rows: Record<string, unknown>[];
  totals: Record<string, unknown> | null;
}

// ---------- الإعدادات ----------
export interface Settings {
  facility_name: string;
  logo: string | null;
  default_unit: string;
  date_format: string;
  receipt_prefix: string;
  issue_prefix: string;
  default_min_stock: number;
  cartons_per_master: number;
  big_carton_kg: string;
}

// ---------- المستخدمون ----------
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
  display_name: string;
  password: string;
}

export interface UserPatchWrite {
  username?: string;
  email?: string;
  display_name?: string;
  is_active?: boolean;
}

// ---------- سجل النشاط ----------
export type ActivityAction = "create" | "update" | "confirm" | "delete";

export interface ActivityLogEntry {
  id: number;
  user: number;
  user_name: string;
  action: ActivityAction;
  action_display: string;
  kind: string;
  reference: string;
  description: string;
  created_at: string;
}
