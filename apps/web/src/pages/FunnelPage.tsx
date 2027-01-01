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
import '../styles/funnel-config.css';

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
    <div className="funnel-page">
      <div className="funnel-toolbar">
        <div className="funnel-toolbar-left"><FunnelSelect funnels={funnels} value={selectedFunnelId} onChange={selectFunnel} disabled={!funnels.length} /><label className="search-field funnel-search"><span className="sr-only">Buscar negócios</span><Icon name="search" size={16} /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar negócio, contato ou empresa" /></label></div>
        <div className="funnel-toolbar-right"><label className="select-field compact-select"><span className="sr-only">Filtrar negócios por situação</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as 'OPEN' | 'CLOSED' | 'ALL')}><option value="OPEN">Em andamento</option><option value="CLOSED">Encerrados</option><option value="ALL">Todos</option></select><Icon name="chevron-down" size={14} /></label>{user?.role.permissions.includes('vendas.funnels') && <button className="button button-secondary button-compact" type="button" onClick={openConfig}><Icon name="gear" size={15} />Configurar funis</button>}{user?.role.permissions.includes('vendas.create') && <button className="button button-primary button-compact" type="button" onClick={() => setCreateOpen(true)} disabled={!funnels.length || !funnels.some((item) => item.stages.length > 0)} title={!funnels.length ? 'Crie um funil antes de criar o primeiro negócio.' : !funnels.some((item) => item.stages.length > 0) ? 'O funil selecionado não tem etapas.' : undefined}><Icon name="plus" size={15} />Novo negócio</button>}</div>
      </div>
      {error && <div className="inline-error" role="alert">{error} <button type="button" onClick={reload}>Tentar novamente</button></div>}
      {!funnel ? <EmptyState title="Nenhum funil disponível" description="Os funis disponíveis no seu escopo aparecerão aqui." action={user?.role.permissions.includes('vendas.funnels') ? <button className="button button-primary" type="button" onClick={openConfig}><Icon name="gear" size={15} />Criar primeiro funil</button> : <button className="button button-secondary" type="button" disabled title="Seu perfil não tem permissão para configurar funis.">Sem permissão para configurar funis</button>} /> : (
        <>
          <div className="board-context"><div><span className="live-dot" />{visibleDeals.length} {visibleDeals.length === 1 ? 'negócio visível' : 'negócios visíveis'}<span className="context-divider" />{formatCurrency(visibleDeals.reduce((sum, deal) => sum + deal.valueCents, 0))}</div><p><Icon name="deal" size={14} />Arraste os cartões ou abra um negócio para mover pelo teclado.</p></div>
          {!visibleDeals.length && deals.some((deal) => deal.funnelId === selectedFunnelId) ? <EmptyState title="Nenhum negócio nesta visualização" description="Altere a busca ou o filtro de situação para ver outros negócios." action={<button className="button button-secondary" type="button" onClick={() => { setQuery(''); setStatusFilter('ALL'); }}>Limpar filtros</button>} /> : (
            <section className="kanban-board" aria-label={`Funil ${funnel.name}`}>
              {orderedStages.map((stage) => {
                const stageDeals = visibleDeals.filter((deal) => deal.stageId === stage.id);
                const isDropTarget = dropStageId === stage.id && draggedDealId !== null;
                return <div className={`kanban-stage${isDropTarget ? ' drop-target' : ''}`} key={stage.id} data-testid={`stage-${stage.id}`} onDragOver={(event) => { if (draggedDealId) { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; setDropStageId(stage.id); } }} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropStageId(null); }} onDrop={(event) => handleDrop(event, stage.id)}>
                  <header className="stage-header"><div><span className="stage-dot" style={{ backgroundColor: funnel.dot }} /><h2>{stage.name}</h2><span className="stage-count">{stageDeals.length}</span></div><strong>{formatCurrency(stageDeals.reduce((sum, deal) => sum + deal.valueCents, 0))}</strong>{stage.reqs.length > 0 && <p title={`Requisitos de entrada: ${stage.reqs.join(', ')}`}><Icon name="check" size={12} />{stage.reqs.length} {stage.reqs.length === 1 ? 'requisito de entrada' : 'requisitos de entrada'}</p>}</header>
                  <div className="stage-cards">{stageDeals.map((deal) => <article
                    key={`${deal.id}-${guard?.dealId === deal.id ? guard.nonce : 0}`}
                    className={`deal-card${draggedDealId === deal.id ? ' dragging' : ''}${guard?.dealId === deal.id ? ' guard-shake' : ''}`}
                    data-testid={`deal-card-${deal.id}`}
                    draggable={deal.status === 'OPEN' && busy === null}
                    tabIndex={0}
                    role="button"
                    aria-label={`Abrir negócio ${deal.title}, ${formatCurrency(deal.valueCents)}`}
                    onClick={() => openDeal(deal.id)}
                    onKeyDown={(event) => handleCardKeyDown(event, deal.id)}
                    onDragStart={(event) => handleDragStart(event, deal)}
                    onDragEnd={() => { setDraggedDealId(null); setDropStageId(null); }}
                  ><div className="deal-card-top"><span className={`finance-badge finance-${deal.finStatus.toLowerCase().replace(/\s/g, '-').replace('á', 'a')}`}>{deal.finStatus}</span>{deal.contact.isTest && <span className="contact-test-badge" title="Negócio do contato de teste — criado pelo Criar contato de teste, não é um negócio real">TESTE</span>}{deal.status !== 'OPEN' && <span className={`status-badge status-${deal.status.toLowerCase()}`}>{deal.status === 'WON' ? 'Ganho' : deal.status === 'LOST' ? 'Perdido' : 'Arquivado'}</span>}<span className="deal-card-id">{deal.id}</span></div><h3>{deal.title}</h3><p className="deal-company"><Icon name="building" size={13} />{deal.contact.company?.razao ?? 'Contato PF'}{deal.contact.isTest ? ' · de teste' : ''}</p><strong className="deal-value">{formatCurrency(deal.valueCents)}</strong><div className="deal-card-meta"><span className={deal.stalledDays > 0 ? 'stalled' : 'on-track'}><Icon name="calendar" size={12} />{deal.stalledDays === 0 ? 'Em dia' : `${deal.stalledDays} d parado`}</span><span>{deal.ownerName}</span></div></article>)}
                    {!stageDeals.length && <div className="stage-empty"><Icon name="deal" size={18} /><span>{draggedDealId ? 'Solte para mover para esta etapa' : 'Nenhum negócio nesta etapa'}</span></div>}
                  </div>
                </div>;
              })}
            </section>
          )}
        </>
      )}
      {selectedDeal && selectedDealFunnel && <DealDrawer key={selectedDeal.id} deal={selectedDeal} funnel={selectedDealFunnel} busy={busy} guard={guard} mutationError={mutationError} canArchive={user?.role.permissions.includes('vendas.archive') ?? false} canAddDetails={user?.role.permissions.includes('vendas.create') ?? false} onClose={closeDrawer} onUpdated={(updated) => setDeals((current) => current.map((item) => item.id === updated.id ? updated : item))} onMutationStart={beginMutation} onMutationEnd={endMutation} onMove={moveDeal} onChecklist={updateChecklist} onOutcome={setOutcome} />}
      {createOpen && <CreateDealDrawer companies={companies} contacts={contacts} funnels={funnels} onClose={closeCreate} onCompanyCreated={(company) => setCompanies((current) => [...current, company])} onContactCreated={(contact) => setContacts((current) => [...current, contact])} onFunnelCreated={(funnel) => setFunnels((current) => current.some((item) => item.id === funnel.id) ? current.map((item) => item.id === funnel.id ? funnel : item) : [...current, funnel])} onCreated={(deal) => { setDeals((current) => [...current, deal]); setFunnels((current) => current.map((item) => item.id === deal.funnelId ? { ...item, openDeals: item.openDeals + 1 } : item)); setSelectedFunnelId(deal.funnelId); setCreateOpen(false); setStatusFilter('OPEN'); setQuery(''); openDeal(deal.id); }} />}
      {configOpen && <FunnelConfigDrawer initialFunnelId={selectedFunnelId} onClose={closeConfig} onChanged={reload} />}
    </div>
  );
}
