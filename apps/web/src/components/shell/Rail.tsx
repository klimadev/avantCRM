import { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import type { ContactDto, FunnelDto, UserDto } from '@avantcrm/contracts';
import { apiRequest } from '../../lib/api';
import { devOnlyRoutes } from '../../lib/dev-routes';
import { DotLogo, Icon, type IconName } from '../Icon';

interface RailItem {
  id: string;
  label: string;
  group: 'principal' | 'rotina' | 'sistema' | 'superadmin';
  icon: IconName;
  to?: string;
  testId?: string;
  show?: (user: UserDto) => boolean;
  /** Count derivado de dado real (nunca mock). */
  count?: (ctx: RailCounts) => string | undefined;
  /** Sublabel sob o label (só Contatos, como no protótipo). */
  sub?: (ctx: RailCounts) => string | undefined;
}

interface RailCounts {
  deals: number | undefined;
  stale: number | undefined;
  unread: number | undefined;
  inboxUnread: number | undefined;
}

const STALE_MS = 7 * 86_400_000;

/** Itens do protótipo mapeados para rotas reais. Itens sem rota real
 *  (Relatórios/Configurações) e avisos DEV fora do protótipo não entram:
 *  a imagem manda. Campanhas/Conexões/Caixa/Novidades vivem no grupo
 *  SISTEMA como itens reais, sem badge. Empresas/Produtos moram DENTRO de
 *  Contatos (?secao=) — sem item duplicado na rail. Agenda (/agenda) é o
 *  calendário mensal real; Atividades (/tasks) é a lista do dia. O grupo
 *  SUPER ADMIN só aparece para isSuperAdmin (Console SaaS na navbar). */
const ITEMS: RailItem[] = [
  { id: 'dashboard', label: 'Dashboard', group: 'principal', icon: 'home', to: '/dashboard', testId: 'dashboard-link' },
  { id: 'negocios', label: 'Negócios', group: 'principal', icon: 'briefcase', to: '/funnel', testId: 'funnel-link', count: (c) => (c.deals === undefined ? undefined : String(c.deals)) },
  {
    id: 'contatos', label: 'Contatos', group: 'principal', icon: 'users', to: '/contacts', testId: 'contacts-link',
    sub: (c) => (c.stale !== undefined && c.stale > 0 ? `Sem retorno · ${c.stale}` : undefined),
  },
  { id: 'campanhas', label: 'Campanhas', group: 'principal', icon: 'send', to: '/campanhas', testId: 'campaigns-link' },
  { id: 'agenda', label: 'Agenda', group: 'rotina', icon: 'calendar', to: '/agenda', testId: 'agenda-link', show: (u) => u.role.permissions.includes('tarefas.self') || u.role.permissions.includes('tarefas.manage') },
  { id: 'atividades', label: 'Atividades', group: 'rotina', icon: 'task', to: '/tasks', testId: 'tasks-link', show: (u) => u.role.permissions.includes('tarefas.self') || u.role.permissions.includes('tarefas.manage') },
  { id: 'financeiro', label: 'Meu Financeiro', group: 'rotina', icon: 'analytics', to: '/finance', testId: 'finance-link', show: (u) => u.role.permissions.includes('financeiro.view') },
  { id: 'equipe', label: 'Equipe', group: 'sistema', icon: 'users', to: '/team', testId: 'team-link', show: (u) => u.role.permissions.includes('equipe.view') || u.role.permissions.includes('tenant.roles') },
  { id: 'conexoes', label: 'Conexões', group: 'sistema', icon: 'chat', to: '/conexoes', testId: 'conexoes-link' },
  { id: 'caixa', label: 'Caixa de entrada', group: 'sistema', icon: 'mail', to: '/inbox', testId: 'inbox-link', count: (c) => (c.inboxUnread ? (c.inboxUnread > 99 ? '99+' : String(c.inboxUnread)) : undefined) },
  { id: 'novidades', label: 'Novidades', group: 'sistema', icon: 'spark', to: '/novidades', testId: 'releases-link', count: (c) => (c.unread ? String(c.unread) : undefined) },
  { id: 'console', label: 'Console SaaS', group: 'superadmin', icon: 'sliders', to: '/platform', testId: 'platform-link', show: (u) => u.isSuperAdmin },
];

const GROUPS: { key: RailItem['group']; label: string }[] = [
  { key: 'principal', label: 'PRINCIPAL' },
  { key: 'rotina', label: 'ROTINA' },
  { key: 'sistema', label: 'SISTEMA' },
  { key: 'superadmin', label: 'SUPER ADMIN' },
];

interface RailProps {
  user: UserDto;
  collapsed: boolean;
  onToggle: () => void;
  onOpenMenu: () => void;
  onOpenCommand: () => void;
  onLogout: () => Promise<void>;
  loggingOut: boolean;
  unreadReleases: number;
}

/** Rail fiel ao protótipo Noite (imagem): logo laranja, grupos
 *  PRINCIPAL/ROTINA/SISTEMA, ativo tint+barra, sublabel "Sem retorno · N"
 *  em Contatos, perfil no rodapé, Recolher funcional e FAB laranja com
 *  menu de criação. Colapsada: flyout hover-peek (ícones imóveis, nunca
 *  muda a largura) + tooltip — timers do protótipo (250/140/400ms). */
export function Rail({ user, collapsed, onToggle, onOpenMenu, onOpenCommand, onLogout, loggingOut, unreadReleases }: RailProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const asideRef = useRef<HTMLElement | null>(null);
  const rowRefs = useRef(new Map<string, HTMLElement>());
  const flyTimer = useRef(0);
  const flyCloseTimer = useRef(0);
  const tipTimer = useRef(0);
  const tipForRef = useRef<string | null>(null);
  const [flyOpen, setFlyOpen] = useState(false);
  const [flyTop, setFlyTop] = useState(64);
  const [flyHl, setFlyHl] = useState<string | null>(null);
  const [tip, setTip] = useState<{ label: string; count: string | undefined; top: number } | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [counts, setCounts] = useState<RailCounts>({ deals: undefined, stale: undefined, unread: unreadReleases, inboxUnread: undefined });
  /** Counts reais: negócios abertos = soma de openDeals dos funis;
   *  sem retorno = contatos com toque ≥7d. Falha de rede = sem count
   *  (undefined), nunca inventa. */
  useEffect(() => {
    let alive = true;
    void Promise.allSettled([
      apiRequest<FunnelDto[]>('/api/funnels'),
      apiRequest<ContactDto[]>('/api/contacts'),
      apiRequest<{ unread: number; chats: number }>('/api/inbox/unread'),
    ]).then(([funnels, contacts, inboxUnread]) => {
      if (!alive) return;
      const dealsCount = funnels.status === 'fulfilled' ? funnels.value.reduce((sum, f) => sum + (f.openDeals ?? 0), 0) : undefined;
      let stale: number | undefined;
      if (contacts.status === 'fulfilled') {
        const now = Date.now();
        stale = contacts.value.filter((c) => c.lastTouch && now - Date.parse(c.lastTouch.at) >= STALE_MS).length;
      }
      const nextInboxUnread = inboxUnread.status === 'fulfilled' ? inboxUnread.value.unread : undefined;
      setCounts((prev) => ({ ...prev, deals: dealsCount, stale, inboxUnread: nextInboxUnread }));
    });
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    let alive = true;
    const refresh = () => {
      void apiRequest<{ unread: number; chats: number }>('/api/inbox/unread')
        .then((data) => { if (alive) setCounts((prev) => ({ ...prev, inboxUnread: data.unread })); })
        .catch(() => undefined);
    };
    const timer = window.setInterval(refresh, 30_000);
    window.addEventListener('focus', refresh);
    return () => { alive = false; window.clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, []);
  useEffect(() => { setCounts((prev) => ({ ...prev, unread: unreadReleases })); }, [unreadReleases]);
  useEffect(() => () => { window.clearTimeout(flyTimer.current); window.clearTimeout(flyCloseTimer.current); window.clearTimeout(tipTimer.current); }, []);

  const visible = useMemo(() => ITEMS.filter((i) => !i.show || i.show(user)), [user]);
  const allowed = (item: RailItem) => {
    if (!item.to) return false;
    const path = item.to.split('?')[0]!;
    const routes = devOnlyRoutes[path];
    return !routes || routes.includes(user.email);
  };

  const isActive = (item: RailItem) => {
    if (!item.to) return false;
    const path = item.to.split('?')[0]!;
    return location.pathname === path;
  };

  const clearTimers = () => { window.clearTimeout(flyTimer.current); window.clearTimeout(flyCloseTimer.current); window.clearTimeout(tipTimer.current); };
  const hideTip = () => { setTip(null); tipForRef.current = null; };
  const scheduleFlyClose = () => { window.clearTimeout(flyCloseTimer.current); flyCloseTimer.current = window.setTimeout(() => setFlyOpen(false), 140); };
  const openFlyoutFor = (id: string) => {
    const aside = asideRef.current;
    const el = rowRefs.current.get(id);
    if (!aside || !el) return;
    const nr = aside.getBoundingClientRect();
    const ar = el.getBoundingClientRect();
    const maxTop = Math.max(12, nr.height - 430);
    setFlyTop(Math.min(maxTop, Math.max(12, ar.top - nr.top - 6)));
    setFlyHl(id);
    window.clearTimeout(tipTimer.current);
    hideTip();
    setFlyOpen(true);
  };
  const showTipFor = (item: RailItem) => {
    if (flyOpen) return;
    const aside = asideRef.current;
    const el = rowRefs.current.get(item.id);
    if (!aside || !el || typeof window.matchMedia !== 'function' || window.matchMedia('(max-width: 899px)').matches) return;
    const nr = aside.getBoundingClientRect();
    const ar = el.getBoundingClientRect();
    setTip({ label: item.label, count: item.count?.(counts), top: ar.top - nr.top + ar.height / 2 - 14 });
    tipForRef.current = item.id;
  };
  const onEnter = (item: RailItem) => {
    if (!collapsed) return;
    window.clearTimeout(flyCloseTimer.current);
    if (tipForRef.current) showTipFor(item);
    else if (!flyOpen) { window.clearTimeout(tipTimer.current); tipTimer.current = window.setTimeout(() => showTipFor(item), 400); }
    if (flyOpen) openFlyoutFor(item.id);
    else { window.clearTimeout(flyTimer.current); flyTimer.current = window.setTimeout(() => openFlyoutFor(item.id), 250); }
  };
  const onLeave = () => {
    window.clearTimeout(tipTimer.current);
    window.clearTimeout(flyTimer.current);
    window.clearTimeout(flyCloseTimer.current);
    hideTip();
    if (flyOpen) scheduleFlyClose();
  };

  const createActions: { label: string; icon: IconName; run: () => void }[] = [
    { label: 'Novo contato', icon: 'user', run: () => { void navigate('/contacts?create=contact'); } },
    { label: 'Nova empresa', icon: 'building', run: () => { void navigate('/contacts?secao=empresas&create=company'); } },
    { label: 'Novo negócio', icon: 'briefcase', run: () => { void navigate('/funnel?create=true'); } },
    { label: 'Nova tarefa', icon: 'task', run: () => { void navigate('/tasks?create=true'); } },
  ];

  const rowContent = (item: RailItem) => {
    const count = item.count?.(counts);
    const sub = item.sub?.(counts);
    return (
      <>
        <span className="nav-item-bar" aria-hidden="true" />
        <span className="nav-item-ic"><Icon name={item.icon} size={20} /></span>
        <span className="nav-texts">
          <span className="nav-label">{item.label}</span>
          {sub && <span className="nav-sub">{sub}</span>}
        </span>
        {count && <span className="nav-count num" data-count-for={item.id}>{count}</span>}
      </>
    );
  };

  return (
    <aside ref={asideRef} className="rail" data-collapsed={collapsed} aria-label="Navegação principal"
      onMouseLeave={() => { window.clearTimeout(tipTimer.current); hideTip(); if (flyOpen) scheduleFlyClose(); }}>
      <div className="rail-brand">
        <DotLogo size={26} />
        <span className="rail-brand-text">avant<b>CRM</b></span>
      </div>
      <button type="button" className="shell-search-button rail-search" data-testid="command-button" aria-label="Buscar" aria-keyshortcuts="Control+k Meta+k" onClick={onOpenCommand}>
        <Icon name="search" size={16} /><span className="rail-search-label">Buscar…</span><kbd aria-hidden="true">Ctrl+K</kbd>
      </button>
      <div className="rail-scroll">
        {GROUPS.map((group) => (
          <div className="rail-group" key={group.key}>
            <div className="group-label">{group.label}</div>
            {visible.filter((i) => i.group === group.key).map((item) => {
              const setRef = (el: HTMLElement | null) => { if (el) rowRefs.current.set(item.id, el); else rowRefs.current.delete(item.id); };
              const handlers = {
                onMouseEnter: () => onEnter(item),
                onMouseLeave: onLeave,
                onFocus: () => { if (collapsed) showTipFor(item); },
                onBlur: hideTip,
              };
              if (!allowed(item)) {
                return (
                  <button key={item.id} ref={setRef} type="button" {...handlers} className="nav-item is-locked" data-testid={item.testId} disabled aria-disabled="true"
                    title="Funcionalidade em desenvolvimento" aria-label={`${item.label} — funcionalidade em desenvolvimento`}>
                    {rowContent(item)}
                  </button>
                );
              }
              return (
                <NavLink key={item.id} ref={setRef} to={item.to!} {...handlers} data-testid={item.testId}
                  aria-label={collapsed ? item.label : undefined}
                  onClick={() => { onOpenMenu(); setFlyOpen(false); setCreateOpen(false); }}
                  className={`nav-item${isActive(item) ? ' is-active' : ''}`}>
                  {rowContent(item)}
                </NavLink>
              );
            })}
          </div>
        ))}
      </div>
      <div className="rail-foot">
        <div className="rail-profile">
          <span className="avatar" style={{ backgroundColor: user.color }} aria-hidden="true">{user.initials}</span>
          <span className="profile-meta">
            <span className="pn">{user.name}</span>
            <span className="pr">{user.role.name}</span>
          </span>
          <button type="button" className="rail-logout" data-testid="logout-button" onClick={() => { void onLogout(); }} disabled={loggingOut}
            aria-label={loggingOut ? 'Saindo…' : 'Sair da conta'} title="Sair da conta">
            <Icon name="logout" size={16} />
          </button>
        </div>
        <div className="rail-footrow">
          <button type="button" className="rail-toggle" onClick={() => { onToggle(); clearTimers(); setFlyOpen(false); hideTip(); }}
            aria-expanded={!collapsed} aria-label={collapsed ? 'Expandir navegação' : 'Recolher navegação'}>
            <Icon name="chevron-left" size={16} /><span className="toggle-label">{collapsed ? 'Expandir' : 'Recolher'}</span>
          </button>
          <button type="button" className="rail-fab" aria-label="Criar novo" title="Criar novo" aria-haspopup="menu" aria-expanded={createOpen}
            onClick={() => setCreateOpen((v) => !v)}>
            <Icon name="plus" size={22} />
          </button>
        </div>
      </div>

      {createOpen && (
        <>
          <button type="button" className="rail-create-scrim" aria-label="Fechar menu de criação" onClick={() => setCreateOpen(false)} />
          <div className="rail-create-menu" role="menu" aria-label="Criar novo">
            {createActions.map((a) => (
              <button key={a.label} type="button" role="menuitem" className="rail-create-item" onClick={() => { setCreateOpen(false); a.run(); }}>
                <span className="rail-create-ic"><Icon name={a.icon} size={16} /></span>{a.label}
              </button>
            ))}
          </div>
        </>
      )}

      {collapsed && flyOpen && (
        <div className="rail-flyout is-open" role="menu" aria-label="Menu expandido" style={{ top: flyTop }} data-testid="rail-flyout"
          onMouseEnter={() => { window.clearTimeout(flyCloseTimer.current); hideTip(); }}
          onMouseLeave={scheduleFlyClose}>
          <div className="fly-head">avantCRM</div>
          {GROUPS.map((group) => {
            const groupItems = visible.filter((i) => i.group === group.key);
            if (!groupItems.length) return null;
            return (
            <div key={group.key}>
              <div className="fly-group">{group.label}</div>
              {groupItems.map((item) => {
                const count = item.count?.(counts);
                const sub = item.sub?.(counts);
                const active = isActive(item);
                const globalIdx = visible.findIndex((v) => v.id === item.id);
                const style = { '--d': `${globalIdx * 20}ms` } as React.CSSProperties;
                if (!allowed(item)) {
                  return (
                    <span key={item.id} className="rail-fly-item" style={style}>
                      <button type="button" className={`fly-item${active ? ' is-active' : ''}`} disabled aria-disabled="true"
                        aria-label={`${item.label} — funcionalidade em desenvolvimento`} onMouseEnter={() => setFlyHl(item.id)}>
                        <span className="fly-ic"><Icon name={item.icon} size={18} /></span>
                        <span className="fly-texts"><span className="fly-label">{item.label}</span>{sub && <span className="fly-sub">{sub}</span>}</span>
                      </button>
                    </span>
                  );
                }
                return (
                  <span key={item.id} className="rail-fly-item" style={style}>
                    <NavLink to={item.to!} className={`fly-item${active ? ' is-active' : ''}${flyHl === item.id ? ' hl' : ''}`}
                      onMouseEnter={() => setFlyHl(item.id)} onClick={() => { onOpenMenu(); setFlyOpen(false); }}>
                      <span className="fly-bar" aria-hidden="true" />
                      <span className="fly-ic"><Icon name={item.icon} size={18} /></span>
                      <span className="fly-texts"><span className="fly-label">{item.label}</span>{sub && <span className="fly-sub">{sub}</span>}</span>
                      {count && <span className="nav-count num">{count}</span>}
                    </NavLink>
                  </span>
                );
              })}
            </div>
            );
          })}
        </div>
      )}
      {collapsed && tip && !flyOpen && (
        <div className="rail-tooltip is-show" role="tooltip" style={{ top: tip.top }}>
          {tip.label}{tip.count && <span className="tt-count num">· {tip.count}</span>}
        </div>
      )}
    </aside>
  );
}
