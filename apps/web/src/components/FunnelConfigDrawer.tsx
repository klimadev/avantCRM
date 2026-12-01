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
import { Drawer, EmptyState, ErrorState, LoadingSkeleton } from './Ui';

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

export function FunnelConfigDrawer({ initialFunnelId, onClose, onChanged }: FunnelConfigDrawerProps) {
  const [funnels, setFunnels] = useState<FunnelConfigDto[]>([]);
  const [catalog, setCatalog] = useState<ChecklistCatalogDto[]>([]);
  const [selectedFunnelId, setSelectedFunnelId] = useState(initialFunnelId);
  const [selectedStageId, setSelectedStageId] = useState('');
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
      { name: formText(data, 'name').trim(), dot: formText(data, 'dot') || '#FA541C' },
      'Funil criado com sucesso.',
      (created) => { setSelectedFunnelId(created.id); setSelectedStageId(''); },
    );
    if (saved) form.reset();
  }
  async function createDefaultFunnel() {
    setBusy('funnel:default');
    setMutationError(null);
    setSuccess(null);
    let created: FunnelDto;
    try {
      created = await apiRequest<FunnelDto>('/api/funnels', { method: 'POST', body: { name: 'Funil padrão', dot: '#FA541C' } });
    } catch (reason) {
      setMutationError(errorMessage(reason));
      setBusy(null);
      return;
    }
    setSelectedFunnelId(created.id);
    setSelectedStageId('');
    const stages = ['Prospecção', 'Diagnóstico', 'Proposta Enviada', 'Fechamento'];
    try {
      for (let index = 0; index < stages.length; index++) {
        await apiRequest<StageDto>(`/api/funnels/${encodeURIComponent(created.id)}/stages`, {
          method: 'POST',
          body: { name: stages[index], position: index, reqs: [] },
        });
      }
    } catch (reason) {
      setMutationError(errorMessage(reason));
      setBusy(null);
      return;
    }
    onChanged();
    setSuccess('Funil padrão criado com as etapas Prospecção, Diagnóstico, Proposta Enviada e Fechamento.');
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
    const form = event.currentTarget;
    const data = new FormData(form);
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
    if (saved) form.reset();
  }

  return (
    <Drawer title="Configurar funis" eyebrow="Vendas" onClose={onClose} testId="funnel-config-drawer">
      <div className="funnel-config">
        <p className="funnel-config-intro">Organize os funis, a sequência das etapas e as condições obrigatórias para cada avanço.</p>
        {mutationError && <div className="form-error" role="alert"><Icon name="warning" size={17} /><span>{mutationError}</span></div>}
        {refreshError && <div className="form-error" role="alert"><Icon name="warning" size={17} /><span>{refreshError}</span></div>}
        {success && <div className="form-success" role="status"><Icon name="check" size={17} /><span>{success}</span></div>}
        {loading ? <LoadingSkeleton variant="page" /> : loadError ? (
          <ErrorState message={loadError} onRetry={() => setAttempt((current) => current + 1)} />
        ) : (
          <div className="funnel-config-layout">
            <aside className="funnel-config-funnels" aria-label="Funis cadastrados">
              <div className="funnel-config-heading"><h3>Funis</h3><span>{funnels.length}</span></div>
              {funnels.length ? <div className="funnel-config-list">{funnels.map((funnel) => (
                <button
                  type="button"
                  className={`funnel-config-funnel${funnel.id === selectedFunnelId ? ' selected' : ''}`}
                  key={funnel.id}
                  aria-pressed={funnel.id === selectedFunnelId}
                  disabled={busy !== null}
                  onClick={() => { setSelectedFunnelId(funnel.id); setSelectedStageId(''); setSuccess(null); setMutationError(null); setRefreshError(null); }}
                >
                  <span className="funnel-config-dot" style={{ backgroundColor: funnel.dot }} />
                  <span><strong>{funnel.name}</strong><small>{funnel.openDeals} {funnel.openDeals === 1 ? 'negócio aberto' : 'negócios abertos'}</small></span>
                </button>
              ))}</div> : <p className="section-empty">Nenhum funil cadastrado. Crie o primeiro para montar o processo comercial.</p>}
              <form className="funnel-config-form" ref={createFunnelRef} onSubmit={(event) => { void createFunnel(event); }}>
                <h4>Novo funil</h4>
                <label className="field"><span>Nome</span><input className="text-input" name="name" required minLength={2} maxLength={80} disabled={busy !== null} placeholder="Ex.: Expansão" /></label>
                <label className="field"><span>Cor</span><input className="funnel-color-input" type="color" name="dot" defaultValue="#FA541C" disabled={busy !== null} aria-label="Cor do novo funil" /></label>
                <button className="button button-primary button-compact" type="submit" disabled={busy !== null}><Icon name="plus" size={14} />{busy === 'funnel:create' ? 'Criando…' : 'Criar funil'}</button>
              </form>
              <button className="button button-secondary button-compact" type="button" disabled={busy !== null} onClick={() => { void createDefaultFunnel(); }}>
                <Icon name="funnel" size={14} /> {busy === 'funnel:default' ? 'Criando padrão…' : 'Criar funil padrão'}
              </button>
            </aside>

            <div className="funnel-config-main">
              {!selectedFunnel ? <EmptyState title="Selecione ou crie um funil" description="As etapas e condições do funil selecionado aparecerão aqui." action={<button className="button button-primary" type="button" onClick={() => { const form = createFunnelRef.current; if (form) { form.scrollIntoView({ behavior: 'smooth', block: 'start' }); const input = form.querySelector<HTMLInputElement>('.text-input'); input?.focus(); } }}><Icon name="plus" size={15} />Criar primeiro funil</button>} /> : (
                <>
                  <form className="funnel-config-rename" key={`${selectedFunnel.id}:${selectedFunnel.name}`} onSubmit={(event) => { void renameFunnel(event); }}>
                    <div><span className="funnel-config-dot" style={{ backgroundColor: selectedFunnel.dot }} /><label className="field"><span>Nome do funil selecionado</span><input className="text-input" name="name" defaultValue={selectedFunnel.name} required minLength={2} maxLength={80} disabled={busy !== null} /></label></div>
                    <button className="button button-secondary button-compact" type="submit" disabled={busy !== null}>{busy === `funnel:rename:${selectedFunnel.id}` ? <span className="button-spinner dark" /> : <Icon name="check" size={14} />}Salvar nome</button>
                  </form>

                  <div className="funnel-config-stages-layout">
                    <section className="funnel-stage-panel" aria-labelledby="funnel-stages-title">
                      <div className="funnel-config-heading"><h3 id="funnel-stages-title">Etapas</h3><span>{orderedStages.length}</span></div>
                      {orderedStages.length ? <div className="funnel-stage-list">{orderedStages.map((stage, index) => (
                        <div className={`funnel-stage-row${stage.id === selectedStage?.id ? ' selected' : ''}`} key={stage.id}>
                          <button type="button" className="funnel-stage-select" aria-pressed={stage.id === selectedStage?.id} disabled={busy !== null} onClick={() => setSelectedStageId(stage.id)}>
                            <strong>{index + 1}. {stage.name}</strong><small>{stage.reqs.length} {stage.reqs.length === 1 ? 'condição' : 'condições'}</small>
                          </button>
                          <div className="funnel-stage-actions">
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
                      ))}</div> : <p className="section-empty">Nenhuma etapa neste funil.</p>}
                      <form className="funnel-config-form" ref={createStageRef} onSubmit={(event) => { void createStage(event); }}>
                        <label className="field"><span>Nova etapa</span><input className="text-input" name="name" required minLength={2} maxLength={80} disabled={busy !== null} placeholder="Ex.: Negociação" /></label>
                        <button className="button button-secondary button-compact" type="submit" disabled={busy !== null}><Icon name="plus" size={14} />{busy === 'stage:create' ? 'Adicionando…' : 'Adicionar etapa'}</button>
                      </form>
                    </section>

                    <section className="funnel-guard-panel" aria-labelledby="funnel-guards-title">
                      {!selectedStage ? <EmptyState title="Crie uma etapa" description="Depois defina os requisitos necessários para entrar nela." action={<button className="button button-primary" type="button" onClick={() => { const form = createStageRef.current; if (form) { form.scrollIntoView({ behavior: 'smooth', block: 'start' }); const input = form.querySelector<HTMLInputElement>('.text-input'); input?.focus(); } }}><Icon name="plus" size={15} />Adicionar primeira etapa</button>} /> : (
                        <>
                          <form className="funnel-stage-rename" key={`${selectedStage.id}:${selectedStage.name}`} onSubmit={(event) => { void renameStage(event); }}>
                            <label className="field"><span id="funnel-guards-title">Condições para entrar em</span><input className="text-input" name="name" defaultValue={selectedStage.name} required minLength={2} maxLength={80} disabled={busy !== null} aria-label="Nome da etapa" /></label>
                            <button className="button button-quiet button-compact" type="submit" disabled={busy !== null}>{busy === `stage:rename:${selectedStage.id}` ? 'Salvando…' : 'Renomear'}</button>
                          </form>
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
                            }) : <p className="section-empty">Nenhuma condição no catálogo.</p>}
                          </div>
                        </>
                      )}
                      <form className="funnel-config-form funnel-catalog-form" onSubmit={(event) => { void createChecklistKey(event); }}>
                        <h4>Nova condição de checklist</h4>
                        <div>
                          <label className="field"><span>Descrição</span><input className="text-input" name="label" required minLength={3} maxLength={120} disabled={busy !== null} placeholder="Ex.: NDA assinado" /></label>
                          <label className="field"><span>Chave</span><input className="text-input" name="key" required minLength={3} maxLength={40} pattern="[a-z0-9_]{3,40}" disabled={busy !== null} placeholder="nda_assinado" aria-describedby="checklist-key-hint" /><small className="field-hint" id="checklist-key-hint">Use letras minúsculas, números e _.</small></label>
                        </div>
                        <button className="button button-secondary button-compact" type="submit" disabled={busy !== null}><Icon name="plus" size={14} />{busy === 'catalog:create' ? 'Criando…' : 'Criar condição'}</button>
                      </form>
                    </section>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </Drawer>
  );
}
