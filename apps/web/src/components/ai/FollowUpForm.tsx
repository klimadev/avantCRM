import { useId, useState } from 'react';
import type { FollowUpDto } from '@avantcrm/contracts';
import { errorMessage } from '../../lib/api';
import { createFollowUp, defaultRunAtLocal, localToIso } from './aiApi';

/**
 * Form mínimo de follow-up agendado (Inbox painel/composer). Atalhos:
 * hoje+1d (amanhã 9h), +3d, +7d — só preenchem o datetime-local.
 */
export function FollowUpForm({
  connectionId,
  chatId,
  contactId,
  initialMessage,
  onSaved,
  onCancel,
}: {
  connectionId: string;
  chatId: string;
  contactId?: string | null | undefined;
  initialMessage?: string | undefined;
  onSaved: (followUp: FollowUpDto) => void;
  onCancel?: () => void;
}) {
  const [runAtLocal, setRunAtLocal] = useState(() => defaultRunAtLocal(1));
  const [message, setMessage] = useState(() => initialMessage ?? 'Olá! Só passando para saber como você está 🙂');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useId();

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const created = await createFollowUp({
        connectionId,
        chatId,
        ...(contactId ? { contactId } : {}),
        message: message.trim(),
        runAt: localToIso(runAtLocal),
      });
      onSaved(created);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="followup-form" onSubmit={(event) => { void handleSubmit(event); }} aria-label="Agendar follow-up">
      <div className="followup-quick" role="group" aria-label="Atalhos de data">
        <button type="button" className="button button-secondary button-compact" onClick={() => setRunAtLocal(defaultRunAtLocal(1))} disabled={submitting}>Amanhã</button>
        <button type="button" className="button button-secondary button-compact" onClick={() => setRunAtLocal(defaultRunAtLocal(3))} disabled={submitting}>Em 3 dias</button>
        <button type="button" className="button button-secondary button-compact" onClick={() => setRunAtLocal(defaultRunAtLocal(7))} disabled={submitting}>Na próxima semana</button>
      </div>
      <div className="field">
        <label className="field-label" htmlFor={`${id}-when`}>Quando</label>
        <input id={`${id}-when`} type="datetime-local" className="text-input" value={runAtLocal} onChange={(e) => setRunAtLocal(e.target.value)} required disabled={submitting} />
      </div>
      <div className="field">
        <label className="field-label" htmlFor={`${id}-msg`}>Mensagem</label>
        <textarea id={`${id}-msg`} className="text-input" rows={3} value={message} onChange={(e) => setMessage(e.target.value)} required maxLength={4096} disabled={submitting} />
      </div>
      {error && <p className="followup-error" role="alert">{error}</p>}
      <div className="ai-menu-actions">
        <button type="submit" className="button button-primary button-compact" disabled={submitting || !message.trim() || !runAtLocal}>{submitting ? 'Agendando…' : 'Agendar follow-up'}</button>
        {onCancel && <button type="button" className="button button-secondary button-compact" onClick={onCancel} disabled={submitting}>Cancelar</button>}
      </div>
    </form>
  );
}
