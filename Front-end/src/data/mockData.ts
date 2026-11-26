import type {
  ActivityEvent,
  Batch,
  DateVariety,
  Issue,
  LossRecord,
  Movement,
  Receipt,
  Supplier,
  User,
} from '@/types';

// ----------------------------------------------------------------------------
// DEMO DATA — clearly labeled prototype data, not a real database.
// In production this is served by Django REST Framework endpoints.
// ----------------------------------------------------------------------------

export const DEMO_USERS: User[] = [
  {
    id: 'u1',
    displayName: 'أحمد القحطاني',
    username: 'ahmed',
    role: 'administrator',
    active: true,
    lastLogin: '2026-10-25T08:12:00',
    createdAt: '2026-01-05T09:00:00',
  },
  {
    id: 'u2',
    displayName: 'سعد الدوسري',
    username: 'saad',
    role: 'warehouse_manager',
    active: true,
    lastLogin: '2026-10-24T16:40:00',
    createdAt: '2026-01-10T10:00:00',
  },
];

export const DEMO_VARIETIES: DateVariety[] = [
  { id: 'v1', name: 'سكري', nameEn: 'Sukkari', code: 'SKR', description: 'تمر سكري فاخر من القصيم، حلو المذاق', qualityGrade: 'A级', minStockThreshold: 200, active: true, createdAt: '2026-01-01' },
  { id: 'v2', name: 'خلاص', nameEn: 'Khalas', code: 'KHL', description: 'تمر خلاص أحمر طري', qualityGrade: 'A级', minStockThreshold: 150, active: true, createdAt: '2026-01-01' },
  { id: 'v3', name: 'مجدول', nameEn: 'Medjool', code: 'MDJ', description: 'مجدول مغربي كبير الحجم', qualityGrade: 'A级', minStockThreshold: 100, active: true, createdAt: '2026-01-01' },
  { id: 'v4', name: 'عجوة', nameEn: 'Ajwa', code: 'AJW', description: 'عجوة المدينة المنورة', qualityGrade: 'A级', minStockThreshold: 80, active: true, createdAt: '2026-01-01' },
  { id: 'v5', name: 'صقعي', nameEn: 'Saqei', code: 'SAQ', description: 'تمر صقعي من南部 region', qualityGrade: 'ب', minStockThreshold: 60, active: true, createdAt: '2026-01-01' },
  { id: 'v6', name: 'برحي', nameEn: 'Barhi', code: 'BRH', description: 'برحي أصفر طري', qualityGrade: 'ب', minStockThreshold: 50, active: true, createdAt: '2026-02-01' },
  { id: 'v7', name: 'نبوت سيف', nameEn: 'Nabtat Seyf', code: 'NBS', description: 'نبوت سيف من نجران', qualityGrade: 'ب', active: false, createdAt: '2026-03-01' },
];

export const DEMO_SUPPLIERS: Supplier[] = [
  { id: 's1', name: 'مزارع القصيم للتمور', type: 'company', country: 'السعودية', contactName: 'فهد العتيبي', phone: '0501234567', email: 'info@qassimdates.sa', address: 'بريدة، القصيم', notes: 'مورد رئيسي لسكري وخلاص', active: true, createdAt: '2026-01-02' },
  { id: 's2', name: 'مزرعة النخيل الذهبية', type: 'farmer', country: 'السعودية', contactName: 'ناصر الحربي', phone: '0507654321', address: 'المدينة المنورة', notes: 'مورد عجوة ممتازة', active: true, createdAt: '2026-01-02' },
  { id: 's3', name: 'شركة المزارع المتحدة', type: 'company', country: 'السعودية', contactName: 'خالد الشمري', phone: '0551112222', email: 'sales@unitedfarms.sa', address: 'الرياض', notes: 'مورد مجدول وبرحي', active: true, createdAt: '2026-01-03' },
  { id: 's4', name: 'مزارع نجران', type: 'company', country: 'السعودية', contactName: 'مفرح اليامي', phone: '0533334444', address: 'نجران', notes: 'مورد نبوت سيف', active: true, createdAt: '2026-01-15' },
  { id: 's5', name: 'مزارع الأحساء', type: 'farmer', country: 'السعودية', contactName: 'عبدالله المالكي', phone: '0544445555', email: 'ahsaifarmer@email.com', address: 'الأحساء', active: true, createdAt: '2026-02-01' },
  { id: 's6', name: 'تمور الإمارات', type: 'company', country: 'الإمارات', contactName: 'سالم الظاهري', phone: '+971501234567', address: 'دبي', notes: 'مورد مجدول مغربي', active: false, createdAt: '2026-03-01' },
];

export const DEMO_RECEIPTS: Receipt[] = [
  {
    id: 'r1', reference: 'REC-2026-0001', date: '2026-09-01', supplierId: 's1', invoiceRef: 'INV-9101',
    lines: [
      { id: 'rl1', varietyId: 'v1', batchCode: 'SKR-2609-01', weightKg: 1200, qualityGrade: 'A级' },
      { id: 'rl2', varietyId: 'v2', batchCode: 'KHL-2609-01', weightKg: 800, qualityGrade: 'A级' },
    ],
    notes: 'استلام جيد', recordedById: 'u1', status: 'confirmed', createdAt: '2026-09-01T08:30:00',
  },
  {
    id: 'r2', reference: 'REC-2026-0002', date: '2026-09-08', supplierId: 's2',
    lines: [
      { id: 'rl3', varietyId: 'v4', batchCode: 'AJW-2609-01', weightKg: 500, qualityGrade: 'A级' },
    ],
    recordedById: 'u2', status: 'confirmed', createdAt: '2026-09-08T10:00:00',
  },
  {
    id: 'r3', reference: 'REC-2026-0003', date: '2026-09-15', supplierId: 's3', invoiceRef: 'INV-3344',
    lines: [
      { id: 'rl4', varietyId: 'v3', batchCode: 'MDJ-2609-01', weightKg: 900, qualityGrade: 'A级' },
      { id: 'rl5', varietyId: 'v6', batchCode: 'BRH-2609-01', weightKg: 400, qualityGrade: 'ب' },
    ],
    recordedById: 'u1', status: 'confirmed', createdAt: '2026-09-15T09:15:00',
  },
  {
    id: 'r4', reference: 'REC-2026-0004', date: '2026-10-01', supplierId: 's1',
    lines: [
      { id: 'rl6', varietyId: 'v1', batchCode: 'SKR-2610-01', weightKg: 1000, qualityGrade: 'A级' },
      { id: 'rl7', varietyId: 'v2', batchCode: 'KHL-2610-01', weightKg: 600, qualityGrade: 'A级' },
    ],
    recordedById: 'u1', status: 'confirmed', createdAt: '2026-10-01T08:00:00',
  },
  {
    id: 'r5', reference: 'REC-2026-0005', date: '2026-10-12', supplierId: 's5',
    lines: [
      { id: 'rl8', varietyId: 'v5', batchCode: 'SAQ-2610-01', weightKg: 350, qualityGrade: 'ب' },
    ],
    recordedById: 'u2', status: 'confirmed', createdAt: '2026-10-12T11:20:00',
  },
  {
    id: 'r6', reference: 'REC-2026-0006', date: '2026-10-20', supplierId: 's3',
    lines: [
      { id: 'rl9', varietyId: 'v3', batchCode: 'MDJ-2610-01', weightKg: 700, qualityGrade: 'A级' },
    ],
    notes: 'مسودة — بانتظار المراجعة', recordedById: 'u2', status: 'draft', createdAt: '2026-10-20T14:00:00',
  },
];

export const DEMO_ISSUES: Issue[] = [
  {
    id: 'i1', reference: 'ISS-2026-0001', date: '2026-09-10', destination: 'أسواق التمور الحديثة', destinationType: 'customer',
    lines: [
      { id: 'il1', varietyId: 'v1', batchCode: 'SKR-2609-01', weightKg: 400, reason: 'بيع بالجملة' },
    ],
    recordedById: 'u1', status: 'confirmed', createdAt: '2026-09-10T12:00:00',
  },
  {
    id: 'i2', reference: 'ISS-2026-0002', date: '2026-09-18', destination: 'شركة التوزيع المركزية', destinationType: 'company',
    lines: [
      { id: 'il2', varietyId: 'v4', batchCode: 'AJW-2609-01', weightKg: 200 },
      { id: 'il3', varietyId: 'v3', batchCode: 'MDJ-2609-01', weightKg: 300 },
    ],
    notes: 'طلب توريد', recordedById: 'u2', status: 'confirmed', createdAt: '2026-09-18T10:30:00',
  },
  {
    id: 'i3', reference: 'ISS-2026-0003', date: '2026-10-03', destination: 'بائع تجزئة الرياض', destinationType: 'customer',
    lines: [
      { id: 'il4', varietyId: 'v1', batchCode: 'SKR-2610-01', weightKg: 500 },
    ],
    recordedById: 'u1', status: 'confirmed', createdAt: '2026-10-03T09:00:00',
  },
  {
    id: 'i4', reference: 'ISS-2026-0004', date: '2026-10-15', destination: 'تحويل لفرع آخر', destinationType: 'transfer',
    lines: [
      { id: 'il5', varietyId: 'v2', batchCode: 'KHL-2610-01', weightKg: 300 },
    ],
    recordedById: 'u2', status: 'confirmed', createdAt: '2026-10-15T13:00:00',
  },
  {
    id: 'i5', reference: 'ISS-2026-0005', date: '2026-10-22', destination: 'سوق الجملة', destinationType: 'customer',
    lines: [
      { id: 'il6', varietyId: 'v6', batchCode: 'BRH-2609-01', weightKg: 150 },
    ],
    notes: 'مسودة', recordedById: 'u1', status: 'draft', createdAt: '2026-10-22T15:00:00',
  },
];

export const DEMO_LOSSES: LossRecord[] = [
  { id: 'l1', reference: 'LSS-2026-0001', date: '2026-09-20', kind: 'damaged', varietyId: 'v2', batchCode: 'KHL-2609-01', weightKg: 25, reason: 'تلف بسبب الرطوبة', notes: 'وُجد أثناء الجرد', recordedById: 'u2', status: 'confirmed', createdAt: '2026-09-20T16:00:00' },
  { id: 'l2', reference: 'LSS-2026-0002', date: '2026-10-05', kind: 'spoilage', varietyId: 'v6', batchCode: 'BRH-2609-01', weightKg: 30, reason: 'تخزين غير مناسب', recordedById: 'u1', status: 'confirmed', createdAt: '2026-10-05T10:00:00' },
  { id: 'l3', reference: 'LSS-2026-0003', date: '2026-10-12', kind: 'supplier_return', varietyId: 'v3', batchCode: 'MDJ-2609-01', weightKg: 50, reason: 'إرجاع لمورد — جودة أقل من المتفق', recordedById: 'u1', status: 'confirmed', createdAt: '2026-10-12T11:30:00' },
  { id: 'l4', reference: 'LSS-2026-0004', date: '2026-10-18', kind: 'missing', varietyId: 'v1', batchCode: 'SKR-2609-01', weightKg: 10, reason: 'فروقات جرد', notes: 'يحتاج تسوية', recordedById: 'u2', status: 'draft', createdAt: '2026-10-18T09:00:00' },
  { id: 'l5', reference: 'LSS-2026-0005', date: '2026-10-21', kind: 'correction', varietyId: 'v4', batchCode: 'AJW-2609-01', weightKg: -5, reason: 'تصحيح كمية واردة زائدة', notes: 'تسوية معتمدة', recordedById: 'u1', status: 'confirmed', createdAt: '2026-10-21T14:00:00' },
];

// Movements derived as the single source of truth ledger.
export const DEMO_MOVEMENTS: Movement[] = buildMovements();

function buildMovements(): Movement[] {
  const moves: Movement[] = [];
  let n = 0;
  const mk = (m: Omit<Movement, 'id'>): Movement => ({ id: `m${++n}`, ...m });

  for (const r of DEMO_RECEIPTS) {
    for (const line of r.lines) {
      moves.push(mk({
        reference: r.reference,
        date: r.date,
        type: 'receipt',
        varietyId: line.varietyId,
        batchCode: line.batchCode,
        incomingKg: r.status === 'confirmed' ? line.weightKg : 0,
        outgoingKg: 0,
        lossAdjustmentKg: 0,
        documentRef: r.invoiceRef,
        recordedById: r.recordedById,
        status: r.status,
        notes: r.notes,
      }));
    }
  }
  for (const i of DEMO_ISSUES) {
    for (const line of i.lines) {
      moves.push(mk({
        reference: i.reference,
        date: i.date,
        type: 'issue',
        varietyId: line.varietyId,
        batchCode: line.batchCode,
        incomingKg: 0,
        outgoingKg: i.status === 'confirmed' ? line.weightKg : 0,
        lossAdjustmentKg: 0,
        documentRef: i.destination,
        recordedById: i.recordedById,
        status: i.status,
        notes: i.notes,
      }));
    }
  }
  for (const l of DEMO_LOSSES) {
    const isReturn = l.kind === 'supplier_return' || l.kind === 'customer_return';
    moves.push(mk({
      reference: l.reference,
      date: l.date,
      type: isReturn ? 'return' : l.kind === 'correction' ? 'adjustment' : 'loss',
      varietyId: l.varietyId,
      batchCode: l.batchCode,
      incomingKg: 0,
      outgoingKg: 0,
      lossAdjustmentKg: l.status === 'confirmed' ? l.weightKg : 0,
      documentRef: l.reason,
      recordedById: l.recordedById,
      status: l.status,
      notes: l.notes,
    }));
  }
  return moves.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

export const DEMO_BATCHES: Batch[] = buildBatches();

function buildBatches(): Batch[] {
  const map = new Map<string, Batch>();
  for (const r of DEMO_RECEIPTS) {
    if (r.status !== 'confirmed') continue;
    for (const line of r.lines) {
      const key = line.batchCode;
      const existing = map.get(key);
      const add = line.weightKg;
      if (existing) {
        existing.receivedKg += add;
      } else {
        map.set(key, {
          batchCode: key,
          varietyId: line.varietyId,
          supplierId: r.supplierId,
          receiptDate: r.date,
          receivedKg: add,
          qualityGrade: line.qualityGrade,
        });
      }
    }
  }
  return Array.from(map.values());
}

export const DEMO_ACTIVITY: ActivityEvent[] = [
  { id: 'a1', userId: 'u1', action: 'سجّل وارد', target: 'REC-2026-0006', at: '2026-10-20T14:00:00' },
  { id: 'a2', userId: 'u2', action: 'اعتمد فاقد', target: 'LSS-2026-0003', at: '2026-10-12T11:30:00' },
  { id: 'a3', userId: 'u1', action: 'أصدر صادر', target: 'ISS-2026-0004', at: '2026-10-15T13:00:00' },
  { id: 'a4', userId: 'u2', action: 'عدّل صنف', target: 'برحي', at: '2026-10-18T10:00:00' },
  { id: 'a5', userId: 'u1', action: 'سجّل دخول', target: 'النظام', at: '2026-10-25T08:12:00' },
];

// Convenience lookup maps
export const VARIETY_BY_ID = new Map(DEMO_VARIETIES.map((v) => [v.id, v]));
export const SUPPLIER_BY_ID = new Map(DEMO_SUPPLIERS.map((s) => [s.id, s]));
export const USER_BY_ID = new Map(DEMO_USERS.map((u) => [u.id, u]));
