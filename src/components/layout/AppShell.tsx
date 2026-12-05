import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Factory,
  FileCheck2,
  Home,
  LogOut,
  Menu,
  Package,
  Search,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Truck,
  UserCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../../features/auth/AuthProvider';
import { ROLE_LABELS_AR } from '../../features/auth/permissions';
import { APP_ROUTES, resolveRouteTitle } from './navigation';
import { QuickSerialLookupModal } from './QuickSerialLookupModal';

const ROUTE_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  '/': Home,
  '/cash-sale': ShoppingCart,
  '/orders': ShoppingBag,
  '/manufacturing': Factory,
  '/inventory': Package,
  '/purchases': Truck,
  '/warranty': ShieldCheck,
  '/eta': FileCheck2,
};

export interface AppShellProps {
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const { session, hasPermission, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [headerSearch, setHeaderSearch] = useState('');
  const [lookupOpen, setLookupOpen] = useState(false);
  const [lookupSeed, setLookupSeed] = useState('');
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);

  const pageTitle = resolveRouteTitle(location.pathname);

  useEffect(() => {
    setMoreSheetOpen(false);
  }, [location.pathname]);

  // Hide mobile bottom tab bar when virtual keyboard is open
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const checkViewport = () => {
      if (window.innerWidth >= 1024) {
        setIsKeyboardOpen(false);
        return;
      }
      if (window.visualViewport) {
        setIsKeyboardOpen(window.visualViewport.height < window.innerHeight * 0.78);
      }
    };

    const handleFocusIn = (e: FocusEvent) => {
      if (window.innerWidth >= 1024) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        setIsKeyboardOpen(true);
      }
    };

    const handleFocusOut = () => {
      if (window.innerWidth >= 1024) return;
      setTimeout(() => {
        const activeTag = document.activeElement?.tagName;
        if (activeTag !== 'INPUT' && activeTag !== 'TEXTAREA' && activeTag !== 'SELECT') {
          setIsKeyboardOpen(false);
        }
      }, 60);
    };

    window.visualViewport?.addEventListener('resize', checkViewport);
    window.addEventListener('resize', checkViewport);
    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', handleFocusOut);
    return () => {
      window.visualViewport?.removeEventListener('resize', checkViewport);
      window.removeEventListener('resize', checkViewport);
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
    };
  }, []);

  const handleGlobalSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLookupSeed(headerSearch.trim());
    setLookupOpen(true);
  };

  const handleSwitchUser = async () => {
    await logout();
    navigate('/login');
  };

  const primaryNavRoutes = APP_ROUTES.filter((route) => {
    if (!route.requiredPermissions || route.requiredPermissions.length === 0) return true;
    return hasPermission(route.requiredPermissions);
  });

  const secondaryMobileRoutes = primaryNavRoutes.filter((r) =>
    ['/orders', '/inventory', '/purchases', '/eta'].includes(r.path),
  );

  return (
    <div className="min-h-dvh bg-[#F8FAFC] text-[#0F172A]">
      {/* Desktop Header (>=1024px) — Deep Teal, 3 zones */}
      <header className="sticky top-0 z-30 hidden h-14 items-center justify-between gap-6 border-b border-[#115E59] bg-[#0F766E] px-6 text-white lg:flex">
        <Link
          to="/"
          className="shrink-0 whitespace-nowrap text-base font-bold tracking-tight text-white"
        >
          المبرد المصري
        </Link>

        <form onSubmit={handleGlobalSearchSubmit} className="w-full max-w-md">
          <label htmlFor="desktop-global-serial-search" className="sr-only">
            بحث سريع بالسيريال
          </label>
          <div className="relative flex items-center">
            <Search
              className="pointer-events-none absolute right-3 h-4 w-4 text-white/75"
              aria-hidden="true"
            />
            <input
              id="desktop-global-serial-search"
              type="text"
              dir={headerSearch ? 'ltr' : 'rtl'}
              value={headerSearch}
              onChange={(e) => setHeaderSearch(e.target.value)}
              placeholder="ابحث برقم السيريال مثل DF-150-2026-0412"
              className={`h-9 w-full rounded-lg border border-white/20 bg-white/10 pr-9 pl-3 text-xs text-white placeholder:text-white/75 focus:border-white focus:bg-white/15 focus:outline-none ${
                headerSearch ? 'text-left font-mono-tabular' : 'text-right'
              }`}
            />
          </div>
        </form>

        <div className="flex shrink-0 items-center gap-3">
          {hasPermission('sale.create') ? (
            <Link
              to="/cash-sale"
              className="inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-lg bg-white px-4 py-2 text-sm font-bold text-[#0F766E] transition-colors hover:bg-[#F8FAFC]"
            >
              <ShoppingCart className="h-4 w-4" aria-hidden="true" />
              <span>بيع نقدي سريع</span>
            </Link>
          ) : (
            <Link
              to="/manufacturing"
              className="inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-lg bg-white px-4 py-2 text-sm font-bold text-[#0F766E] transition-colors hover:bg-[#F8FAFC]"
            >
              <Factory className="h-4 w-4" aria-hidden="true" />
              <span>طابور التصنيع</span>
            </Link>
          )}
        </div>
      </header>

      {/* Mobile Top Bar (<1024px) — strictly 52px */}
      <header className="sticky top-0 z-30 flex h-[52px] items-center justify-between gap-2 border-b border-[#115E59] bg-[#0F766E] px-2 text-white lg:hidden">
        <button
          type="button"
          onClick={() => setMoreSheetOpen(true)}
          aria-label="القائمة"
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-white hover:bg-[#115E59]"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>

        <span className="truncate text-sm font-bold text-white">{pageTitle}</span>

        <button
          type="button"
          onClick={() => {
            setLookupSeed('');
            setLookupOpen(true);
          }}
          aria-label="بحث بالسيريال"
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-white hover:bg-[#115E59]"
        >
          <Search className="h-5 w-5" aria-hidden="true" />
        </button>
      </header>

      {/* Body Grid: Fixed RTL Sidebar on Desktop + Main Workspace Canvas */}
      <div className="flex min-h-[calc(100dvh-52px)] lg:min-h-[calc(100dvh-56px)]">
        {/* Desktop Sidebar (256px) */}
        <aside
          aria-label="القائمة الرئيسية"
          className="hidden w-64 shrink-0 flex-col justify-between border-l border-[#E2E8F0] bg-white lg:sticky lg:top-14 lg:flex lg:h-[calc(100dvh-56px)]"
        >
          <nav className="space-y-1 p-3">
            {APP_ROUTES.map((route) => {
              const Icon = ROUTE_ICONS[route.path] ?? Home;
              const allowed =
                !route.requiredPermissions ||
                route.requiredPermissions.length === 0 ||
                hasPermission(route.requiredPermissions);

              if (!allowed) {
                return null;
              }

              return (
                <NavLink
                  key={route.path}
                  to={route.path}
                  end={route.path === '/'}
                  className={({ isActive }) =>
                    `flex min-h-[44px] items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                      isActive
                        ? 'bg-[#0F766E]/10 text-[#0F766E]'
                        : 'text-[#0F172A] hover:bg-[#F8FAFC] hover:text-[#0F766E]'
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{route.arabicTitle}</span>
                </NavLink>
              );
            })}
          </nav>

          {session && (
            <div className="border-t border-[#E2E8F0] p-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0F766E]/10 text-[#0F766E]">
                  <UserCheck className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold text-[#0F172A]">
                    {session.displayNameAr}
                  </div>
                  <div className="text-xs text-[#64748B]">{ROLE_LABELS_AR[session.role]}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleSwitchUser()}
                className="mt-3 flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A] hover:border-[#0F766E] hover:text-[#0F766E]"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>تبديل الدور / تسجيل الخروج</span>
              </button>
            </div>
          )}
        </aside>

        {/* Main Workspace Canvas */}
        <main
          className={`min-w-0 flex-1 px-4 py-5 sm:px-6 lg:px-8 ${
            isKeyboardOpen ? 'pb-6' : 'pb-20 lg:pb-8'
          }`}
        >
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (<1024px) — strictly 56px, hidden when keyboard is open */}
      {!isKeyboardOpen && (
        <nav
          aria-label="التنقل السريع"
          className="fixed right-0 bottom-0 left-0 z-30 grid h-[56px] grid-cols-5 border-t border-[#E2E8F0] bg-white lg:hidden"
        >
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
                isActive ? 'text-[#0F766E]' : 'text-[#64748B]'
              }`
            }
          >
            <Home className="h-5 w-5" aria-hidden="true" />
            <span>الرئيسية</span>
          </NavLink>

          {hasPermission('sale.create') ? (
            <NavLink
              to="/cash-sale"
              className={({ isActive }) =>
                `flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
                  isActive ? 'text-[#0F766E]' : 'text-[#64748B]'
                }`
              }
            >
              <ShoppingCart className="h-5 w-5" aria-hidden="true" />
              <span>بيع نقدي</span>
            </NavLink>
          ) : (
            <NavLink
              to="/inventory"
              className={({ isActive }) =>
                `flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
                  isActive ? 'text-[#0F766E]' : 'text-[#64748B]'
                }`
              }
            >
              <Package className="h-5 w-5" aria-hidden="true" />
              <span>المخزون</span>
            </NavLink>
          )}

          {hasPermission(['mo.create', 'mo.complete']) ? (
            <NavLink
              to="/manufacturing"
              className={({ isActive }) =>
                `flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
                  isActive ? 'text-[#0F766E]' : 'text-[#64748B]'
                }`
              }
            >
              <Factory className="h-5 w-5" aria-hidden="true" />
              <span>التصنيع</span>
            </NavLink>
          ) : (
            <NavLink
              to="/orders"
              className={({ isActive }) =>
                `flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
                  isActive ? 'text-[#0F766E]' : 'text-[#64748B]'
                }`
              }
            >
              <ShoppingBag className="h-5 w-5" aria-hidden="true" />
              <span>المبيعات</span>
            </NavLink>
          )}

          <NavLink
            to="/warranty"
            className={({ isActive }) =>
              `flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
                isActive ? 'text-[#0F766E]' : 'text-[#64748B]'
              }`
            }
          >
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            <span>الضمان</span>
          </NavLink>

          <button
            type="button"
            onClick={() => setMoreSheetOpen(true)}
            className="flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-[#64748B] hover:text-[#0F766E]"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
            <span>المزيد</span>
          </button>
        </nav>
      )}

      {/* Mobile More / Secondary Modules Bottom Sheet */}
      {moreSheetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="المزيد من الأقسام"
          className="fixed inset-0 z-40 flex items-end bg-slate-900/50 lg:hidden"
        >
          <div className="w-full rounded-t-2xl border-t border-[#E2E8F0] bg-white p-4 pb-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <div>
                <h2 className="text-base font-bold text-[#0F172A]">أقسام النظام</h2>
                {session && (
                  <p className="text-xs text-[#64748B]">
                    {session.displayNameAr} · {ROLE_LABELS_AR[session.role]}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setMoreSheetOpen(false)}
                aria-label="إغلاق القائمة"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#64748B]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              {(secondaryMobileRoutes.length > 0 ? secondaryMobileRoutes : primaryNavRoutes).map(
                (route) => {
                  const Icon = ROUTE_ICONS[route.path] ?? Package;
                  return (
                    <Link
                      key={route.path}
                      to={route.path}
                      className="flex min-h-[48px] items-center gap-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 text-sm font-semibold text-[#0F172A] hover:border-[#0F766E] hover:text-[#0F766E]"
                    >
                      <Icon className="h-4 w-4 shrink-0 text-[#0F766E]" aria-hidden="true" />
                      <span className="truncate">{route.arabicTitle}</span>
                    </Link>
                  );
                },
              )}
            </div>

            <button
              type="button"
              onClick={() => void handleSwitchUser()}
              className="mt-4 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-semibold text-[#DC2626]"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>تبديل الدور / تسجيل الخروج</span>
            </button>
          </div>
        </div>
      )}

      <QuickSerialLookupModal
        isOpen={lookupOpen}
        initialSerial={lookupSeed}
        onClose={() => setLookupOpen(false)}
      />
    </div>
  );
};
