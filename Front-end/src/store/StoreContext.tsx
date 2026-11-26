import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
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
import {
  DEMO_ACTIVITY,
  DEMO_BATCHES,
  DEMO_ISSUES,
  DEMO_LOSSES,
  DEMO_MOVEMENTS,
  DEMO_RECEIPTS,
  DEMO_SUPPLIERS,
  DEMO_USERS,
  DEMO_VARIETIES,
} from '@/data/mockData';

interface StoreState {
  users: User[];
  varieties: DateVariety[];
  suppliers: Supplier[];
  receipts: Receipt[];
  issues: Issue[];
  losses: LossRecord[];
  movements: Movement[];
  batches: Batch[];
  activity: ActivityEvent[];

  // CRUD-ish demo actions
  addVariety: (v: Omit<DateVariety, 'id' | 'createdAt'>) => void;
  updateVariety: (id: string, patch: Partial<DateVariety>) => void;
  archiveVariety: (id: string) => void;

  addSupplier: (s: Omit<Supplier, 'id' | 'createdAt'>) => void;
  updateSupplier: (id: string, patch: Partial<Supplier>) => void;

  addReceipt: (r: Omit<Receipt, 'id' | 'createdAt'>) => void;
  confirmReceipt: (id: string) => void;

  addIssue: (i: Omit<Issue, 'id' | 'createdAt'>) => void;
  confirmIssue: (id: string) => void;
  cancelIssue: (id: string) => void;

  addLoss: (l: Omit<LossRecord, 'id' | 'createdAt'>) => void;
  confirmLoss: (id: string) => void;

  logActivity: (userId: string, action: string, target: string) => void;
}

const StoreContext = createContext<StoreState | null>(null);

const genId = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
const now = () => new Date().toISOString();

export function StoreProvider({ children }: { children: ReactNode }) {
  const [users] = useState<User[]>(DEMO_USERS);
  const [varieties, setVarieties] = useState<DateVariety[]>(DEMO_VARIETIES);
  const [suppliers, setSuppliers] = useState<Supplier[]>(DEMO_SUPPLIERS);
  const [receipts, setReceipts] = useState<Receipt[]>(DEMO_RECEIPTS);
  const [issues, setIssues] = useState<Issue[]>(DEMO_ISSUES);
  const [losses, setLosses] = useState<LossRecord[]>(DEMO_LOSSES);
  const [movements, setMovements] = useState<Movement[]>(DEMO_MOVEMENTS);
  const [batches, setBatches] = useState<Batch[]>(DEMO_BATCHES);
  const [activity, setActivity] = useState<ActivityEvent[]>(DEMO_ACTIVITY);

  const pushMovement = useCallback((m: Omit<Movement, 'id'>) => {
    setMovements((prev) => [{ id: genId('m'), ...m }, ...prev]);
  }, []);

  const rebuildBatches = useCallback((allReceipts: Receipt[]) => {
    const map = new Map<string, Batch>();
    for (const r of allReceipts) {
      if (r.status !== 'confirmed') continue;
      for (const line of r.lines) {
        const key = line.batchCode;
        const existing = map.get(key);
        if (existing) existing.receivedKg += line.weightKg;
        else map.set(key, {
          batchCode: key, varietyId: line.varietyId, supplierId: r.supplierId,
          receiptDate: r.date, receivedKg: line.weightKg, qualityGrade: line.qualityGrade,
        });
      }
    }
    setBatches(Array.from(map.values()));
  }, []);

  const logActivity = useCallback((userId: string, action: string, target: string) => {
    setActivity((prev) => [{ id: genId('a'), userId, action, target, at: now() }, ...prev].slice(0, 50));
  }, []);

  const addVariety = useCallback((v: Omit<DateVariety, 'id' | 'createdAt'>) => {
    const nv: DateVariety = { ...v, id: genId('v'), createdAt: now().slice(0, 10) };
    setVarieties((prev) => [nv, ...prev]);
    logActivity('u1', 'أضاف صنف', v.name);
  }, [logActivity]);

  const updateVariety = useCallback((id: string, patch: Partial<DateVariety>) => {
    setVarieties((prev) => prev.map((x) => (x.id === id ? { ...x, ...patch } : x)));
    logActivity('u1', 'عدّل صنف', id);
  }, [logActivity]);

  const archiveVariety = useCallback((id: string) => {
    setVarieties((prev) => prev.map((x) => (x.id === id ? { ...x, active: false } : x)));
    logActivity('u1', 'أرشف صنف', id);
  }, [logActivity]);

  const addSupplier = useCallback((s: Omit<Supplier, 'id' | 'createdAt'>) => {
    const ns: Supplier = { ...s, id: genId('s'), createdAt: now().slice(0, 10) };
    setSuppliers((prev) => [ns, ...prev]);
    logActivity('u1', 'أضاف مورّد', s.name);
  }, [logActivity]);

  const updateSupplier = useCallback((id: string, patch: Partial<Supplier>) => {
    setSuppliers((prev) => prev.map((x) => (x.id === id ? { ...x, ...patch } : x)));
    logActivity('u1', 'عدّل مورّد', id);
  }, [logActivity]);

  const addReceipt = useCallback((r: Omit<Receipt, 'id' | 'createdAt'>) => {
    const nr: Receipt = { ...r, id: genId('r'), createdAt: now() };
    setReceipts((prev) => [nr, ...prev]);
    if (nr.status === 'confirmed') {
      for (const line of nr.lines) {
        pushMovement({
          reference: nr.reference, date: nr.date, type: 'receipt',
          varietyId: line.varietyId, batchCode: line.batchCode,
          incomingKg: line.weightKg, outgoingKg: 0, lossAdjustmentKg: 0,
          documentRef: nr.invoiceRef, recordedById: nr.recordedById, status: 'confirmed', notes: nr.notes,
        });
      }
    }
    rebuildBatches([nr, ...receipts]);
    logActivity(nr.recordedById, 'سجّل وارد', nr.reference);
  }, [pushMovement, rebuildBatches, receipts, logActivity]);

  const confirmReceipt = useCallback((id: string) => {
    setReceipts((prev) => {
      const next = prev.map((x) => (x.id === id ? { ...x, status: 'confirmed' as const } : x));
      const r = next.find((x) => x.id === id);
      if (r) {
        for (const line of r.lines) {
          pushMovement({
            reference: r.reference, date: r.date, type: 'receipt',
            varietyId: line.varietyId, batchCode: line.batchCode,
            incomingKg: line.weightKg, outgoingKg: 0, lossAdjustmentKg: 0,
            documentRef: r.invoiceRef, recordedById: r.recordedById, status: 'confirmed', notes: r.notes,
          });
        }
        rebuildBatches(next);
        logActivity(r.recordedById, 'أكّد وارد', r.reference);
      }
      return next;
    });
  }, [pushMovement, rebuildBatches, logActivity]);

  const addIssue = useCallback((i: Omit<Issue, 'id' | 'createdAt'>) => {
    const ni: Issue = { ...i, id: genId('i'), createdAt: now() };
    setIssues((prev) => [ni, ...prev]);
    if (ni.status === 'confirmed') {
      for (const line of ni.lines) {
        pushMovement({
          reference: ni.reference, date: ni.date, type: 'issue',
          varietyId: line.varietyId, batchCode: line.batchCode,
          incomingKg: 0, outgoingKg: line.weightKg, lossAdjustmentKg: 0,
          documentRef: ni.destination, recordedById: ni.recordedById, status: 'confirmed', notes: ni.notes,
        });
      }
    }
    logActivity(ni.recordedById, 'سجّل صادر', ni.reference);
  }, [pushMovement, logActivity]);

  const confirmIssue = useCallback((id: string) => {
    setIssues((prev) => {
      const next = prev.map((x) => (x.id === id ? { ...x, status: 'confirmed' as const } : x));
      const i = next.find((x) => x.id === id);
      if (i) {
        for (const line of i.lines) {
          pushMovement({
            reference: i.reference, date: i.date, type: 'issue',
            varietyId: line.varietyId, batchCode: line.batchCode,
            incomingKg: 0, outgoingKg: line.weightKg, lossAdjustmentKg: 0,
            documentRef: i.destination, recordedById: i.recordedById, status: 'confirmed', notes: i.notes,
          });
        }
        logActivity(i.recordedById, 'أكّد صادر', i.reference);
      }
      return next;
    });
  }, [pushMovement, logActivity]);

  const cancelIssue = useCallback((id: string) => {
    setIssues((prev) => prev.map((x) => (x.id === id ? { ...x, status: 'cancelled' as const } : x)));
    logActivity('u1', 'ألغى صادر', id);
  }, [logActivity]);

  const addLoss = useCallback((l: Omit<LossRecord, 'id' | 'createdAt'>) => {
    const nl: LossRecord = { ...l, id: genId('l'), createdAt: now() };
    setLosses((prev) => [nl, ...prev]);
    if (nl.status === 'confirmed') {
      const isReturn = nl.kind === 'supplier_return' || nl.kind === 'customer_return';
      pushMovement({
        reference: nl.reference, date: nl.date,
        type: isReturn ? 'return' : nl.kind === 'correction' ? 'adjustment' : 'loss',
        varietyId: nl.varietyId, batchCode: nl.batchCode,
        incomingKg: 0, outgoingKg: 0, lossAdjustmentKg: nl.weightKg,
        documentRef: nl.reason, recordedById: nl.recordedById, status: 'confirmed', notes: nl.notes,
      });
    }
    logActivity(nl.recordedById, 'سجّل فاقد/تسوية', nl.reference);
  }, [pushMovement, logActivity]);

  const confirmLoss = useCallback((id: string) => {
    setLosses((prev) => {
      const next = prev.map((x) => (x.id === id ? { ...x, status: 'confirmed' as const } : x));
      const l = next.find((x) => x.id === id);
      if (l) {
        const isReturn = l.kind === 'supplier_return' || l.kind === 'customer_return';
        pushMovement({
          reference: l.reference, date: l.date,
          type: isReturn ? 'return' : l.kind === 'correction' ? 'adjustment' : 'loss',
          varietyId: l.varietyId, batchCode: l.batchCode,
          incomingKg: 0, outgoingKg: 0, lossAdjustmentKg: l.weightKg,
          documentRef: l.reason, recordedById: l.recordedById, status: 'confirmed', notes: l.notes,
        });
        logActivity(l.recordedById, 'أكّد فاقد/تسوية', l.reference);
      }
      return next;
    });
  }, [pushMovement, logActivity]);

  const value = useMemo<StoreState>(() => ({
    users, varieties, suppliers, receipts, issues, losses, movements, batches, activity,
    addVariety, updateVariety, archiveVariety,
    addSupplier, updateSupplier,
    addReceipt, confirmReceipt,
    addIssue, confirmIssue, cancelIssue,
    addLoss, confirmLoss,
    logActivity,
  }), [users, varieties, suppliers, receipts, issues, losses, movements, batches, activity,
    addVariety, updateVariety, archiveVariety, addSupplier, updateSupplier,
    addReceipt, confirmReceipt, addIssue, confirmIssue, cancelIssue, addLoss, confirmLoss, logActivity]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used within StoreProvider');
  return ctx;
}
