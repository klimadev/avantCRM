import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { AiAgentDto, AiSimulationInput, InboxMessageDto } from '@avantcrm/contracts';
import { Icon } from '../Icon';
import { MessageBubble } from '../MessageBubble';
import { errorMessage } from '../../lib/api';
import { runSimulation } from './aiApi';

type TranscriptItem =
  | { kind: 'msg'; message: InboxMessageDto }
  | { kind: 'note'; id: string; text: string };

const noop = () => undefined;

/**
 * Chat de teste da IA dentro do inbox: conversa fictícia em que o operador faz
 * papel de cliente e a IA responde nas bolhas normalmente. Nada é enviado ao
 * WhatsApp nem gravado no CRM — ações que a IA tentaria executar viram avisos
 * na conversa ("Na conversa real: …"). O histórico vive só nesta tela.
 */
export function AiTestChat({
  agents,
  initialAgentId,
  onClose,
}: {
  agents: AiAgentDto[];
  initialAgentId?: string | null;
  onClose: () => void;
}) {
  const enabledAgents = useMemo(() => agents.filter((a) => a.enabled), [agents]);
  const [agentIdChoice, setAgentIdChoice] = useState<string | null>(null);
  const agentId = (initialAgentId && enabledAgents.some((a) => a.id === initialAgentId) ? initialAgentId : null)
    ?? (agentIdChoice && enabledAgents.some((a) => a.id === agentIdChoice) ? agentIdChoice : null)
    ?? enabledAgents[0]?.id
    ?? '';
  const setAgentId = useCallback((id: string) => setAgentIdChoice(id), []);
  const selectedAgent = enabledAgents.find((a) => a.id === agentId) ?? null;

  const [items, setItems] = useState<TranscriptItem[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failedInput, setFailedInput] = useState<AiSimulationInput | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const idRef = useRef(0);
  const lastTsRef = useRef(0);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => () => abortRef.current?.abort(), []);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
  }, [items, busy]);

  const nextId = useCallback((prefix: string) => {
    idRef.current += 1;
    return `${prefix}-${idRef.current}`;
  }, []);
  const nextTimestamp = useCallback(() => {
    lastTsRef.current = Math.max(Date.now(), lastTsRef.current + 1);
    return lastTsRef.current;
  }, []);

  const makeMessage = useCallback((fromMe: boolean, origin: 'ai' | null, text: string, senderName: string): InboxMessageDto => ({
    id: nextId('sim'),
    ...(origin ? { origin } : {}),
    instance: 'teste',
    chatId: 'simulation@s.whatsapp.net',
    sender: { id: fromMe ? agentId : 'test-customer', name: senderName },
    fromMe,
    type: 'text',
    text,
    timestamp: nextTimestamp(),
    status: 'read',
  }), [agentId, nextId, nextTimestamp]);

  const historyOf = useCallback((current: TranscriptItem[]) => current.flatMap((item) => {
    if (item.kind !== 'msg') return [];
    const role = !item.message.fromMe ? 'customer' as const : item.message.origin === 'ai' ? 'ai' as const : 'human' as const;
    return [{ role, text: item.message.text ?? '' }];
  }), []);

  const sendTurn = useCallback(async (input: AiSimulationInput) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);
    setError(null);
    try {
      const result = await runSimulation(input, controller.signal);
      if (controller.signal.aborted) return;
      const appended: TranscriptItem[] = result.replies.map((text) => ({
        kind: 'msg' as const,
        message: makeMessage(true, 'ai', text, result.agentName),
      }));
      for (const action of result.actions) {
        if (action.tool === 'request_handoff') continue;
        appended.push({ kind: 'note', id: nextId('note'), text: `Na conversa real: ${action.summary}` });
      }
      if (result.handoffReason) {
        appended.push({
          kind: 'note',
          id: nextId('note'),
          text: `IA pediu humano: ${result.handoffReason} — na conversa real, ela pararia aqui.`,
        });
      }
      if (appended.length === 0) {
        appended.push({ kind: 'note', id: nextId('note'), text: 'A IA não respondeu a esta mensagem.' });
      }
      setItems((prev) => [...prev, ...appended]);
      setFailedInput(null);
    } catch (err) {
      if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) return;
      setError(errorMessage(err));
      setFailedInput(input);
    } finally {
      if (abortRef.current === controller) setBusy(false);
    }
  }, [makeMessage, nextId]);

  const handleSend = () => {
    const text = draft.trim();
    if (!text || busy || !agentId) return;
    const input: AiSimulationInput = {
      agentId,
      messages: [...historyOf(items), { role: 'customer', text }],
    };
    setItems((prev) => [...prev, { kind: 'msg', message: makeMessage(false, null, text, 'Cliente de teste') }]);
    setDraft('');
    void sendTurn(input);
  };

  const clearChat = useCallback(() => {
    abortRef.current?.abort();
    setItems([]);
    setDraft('');
    setError(null);
    setFailedInput(null);
    setBusy(false);
  }, []);

  const handleAgentChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    clearChat();
    setAgentId(event.target.value);
  };

  const canSend = draft.trim() !== '' && !busy && Boolean(selectedAgent);

  return (
    <div className="ai-test-chat">
      <div className="inbox-thread-header ai-test-header">
        <span className="inbox-ai-presence-icon" aria-hidden="true"><Icon name="spark" size={18} /></span>
        <div className="inbox-thread-info">
          <h2>Chat de teste</h2>
          <div className="inbox-thread-sub">
            {selectedAgent ? `${selectedAgent.name} · você é o cliente` : 'Nenhum agente habilitado'} — simulação, nada vai ao WhatsApp
          </div>
        </div>
        <div className="ai-test-controls">
          {enabledAgents.length > 0 && (
            <>
              <label htmlFor="ai-test-agent" className="sr-only">Agente do chat de teste</label>
              <select
                id="ai-test-agent"
                className="text-input ai-test-agent-select"
                aria-label="Agente do chat de teste"
                value={agentId}
                disabled={busy}
                onChange={handleAgentChange}
              >
                {enabledAgents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
              <button type="button" className="button button-secondary button-compact" onClick={clearChat} disabled={busy || items.length === 0}>
                Limpar conversa
              </button>
            </>
          )}
          <button type="button" className="button button-secondary button-compact" onClick={onClose}>
            Sair do teste
          </button>
        </div>
      </div>

      {selectedAgent && !selectedAgent.hasKnowledge && (
        <p className="field-hint ai-test-hint-line" role="note">Sem base de conhecimento — recomendado enviar em Equipe › Agentes de IA. A IA funciona sem ela.</p>
      )}

      <div className="inbox-messages ai-test-messages" role="log" aria-label="Mensagens do chat de teste" aria-live="polite" aria-atomic="false" tabIndex={0}>
        {enabledAgents.length === 0 ? (
          <div className="state-panel empty-state" style={{ padding: '24px 0', textAlign: 'center', margin: '0 14px' }}>
            <span className="state-icon"><Icon name="spark" size={20} /></span>
            <strong>Nenhum agente de IA habilitado</strong>
            <p>Crie ou habilite um agente para conversar com ele aqui.</p>
            <Link to="/team" className="button button-primary button-compact">Criar agente em Equipe</Link>
          </div>
        ) : items.length === 0 ? (
          <div className="state-panel empty-state" style={{ padding: '24px 0', textAlign: 'center', margin: '0 14px' }}>
            <span className="state-icon"><Icon name="chat" size={20} /></span>
            <strong>Escreva como cliente</strong>
            <p>Envie a primeira mensagem como se fosse um cliente no WhatsApp. A IA responde aqui mesmo — sem enviar nada ao cliente de verdade.</p>
          </div>
        ) : items.map((item) => item.kind === 'note' ? (
          <p key={item.id} className="ai-test-note" role="status">{item.text}</p>
        ) : (
          <div key={item.message.id} className="message-wrapper">
            <MessageBubble
              message={item.message}
              isOwn={item.message.fromMe}
              bubbleColor="var(--conn-fallback)"
              connectionId={undefined}
              showAvatar={!item.message.fromMe}
              isNew={false}
              onRetry={noop}
              retryingId={null}
              onZoom={noop}
              onEdit={noop}
              onDelete={noop}
              onReply={noop}
              editingId={null}
              editText=""
              onEditTextChange={noop}
              onEditSave={noop}
              onEditCancel={noop}
              deleting={false}
              eager
            />
          </div>
        ))}
        {busy && (
          <p className="ai-test-typing" role="status">
            <span className="inbox-ai-typing" aria-hidden="true"><i /><i /><i /></span>
            IA digitando…
          </p>
        )}
        <div ref={endRef} />
      </div>

      {error && (
        <div className="inbox-error-banner ai-test-error" role="alert">
          <Icon name="warning" size={14} />
          <strong>Não foi possível testar a IA</strong>
          <span>{error}</span>
          {failedInput && (
            <button type="button" className="button-quiet" onClick={() => void sendTurn(failedInput)} disabled={busy}>
              Tentar novamente
            </button>
          )}
          <button className="button-quiet" type="button" onClick={() => { setError(null); setFailedInput(null); }}>
            Dispensar
          </button>
        </div>
      )}

      <div className="inbox-composer ai-test-composer">
        <div className="inbox-composer-wrap">
          <div className="inbox-composer-row">
            <div className="inbox-textarea-wrap">
              <label htmlFor="ai-test-textarea" className="sr-only">Mensagem de teste (como cliente)</label>
              <textarea
                id="ai-test-textarea"
                className="inbox-textarea"
                rows={1}
                placeholder={selectedAgent ? 'Escreva como cliente…' : 'Habilite um agente para testar'}
                value={draft}
                disabled={!selectedAgent || busy}
                aria-busy={busy}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault();
                    handleSend();
                  }
                }}
              />
            </div>
            <button
              className="button button-primary inbox-send"
              type="button"
              aria-label="Enviar mensagem de teste"
              disabled={!canSend}
              onClick={handleSend}
            >
              <Icon name="arrow-right" size={18} aria-hidden="true" />
            </button>
          </div>
          <p className="ai-test-hint">Enter envia · Shift+Enter quebra a linha · Ações da IA aparecem como avisos e não são executadas.</p>
        </div>
      </div>
    </div>
  );
}
