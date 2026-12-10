import { useState, type ReactNode } from 'react';
import { NavLink as RouterNavLink, Outlet, useLocation } from 'react-router-dom';
import { Menu, LogOut, ChevronLeft, X, UserCircle } from 'lucide-react';
import { useAuth } from '@/store/AuthContext';
import { NAV_ITEMS, NAV_GROUPS, pageTitle } from '@/config/navigation';
import { useSettingsQuery } from '@/api/hooks';
import { BRAND } from '@/config/brand';
import { mediaPath } from '@/lib/media';

function BrandLogo() {
  const { data } = useSettingsQuery();
  const name = data?.facility_name?.trim() || BRAND.name;
  const logo = mediaPath(data?.logo);
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-palm-700 text-gold-400 shadow-sm">
        {logo ? (
          <img src={logo} alt="" className="h-full w-full object-cover" />
        ) : (
          <svg viewBox="0 0 64 64" className="h-6 w-6" fill="currentColor">
            <path d="M32 8c-1 3 .8 5.6 1.8 7-2.4-1-5.4-1-7.6.6 1 4.8 5 8.4 9.4 8.4 5 0 9-3.8 9.6-8.8-2.2-1.4-5-1.6-7.4-.6.8-2.4.8-4.8-.2-6.6z" />
            <rect x="30" y="26" width="4" height="22" rx="2" />
            <ellipse cx="24" cy="46" rx="6" ry="8" />
            <ellipse cx="40" cy="46" rx="6" ry="8" />
          </svg>
        )}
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
                  item.path === '/'
                    ? location.pathname === '/'
                    : location.pathname.startsWith(item.path);
                return (
                  <RouterNavLink
                    key={item.path}
                    to={item.path}
                    end={item.path === '/'}
                    onClick={onNavigate}
                    className={`group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all ${
                      active
                        ? 'bg-palm-600 text-cream-50 shadow-sm'
                        : 'text-palm-100 hover:bg-palm-700/60 hover:text-cream-50'
                    }`}
                  >
                    <Icon className={`h-[18px] w-[18px] ${active ? 'text-gold-300' : 'text-palm-300 group-hover:text-cream-50'}`} />
                    <span className="flex-1 text-right">{item.label}</span>
                    {active && <ChevronLeft className="h-4 w-4 text-gold-300" />}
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

export default function DashboardLayout({ children }: { children?: ReactNode }) {
  const { user } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const location = useLocation();
  const meta = pageTitle(location.pathname);

  return (
    <div className="min-h-screen bg-cream-100">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 right-0 z-30 hidden w-64 flex-col bg-palm-800 lg:flex">
        <div className="border-b border-palm-700/60 px-5 py-5">
          <BrandLogo />
        </div>
        <SidebarNav />
        <div className="border-t border-palm-700/60 px-4 py-3">
          <LogoutButton className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-palm-100 transition-colors hover:bg-palm-700/60 hover:text-cream-50" />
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
            <SidebarNav onNavigate={() => setMobileOpen(false)} />
            <div className="border-t border-palm-700/60 px-4 py-3">
              <LogoutButton className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-palm-100 hover:bg-palm-700/60" />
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

            {/* User menu */}
            <div className="relative">
              <button
                onClick={() => setUserMenuOpen((s) => !s)}
                className="flex items-center gap-2.5 rounded-lg border border-sage-200 bg-white px-2.5 py-1.5 transition-colors hover:bg-sage-50"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-palm-700 text-sm font-bold text-cream-50">
                  {user?.name?.charAt(0) ?? '؟'}
                </div>
                <div className="hidden text-right sm:block">
                  <p className="text-sm font-semibold leading-tight text-palm-900">{user?.name}</p>
                  <p className="text-[11px] text-sage-500">@{user?.username}</p>
                </div>
              </button>
              {userMenuOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setUserMenuOpen(false)} />
                  <div className="absolute left-0 top-full z-20 mt-2 w-44 rounded-xl border border-sage-200 bg-white py-1.5 shadow-card animate-scale-in">
                    <RouterNavLink
                      to="/account"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3.5 py-2.5 text-sm font-medium text-palm-800 hover:bg-sage-50"
                    >
                      <UserCircle className="h-4 w-4 text-sage-500" />
                      حسابي
                    </RouterNavLink>
                    <div className="my-1 border-t border-sage-100" />
                    <UserMenuLogout />
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        <main className="px-4 py-6 sm:px-6 lg:px-8">
          <div key={location.pathname} className="animate-fade-in">
            {children ?? <Outlet />}
          </div>
        </main>
      </div>
    </div>
  );
}

function UserMenuLogout() {
  const { logout } = useAuth();
  return (
    <button
      onClick={logout}
      className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-right text-sm font-medium text-red-600 hover:bg-red-50"
    >
      <LogOut className="h-4 w-4" />
      تسجيل الخروج
    </button>
  );
}
