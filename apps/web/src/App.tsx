import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext';
import { useAuth } from './auth/auth-context';
import { BrandMark } from './components/Icon';
import { ErrorState } from './components/Ui';
import { AppLayout } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { FunnelPage } from './pages/FunnelPage';
import { ContactsPage } from './pages/ContactsPage';

export default function App() {
  return <AuthProvider><AppRoutes /></AuthProvider>;
}

function AppRoutes() {
  const { loading, error, user, retry } = useAuth();

  if (loading) {
    return <main className="auth-loading"><BrandMark size={44} /><div className="loading-line shimmer" /><p>Restaurando sua sessão…</p></main>;
  }
  if (error && !user) {
    return <main className="auth-loading"><BrandMark size={44} /><ErrorState message={error} onRetry={retry} /></main>;
  }

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/dashboard" replace /> : <LoginPage />} />
      <Route element={<RequireAuth />}>
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/funnel" element={<FunnelPage />} />
          <Route path="/contacts" element={<ContactsPage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to={user ? '/dashboard' : '/login'} replace />} />
    </Routes>
  );
}

function RequireAuth() {
  const { user } = useAuth();
  const location = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  return <Outlet />;
}
