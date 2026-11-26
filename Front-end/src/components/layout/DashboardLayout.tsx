import { useState, type ReactNode } from 'react';
import { Menu, Bell, LogOut, Search, ChevronLeft, X } from 'lucide-react';
import { useAuth } from '@/store/AuthContext';
import { NAV_ITEMS, PAGE_TITLES, type NavItem } from '@/config/navigation';
import { ROLE_LABEL } from '@/lib/inventory';

interface DashboardLayoutProps {
  active: string;
  onNavigate: (id: string) => void;
  children: ReactNode;
}

function BrandLogo() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-palm-700 text-gold-400 shadow-sm">
        <svg viewBox="0 0 64 64" className="h-6 w-6" fill="currentColor">
          <path d="M32 8c-1 3 .8 5.6 1.8 7-2.4-1-5.4-1-7.6.6 1 4.8 5 8.4 9.4 8.4 5 0 9-3.8 9.6-8.8-2.2-1.4-5-1.6-7.4-.6.8-2.4.8-4.8-.2-6.6z" />
          <rect x="30" y="26" width="4" height="22" rx="2" />
          <ellipse cx="24" cy="46" rx="6" ry="8" />
          <ellipse cx="40" cy="46" rx="6" ry="8" />
        </svg>
      </div>
      <div>
        <h1 className="text-base font-bold leading-tight text-cream-50">مخزن التمور</h1>
        <p className="text-[11px] text-palm-200">إدارة المخزون</p>
      </div>
    </div>
  );
}

function NavLink({ item, active, onClick }: { item: NavItem; active: boolean; onClick: () => void }) {
  const Icon = item.icon;
  return (
    <button
      onClick={onClick}
      className={`group flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all ${
        active
          ? 'bg-palm-600 text-cream-50 shadow-sm'
          : 'text-palm-100 hover:bg-palm-700/60 hover:text-cream-50'
      }`}
    >
      <Icon className={`h-[18px] w-[18px] ${active ? 'text-gold-300' : 'text-palm-300 group-hover:text-cream-50'}`} />
      <span className="flex-1 text-right">{item.label}</span>
      {active && <ChevronLeft className="h-4 w-4 text-gold-300" />}
    </button>
  );
}

export default function DashboardLayout({ active, onNavigate, children }: DashboardLayoutProps) {
  const { user, logout } = useAuth();
  console.log("user:", user);
  const [mobileOpen, setMobileOpen] = useState(false);
  const meta = PAGE_TITLES[active] ?? { title: '', crumb: '' };

  // Group nav items
  const groups: Record<string, NavItem[]> = {};
  for (const item of NAV_ITEMS) {
    const g = item.group ?? '';
    (groups[g] ??= []).push(item);
  }

  function go(id: string) {
    onNavigate(id);
    setMobileOpen(false);
  }

  return (
    <div className="min-h-screen bg-cream-100">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 right-0 z-30 hidden w-64 flex-col bg-palm-800 lg:flex">
        <div className="border-b border-palm-700/60 px-5 py-5">
          <BrandLogo />
        </div>
        <nav className="no-scrollbar flex-1 overflow-y-auto px-3 py-4">
          {Object.entries(groups).map(([group, items]) => (
            <div key={group} className="mb-4">
              <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-palm-400">{group}</p>
              <div className="space-y-0.5">
                {items.map((item) => (
                  <NavLink key={item.id} item={item} active={active === item.id || active === `${item.id}-detail`} onClick={() => go(item.id)} />
                ))}
              </div>
            </div>
          ))}
        </nav>
        <div className="border-t border-palm-700/60 px-4 py-3">
          <button onClick={logout} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-palm-100 transition-colors hover:bg-palm-700/60 hover:text-cream-50">
            <LogOut className="h-4 w-4" />
            تسجيل الخروج
          </button>
        </div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-palm-950/50 backdrop-blur-sm animate-fade-in" onClick={() => setMobileOpen(false)} />
          <div className="absolute inset-y-0 right-0 flex w-72 max-w-[85%] flex-col bg-palm-800 animate-slide-in">
            <div className="flex items-center justify-between border-b border-palm-700/60 px-5 py-5">
              <BrandLogo />
              <button onClick={() => setMobileOpen(false)} className="rounded-lg p-1.5 text-palm-200 hover:bg-palm-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="no-scrollbar flex-1 overflow-y-auto px-3 py-4">
              {Object.entries(groups).map(([group, items]) => (
                <div key={group} className="mb-4">
                  <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-palm-400">{group}</p>
                  <div className="space-y-0.5">
                    {items.map((item) => (
                      <NavLink key={item.id} item={item} active={active === item.id || active === `${item.id}-detail`} onClick={() => go(item.id)} />
                    ))}
                  </div>
                </div>
              ))}
            </nav>
            <div className="border-t border-palm-700/60 px-4 py-3">
              <button onClick={logout} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-palm-100 hover:bg-palm-700/60">
                <LogOut className="h-4 w-4" />
                تسجيل الخروج
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main content */}
      <div className="lg:pr-64">
        {/* Top bar */}
        <header className="sticky top-0 z-20 border-b border-sage-200 bg-cream-50/90 backdrop-blur-md">
          <div className="flex items-center justify-between gap-4 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setMobileOpen(true)}
                className="rounded-lg p-2 text-palm-700 transition-colors hover:bg-sage-100 lg:hidden"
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

            <div className="flex items-center gap-2 sm:gap-3">
              {/* Search (decorative) */}
              <div className="hidden items-center rounded-lg border border-sage-200 bg-white px-3 py-2 md:flex">
                <Search className="h-4 w-4 text-sage-400" />
                <input
                  type="text"
                  placeholder="بحث سريع…"
                  className="w-44 border-0 bg-transparent p-0 pr-2 text-sm text-palm-800 placeholder:text-sage-400 focus:outline-none focus:ring-0"
                />
              </div>

              {/* Notifications */}
              <button className="relative rounded-lg p-2 text-palm-700 transition-colors hover:bg-sage-100">
                <Bell className="h-5 w-5" />
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-gold-500 ring-2 ring-cream-50" />
              </button>

              {/* User */}
              <div className="flex items-center gap-2.5 rounded-lg border border-sage-200 bg-white px-2.5 py-1.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-palm-700 text-sm font-bold text-cream-50">
                  {user?.displayName?.charAt(0) ?? '؟'}
                </div>
                <div className="hidden text-right sm:block">
                  <p className="text-sm font-semibold leading-tight text-palm-900">{user?.displayName}</p>
                  <p className="text-[11px] text-sage-500">{user ? ROLE_LABEL[user.role] : ''}</p>
                </div>
                <button
                  onClick={logout}
                  className="rounded-md p-1.5 text-sage-500 transition-colors hover:bg-sage-100 hover:text-red-600"
                  title="تسجيل الخروج"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </header>

        <main className="px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
