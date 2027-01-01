import type { AiAgentDto, AiChatStateDto, AiCopilotAction, AiCopilotResultDto, AiSimulationInput, AiSimulationResultDto, FollowUpDto } from '@avantcrm/contracts';
import { apiRequest } from '../../lib/api';
import '../../styles/ai.css';

export const fetchAiAgents = () =>
  apiRequest<AiAgentDto[]>('/api/ai/agents');

export const fetchEquipeAgents = async (): Promise<AiAgentDto[]> => {
  const overview = await apiRequest<{ agents?: AiAgentDto[] }>('/api/equipe');
  return overview.agents ?? [];
};

export const fetchChatState = (connectionId: string, chatId: string) =>
  apiRequest<AiChatStateDto>(`/api/ai/chats/${encodeURIComponent(connectionId)}/${encodeURIComponent(chatId)}/state`);

/** GET /api/ai/chats/states?connectionId=&chatIds=a,b (CSV, max 200) -> { states: AiChatStateDto[] } */
export const fetchChatStatesBatch = (connectionId: string, chatIds: string[]) => {
  const qs = new URLSearchParams({ connectionId, chatIds: chatIds.join(',') });
  return apiRequest<{ states: AiChatStateDto[] }>(`/api/ai/chats/states?${qs}`);
};

export const setChatMode = (connectionId: string, chatId: string, mode: AiChatStateDto['mode'], agentId?: string | null) =>
  apiRequest<AiChatStateDto>(`/api/ai/chats/${encodeURIComponent(connectionId)}/${encodeURIComponent(chatId)}/mode`, {
    method: 'PATCH',
    body: agentId ? { mode, agentId } : { mode },
  });

/** Copilot: gera texto para o atendente revisar (suggest|analyze|rewrite) — nunca envia. */
export const runCopilot = (
  connectionId: string,
  chatId: string,
  action: AiCopilotAction,
  draft?: string,
  signal?: AbortSignal,
) =>
  apiRequest<AiCopilotResultDto>(`/api/ai/chats/${encodeURIComponent(connectionId)}/${encodeURIComponent(chatId)}/copilot`, {
    method: 'POST',
    body: draft ? { action, draft } : { action },
    signal,
  });

/** Criar contato de teste: histórico do teste -> falas da IA + efeitos reais no contato de teste (nunca WhatsApp real). */
export const runSimulation = (input: AiSimulationInput, signal?: AbortSignal) =>
  apiRequest<AiSimulationResultDto>('/api/ai/simulate', { method: 'POST', body: input, signal });

export const createContactFromChat = (connectionId: string, chatId: string, input: { name: string; phone: string; type: 'Lead' | 'Cliente' }) =>
  apiRequest<AiChatStateDto>(`/api/ai/chats/${encodeURIComponent(connectionId)}/${encodeURIComponent(chatId)}/contact`, {
    method: 'POST',
    body: input,
  });

/** GET /ai/follow-ups não aceita filtros (controller ignora query): filtra aqui. */
export const fetchPendingFollowUps = async (match: (f: FollowUpDto) => boolean): Promise<FollowUpDto[]> => {
  const all = await apiRequest<FollowUpDto[]>('/api/ai/follow-ups');
  return all.filter((f) => f.status === 'pending' && match(f));
};

export const createFollowUp = (input: { connectionId: string; chatId: string; contactId?: string; message: string; runAt: string }) =>
  apiRequest<FollowUpDto>('/api/ai/follow-ups', { method: 'POST', body: input });

export const cancelFollowUp = (id: string) =>
  apiRequest<FollowUpDto>(`/api/ai/follow-ups/${encodeURIComponent(id)}`, { method: 'DELETE' });

/** datetime-local (hora local do navegador) → ISO com offset p/ z.iso.datetime. */
export function localToIso(localValue: string): string {
  const d = new Date(localValue);
  return Number.isNaN(d.getTime()) ? localValue : d.toISOString();
}

export function defaultRunAtLocal(daysAhead: number, hour = 9): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  d.setHours(hour, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
