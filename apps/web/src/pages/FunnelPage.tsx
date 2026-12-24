"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DragEvent, KeyboardEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { CompanyDto, ContactDto, DealDto, FunnelDto } from '@avantcrm/contracts';
import { formatDocument } from '@avantcrm/contracts';
import { useAuth } from '../auth/auth-context';
import { CreateDealDrawer } from '../components/CreateDealDrawer';
import { DealDrawer } from '../components/DealDrawer';
import type { GuardFailure } from '../components/DealDrawer';
import { FunnelConfigDrawer } from '../components/FunnelConfigDrawer';
import { FunnelSelect } from '../components/FunnelSelect';
import { Icon } from '../components/Icon';
import { EmptyState, ErrorState, LoadingSkeleton } from '../components/Ui';
import { ApiError, apiRequest, errorMessage } from '../lib/api';
import { formatCurrency } from '../lib/format';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';

export function FunnelPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedDealId = searchParams.get('deal');
  const requestedFunnelId = searchParams.get('funnel');
  const canConfigure = user?.role.permissions.includes('vendas.funnels') === true;
  const [funnels, setFunnels] = useState<FunnelDto[]>([]);
  const [deals, setDeals] = useState<DealDto[]>([]);
  const [contacts, setContacts] = useState<ContactDto[]>([]);
  const [companies, setCompanies] = useState<CompanyDto[]>([]);
  const [selectedFunnelId, setSelectedFunnelId] = useState('');
  const [selectedDealId, setSelectedDealId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'OPEN' | 'CLOSED' | 'ALL'>('OPEN');
  const [draggedDealId, setDraggedDealId] = useState<string | null>(null);
  const [dropStageId, setDropStageId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [guard, setGuard] = useState<GuardFailure | null>(null);
  const guardNonce = useRef(0);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [configOpen, setConfigOpen] = useState(false);
  const mutationInFlight = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      apiRequest<FunnelDto[]>('/api/funnels', { signal: controller.signal }),
      apiRequest<DealDto[]>('/api/deals', { signal: controller.signal }),
      apiRequest<ContactDto[]>('/api/contacts', { signal: controller.signal }),
      apiRequest<CompanyDto[]>('/api/companies', { signal: controller.signal }),
    ]).then(([funnelData, dealData, contactData, companyData]) => {
      setFunnels(funnelData);
      setDeals(dealData);
      setContacts(contactData);
      setCompanies(companyData);
      setError(null);
      setSelectedFunnelId((current) => funnelData.some((funnel) => funnel.id === current) ? current : funnelData[0]?.id ?? '');
    }).catch((reason: unknown) => {
      if (reason instanceof DOMException && reason.name === 'AbortError') return;
      setError(errorMessage(reason));
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    if (loading || error) return;
    const requestedDeal = requestedDealId ? deals.find((deal) => deal.id === requestedDealId) ?? null : null;
    const requestedFunnel = requestedFunnelId ? funnels.find((item) => item.id === requestedFunnelId) ?? null : null;
    const requestedCreate = searchParams.get('create') === 'true';
    const requestedConfigure = searchParams.get('configure') === 'true';
    const next = new URLSearchParams(searchParams);
    let changed = false;
    if (requestedDealId && !requestedDeal) {
      next.delete('deal');
      changed = true;
    }
    if (requestedFunnelId && (!requestedFunnel || requestedDeal)) {
      next.delete('funnel');
      changed = true;
    }
    if (requestedCreate) {
      next.delete('create');
      changed = true;
    }
    if (requestedConfigure) {
      next.delete('configure');
      changed = true;
    }

    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      if (requestedDeal) {
        setSelectedDealId(requestedDeal.id);
        setSelectedFunnelId(requestedDeal.funnelId);
        setConfigOpen(false);
        setCreateOpen(false);
      } else {
        setSelectedDealId(null);
        if (requestedFunnel) setSelectedFunnelId(requestedFunnel.id);
      }
      if (requestedCreate && user?.role.permissions.includes('vendas.create') && !requestedDeal) setCreateOpen(true);
      if (requestedConfigure && canConfigure && !requestedDeal && !requestedCreate) {
        setCreateOpen(false);
        setConfigOpen(true);
      }
      if (changed) setSearchParams(next, { replace: true });
    });
    return () => { cancelled = true; };
  }, [canConfigure, deals, error, funnels, loading, requestedDealId, requestedFunnelId, searchParams, setSearchParams, user]);

  const funnel = funnels.find((item) => item.id === selectedFunnelId) ?? null;
  const selectedDeal = deals.find((deal) => deal.id === selectedDealId) ?? null;
  const selectedDealFunnel = selectedDeal ? funnels.find((item) => item.id === selectedDeal.funnelId) ?? null : null;
  const orderedStages = useMemo(() => [...(funnel?.stages ?? [])].sort((a, b) => a.position - b.position), [funnel]);
  const visibleDeals = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase('pt-BR');
    const digitsQuery = normalized.replace(/\D/g, '');
    return deals.filter((deal) => {
      if (deal.funnelId !== selectedFunnelId) return false;
      if (statusFilter === 'OPEN' && deal.status !== 'OPEN') return false;
      if (statusFilter === 'CLOSED' && deal.status === 'OPEN') return false;
      if (!normalized) return true;
      const contactDoc = deal.contact.documentType
        ? formatDocument(deal.contact.documentType, deal.contact.documentType === 'CNPJ' ? (deal.contact.cnpj ?? '') : (deal.contact.cpf ?? ''))
        : '';
      const companyDoc = deal.contact.company
        ? formatDocument(deal.contact.company.documentType, deal.contact.company.documentType === 'CNPJ' ? (deal.contact.company.cnpj ?? '') : (deal.contact.company.cpf ?? ''))
        : '';
      const rawDocs = [deal.contact.cpf, deal.contact.cnpj, deal.contact.company?.cnpj, deal.contact.company?.cpf].filter((v): v is string => !!v);
      return [
        deal.title,
        deal.id,
        deal.ownerName,
        deal.contact.name,
        deal.contact.company?.razao ?? '',
        contactDoc,
        companyDoc,
      ].some((value) => value.toLocaleLowerCase('pt-BR').includes(normalized))
        || (digitsQuery.length >= 3 && rawDocs.some((v) => v.includes(digitsQuery)));
    });
  }, [deals, selectedFunnelId, statusFilter, query]);

  const closeDrawer = useCallback(() => {
    setSelectedDealId(null);
    setGuard(null);
    setMutationError(null);
    const next = new URLSearchParams(searchParams);
    next.delete('deal');
    if (selectedFunnelId) next.set('funnel', selectedFunnelId);
    else next.delete('funnel');
    setSearchParams(next, { replace: true });
  }, [searchParams, selectedFunnelId, setSearchParams]);
  const closeCreate = useCallback(() => setCreateOpen(false), []);
  const closeConfig = useCallback(() => setConfigOpen(false), []);
  const openDeal = useCallback((dealId: string) => {
    const deal = deals.find((item) => item.id === dealId);
    if (deal) setSelectedFunnelId(deal.funnelId);
    setSelectedDealId(dealId);
    setConfigOpen(false);
    setGuard(null);
    setMutationError(null);
    const next = new URLSearchParams(searchParams);
    next.set('deal', dealId);
    next.delete('funnel');
    setSearchParams(next, { replace: true });
  }, [deals, searchParams, setSearchParams]);
  const openConfig = useCallback(() => {
    closeDrawer();
    setCreateOpen(false);
    setConfigOpen(true);
  }, [closeDrawer]);
  const selectFunnel = useCallback((funnelId: string) => {
    setSelectedFunnelId(funnelId);
    setSelectedDealId(null);
    setGuard(null);
    setMutationError(null);
    setQuery('');
    const next = new URLSearchParams(searchParams);
    next.delete('deal');
    next.set('funnel', funnelId);
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const beginMutation = useCallback((key: string) => {
    if (mutationInFlight.current) return false;
    mutationInFlight.current = true;
    setBusy(key);
    return true;
  }, []);
  const endMutation = useCallback(() => {
    mutationInFlight.current = false;
    setBusy(null);
  }, []);

  async function moveDeal(deal: DealDto, targetStageId: string) {
    if (deal.stageId === targetStageId || deal.status !== 'OPEN' || !beginMutation(`move:${targetStageId}`)) return;
    setGuard(null);
    setMutationError(null);
    try {
      const updated = await apiRequest<DealDto>(`/api/deals/${encodeURIComponent(deal.id)}/stage`, { method: 'PATCH', body: { targetStageId } });
      setDeals((current) => current.map((item) => item.id === updated.id ? updated : item));
    } catch (reason) {
      openDeal(deal.id);
      if (reason instanceof ApiError && reason.status === 422 && reason.details?.code === 'STAGE_GUARD') {
        setGuard({ dealId: deal.id, targetStageId: reason.details.targetStageId ?? targetStageId, missing: reason.details.missing ?? [], nonce: ++guardNonce.current });
        try {
          const refreshedDeals = await apiRequest<DealDto[]>('/api/deals');
          setDeals(refreshedDeals);
        } catch (refreshReason) {
          setMutationError(`O bloqueio foi registrado, mas o histórico não pôde ser atualizado. ${errorMessage(refreshReason)}`);
        }
      } else {
        setMutationError(errorMessage(reason));
      }
    } finally {
      endMutation();
      setDraggedDealId(null);
      setDropStageId(null);
    }
  }

  async function updateChecklist(deal: DealDto, key: string, done: boolean) {
    if (!beginMutation(`checklist:${key}`)) return;
    setGuard(null);
    setMutationError(null);
    try {
      const updated = await apiRequest<DealDto>(`/api/deals/${encodeURIComponent(deal.id)}/checklist/${encodeURIComponent(key)}`, { method: 'PATCH', body: { done } });
      setDeals((current) => current.map((item) => item.id === updated.id ? updated : item));
    } catch (reason) {
      setMutationError(errorMessage(reason));
    } finally {
      endMutation();
    }
  }

  async function setOutcome(deal: DealDto, status: 'WON' | 'LOST' | 'ARCHIVED') {
    if (!beginMutation(`outcome:${status}`)) return;
    setGuard(null);
    setMutationError(null);
    try {
      const updated = await apiRequest<DealDto>(`/api/deals/${encodeURIComponent(deal.id)}/outcome`, { method: 'POST', body: { status } });
      setDeals((current) => current.map((item) => item.id === updated.id ? updated : item));
      if (deal.status === 'OPEN') {
        setFunnels((current) => current.map((item) => item.id === deal.funnelId
          ? { ...item, openDeals: Math.max(0, item.openDeals - 1) }
          : item));
      }
    } catch (reason) {
      setMutationError(errorMessage(reason));
    } finally {
      endMutation();
    }
  }

  function handleDragStart(event: DragEvent<HTMLElement>, deal: DealDto) {
    if (deal.status !== 'OPEN' || busy !== null) { event.preventDefault(); return; }
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', deal.id);
    setDraggedDealId(deal.id);
    setGuard(null);
    setMutationError(null);
  }

  function handleDrop(event: DragEvent<HTMLElement>, targetStageId: string) {
    event.preventDefault();
    const dealId = event.dataTransfer.getData('text/plain') || draggedDealId;
    const deal = deals.find((item) => item.id === dealId);
    if (deal && deal.funnelId === selectedFunnelId) void moveDeal(deal, targetStageId);
    else { setDraggedDealId(null); setDropStageId(null); }
  }

  function handleCardKeyDown(event: KeyboardEvent<HTMLElement>, dealId: string) {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openDeal(dealId); }
  }

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    setAttempt((value) => value + 1);
  }, []);
  if (loading && !funnels.length && !configOpen) return <LoadingSkeleton variant="board" />;
  if (error && !funnels.length && !configOpen) return <ErrorState message={error} onRetry={reload} />;

  return (
    <div className="flex flex-col h-full gap-4">
      <div className="flex flex-col sm:flex-row gap-4 items-stretch sm:items-center justify-between">
        <div className="flex flex-1 gap-3 min-w-0">
          <FunnelSelect funnels={funnels} value={selectedFunnelId} onChange={selectFunnel} disabled={!funnels.length} />
          <div className="relative flex-1 max-w-md">
            <Icon name="search" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar negócio, contato ou empresa"
              className="pl-10"
              aria-label="Buscar negócios"
            />
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as 'OPEN' | 'CLOSED' | 'ALL')}>
            <SelectTrigger className="w-[160px]">
              <SelectValue placeholder="Situação" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="OPEN">Em andamento</SelectItem>
              <SelectItem value="CLOSED">Encerrados</SelectItem>
              <SelectItem value="ALL">Todos</SelectItem>
            </SelectContent>
          </Select>
          {user?.role.permissions.includes('vendas.funnels') && (
            <Button variant="secondary" size="sm" onClick={openConfig}>
              <Icon name="gear" size={14} className="mr-1" />
              Configurar funis
            </Button>
          )}
          {user?.role.permissions.includes('vendas.create') && (
            <Button size="sm" onClick={() => { setCreateOpen(true); setSelectedFunnelId(funnels[0]?.id ?? ''); }}>
              <Icon name="plus" size={14} className="mr-1" />
              Novo negócio
            </Button>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-lg p-3" role="alert">
          <Icon name="warning" size={16} className="shrink-0" />
          <span className="flex-1">{error}</span>
          <Button variant="ghost" size="sm" onClick={reload}>
            Tentar novamente
          </Button>
        </div>
      )}

      {!funnel ? (
        <EmptyState
          title="Nenhum funil disponível"
          description="Os funis disponíveis no seu escopo aparecerão aqui."
          action={
            user?.role.permissions.includes('vendas.funnels') ? (
              <Button onClick={openConfig}>
                <Icon name="gear" size={14} className="mr-1" />
                Criar primeiro funil
              </Button>
            ) : (
              <Button variant="secondary" disabled title="Seu perfil não tem permissão para configurar funis.">
                Sem permissão para configurar funis
              </Button>
            )
          }
        />
      ) : (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm">
            <div className="flex items-center gap-3">
              <span className="flex h-2 w-2 rounded-full bg-success" aria-hidden="true" />
              <span>
                {visibleDeals.length} {visibleDeals.length === 1 ? 'negócio visível' : 'negócios visíveis'}
              </span>
              <Separator orientation="vertical" className="h-4 mx-1" />
              <span>{formatCurrency(visibleDeals.reduce((sum, deal) => sum + deal.valueCents, 0))}</span>
            </div>
            <p className="text-muted-foreground flex items-center gap-1">
              <Icon name="deal" size={14} />
              Arraste os cartões ou abra um negócio para mover pelo teclado.
            </p>
          </div>

          {!visibleDeals.length && deals.some((deal) => deal.funnelId === selectedFunnelId) ? (
            <EmptyState
              title="Nenhum negócio nesta visualização"
              description="Altere a busca ou o filtro de situação para ver outros negócios."
              action={
                <Button variant="secondary" onClick={() => { setQuery(''); setStatusFilter('ALL'); }}>
                  Limpar filtros
                </Button>
              }
            />
          ) : (
            <section className="flex-1 overflow-auto" aria-label={`Funil ${funnel.name}`}>
              <div className="flex gap-4 pb-4" role="list">
                {orderedStages.map((stage) => {
                  const stageDeals = visibleDeals.filter((deal) => deal.stageId === stage.id);
                  const isDropTarget = dropStageId === stage.id && draggedDealId !== null;
                  return (
                      <div
                        key={stage.id}
                        data-testid={`stage-${stage.id}`}
                        className={`flex flex-col flex-1 min-w-[280px] ${isDropTarget ? 'bg-primary/5 rounded-lg' : ''}`}
                      role="listitem"
                      onDragOver={(event) => {
                        if (draggedDealId) {
                          event.preventDefault();
                          event.dataTransfer.dropEffect = 'move';
                          setDropStageId(stage.id);
                        }
                      }}
                      onDragLeave={(event) => {
                        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropStageId(null);
                      }}
                      onDrop={(event) => handleDrop(event, stage.id)}
                    >
                      <div className="flex items-center justify-between px-3 py-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="flex h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: funnel.dot }}
                            aria-hidden="true"
                          />
                          <h3 className="text-sm font-semibold truncate">{stage.name}</h3>
                          <Badge variant="secondary" className="text-xs">{stageDeals.length}</Badge>
                        </div>
                        <strong className="text-sm tabular-nums">{formatCurrency(stageDeals.reduce((sum, deal) => sum + deal.valueCents, 0))}</strong>
                      </div>
                      {stage.reqs.length > 0 && (
                        <p className="px-3 pb-2 text-xs text-muted-foreground" title={`Requisitos de entrada: ${stage.reqs.join(', ')}`}>
                          <Icon name="check" size={10} className="inline mr-0.5" />
                          {stage.reqs.length} {stage.reqs.length === 1 ? 'requisito de entrada' : 'requisitos de entrada'}
                        </p>
                      )}
                      <div className="flex-1 overflow-y-auto space-y-2 px-2 pb-2">
                        {stageDeals.map((deal) => (
                          <Card
                            key={`${deal.id}-${guard?.dealId === deal.id ? guard.nonce : 0}`}
                            data-testid={`deal-card-${deal.id}`}
                            className={`cursor-pointer transition-shadow ${draggedDealId === deal.id ? 'ring-2 ring-primary opacity-50' : ''}`}
                            draggable={deal.status === 'OPEN' && busy === null}
                            tabIndex={0}
                            role="button"
                            aria-label={`Abrir negócio ${deal.title}, ${formatCurrency(deal.valueCents)}`}
                            onClick={() => openDeal(deal.id)}
                            onKeyDown={(event) => handleCardKeyDown(event, deal.id)}
                            onDragStart={(event) => handleDragStart(event, deal)}
                            onDragEnd={() => { setDraggedDealId(null); setDropStageId(null); }}
                          >
                            <CardContent className="p-3 space-y-2">
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex flex-wrap gap-1.5">
                                  <Badge variant="outline" className="text-xs">
                                    {deal.finStatus}
                                  </Badge>
                                  {deal.status !== 'OPEN' && (
                                    <Badge
                                      variant={deal.status === 'WON' ? 'default' : deal.status === 'LOST' ? 'destructive' : 'secondary'}
                                      className="text-xs"
                                    >
                                      {deal.status === 'WON' ? 'Ganho' : deal.status === 'LOST' ? 'Perdido' : 'Arquivado'}
                                    </Badge>
                                  )}
                                  <Badge variant="outline" className="text-xs text-muted-foreground">
                                    {deal.id}
                                  </Badge>
                                </div>
                              </div>
                              <h4 className="font-medium text-sm truncate">{deal.title}</h4>
                              <p className="flex items-center gap-1 text-xs text-muted-foreground truncate">
                                <Icon name="building" size={11} />
                                {deal.contact.company?.razao ?? 'Contato PF'}
                              </p>
                              <strong className="text-lg tabular-nums">{formatCurrency(deal.valueCents)}</strong>
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className={cn(
                                  "flex items-center gap-1",
                                  deal.stalledDays > 0 ? "text-destructive" : "text-success"
                                )}>
                                  <Icon name="calendar" size={11} />
                                  {deal.stalledDays > 0 ? `${deal.stalledDays} dias parado` : 'Em dia'}
                                </span>
                              </div>
                              {deal.checklist?.length && (
                                <ul className="space-y-1 pt-1 border-t">
                                  {deal.checklist.map((item) => (
                                    <li key={item.key} className={cn("flex items-center gap-1 text-xs", item.done ? "text-success line-through" : "text-muted-foreground")}>
                                      <Icon name={item.done ? 'check-check' : 'check'} size={10} />
                                      {item.label}
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </CardContent>
                          </Card>
                        ))}
                        {!stageDeals.length && (
                          <div className="flex flex-col items-center justify-center py-8 text-center text-sm text-muted-foreground">
                            <Icon name="deal" size={18} className="mb-1 opacity-50" />
                            <span>{draggedDealId ? 'Solte para mover para esta etapa' : 'Nenhum negócio nesta etapa'}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
      {selectedDeal && selectedDealFunnel && (
        <DealDrawer
          key={selectedDeal.id}
          deal={selectedDeal}
          funnel={selectedDealFunnel}
          busy={busy}
          guard={guard}
          mutationError={mutationError}
          canArchive={user?.role.permissions.includes('vendas.archive') ?? false}
          canAddDetails={user?.role.permissions.includes('vendas.create') ?? false}
          onClose={closeDrawer}
          onUpdated={(updated) => setDeals((current) => current.map((item) => item.id === updated.id ? updated : item))}
          onMutationStart={beginMutation}
          onMutationEnd={endMutation}
          onMove={moveDeal}
          onChecklist={updateChecklist}
          onOutcome={setOutcome}
        />
      )}
      {createOpen && (
        <CreateDealDrawer
          companies={companies}
          contacts={contacts}
          funnels={funnels}
          onClose={closeCreate}
          onCompanyCreated={(company) => setCompanies((current) => [...current, company])}
          onContactCreated={(contact) => setContacts((current) => [...current, contact])}
          onFunnelCreated={(funnel) => setFunnels((current) => current.some((item) => item.id === funnel.id) ? current.map((item) => item.id === funnel.id ? funnel : item) : [...current, funnel])}
          onCreated={(deal) => {
            setDeals((current) => [...current, deal]);
            setFunnels((current) => current.map((item) => item.id === deal.funnelId ? { ...item, openDeals: item.openDeals + 1 } : item));
            setSelectedFunnelId(deal.funnelId);
            setCreateOpen(false);
            setStatusFilter('OPEN');
            setQuery('');
            openDeal(deal.id);
          }}
        />
      )}
      {configOpen && <FunnelConfigDrawer initialFunnelId={selectedFunnelId} onClose={closeConfig} onChanged={reload} />}
    </div>
  );
}