import { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import type { UserDto } from '@avantcrm/contracts';
import { useAuth } from '../auth/auth-context';
import { apiRequest, errorMessage } from '../lib/api';
import { devOnlyRoutes } from '../lib/dev-routes';
import { BrandMark, Icon } from './Icon';
import type { IconName } from './Icon';
import { CommandPalette } from './shell/CommandPalette';
import { NotificationsBell } from './shell/NotificationsBell';
import { ReleaseAnnouncement } from './shell/ReleaseAnnouncement';
import { TaskDock } from './shell/TaskDock';
import { useReleases } from '../releases/releases-context';
import { formatDataScope } from '../lib/format';
import '../styles/shell.css';

interface NavigationItem {
  to: string;
  label: string;
  icon: IconName;
  testId: string;
  badge?: string;
  show?: (user: UserDto) => boolean;
}

const navigation: NavigationItem[] = [
  { to: '/dashboard', label: 'Dashboard', icon: 'dashboard', testId: 'dashboard-link' },
  { to: '/funnel', label: 'Funil comercial', icon: 'funnel', testId: 'funnel-link' },
  { to: '/tasks', label: 'Minhas Tarefas', icon: 'task', testId: 'tasks-link', show: (user) => user.role.permissions.includes('tarefas.self') || user.role.permissions.includes('tarefas.manage') },
  { to: '/finance', label: 'Meu Financeiro', icon: 'analytics', testId: 'finance-link', show: (user) => user.role.permissions.includes('financeiro.view') },
  { to: '/team', label: 'Minha Equipe', icon: 'team', testId: 'team-link', show: (user) => user.role.permissions.includes('equipe.view') || user.role.permissions.includes('tenant.roles') },
  { to: '/contacts', label: 'Contatos', icon: 'contacts', testId: 'contacts-link' },
  { to: '/conexoes', label: 'Conexões', icon: 'chat', testId: 'conexoes-link', badge: 'DEV' },
  { to: '/campanhas', label: 'Campanhas', icon: 'target', testId: 'campaigns-link', badge: 'DEV' },
  { to: '/inbox', label: 'Caixa de entrada', icon: 'chat', testId: 'inbox-link', badge: 'DEV' },
  { to: '/novidades', label: 'Novidades', icon: 'spark', testId: 'releases-link' },
];


const pageTitles: Record<string, { title: string; subtitle: string }> = {
  '/dashboard': { title: 'Dashboard', subtitle: 'Visão geral da operação comercial' },
  '/funnel': { title: 'Funil comercial', subtitle: 'Negócios, requisitos e próximos passos' },
  '/tasks': { title: 'Minhas Tarefas', subtitle: 'Cronograma, execução e tempo real' },
  '/finance': { title: 'Meu Financeiro', subtitle: 'Pipeline, receita e prontidão dos negócios' },
  '/team': { title: 'Minha Equipe & Governança', subtitle: 'Pessoas, hierarquia, carga e permissões' },
  '/contacts': { title: 'Contatos', subtitle: 'Pessoas, empresas e produtos dentro do seu escopo' },
  '/campanhas': { title: 'Campanhas', subtitle: 'Disparos em massa via Baileygate' },
  '/conexoes': { title: 'Conexões', subtitle: 'Gerencie suas conexões WhatsApp via Baileygate' },
  '/inbox': { title: 'Caixa de entrada', subtitle: 'Atendimento e histórico de conversas WhatsApp' },
  '/novidades': { title: 'Novidades', subtitle: 'O que evoluiu no seu Avant CRM, versão por versão' },
  '/platform': { title: 'Console SaaS', subtitle: 'Empresas, receita, convites e auditoria global' },
};

const scopeTooltips: Record<UserDto['role']['dataScope'], string> = {
  ALL: 'Escopo de acesso: Todos os dados',
  TEAM: 'Escopo de acesso: Sua equipe',
  OWN: 'Escopo de acesso: Seus registros',
};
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
  // Rail flutuante Noite: colapsado 72 / expandido 248, persistido. Hover-peek
  // (flyout por cima, ícones imóveis) e tooltip ocorrem no CSS (delay 250/400ms).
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
  // Hover-peek/tooltip do protótipo (noite-refinada): flyout ancorado em
  // overlay (left:84px) — o rail colapsado NUNCA muda de largura por causa
  // disso (bug "não recolhe": o antigo peek :focus-within segurava 248px).
  // Timers portados: abre 250ms, fecha com grace 140ms, tooltip 400ms mouse.
  const asideRef = useRef<HTMLElement | null>(null);
  const flyTimer = useRef(0);
  const flyCloseTimer = useRef(0);
  const tipTimer = useRef(0);
  const [flyOpen, setFlyOpen] = useState(false);
  const [flyTop, setFlyTop] = useState(64);
  const [flyHl, setFlyHl] = useState<string | null>(null);
  const [tip, setTip] = useState<{ label: string; count: string | undefined; top: number } | null>(null);
  const tipForRef = useRef<string | null>(null);
  const railNavRef = useRef<(HTMLElement | null)[]>([]);
  const clearRailTimers = useCallback(() => {
    window.clearTimeout(flyTimer.current);
    window.clearTimeout(flyCloseTimer.current);
    window.clearTimeout(tipTimer.current);
  }, []);
  const closeFlyout = useCallback(() => {
    window.clearTimeout(flyTimer.current);
    window.clearTimeout(flyCloseTimer.current);
    setFlyOpen(false);
  }, []);
  const scheduleFlyClose = useCallback(() => {
    window.clearTimeout(flyCloseTimer.current);
    flyCloseTimer.current = window.setTimeout(() => setFlyOpen(false), 140);
  }, []);
  const openFlyoutFor = useCallback((to: string) => {
    const aside = asideRef.current;
    const idx = navigation.findIndex((item) => item.to === to);
    const el = railNavRef.current[idx];
    if (!aside || !el) return;
    const nr = aside.getBoundingClientRect();
    const ar = el.getBoundingClientRect();
    const maxTop = Math.max(12, nr.height - 430);
    setFlyTop(Math.min(maxTop, Math.max(12, ar.top - nr.top - 6)));
    setFlyHl(to);
    window.clearTimeout(tipTimer.current);
    setTip(null);
    tipForRef.current = null;
    setFlyOpen(true);
  }, []);
  const showTipFor = useCallback((item: NavigationItem) => {
    // Tooltip NUNCA coexiste com o flyout aberto (duplicava o título no flyout).
    if (flyOpen) return;
    const aside = asideRef.current;
    const idx = navigation.findIndex((n) => n.to === item.to);
    const el = railNavRef.current[idx];
    if (!aside || !el || typeof window.matchMedia !== 'function' || window.matchMedia('(max-width: 767px)').matches) return;
    const nr = aside.getBoundingClientRect();
    const ar = el.getBoundingClientRect();
    const unread = item.to === '/novidades' && releaseFeed && releaseFeed.unreadCount > 0 ? String(releaseFeed.unreadCount) : undefined;
    setTip({ label: item.label, count: unread, top: ar.top - nr.top + ar.height / 2 - 14 });
    tipForRef.current = item.to;
  }, [releaseFeed, flyOpen]);
  const hideTip = useCallback(() => { setTip(null); tipForRef.current = null; }, []);
  const onNavEnter = useCallback((item: NavigationItem) => {
    if (!railCollapsed) return;
    window.clearTimeout(flyCloseTimer.current);
    if (tipForRef.current) showTipFor(item);
    else if (!flyOpen) {
      window.clearTimeout(tipTimer.current);
      tipTimer.current = window.setTimeout(() => showTipFor(item), 400);
    }
    if (flyOpen) openFlyoutFor(item.to);
    else {
      window.clearTimeout(flyTimer.current);
      flyTimer.current = window.setTimeout(() => openFlyoutFor(item.to), 250);
    }
  }, [railCollapsed, flyOpen, openFlyoutFor, showTipFor]);
  const onNavLeave = useCallback(() => {
    window.clearTimeout(tipTimer.current);
    window.clearTimeout(flyTimer.current);
    window.clearTimeout(flyCloseTimer.current);
    hideTip();
    if (flyOpen) scheduleFlyClose();
  }, [flyOpen, hideTip, scheduleFlyClose]);
  const onNavFocus = useCallback((item: NavigationItem) => {
    if (railCollapsed) showTipFor(item);
  }, [railCollapsed, showTipFor]);
  const onNavBlur = useCallback(() => { hideTip(); }, [hideTip]);
  useEffect(() => () => clearRailTimers(), [clearRailTimers]);
  const page = pageTitles[location.pathname] ?? pageTitles['/dashboard'];
  const closeCommand = useCallback(() => setCommandOpen(false), []);

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandOpen((open) => !open);
      }
      if (event.key === 'Escape') { setUserOpen(false); setMenuOpen(false); } // Esc fecha menu da conta; sino/dock fecham o seu via listener próprio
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
    <div className="app-canvas" data-releases-ready={!releasesLoading}>
      <div className="app-frame">
        {menuOpen && <button className="nav-scrim" aria-label="Fechar navegação" type="button" onClick={() => setMenuOpen(false)} />}
        <aside ref={asideRef} className={`sidebar rail${menuOpen ? ' is-open' : ''}`} aria-label="Navegação principal" data-collapsed={railCollapsed}
          onMouseLeave={() => { window.clearTimeout(tipTimer.current); hideTip(); if (flyOpen) scheduleFlyClose(); }}>
          <div className="brand"><BrandMark /><div><strong>avantCRM</strong><span>{location.pathname === '/platform' ? 'Console SaaS' : 'Operação comercial'}</span></div></div>
          {user.isSuperAdmin && !user.impersonatedTenantId && <div className="shell-plane-switch" aria-label="Alternar plano de trabalho"><button type="button" className={location.pathname !== '/platform' ? 'is-active' : ''} onClick={() => { void navigate('/dashboard'); }}>Operação</button><button type="button" className={location.pathname === '/platform' ? 'is-active' : ''} onClick={() => { void navigate('/platform'); }}>Console SaaS</button></div>}
          <button className="shell-search-button" type="button" data-testid="command-button" aria-label="Buscar" aria-keyshortcuts="Control+k Meta+k" onClick={() => setCommandOpen(true)}><Icon name="search" size={15} /><span>Buscar…</span><kbd aria-hidden="true">Ctrl+K</kbd></button>
          <div className="nav-section-label">Área de trabalho</div>
          <nav className="main-nav">
            {navigation.filter((item) => !item.show || item.show(user)).map((item) => {
              const allowedRoutes = devOnlyRoutes[item.to];
              const allowed = !allowedRoutes || allowedRoutes.includes(user.email);
              const unread = item.to === '/novidades' && releaseFeed && releaseFeed.unreadCount > 0 ? releaseFeed.unreadCount : 0;
              const setRowRef = (el: HTMLElement | null) => {
                const idx = navigation.findIndex((n) => n.to === item.to);
                if (idx >= 0) railNavRef.current[idx] = el;
              };
              const rowProps = {
                onMouseEnter: () => onNavEnter(item),
                onMouseLeave: onNavLeave,
                onFocus: () => onNavFocus(item),
                onBlur: onNavBlur,
              };
              if (!allowed) {
                return (
                  <button key={item.to} ref={setRowRef} type="button" {...rowProps} className="nav-item nav-item-dev nav-item-dev-locked" data-testid={item.testId} disabled aria-disabled="true" title="Funcionalidade em desenvolvimento" aria-label={`${item.label} — funcionalidade em desenvolvimento`}>
                    <span className="nav-rail" /><Icon name={item.icon} size={17} /><span className="nav-item-label">{item.label}</span>
                    {item.badge && <span className="nav-dev-badge" aria-label="Funcionalidade em desenvolvimento">{item.badge}</span>}
                    {unread > 0 && <span className="shell-notification-count nav-release-count" aria-label={`${unread} não lidas`}>{unread}</span>}
                  </button>
                );
              }
              return (
                <NavLink key={item.to} ref={setRowRef} to={item.to} data-testid={item.testId} {...rowProps}
                  aria-label={railCollapsed ? item.label : undefined}
                  onClick={() => { setMenuOpen(false); closeFlyout(); }}
                  className={({ isActive }) => `nav-item${isActive ? ' active' : ''}${item.badge ? ' nav-item-dev' : ''}`}>
                  <span className="nav-rail" /><Icon name={item.icon} size={17} /><span className="nav-item-label">{item.label}</span>
                  {item.badge && <span className="nav-dev-badge" aria-label="Funcionalidade em desenvolvimento">{item.badge}</span>}
                  {unread > 0 && <span className="shell-notification-count nav-release-count" aria-label={`${unread} não lidas`}>{unread}</span>}
                </NavLink>
              );
            })}
          </nav>
          <div className="sidebar-spacer" />
          <div className="rail-footer">
            <button className="rail-toggle" type="button" onClick={() => { toggleRail(); clearRailTimers(); setFlyOpen(false); setTip(null); tipForRef.current = null; }} aria-expanded={!railCollapsed} aria-label={railCollapsed ? 'Expandir navegação' : 'Recolher navegação'} title={railCollapsed ? 'Expandir navegação' : 'Recolher navegação'}><Icon name={railCollapsed ? 'chevrons-right' : 'chevrons-left'} size={16} /><span className="rail-label">{railCollapsed ? 'Expandir' : 'Recolher'}</span></button>
            <div className="sidebar-user"><span className="avatar" style={{ backgroundColor: user.color }}>{user.initials}</span><div className="user-copy"><strong>{user.name}</strong><span>{user.role.name}</span></div><button className="icon-button logout-button" type="button" data-testid="logout-button" onClick={() => { void handleLogout(); }} disabled={loggingOut} aria-label={loggingOut ? 'Saindo…' : 'Sair da conta'} title="Sair da conta"><Icon name="logout" size={17} /></button></div>
          </div>
          {railCollapsed && flyOpen && (
            <div className="rail-flyout is-open" role="menu" aria-label="Menu expandido" style={{ top: flyTop }} data-testid="rail-flyout"
              onMouseEnter={() => { window.clearTimeout(flyCloseTimer.current); hideTip(); }}
              onMouseLeave={scheduleFlyClose}>
              <div className="fly-head">avantCRM</div>
              {navigation.filter((item) => !item.show || item.show(user)).map((item, idx) => {
                const allowedRoutesFly = devOnlyRoutes[item.to];
                const allowedFly = !allowedRoutesFly || allowedRoutesFly.includes(user.email);
                const active = location.pathname === item.to;
                const unreadFly = item.to === '/novidades' && releaseFeed && releaseFeed.unreadCount > 0 ? releaseFeed.unreadCount : 0;
                const inner = (
                  <>
                    <span className="fly-ic"><Icon name={item.icon} size={18} /></span>
                    <span className="fly-label">{item.label}</span>
                    {item.badge && <span className="fly-badge" aria-label="Funcionalidade em desenvolvimento">{item.badge}</span>}
                    {unreadFly > 0 && <span className="fly-count tabular-nums" aria-label={`${unreadFly} não lidas`}>{unreadFly}</span>}
                  </>
                );
                const cls = `fly-item rail-fly-btn${active ? ' is-active' : ''}${flyHl === item.to ? ' hl' : ''}`;
                const style = { '--d': `${idx * 20}ms` } as React.CSSProperties;
                if (!allowedFly) {
                  return (
                    <span key={item.to} className="rail-fly-item" style={style}>
                      <button type="button" className={cls} disabled aria-disabled="true" aria-label={`${item.label} — funcionalidade em desenvolvimento`}
                        onMouseEnter={() => { setFlyHl(item.to); }}>{inner}</button>
                    </span>
                  );
                }
                return (
                  <span key={item.to} className="rail-fly-item" style={style}>
                    <NavLink to={item.to} className={cls} onMouseEnter={() => { setFlyHl(item.to); }}
                      onClick={() => { setMenuOpen(false); closeFlyout(); }}>{inner}</NavLink>
                  </span>
                );
              })}
            </div>
          )}
          {railCollapsed && tip && !flyOpen && (
            <div className="rail-tooltip is-show" role="tooltip" style={{ top: tip.top }}>{tip.label}{tip.count && <span className="tt-count tabular-nums">· {tip.count}</span>}</div>
          )}
        </aside>
        <div className="workspace">
          <header className="topbar shell-bar">
            {/* Refatoração Noite: o protótipo não tem topbar — o título da página
                vive no pagehead de cada tela (h1/h2 próprio). Aqui fica só a
                régua de ações (dock/sino/escopo/conta) à direita, como um
                utility bar fina; o h1 sr-only preserva o nome acessível. */}
            <h1 className="sr-only">{page?.title}</h1>
            <div className="topbar-title"><button className="icon-button mobile-menu" type="button" aria-label="Abrir navegação" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}><Icon name="menu" /></button></div>
            <div className="shell-topbar-actions">
              {(user.role.permissions.includes('tarefas.self') || user.role.permissions.includes('tarefas.manage')) && <TaskDock />}
              <NotificationsBell />
              <span className="scope-pill" title={scopeTooltips[user.role.dataScope]} aria-label={scopeTooltips[user.role.dataScope]}>{formatDataScope(user.role.dataScope)}</span>
              <div className="shell-popover-anchor"><button className="shell-user-trigger" type="button" aria-expanded={userOpen} onClick={() => setUserOpen((open) => !open)}><span className="avatar avatar-small" style={{ backgroundColor: user.color }}>{user.initials}</span><span>{user.name.split(' ')[0]}</span><Icon name="chevron-down" size={12} /></button>{userOpen && <><button className="shell-popover-scrim" type="button" aria-label="Fechar menu da conta" onClick={() => setUserOpen(false)} /><section className="shell-popover shell-user-menu"><div><strong>{user.name}</strong><span>{user.email}</span><small>{user.role.name} · {formatDataScope(user.role.dataScope)}</small><small className="shell-user-version">{releasesLoading ? 'Verificando versão…' : releaseFeed ? `Versão ${releaseFeed.currentVersion}` : 'Versão indisponível'}</small></div></section></>}</div>
            </div>
          </header>
          {logoutError && <p className="shell-error-banner" role="alert">{logoutError}</p>}
          {user.impersonatedTenantId && <section className="shell-impersonation" aria-label="Impersonação ativa"><Icon name="eye" size={16} /><span>Você está visualizando uma empresa cliente em modo de impersonação.</span><button className="button button-secondary button-compact" type="button" disabled={leavingImpersonation} onClick={() => { void stopImpersonation(); }}>{leavingImpersonation ? 'Saindo…' : 'Encerrar impersonação'}</button></section>}
          <main className="page-content" id="main-content"><Outlet /></main>
        </div>
      </div>
      {commandOpen && <CommandPalette onClose={closeCommand} />}
      <ReleaseAnnouncement />
    </div>
  );
}
