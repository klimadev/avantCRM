import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { AiAgentDto, AiChatStateDto } from '@avantcrm/contracts';
import { Icon } from '../Icon';
import { errorMessage } from '../../lib/api';
import { fetchChatState, setChatMode } from './aiApi';

/** Texto único do estado no header e na lista; null em off não renderiza indicador. */
export function aiStateLabel(state: AiChatStateDto, compact = false): string {
  if (state.mode === 'off') return '';
  const status = state.processing
    ? (compact ? 'IA respondendo…' : 'respondendo…')
    : state.mode === 'ai'
      ? (compact ? 'IA aguardando' : 'aguardando mensagem')
      : state.mode === 'human'
        ? (compact ? 'Humano' : 'Humano assumiu')
        : (compact ? 'Handoff' : 'IA pediu humano');
  if (compact) return status;
  return state.agentName && state.mode === 'ai' ? `${state.agentName} · ${status}` : status;
}

const HUMAN_VALUE = 'human';

/**
 * Select único no header da conversa: "Modo humano" + um agente por option.
 * Escolher um agente ativa a IA com ele; escolher Modo humano assume a
 * conversa (IA desligada aqui). off/handoff/agente desabilitado exibem
 * "Modo humano" — off é só o estado inicial, antes de qualquer escolha.
 * GET/PATCH /api/ai/chats/:connectionId/:chatId/state|mode (ia.use).
 * Erro de leitura/aplicação: mensagem inline + tentar de novo.
 */
export function AiChatControl({
  connectionId,
  chatId,
  agents,
  onStateChange,
}: {
  connectionId: string;
  chatId: string;
  agents: AiAgentDto[];
  onStateChange?: (state: AiChatStateDto) => void;
}) {
  const chatKey = `${connectionId}\n${chatId}`;
  const [loaded, setLoaded] = useState<{ key: string; state: AiChatStateDto } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pendingValue, setPendingValue] = useState<string | null>(null);

  async function load() {
    try {
      const next = await fetchChatState(connectionId, chatId);
      setLoaded({ key: chatKey, state: next });
      setError(null);
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connectionId, chatId]);

  const state = loaded?.key === chatKey ? loaded.state : null;

  useEffect(() => {
    if (state) onStateChange?.(state);
  }, [state, onStateChange]);

  // Enquanto a IA atende, acompanha aguardando → respondendo sem recarregar.
  useEffect(() => {
    if (state?.mode !== 'ai') return;
    const timer = window.setInterval(() => {
      void fetchChatState(connectionId, chatId).then((next) => {
        setLoaded((current) => current?.key === chatKey ? { ...current, state: next } : current);
      }).catch(() => undefined);
    }, 2000);
    return () => window.clearInterval(timer);
  }, [connectionId, chatId, chatKey, state?.mode]);

  async function apply(mode: AiChatStateDto['mode'], agentId?: string | null) {
    setBusy(true);
    setError(null);
    try {
      const next = await setChatMode(connectionId, chatId, mode, agentId ?? undefined);
      setLoaded({ key: chatKey, state: next });
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setPendingValue(null);
      setBusy(false);
    }
  }

  const enabledAgents = agents.filter((a) => a.enabled);
  const handoff = state?.mode === 'handoff';
  const currentValue = state?.mode === 'ai' && state.agentId && enabledAgents.some((a) => a.id === state.agentId)
    ? state.agentId
    : HUMAN_VALUE;
  const value = pendingValue ?? currentValue;
  const currentAgent = enabledAgents.find((a) => a.id === value);

  function handleChange(event: React.ChangeEvent<HTMLSelectElement>) {
    const next = event.target.value;
    setPendingValue(next);
    if (next === currentValue) { setPendingValue(null); return; }
    if (next === HUMAN_VALUE) void apply('human');
    else void apply('ai', next);
  }

  return (
    <div className="ai-chat-control">
      {error && !state ? (
        <>
          <p className="followup-error" role="alert">{error}</p>
          <button type="button" className="button button-secondary button-compact" disabled={busy} onClick={() => void load()}>
            Tentar novamente
          </button>
        </>
      ) : (
        <>
          <select
            className="text-input ai-mode-select"
            aria-label="Modo da conversa: humano ou agente de IA"
            title={handoff && state?.handoffReason ? `IA pediu humano: ${state.handoffReason}` : 'Humano ou agente de IA nesta conversa'}
            value={value}
            disabled={busy || !state || enabledAgents.length === 0}
            onChange={handleChange}
          >
            <option value={HUMAN_VALUE}>Modo humano</option>
            {enabledAgents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          {enabledAgents.length === 0 && state && (
            <span className="ai-chat-noagent">Sem agente habilitado — <Link to="/team">criar em Equipe</Link></span>
          )}
        </>
      )}
      {error && state && <p className="followup-error" role="alert">{error}</p>}
      {currentAgent && !currentAgent.hasKnowledge && (
        <p className="field-hint ai-chat-hint" role="note">Sem base de conhecimento — recomendado enviar em Equipe › Agentes de IA. A IA funciona sem ela.</p>
      )}
      {handoff && state?.handoffReason && (
        <div className="ai-handoff-banner ai-chat-handoff" role="status">
          <Icon name="spark" size={14} />
          <span>IA pediu humano: {state.handoffReason}</span>
          <span className="spacer" />
          <button type="button" className="button button-primary button-compact" disabled={busy} onClick={() => { setPendingValue(HUMAN_VALUE); void apply('human'); }}>Assumir</button>
        </div>
      )}
    </div>
  );
}
