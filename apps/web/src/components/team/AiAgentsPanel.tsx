import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import type { AiAgentDto } from '@avantcrm/contracts';
import { apiRequest, errorMessage } from '../../lib/api';
import { Icon } from '../Icon';
import { Toast, type ToastNotice } from '../Toast';
import { EmptyState } from '../Ui';
import { AiAgentModal } from './AiAgentModal';

/**
 * Aba "Agentes de IA" da Equipe. Sem `ia.manage`: só lista (se o overview
 * trouxe) + atalhos — criação/edição ocultas.
 */
export function AiAgentsPanel({
  agents,
  canManage,
  onAgentSaved,
}: {
  agents: AiAgentDto[];
  canManage: boolean;
  onAgentSaved: (agent: AiAgentDto) => void;
}) {
  const [editing, setEditing] = useState<AiAgentDto | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const [disablingId, setDisablingId] = useState<string | null>(null);

  const notify = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    setToast({ id: Date.now(), message, tone });
  }, []);
  const dismissToast = useCallback(() => setToast(null), []);

  async function handleDisable(agent: AiAgentDto) {
    if (!window.confirm(`Desabilitar o agente ${agent.name}? Ele para de responder.`)) return;
    setDisablingId(agent.id);
    setError(null);
    try {
      const updated = await apiRequest<AiAgentDto>(`/api/ai/agents/${encodeURIComponent(agent.id)}`, { method: 'DELETE' });
      onAgentSaved(updated);
    } catch (reason) {
      const message = errorMessage(reason);
      setError(message);
      notify(message, 'error');
    } finally {
      setDisablingId(null);
    }
  }

  return (
    <div className="ai-agents-panel">
      <section className="team-card" aria-label="Agentes de IA">
        <header className="team-card-header">
          <div><h2>Agentes de IA</h2><p>Atendem conversas e campanhas como membros da equipe.</p></div>
          {canManage && agents.length > 0 && (
            <button id="ai-new-agent-trigger" className="button button-primary button-compact" type="button" onClick={() => setCreating(true)}>
              <Icon name="spark" size={14} /> Novo agente
            </button>
          )}
        </header>
        {error && <p className="inline-error" role="alert">{error}</p>}
        {agents.length === 0 ? (
          <EmptyState
            className="empty-state--flat"
            title="Nenhum agente de IA"
            description="Crie um agente para ativar a IA nas conversas, conexões e campanhas."
            action={canManage ? <button id="ai-new-agent-trigger" className="button button-primary" type="button" onClick={() => setCreating(true)}><Icon name="spark" size={15} />Criar agente</button> : undefined}
          />
        ) : (
          agents.map((agent) => (
            <div key={agent.id} className="ai-agent-card">
              <div className="ai-agent-card-main">
                <strong><Icon name="spark" size={14} aria-hidden="true" />{agent.name} <span className="badge-ai">IA</span></strong>
                <p className="ai-agent-card-meta">
                  {agent.model}{agent.fallbackModel ? ` (fallback: ${agent.fallbackModel})` : ''} · {agent.hasKnowledge ? `KB: ${agent.kbFileName ?? 'arquivo'}` : 'sem KB (recomendado)'} · {agent.enabled ? 'habilitado' : 'desabilitado'}
                  {agent.ownerName ? ` · Dono: ${agent.ownerName}` : ''}
                </p>
              </div>
              <div className="ai-agent-card-actions">
                <Link to="/inbox" className="button button-secondary button-compact">Atender no Inbox</Link>
                <Link to="/campanhas" className="button button-secondary button-compact">Campanhas</Link>
                {canManage && (
                  <>
                    <button type="button" className="button button-secondary button-compact" onClick={() => setEditing(agent)}>
                      <Icon name="edit" size={14} /> Editar
                    </button>
                    {agent.enabled && (
                      <button type="button" className="button button-quiet button-compact ai-agent-disable" onClick={() => void handleDisable(agent)} disabled={disablingId === agent.id}>
                        {disablingId === agent.id ? 'Desabilitando…' : 'Desabilitar'}
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          ))
        )}
      </section>
      {creating && (
        <AiAgentModal
          agent={null}
          triggerId="ai-new-agent-trigger"
          onClose={() => setCreating(false)}
          onSaved={onAgentSaved}
          onNotify={notify}
        />
      )}
      {editing && (
        <AiAgentModal
          agent={editing}
          onClose={() => setEditing(null)}
          onSaved={onAgentSaved}
          onNotify={notify}
        />
      )}
      <Toast notice={toast} onDismiss={dismissToast} />
    </div>
  );
}
