import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext';
import { useAuth } from './auth/auth-context';
import { BrandMark } from './components/Icon';
import { ErrorState } from './components/Ui';
import { AppLayout } from './components/Layout';
import { CampaignsPage } from './pages/CampaignsPage';
import { ConexoesPage } from './pages/ConexoesPage';
import { ContactsPage } from './pages/ContactsPage';
import { DashboardPage } from './pages/DashboardPage';
import { FinancePage } from './pages/FinancePage';
import { FunnelPage } from './pages/FunnelPage';
import { JoinPage } from './pages/JoinPage';
import { LoginPage } from './pages/LoginPage';
import { PlatformConsolePage } from './pages/PlatformConsolePage';
import { InboxPage } from './pages/InboxPage';
import { RegisterPage } from './pages/RegisterPage';
import { ReleasesPage } from './pages/ReleasesPage';
import { SetupPage } from './pages/SetupPage';
import { AgendaPage } from './pages/AgendaPage';
import { TasksPage } from './pages/TasksPage';
import { TeamPage } from './pages/TeamPage';
import { ComposerSandboxPage } from './pages/ComposerSandboxPage';
import { ReleasesProvider } from './releases/ReleasesContext';

export default function App() {
  return <AuthProvider><AppRoutes /></AuthProvider>;
}

function AppRoutes() {
  const { loading, error, user, retry, needsSetup } = useAuth();
  const location = useLocation();
  const isPublicInvite = /^\/(?:registro\/[^/]+|entrar(?:\/[^/]+)?)\/?$/.test(location.pathname);
  const successMessage = (location.state as { successMessage?: unknown } | null)?.successMessage;
  const hasOnboardingSuccess = typeof successMessage === 'string';
  const from = (location.state as { from?: unknown } | null)?.from;
  const loginDestination = typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') && from !== '/login' ? from : '/dashboard';

  if (loading && !isPublicInvite) {
    return <Splash message="Restaurando sua sessão…" />;
  }
  if (error && !user && !isPublicInvite) {
    return <main className="flex flex-col items-center justify-center min-h-screen bg-card p-6"><BrandMark size={44} /><ErrorState message={error} onRetry={retry} className="text-center" /></main>;
  }

  return (
    <>
      {user && typeof successMessage === 'string' && <div className="text-success text-xs font-medium" role="status">{successMessage}</div>}
      <Routes>
      <Route path="/login" element={user && !hasOnboardingSuccess ? <Navigate to={loginDestination} replace /> : <LoginPage />} />
      <Route path="/setup" element={needsSetup === null ? (
        <Splash message="Preparando primeiro acesso…" />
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
          <Route path="/agenda" element={<AgendaPage />} />
          <Route path="/tasks" element={<TasksPage />} />
          <Route path="/team" element={<TeamPage />} />
          <Route path="/contatos" element={<Navigate to="/contacts" replace />} />
          <Route path="/base" element={<BaseRedirect />} />

          <Route path="/finance" element={<FinancePage />} />
          <Route path="/campanhas" element={<CampaignsPage />} />
          <Route path="/conexoes" element={<ConexoesPage />} />
          <Route path="/novidades" element={<ReleasesPage />} />
          <Route path="/platform" element={<PlatformConsolePage />} />
          <Route path="/sandbox/composer" element={<ComposerSandboxPage />} />
          <Route path="/inbox" element={<InboxPage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to={user ? '/dashboard' : '/login'} replace />} />
      </Routes>
    </>
  );
}

/* /base (legado) → Contatos: mapeia aba antiga (?aba=PJ|produtos) e deep links
   (?create=company|contact|product, ?contato=) para a seção correspondente. */
function Splash({ message }: { message: string }) {
  return (
    <main className="flex flex-col items-center justify-center gap-4 min-h-screen bg-card p-6">
      <BrandMark size={40} />
      <div className="h-1 w-32 rounded-full bg-muted animate-pulse" />
      <p className="text-sm text-muted-foreground">{message}</p>
    </main>
  );
}

function BaseRedirect() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const tab = params.get('aba') ?? params.get('tab');
  const secao = tab === 'PJ' || tab === 'empresas' ? 'empresas' : tab === 'produtos' || tab === 'PRODUTOS' ? 'produtos' : undefined;
  const next = new URLSearchParams();
  if (secao) next.set('secao', secao);
  const create = params.get('create');
  if (create === 'company') next.set('create', 'company');
  else if (create === 'product') next.set('create', 'product');
  else if (create === 'contact') next.set('create', 'contact');
  const contato = params.get('contato');
  if (contato) next.set('contato', contato);
  const qs = next.toString();
  return <Navigate to={qs ? `/contacts?${qs}` : '/contacts'} replace />;
}

function RequireAuth() {
  const { user } = useAuth();
  const location = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  return <Outlet />;
}

