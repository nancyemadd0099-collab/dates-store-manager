// Domain types for the date warehouse management system.
// These mirror the planned Django REST API resources (see README/api plan).

export type UserRole = 'administrator' | 'warehouse_manager';

export interface User {
  id: string;
  displayName: string;
  username: string;
  role: UserRole;
  active: boolean;
  lastLogin: string | null;
  createdAt: string;
}

export type QualityGrade = 'A级' | 'ب' | 'ج' | 'غير محدد';

export interface DateVariety {
  id: string;
  name: string;          // Arabic name
  nameEn?: string;        // optional English name
  code: string;           // short code (e.g. SKR)
  description?: string;
  qualityGrade?: QualityGrade;
  minStockThreshold?: number; // kg
  active: boolean;
  createdAt: string;
}

export type SupplierType = 'company' | 'farmer' | 'other';

export interface Supplier {
  id: string;
  name: string;
  type: SupplierType;
  country: string;
  contactName: string;
  phone: string;
  email?: string;
  address?: string;
  notes?: string;
  active: boolean;
  createdAt: string;
}

export type ReceiptStatus = 'draft' | 'confirmed' | 'cancelled';

export interface ReceiptLine {
  id: string;
  varietyId: string;
  batchCode: string;
  weightKg: number;
  qualityGrade?: QualityGrade;
  notes?: string;
}

export interface Receipt {
  id: string;
  reference: string;
  date: string;
  supplierId: string;
  invoiceRef?: string;
  lines: ReceiptLine[];
  notes?: string;
  recordedById: string;
  status: ReceiptStatus;
  createdAt: string;
}

export type IssueDestinationType = 'customer' | 'company' | 'transfer' | 'other';

export interface IssueLine {
  id: string;
  varietyId: string;
  batchCode?: string;
  weightKg: number;
  reason?: string;
  notes?: string;
}

export interface Issue {
  id: string;
  reference: string;
  date: string;
  destination: string;
  destinationType: IssueDestinationType;
  lines: IssueLine[];
  notes?: string;
  recordedById: string;
  status: ReceiptStatus; // draft | confirmed | cancelled
  createdAt: string;
}

export type LossKind =
  | 'damaged'
  | 'missing'
  | 'spoilage'
  | 'supplier_return'
  | 'customer_return'
  | 'correction';

export type LossStatus = 'draft' | 'confirmed';

export interface LossRecord {
  id: string;
  reference: string;
  date: string;
  kind: LossKind;
  varietyId: string;
  batchCode?: string;
  weightKg: number;
  reason: string;
  notes?: string;
  recordedById: string;
  status: LossStatus;
  createdAt: string;
}

export type MovementType =
  | 'receipt'        // وارد
  | 'issue'          // صادر
  | 'loss'           // فاقد/تالف
  | 'return'         // مرتجع
  | 'adjustment';    // تسوية

export type MovementStatus = 'draft' | 'confirmed' | 'cancelled';

export interface Movement {
  id: string;
  reference: string;
  date: string;
  type: MovementType;
  varietyId: string;
  batchCode?: string;
  incomingKg: number;
  outgoingKg: number;
  lossAdjustmentKg: number;
  documentRef?: string;
  recordedById: string;
  status: MovementStatus;
  notes?: string;
}

export interface Batch {
  batchCode: string;
  varietyId: string;
  supplierId: string;
  receiptDate: string;
  receivedKg: number;
  qualityGrade?: QualityGrade;
}

export interface ActivityEvent {
  id: string;
  userId: string;
  action: string;
  target: string;
  at: string;
}
