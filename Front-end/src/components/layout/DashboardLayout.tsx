import { useState, type ReactNode } from 'react';
import { NavLink as RouterNavLink, Outlet, useLocation } from 'react-router-dom';
import {
  ChevronLeft,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Menu,
  PackageMinus,
  PackagePlus,
  UserCircle,
  Warehouse,
  X,
} from 'lucide-react';
import { useAuth } from '@/store/AuthContext';
import { useSettingsQuery } from '@/api/hooks';
import { BRAND } from '@/config/brand';
import { mediaPath } from '@/lib/media';
import BrandImage from '@/components/ui/BrandImage';
import { NAV_ITEMS, NAV_GROUPS, pageTitle } from '@/config/navigation';

function BrandLogo() {
  const { data } = useSettingsQuery();
  const name = data?.facility_name?.trim() || BRAND.name;
  const logo = mediaPath(data?.logo);
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-palm-700 text-gold-400 shadow-md shadow-palm-950/30">
        <BrandImage
          uploaded={logo}
          className="h-full w-full object-cover"
          fallback={
            <svg viewBox="0 0 64 64" className="h-6 w-6" fill="currentColor">
              <path d="M32 8c-1 3 .8 5.6 1.8 7-2.4-1-5.4-1-7.6.6 1 4.8 5 8.4 9.4 8.4 5 0 9-3.8 9.6-8.8-2.2-1.4-5-1.6-7.4-.6.8-2.4.8-4.8-.2-6.6z" />
              <rect x="30" y="26" width="4" height="22" rx="2" />
              <ellipse cx="24" cy="46" rx="6" ry="8" />
              <ellipse cx="40" cy="46" rx="6" ry="8" />
            </svg>
          }
        />
      </div>
      <div className="min-w-0">
        <p className="truncate text-base font-bold leading-tight text-cream-50">{name}</p>
        <p className="text-[11px] text-palm-200">{BRAND.tagline}</p>
      </div>
    </div>
  );
}

function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const location = useLocation();
  return (
    <nav className="no-scrollbar flex-1 overflow-y-auto px-3 py-4">
      {NAV_GROUPS.map((group) => {
        const items = NAV_ITEMS.filter((i) => i.group === group);
        if (!items.length) return null;
        return (
          <div key={group} className="mb-4">
            <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-palm-400">{group}</p>
            <div className="space-y-0.5">
              {items.map((item) => {
                const Icon = item.icon;
                const active =
                  item.path === '/' ? location.pathname === '/' : location.pathname.startsWith(item.path);
                return (
                  <RouterNavLink
                    key={item.path}
                    to={item.path}
                    end={item.path === '/'}
                    onClick={onNavigate}
                    className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200 ${
                      active
                        ? 'bg-gradient-to-l from-palm-600 to-palm-500/70 text-cream-50 shadow-lg shadow-palm-950/30'
                        : 'text-palm-100 hover:-translate-x-0.5 hover:bg-palm-700/50 hover:text-cream-50'
                    }`}
                  >
                    <Icon
                      className={`h-[18px] w-[18px] transition-transform group-hover:scale-110 ${
                        active ? 'text-gold-300' : 'text-palm-300 group-hover:text-cream-50'
                      }`}
                    />
                    <span className="flex-1 text-right">{item.label}</span>
                    {active && (
                      <span className="h-1.5 w-1.5 rounded-full bg-gold-300 shadow-[0_0_8px_rgba(221,191,99,0.9)]" />
                    )}
                  </RouterNavLink>
                );
              })}
            </div>
          </div>
        );
      })}
    </nav>
  );
}

function LogoutButton({ className = '' }: { className?: string }) {
  const { logout } = useAuth();
  return (
    <button onClick={logout} className={className}>
      <LogOut className="h-4 w-4" />
      تسجيل الخروج
    </button>
  );
}

// شريط التنقل السفلي على الموبايل (زي التطبيقات)
const QUICK = [
  { path: '/', label: 'الرئيسية', icon: LayoutDashboard },
  { path: '/receipts', label: 'الوارد', icon: PackagePlus },
  { path: '/issues', label: 'الصادر', icon: PackageMinus },
  { path: '/inventory', label: 'المخزن', icon: Warehouse },
];

function BottomNav({ onMore }: { onMore: () => void }) {
  const { pathname } = useLocation();
  const isActive = (p: string) => (p === '/' ? pathname === '/' : pathname.startsWith(p));

  return (
    <nav
      aria-label="التنقل السريع"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-sage-200 bg-white/90 backdrop-blur-xl lg:hidden"
    >
      <div className="grid grid-cols-5">
        {QUICK.map((q) => {
          const Icon = q.icon;
          const active = isActive(q.path);
          return (
            <RouterNavLink
              key={q.path}
              to={q.path}
              end={q.path === '/'}
              className="flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium"
            >
              <span
                className={`flex h-8 w-14 items-center justify-center rounded-full transition-all duration-300 ${
                  active ? 'scale-105 bg-palm-100 text-palm-700' : 'text-sage-500'
                }`}
              >
                <Icon className="h-5 w-5" />
              </span>
              <span className={active ? 'text-palm-800' : 'text-sage-500'}>{q.label}</span>
            </RouterNavLink>
          );
        })}
        <button onClick={onMore} className="flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium">
          <span className="flex h-8 w-14 items-center justify-center rounded-full text-sage-500">
            <LayoutGrid className="h-5 w-5" />
          </span>
          <span className="text-sage-500">المزيد</span>
        </button>
      </div>
    </nav>
  );
}

export default function DashboardLayout({ children }: { children?: ReactNode }) {
  const { user } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const location = useLocation();
  const meta = pageTitle(location.pathname);

  return (
    <div className="min-h-screen">
      {/* السايدبار (شاشات كبيرة) */}
      <aside className="fixed inset-y-0 right-0 z-30 hidden w-64 flex-col print:!hidden bg-gradient-to-b from-palm-800 via-palm-800 to-palm-900 shadow-xl lg:flex">
        <div className="border-b border-palm-700/60 px-5 py-5">
          <BrandLogo />
        </div>
        <SidebarNav />
        <div className="border-t border-palm-700/60 px-4 py-3">
          <LogoutButton className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-palm-100 transition-colors hover:bg-palm-700/60 hover:text-cream-50" />
        </div>
      </aside>

      {/* قايمة الموبايل الكاملة */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-palm-950/50 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <div className="absolute inset-y-0 right-0 flex w-72 max-w-[85%] animate-slide-in-right flex-col bg-gradient-to-b from-palm-800 to-palm-900">
            <div className="flex items-center justify-between border-b border-palm-700/60 px-5 py-5">
              <BrandLogo />
              <button
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-1.5 text-palm-200 hover:bg-palm-700"
                aria-label="إغلاق القائمة"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <SidebarNav onNavigate={() => setMobileOpen(false)} />
            <div className="border-t border-palm-700/60 px-4 py-3">
              <LogoutButton className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-palm-100 hover:bg-palm-700/60" />
            </div>
          </div>
        </div>
      )}

      <div className="lg:pr-64 print:!pr-0">
        <header className="sticky top-0 z-20 print:hidden border-b border-sage-200/70 bg-cream-50/80 backdrop-blur-xl">
          <div className="flex items-center justify-between gap-4 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setMobileOpen(true)}
                className="rounded-xl p-2 text-palm-700 transition-colors hover:bg-sage-100 lg:hidden"
                aria-label="القائمة"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <h1 className="text-lg font-bold text-palm-900">{meta.title}</h1>
                <div className="hidden items-center gap-1.5 text-xs text-sage-500 sm:flex">
                  <span>الرئيسية</span>
                  <ChevronLeft className="h-3 w-3" />
                  <span className="font-medium text-palm-700">{meta.crumb}</span>
                </div>
              </div>
            </div>

            {/* قايمة المستخدم */}
            <div className="relative">
              <button
                onClick={() => setUserMenuOpen((s) => !s)}
                aria-haspopup="menu"
                aria-expanded={userMenuOpen}
                className="flex items-center gap-2.5 rounded-xl border border-sage-200 bg-white px-2.5 py-1.5 transition-all hover:-translate-y-0.5 hover:shadow-md"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-palm-500 to-palm-700 text-sm font-bold text-cream-50">
                  {user?.name?.charAt(0) ?? '؟'}
                </div>
                <div className="hidden text-right sm:block">
                  <p className="text-sm font-semibold leading-tight text-palm-900">{user?.name}</p>
                  <p className="text-[11px] text-sage-500" dir="ltr">
                    @{user?.username}
                  </p>
                </div>
              </button>
              {userMenuOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setUserMenuOpen(false)} />
                  <div
                    role="menu"
                    className="absolute left-0 top-full z-20 mt-2 w-48 animate-scale-in rounded-2xl border border-sage-200 bg-white p-1.5 shadow-card-hover"
                  >
                    <RouterNavLink
                      to="/account"
                      role="menuitem"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-palm-800 hover:bg-sage-50"
                    >
                      <UserCircle className="h-4 w-4 text-sage-500" />
                      حسابي
                    </RouterNavLink>
                    <LogoutButton className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50" />
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* pb-28 على الموبايل: علشان الشريط السفلي ما يغطيش آخر المحتوى */}
        <main className="px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:pb-8 print:!p-0">
          {/* key = الرابط: كل صفحة بتدخل بحركة ناعمة */}
          <div key={location.pathname} className="animate-fade-in">
            {children ?? <Outlet />}
          </div>
        </main>
      </div>

      <div className="print:hidden">
        <BottomNav onMore={() => setMobileOpen(true)} />
      </div>
    </div>
  );
}