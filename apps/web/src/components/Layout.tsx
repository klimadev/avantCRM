import { useCallback, useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/auth-context';
import { apiRequest, errorMessage } from '../lib/api';
import { Icon } from './Icon';
import { CommandPalette } from './shell/CommandPalette';
import { NotificationsBell } from './shell/NotificationsBell';
import { Rail } from './shell/Rail';
import { ReleaseAnnouncement } from './shell/ReleaseAnnouncement';
import { TaskDock } from './shell/TaskDock';
import { useReleases } from '../releases/releases-context';
import { formatDataScope } from '../lib/format';
import '../styles/shell.css';

const pageTitles: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/funnel': 'Negócios',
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

const scopeTooltips: Record<string, string> = {
  ALL: 'Escopo de acesso: Todos os dados',
  TEAM: 'Escopo de acesso: Sua equipe',
  OWN: 'Escopo de acesso: Seus registros',
};

/** Shell fiel à imagem: rail flutuante + workspace SEM utility bar.
 *  Pagehead de cada tela é o título; busca global (Ctrl+K) vive na rail.
 *  Dock/sino/escopo/conta saíram do topo: continuam montados fora de vista
 *  para não perder função (timer, notificações, logout) sem furar a imagem. */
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

  const pageTitle = pageTitles[location.pathname] ?? 'Dashboard';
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
        <h1 className="sr-only">{pageTitle}</h1>
        {menuOpen && <button className="nav-scrim" aria-label="Fechar navegação" type="button" onClick={() => setMenuOpen(false)} />}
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
          {/* Utilidades fora da imagem (timer/sino/escopo/conta): montadas
              mas ocultas — a fidelidade manda; a função continua viva. */}
          <div className="shell-utilities-hidden" aria-hidden="true">
            <button className="icon-button mobile-menu" type="button" aria-label="Abrir navegação" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)} tabIndex={-1}>
              <Icon name="menu" size={18} />
            </button>
            {canTasks && <TaskDock />}
            <NotificationsBell />
            <span className="scope-pill" title={scopeTooltips[user.role.dataScope]} aria-label={scopeTooltips[user.role.dataScope]} data-testid="scope-pill">{formatDataScope(user.role.dataScope)}</span>
            <span data-testid="account-menu-anchor">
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
          </div>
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
          <main className="page-content" id="main-content"><Outlet /></main>
        </div>
      </div>
      {commandOpen && <CommandPalette onClose={closeCommand} />}
      <ReleaseAnnouncement />
    </div>
  );
}
