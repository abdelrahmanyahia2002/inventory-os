import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider, QueryCache } from '@tanstack/react-query';
import { Toaster, toast } from 'react-hot-toast';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import AppLayout from './components/layout/AppLayout';
import Spinner from './components/ui/Spinner';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import ProductsPage from './pages/ProductsPage';
import StockPage from './pages/StockPage';
import MovementsPage from './pages/MovementsPage';
import PurchaseOrdersPage from './pages/PurchaseOrdersPage';
import SalesOrdersPage from './pages/SalesOrdersPage';
import AnalyticsPage from './pages/AnalyticsPage';
import AlertsPage from './pages/AlertsPage';
import NotFoundPage from './pages/NotFoundPage';

// Route-level code split: html5-qrcode + qrcode.react (barcode/QR decoding
// and rendering) are only needed on this one page, and together they're the
// single largest chunk of the bundle — not worth shipping on every route.
const ScanToCountPage = lazy(() => import('./pages/ScanToCountPage'));

function PageFallback() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <Spinner />
    </div>
  );
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 15_000,
    },
  },
  // Toast query failures, but only on a page's first load (no data ever
  // fetched yet) — a background refetch hiccup shouldn't interrupt someone
  // mid-task with a popup for data they can already see.
  queryCache: new QueryCache({
    onError: (error, query) => {
      if (query.state.dataUpdatedAt === 0) {
        toast.error(error.message || 'Failed to load data');
      }
    },
  }),
});

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Toaster
            position="top-right"
            toastOptions={{
              style: {
                background: 'var(--color-surface)',
                color: 'var(--color-ink)',
                border: '1px solid var(--color-border)',
                fontSize: '0.875rem',
                boxShadow: '0 4px 16px rgba(11,11,11,0.08)',
                maxWidth: '26rem',
              },
              success: { iconTheme: { primary: 'var(--color-good)', secondary: 'white' } },
              error: { iconTheme: { primary: 'var(--color-critical)', secondary: 'white' } },
            }}
          />
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route element={<ProtectedRoute />}>
              <Route element={<AppLayout />}>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/products" element={<ProductsPage />} />
                <Route path="/stock" element={<StockPage />} />
                <Route path="/movements" element={<MovementsPage />} />
                <Route path="/purchase-orders" element={<PurchaseOrdersPage />} />
                <Route path="/sales-orders" element={<SalesOrdersPage />} />
                <Route
                  path="/scan-to-count"
                  element={
                    <Suspense fallback={<PageFallback />}>
                      <ScanToCountPage />
                    </Suspense>
                  }
                />
                <Route path="/analytics" element={<AnalyticsPage />} />
                <Route path="/alerts" element={<AlertsPage />} />
              </Route>
            </Route>
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
