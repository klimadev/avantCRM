import { useState } from 'react';
import type { AiAgentDto, ChannelConnectionDto } from '@avantcrm/contracts';
import { Icon } from '../Icon';
import { apiRequest, errorMessage } from '../../lib/api';
import { SearchableSelect } from '@/components/ui/searchable-select';

const NONE_VALUE = '__none__';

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
  const current = connection.aiAgentId ?? NONE_VALUE;

  async function handleChange(nextValue: string) {
    const value = nextValue === NONE_VALUE ? '' : nextValue;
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
    <div className="flex flex-col gap-1.5 min-w-[180px]">
      <label
        htmlFor={`ai-pin-${connection.id}`}
        className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
      >
        <Icon name="spark" size={13} aria-hidden="true" />
        <span>Agente IA padrão</span>
      </label>
      <SearchableSelect
        id={`ai-pin-${connection.id}`}
        value={current}
        onValueChange={(value) => { void handleChange(value); }}
        disabled={saving || enabled.length === 0}
        placeholder="Nenhum"
        searchPlaceholder="Buscar agente IA…"
        options={[
          { value: NONE_VALUE, label: 'Nenhum' },
          ...enabled.map((a) => ({ value: a.id, label: a.name })),
        ]}
        className="min-w-[180px]"
      />
      {saving && <span className="text-xs text-muted-foreground">Salvando…</span>}
      {error && <span className="text-destructive text-xs" role="alert">{error}</span>}
    </div>
  );
}
