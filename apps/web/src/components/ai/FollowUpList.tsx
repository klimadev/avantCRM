import { useEffect, useState } from 'react';
import type { FollowUpDto } from '@avantcrm/contracts';
import { errorMessage } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { cancelFollowUp, fetchPendingFollowUps } from './aiApi';
import { FollowUpForm } from './FollowUpForm';

/**
 * Lista de follow-ups pendentes (por contato/chat) + agendamento + cancelamento.
 * `match` filtra client-side: GET /ai/follow-ups não aceita query (pendência).
 * `reloadKey` força recarga (ex.: após criar contato do chat).
 */
export function FollowUpList({
  match,
  connectionId,
  chatId,
  contactId,
  reloadKey,
  compact,
}: {
  match: (f: FollowUpDto) => boolean;
  connectionId?: string;
  chatId?: string;
  contactId?: string | null;
  reloadKey?: number;
  compact?: boolean;
}) {
  const [loaded, setLoaded] = useState<{ key: string; items: FollowUpDto[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [message, setMessage] = useState('');
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const loadKey = `${connectionId ?? ''}\n${chatId ?? ''}\n${contactId ?? ''}\n${reloadKey ?? 0}`;

  const items = loaded?.key === loadKey ? loaded.items : null;

  useEffect(() => {
    let cancelled = false;
    fetchPendingFollowUps(match)
      .then((list) => {
        if (cancelled) return;
        list.sort((a, b) => a.runAt.localeCompare(b.runAt));
        setLoaded({ key: loadKey, items: list.slice(0, compact ? 3 : 10) });
        setError(null);
      })
      .catch((reason: unknown) => { if (!cancelled) setError(errorMessage(reason)); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadKey]);

  async function handleCancel(followUp: FollowUpDto) {
    if (!window.confirm('Cancelar este follow-up agendado?')) return;
    setCancellingId(followUp.id);
    try {
      await cancelFollowUp(followUp.id);
      setLoaded((prev) => (prev ? { ...prev, items: prev.items.filter((f) => f.id !== followUp.id) } : prev));
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setCancellingId(null);
    }
  }

  const canSchedule = Boolean(connectionId && chatId);

  return (
    <div>
      {!compact && <h4>Próximos follow-ups</h4>}
      {error && <p className="followup-error" role="alert">{error}</p>}
      {items === null && !error && <p className="plain-note">Carregando follow-ups…</p>}
      {items !== null && items.length === 0 && <p className="plain-note">Nenhum follow-up agendado.</p>}
      {items !== null && items.length > 0 && (
        <div className="followup-list">
          {items.map((f) => (
            <div key={f.id} className="followup-item">
              <div className="followup-item-main">
                <p className="followup-item-msg">{f.message}</p>
                <p className="followup-item-meta">{formatDateTime(new Date(f.runAt).getTime())}</p>
              </div>
              <button type="button" className="button button-secondary button-compact" onClick={() => void handleCancel(f)} disabled={cancellingId === f.id}>
                {cancellingId === f.id ? 'Cancelando…' : 'Cancelar'}
              </button>
            </div>
          ))}
        </div>
      )}
      {canSchedule && !showForm && (
        <button type="button" className="button button-secondary button-compact" style={{ marginTop: 10 }} onClick={() => { setShowForm(true); setMessage(''); }}>
          Agendar follow-up
        </button>
      )}
      {canSchedule && showForm && (
        <FollowUpForm
          connectionId={connectionId!}
          chatId={chatId!}
          contactId={contactId ?? undefined}
          initialMessage={message || undefined}
          onSaved={(created) => {
            setLoaded((prev) => ({ key: loadKey, items: [...(prev?.items ?? []), created].sort((a, b) => a.runAt.localeCompare(b.runAt)) }));
            setShowForm(false);
          }}
          onCancel={() => setShowForm(false)}
        />
      )}
    </div>
  );
}
