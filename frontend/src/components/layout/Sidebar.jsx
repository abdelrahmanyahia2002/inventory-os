import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard, Package, Warehouse, ArrowLeftRight, ClipboardList, Receipt,
  ScanLine, BarChart3, Bell, LogOut, Boxes, X,
} from 'lucide-react';
import clsx from 'clsx';
import { useAuth } from '../../hooks/useAuth';
import { RoleBadge } from '../ui/Badge';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/products', label: 'Products', icon: Package },
  { to: '/stock', label: 'Stock by Warehouse', icon: Warehouse },
  { to: '/movements', label: 'Movements', icon: ArrowLeftRight },
  { to: '/purchase-orders', label: 'Purchase Orders', icon: ClipboardList },
  { to: '/sales-orders', label: 'Sales Orders', icon: Receipt },
  { to: '/scan-to-count', label: 'Scan to Count', icon: ScanLine },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/alerts', label: 'Reorder Alerts', icon: Bell },
];

export default function Sidebar({ openAlertCount = 0, mobileOpen = false, onClose }) {
  const { user, logout } = useAuth();

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-ink/40 md:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <aside
        className={clsx(
          'fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col bg-sidebar transition-transform md:static md:z-auto md:translate-x-0',
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="flex items-center justify-between px-5 py-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-accent-ink">
              <Boxes size={18} />
            </div>
            <div>
              <p className="text-sm font-semibold text-sidebar-ink">Inventory OS</p>
              <p className="text-[11px] text-sidebar-ink-muted">Multi-warehouse</p>
            </div>
          </div>
          <button
            type="button"
            className="rounded-md p-1 text-sidebar-ink-muted hover:bg-sidebar-active hover:text-sidebar-ink md:hidden"
            onClick={onClose}
            aria-label="Close menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-2">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={onClose}
              className={({ isActive }) =>
                clsx(
                  'flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-sidebar-active text-sidebar-ink'
                    : 'text-sidebar-ink-muted hover:bg-sidebar-active hover:text-sidebar-ink'
                )
              }
            >
              <span className="flex items-center gap-2.5">
                <Icon size={17} />
                {label}
              </span>
              {to === '/alerts' && openAlertCount > 0 && (
                <span className="flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-critical px-1 text-[11px] font-semibold text-white">
                  {openAlertCount > 99 ? '99+' : openAlertCount}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-white/10 px-4 py-4">
          <div className="mb-3">
            <p className="truncate text-sm font-medium text-sidebar-ink">{user?.name}</p>
            <div className="mt-1.5">
              <RoleBadge role={user?.role} />
            </div>
          </div>
          <button
            type="button"
            onClick={logout}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-sidebar-ink-muted hover:bg-sidebar-active hover:text-sidebar-ink"
          >
            <LogOut size={16} />
            Sign out
          </button>
        </div>
      </aside>
    </>
  );
}
