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
import { Sheet } from './Sheet';
import { Button } from './ui/button';
import { Label } from './ui/label';
import { Input } from './ui/input';
import { Badge } from './ui/badge';
import { Checkbox } from './ui/checkbox';
import { ScrollArea } from './ui/scroll-area';
import { cn } from '../lib/utils';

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

function FormField({ label, hint, error, children }: { label: string; hint?: React.ReactNode; error?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-semibold text-ink-950">{label}</Label>
      {children}
      {hint && <p className="text-[11px] text-ink-500 leading-[1.45]">{hint}</p>}
      {error && <p className="text-[11px] text-destructive" role="alert">{error}</p>}
    </div>
  );
}

export function FunnelConfigDrawer({ initialFunnelId, onClose, onChanged }: FunnelConfigDrawerProps) {
  const [funnels, setFunnels] = useState<FunnelConfigDto[]>([]);
  const [defaultFunnelDraftId, setDefaultFunnelDraftId] = useState<string | null>(null);
  const defaultFunnelDraft = funnels.find((funnel) => funnel.id === defaultFunnelDraftId) ?? null;
  const [catalog, setCatalog] = useState<ChecklistCatalogDto[]>([]);
  const [selectedFunnelId, setSelectedFunnelId] = useState(initialFunnelId);
  const [selectedStageId, setSelectedStageId] = useState('');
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
      { name: formText(data, 'name').trim(), dot: formText(data, 'dot') || '#FF6A2B' },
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
        const funnel = await apiRequest<FunnelDto>('/api/funnels', { method: 'POST', body: { name: 'Funil padrão', dot: '#FF6A2B' } });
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
    const stages = ['Prospecção', 'Diagnóstico', 'Proposta Enviada', 'Fechamento'];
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
      <div className="flex h-full flex-col gap-4">
        <p className="text-sm text-ink-500">Desenhe o processo comercial em três passos: escolha um funil, organize suas etapas e defina o que é obrigatório para cada avanço.</p>
        {mutationError && (
          <div className="flex items-center gap-2 rounded-md bg-red-50 border border-red-200 p-3 text-red-700 text-sm" role="alert">
            <Icon name="warning" size={17} />
            <span>{mutationError}</span>
          </div>
        )}
        {refreshError && (
          <div className="flex items-center gap-2 rounded-md bg-red-50 border border-red-200 p-3 text-red-700 text-sm" role="alert">
            <Icon name="warning" size={17} />
            <span>{refreshError}</span>
          </div>
        )}
        {success && (
          <div className="flex items-center gap-2 rounded-md bg-success/10 border border-success/20 p-3 text-success text-sm" role="status">
            <Icon name="check" size={17} />
            <span>{success}</span>
          </div>
        )}
        {loading ? (
          <LoadingSkeleton variant="page" />
        ) : loadError ? (
          <ErrorState message={loadError} onRetry={() => setAttempt((current) => current + 1)} />
        ) : (
          <div className="flex-1 flex flex-col sm:flex-row gap-4 overflow-hidden">
            <aside className="w-full sm:w-72 flex-shrink-0 flex flex-col gap-4 border-r border-border pr-4" aria-labelledby="funnel-list-title">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 id="funnel-list-title" className="text-sm font-semibold text-ink-950">Funis</h3>
                  <p className="text-[11px] text-ink-500 mt-0.5">Selecione o processo que deseja editar.</p>
                </div>
                <Badge variant="secondary" className="text-[11px]">{funnels.length}</Badge>
              </div>
              {funnels.length ? (
                <ScrollArea className="flex-1 -mr-2 pr-2">
                  <div className="flex flex-col gap-2" role="listbox" aria-label="Lista de funis">
                    {funnels.map((funnel) => {
                      const selected = funnel.id === selectedFunnelId;
                      return (
                        <button
                          type="button"
                          role="option"
                          aria-selected={selected}
                          aria-current={selected ? 'true' : undefined}
                          disabled={busy !== null}
                          onClick={() => { setWorkspaceDir('next'); setSelectedFunnelId(funnel.id); setSelectedStageId(''); setSuccess(null); setMutationError(null); setRefreshError(null); }}
                          className={cn(
                            'flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition-colors',
                            'hover:bg-accent focus:outline-none focus:ring-2 focus:ring-ring',
                            selected ? 'bg-accent text-accent-foreground' : 'text-ink-700 hover:bg-accent/50',
                            busy !== null && 'opacity-50 cursor-not-allowed'
                          )}
                          key={funnel.id}
                        >
                          <span
                            className="flex-shrink-0 w-3 h-3 rounded-full"
                            style={{ backgroundColor: funnel.dot }}
                            aria-hidden="true"
                          />
                          <div className="flex-1 min-w-0">
                            <strong className="truncate block" title={funnel.name}>{funnel.name}</strong>
                            <small className="text-[11px] opacity-70">
                              {funnel.openDeals} {funnel.openDeals === 1 ? 'negócio aberto' : 'negócios abertos'}
                            </small>
                          </div>
                          {selected && (
                            <Badge variant="outline" className="text-[10px] px-2 py-0.5">
                              <Icon name="check" size={10} className="mr-1" /> Atual
                            </Badge>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </ScrollArea>
              ) : (
                <p className="text-center text-ink-500 text-sm py-8">Nenhum funil cadastrado. Crie o primeiro para montar o processo comercial.</p>
              )}
              <details className="group">
                <summary className="flex items-center gap-2 px-3 py-2.5 text-sm font-medium text-ink-700 hover:text-ink-900 cursor-pointer list-none">
                  <span className="flex items-center justify-center w-6 h-6 rounded-lg bg-accent text-accent-foreground">
                    <Icon name="plus" size={15} />
                  </span>
                  <span className="flex-1">
                    <strong>Novo funil</strong>
                    <br />
                    <small className="text-[11px] text-ink-500">Comece com nome e cor</small>
                  </span>
                  <Icon name="chevron-down" size={15} className="text-ink-400 transition-transform group-open:rotate-180" />
                </summary>
                <form ref={createFunnelRef} onSubmit={(event) => { void createFunnel(event); }} className="space-y-3 p-3 border-t border-border mt-2">
                  <FormField label="Nome do funil">
                    <Input name="name" required minLength={2} maxLength={80} disabled={busy !== null} placeholder="Ex.: Expansão" />
                  </FormField>
                  <FormField label="Cor de identificação">
                    <input
                      type="color"
                      name="dot"
                      defaultValue="#FF6A2B"
                      disabled={busy !== null}
                      className="w-10 h-10 rounded-lg border border-border cursor-pointer hover:scale-105 transition-transform disabled:opacity-50"
                      aria-label="Cor do funil"
                    />
                  </FormField>
                  <Button size="sm" type="submit" disabled={busy !== null} className="w-full">
                    <Icon name="plus" size={14} className="mr-2" />
                    {busy === 'funnel:create' ? 'Criando…' : 'Criar funil'}
                  </Button>
                </form>
              </details>
              <Button
                variant="outline"
                size="sm"
                type="button"
                disabled={busy !== null}
                onClick={() => { void createDefaultFunnel(); }}
                className="w-full"
              >
                <Icon name="funnel" size={14} className="mr-2" />
                {busy === 'funnel:default' ? 'Criando padrão…' : defaultFunnelDraft ? 'Continuar criando funil padrão' : 'Criar funil padrão'}
              </Button>
            </aside>

            <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
              {!selectedFunnel ? (
                <EmptyState
                  className="flex-1"
                  title="Selecione ou crie um funil"
                  description="As etapas e condições do funil selecionado aparecerão aqui."
                  action={
                    <Button
                      type="button"
                      onClick={() => {
                        const form = createFunnelRef.current;
                        if (form) {
                          const details = form.closest('details');
                          if (details) details.open = true;
                          form.scrollIntoView({ block: 'start' });
                          form.querySelector<HTMLInputElement>('input[name="name"]')?.focus();
                        }
                      }}
                    >
                      <Icon name="plus" size={15} className="mr-2" />
                      Criar primeiro funil
                    </Button>
                  }
                />
              ) : (
                <>
                  <form onSubmit={(event) => { void renameFunnel(event); }} className="flex items-center gap-3 p-3 border-b border-border" key={`${selectedFunnel.id}:${selectedFunnel.name}`}>
                    <div className="flex items-center gap-3">
                      <span
                        className="flex-shrink-0 w-3 h-3 rounded-full"
                        style={{ backgroundColor: selectedFunnel.dot }}
                        aria-hidden="true"
                      />
                      <FormField label="Funil em edição">
                        <Input
                          name="name"
                          defaultValue={selectedFunnel.name}
                          required
                          minLength={2}
                          maxLength={80}
                          disabled={busy !== null}
                        />
                      </FormField>
                    </div>
                    <Button variant="outline" size="sm" type="submit" disabled={busy !== null}>
                      {busy === `funnel:rename:${selectedFunnel.id}` ? (
                        <span className="flex items-center gap-1.5">
                          <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" /></svg>
                        </span>
                      ) : (
                        <>
                          <Icon name="check" size={14} className="mr-2" />
                          Salvar nome
                        </>
                      )}
                    </Button>
                  </form>

                  <div className="flex-1 flex flex-col sm:flex-row gap-4 overflow-hidden p-3">
                    <section className="flex-1 flex flex-col min-w-0" aria-labelledby="funnel-stages-title">
                      <div className="flex items-start justify-between gap-4 mb-4">
                        <div>
                          <h3 id="funnel-stages-title" className="text-sm font-semibold text-ink-950">Etapas do funil</h3>
                          <p className="text-[11px] text-ink-500 mt-0.5">A ordem abaixo define o caminho do negócio.</p>
                        </div>
                        <Badge variant="secondary" className="text-[11px]">{orderedStages.length}</Badge>
                      </div>
                      {orderedStages.length ? (
                        <ScrollArea className="flex-1 -mr-2 pr-2">
                          <div className="flex flex-col gap-2" role="listbox" aria-label="Etapas do funil">
                            {orderedStages.map((stage, index) => {
                              const selected = stage.id === selectedStage?.id;
                              return (
                                <div className={cn('flex items-center gap-3 rounded-lg transition-colors', selected ? 'bg-accent' : 'hover:bg-accent/50')} key={stage.id}>
                                  <button
                                    type="button"
                                    role="option"
                                    aria-selected={selected}
                                    disabled={busy !== null}
                                    onClick={() => { const prevIndex = orderedStages.findIndex((s) => s.id === selectedStage?.id); setWorkspaceDir(index >= prevIndex ? 'next' : 'back'); setSelectedStageId(stage.id); }}
                                    className="flex-1 flex items-center gap-3 px-3 py-2.5 text-left"
                                  >
                                    <span className="flex-shrink-0 w-6 h-6 flex items-center justify-center rounded-md bg-muted text-muted-foreground text-[11px] font-mono font-medium">
                                      {index + 1}
                                    </span>
                                    <div className="flex-1 min-w-0">
                                      <strong className="truncate block" title={stage.name}>{stage.name}</strong>
                                      <small className="text-[11px] opacity-70">
                                        Posição {index + 1} · {stage.reqs.length} {stage.reqs.length === 1 ? 'condição' : 'condições'}
                                      </small>
                                    </div>
                                    {selected && (
                                      <Badge variant="outline" className="text-xs px-2 py-0.5">
                                        <Icon name="check" size={10} className="mr-1" /> Editando
                                      </Badge>
                                    )}
                                  </button>
                                  <div className="flex items-center gap-1" role="group" aria-label={`Reordenar ${stage.name}`}>
                                    <button
                                      type="button"
                                      className="inline-flex items-center justify-center p-1.5 rounded-md text-ink-500 hover:text-ink-700 hover:bg-accent transition-colors disabled:opacity-50 disabled:pointer-events-none"
                                      aria-label={`Mover ${stage.name} para cima`}
                                      title="Mover para cima"
                                      disabled={busy !== null || index === 0}
                                      onClick={() => {
                                        const target = orderedStages[index - 1];
                                        if (target) void runMutation(`stage:move:${stage.id}`, `/api/stages/${encodeURIComponent(stage.id)}`, 'PATCH', { position: target.position }, 'Ordem das etapas atualizada.');
                                      }}
                                    >
                                      <Icon name="chevron-down" size={15} className="rotate-180" />
                                    </button>
                                    <button
                                      type="button"
                                      className="inline-flex items-center justify-center p-1.5 rounded-md text-ink-500 hover:text-ink-700 hover:bg-accent transition-colors disabled:opacity-50 disabled:pointer-events-none"
                                      aria-label={`Mover ${stage.name} para baixo`}
                                      title="Mover para baixo"
                                      disabled={busy !== null || index === orderedStages.length - 1}
                                      onClick={() => {
                                        const target = orderedStages[index + 1];
                                        if (target) void runMutation(`stage:move:${stage.id}`, `/api/stages/${encodeURIComponent(stage.id)}`, 'PATCH', { position: target.position }, 'Ordem das etapas atualizada.');
                                      }}
                                    >
                                      <Icon name="chevron-down" size={15} />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </ScrollArea>
                      ) : (
                        <p className="text-center text-ink-500 text-sm py-8">Nenhuma etapa neste funil. Adicione a primeira para começar o fluxo.</p>
                      )}
                      <form ref={createStageRef} onSubmit={(event) => { void createStage(event); }} className="space-y-3 pt-4 border-t border-border">
                        <div>
                          <h4 className="text-sm font-medium text-ink-950">Nova etapa</h4>
                          <p className="text-[11px] text-ink-500 mt-0.5">Será adicionada na posição {orderedStages.length + 1}, ao final do funil.</p>
                        </div>
                        <FormField label="Nome da etapa">
                          <Input name="name" required minLength={2} maxLength={80} disabled={busy !== null} placeholder="Ex.: Negociação" />
                        </FormField>
                        <Button variant="outline" size="sm" type="submit" disabled={busy !== null} className="w-full">
                          <Icon name="plus" size={14} className="mr-2" />
                          {busy === 'stage:create' ? 'Adicionando…' : 'Adicionar etapa'}
                        </Button>
                      </form>
                    </section>

                    <section
                      key={`${selectedFunnel?.id ?? ''}:${selectedStage?.id ?? ''}`}
                      className={cn(
                        'w-full sm:w-80 flex-shrink-0 flex flex-col gap-4 border-l border-border pl-4',
                        'animate-in duration-200',
                        workspaceDir === 'back' ? 'slide-in-from-right' : 'slide-in-from-left'
                      )}
                      aria-label="Regras de avanço da etapa"
                    >
                      {!selectedStage ? (
                        <EmptyState
                          title="Crie uma etapa"
                          description="Depois defina os requisitos necessários para entrar nela."
                          action={
                            <Button
                              type="button"
                              onClick={() => {
                                const form = createStageRef.current;
                                if (form) {
                                  form.scrollIntoView({ block: 'start' });
                                  form.querySelector<HTMLInputElement>('input[name="name"]')?.focus();
                                }
                              }}
                            >
                              <Icon name="plus" size={15} className="mr-2" />
                              Adicionar primeira etapa
                            </Button>
                          }
                        />
                      ) : (
                        <>
                          <div>
                            <h3 id="funnel-guards-title" className="text-sm font-semibold text-ink-950">
                              Regras de avanço para: <span className="font-normal">{selectedStage.name}</span>
                            </h3>
                            <p className="text-[11px] text-ink-500 mt-0.5">Adicione itens obrigatórios que o vendedor precisa concluir antes de mover o negócio para cá.</p>
                          </div>
                          <form onSubmit={(event) => { void renameStage(event); }} className="flex items-center gap-2" key={`${selectedStage.id}:${selectedStage.name}`}>
                            <FormField label="Nome da etapa">
                              <Input
                                name="name"
                                defaultValue={selectedStage.name}
                                required
                                minLength={2}
                                maxLength={80}
                                disabled={busy !== null}
                              />
                            </FormField>
                            <Button variant="ghost" size="sm" type="submit" disabled={busy !== null}>
                              {busy === `stage:rename:${selectedStage.id}` ? 'Salvando…' : 'Salvar nome'}
                            </Button>
                          </form>
                          <div className="space-y-4">
                            <div className="flex items-start justify-between gap-4">
                              <div>
                                <h4 className="text-sm font-medium text-ink-950">Condições de entrada</h4>
                                <p className="text-[11px] text-ink-500 mt-0.5">Marque as condições exigidas nesta etapa.</p>
                              </div>
                              <Badge variant="secondary" className="text-[11px]">{selectedStage.reqs.length}/{catalog.length}</Badge>
                            </div>
                            <div className="flex flex-col gap-2">
                              {catalog.length ? (
                                catalog.map((item) => {
                                  const checked = selectedStage.reqs.some((requirement) => requirement.key === item.key);
                                  return (
                                    <label
                                      key={item.key}
                                      className={cn(
                                        'flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg cursor-pointer transition-colors',
                                        checked ? 'bg-accent text-accent-foreground' : 'hover:bg-accent/50 text-ink-700'
                                      )}
                                    >
                                      <div className="flex-1 min-w-0">
                                        <strong className="truncate block">{item.label}</strong>
                                        <small className="text-[11px] opacity-70 font-mono">{item.key}</small>
                                      </div>
                                      <Checkbox
                                        checked={checked}
                                        disabled={busy !== null}
                                        onCheckedChange={(checked) => {
                                          const reqs = checked
                                            ? [...selectedStage.reqs.map((requirement) => requirement.key), item.key]
                                            : selectedStage.reqs.filter((requirement) => requirement.key !== item.key).map((requirement) => requirement.key);
                                          void runMutation(`stage:reqs:${selectedStage.id}`, `/api/stages/${encodeURIComponent(selectedStage.id)}`, 'PATCH', { reqs }, 'Condições da etapa atualizada.');
                                        }}
                                      />
                                    </label>
                                  );
                                })
                              ) : (
                                <p className="text-center text-ink-500 text-sm py-4">Nenhuma condição no catálogo. Crie a primeira abaixo.</p>
                              )}
                            </div>
                          </div>
                          <form onSubmit={(event) => { void createChecklistKey(event); }} className="space-y-3 pt-4 border-t border-border">
                            <div>
                              <h4 className="text-sm font-medium text-ink-950">Nova condição do catálogo</h4>
                              <p className="text-[11px] text-ink-500 mt-0.5">Crie um item reutilizável. Depois, marque-o nas etapas em que ele for obrigatório.</p>
                            </div>
                            <div className="grid gap-3 sm:grid-cols-2">
                              <FormField label="Descrição">
                                <Input
                                  name="label"
                                  required
                                  minLength={3}
                                  maxLength={120}
                                  disabled={busy !== null}
                                  placeholder="Ex.: NDA assinado"
                                  value={checklistLabel}
                                  onChange={(event) => { const label = event.target.value; setChecklistLabel(label); if (!checklistKeyEdited) setChecklistKey(checklistKeyFromLabel(label)); }}
                                />
                              </FormField>
                              <FormField label="Chave" hint={<>Use 3 a 40 letras minúsculas, números ou _.{checklistKey ? <span className="ml-2 font-mono text-[10px] text-ink-500">Prévia: <code>{checklistKey}</code></span> : 'Gerada da descrição; edite se necessário.'}</>}>
                                <Input
                                  name="key"
                                  required
                                  minLength={3}
                                  maxLength={40}
                                  pattern="[a-z0-9_]{3,40}"
                                  title="Use de 3 a 40 letras minúsculas, números ou sublinhados."
                                  disabled={busy !== null}
                                  placeholder="nda_assinado"
                                  aria-describedby="checklist-key-hint"
                                  value={checklistKey}
                                  onChange={(event) => { setChecklistKey(event.target.value); setChecklistKeyEdited(true); }}
                                  id="checklist-key-input"
                                />
                              </FormField>
                            </div>
                            <div className="flex items-center gap-2">
                              {checklistKeyEdited && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  type="button"
                                  disabled={busy !== null}
                                  onClick={() => { setChecklistKeyEdited(false); setChecklistKey(checklistKeyFromLabel(checklistLabel)); }}
                                >
                                  <Icon name="refresh" size={14} className="mr-2" />
                                  Gerar pela descrição
                                </Button>
                              )}
                              <Button variant="outline" size="sm" type="submit" disabled={busy !== null} className="ml-auto">
                                <Icon name="plus" size={14} className="mr-2" />
                                {busy === 'catalog:create' ? 'Criando…' : 'Criar condição'}
                              </Button>
                            </div>
                          </form>
                        </>
                      )}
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