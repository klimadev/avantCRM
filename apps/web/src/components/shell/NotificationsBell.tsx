import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { NotificationDto } from '@avantcrm/contracts';
import { apiRequest, errorMessage } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { formatReleaseDate } from '../../releases/release-meta';
import { useReleases } from '../../releases/releases-context';
import { Icon } from '../Icon';
import { Tooltip } from '../Ui';

const MAX_RELEASE_ENTRIES = 5;

export function NotificationsBell() {
  const navigate = useNavigate();
  const { feed: releaseFeed, loading: releasesLoading, error: releasesError, markRead: markReleaseRead } = useReleases();
  const [notifications, setNotifications] = useState<NotificationDto[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const marking = useRef(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([
      apiRequest<NotificationDto[]>('/api/notifications'),
      apiRequest<{ count: number }>('/api/notifications/unread-count'),
    ])
      .then(([data, unread]) => {
        setNotifications(data);
        setUnreadCount(unread.count);
        setError(null);
      })
      .catch((reason: unknown) => setError(errorMessage(reason)))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { queueMicrotask(load); }, [load]);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) { if (event.key === 'Escape') setOpen(false); }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    const ids = notifications.filter((notification) => notification.readAt === null).map((notification) => notification.id);
    if (!open || marking.current || !ids.length) return;
    marking.current = true;
    apiRequest<void>('/api/notifications/read', { method: 'POST', body: { ids } })
      .then(() => {
        const readAt = new Date().toISOString();
        setNotifications((current) => current.map((notification) => ids.includes(notification.id) ? { ...notification, readAt } : notification));
        setUnreadCount((current) => Math.max(0, current - ids.length));
      })
      .catch((reason: unknown) => setError(errorMessage(reason)))
      .finally(() => { marking.current = false; });
  }, [open, notifications]);

  const releaseUnreadCount = releaseFeed?.unreadCount ?? 0;
  const totalUnread = unreadCount + releaseUnreadCount;
  const shownReleases = (releaseFeed?.releases ?? []).slice(0, MAX_RELEASE_ENTRIES);
  const hasReleaseEntries = shownReleases.length > 0;
  const unreadShown = shownReleases.filter((release) => release.readAt === null).length;
  const hiddenUnread = Math.max(0, releaseUnreadCount - unreadShown);

  const label = `Notificações${totalUnread ? `, ${totalUnread} não lidas` : ''}`;

  const handleReleaseClick = useCallback((event: React.MouseEvent, version: string) => {
    event.preventDefault();
    setOpen(false);
    void markReleaseRead(version);
    void navigate(`/novidades?release=${encodeURIComponent(version)}`);
  }, [markReleaseRead, navigate]);

  return (
    <div className="relative">
      <Tooltip label={label}>
        <button className="p-2 rounded-lg border border-border hover:bg-accent/10 text-muted-foreground transition-colors" type="button" aria-label={label} aria-expanded={open} onClick={() => setOpen((value) => !value)}>
          <Icon name="bell" size={17} />
          {totalUnread > 0 && <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center px-1.5 text-xs font-medium bg-destructive text-destructive-foreground rounded-full">{totalUnread}</span>}
        </button>
      </Tooltip>
      {open && <>
        <button className="fixed inset-0 z-40 bg-transparent" type="button" aria-label="Fechar notificações" onClick={() => setOpen(false)} />
        <section className="absolute right-0 top-full mt-2 w-[min(360px,calc(100vw-24px))] rounded-xl border border-border bg-popover shadow-lg z-50 max-h-96 overflow-y-auto" aria-label="Notificações">
          <header className="flex items-center justify-between gap-2 px-3 py-[12px] border-b border-border"><strong className="font-semibold text-[11px] text-ink-950">Notificações</strong><button className="p-2 rounded-lg border border-border hover:bg-accent/10 text-muted-foreground transition-colors" type="button" aria-label="Atualizar notificações" onClick={load}><Icon name="refresh" size={14} /></button></header>
          {loading && <p className="px-4 py-3 text-sm text-muted-foreground text-center">Carregando…</p>}
          {error && <p className="px-4 py-3 text-sm text-muted-foreground text-center text-destructive" role="alert">{error}</p>}
          {!loading && !error && !notifications.length && !hasReleaseEntries && !releasesLoading && !releasesError && <p className="px-4 py-3 text-sm text-muted-foreground text-center">Nenhuma notificação por aqui.</p>}
          <div className="divide-y divide-border">
            {notifications.map((notification) => <article className={notification.readAt ? 'px-4 py-3 hover:bg-accent/10' : 'px-4 py-3 hover:bg-accent/10 bg-accent/5'} key={notification.id}>
              <div><strong>{notification.title}</strong><time>{formatDate(notification.at)}</time></div>
              <p>{notification.body}</p>
            </article>)}
          </div>
          {releaseFeed || releasesLoading || releasesError ? (
            <section className="border-t border-border" aria-label="Novidades do sistema">
              <header><strong>Novidades do sistema</strong><Link to="/novidades" className="text-sm font-medium text-primary hover:underline" onClick={() => setOpen(false)}>Ver todas as novidades</Link></header>
              {releasesLoading && !releaseFeed && <p className="px-4 py-3 text-sm text-muted-foreground text-center">Carregando novidades…</p>}
              {releasesError && !releaseFeed && <p className="px-4 py-3 text-sm text-muted-foreground text-center text-destructive" role="alert">{releasesError}</p>}
              {releaseFeed && <>
                {shownReleases.map((release) => (
                  <a key={release.version} className={release.readAt ? 'flex items-start gap-3 px-4 py-3 hover:bg-accent/10' : 'flex items-start gap-3 px-4 py-3 hover:bg-accent/10 bg-accent/5'} href={`/novidades?release=${encodeURIComponent(release.version)}`} onClick={(event) => handleReleaseClick(event, release.version)}>
                    <span className="flex-shrink-0 w-5 h-5 text-primary"><Icon name="spark" size={14} /></span>
                    <div>
                      <span className="text-xs text-muted-foreground">Sistema · Nova versão</span>
                      <strong>Versão {release.version}</strong>
                      <time dateTime={release.releasedAt}>{formatReleaseDate(release.releasedAt)}</time>
                    </div>
                    <p>{release.summary}</p>
                  </a>
                ))}
                {hiddenUnread > 0 && <p className="px-4 py-2 text-xs text-muted-foreground">Existem mais versões não lidas em <Link to="/novidades" onClick={() => setOpen(false)}>Novidades</Link>.</p>}
              </>}
            </section>
          ) : null}
        </section>
      </>}
    </div>
  );
}
