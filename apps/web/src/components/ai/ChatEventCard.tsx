import type { ChatTimelineEventDto } from '@avantcrm/contracts';
import { Icon } from '../Icon';
import { formatDateTime, formatTime } from '../../lib/format';

/**
 * Item de evento da timeline "harness" do chat (contrato ChatTimelineEventDto):
 * tool call do agente, transbordo p/ humano, follow-up agendado ou troca de
 * agente, intercalado cronologicamente com as bolhas. Visual discreto e
 * centrado (mesma família do divisor de dia / nota do simulador): hairline,
 * sem sombra, cor nunca carrega o significado sozinha (ícone + texto).
 */
export function ChatEventCard({ event }: { event: ChatTimelineEventDto }) {
  if (event.kind === 'HANDOFF') {
    return (
      <div className="chat-event chat-event--handoff" role="status">
        <span className="chat-event-line" aria-hidden="true" />
        <span className="chat-event-pill">
          <Icon name="user" size={13} aria-hidden="true" />
          <span>
            <strong>Atendimento humano assumiu</strong>
            {event.reason ? <span className="chat-event-detail-text"> — {event.reason}</span> : null}
          </span>
        </span>
        <span className="chat-event-line" aria-hidden="true" />
      </div>
    );
  }

  if (event.kind === 'AGENT_SWITCH') {
    return (
      <p className="chat-event chat-event--agent" role="status">
        <span className="chat-event-pill">
          <Icon name="spark" size={13} aria-hidden="true" />
          <span>{event.agentName ? `${event.agentName} assumiu esta conversa` : 'Agente de IA assumiu esta conversa'}</span>
        </span>
      </p>
    );
  }

  if (event.kind === 'FOLLOW_UP') {
    const runAtMs = event.runAt ? Date.parse(event.runAt) : Number.NaN;
    const when = Number.isNaN(runAtMs) ? event.runAt : formatDateTime(runAtMs);
    return (
      <div className="chat-event chat-event--followup" role="status">
        <span className="chat-event-pill">
          <Icon name="calendar" size={13} aria-hidden="true" />
          <span>
            <strong>Retorno agendado</strong>
            {when ? <span className="chat-event-detail-text"> para {when}</span> : null}
            {event.summary ? <span className="chat-event-detail-text"> · “{event.summary}”</span> : null}
          </span>
        </span>
      </div>
    );
  }

  // TOOL_CALL: pill/card colapsável com nome da tool, status e detalhe (args/resultado).
  const statusLabel = event.status === 'error' ? 'Falhou' : event.status === 'running' ? 'Executando…' : 'Concluída';
  const head = (
    <>
      <Icon name="gear" size={13} aria-hidden="true" />
      <code className="chat-event-tool">{event.tool ?? 'ferramenta'}</code>
      <span className={`chat-event-status${event.status === 'error' ? ' is-error' : event.status === 'running' ? ' is-running' : ' is-ok'}`}>
        {statusLabel}
      </span>
      {event.summary ? <span className="chat-event-summary">{event.summary}</span> : null}
      <time className="chat-event-time" dateTime={new Date(event.timestamp).toISOString()} title={formatDateTime(event.timestamp)}>
        {formatTime(event.timestamp)}
      </time>
    </>
  );
  return (
    <div className={`chat-event chat-event--tool${event.status === 'error' ? ' is-error' : ''}`} role="status">
      {event.detail ? (
        <details>
          <summary>{head}<Icon name="chevron-down" size={13} aria-hidden="true" /></summary>
          <pre className="chat-event-detail">{event.detail}</pre>
        </details>
      ) : (
        <div className="chat-event-tool-head">{head}</div>
      )}
    </div>
  );
}
