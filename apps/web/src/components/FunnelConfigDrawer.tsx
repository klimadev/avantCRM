import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type {
  ChecklistCatalogDto,
  FunnelConfigDto,
  FunnelDto,
  StageDto,
} from '@avantcrm/contracts';
import { apiRequest, errorMessage } from '../lib/api';
import { Icon } from './Icon';
import { EmptyState, ErrorState, LoadingSkeleton } from './Ui';
import { defaultFunnel } from '@avantcrm/contracts';
import { Sheet } from './Sheet';

interface FunnelConfigDrawerProps {
  initialFunnelId: string;
  onClose: () => void;
  onChanged: () => void;
}

type MutationMethod = 'POST' | 'PATCH';

function formText(data: FormData, key: string): string {
  const value = data.get(key);
  return typeof value === 'string' ? value : '';
}

function checklistKeyFromLabel(label: string): string {
  return label
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40)
    .replace(/_+$/g, '');
}

export function FunnelConfigDrawer({ initialFunnelId, onClose, onChanged }: FunnelConfigDrawerProps) {
  const [funnels, setFunnels] = useState<FunnelConfigDto[]>([]);
  const [defaultFunnelDraftId, setDefaultFunnelDraftId] = useState<string | null>(null);
  const defaultFunnelDraft = funnels.find((funnel) => funnel.id === defaultFunnelDraftId) ?? null;
  const [catalog, setCatalog] = useState<ChecklistCatalogDto[]>([]);
  const [selectedFunnelId, setSelectedFunnelId] = useState(initialFunnelId);
  const [selectedStageId, setSelectedStageId] = useState('');
  /* Variante B: troca de funil/etapa re-anima o painel da direita por key
     (.sheet-step-enter no styles.css; direção por posição no handler —
     reduced-motion global zera). */
  const [workspaceDir, setWorkspaceDir] = useState<'next' | 'back'>('next');
  const [checklistLabel, setChecklistLabel] = useState('');
  const [checklistKey, setChecklistKey] = useState('');
  const [checklistKeyEdited, setChecklistKeyEdited] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const createFunnelRef = useRef<HTMLFormElement>(null);
  const createStageRef = useRef<HTMLFormElement>(null);

  const loadFunnels = useCallback((signal?: AbortSignal) => {
    return apiRequest<FunnelConfigDto[]>('/api/funnels/config', { signal });
  }, []);

  const applyFunnels = useCallback((data: FunnelConfigDto[]) => {
    setFunnels(data);
    setSelectedFunnelId((current) => {
      if (data.some((funnel) => funnel.id === current)) return current;
      if (data.some((funnel) => funnel.id === initialFunnelId)) return initialFunnelId;
      return data[0]?.id ?? '';
    });
  }, [initialFunnelId]);

  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => {
      if (controller.signal.aborted) return;
      setLoading(true);
      setLoadError(null);
    });
    Promise.all([
      loadFunnels(controller.signal),
      apiRequest<ChecklistCatalogDto[]>('/api/checklist-catalog', { signal: controller.signal }),
    ]).then(([funnelData, catalogData]) => {
      applyFunnels(funnelData);
      setCatalog(catalogData);
    }).catch((reason: unknown) => {
      if (reason instanceof DOMException && reason.name === 'AbortError') return;
      setLoadError(errorMessage(reason));
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [attempt, loadFunnels, applyFunnels]);

  const selectedFunnel = funnels.find((funnel) => funnel.id === selectedFunnelId) ?? null;
  const orderedStages = useMemo(
    () => [...(selectedFunnel?.stages ?? [])].sort((a, b) => a.position - b.position),
    [selectedFunnel],
  );
  const selectedStage = orderedStages.find((stage) => stage.id === selectedStageId) ?? orderedStages[0] ?? null;

  async function runMutation<T>(
    key: string,
    path: string,
    method: MutationMethod,
    body: unknown,
    successMessage: string,
    onResponse?: (value: T) => void,
  ): Promise<boolean> {
    setBusy(key);
    setMutationError(null);
    setRefreshError(null);
    setSuccess(null);
    let result: T;
    try {
      result = await apiRequest<T>(path, { method, body });
    } catch (reason) {
      setMutationError(errorMessage(reason));
      setBusy(null);
      return false;
    }

    onResponse?.(result);
    onChanged();
    setSuccess(successMessage);
    try {
      applyFunnels(await loadFunnels());
    } catch (reason) {
      setRefreshError(`A alteração foi salva, mas a visualização não pôde ser atualizada. ${errorMessage(reason)}`);
    } finally {
      setBusy(null);
    }
    return true;
  }

  async function createFunnel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const saved = await runMutation<FunnelDto>(
      'funnel:create',
      '/api/funnels',
      'POST',
      { name: formText(data, 'name').trim(), dot: formText(data, 'dot') || defaultFunnel.color },
      'Funil criado com sucesso.',
      (created) => { setSelectedFunnelId(created.id); setSelectedStageId(''); },
    );
    if (saved) form.reset();
  }
  async function createDefaultFunnel() {
    setBusy('funnel:default');
    setMutationError(null);
    setSuccess(null);
    let created: FunnelConfigDto;
    try {
      if (defaultFunnelDraft) {
        created = defaultFunnelDraft;
      } else {
        const funnel = await apiRequest<FunnelDto>('/api/funnels', { method: 'POST', body: { name: defaultFunnel.name, dot: defaultFunnel.color } });
        const draft: FunnelConfigDto = { ...funnel, stages: [], openDeals: 0 };
        created = draft;
        setDefaultFunnelDraftId(draft.id);
        setFunnels((current) => [...current, draft]);
      }
    } catch (reason) {
      setMutationError(errorMessage(reason));
      setBusy(null);
      return;
    }
    setSelectedFunnelId(created.id);
    setSelectedStageId('');
    const stages = defaultFunnel.stages;
    try {
      for (let index = created.stages.length; index < stages.length; index++) {
        const stage = await apiRequest<StageDto>(`/api/funnels/${encodeURIComponent(created.id)}/stages`, {
          method: 'POST',
          body: { name: stages[index], position: index, reqs: [] },
        });
        const updated: FunnelConfigDto = { ...created, stages: [...created.stages, { ...stage, reqs: [] }] };
        created = updated;
        setFunnels((current) => current.map((funnel) => funnel.id === updated.id ? updated : funnel));
      }
    } catch (reason) {
      setMutationError(errorMessage(reason));
      setBusy(null);
      return;
    }
    setDefaultFunnelDraftId(null);
    setSelectedFunnelId(created.id);
    setSelectedStageId([...created.stages].sort((a, b) => a.position - b.position)[0]?.id ?? '');
    onChanged();
    setSuccess(`Funil padrão criado com as etapas ${defaultFunnel.stages.join(', ')}.`);
    try {
      applyFunnels(await loadFunnels());
    } catch (reason) {
      setRefreshError(`O funil padrão foi criado, mas a lista não pôde ser atualizada. ${errorMessage(reason)}`);
    } finally {
      setBusy(null);
    }
  }

  async function renameFunnel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedFunnel) return;
    const data = new FormData(event.currentTarget);
    await runMutation(
      `funnel:rename:${selectedFunnel.id}`,
      `/api/funnels/${encodeURIComponent(selectedFunnel.id)}`,
      'PATCH',
      { name: formText(data, 'name').trim() },
      'Nome do funil atualizado.',
    );
  }

  async function createStage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedFunnel) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const saved = await runMutation<StageDto>(
      'stage:create',
      `/api/funnels/${encodeURIComponent(selectedFunnel.id)}/stages`,
      'POST',
      { name: formText(data, 'name').trim(), position: orderedStages.length, reqs: [] },
      'Etapa adicionada ao funil.',
      (created) => setSelectedStageId(created.id),
    );
    if (saved) form.reset();
  }

  async function renameStage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedStage) return;
    const data = new FormData(event.currentTarget);
    await runMutation(
      `stage:rename:${selectedStage.id}`,
      `/api/stages/${encodeURIComponent(selectedStage.id)}`,
      'PATCH',
      { name: formText(data, 'name').trim() },
      'Nome da etapa atualizado.',
    );
  }

  async function createChecklistKey(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const saved = await runMutation<ChecklistCatalogDto>(
      'catalog:create',
      '/api/checklist-catalog',
      'POST',
      {
        key: formText(data, 'key').trim(),
        label: formText(data, 'label').trim(),
      },
      'Nova condição adicionada ao catálogo.',
      (created) => setCatalog((current) => [...current, created].sort((a, b) => a.position - b.position)),
    );
    if (saved) {
      setChecklistLabel('');
      setChecklistKey('');
      setChecklistKeyEdited(false);
    }
  }

  return (
    <Sheet open onClose={onClose} title="Configurar funis" subtitle="Vendas" testId="funnel-config-drawer" width="lg" dismissDisabled={busy !== null}>
      {/* Porte especial documentado (design-spec.md): editor de funis é superfície
          de trabalho a 1240px — única acima de lg (600px). Aqui só o teto de
          largura; âncora flush à direita vem do .sheet-panel-desktop (variante B). */}
      <span className="funnel-config-workbench" aria-hidden="true" />
      <div className="funnel-config">
        <p className="funnel-config-intro">Desenhe o processo comercial em três passos: escolha um funil, organize suas etapas e defina o que é obrigatório para cada avanço.</p>
        {mutationError && <div className="form-error" role="alert"><Icon name="warning" size={17} /><span>{mutationError}</span></div>}
        {refreshError && <div className="form-error" role="alert"><Icon name="warning" size={17} /><span>{refreshError}</span></div>}
        {success && <div className="form-success" role="status"><Icon name="check" size={17} /><span>{success}</span></div>}
        {loading ? <LoadingSkeleton variant="page" /> : loadError ? (
          <ErrorState message={loadError} onRetry={() => setAttempt((current) => current + 1)} />
        ) : (
          <div className="funnel-config-layout">
            <aside className="funnel-config-funnels" aria-labelledby="funnel-list-title">
              <div className="funnel-config-heading">
                <div><h3 id="funnel-list-title">Funis</h3><p>Selecione o processo que deseja editar.</p></div>
                <span className="funnel-config-count">{funnels.length}</span>
              </div>
              {funnels.length ? <div className="funnel-config-list">{funnels.map((funnel) => {
                const selected = funnel.id === selectedFunnelId;
                return (
                  <button
                    type="button"
                    className={`funnel-config-funnel${selected ? ' selected' : ''}`}
                    key={funnel.id}
                    aria-pressed={selected}
                    disabled={busy !== null}
                    onClick={() => { setWorkspaceDir('next'); setSelectedFunnelId(funnel.id); setSelectedStageId(''); setSuccess(null); setMutationError(null); setRefreshError(null); }}
                  >
                    <span className="funnel-config-dot" style={{ backgroundColor: funnel.dot }} aria-hidden="true" />
                    <span className="funnel-config-funnel-copy"><strong title={funnel.name}>{funnel.name}</strong><small>{funnel.openDeals} {funnel.openDeals === 1 ? 'negócio aberto' : 'negócios abertos'}</small></span>
                    {selected && <span className="funnel-config-current"><Icon name="check" size={12} />Atual</span>}
                  </button>
                );
              })}</div> : <p className="section-empty">Nenhum funil cadastrado. Crie o primeiro para montar o processo comercial.</p>}
              <details className="funnel-config-create">
                <summary><span className="funnel-config-create-icon"><Icon name="plus" size={15} /></span><span><strong>Novo funil</strong><small>Comece com nome e cor</small></span><Icon name="chevron-down" className="funnel-config-details-icon" size={15} /></summary>
                <form className="funnel-config-form funnel-config-create-form" ref={createFunnelRef} onSubmit={(event) => { void createFunnel(event); }}>
                  <label className="field"><span>Nome do funil</span><input className="text-input" name="name" required minLength={2} maxLength={80} disabled={busy !== null} placeholder="Ex.: Expansão" /></label>
                  <label className="field funnel-config-color-field"><span>Cor de identificação</span><input className="funnel-color-input" type="color" name="dot" defaultValue={defaultFunnel.color} disabled={busy !== null} /></label>
                  <button className="button button-primary button-compact" type="submit" disabled={busy !== null}><Icon name="plus" size={14} />{busy === 'funnel:create' ? 'Criando…' : 'Criar funil'}</button>
                </form>
              </details>
              <button className="button button-secondary button-compact funnel-config-default" type="button" disabled={busy !== null} onClick={() => { void createDefaultFunnel(); }}>
                <Icon name="funnel" size={14} /> {busy === 'funnel:default' ? 'Criando padrão…' : defaultFunnelDraft ? 'Continuar criando funil padrão' : 'Criar funil padrão'}
              </button>
            </aside>

            <div className="funnel-config-main">
              {!selectedFunnel ? <EmptyState className="funnel-config-empty-main" title="Selecione ou crie um funil" description="As etapas e condições do funil selecionado aparecerão aqui." action={<button className="button button-primary" type="button" onClick={() => { const form = createFunnelRef.current; if (form) { const details = form.closest('details'); if (details) details.open = true; form.scrollIntoView({ block: 'start' }); form.querySelector<HTMLInputElement>('.text-input')?.focus(); } }}><Icon name="plus" size={15} />Criar primeiro funil</button>} /> : (
                <>
                  <form className="funnel-config-rename" key={`${selectedFunnel.id}:${selectedFunnel.name}`} onSubmit={(event) => { void renameFunnel(event); }}>
                    <div className="funnel-config-rename-field"><span className="funnel-config-dot" style={{ backgroundColor: selectedFunnel.dot }} aria-hidden="true" /><label className="field"><span>Funil em edição</span><input className="text-input" name="name" defaultValue={selectedFunnel.name} required minLength={2} maxLength={80} disabled={busy !== null} /></label></div>
                    <button className="button button-secondary button-compact" type="submit" disabled={busy !== null}>{busy === `funnel:rename:${selectedFunnel.id}` ? <span className="button-spinner dark" /> : <Icon name="check" size={14} />}Salvar nome</button>
                  </form>

                  <div className="funnel-config-stages-layout">
                    <section className="funnel-stage-panel" aria-labelledby="funnel-stages-title">
                      <div className="funnel-config-heading">
                        <div><h3 id="funnel-stages-title">Etapas do funil</h3><p>A ordem abaixo define o caminho do negócio.</p></div>
                        <span className="funnel-config-count">{orderedStages.length}</span>
                      </div>
                      {orderedStages.length ? <div className="funnel-stage-list">{orderedStages.map((stage, index) => {
                        const selected = stage.id === selectedStage?.id;
                        return (
                          <div className={`funnel-stage-row${selected ? ' selected' : ''}`} key={stage.id}>
                            <button type="button" className="funnel-stage-select" aria-pressed={selected} disabled={busy !== null} onClick={() => { const prevIndex = orderedStages.findIndex((s) => s.id === selectedStage?.id); setWorkspaceDir(index >= prevIndex ? 'next' : 'back'); setSelectedStageId(stage.id); }}>
                              <span className="funnel-stage-position">{index + 1}</span>
                              <span className="funnel-stage-copy"><strong title={stage.name}>{stage.name}</strong><small>Posição {index + 1} · {stage.reqs.length} {stage.reqs.length === 1 ? 'condição' : 'condições'}</small></span>
                              {selected && <span className="funnel-stage-current"><Icon name="check" size={12} />Editando</span>}
                            </button>
                            <div className="funnel-stage-actions" role="group" aria-label={`Reordenar ${stage.name}`}>
                              <button type="button" className="icon-button" aria-label={`Mover ${stage.name} para cima`} title="Mover para cima" disabled={busy !== null || index === 0} onClick={() => {
                                const target = orderedStages[index - 1];
                                if (target) void runMutation(`stage:move:${stage.id}`, `/api/stages/${encodeURIComponent(stage.id)}`, 'PATCH', { position: target.position }, 'Ordem das etapas atualizada.');
                              }}><Icon name="chevron-down" className="icon-up" size={15} /></button>
                              <button type="button" className="icon-button" aria-label={`Mover ${stage.name} para baixo`} title="Mover para baixo" disabled={busy !== null || index === orderedStages.length - 1} onClick={() => {
                                const target = orderedStages[index + 1];
                                if (target) void runMutation(`stage:move:${stage.id}`, `/api/stages/${encodeURIComponent(stage.id)}`, 'PATCH', { position: target.position }, 'Ordem das etapas atualizada.');
                              }}><Icon name="chevron-down" size={15} /></button>
                            </div>
                          </div>
                        );
                      })}</div> : <p className="section-empty">Nenhuma etapa neste funil. Adicione a primeira para começar o fluxo.</p>}
                      <form className="funnel-config-form funnel-stage-create" ref={createStageRef} onSubmit={(event) => { void createStage(event); }}>
                        <div><h4>Nova etapa</h4><p>Será adicionada na posição {orderedStages.length + 1}, ao final do funil.</p></div>
                        <label className="field"><span>Nome da etapa</span><input className="text-input" name="name" required minLength={2} maxLength={80} disabled={busy !== null} placeholder="Ex.: Negociação" /></label>
                        <button className="button button-secondary button-compact" type="submit" disabled={busy !== null}><Icon name="plus" size={14} />{busy === 'stage:create' ? 'Adicionando…' : 'Adicionar etapa'}</button>
                      </form>
                    </section>

                    <section key={`${selectedFunnel?.id ?? ''}:${selectedStage?.id ?? ''}`} className={`funnel-guard-panel sheet-step-enter${workspaceDir === 'back' ? ' sheet-step-enter--back' : ''}`} aria-label="Regras de avanço da etapa">
                      {!selectedStage ? <EmptyState title="Crie uma etapa" description="Depois defina os requisitos necessários para entrar nela." action={<button className="button button-primary" type="button" onClick={() => { const form = createStageRef.current; if (form) { form.scrollIntoView({ block: 'start' }); form.querySelector<HTMLInputElement>('.text-input')?.focus(); } }}><Icon name="plus" size={15} />Adicionar primeira etapa</button>} /> : (
                        <>
                          <div className="funnel-guard-heading">
                            <h3 id="funnel-guards-title">Regras de avanço para: <span>{selectedStage.name}</span></h3>
                            <p>Adicione itens obrigatórios que o vendedor precisa concluir antes de mover o negócio para cá.</p>
                          </div>
                          <form className="funnel-stage-rename" key={`${selectedStage.id}:${selectedStage.name}`} onSubmit={(event) => { void renameStage(event); }}>
                            <label className="field"><span>Nome da etapa</span><input className="text-input" name="name" defaultValue={selectedStage.name} required minLength={2} maxLength={80} disabled={busy !== null} /></label>
                            <button className="button button-quiet button-compact" type="submit" disabled={busy !== null}>{busy === `stage:rename:${selectedStage.id}` ? 'Salvando…' : 'Salvar nome'}</button>
                          </form>
                          <div className="funnel-guard-requirements">
                            <div className="funnel-config-heading">
                              <div><h4>Condições de entrada</h4><p>Marque as condições exigidas nesta etapa.</p></div>
                              <span className="funnel-config-count">{selectedStage.reqs.length}/{catalog.length}</span>
                            </div>
                            <div className="funnel-guard-list">
                              {catalog.length ? catalog.map((item) => {
                                const checked = selectedStage.reqs.some((requirement) => requirement.key === item.key);
                                return <label className={`funnel-guard-item${checked ? ' selected' : ''}`} key={item.key}>
                                  <span><strong>{item.label}</strong><small>{item.key}</small></span>
                                  <input type="checkbox" checked={checked} disabled={busy !== null} onChange={(event) => {
                                    const reqs = event.target.checked
                                      ? [...selectedStage.reqs.map((requirement) => requirement.key), item.key]
                                      : selectedStage.reqs.filter((requirement) => requirement.key !== item.key).map((requirement) => requirement.key);
                                    void runMutation(`stage:reqs:${selectedStage.id}`, `/api/stages/${encodeURIComponent(selectedStage.id)}`, 'PATCH', { reqs }, 'Condições da etapa atualizadas.');
                                  }} />
                                </label>;
                              }) : <p className="section-empty">Nenhuma condição no catálogo. Crie a primeira abaixo.</p>}
                            </div>
                          </div>
                        </>
                      )}
                      <form className="funnel-config-form funnel-catalog-form" onSubmit={(event) => { void createChecklistKey(event); }}>
                        <div><h4>Nova condição do catálogo</h4><p>Crie um item reutilizável. Depois, marque-o nas etapas em que ele for obrigatório.</p></div>
                        <div className="funnel-catalog-fields">
                          <label className="field"><span>Descrição</span><input className="text-input" name="label" required minLength={3} maxLength={120} disabled={busy !== null} placeholder="Ex.: NDA assinado" value={checklistLabel} onChange={(event) => { const label = event.target.value; setChecklistLabel(label); if (!checklistKeyEdited) setChecklistKey(checklistKeyFromLabel(label)); }} /></label>
                          <label className="field"><span>Chave</span><input className="text-input funnel-key-input" name="key" required minLength={3} maxLength={40} pattern="[a-z0-9_]{3,40}" title="Use de 3 a 40 letras minúsculas, números ou sublinhados." disabled={busy !== null} placeholder="nda_assinado" aria-describedby="checklist-key-hint" value={checklistKey} onChange={(event) => { setChecklistKey(event.target.value); setChecklistKeyEdited(true); }} /><small className="field-hint" id="checklist-key-hint">{checklistKey ? <span className="funnel-key-preview">Prévia: <code>{checklistKey}</code></span> : 'Gerada da descrição; edite se necessário.'} Use 3 a 40 letras minúsculas, números ou _.</small></label>
                        </div>
                        <div className="funnel-catalog-actions">
                          {checklistKeyEdited && <button className="button button-quiet button-compact" type="button" disabled={busy !== null} onClick={() => { setChecklistKeyEdited(false); setChecklistKey(checklistKeyFromLabel(checklistLabel)); }}><Icon name="refresh" size={14} />Gerar pela descrição</button>}
                          <button className="button button-secondary button-compact" type="submit" disabled={busy !== null}><Icon name="plus" size={14} />{busy === 'catalog:create' ? 'Criando…' : 'Criar condição'}</button>
                        </div>
                      </form>
                    </section>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </Sheet>
  );
}
