import { useState } from 'react';
import type { AiAgentDto, ChannelConnectionDto } from '@avantcrm/contracts';
import { Icon } from '../Icon';
import { apiRequest, errorMessage } from '../../lib/api';

/** PATCH /api/ai/connections/:id {agentId|null} — agente padrão da conexão. */
export function AiAgentConnectionPin({
  connection,
  agents,
  onPinned,
}: {
  connection: ChannelConnectionDto;
  agents: AiAgentDto[];
  onPinned: (connection: ChannelConnectionDto) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const enabled = agents.filter((a) => a.enabled);
  const current = connection.aiAgentId ?? '';

  async function handleChange(event: React.ChangeEvent<HTMLSelectElement>) {
    const value = event.target.value;
    setSaving(true);
    setError(null);
    try {
      const updated = await apiRequest<ChannelConnectionDto>(`/api/ai/connections/${encodeURIComponent(connection.id)}`, {
        method: 'PATCH',
        body: { agentId: value || null },
      });
      onPinned(updated);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="ai-connection-pin">
      <Icon name="spark" size={14} aria-hidden="true" />
      <label htmlFor={`ai-pin-${connection.id}`}>Agente IA padrão</label>
      <select id={`ai-pin-${connection.id}`} className="text-input" value={current} onChange={(event) => { void handleChange(event); }} disabled={saving || enabled.length === 0}>
        <option value="">Nenhum</option>
        {enabled.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
      </select>
      {saving && <span className="plain-note">Salvando…</span>}
      {error && <span className="inbox-error-banner" role="alert">{error}</span>}
    </div>
  );
}
