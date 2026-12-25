import { useCallback, useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/auth-context';
import { apiRequest, errorMessage } from '../lib/api';
import { Icon } from './Icon';
import { CommandPalette } from './shell/CommandPalette';
import { NotificationsBell } from './shell/NotificationsBell';
import { PageHeaderContext, type PageHeaderOverride } from './shell/page-header-context';
import { Rail } from './shell/Rail';
import { ReleaseAnnouncement } from './shell/ReleaseAnnouncement';
import { TaskDock } from './shell/TaskDock';
import { useReleases } from '../releases/releases-context';
import { formatDataScope } from '../lib/format';

const pageTitles: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/funnel': 'Negócios',
  '/agenda': 'Agenda',
  '/tasks': 'Minhas Tarefas',
  '/finance': 'Meu Financeiro',
  '/team': 'Minha Equipe',
  '/contacts': 'Contatos',
  '/campanhas': 'Campanhas',
  '/conexoes': 'Conexões',
  '/inbox': 'Caixa de entrada',
  '/novidades': 'Novidades',
  '/platform': 'Console SaaS',
  '/sandbox/composer': 'Composer (sandbox)',
};

const pageSubtitles: Record<string, string> = {
  '/dashboard': 'Visão geral da operação comercial',
  '/funnel': 'Negócios e etapas do funil comercial',
  '/agenda': 'Tarefas e follow-ups do mês',
  '/tasks': 'Tarefas e atividades do dia',
  '/finance': 'Recebíveis e comissões',
  '/team': 'Membros, cargos e permissões da sua equipe',
  '/contacts': 'Contatos, empresas e produtos',
  '/campanhas': 'Disparos em massa e revisão de mensagens no WhatsApp',
  '/conexoes': 'Canais de WhatsApp conectados',
  '/inbox': 'Conversas e atendimento pelo WhatsApp',
  '/novidades': 'Atualizações e novidades do produto',
  '/platform': 'Administração de tenants e planos',
  '/sandbox/composer': 'Componente isolado do InboxComposer',
};

const scopeTooltips: Record<string, string> = {
  ALL: 'Escopo de acesso: Todos os dados',
  TEAM: 'Escopo de acesso: Sua equipe',
  OWN: 'Escopo de acesso: Seus registros',
};

/** Shell claro: rail lateral retrátil + topbar com título/subtítulo e escopo.
 *  Busca global (Ctrl+K) vive na rail; página pode sobrescrever título,
 *  subtítulo e ação primária via usePageHeader. */
export function AppLayout() {
  const { user, logout, retry } = useAuth();
  const { feed: releaseFeed, loading: releasesLoading } = useReleases();
  const location = useLocation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [leavingImpersonation, setLeavingImpersonation] = useState(false);
  const [headerState, setHeaderState] = useState<{ path: string; value: PageHeaderOverride | null }>({
    path: location.pathname,
    value: null,
  });
  const [railCollapsed, setRailCollapsed] = useState<boolean>(() => {
    try { return localStorage.getItem('avant-rail-collapsed') === '1'; } catch { return false; }
  });
  const toggleRail = useCallback(() => {
    setRailCollapsed((value) => {
      const next = !value;
      try { localStorage.setItem('avant-rail-collapsed', next ? '1' : '0'); } catch { /* sessão sem storage */ }
      return next;
    });
  }, []);
  const closeCommand = useCallback(() => setCommandOpen(false), []);
  const setHeaderOverride = useCallback((value: PageHeaderOverride | null) => {
    setHeaderState({ path: location.pathname, value });
  }, [location.pathname]);

  useEffect(() => {
    setHeaderState((current) => (
      current.path === location.pathname ? current : { path: location.pathname, value: null }
    ));
  }, [location.pathname]);

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandOpen((open) => !open);
      }
      if (event.key === 'Escape') { setUserOpen(false); setMenuOpen(false); }
    }
    document.addEventListener('keydown', handleShortcut);
    return () => document.removeEventListener('keydown', handleShortcut);
  }, []);

  if (!user) return null;

  const headerOverride = headerState.path === location.pathname ? headerState.value : null;
  const pageTitle = headerOverride?.title ?? pageTitles[location.pathname] ?? 'Dashboard';
  const pageSubtitle = headerOverride?.subtitle ?? pageSubtitles[location.pathname] ?? '';
  const pageAction = headerOverride?.action;
  const canTasks = user.role.permissions.includes('tarefas.self') || user.role.permissions.includes('tarefas.manage');

  async function handleLogout() {
    setLoggingOut(true);
    setLogoutError(null);
    try {
      await logout();
      void navigate('/login', { replace: true });
    } catch (error) {
      setLogoutError(errorMessage(error));
      setLoggingOut(false);
    }
  }

  async function stopImpersonation() {
    setLeavingImpersonation(true);
    setLogoutError(null);
    try {
      await apiRequest('/api/platform/impersonate', { method: 'DELETE' });
      retry();
      void navigate('/platform');
    } catch (error) {
      setLogoutError(errorMessage(error));
    } finally {
      setLeavingImpersonation(false);
    }
  }

  return (
    <div className="h-dvh overflow-hidden bg-background" data-releases-ready={!releasesLoading}>
      <div className="flex h-full min-h-0 overflow-hidden">
        {menuOpen && <button type="button" className="fixed inset-0 bg-black/40 z-40 lg:hidden" aria-label="Fechar navegação" onClick={() => setMenuOpen(false)} />}
        <Rail
          user={user}
          collapsed={railCollapsed}
          mobileOpen={menuOpen}
          onToggle={toggleRail}
          onOpenMenu={() => setMenuOpen(false)}
          onOpenCommand={() => setCommandOpen(true)}
          onLogout={handleLogout}
          loggingOut={loggingOut}
          unreadReleases={releaseFeed?.unreadCount ?? 0}
        />
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden min-w-0">
          <header className="flex h-14 shrink-0 items-center justify-between border-b border-border px-4 lg:px-6 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
            <div className="flex items-center gap-3">
              <button
                type="button"
                className="lg:hidden p-2 rounded-md hover:bg-accent/10"
                aria-label="Abrir navegação"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen(true)}
              >
                <Icon name="menu" size={18} />
              </button>
              <div className="flex flex-col">
                <h1 className="text-sm font-semibold text-foreground">{pageTitle}</h1>
                {pageSubtitle && <span className="text-xs text-muted-foreground">{pageSubtitle}</span>}
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span
                className="px-2 py-0.5 text-xs font-medium bg-accent/10 text-accent-foreground scope-pill rounded-full"
                title={scopeTooltips[user.role.dataScope]}
                aria-label={scopeTooltips[user.role.dataScope]}
                data-testid="scope-pill"
              >
                {formatDataScope(user.role.dataScope)}
              </span>
              {pageAction}
              <div className="hidden lg:flex items-center gap-2">
                {canTasks && <TaskDock />}
                <NotificationsBell />
                <span data-testid="account-menu-anchor">
                  <div className="relative">
                    <button className="flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-accent/10" type="button" aria-expanded={userOpen} onClick={() => setUserOpen((open) => !open)}>
                      <span className="h-7 w-7 rounded-full text-xs font-medium flex items-center justify-center" style={{ backgroundColor: user.color }}>{user.initials}</span>
                      <span>{user.name.split(' ')[0]}</span>
                      <Icon name="chevron-down" size={12} />
                    </button>
                    {userOpen && (
                      <>
                        <button className="fixed inset-0 z-40" type="button" aria-label="Fechar menu da conta" onClick={() => setUserOpen(false)} />
                        <section className="absolute right-0 top-full mt-2 w-56 rounded-lg border border-border bg-popover p-3 shadow-lg z-50 flex flex-col gap-1">
                          <div>
                            <strong className="text-sm font-semibold text-foreground">{user.name}</strong>
                            <span className="text-xs text-muted-foreground">{user.email}</span>
                            <small className="text-xs text-muted-foreground">{user.role.name} · {formatDataScope(user.role.dataScope)}</small>
                            <small className="text-xs text-muted-foreground">{releasesLoading ? 'Verificando versão…' : releaseFeed ? `Versão ${releaseFeed.currentVersion}` : 'Versão indisponível'}</small>
                          </div>
                        </section>
                      </>
                    )}
                  </div>
                </span>
              </div>
              <div className="lg:hidden"><NotificationsBell /></div>
            </div>
          </header>
          {logoutError && <p className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2 bg-destructive text-destructive-foreground rounded-lg shadow-lg" role="alert">{logoutError}</p>}
          {user.impersonatedTenantId && (
            <section className="fixed bottom-4 left-4 right-4 md:left-auto md:right-4 md:w-96 z-50 flex items-center gap-2 p-3 bg-warning text-warning-foreground rounded-lg border shadow-lg" aria-label="Impersonação ativa">
              <Icon name="eye" size={16} />
              <span>Você está visualizando uma empresa cliente em modo de impersonação.</span>
              <button className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium bg-secondary text-secondary-foreground rounded-md hover:bg-secondary/80" type="button" disabled={leavingImpersonation} onClick={() => { void stopImpersonation(); }}>
                {leavingImpersonation ? 'Saindo…' : 'Encerrar impersonação'}
              </button>
            </section>
          )}
          <PageHeaderContext.Provider value={setHeaderOverride}>
            <main className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-4 lg:p-6 min-w-0 w-full" id="main-content"><Outlet /></main>
          </PageHeaderContext.Provider>
        </div>
      </div>
      {commandOpen && <CommandPalette onClose={closeCommand} />}
      <ReleaseAnnouncement />
    </div>
  );
}
