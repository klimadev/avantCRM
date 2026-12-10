import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext';
import { useAuth } from './auth/auth-context';
import { BrandMark } from './components/Icon';
import { ErrorState } from './components/Ui';
import { AppLayout } from './components/Layout';
import { BasePage } from './pages/BasePage';
import { CampaignsPage } from './pages/CampaignsPage';
import { ConexoesPage } from './pages/ConexoesPage';
import { ContactsPage } from './pages/ContactsPage';
import { DashboardPage } from './pages/DashboardPage';
import { FinancePage } from './pages/FinancePage';
import { FunnelPage } from './pages/FunnelPage';
import { InboxPage } from './pages/InboxPage';
import { JoinPage } from './pages/JoinPage';
import { LoginPage } from './pages/LoginPage';
import { PlatformConsolePage } from './pages/PlatformConsolePage';
import { RegisterPage } from './pages/RegisterPage';
import { ReleasesPage } from './pages/ReleasesPage';
import { SetupPage } from './pages/SetupPage';
import { TasksPage } from './pages/TasksPage';
import { TeamPage } from './pages/TeamPage';
import { ReleasesProvider } from './releases/ReleasesContext';
import { canAccessDevRoute } from './lib/dev-routes';

export default function App() {
  return <AuthProvider><AppRoutes /></AuthProvider>;
}

function AppRoutes() {
  const { loading, error, user, retry, needsSetup } = useAuth();
  const location = useLocation();
  const isPublicInvite = /^\/(?:registro\/[^/]+|entrar(?:\/[^/]+)?)\/?$/.test(location.pathname);
  const successMessage = (location.state as { successMessage?: unknown } | null)?.successMessage;
  const hasOnboardingSuccess = typeof successMessage === 'string';

  if (loading && !isPublicInvite) {
    return <main className="auth-loading"><BrandMark size={44} /><div className="loading-line shimmer" /><p>Restaurando sua sessão…</p></main>;
  }
  if (error && !user && !isPublicInvite) {
    return <main className="auth-loading"><BrandMark size={44} /><ErrorState message={error} onRetry={retry} /></main>;
  }

  return (
    <>
      {user && typeof successMessage === 'string' && <div className="form-success" role="status">{successMessage}</div>}
      <Routes>
      <Route path="/login" element={user && !hasOnboardingSuccess ? <Navigate to="/dashboard" replace /> : <LoginPage />} />
      <Route path="/setup" element={needsSetup === null ? (
        <main className="auth-loading"><BrandMark size={44} /><div className="loading-line shimmer" /><p>Preparando primeiro acesso…</p></main>
      ) : needsSetup === true && !user ? (
        <SetupPage />
      ) : (
        <Navigate to={user ? '/dashboard' : '/login'} replace />
      )} />
      <Route path="/registro/:token" element={<RegisterPage />} />
      <Route path="/entrar" element={<JoinPage />} />
      <Route path="/entrar/:token" element={<JoinPage />} />
      <Route element={<RequireAuth />}>
        <Route element={<ReleasesProvider key={`${user?.tenantId ?? ''}:${user?.id ?? ''}`}><AppLayout /></ReleasesProvider>}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/funnel" element={<FunnelPage />} />
          <Route path="/contacts" element={<ContactsPage />} />
          <Route path="/tasks" element={<TasksPage />} />
          <Route path="/team" element={<TeamPage />} />
          <Route path="/base" element={<BasePage />} />
          <Route path="/finance" element={<FinancePage />} />
          <Route path="/campanhas" element={<RequireDevRoute path="/campanhas"><CampaignsPage /></RequireDevRoute>} />
          <Route path="/conexoes" element={<RequireDevRoute path="/conexoes"><ConexoesPage /></RequireDevRoute>} />
          <Route path="/inbox" element={<RequireDevRoute path="/inbox"><InboxPage /></RequireDevRoute>} />
          <Route path="/novidades" element={<ReleasesPage />} />
          <Route path="/platform" element={<PlatformConsolePage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to={user ? '/dashboard' : '/login'} replace />} />
      </Routes>
    </>
  );
}

function RequireAuth() {
  const { user } = useAuth();
  const location = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  return <Outlet />;
}

function RequireDevRoute({ path, children }: { path: string; children: React.ReactNode }) {
  const { user } = useAuth();
  if (!canAccessDevRoute(path, user?.email)) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}