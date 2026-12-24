import { useEffect, useState } from 'react';
import type { FollowUpDto } from '@avantcrm/contracts';
import { errorMessage } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { cancelFollowUp, fetchPendingFollowUps } from './aiApi';
import { FollowUpForm } from './FollowUpForm';
import { Button } from '@/components/ui/button';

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
      {error && <p className="text-destructive text-xs font-medium" role="alert">{error}</p>}
      {items === null && !error && <p className="text-xs text-muted-foreground">Carregando follow-ups…</p>}
      {items !== null && items.length === 0 && <p className="text-xs text-muted-foreground">Nenhum follow-up agendado.</p>}
      {items !== null && items.length > 0 && (
          <div className="flex flex-col gap-2 mt-2.5">
          {items.map((f) => (
            <div key={f.id} className="flex items-start gap-2 p-2.5 border border-border rounded-lg bg-subtle">
              <div className="flex-1 min-w-0">
                <p className="m-0 mb-0.5 text-[13px] overflow-wrap-anywhere">{f.message}</p>
                <p className="text-xs text-ink-500">{formatDateTime(new Date(f.runAt).getTime())}</p>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={() => void handleCancel(f)} disabled={cancellingId === f.id}>
                {cancellingId === f.id ? 'Cancelando…' : 'Cancelar'}
              </Button>
            </div>
          ))}
        </div>
      )}
      {canSchedule && !showForm && (
        <Button type="button" variant="outline" size="sm" className="mt-2.5" onClick={() => { setShowForm(true); setMessage(''); }}>Agendar follow-up</Button>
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
