import { useCallback, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import type { UserDto } from '@avantcrm/contracts';
import { useAuth } from '../auth/auth-context';
import { apiRequest, errorMessage } from '../lib/api';
import { BrandMark, Icon } from './Icon';
import type { IconName } from './Icon';
import { CommandPalette } from './shell/CommandPalette';
import { NotificationsBell } from './shell/NotificationsBell';
import { TaskDock } from './shell/TaskDock';
import '../styles/shell.css';

interface NavigationItem {
  to: string;
  label: string;
  icon: IconName;
  testId: string;
  show?: (user: UserDto) => boolean;
}

const navigation: NavigationItem[] = [
  { to: '/dashboard', label: 'Dashboard', icon: 'dashboard', testId: 'dashboard-link' },
  { to: '/funnel', label: 'Funil comercial', icon: 'funnel', testId: 'funnel-link' },
  { to: '/tasks', label: 'Minhas Tarefas', icon: 'task', testId: 'tasks-link', show: (user) => user.role.permissions.includes('tarefas.self') },
  { to: '/finance', label: 'Meu Financeiro', icon: 'analytics', testId: 'finance-link', show: (user) => user.role.permissions.includes('financeiro.view') },
  { to: '/team', label: 'Minha Equipe', icon: 'team', testId: 'team-link', show: (user) => user.role.permissions.includes('equipe.view') || user.role.permissions.includes('tenant.roles') },
  { to: '/contacts', label: 'Contatos', icon: 'contacts', testId: 'contacts-link' },
  { to: '/base', label: 'Contatos, PJ & Base', icon: 'base', testId: 'base-link' },
];

const pageTitles: Record<string, { title: string; subtitle: string }> = {
  '/dashboard': { title: 'Dashboard', subtitle: 'Visão geral da operação comercial' },
  '/funnel': { title: 'Funil comercial', subtitle: 'Negócios, requisitos e próximos passos' },
  '/tasks': { title: 'Minhas Tarefas', subtitle: 'Cronograma, execução e tempo real' },
  '/finance': { title: 'Meu Financeiro', subtitle: 'Pipeline, receita e prontidão dos negócios' },
  '/team': { title: 'Minha Equipe & Governança', subtitle: 'Pessoas, hierarquia, carga e permissões' },
  '/contacts': { title: 'Contatos', subtitle: 'Pessoas e empresas dentro do seu escopo' },
  '/base': { title: 'Contatos, PJ & Base', subtitle: 'Cadastro comercial, produtos e exportação' },
  '/platform': { title: 'Console SaaS', subtitle: 'Empresas, receita, convites e auditoria global' },
  '/design-system': { title: 'Design System · Docs', subtitle: 'Tokens e componentes vivos do produto' },
};

const scopeLabels = { ALL: 'Todos os dados', TEAM: 'Sua equipe', OWN: 'Seus negócios' } as const;

export function AppLayout() {
  const { user, logout, retry } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [leavingImpersonation, setLeavingImpersonation] = useState(false);
  const page = pageTitles[location.pathname] ?? pageTitles['/dashboard'];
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
    <div className="app-canvas">
      <div className="app-frame">
        {menuOpen && <button className="nav-scrim" aria-label="Fechar navegação" type="button" onClick={() => setMenuOpen(false)} />}
        <aside className={`sidebar${menuOpen ? ' is-open' : ''}`} aria-label="Navegação principal">
          <div className="brand"><BrandMark /><div><strong>avantCRM</strong><span>{location.pathname === '/platform' ? 'Console SaaS' : 'Operação comercial'}</span></div></div>
          {user.isSuperAdmin && !user.impersonatedTenantId && <div className="shell-plane-switch" aria-label="Alternar plano de trabalho"><button type="button" className={location.pathname !== '/platform' ? 'is-active' : ''} onClick={() => { void navigate('/dashboard'); }}>Operação</button><button type="button" className={location.pathname === '/platform' ? 'is-active' : ''} onClick={() => { void navigate('/platform'); }}>Console SaaS</button></div>}
          <button className="shell-search-button" type="button" data-testid="command-button" onClick={() => setCommandOpen(true)}><Icon name="search" size={15} /><span>Buscar...</span><kbd>⌘K</kbd></button>
          <div className="nav-section-label">Workspace</div>
          <nav className="main-nav">
            {navigation.filter((item) => !item.show || item.show(user)).map((item) => (
              <NavLink key={item.to} to={item.to} data-testid={item.testId} onClick={() => setMenuOpen(false)} className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
                <span className="nav-rail" /><Icon name={item.icon} size={17} /><span>{item.label}</span>
              </NavLink>
            ))}
          </nav>
          <div className="nav-section-label shell-docs-label">Arquitetura & Specs</div>
          <NavLink to="/design-system" data-testid="design-system-link" onClick={() => setMenuOpen(false)} className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}><span className="nav-rail" /><Icon name="docs" size={17} /><span>Design System · Docs</span></NavLink>
          <div className="sidebar-spacer" />
          <div className="scope-card"><span className="scope-card-icon"><Icon name="user" size={16} /></span><div><span>Escopo de acesso</span><strong>{scopeLabels[user.role.dataScope]}</strong></div></div>
          <div className="sidebar-user"><span className="avatar" style={{ backgroundColor: user.color }}>{user.initials}</span><div className="user-copy"><strong>{user.name}</strong><span>{user.role.name}</span></div><button className="icon-button logout-button" type="button" data-testid="logout-button" onClick={() => { void handleLogout(); }} disabled={loggingOut} aria-label={loggingOut ? 'Saindo…' : 'Sair da conta'} title="Sair da conta"><Icon name="logout" size={17} /></button></div>
          {logoutError && <p className="sidebar-error" role="alert">{logoutError}</p>}
        </aside>
        <div className="workspace">
          <header className="topbar">
            <div className="topbar-title"><button className="icon-button mobile-menu" type="button" aria-label="Abrir navegação" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}><Icon name="menu" /></button><div><h1>{page?.title}</h1><p>{page?.subtitle}</p></div></div>
            <div className="shell-topbar-actions">
              {user.role.permissions.includes('tarefas.self') && <TaskDock />}
              <NotificationsBell />
              <span className="scope-pill">{user.role.dataScope}</span>
              <div className="shell-popover-anchor"><button className="shell-user-trigger" type="button" aria-expanded={userOpen} onClick={() => setUserOpen((open) => !open)}><span className="avatar avatar-small" style={{ backgroundColor: user.color }}>{user.initials}</span><span>{user.name.split(' ')[0]}</span><Icon name="chevron-down" size={12} /></button>{userOpen && <><button className="shell-popover-scrim" type="button" aria-label="Fechar menu da conta" onClick={() => setUserOpen(false)} /><section className="shell-popover shell-user-menu"><div><strong>{user.name}</strong><span>{user.email}</span><small>{user.role.name} · {user.role.dataScope}</small></div><button type="button" disabled={loggingOut} onClick={() => { void handleLogout(); }}><Icon name="logout" size={15} />{loggingOut ? 'Saindo…' : 'Sair da conta'}</button></section></>}</div>
            </div>
          </header>
          {user.impersonatedTenantId && <section className="shell-impersonation" aria-label="Impersonação ativa"><Icon name="eye" size={16} /><span>Você está visualizando uma empresa cliente em modo de impersonação.</span><button className="button button-secondary button-compact" type="button" disabled={leavingImpersonation} onClick={() => { void stopImpersonation(); }}>{leavingImpersonation ? 'Saindo…' : 'Encerrar impersonação'}</button></section>}
          <main className="page-content" id="main-content"><Outlet /></main>
        </div>
      </div>
      {commandOpen && <CommandPalette onClose={closeCommand} />}
    </div>
  );
}
