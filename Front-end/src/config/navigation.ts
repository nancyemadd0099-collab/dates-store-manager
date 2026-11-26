import {
  LayoutDashboard,
  Trees,
  Truck,
  PackagePlus,
  PackageMinus,
  AlertTriangle,
  Warehouse,
  History,
  BarChart3,
  Users,
  Settings,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  group?: string;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'الرئيسية', icon: LayoutDashboard, group: 'عام' },
  { id: 'varieties', label: 'أصناف البلح', icon: Trees, group: 'إدارة' },
  { id: 'suppliers', label: 'الموردون', icon: Truck, group: 'إدارة' },
  { id: 'receipts', label: 'الوارد والاستلام', icon: PackagePlus, group: 'الحركات' },
  { id: 'issues', label: 'الصادر', icon: PackageMinus, group: 'الحركات' },
  { id: 'losses', label: 'الفاقد والتسويات', icon: AlertTriangle, group: 'الحركات' },
  { id: 'inventory', label: 'رصيد المخزن والدفعات', icon: Warehouse, group: 'المخزون' },
  { id: 'movements', label: 'سجل الحركات', icon: History, group: 'المخزون' },
  { id: 'reports', label: 'التقارير', icon: BarChart3, group: 'المخزون' },
  { id: 'users', label: 'المستخدمون', icon: Users, group: 'النظام' },
  { id: 'settings', label: 'الإعدادات', icon: Settings, group: 'النظام' },
];

export const PAGE_TITLES: Record<string, { title: string; crumb: string }> = {
  dashboard: { title: 'الرئيسية', crumb: 'لوحة التحكم' },
  varieties: { title: 'أصناف البلح', crumb: 'أصناف البلح' },
  'varieties-detail': { title: 'تفاصيل الصنف', crumb: 'أصناف البلح' },
  suppliers: { title: 'الموردون', crumb: 'الموردون' },
  'suppliers-detail': { title: 'تفاصيل المورّد', crumb: 'الموردون' },
  receipts: { title: 'الوارد والاستلام', crumb: 'الوارد والاستلام' },
  issues: { title: 'الصادر', crumb: 'الصادر' },
  losses: { title: 'الفاقد والتسويات', crumb: 'الفاقد والتسويات' },
  inventory: { title: 'رصيد المخزن والدفعات', crumb: 'رصيد المخزن والدفعات' },
  movements: { title: 'سجل الحركات', crumb: 'سجل الحركات' },
  reports: { title: 'التقارير', crumb: 'التقارير' },
  users: { title: 'المستخدمون', crumb: 'المستخدمون' },
  settings: { title: 'الإعدادات', crumb: 'الإعدادات' },
};
