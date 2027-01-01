import { useId, useRef, useState, type FormEvent } from 'react';
import {
  aiModelCapabilitiesFor,
  aiModelCapabilityLabels,
  aiModelCatalog,
  type AiAgentDto,
  type AiKnowledgeUploadResultDto,
} from '@avantcrm/contracts';
import { apiRequest, errorMessage } from '../../lib/api';
import { Icon } from '../Icon';
import { Sheet } from '../Sheet';
import { AiModelOptions } from '../ai/AiModelOptions';

/**
 * Criar/editar agente de IA (Sheet md, padrão TeamModals).
 * KB: POST/DELETE /api/ai/agents/:id/knowledge (multipart, ≤15MB) — após
 * upload/remoção o pai recarrega para refletir kbFileName/hasKnowledge.
 */
export function AiAgentModal({
  agent,
  onClose,
  onSaved,
  onNotify,
  triggerId,
}: {
  agent: AiAgentDto | null;
  onClose: () => void;
  onSaved: (agent: AiAgentDto) => void;
  onNotify?: (message: string, tone?: 'success' | 'error') => void;
  /** Id do botão que abriu o modal — foco retorna a ele ao fechar (Sheet). */
  triggerId?: string;
}) {
  const formId = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<'geral' | 'avancado'>('geral');
  const [name, setName] = useState(agent?.name ?? '');
  const [enabled, setEnabled] = useState(agent?.enabled ?? true);
  const [instructions, setInstructions] = useState(agent?.instructions ?? '');
  const [model, setModel] = useState(agent?.model ?? aiModelCatalog[0]?.id ?? '');
  const [fallbackModel, setFallbackModel] = useState(agent?.fallbackModel ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [kbBusy, setKbBusy] = useState(false);
  const [kbError, setKbError] = useState<string | null>(null);
  const [kbSuccess, setKbSuccess] = useState<string | null>(null);
  const [kbFileName, setKbFileName] = useState<string | null>(agent?.kbFileName ?? null);
  const [hasKnowledge, setHasKnowledge] = useState(agent?.hasKnowledge ?? false);
  const [agentId, setAgentId] = useState<string | null>(agent?.id ?? null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!model.trim()) {
      setError('Selecione um modelo para o agente.');
      return;
    }
    if (fallbackModel && fallbackModel === model) {
      setError('O modelo de fallback deve ser diferente do modelo principal.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const body = {
        name: name.trim(),
        instructions: instructions.trim(),
        enabled,
        model,
        fallbackModel: fallbackModel || null,
      };
      const saved = agentId
        ? await apiRequest<AiAgentDto>(`/api/ai/agents/${encodeURIComponent(agentId)}`, { method: 'PATCH', body })
        : await apiRequest<AiAgentDto>('/api/ai/agents', {
          method: 'POST',
          body: { name: body.name, instructions: body.instructions, model: body.model, fallbackModel: body.fallbackModel },
        });
      setAgentId(saved.id);
      setKbFileName(saved.kbFileName);
      setHasKnowledge(saved.hasKnowledge);
      onSaved(saved);
      onNotify?.('Agente atualizado com sucesso', 'success');
      onClose();
    } catch (reason) {
      const message = errorMessage(reason);
      setError(message);
      onNotify?.(message, 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpload(file: File) {
    if (!agentId) return;
    setKbBusy(true);
    setKbError(null);
    setKbSuccess(null);
    try {
      const form = new FormData();
      form.append('file', file);
      const result = await apiRequest<AiKnowledgeUploadResultDto>(`/api/ai/agents/${encodeURIComponent(agentId)}/knowledge`, { method: 'POST', body: form });
      setKbFileName(result.agent.kbFileName);
      setHasKnowledge(result.agent.hasKnowledge);
      setKbSuccess(result.truncated ? 'Base enviada (texto truncado no limite).' : 'Base de conhecimento atualizada.');
      onSaved(result.agent);
    } catch (reason) {
      setKbError(errorMessage(reason));
    } finally {
      setKbBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function handleRemoveKb() {
    if (!agentId) return;
    setKbBusy(true);
    setKbError(null);
    setKbSuccess(null);
    try {
      const updated = await apiRequest<AiAgentDto>(`/api/ai/agents/${encodeURIComponent(agentId)}/knowledge`, { method: 'DELETE' });
      setKbFileName(updated.kbFileName);
      setHasKnowledge(updated.hasKnowledge);
      setKbSuccess('Base de conhecimento removida.');
      onSaved(updated);
    } catch (reason) {
      setKbError(errorMessage(reason));
    } finally {
      setKbBusy(false);
    }
  }

  const busy = submitting || kbBusy;
  const capabilities = aiModelCapabilitiesFor(model);
  const fallbackCapabilities = fallbackModel ? aiModelCapabilitiesFor(fallbackModel) : [];

  const tabDefs = [
    { id: 'geral' as const, label: 'Geral' },
    { id: 'avancado' as const, label: 'Avançado' },
  ];

  function handleTabKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const current = tabDefs.findIndex((t) => t.id === tab);
    const next = tabDefs[(current + (event.key === 'ArrowRight' ? 1 : tabDefs.length - 1)) % tabDefs.length]!;
    setTab(next.id);
    document.getElementById(`${formId}-tab-${next.id}`)?.focus();
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={agentId ? 'Editar agente de IA' : 'Novo agente de IA'}
      subtitle="Atende como membro da equipe nas conversas e campanhas."
      width="md"
      initialSnap="full"
      triggerId={triggerId}
      dismissDisabled={busy}
      footer={<>
        <button type="button" className="button button-secondary" onClick={onClose} disabled={busy}>Cancelar</button>
        <button type="submit" form={formId} className="button button-primary" disabled={busy || name.trim().length < 1 || !model.trim()}>
          {submitting ? <><span className="button-spinner" aria-hidden="true" />Salvando…</> : <><Icon name="check" size={15} aria-hidden="true" />Salvar agente</>}
        </button>
      </>}
    >
      <form id={formId} className="team-modal-form" onSubmit={(event) => { void handleSubmit(event); }}>
        {/* Mesmo vocabulário/contrato de TeamPage (.team-tabs/.team-tab +
           tab/tabpanel com setas) — substitui as pills .ai-form-tabs. */}
        <div className="team-tabs" role="tablist" aria-label="Dados do agente">
          {tabDefs.map((t) => (
            <button
              key={t.id}
              id={`${formId}-tab-${t.id}`}
              type="button"
              role="tab"
              className="team-tab"
              aria-selected={tab === t.id}
              aria-controls={`${formId}-panel-${t.id}`}
              tabIndex={tab === t.id ? 0 : -1}
              onClick={() => setTab(t.id)}
              onKeyDown={handleTabKeyDown}
            >{t.label}</button>
          ))}
        </div>

        <div id={`${formId}-panel-geral`} role="tabpanel" aria-labelledby={`${formId}-tab-geral`} hidden={tab !== 'geral'}>
          {tab === 'geral' && (
            <>
              <div className="field">
                <label className="field-label" htmlFor={`${formId}-name`}>Nome</label>
                <input id={`${formId}-name`} className="text-input" value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} disabled={busy} autoComplete="off" placeholder="Ex.: Atendimento" />
              </div>
              <div className="field">
                <label className="field-label" htmlFor={`${formId}-model`}>Modelo</label>
                <select
                  id={`${formId}-model`}
                  className="text-input ai-model-select"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  disabled={busy}
                >
                  <AiModelOptions current={model} />
                </select>
                <div className="ai-model-capabilities" aria-live="polite">
                  {capabilities.map((capability) => (
                    <span key={capability} className={`ai-cap-badge ai-cap-${capability}`}>
                      {aiModelCapabilityLabels[capability]}
                    </span>
                  ))}
                </div>
                <span className="field-hint">
                  Capacidades do modelo selecionado. O provedor precisa estar habilitado na governança de IA.
                </span>
              </div>
              <div className="field">
                <label className="field-label" htmlFor={`${formId}-fallback`}>Modelo de fallback (opcional)</label>
                <select
                  id={`${formId}-fallback`}
                  className="text-input ai-model-select"
                  value={fallbackModel}
                  onChange={(e) => setFallbackModel(e.target.value)}
                  disabled={busy}
                >
                  <option value="">Nenhum — usar fallback global da plataforma</option>
                  <AiModelOptions current={fallbackModel} />
                </select>
                {fallbackCapabilities.length > 0 && (
                  <div className="ai-model-capabilities" aria-live="polite">
                    {fallbackCapabilities.map((capability) => (
                      <span key={capability} className={`ai-cap-badge ai-cap-${capability}`}>
                        {aiModelCapabilityLabels[capability]}
                      </span>
                    ))}
                  </div>
                )}
                <span className="field-hint">
                  Usado quando o modelo principal fica sem resposta ou esgota tentativas. Se vazio, vale o fallback global.
                </span>
              </div>
              {/* Só na edição: na criação o POST ignora `enabled` — linha morta.
                  Linha inteira clicável (padrão .team-scope-option). */}
              {agentId && (
                <label className="team-scope-option" htmlFor={`${formId}-enabled`}>
                  <input id={`${formId}-enabled`} type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} disabled={busy} />
                  <span><strong>Habilitado</strong><small>Agente desabilitado não responde às conversas.</small></span>
                </label>
              )}
            </>
          )}
        </div>

        <div id={`${formId}-panel-avancado`} role="tabpanel" aria-labelledby={`${formId}-tab-avancado`} hidden={tab !== 'avancado'}>
          {tab === 'avancado' && (
            <div className="field">
              <label className="field-label" htmlFor={`${formId}-instructions`}>Instruções (system prompt)</label>
              <textarea id={`${formId}-instructions`} className="text-input" rows={8} value={instructions} onChange={(e) => setInstructions(e.target.value)} maxLength={20000} disabled={busy} placeholder="Tom, limites e o que fazer em caso de dúvida…" />
            </div>
          )}
        </div>

        {error && <p className="inline-error" role="alert">{error}</p>}

        <div className="field">
          <span className="field-label" id={`${formId}-kb-label`}>Base de conhecimento</span>
          <div className="ai-agent-kb">
            {hasKnowledge ? (
              <p className="plain-note">Atual: <strong>{kbFileName ?? 'arquivo'}</strong></p>
            ) : (
              <p className="plain-note" role="note">Sem base de conhecimento — recomendado: a IA responde melhor com suas informações, preços e regras. Você pode salvar e enviar depois.</p>
            )}
            <input
              ref={fileRef}
              type="file"
              className="sr-only"
              id={`${formId}-kb-file`}
              accept=".pdf,.docx,.txt,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
              disabled={busy || !agentId}
              aria-label="Arquivo da base de conhecimento"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleUpload(f); }}
            />
            <div>
              <label htmlFor={`${formId}-kb-file`} className={`button button-secondary button-compact${busy || !agentId ? ' ai-kb-upload-disabled' : ''}`} aria-disabled={busy || !agentId || undefined}>
                <Icon name="paperclip" size={14} aria-hidden="true" /> Enviar arquivo
              </label>
            </div>
            <span className="field-hint">PDF, DOCX ou TXT, até 15 MB.{!agentId ? ' Salve o agente antes de enviar a base.' : ''}</span>
            {kbError && <p className="inline-error" role="alert">{kbError}</p>}
            {kbSuccess && <p className="form-success" role="status">{kbSuccess}</p>}
            {hasKnowledge && (
              <div>
                <button type="button" className="button button-secondary button-compact" onClick={() => void handleRemoveKb()} disabled={busy}>
                  <Icon name="trash" size={14} /> Remover base
                </button>
              </div>
            )}
            {kbBusy && <p className="plain-note" role="status">Enviando…</p>}
          </div>
        </div>
      </form>
    </Sheet>
  );
}
