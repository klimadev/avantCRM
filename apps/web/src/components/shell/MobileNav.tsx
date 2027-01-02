import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import type { UserDto } from '@avantcrm/contracts';
import { apiRequest } from '../../lib/api';
import { Icon, type IconName } from '../Icon';
import { IconTile, type TileTone } from '../Ui';
import { Sheet } from '../Sheet';

/** Bottom-nav mobile (Fase 2, Operação Limpa): Início · Negócios · [Chat FAB]
 *  · Contatos · Mais. Só aparece <768px (CSS); no desktop a rail continua
 *  sendo a navegação. Some nas rotas full-bleed (/inbox, /contacts), onde o
 *  miolo ocupa a viewport inteira (composer/lista colados embaixo).
 *  Layout da referência fintech: barra dockada nas bordas com recorte
 *  côncavo circular no centro do topo (máscara em shell.css); o FAB do
 *  Chat senta com o centro na linha do topo, metade sobre o conteúdo e
 *  metade encaixada no recorte, com badge do mesmo /api/inbox/unread que
 *  a rail usa. O "Mais" segue: são muitos módulos para uma barra só. */
const HIDE_PREFIXES = ['/inbox', '/contacts'];

interface MoreItem {
  id: string;
  label: string;
  icon: IconName;
  tone: TileTone;
  to: string;
  badge?: string | undefined;
}

function formatBadge(count: number | undefined): string | undefined {
  if (!count) return undefined;
  return count > 99 ? '99+' : String(count);
}

export function MobileNav({ user, unreadReleases }: { user: UserDto; unreadReleases: number }) {
  const location = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const [inboxUnread, setInboxUnread] = useState<number | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    const refresh = () => {
      void apiRequest<{ unread: number; chats: number }>('/api/inbox/unread')
        .then((data) => { if (alive) setInboxUnread(data?.unread ?? undefined); })
        .catch(() => undefined);
    };
    refresh();
    const timer = window.setInterval(refresh, 30_000);
    window.addEventListener('focus', refresh);
    return () => { alive = false; window.clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, []);

  /* Troca de rota fecha a sheet "Mais" (padrão ajustar estado no render). */
  const [prevPathname, setPrevPathname] = useState(location.pathname);
  if (prevPathname !== location.pathname) {
    setPrevPathname(location.pathname);
    setMoreOpen(false);
  }

  if (HIDE_PREFIXES.some((prefix) => location.pathname.startsWith(prefix))) return null;

  const permissions = user.role.permissions;
  const canTasks = permissions.includes('tarefas.self') || permissions.includes('tarefas.manage');
  const moreItems: MoreItem[] = [
    { id: 'novo-negocio', label: 'Novo negócio', icon: 'plus', tone: 'orange', to: '/funnel?create=true' },
    { id: 'campanhas', label: 'Campanhas', icon: 'send', tone: 'coral', to: '/campanhas' },
    { id: 'conexoes', label: 'Conexões', icon: 'whatsapp', tone: 'green', to: '/conexoes' },
    ...(canTasks ? [
      { id: 'agenda', label: 'Agenda', icon: 'calendar', tone: 'amber', to: '/agenda' },
      { id: 'atividades', label: 'Atividades', icon: 'task', tone: 'sand', to: '/tasks' },
    ] as MoreItem[] : []),
    ...(permissions.includes('financeiro.view') ? [
      { id: 'financeiro', label: 'Financeiro', icon: 'analytics', tone: 'sand', to: '/finance' },
    ] as MoreItem[] : []),
    ...(permissions.includes('equipe.view') || permissions.includes('tenant.roles') ? [
      { id: 'equipe', label: 'Equipe & IA', icon: 'users', tone: 'blue', to: '/team' },
    ] as MoreItem[] : []),
    { id: 'novidades', label: 'Novidades', icon: 'spark', tone: 'coral', to: '/novidades', badge: formatBadge(unreadReleases) },
    ...(user.isSuperAdmin ? [
      { id: 'console', label: 'Console SaaS', icon: 'sliders', tone: 'sand', to: '/platform' },
    ] as MoreItem[] : []),
  ];

  const isActive = (to: string) =>
    location.pathname === to || (to === '/contacts' && location.pathname.startsWith('/leads/'));
  const inboxBadge = formatBadge(inboxUnread);

  return (
    <>
      <nav className="mobile-bottomnav" aria-label="Navegação móvel" data-testid="mobile-bottomnav">
        <NavLink to="/dashboard" data-testid="mobile-nav-home" className={`mobile-nav-item${isActive('/dashboard') ? ' is-active' : ''}`} aria-current={isActive('/dashboard') ? 'page' : undefined}>
          <Icon name="home" size={22} variant="filled" /><span>Início</span>
        </NavLink>
        <NavLink to="/funnel" data-testid="mobile-nav-funnel" className={`mobile-nav-item${isActive('/funnel') ? ' is-active' : ''}`} aria-current={isActive('/funnel') ? 'page' : undefined}>
          <Icon name="briefcase" size={22} variant="filled" /><span>Negócios</span>
        </NavLink>
        <span className="mobile-nav-fab-wrap">
          <NavLink
            to="/inbox"
            data-testid="mobile-nav-chat"
            className="mobile-nav-fab"
            aria-label={inboxBadge ? `Chat, ${inboxBadge} não lidas` : 'Chat'}
            aria-current={isActive('/inbox') ? 'page' : undefined}
          >
            <Icon name="chat" size={26} variant="filled" />
            {inboxBadge && <span className="mobile-nav-fab-badge" aria-hidden="true">{inboxBadge}</span>}
          </NavLink>
        </span>
        <NavLink to="/contacts" data-testid="mobile-nav-contacts" className={`mobile-nav-item${isActive('/contacts') ? ' is-active' : ''}`} aria-current={isActive('/contacts') ? 'page' : undefined}>
          <Icon name="users" size={22} variant="filled" /><span>Contatos</span>
        </NavLink>
        <button
          type="button"
          data-testid="mobile-nav-more"
          className="mobile-nav-item"
          aria-expanded={moreOpen}
          aria-haspopup="dialog"
          onClick={() => setMoreOpen(true)}
        >
          <Icon name="grid" size={22} variant="filled" /><span>Mais</span>
        </button>
      </nav>
      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title="Mais" subtitle="Campanhas, conexões e o resto da operação" width="sm">
        <div className="mobile-more-grid">
          {moreItems.map((item) => (
            <NavLink key={item.id} to={item.to} className="mobile-more-item" data-testid={`mobile-more-${item.id}`} onClick={() => setMoreOpen(false)}>
              <IconTile icon={item.icon} tone={item.tone} size={48} />
              <span>{item.label}</span>
              {item.badge && <span className="mobile-more-badge" aria-label={`${item.badge} não lidas`}>{item.badge}</span>}
            </NavLink>
          ))}
        </div>
      </Sheet>
    </>
  );
}
