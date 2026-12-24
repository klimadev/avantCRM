import { useId, useState } from 'react';
import type { FollowUpDto } from '@avantcrm/contracts';
import { errorMessage } from '../../lib/api';
import { createFollowUp, defaultRunAtLocal, localToIso } from './aiApi';
import { Button } from '@/components/ui/button';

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
    <form className="flex flex-col gap-2.5 mt-2.5 p-3 border border-border rounded-xl bg-card" onSubmit={(event) => { void handleSubmit(event); }} aria-label="Agendar follow-up">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Atalhos de data">
        <Button type="button" variant="outline" size="sm" onClick={() => setRunAtLocal(defaultRunAtLocal(1))} disabled={submitting}>Amanhã</Button>
        <Button type="button" variant="outline" size="sm" onClick={() => setRunAtLocal(defaultRunAtLocal(3))} disabled={submitting}>Em 3 dias</Button>
        <Button type="button" variant="outline" size="sm" onClick={() => setRunAtLocal(defaultRunAtLocal(7))} disabled={submitting}>Na próxima semana</Button>
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-xs font-medium text-ink-900" htmlFor={`${id}-when`}>Quando</label>
        <input id={`${id}-when`} type="datetime-local" className="text-input" value={runAtLocal} onChange={(e) => setRunAtLocal(e.target.value)} required disabled={submitting} />
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-xs font-medium text-ink-900" htmlFor={`${id}-msg`}>Mensagem</label>
        <textarea id={`${id}-msg`} className="text-input" rows={3} value={message} onChange={(e) => setMessage(e.target.value)} required maxLength={4096} disabled={submitting} />
      </div>
      {error && <p className="text-destructive text-xs font-medium" role="alert">{error}</p>}
      <div className="flex items-center justify-between gap-2">
        <Button type="submit" size="sm" disabled={submitting || !message.trim() || !runAtLocal}>{submitting ? 'Agendando…' : 'Agendar follow-up'}</Button>
        {onCancel && <Button type="button" variant="outline" size="sm" onClick={onCancel} disabled={submitting}>Cancelar</Button>}
      </div>
    </form>
  );
}
