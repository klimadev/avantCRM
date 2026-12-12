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
    <div className="shell-popover-anchor">
      <Tooltip label={label}>
        <button className="icon-button bordered shell-bell" type="button" aria-label={label} aria-expanded={open} onClick={() => setOpen((value) => !value)}>
          <Icon name="bell" size={17} />
          {totalUnread > 0 && <span className="shell-notification-count">{totalUnread}</span>}
        </button>
      </Tooltip>
      {open && <>
        <button className="shell-popover-scrim" type="button" aria-label="Fechar notificações" onClick={() => setOpen(false)} />
        <section className="shell-popover shell-notifications" aria-label="Notificações">
          <header><strong>Notificações</strong><button className="icon-button" type="button" aria-label="Atualizar notificações" onClick={load}><Icon name="refresh" size={14} /></button></header>
          {loading && <p className="shell-popover-message">Carregando…</p>}
          {error && <p className="shell-popover-message shell-error" role="alert">{error}</p>}
          {!loading && !error && !notifications.length && !hasReleaseEntries && !releasesLoading && !releasesError && <p className="shell-popover-message">Nenhuma notificação por aqui.</p>}
          <div className="shell-notification-list">
            {notifications.map((notification) => <article className={`shell-notification${notification.readAt ? '' : ' is-unread'}`} key={notification.id}>
              <div><strong>{notification.title}</strong><time>{formatDate(notification.at)}</time></div>
              <p>{notification.body}</p>
            </article>)}
          </div>
          {releaseFeed || releasesLoading || releasesError ? (
            <section className="shell-releases" aria-label="Novidades do sistema">
              <header><strong>Novidades do sistema</strong><Link to="/novidades" className="shell-view-all" onClick={() => setOpen(false)}>Ver todas as novidades</Link></header>
              {releasesLoading && !releaseFeed && <p className="shell-popover-message">Carregando novidades…</p>}
              {releasesError && !releaseFeed && <p className="shell-popover-message shell-error" role="alert">{releasesError}</p>}
              {releaseFeed && <>
                {shownReleases.map((release) => (
                  <a key={release.version} className={`shell-release${release.readAt ? '' : ' is-unread'}`} href={`/novidades?release=${encodeURIComponent(release.version)}`} onClick={(event) => handleReleaseClick(event, release.version)}>
                    <span className="shell-release-icon"><Icon name="spark" size={14} /></span>
                    <div>
                      <span className="shell-release-kind">Sistema · Nova versão</span>
                      <strong>Versão {release.version}</strong>
                      <time dateTime={release.releasedAt}>{formatReleaseDate(release.releasedAt)}</time>
                    </div>
                    <p>{release.summary}</p>
                  </a>
                ))}
                {hiddenUnread > 0 && <p className="shell-release-remaining">Existem mais versões não lidas em <Link to="/novidades" onClick={() => setOpen(false)}>Novidades</Link>.</p>}
              </>}
            </section>
          ) : null}
        </section>
      </>}
    </div>
  );
}
