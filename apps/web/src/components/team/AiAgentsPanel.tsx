import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Link } from 'react-router-dom';
import type { AiAgentDto } from '@avantcrm/contracts';
import { apiRequest, errorMessage } from '../../lib/api';
import { Icon } from '../Icon';
import { EmptyState } from '../Ui';
import { AiAgentModal } from './AiAgentModal';

/**
 * Aba "Agentes de IA" da Equipe. Sem `ia.manage`: só lista (se o overview
 * trouxe) + atalhos — criação/edição ocultas.
 */
export function AiAgentsPanel({
  agents,
  canManage,
  onRefresh,
}: {
  agents: AiAgentDto[];
  canManage: boolean;
  onRefresh: () => void;
}) {
  const [editing, setEditing] = useState<AiAgentDto | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [disablingId, setDisablingId] = useState<string | null>(null);

  async function handleDisable(agent: AiAgentDto) {
    if (!window.confirm(`Desabilitar o agente ${agent.name}? Ele para de responder.`)) return;
    setDisablingId(agent.id);
    setError(null);
    try {
      await apiRequest<AiAgentDto>(`/api/ai/agents/${encodeURIComponent(agent.id)}`, { method: 'DELETE' });
      onRefresh();
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setDisablingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <section className="border border-border rounded-xl bg-card p-4" aria-label="Agentes de IA">
        <header className="flex items-center justify-between mb-3 pb-2 border-b border-border">
          <div>
            <h2 className="text-lg font-semibold text-ink-950">Agentes de IA</h2>
            <p className="text-sm text-muted-foreground">Atendem conversas e campanhas como membros da equipe.</p>
          </div>
          {canManage && agents.length > 0 && (
            <Button id="ai-new-agent-trigger" size="sm" type="button" onClick={() => setCreating(true)}>
              <Icon name="spark" size={14} /> Novo agente
            </Button>
          )}
        </header>
        {error && <div className="text-xs text-destructive mb-2 border border-destructive/20 bg-destructive/5 px-2 py-1 rounded-md" role="alert">{error}</div>}
        {agents.length === 0 ? (
          <EmptyState
            className="px-0 py-0 mt-4"
            title="Nenhum agente de IA"
            description="Crie um agente para ativar a IA nas conversas, conexões e campanhas."
            action={canManage ? <Button id="ai-new-agent-trigger" type="button" onClick={() => setCreating(true)}><Icon name="spark" size={15} />Criar agente</Button> : undefined}
          />
        ) : (
          agents.map((agent) => (
            <div key={agent.id} className="flex items-center justify-between p-3 border border-border rounded-lg hover:bg-muted/50 transition-colors">
              <div className="flex items-center gap-3">
                <strong className="text-ink-900 flex items-center gap-1">
                  <Icon name="spark" size={14} aria-hidden="true" />
                  {agent.name}
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-warning-bg text-warning-foreground border border-warning-border/50">IA</span>
                </strong>
                <p className="text-xs text-muted-foreground ml-auto">
                  {agent.model} · {agent.hasKnowledge ? `KB: ${agent.kbFileName ?? 'arquivo'}` : 'sem KB (recomendado)'} · {agent.enabled ? 'habilitado' : 'desabilitado'}
                  {agent.ownerName ? ` · Dono: ${agent.ownerName}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button asChild size="sm" variant="outline"><Link to="/inbox">Atender no Inbox</Link></Button>
                <Button asChild size="sm" variant="outline"><Link to="/campanhas">Campanhas</Link></Button>
                {canManage && (
                  <>
                    <Button variant="outline" size="sm" type="button" onClick={() => setEditing(agent)}>
                      <Icon name="edit" size={14} /> Editar
                    </Button>
                    {agent.enabled && (
                      <Button variant="ghost" size="sm" type="button" className="text-xs text-destructive hover:bg-destructive/10" onClick={() => void handleDisable(agent)} disabled={disablingId === agent.id}>
                        {disablingId === agent.id ? 'Desabilitando…' : 'Desabilitar'}
                      </Button>
                    )}
                  </>
                )}
              </div>
            </div>
          ))
        )}
      </section>
      {creating && <AiAgentModal agent={null} triggerId="ai-new-agent-trigger" onClose={() => setCreating(false)} onSaved={() => onRefresh()} />}
      {editing && <AiAgentModal agent={editing} onClose={() => setEditing(null)} onSaved={() => onRefresh()} />}
    </div>
  );
}
