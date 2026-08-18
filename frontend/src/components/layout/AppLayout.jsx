import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import Sidebar from './Sidebar';
import Topbar from './Topbar';
import { listAlerts } from '../../api/alerts';

const TITLES = {
  '/': 'Dashboard',
  '/products': 'Products',
  '/stock': 'Stock by Warehouse',
  '/movements': 'Movements',
  '/purchase-orders': 'Purchase Orders',
  '/sales-orders': 'Sales Orders',
  '/scan-to-count': 'Scan to Count',
  '/analytics': 'Analytics',
  '/alerts': 'Reorder Alerts',
};

export default function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  const { data: openAlerts = [] } = useQuery({
    queryKey: ['alerts', { status: 'open' }],
    queryFn: () => listAlerts({ status: 'open' }),
    refetchInterval: 60_000,
  });

  return (
    <div className="flex min-h-screen bg-page">
      <Sidebar
        openAlertCount={openAlerts.length}
        mobileOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
      />
      <div className="flex min-h-screen flex-1 flex-col md:pl-0">
        <Topbar
          onMenuClick={() => setMobileOpen(true)}
          openAlertCount={openAlerts.length}
          title={TITLES[location.pathname]}
        />
        <main className="flex-1 px-4 py-6 md:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
