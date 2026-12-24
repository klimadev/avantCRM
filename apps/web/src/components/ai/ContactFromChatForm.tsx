import { useId, useState } from 'react';
import type { UnifiedConversationDto } from '@avantcrm/contracts';
import { errorMessage } from '../../lib/api';
import { formatPhone } from '../../lib/format';
import { createContactFromChat } from './aiApi';
import { Button } from '@/components/ui/button';

/** Máscara BR de exibição a partir dos dígitos (mesma de formatPhone). */
function maskPhone(value: string): string {
  const digits = value.replace(/\D/g, '');
  return formatPhone(digits);
}

/**
 * POST /api/ai/chats/:connectionId/:chatId/contact — vincula o chat a um
 * contato novo do CRM. Após o sucesso, o pai atualiza o chat (refetch).
 */
export function ContactFromChatForm({
  chat,
  onSaved,
  onCancel,
}: {
  chat: UnifiedConversationDto;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const initialName = chat.whatsappName ?? (chat.displayName && !/^\+?[\d\s()-]+$/.test(chat.displayName) ? chat.displayName : '');
  const phoneDigits = chat.resolvedPhone ?? chat.chatId.split('@')[0] ?? '';
  const [name, setName] = useState(initialName);
  // Exibição formatada ("(51) 9822-8085"); o payload volta a ser só dígitos.
  const [phone, setPhone] = useState(() => maskPhone(phoneDigits));
  const [type, setType] = useState<'Lead' | 'Cliente'>('Lead');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useId();

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await createContactFromChat(chat.connectionId, chat.chatId, { name: name.trim(), phone: phone.replace(/\D/g, ''), type });
      onSaved();
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="flex flex-col gap-2.5 mt-2.5 p-3 border border-border rounded-xl" onSubmit={(event) => { void handleSubmit(event); }} aria-label="Adicionar como contato">
      <h4 className="m-0 text-[13px]">Adicionar como contato</h4>
      <label className="flex flex-col gap-1 text-xs text-ink-500" htmlFor={`${id}-name`}>Nome
        <input id={`${id}-name`} className="text-input" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={160} disabled={submitting} autoComplete="off" />
      </label>
      <label className="flex flex-col gap-1 text-xs text-ink-500" htmlFor={`${id}-phone`}>Telefone (com DDD)
        <input id={`${id}-phone`} className="text-input" value={phone} onChange={(e) => setPhone(maskPhone(e.target.value))} required minLength={8} maxLength={20} disabled={submitting} inputMode="tel" autoComplete="off" />
      </label>
      <label className="flex flex-col gap-1 text-xs text-ink-500" htmlFor={`${id}-type`}>Tipo
        <select id={`${id}-type`} className="text-input" value={type} onChange={(e) => setType(e.target.value as 'Lead' | 'Cliente')} disabled={submitting}>
          <option value="Lead">Lead</option>
          <option value="Cliente">Cliente</option>
        </select>
      </label>
      {error && <p className="text-destructive text-sm" role="alert">{error}</p>}
      <div className="flex items-center justify-between gap-2">
        <Button type="submit" size="sm" disabled={submitting || name.trim().length < 2}>{submitting ? 'Salvando…' : 'Salvar contato'}</Button>
        <Button type="button" variant="outline" size="sm" onClick={onCancel} disabled={submitting}>Cancelar</Button>
      </div>
    </form>
  );
}
