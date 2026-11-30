import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { Layout } from './components/Layout';
import { Spinner } from './components/ui';
import { isConfigured } from './lib/supabase';
import Login from './pages/auth/Login';
import Register from './pages/auth/Register';
import ForgotPassword from './pages/auth/ForgotPassword';
import ResetPassword from './pages/auth/ResetPassword';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const Tracker = lazy(() => import('./pages/Tracker'));
const Expenses = lazy(() => import('./pages/Expenses'));
const FoodDatabase = lazy(() => import('./pages/FoodDatabase'));
const Goals = lazy(() => import('./pages/Goals'));
const History = lazy(() => import('./pages/History'));
const Settings = lazy(() => import('./pages/Settings'));

function RequireAuth({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Spinner />;
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <>{children}</>;
}

function GuestOnly({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Spinner />;
  if (session) return <Navigate to={(location.state as { from?: string } | null)?.from || '/'} replace />;
  return <>{children}</>;
}

/** Send the user to the reset form when they arrive from a password-recovery email. */
function RecoveryRedirect() {
  const { recovering } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  useEffect(() => {
    if (recovering && pathname !== '/reset-password') navigate('/reset-password', { replace: true });
  }, [recovering, pathname, navigate]);
  return null;
}

function SetupNeeded() {
  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <div className="card space-y-3">
        <h1 className="text-xl font-semibold">Connect Supabase to start</h1>
        <p className="muted text-sm">
          The app needs <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code>. Copy <code>.env.example</code> to{' '}
          <code>.env.local</code>, fill in your project values, and restart the dev server. On Netlify, add them under Site configuration → Environment
          variables and redeploy.
        </p>
      </div>
    </div>
  );
}

export default function App() {
  if (!isConfigured) return <SetupNeeded />;
  return (
    <BrowserRouter>
      <AuthProvider>
        <ThemeProvider>
          <RecoveryRedirect />
          <Suspense fallback={<Spinner />}>
            <Routes>
              <Route path="/login" element={<GuestOnly><Login /></GuestOnly>} />
              <Route path="/register" element={<GuestOnly><Register /></GuestOnly>} />
              <Route path="/forgot-password" element={<GuestOnly><ForgotPassword /></GuestOnly>} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route element={<RequireAuth><Layout /></RequireAuth>}>
                <Route index element={<Dashboard />} />
                <Route path="tracker" element={<Tracker />} />
                <Route path="expenses" element={<Expenses />} />
                <Route path="foods" element={<FoodDatabase />} />
                <Route path="goals" element={<Goals />} />
                <Route path="history" element={<History />} />
                <Route path="settings" element={<Settings />} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </ThemeProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
