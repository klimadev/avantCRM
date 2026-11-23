import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/auth-context';
import { errorMessage } from '../lib/api';
import { BrandMark, Icon } from './Icon';
import type { IconName } from './Icon';

const navigation: Array<{ to: string; label: string; icon: IconName; testId: string }> = [
  { to: '/dashboard', label: 'Dashboard', icon: 'dashboard', testId: 'dashboard-link' },
  { to: '/funnel', label: 'Funil comercial', icon: 'funnel', testId: 'funnel-link' },
  { to: '/contacts', label: 'Contatos', icon: 'contacts', testId: 'contacts-link' },
];

const pageTitles: Record<string, { title: string; subtitle: string }> = {
  '/dashboard': { title: 'Dashboard', subtitle: 'Visão geral da operação comercial' },
  '/funnel': { title: 'Funil comercial', subtitle: 'Negócios, requisitos e próximos passos' },
  '/contacts': { title: 'Contatos', subtitle: 'Pessoas e empresas dentro do seu escopo' },
};

const scopeLabels = { ALL: 'Todos os dados', TEAM: 'Sua equipe', OWN: 'Seus negócios' } as const;

export function AppLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const page = pageTitles[location.pathname] ?? pageTitles['/dashboard'];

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

  return (
    <div className="app-canvas">
      <div className="app-frame">
        {menuOpen && <button className="nav-scrim" aria-label="Fechar navegação" type="button" onClick={() => setMenuOpen(false)} />}
        <aside className={`sidebar${menuOpen ? ' is-open' : ''}`} aria-label="Navegação principal">
          <div className="brand"><BrandMark /><div><strong>avantCRM</strong><span>Operação comercial</span></div></div>
          <div className="nav-section-label">Workspace</div>
          <nav className="main-nav">
            {navigation.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                data-testid={item.testId}
                onClick={() => setMenuOpen(false)}
                className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
              >
                <span className="nav-rail" /><Icon name={item.icon} size={17} /><span>{item.label}</span>
              </NavLink>
            ))}
          </nav>
          <div className="sidebar-spacer" />
          <div className="scope-card">
            <span className="scope-card-icon"><Icon name="user" size={16} /></span>
            <div><span>Escopo de acesso</span><strong>{scopeLabels[user.role.dataScope]}</strong></div>
          </div>
          <div className="sidebar-user">
            <span className="avatar" style={{ backgroundColor: user.color }}>{user.initials}</span>
            <div className="user-copy"><strong>{user.name}</strong><span>{user.role.name}</span></div>
            <button className="icon-button logout-button" type="button" data-testid="logout-button" onClick={() => { void handleLogout(); }} disabled={loggingOut} aria-label={loggingOut ? 'Saindo…' : 'Sair da conta'} title="Sair da conta"><Icon name="logout" size={17} /></button>
          </div>
          {logoutError && <p className="sidebar-error" role="alert">{logoutError}</p>}
        </aside>
        <div className="workspace">
          <header className="topbar">
            <div className="topbar-title">
              <button className="icon-button mobile-menu" type="button" aria-label="Abrir navegação" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}><Icon name="menu" /></button>
              <div><h1>{page?.title}</h1><p>{page?.subtitle}</p></div>
            </div>
            <div className="topbar-user"><span className="scope-pill">{user.role.dataScope}</span><span className="avatar avatar-small" style={{ backgroundColor: user.color }}>{user.initials}</span><div><strong>{user.name}</strong><span>{user.email}</span></div></div>
          </header>
          <main className="page-content" id="main-content"><Outlet /></main>
        </div>
      </div>
    </div>
  );
}
