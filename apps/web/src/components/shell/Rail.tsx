import { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import type { ContactDto, FunnelDto, UserDto } from '@avantcrm/contracts';
import { apiRequest } from '../../lib/api';
import { useReleases } from '../../releases/releases-context';
import { Icon, type IconName } from '../Icon';

interface RailItem {
  id: string;
  label: string;
  group: 'principal' | 'rotina' | 'sistema' | 'superadmin';
  icon: IconName;
  to?: string;
  testId?: string;
  show?: (user: UserDto) => boolean;
  count?: (ctx: RailCounts) => string | undefined;
  sub?: (ctx: RailCounts) => string | undefined;
}

interface RailCounts {
  deals: number | undefined;
  stale: number | undefined;
  unread: number | undefined;
  inboxUnread: number | undefined;
}

const STALE_MS = 7 * 86_400_000;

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
  { id: 'equipe', label: 'Equipe & IA', group: 'sistema', icon: 'users', to: '/team', testId: 'team-link', show: (u) => u.role.permissions.includes('equipe.view') || u.role.permissions.includes('tenant.roles') },
  { id: 'conexoes', label: 'Conexões', group: 'sistema', icon: 'chat', to: '/conexoes', testId: 'conexoes-link' },
  { id: 'caixa', label: 'Caixa de entrada', group: 'sistema', icon: 'mail', to: '/inbox', testId: 'inbox-link', count: (c) => (c.inboxUnread ? (c.inboxUnread > 99 ? '99+' : String(c.inboxUnread)) : undefined) },
  { id: 'novidades', label: 'Novidades', group: 'sistema', icon: 'spark', to: '/novidades', testId: 'releases-link', count: (c) => (c.unread ? String(c.unread) : undefined) },
  { id: 'console', label: 'Console SaaS', group: 'superadmin', icon: 'sliders', to: '/platform', testId: 'platform-link', show: (u) => u.isSuperAdmin },
];

const GROUPS: { key: RailItem['group']; label: string }[] = [
  { key: 'principal', label: 'Principal' },
  { key: 'rotina', label: 'Rotina' },
  { key: 'sistema', label: 'Sistema' },
  { key: 'superadmin', label: 'Super Admin' },
];

interface RailProps {
  user: UserDto;
  collapsed: boolean;
  mobileOpen?: boolean;
  onToggle: () => void;
  onOpenMenu: () => void;
  onOpenCommand: () => void;
  onLogout: () => Promise<void>;
  loggingOut: boolean;
  unreadReleases: number;
}

export function Rail({
  user,
  collapsed,
  mobileOpen,
  onToggle,
  onOpenMenu,
  onOpenCommand,
  onLogout,
  loggingOut,
  unreadReleases,
}: RailProps) {
  const { feed: releaseFeed, loading: releasesLoading } = useReleases();
  const location = useLocation();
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
  const [counts, setCounts] = useState<RailCounts>({ deals: undefined, stale: undefined, unread: unreadReleases, inboxUnread: undefined });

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
    const viewportClamp = Math.max(12, window.innerHeight - 36);
    setFlyTop(Math.min(viewportClamp, Math.min(maxTop, Math.max(12, ar.top - nr.top - 6))));
    window.clearTimeout(tipTimer.current);
    hideTip();
    setFlyOpen(true);
  };
  const showTipFor = (item: RailItem) => {
    if (flyOpen) return;
    const aside = asideRef.current;
    const el = rowRefs.current.get(item.id);
    if (!aside || !el || typeof window.matchMedia !== 'function' || window.matchMedia('(max-width: 768px)').matches) return;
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

  const rowContent = (item: RailItem) => {
    const count = item.count?.(counts);
    const sub = item.sub?.(counts);
    return (
      <>
        <span className="flex-shrink-0 w-5 h-5"><Icon name={item.icon} size={17} /></span>
        <span className={`flex-1 flex flex-col min-w-0${collapsed ? ' hidden' : ''}`}>
          <span className="truncate">{item.label}</span>
          {sub && <span className="text-xs text-muted-foreground truncate">{sub}</span>}
        </span>
        {count && <span className="flex-shrink-0 px-1.5 py-0.5 text-xs font-medium bg-primary/10 text-primary rounded-full">{count}</span>}
      </>
    );
  };

  return (
    <aside
      ref={asideRef}
      className={`fixed inset-y-0 left-0 z-50 h-full border-r border-border bg-card flex flex-col transition-all duration-200 ${
        collapsed ? 'w-16' : 'w-64'
      } ${mobileOpen ? 'translate-x-0' : '-translate-x-full'} lg:relative lg:inset-auto lg:sticky lg:top-0 lg:h-dvh lg:translate-x-0 lg:shrink-0`}
      data-collapsed={collapsed}
      aria-label="Navegação principal"
      onMouseLeave={() => { window.clearTimeout(tipTimer.current); hideTip(); if (flyOpen) scheduleFlyClose(); }}
    >
      <div className="flex items-center gap-2 px-3 py-4 border-b border-border">
        <span className="w-2 h-2 rounded-full bg-primary" aria-hidden="true" />
        <span className={`text-sm font-bold text-foreground${collapsed ? ' hidden' : ''}`}>avant<strong>CRM</strong></span>
      </div>
      <div className="flex items-center gap-1.5 px-3 py-2 text-xs text-muted-foreground">
        <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" aria-hidden="true" />
        {releasesLoading ? 'Closed Beta' : releaseFeed ? `v${releaseFeed.currentVersion} · Closed Beta` : 'Closed Beta'}
      </div>
      <button
        type="button"
        className={`mx-3 my-1 flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground bg-muted/70 hover:bg-muted hover:text-foreground rounded-lg border border-border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring shrink-0 cursor-pointer${collapsed ? ' justify-center px-2 mx-2' : ''}`}
        data-testid="command-button"
        aria-label="Buscar"
        aria-keyshortcuts="Control+k Meta+k"
        onClick={onOpenCommand}
      >
        <Icon name="search" size={15} className="shrink-0" />
        <span className={`flex-1 text-left truncate${collapsed ? ' hidden' : ''}`}>Buscar…</span>
        <kbd aria-hidden="true" className={`hidden lg:inline-flex items-center rounded border border-border bg-background px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground shrink-0${collapsed ? ' hidden' : ''}`}>Ctrl+K</kbd>
      </button>
      <div className="flex-1 overflow-y-auto px-2 py-2">
        {GROUPS.map((group) => {
          const groupItems = visible.filter((i) => i.group === group.key);
          if (!groupItems.length) return null;
          return (
            <div className="py-2" key={group.key}>
              <div className="px-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{group.label}</div>
              {groupItems.map((item) => {
                const setRef = (el: HTMLElement | null) => { if (el) rowRefs.current.set(item.id, el); else rowRefs.current.delete(item.id); };
                const handlers = {
                  onMouseEnter: () => onEnter(item),
                  onMouseLeave: onLeave,
                  onFocus: () => { if (collapsed) showTipFor(item); },
                  onBlur: hideTip,
                };
                return (
                  <NavLink
                    key={item.id}
                    ref={setRef}
                    to={item.to!}
                    {...handlers}
                    data-testid={item.testId}
                    aria-label={collapsed ? item.label : undefined}
                    onClick={() => { onOpenMenu(); setFlyOpen(false); }}
                    className={`flex items-center gap-3 px-3 py-2 text-sm rounded-lg border transition-colors cursor-pointer ${
                      isActive(item)
                        ? 'bg-primary/10 text-primary font-semibold border-primary/20'
                        : 'border-transparent font-medium text-muted-foreground hover:bg-muted hover:text-foreground'
                    }`}
                  >
                    {rowContent(item)}
                  </NavLink>
                );
              })}
            </div>
          );
        })}
      </div>
      <div className="border-t border-border p-3">
        <div className="flex items-center gap-3 px-2">
          <span className="h-8 w-8 rounded-full text-sm font-medium flex items-center justify-center" style={{ backgroundColor: user.color }} aria-hidden="true">{user.initials}</span>
          <span className={`flex-1 flex flex-col min-w-0${collapsed ? ' hidden' : ''}`}>
            <strong className="truncate">{user.name}</strong>
            <span className="text-xs text-muted-foreground truncate">{user.role.name}</span>
          </span>
          <button
            type="button"
            className="shrink-0 size-8 grid place-items-center rounded-md hover:bg-destructive/10 hover:text-destructive transition-colors"
            data-testid="logout-button"
            onClick={() => { void onLogout(); }}
            disabled={loggingOut}
            aria-label={loggingOut ? 'Saindo…' : 'Sair da conta'}
            title="Sair da conta"
          >
            <Icon name="logout" size={16} />
          </button>
        </div>
          <button
            type="button"
            className={`mt-2 w-full px-3 py-2 text-xs font-medium text-muted-foreground rounded-lg hover:bg-accent transition-colors${collapsed ? ' rotate-180' : ''}`}
            onClick={() => { onToggle(); clearTimers(); setFlyOpen(false); hideTip(); }}
            aria-expanded={!collapsed}
            aria-label={collapsed ? 'Expandir navegação' : 'Recolher navegação'}
          >
            <Icon name={collapsed ? 'chevron-right' : 'chevron-left'} size={14} />
            <span className="sr-only">{collapsed ? 'Expandir navegação' : 'Recolher navegação'}</span>
          </button>
      </div>

      {collapsed && flyOpen && (
        <div
          className="fixed left-16 top-0 z-50 w-64 max-h-[calc(100dvh-24px)] overflow-y-auto bg-card border-r border-border shadow-lg"
          role="menu"
          aria-label="Menu expandido"
          style={{ top: flyTop }}
          data-testid="rail-flyout"
          onMouseEnter={() => { window.clearTimeout(flyCloseTimer.current); hideTip(); }}
          onMouseLeave={scheduleFlyClose}
        >
          <div className="px-3 py-3 font-semibold text-foreground border-b border-border">avantCRM</div>
          {GROUPS.map((group) => {
            const groupItems = visible.filter((i) => i.group === group.key);
            if (!groupItems.length) return null;
            return (
              <div key={group.key}>
                <div className="px-3 py-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{group.label}</div>
                {groupItems.map((item) => {
                  const count = item.count?.(counts);
                  const sub = item.sub?.(counts);
                  const active = isActive(item);
                  return (
                  <span key={item.id} className="relative">
                  <NavLink
                    to={item.to!}
                    className={`flex items-center gap-3 px-3 py-2 text-sm font-medium text-muted-foreground rounded-lg hover:bg-accent/10 hover:text-foreground ${
                      active ? 'bg-accent/10 text-accent' : ''
                    }${flyHl === item.id ? ' hl' : ''}`}
                    onMouseEnter={() => setFlyHl(item.id)}
                    onClick={() => { onOpenMenu(); setFlyOpen(false); }}
                  >
                        <span className={`absolute left-0 top-0 h-full w-1 bg-primary rounded-r-lg${active ? '' : ' hidden'}`} aria-hidden="true" />
                    <span className="flex-shrink-0 w-5 h-5"><Icon name={item.icon} size={17} /></span>
                    <span className="flex-1 flex flex-col min-w-0">
                      <span className="truncate">{item.label}</span>
                      {sub && <span className="text-xs text-muted-foreground truncate">{sub}</span>}
                    </span>
                    {count && <span className="flex-shrink-0 px-1.5 py-0.5 text-xs font-medium bg-primary/10 text-primary rounded-full">{count}</span>}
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
        <div className="fixed left-16 z-50 px-2 py-1 text-xs bg-popover text-popover-foreground rounded shadow-lg border" role="tooltip" style={{ top: tip.top }}>
          {tip.label}{tip.count && <span className="text-muted-foreground">· {tip.count}</span>}
        </div>
      )}
    </aside>
  );
}