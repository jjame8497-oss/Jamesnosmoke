import { useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  ClipboardList,
  Coffee,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface LayoutProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/orders', label: 'Orders', icon: ClipboardList, end: false },
  { to: '/menu', label: 'Menu Items', icon: UtensilsCrossed, end: false },
  { to: '/customers', label: 'Customers', icon: Users, end: false },
  { to: '/reports', label: 'Sales Report', icon: BarChart3, end: false },
];

export function Layout({ title, subtitle, action, children }: LayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  const renderNavLinks = (onNavigate?: () => void) => (
    <nav className="flex-1 px-3 py-4 space-y-1" aria-label="Main navigation">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-amber-50 text-amber-900 border border-amber-200/80'
                  : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 border border-transparent'
              }`
            }
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span>{item.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-900 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[252px] lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-white border-r border-neutral-200">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-neutral-200 shrink-0">
          <div className="w-8 h-8 rounded-lg bg-amber-800 text-white flex items-center justify-center shrink-0">
            <Coffee className="w-4 h-4" />
          </div>
          <span className="font-bold text-base tracking-tight text-neutral-900 whitespace-nowrap">
            Coffee Shop Orders
          </span>
        </div>

        {renderNavLinks()}

        <div className="p-4 border-t border-neutral-200 space-y-3">
          {user?.email && (
            <div className="px-2">
              <div className="text-xs text-neutral-500">Signed in as</div>
              <div className="text-xs font-medium text-neutral-900 truncate" title={user.email}>
                {user.email}
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium text-neutral-700 bg-white border border-neutral-200 rounded-lg hover:bg-neutral-100 hover:text-neutral-900 transition-colors whitespace-nowrap cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="lg:hidden sticky top-0 z-30 h-14 bg-white border-b border-neutral-200 px-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            className="p-2 -ml-2 text-neutral-700 hover:text-neutral-900 rounded-lg hover:bg-neutral-100 cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-bold text-sm tracking-tight text-neutral-900 truncate">
            Coffee Shop Orders
          </span>
        </div>
        {location.pathname !== '/orders' && (
          <button
            type="button"
            onClick={() => navigate('/orders?new=1')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-amber-800 rounded-lg hover:bg-amber-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Order</span>
          </button>
        )}
      </header>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[85vw] bg-white h-full flex flex-col border-r border-neutral-200 z-50">
            <div className="h-14 px-4 flex items-center justify-between border-b border-neutral-200">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-md bg-amber-800 text-white flex items-center justify-center">
                  <Coffee className="w-4 h-4" />
                </div>
                <span className="font-bold text-sm text-neutral-900">Coffee Shop Orders</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 text-neutral-600 hover:text-neutral-900 rounded-lg hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {renderNavLinks(() => setMobileOpen(false))}

            <div className="p-4 border-t border-neutral-200 space-y-3">
              {user?.email && (
                <div className="px-2">
                  <div className="text-xs text-neutral-500">Signed in as</div>
                  <div className="text-xs font-medium text-neutral-900 truncate">{user.email}</div>
                </div>
              )}
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium text-neutral-700 bg-white border border-neutral-200 rounded-lg hover:bg-neutral-100 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>Logout</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="hidden lg:flex h-16 px-8 items-center justify-between gap-6 bg-white border-b border-neutral-200 shrink-0">
          <div className="min-w-0">
            <h1 className="text-lg font-bold text-neutral-900 truncate">{title}</h1>
            {subtitle && <p className="text-xs text-neutral-500 truncate">{subtitle}</p>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <div className="lg:hidden mb-5 flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-xl font-bold text-neutral-900">{title}</h1>
              {subtitle && <p className="text-xs text-neutral-500 mt-0.5">{subtitle}</p>}
            </div>
            {action && <div className="shrink-0">{action}</div>}
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}
