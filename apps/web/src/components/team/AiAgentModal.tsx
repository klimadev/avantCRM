import { useId, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import type { AiAgentDto, AiKnowledgeUploadResultDto } from '@avantcrm/contracts';
import { apiRequest, errorMessage } from '../../lib/api';
import { Icon } from '../Icon';
import { Sheet } from '../Sheet';

/** Único modelo disponível por enquanto (OmniRoute local). */
const AI_MODELS = ['cinf/muse-ember-1.1'] as const;
const DEFAULT_AI_MODEL = AI_MODELS[0];

/**
 * Criar/editar agente de IA (Sheet md, padrão TeamModals).
 * KB: POST/DELETE /api/ai/agents/:id/knowledge (multipart, ≤15MB) — após
 * upload/remoção o pai recarrega para refletir kbFileName/hasKnowledge.
 */
export function AiAgentModal({
  agent,
  onClose,
  onSaved,
  triggerId,
}: {
  agent: AiAgentDto | null;
  onClose: () => void;
  onSaved: (agent: AiAgentDto) => void;
  /** Id do botão que abriu o modal — foco retorna a ele ao fechar (Sheet). */
  triggerId?: string;
}) {
  const formId = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<'geral' | 'avancado'>('geral');
  const [name, setName] = useState(agent?.name ?? '');
  const [model, setModel] = useState(agent?.model ?? DEFAULT_AI_MODEL);
  const [enabled, setEnabled] = useState(agent?.enabled ?? true);
  const [instructions, setInstructions] = useState(agent?.instructions ?? '');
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
    setSubmitting(true);
    setError(null);
    try {
      const body = { name: name.trim(), model: model.trim(), instructions: instructions.trim(), enabled };
      const saved = agentId
        ? await apiRequest<AiAgentDto>(`/api/ai/agents/${encodeURIComponent(agentId)}`, { method: 'PATCH', body })
        : await apiRequest<AiAgentDto>('/api/ai/agents', { method: 'POST', body: { name: body.name, model: body.model, instructions: body.instructions } });
      setAgentId(saved.id);
      setKbFileName(saved.kbFileName);
      setHasKnowledge(saved.hasKnowledge);
      onSaved(saved);
      if (!agent) onClose();
    } catch (reason) {
      setError(errorMessage(reason));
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
        <Button variant="outline" type="button" onClick={onClose} disabled={busy}>Cancelar</Button>
        <Button type="submit" form={formId} disabled={busy || name.trim().length < 1 || model.trim().length < 1}>
          {submitting ? <><span className="size-3 rounded-full border-2 border-current border-r-transparent animate-spin" aria-hidden="true" />Salvando…</> : <><Icon name="check" size={15} aria-hidden="true" />Salvar agente</>}
        </Button>
      </>}
    >
      <form id={formId} className="grid gap-3" onSubmit={(event) => { void handleSubmit(event); }}>
        {/* Mesmo vocabulário/contrato de TeamPage (.team-tabs/.team-tab +
           tab/tabpanel com setas) — substitui as pills .ai-form-tabs. */}
        <div className="inline-flex items-start flex-wrap gap-[3px] min-w-0 max-w-full p-[3px] bg-subtle rounded-[9px]" role="tablist" aria-label="Dados do agente">
          {tabDefs.map((t) => (
            <button
              key={t.id}
              id={`${formId}-tab-${t.id}`}
              type="button"
              role="tab"
              className="inline-flex flex-shrink-0 items-center gap-[5px] min-h-[28px] px-[10px] py-[6px] text-ink-500 bg-transparent border-0 rounded-[7px] text-xs font-semibold whitespace-nowrap transition-colors hover:text-ink-950 focus-visible:text-ink-950 focus-visible:bg-subtle focus-visible:outline-none focus-visible:[box-shadow:inset_0_0_0_1px_var(--color-border-strong)]"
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
              <div className="grid gap-[5px] text-ink-700 text-[11px] font-semibold">
                <label className="text-ink-950 text-xs font-semibold" htmlFor={`${formId}-name`}>Nome</label>
                <input id={`${formId}-name`} className="text-input" value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} disabled={busy} autoComplete="off" placeholder="Ex.: Atendimento" />
              </div>
              <div className="grid gap-[5px] text-ink-700 text-[11px] font-semibold">
                <label className="text-ink-950 text-xs font-semibold" htmlFor={`${formId}-model`}>Modelo</label>
                <span className="relative inline-flex items-center w-full">
                  <select id={`${formId}-model`} value={model} onChange={(e) => setModel(e.target.value)} required disabled={busy}>
                    {AI_MODELS.map((m) => <option key={m} value={m}>{m}</option>)}
                    {!AI_MODELS.includes(model as (typeof AI_MODELS)[number]) && <option value={model}>{model}</option>}
                  </select>
                  <Icon name="chevron-down" size={14} aria-hidden="true" />
                </span>
                <span className="text-ink-500 text-xs font-normal leading-[1.45]">Por enquanto só este modelo está disponível (provedor local).</span>
              </div>
              {/* Só na edição: na criação o POST ignora `enabled` — linha morta.
                  Linha inteira clicável (padrão .team-scope-option). */}
              {agentId && (
                <label className="flex items-start gap-[7px] p-[9px] bg-card border border-border rounded-md cursor-pointer hover:bg-orange-100 hover:border-orange-200" htmlFor={`${formId}-enabled`}>
                  <input id={`${formId}-enabled`} type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} disabled={busy} />
                  <span><strong>Habilitado</strong><small>Agente desabilitado não responde às conversas.</small></span>
                </label>
              )}
            </>
          )}
        </div>

        <div id={`${formId}-panel-avancado`} role="tabpanel" aria-labelledby={`${formId}-tab-avancado`} hidden={tab !== 'avancado'}>
          {tab === 'avancado' && (
            <div className="grid gap-[5px] text-ink-700 text-[11px] font-semibold">
              <label className="text-ink-950 text-xs font-semibold" htmlFor={`${formId}-instructions`}>Instruções (system prompt)</label>
              <textarea id={`${formId}-instructions`} className="text-input" rows={8} value={instructions} onChange={(e) => setInstructions(e.target.value)} maxLength={20000} disabled={busy} placeholder="Tom, limites e o que fazer em caso de dúvida…" />
            </div>
          )}
        </div>

        {error && <p className="flex items-start gap-[7px] px-2.5 py-2 rounded-md border border-orange-200 bg-orange-100 text-orange-700 text-xs" role="alert">{error}</p>}

        <div className="grid gap-[5px] text-ink-700 text-[11px] font-semibold">
          <span className="text-ink-950 text-xs font-semibold" id={`${formId}-kb-label`}>Base de conhecimento</span>
          <div className="flex flex-col gap-2 p-3 border border-dashed border-border rounded-lg">
            {hasKnowledge ? (
              <p className="text-ink-500 text-[13px]">Atual: <strong>{kbFileName ?? 'arquivo'}</strong></p>
            ) : (
              <p className="text-ink-500 text-[13px]" role="note">Sem base de conhecimento — recomendado: a IA responde melhor com suas informações, preços e regras. Você pode salvar e enviar depois.</p>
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
              <label htmlFor={`${formId}-kb-file`} className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium bg-secondary text-secondary-foreground rounded-md hover:bg-secondary/80 ${busy || !agentId ? 'opacity-50 cursor-not-allowed' : ''}`} aria-disabled={busy || !agentId || undefined}>
                <Icon name="paperclip" size={14} aria-hidden="true" /> Enviar arquivo
              </label>
            </div>
            <span className="text-ink-500 text-[11px] font-normal leading-[1.45]">PDF, DOCX ou TXT, até 15 MB.{!agentId ? ' Salve o agente antes de enviar a base.' : ''}</span>
            {kbError && <p className="flex items-start gap-[7px] px-2.5 py-2 rounded-md border border-orange-200 bg-orange-100 text-orange-700 text-xs" role="alert">{kbError}</p>}
            {kbSuccess && <p className="text-success text-xs font-medium" role="status">{kbSuccess}</p>}
            {hasKnowledge && (
              <div>
                <Button variant="outline" size="sm" type="button" onClick={() => void handleRemoveKb()} disabled={busy}>
                  <Icon name="trash" size={14} /> Remover base
                </Button>
              </div>
            )}
            {kbBusy && <p className="text-ink-500 text-[13px]" role="status">Enviando…</p>}
          </div>
        </div>
      </form>
    </Sheet>
  );
}
