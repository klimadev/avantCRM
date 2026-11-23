import { useCallback, useEffect, useRef, useState } from 'react';
import type { NotificationDto } from '@avantcrm/contracts';
import { apiRequest, errorMessage } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { Icon } from '../Icon';

export function NotificationsBell() {
  const [notifications, setNotifications] = useState<NotificationDto[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const marking = useRef(false);
  const unread = notifications.filter((notification) => notification.readAt === null);

  const load = useCallback(() => {
    setLoading(true);
    apiRequest<NotificationDto[]>('/api/notifications')
      .then((data) => { setNotifications(data); setError(null); })
      .catch((reason: unknown) => setError(errorMessage(reason)))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { queueMicrotask(load); }, [load]);

  useEffect(() => {
    if (!open || marking.current || !unread.length) return;
    marking.current = true;
    const ids = unread.map((notification) => notification.id);
    apiRequest<void>('/api/notifications/read', { method: 'POST', body: { ids } })
      .then(() => {
        const readAt = new Date().toISOString();
        setNotifications((current) => current.map((notification) => ids.includes(notification.id) ? { ...notification, readAt } : notification));
      })
      .catch((reason: unknown) => setError(errorMessage(reason)))
      .finally(() => { marking.current = false; });
  }, [open, unread]);

  return (
    <div className="shell-popover-anchor">
      <button className="icon-button bordered shell-bell" type="button" aria-label={`Notificações${unread.length ? `, ${unread.length} não lidas` : ''}`} aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <Icon name="bell" size={17} />
        {unread.length > 0 && <span className="shell-notification-count">{unread.length}</span>}
      </button>
      {open && <>
        <button className="shell-popover-scrim" type="button" aria-label="Fechar notificações" onClick={() => setOpen(false)} />
        <section className="shell-popover shell-notifications" aria-label="Notificações">
          <header><strong>Notificações</strong><button className="icon-button" type="button" aria-label="Atualizar notificações" onClick={load}><Icon name="refresh" size={14} /></button></header>
          {loading && <p className="shell-popover-message">Carregando…</p>}
          {error && <p className="shell-popover-message shell-error" role="alert">{error}</p>}
          {!loading && !error && !notifications.length && <p className="shell-popover-message">Nenhuma notificação por aqui.</p>}
          <div className="shell-notification-list">
            {notifications.map((notification) => <article className={`shell-notification${notification.readAt ? '' : ' is-unread'}`} key={notification.id}>
              <div><strong>{notification.title}</strong><time>{formatDate(notification.at)}</time></div>
              <p>{notification.body}</p>
            </article>)}
          </div>
        </section>
      </>}
    </div>
  );
}
