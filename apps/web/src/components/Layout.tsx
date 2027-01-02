import { useCallback, useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/auth-context';
import { apiRequest, errorMessage } from '../lib/api';
import { Icon } from './Icon';
import { CommandPalette } from './shell/CommandPalette';
import { NotificationsBell } from './shell/NotificationsBell';
import { PageHeaderContext, type PageHeaderOverride } from './shell/page-header-context';
import { Rail } from './shell/Rail';
import { MobileNav } from './shell/MobileNav';
import { ReleaseAnnouncement } from './shell/ReleaseAnnouncement';
import { TaskDock } from './shell/TaskDock';
import { useReleases } from '../releases/releases-context';
import { formatDataScope } from '../lib/format';
import '../styles/shell.css';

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
    <div className="app-canvas" data-releases-ready={!releasesLoading}>
      <div className={`app-frame${menuOpen ? ' has-menu-open' : ''}`}>
        {menuOpen && <button type="button" className="rail-scrim" aria-label="Fechar navegação" onClick={() => setMenuOpen(false)} />}
        <Rail
          user={user}
          collapsed={railCollapsed}
          onToggle={toggleRail}
          onOpenMenu={() => setMenuOpen(false)}
          onOpenCommand={() => setCommandOpen(true)}
          onLogout={handleLogout}
          loggingOut={loggingOut}
          unreadReleases={releaseFeed?.unreadCount ?? 0}
        />
        <div className="workspace">
          <header className="topbar">
            <div className="topbar-left">
              <button
                type="button"
                className="mobile-menu-btn"
                aria-label="Abrir navegação"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen(true)}
              >
                <Icon name="menu" size={18} />
              </button>
              <div className="topbar-title-group">
                <h1 className="topbar-title">{pageTitle}</h1>
                {pageSubtitle && <span className="topbar-sub">{pageSubtitle}</span>}
              </div>
            </div>
            <div className="topbar-right">
              <button type="button" className="topbar-search-btn" data-testid="mobile-search-button" aria-label="Buscar" onClick={() => setCommandOpen(true)}>
                <Icon name="search" size={18} />
              </button>
              {canTasks && <TaskDock />}
              <NotificationsBell />
              <span className="shell-popover-anchor" data-testid="account-menu-anchor">
                <button className="shell-user-trigger" type="button" aria-expanded={userOpen} onClick={() => setUserOpen((open) => !open)}>
                  <span className="avatar avatar-small" style={{ backgroundColor: user.color }}>{user.initials}</span>
                  <span>{user.name.split(' ')[0]}</span>
                  <Icon name="chevron-down" size={12} />
                </button>
                {userOpen && (
                  <>
                    <button className="shell-popover-scrim" type="button" aria-label="Fechar menu da conta" onClick={() => setUserOpen(false)} />
                    <section className="shell-popover shell-user-menu">
                      <div>
                        <strong>{user.name}</strong>
                        <span>{user.email}</span>
                        <small>{user.role.name} · {formatDataScope(user.role.dataScope)}</small>
                        <small className="shell-user-version">{releasesLoading ? 'Verificando versão…' : releaseFeed ? `Versão ${releaseFeed.currentVersion}` : 'Versão indisponível'}</small>
                      </div>
                    </section>
                  </>
                )}
              </span>
              <span
                className="scope-pill"
                title={scopeTooltips[user.role.dataScope]}
                aria-label={scopeTooltips[user.role.dataScope]}
                data-testid="scope-pill"
              >
                {formatDataScope(user.role.dataScope)}
              </span>
              {pageAction}
            </div>
          </header>
          {logoutError && <p className="shell-error-banner" role="alert">{logoutError}</p>}
          {user.impersonatedTenantId && (
            <section className="shell-impersonation" aria-label="Impersonação ativa">
              <Icon name="eye" size={16} />
              <span>Você está visualizando uma empresa cliente em modo de impersonação.</span>
              <button className="button button-secondary button-compact" type="button" disabled={leavingImpersonation} onClick={() => { void stopImpersonation(); }}>
                {leavingImpersonation ? 'Saindo…' : 'Encerrar impersonação'}
              </button>
            </section>
          )}
          <PageHeaderContext.Provider value={setHeaderOverride}>
            <main className="page-content" id="main-content"><Outlet /></main>
          </PageHeaderContext.Provider>
        </div>
      </div>
      <MobileNav user={user} unreadReleases={releaseFeed?.unreadCount ?? 0} />
      {commandOpen && <CommandPalette onClose={closeCommand} />}
      <ReleaseAnnouncement />
    </div>
  );
}
