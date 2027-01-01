import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Link } from 'react-router-dom';
import type {
  AiAgentDto,
  AiSimulationAttachmentInput,
  AiSimulationInput,
  AiSimulationInspectorDto,
  AiSimulationTestContactDto,
  ChatTimelineEventDto,
  InboxMessageDto,
} from '@avantcrm/contracts';
import { ChatEventCard } from './ChatEventCard';
import { Icon } from '../Icon';
import { MessageBubble } from '../MessageBubble';
import { errorMessage } from '../../lib/api';
import { formatFileSize } from '../../lib/format';
import { runSimulation } from './aiApi';

type TranscriptItem =
  | { kind: 'msg'; message: InboxMessageDto; attachment?: AiSimulationAttachmentInput }
  | { kind: 'event'; event: ChatTimelineEventDto }
  | { kind: 'note'; id: string; text: string };

interface PendingAttachment {
  kind: 'image' | 'audio';
  mime: string;
  name: string;
  size: number;
  dataUrl: string;
}

interface StoredSession {
  version: 1;
  items: TranscriptItem[];
  inspector: AiSimulationInspectorDto | null;
  /** Contato de teste criado pela IA (volta ao servidor no próximo turno p/ continuidade). */
  testContact?: AiSimulationTestContactDto | null;
}

const STORAGE_PREFIX = 'avantcrm.ai-test.v1.';
const MAX_ATTACHMENT_BYTES = 8 * 1024 * 1024;
const MAX_SIMULATION_MESSAGES = 40;
const noop = () => undefined;

function storageKey(agentId: string): string {
  return `${STORAGE_PREFIX}${agentId}`;
}

function loadSession(agentId: string): StoredSession | null {
  if (!agentId || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(storageKey(agentId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession> | null;
    if (!parsed || !Array.isArray(parsed.items)) return null;
    return {
      version: 1,
      items: parsed.items,
      inspector: parsed.inspector ?? null,
      testContact: parsed.testContact ?? null,
    };
  } catch {
    return null;
  }
}

function saveSession(agentId: string, session: StoredSession): boolean {
  if (!agentId || typeof window === 'undefined') return false;
  try {
    if (session.items.length === 0 && !session.inspector) {
      window.localStorage.removeItem(storageKey(agentId));
    } else {
      window.localStorage.setItem(storageKey(agentId), JSON.stringify(session));
    }
    return true;
  } catch {
    return false;
  }
}

function prettyJson(value: unknown): string {
  if (typeof value === 'string') {
    try {
      return JSON.stringify(JSON.parse(value), null, 2);
    } catch {
      return value;
    }
  }
  try {
    return JSON.stringify(value, null, 2) ?? 'null';
  } catch {
    return String(value);
  }
}

function toolCallArgs(raw: unknown): Record<string, unknown> {
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw) as unknown;
      return parsed && typeof parsed === 'object' ? parsed as Record<string, unknown> : {};
    } catch {
      return {};
    }
  }
  return raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
}

function attachmentMetadata(media: InboxMessageDto['media']): AiSimulationAttachmentInput | undefined {
  if (!media || (media.kind !== 'image' && media.kind !== 'audio')) return undefined;
  return {
    kind: media.kind,
    mime: media.mime,
    ...(media.size !== undefined ? { size: media.size } : {}),
  };
}

/**
 * Chat de teste da IA dentro do inbox: conversa estilo WhatsApp em que o
 * operador faz papel de cliente e a IA responde nas bolhas normalmente. Nada
 * é enviado ao WhatsApp real, mas as tools executam DE VERDADE sobre o
 * contato de teste (origem 'Teste'): contato, oportunidade, notas, aprovação,
 * follow-up e handoff aparecem no CRM — e a conversa de teste na lista do
 * inbox. Cards de evento na timeline mostram cada tool na ordem real de
 * execução. O histórico fica em localStorage por agente e o Modo Inspetor
 * expõe a telemetria real da última execução (prompt, etapas, tokens,
 * latência e tool calls).
 */
export function AiTestChat({
  agents,
  initialAgentId,
  onClose,
  onEffectsApplied,
}: {
  agents: AiAgentDto[];
  initialAgentId?: string | null;
  onClose: () => void;
  /** Chamado após turno com efeitos reais (contato/deal/nota/…) para a lista de conversas recarregar. */
  onEffectsApplied?: () => void;
}) {
  const enabledAgents = useMemo(() => agents.filter((a) => a.enabled), [agents]);
  const [agentIdChoice, setAgentIdChoice] = useState<string | null>(null);
  const agentId = (initialAgentId && enabledAgents.some((a) => a.id === initialAgentId) ? initialAgentId : null)
    ?? (agentIdChoice && enabledAgents.some((a) => a.id === agentIdChoice) ? agentIdChoice : null)
    ?? enabledAgents[0]?.id
    ?? '';
  const selectedAgent = enabledAgents.find((a) => a.id === agentId) ?? null;

  return (
    <AiTestSession
      key={agentId || 'none'}
      agentId={agentId}
      agent={selectedAgent}
      agents={enabledAgents}
      onAgentChange={setAgentIdChoice}
      onClose={onClose}
      onEffectsApplied={onEffectsApplied}
    />
  );
}

function AiTestSession({
  agentId,
  agent,
  agents,
  onAgentChange,
  onClose,
  onEffectsApplied,
}: {
  agentId: string;
  agent: AiAgentDto | null;
  agents: AiAgentDto[];
  onAgentChange: (id: string) => void;
  onClose: () => void;
  onEffectsApplied?: (() => void) | undefined;
}) {
  const [initial] = useState(() => loadSession(agentId));
  const [items, setItems] = useState<TranscriptItem[]>(initial?.items ?? []);
  const [testContact, setTestContact] = useState<AiSimulationTestContactDto | null>(initial?.testContact ?? null);
  const [inspector, setInspector] = useState<AiSimulationInspectorDto | null>(initial?.inspector ?? null);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [pendingAttachment, setPendingAttachment] = useState<PendingAttachment | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failedInput, setFailedInput] = useState<AiSimulationInput | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const idRef = useRef(0);
  const lastTsRef = useRef(
    (initial?.items ?? []).reduce((max, item) => (item.kind === 'msg' ? Math.max(max, item.message.timestamp) : max), 0),
  );
  const endRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => () => abortRef.current?.abort(), []);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
  }, [items, busy]);
  // Auto-resize do composer (mesmo regime do InboxComposer real): cresce com o
  // texto até 130px e volta ao limpar/enviar — sem isto a 2ª linha só rola dentro.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 130)}px`;
  }, [draft]);
  useEffect(() => {
    if (!agentId) return;
    saveSession(agentId, { version: 1, items, inspector, testContact });
  }, [agentId, items, inspector, testContact]);

  const nextId = useCallback((prefix: string) => {
    idRef.current += 1;
    return `temp-${prefix}-${Date.now()}-${idRef.current}`;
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
    let attachment = item.attachment ?? attachmentMetadata(item.message.media);
    // Bytes p/ multimodal: sessões antigas guardavam o dataURL só em media.path.
    const path = item.message.media?.path;
    if (attachment && !attachment.data && path?.startsWith('data:')) {
      attachment = { ...attachment, data: path };
    }
    return [{
      role,
      text: item.message.text ?? '',
      ...(attachment ? { attachment } : {}),
    }];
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
      // Timeline harness: a telemetria real (inspector.toolCalls) já vem em
      // ordem de execução — send_text_message vira bolha, as demais tools
      // viram cards de evento intercalados no fluxo, na posição em que ocorreram.
      const appended: TranscriptItem[] = [];
      const unusedActions = [...result.actions];
      const takeSummary = (tool: string) => {
        const index = unusedActions.findIndex((action) => action.tool === tool);
        return index >= 0 ? unusedActions.splice(index, 1)[0]?.summary : undefined;
      };
      const emittedReplies = new Map<string, number>();
      let sawHandoff = false;
      const pushEvent = (event: ChatTimelineEventDto) => appended.push({ kind: 'event', event });
      for (const call of result.inspector.toolCalls) {
        const args = toolCallArgs(call.arguments);
        const detail = `arguments\n${prettyJson(call.arguments)}\n\nresult\n${prettyJson(call.result)}${call.error ? `\n\nerror\n${call.error}` : ''}`;
        const timestamp = nextTimestamp();
        if (call.tool === 'send_text_message') {
          const text = typeof args.text === 'string' ? args.text : '';
          if (!call.error && text) {
            appended.push({ kind: 'msg', message: makeMessage(true, 'ai', text, result.agentName) });
            emittedReplies.set(text, (emittedReplies.get(text) ?? 0) + 1);
          } else {
            pushEvent({
              id: nextId('evt'), kind: 'TOOL_CALL', timestamp, tool: call.tool, status: 'error',
              summary: call.error ?? 'A IA não conseguiu enviar a mensagem.', detail,
            });
          }
          continue;
        }
        if (call.tool === 'request_handoff') {
          sawHandoff = true;
          pushEvent({
            id: nextId('evt'), kind: 'HANDOFF', timestamp,
            reason: typeof args.reason === 'string' ? args.reason : takeSummary(call.tool),
          });
          continue;
        }
        if (call.tool === 'schedule_follow_up' && !call.error) {
          const resultRunAt = (call.result as { runAt?: unknown } | null)?.runAt;
          pushEvent({
            id: nextId('evt'), kind: 'FOLLOW_UP', timestamp,
            runAt: typeof args.runAtISO === 'string' ? args.runAtISO : typeof resultRunAt === 'string' ? resultRunAt : undefined,
            summary: takeSummary(call.tool) ?? (typeof args.message === 'string' ? args.message : undefined),
          });
          continue;
        }
        const actionSummary = takeSummary(call.tool);
        pushEvent({
          id: nextId('evt'), kind: 'TOOL_CALL', timestamp, tool: call.tool,
          status: call.error ? 'error' : 'ok',
          summary: call.error ?? actionSummary,
          detail,
        });
      }
      // Replies fora da telemetria (inspector incompleto) entram ao fim da sequência.
      for (const text of result.replies) {
        const remaining = emittedReplies.get(text) ?? 0;
        if (remaining > 0) {
          emittedReplies.set(text, remaining - 1);
          continue;
        }
        appended.push({ kind: 'msg', message: makeMessage(true, 'ai', text, result.agentName) });
      }
      for (const action of unusedActions) {
        const timestamp = nextTimestamp();
        if (action.tool === 'request_handoff') {
          sawHandoff = true;
          pushEvent({ id: nextId('evt'), kind: 'HANDOFF', timestamp, reason: action.summary });
        } else if (action.tool === 'schedule_follow_up') {
          pushEvent({ id: nextId('evt'), kind: 'FOLLOW_UP', timestamp, summary: action.summary });
        } else {
          pushEvent({
            id: nextId('evt'), kind: 'TOOL_CALL', timestamp, tool: action.tool, status: 'ok',
            summary: action.summary,
          });
        }
      }
      if (result.handoffReason && !sawHandoff) {
        pushEvent({ id: nextId('evt'), kind: 'HANDOFF', timestamp: nextTimestamp(), reason: result.handoffReason });
      }
      if (appended.length === 0) {
        appended.push({ kind: 'note', id: nextId('note'), text: 'A IA não respondeu a esta mensagem.' });
      }
      // Turno que criou/vinculou o contato de teste ganha um aviso persistente
      // na timeline: é o artefato que o operador vai procurar em Contatos.
      if (result.testContact && !testContact) {
        appended.push({
          kind: 'note',
          id: nextId('note'),
          text: `Contato de teste criado: “${result.testContact.name}” (${result.testContact.type}) — aparece em Contatos com origem Teste e na lista ao lado com badge TESTE. Não é um lead real.`,
        });
      }
      setItems((prev) => [...prev, ...appended]);
      setInspector(result.inspector);
      setTestContact((prev) => result.testContact ?? prev);
      if (result.actions.length > 0 || result.testContact) onEffectsApplied?.();
      setFailedInput(null);
    } catch (err) {
      if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) return;
      setError(errorMessage(err));
      setFailedInput(input);
    } finally {
      if (abortRef.current === controller) setBusy(false);
    }
  }, [makeMessage, nextId, nextTimestamp, onEffectsApplied]);

  const readAttachment = useCallback((file: File, kind: 'image' | 'audio') => {
    const prefix = `${kind}/`;
    if (file.type && !file.type.startsWith(prefix)) {
      setError(`Selecione um arquivo de ${kind === 'image' ? 'imagem' : 'áudio'} válido.`);
      return;
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      setError(`Anexo muito grande (máximo ${formatFileSize(MAX_ATTACHMENT_BYTES)}).`);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      setPendingAttachment({
        kind,
        mime: file.type || (kind === 'image' ? 'image/*' : 'audio/*'),
        name: file.name || (kind === 'image' ? 'imagem' : 'audio'),
        size: file.size,
        dataUrl: reader.result,
      });
      setError(null);
    };
    reader.onerror = () => setError('Não foi possível ler o arquivo selecionado.');
    reader.readAsDataURL(file);
  }, []);

  const handleSend = () => {
    const text = draft.trim();
    const pending = pendingAttachment;
    if ((!text && !pending) || busy || !agent) return;
    const attachment: AiSimulationAttachmentInput | undefined = pending
      ? {
        kind: pending.kind,
        mime: pending.mime,
        name: pending.name,
        size: pending.size,
        // Bytes (dataURL) p/ a requisição multimodal do Gemini — sem isto a IA
        // só recebe o rótulo "[imagem]" e pode forçar handoff "sem contexto".
        data: pending.dataUrl,
      }
      : undefined;
    const customerMessage: InboxMessageDto = pending
      ? {
        id: nextId('sim'),
        instance: 'teste',
        chatId: 'simulation@s.whatsapp.net',
        sender: { id: 'test-customer', name: 'Cliente de teste' },
        fromMe: false,
        type: 'media',
        media: { kind: pending.kind, mime: pending.mime, size: pending.size, path: pending.dataUrl },
        ...(text ? { text } : {}),
        timestamp: nextTimestamp(),
        status: 'read',
      }
      : makeMessage(false, null, text, 'Cliente de teste');
    const customerItem: TranscriptItem = {
      kind: 'msg',
      message: customerMessage,
      ...(attachment ? { attachment } : {}),
    };
    const input: AiSimulationInput = {
      agentId: agent.id,
      ...(testContact ? { testContactId: testContact.id } : {}),
      messages: [
        ...historyOf(items).slice(-(MAX_SIMULATION_MESSAGES - 1)),
        { role: 'customer', text, ...(attachment ? { attachment } : {}) },
      ],
    };
    setItems((prev) => [...prev, customerItem]);
    setDraft('');
    setPendingAttachment(null);
    void sendTurn(input);
  };

  const clearChat = useCallback(() => {
    abortRef.current?.abort();
    setItems([]);
    setTestContact(null);
    setInspector(null);
    setPendingAttachment(null);
    setDraft('');
    setError(null);
    setFailedInput(null);
    setBusy(false);
    if (agentId) {
      try {
        window.localStorage.removeItem(storageKey(agentId));
      } catch {
        // Sem persistência disponível: estado em memória já foi limpo.
      }
    }
  }, [agentId]);

  const handleAgentChange = (event: ChangeEvent<HTMLSelectElement>) => {
    onAgentChange(event.target.value);
  };

  const handleFilePick = (kind: 'image' | 'audio') => (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) readAttachment(file, kind);
    event.target.value = '';
  };

  const canSend = (draft.trim() !== '' || pendingAttachment !== null) && !busy && Boolean(agent);
  const presenceText = busy
    ? 'digitando...'
    : agent
      ? `online · simulação com ${agent.model}${agent.fallbackModel ? ` · fallback ${agent.fallbackModel}` : ''}`
      : 'Nenhum agente habilitado';
  // AGENT_SWITCH sintético no topo da sessão de teste (timestamp do 1º item; 0 quando vazio).
  const firstItemTs = items[0]?.kind === 'msg'
    ? items[0].message.timestamp
    : items[0]?.kind === 'event' ? items[0].event.timestamp : 0;

  return (
    <div className="ai-test-chat">
      <header className="inbox-thread-header ai-test-header">
        <span className="ai-test-avatar" aria-hidden="true">
          {agent ? agent.name.trim().slice(0, 1).toUpperCase() || 'I' : <Icon name="spark" size={18} />}
        </span>
        <div className="inbox-thread-info">
          <h2>{agent ? agent.name : 'Chat de teste'}</h2>
          <p className="inbox-thread-sub ai-test-presence" aria-live="polite" title={presenceText}>
            {presenceText}
          </p>
        </div>
        <div className="ai-test-controls">
          {agents.length > 0 && (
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
                {agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
              <button
                type="button"
                className={`button button-secondary button-compact${inspectorOpen ? ' is-active' : ''}`}
                aria-expanded={inspectorOpen}
                aria-controls="ai-test-inspector"
                onClick={() => setInspectorOpen((value) => !value)}
                disabled={!agent}
              >
                <Icon name="sliders" size={14} aria-hidden="true" /> Modo Inspetor
              </button>
              <button type="button" className="button button-secondary button-compact" onClick={clearChat} disabled={busy || (items.length === 0 && inspector === null)}>
                Limpar conversa
              </button>
            </>
          )}
          <button type="button" className="button button-secondary button-compact" onClick={onClose}>
            Sair do teste
          </button>
        </div>
      </header>

      {agent && !agent.hasKnowledge && (
        <p className="field-hint ai-test-hint-line" role="note"><Icon name="spark" size={13} aria-hidden="true" /> Sem base de conhecimento — recomendado enviar em Equipe › Agentes de IA. A IA funciona sem ela.</p>
      )}

      {testContact && (
        <p className="field-hint ai-test-hint-line" role="note">
          <Icon name="user" size={13} aria-hidden="true" />{' '}
          Contato de teste: <strong>{testContact.name}</strong> ({testContact.type}) <span className="contact-test-badge" title="Não é um lead real — serve só para validar a IA/workflow">TESTE</span> —{' '}
          <Link to={`/contacts?contato=${encodeURIComponent(testContact.id)}`}>ver em Contatos</Link>
          {' · '}esta conversa aparece na lista ao lado (badge TESTE) e as ações da IA são reais nela.
        </p>
      )}

      <div className="ai-test-body">
        <div className="inbox-messages ai-test-messages" role="log" aria-label="Mensagens do chat de teste" aria-live="polite" aria-atomic="false">
          {!agent ? (
            <div className="state-panel empty-state ai-test-empty">
              <span className="state-icon"><Icon name="spark" size={20} /></span>
              <strong>Nenhum agente de IA habilitado</strong>
              <p>Crie ou habilite um agente para conversar com ele aqui.</p>
              <Link to="/team" className="button button-primary button-compact">Criar agente em Equipe</Link>
            </div>
          ) : items.length === 0 ? (
            <div className="state-panel empty-state ai-test-empty">
              <span className="state-icon"><Icon name="chat" size={20} /></span>
              <strong>Escreva como cliente</strong>
              <p>Envie a primeira mensagem como se fosse um cliente no WhatsApp. A IA responde aqui mesmo — sem enviar nada ao cliente de verdade. O que ela cadastrar (contato, negócio, nota, retorno) é real no contato de teste e aparece em Contatos, Negócios e na lista de conversas.</p>
            </div>
          ) : (
            <>
              {agent && (
                <ChatEventCard
                  event={{
                    id: 'agent-switch',
                    kind: 'AGENT_SWITCH',
                    timestamp: firstItemTs,
                    agentName: agent.name,
                  }}
                />
              )}
              {items.map((item) => item.kind === 'note' ? (
                <p key={item.id} className="ai-test-note" role="status">{item.text}</p>
              ) : item.kind === 'event' ? (
                <ChatEventCard key={item.event.id} event={item.event} />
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
            </>
          )}
          <div ref={endRef} />
        </div>

        {inspectorOpen && (
          <aside id="ai-test-inspector" className="ai-inspector" aria-label="Modo Inspetor">
            <div className="ai-inspector-head">
              <strong><Icon name="sliders" size={14} aria-hidden="true" /> Modo Inspetor</strong>
              <button type="button" className="button button-secondary button-compact" onClick={() => setInspectorOpen(false)} aria-label="Fechar Modo Inspetor">
                <Icon name="close" size={14} aria-hidden="true" />
              </button>
            </div>
            {!inspector ? (
              <p className="ai-inspector-empty">Envie uma mensagem para ver o prompt compilado, tokens reais, modelo, latência por etapa e tool calls desta execução.</p>
            ) : (
              <div className="ai-inspector-body">
                <section>
                  <h3>Modelo e resumo</h3>
                  <dl className="ai-inspector-summary">
                    <div><dt>Modelo</dt><dd>{inspector.model || '—'}</dd></div>
                    <div><dt>Etapas</dt><dd>{inspector.steps.length}</dd></div>
                    <div><dt>Tool calls</dt><dd>{inspector.toolCalls.length}</dd></div>
                  </dl>
                </section>
                <section>
                  <h3>System prompt (estático)</h3>
                  <p className="ai-inspector-empty">Histórico e contexto dinâmico vão no array de mensagens, fora do system prompt — prefixo estável para prompt caching. Confira nas etapas/tool calls abaixo.</p>
                  <pre className="ai-inspector-code">{inspector.prompt}</pre>
                </section>
                <section>
                  <h3>Etapas do loop</h3>
                  {inspector.steps.length === 0 ? <p className="ai-inspector-empty">Nenhuma etapa registrada.</p> : (
                    <ul className="ai-inspector-steps">
                      {inspector.steps.map((step, index) => (
                        <li key={`${step.step}-${step.attempt}-${index}`}>
                          <div className="ai-inspector-step-head">
                            <strong>step {step.step}</strong>
                            <span className={`ai-inspector-outcome outcome-${step.outcome}`}>{step.outcome}</span>
                            <span>tentativa {step.attempt}</span>
                          </div>
                          <dl className="ai-inspector-grid">
                            <div><dt>Modelo</dt><dd>{step.model}</dd></div>
                            <div><dt>Latência</dt><dd>{step.latencyMs} ms</dd></div>
                            <div><dt>promptTokens</dt><dd>{step.promptTokens ?? '—'}</dd></div>
                            <div><dt>completionTokens</dt><dd>{step.completionTokens ?? '—'}</dd></div>
                            <div><dt>totalTokens</dt><dd>{step.totalTokens ?? '—'}</dd></div>
                            <div><dt>finish</dt><dd>{step.finishReason ?? '—'}</dd></div>
                            <div><dt>toolCalls</dt><dd>{step.toolCallCount}</dd></div>
                          </dl>
                          {step.error && <p className="ai-inspector-error" role="alert">erro: {step.error}</p>}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
                <section>
                  <h3>Tool calls (args e retornos exatos)</h3>
                  {inspector.toolCalls.length === 0 ? <p className="ai-inspector-empty">Nenhuma tool call nesta execução.</p> : (
                    <ul className="ai-inspector-tools">
                      {inspector.toolCalls.map((call) => (
                        <li key={`${call.step}-${call.id}`}>
                          <div className="ai-inspector-tool-head">
                            <strong>{call.tool}</strong>
                            <span>step {call.step} · {call.id}</span>
                          </div>
                          <div className="ai-inspector-kv">
                            <span>arguments</span>
                            <pre className="ai-inspector-code">{prettyJson(call.arguments)}</pre>
                          </div>
                          <div className="ai-inspector-kv">
                            <span>result</span>
                            <pre className="ai-inspector-code">{prettyJson(call.result)}</pre>
                          </div>
                          {call.error && <p className="ai-inspector-error" role="alert">erro: {call.error}</p>}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            )}
          </aside>
        )}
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
          {pendingAttachment && (
            <div className="ai-attach-preview">
              {pendingAttachment.kind === 'image' ? (
                <img src={pendingAttachment.dataUrl} alt={`Pré-visualização de ${pendingAttachment.name}`} />
              ) : (
                <span className="ai-attach-audio-icon" aria-hidden="true"><Icon name="mic" size={16} /></span>
              )}
              <span className="ai-attach-meta">
                <strong>{pendingAttachment.kind === 'image' ? 'Imagem' : 'Áudio'}</strong>
                <span>{pendingAttachment.name} · {formatFileSize(pendingAttachment.size)}</span>
              </span>
              <button type="button" className="ai-attach-remove" aria-label="Remover anexo" onClick={() => setPendingAttachment(null)}>
                <Icon name="close" size={14} aria-hidden="true" />
              </button>
            </div>
          )}
          <div className="inbox-composer-row">
            <div className="inbox-textarea-wrap">
              <div className="ai-attach-actions">
                <input
                  ref={imageInputRef}
                  id="ai-test-image-input"
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  disabled={!agent || busy}
                  aria-label="Anexar imagem"
                  onChange={handleFilePick('image')}
                />
                <input
                  ref={audioInputRef}
                  id="ai-test-audio-input"
                  type="file"
                  accept="audio/*"
                  className="sr-only"
                  disabled={!agent || busy}
                  aria-label="Anexar áudio"
                  onChange={handleFilePick('audio')}
                />
                <button
                  type="button"
                  className="ai-attach-button"
                  aria-label="Anexar imagem"
                  disabled={!agent || busy}
                  onClick={() => imageInputRef.current?.click()}
                >
                  <Icon name="image" size={18} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="ai-attach-button"
                  aria-label="Anexar áudio"
                  disabled={!agent || busy}
                  onClick={() => audioInputRef.current?.click()}
                >
                  <Icon name="mic" size={18} aria-hidden="true" />
                </button>
              </div>
              <label htmlFor="ai-test-textarea" className="sr-only">Mensagem de teste (como cliente)</label>
              <textarea
                id="ai-test-textarea"
                ref={textareaRef}
                name="message"
                lang="pt-BR"
                spellCheck={true}
                autoComplete="off"
                className="inbox-textarea"
                rows={1}
                placeholder={agent ? 'Escreva como cliente…' : 'Habilite um agente para testar'}
                value={draft}
                disabled={!agent || busy}
                aria-busy={busy}
                aria-describedby="ai-test-composer-hint"
                enterKeyHint="send"
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault();
                    // IME: o Enter confirma a composição (ex.: japonês/chinês) — não envia no meio.
                    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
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
          <p id="ai-test-composer-hint" className="ai-test-hint">Enter envia · Shift+Enter quebra a linha · Anexos vão como multimodal ao modelo; Criar contato de teste executa as ações de verdade nesse contato (origem Teste, badge TESTE) — nada é enviado ao WhatsApp real.</p>
        </div>
      </div>
    </div>
  );
}
