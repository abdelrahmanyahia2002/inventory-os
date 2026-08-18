import { useState } from 'react';
import { useLocation, useNavigate, Navigate } from 'react-router-dom';
import { Boxes, LogIn, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../hooks/useAuth';
import Button from '../components/ui/Button';
import { Field, Input } from '../components/ui/Field';

const DEMO_ACCOUNTS = [
  { role: 'Admin', email: 'admin@inventoryapp.test', password: 'Admin123!' },
  { role: 'Warehouse staff', email: 'staff@inventoryapp.test', password: 'Staff123!' },
  { role: 'Viewer', email: 'viewer@inventoryapp.test', password: 'Viewer123!' },
];

export default function LoginPage() {
  const { isAuthenticated, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (isAuthenticated) {
    return <Navigate to={location.state?.from?.pathname || '/'} replace />;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await login(email, password);
      toast.success(`Welcome back, ${user.name.split(' ')[0]}`);
      navigate(location.state?.from?.pathname || '/', { replace: true });
    } catch (err) {
      setError(err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  function fillDemo(account) {
    setEmail(account.email);
    setPassword(account.password);
    setError('');
  }

  return (
    <div className="flex min-h-screen bg-page">
      <div className="hidden w-1/2 flex-col justify-between bg-sidebar p-10 text-sidebar-ink lg:flex">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent text-accent-ink">
            <Boxes size={20} />
          </div>
          <span className="text-lg font-semibold">Inventory OS</span>
        </div>
        <div className="max-w-md">
          <h1 className="text-3xl font-semibold leading-tight">
            Multi-warehouse inventory, without the spreadsheet chaos.
          </h1>
          <p className="mt-4 text-sm text-sidebar-ink-muted">
            FIFO-costed stock movements, an audit trail on every transaction, and
            an analytics layer — ABC classification, aging, turnover, and live
            valuation — built on top of a transactional MySQL schema.
          </p>
        </div>
        <p className="text-xs text-sidebar-ink-muted">
          Portfolio build · Node/Express/MySQL API · React front end
        </p>
      </div>

      <div className="flex w-full flex-col items-center justify-center px-6 py-12 lg:w-1/2">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-accent text-accent-ink">
              <Boxes size={20} />
            </div>
            <h1 className="text-lg font-semibold text-ink">Inventory OS</h1>
          </div>

          <h2 className="text-xl font-semibold text-ink">Sign in</h2>
          <p className="mt-1 text-sm text-ink-muted">Enter your credentials to access the dashboard.</p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <Field label="Email" htmlFor="email" required>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
              />
            </Field>
            <Field label="Password" htmlFor="password" required>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
            </Field>

            {error && (
              <div className="flex items-center gap-2 rounded-lg bg-critical-soft px-3 py-2 text-sm text-ink">
                <AlertCircle size={15} className="shrink-0 text-critical" />
                {error}
              </div>
            )}

            <Button type="submit" className="w-full" loading={loading}>
              <LogIn size={16} />
              Sign in
            </Button>
          </form>

          <div className="mt-8 rounded-lg border border-border bg-surface-alt p-4">
            <p className="text-xs font-medium text-ink-secondary">Demo accounts (seeded data)</p>
            <div className="mt-2.5 space-y-1.5">
              {DEMO_ACCOUNTS.map((account) => (
                <button
                  key={account.email}
                  type="button"
                  onClick={() => fillDemo(account)}
                  className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-xs hover:bg-page"
                >
                  <span className="font-medium text-ink">{account.role}</span>
                  <span className="text-ink-muted">{account.email}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
