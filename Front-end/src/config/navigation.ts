import {
  LayoutDashboard,
  Trees,
  Truck,
  UserSquare,
  PackagePlus,
  ArrowLeftRight,
  PackageMinus,
  Wallet,
  Warehouse,
  History,
  BarChart3,
  Users,
  ClipboardList,
  Settings,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  path: string;
  label: string;
  icon: LucideIcon;
  group: string;
}

export const NAV_ITEMS: NavItem[] = [
  { path: '/', label: 'الرئيسية', icon: LayoutDashboard, group: 'عام' },
  { path: '/varieties', label: 'أصناف البلح', icon: Trees, group: 'إدارة' },
  { path: '/suppliers', label: 'الموردون', icon: Truck, group: 'إدارة' },
  { path: '/customers', label: 'العملاء', icon: UserSquare, group: 'إدارة' },
  { path: '/receipts', label: 'الوارد والاستلام', icon: PackagePlus, group: 'الحركات' },
  { path: '/conversions', label: 'تحويل الكراتين', icon: ArrowLeftRight, group: 'الحركات' },
  { path: '/issues', label: 'الصادر', icon: PackageMinus, group: 'الحركات' },
  { path: '/payments', label: 'تحصيلات العملاء', icon: Wallet, group: 'الحركات' },
  { path: '/inventory', label: 'رصيد المخزن والدفعات', icon: Warehouse, group: 'المخزون' },
  { path: '/movements', label: 'سجل الحركات', icon: History, group: 'المخزون' },
  { path: '/reports', label: 'التقارير', icon: BarChart3, group: 'المخزون' },
  { path: '/users', label: 'المستخدمون', icon: Users, group: 'النظام' },
  { path: '/activity', label: 'سجل النشاط', icon: ClipboardList, group: 'النظام' },
  { path: '/settings', label: 'الإعدادات', icon: Settings, group: 'النظام' },
];

export const NAV_GROUPS = ['عام', 'إدارة', 'الحركات', 'المخزون', 'النظام'];

export function pageTitle(path: string): { title: string; crumb: string } {
  const item = NAV_ITEMS.find((i) => i.path === path);
  if (item) return { title: item.label, crumb: item.label };
  // صفحات التفاصيل
  if (path.startsWith('/customers/')) return { title: 'ملف العميل', crumb: 'العملاء' };
  if (path.startsWith('/suppliers/')) return { title: 'تفاصيل المورّد', crumb: 'الموردون' };
  if (path.startsWith('/varieties/')) return { title: 'تفاصيل الصنف', crumb: 'أصناف البلح' };
  if (path.startsWith('/account')) return { title: 'حسابي', crumb: 'الحساب' };
  return { title: '', crumb: '' };
}
