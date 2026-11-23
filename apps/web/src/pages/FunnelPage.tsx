import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DragEvent, KeyboardEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { ContactDto, DealDto, FunnelDto } from '@avantcrm/contracts';
import { useAuth } from '../auth/auth-context';
import { CreateDealModal } from '../components/CreateDealModal';
import { DealDrawer } from '../components/DealDrawer';
import type { GuardFailure } from '../components/DealDrawer';
import { FunnelConfigDrawer } from '../components/FunnelConfigDrawer';
import { Icon } from '../components/Icon';
import { EmptyState, ErrorState, LoadingSkeleton } from '../components/Ui';
import { ApiError, apiRequest, errorMessage } from '../lib/api';
import { formatCurrency } from '../lib/format';
import '../styles/funnel-config.css';

export function FunnelPage() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const [funnels, setFunnels] = useState<FunnelDto[]>([]);
  const [deals, setDeals] = useState<DealDto[]>([]);
  const [contacts, setContacts] = useState<ContactDto[]>([]);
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

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      apiRequest<FunnelDto[]>('/api/funnels', { signal: controller.signal }),
      apiRequest<DealDto[]>('/api/deals', { signal: controller.signal }),
      apiRequest<ContactDto[]>('/api/contacts', { signal: controller.signal }),
    ]).then(([funnelData, dealData, contactData]) => {
      setFunnels(funnelData);
      setDeals(dealData);
      setContacts(contactData);
      const requestedDeal = searchParams.get('deal');
      const requestedFunnel = searchParams.get('funnel') ?? dealData.find((deal) => deal.id === requestedDeal)?.funnelId;
      setSelectedFunnelId((current) => {
        if (requestedFunnel && funnelData.some((funnel) => funnel.id === requestedFunnel)) return requestedFunnel;
        return funnelData.some((funnel) => funnel.id === current) ? current : funnelData[0]?.id ?? '';
      });
      if (requestedDeal && dealData.some((deal) => deal.id === requestedDeal)) setSelectedDealId(requestedDeal);
    }).catch((reason: unknown) => {
      if (reason instanceof DOMException && reason.name === 'AbortError') return;
      setError(errorMessage(reason));
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [attempt, searchParams]);

  const funnel = funnels.find((item) => item.id === selectedFunnelId) ?? null;
  const selectedDeal = deals.find((deal) => deal.id === selectedDealId) ?? null;
  const selectedDealFunnel = selectedDeal ? funnels.find((item) => item.id === selectedDeal.funnelId) ?? null : null;
  const orderedStages = useMemo(() => [...(funnel?.stages ?? [])].sort((a, b) => a.position - b.position), [funnel]);
  const visibleDeals = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase('pt-BR');
    return deals.filter((deal) => {
      if (deal.funnelId !== selectedFunnelId) return false;
      if (statusFilter === 'OPEN' && deal.status !== 'OPEN') return false;
      if (statusFilter === 'CLOSED' && deal.status === 'OPEN') return false;
      if (!normalized) return true;
      return [deal.title, deal.id, deal.ownerName, deal.contact.name, deal.contact.company.razao]
        .some((value) => value.toLocaleLowerCase('pt-BR').includes(normalized));
    });
  }, [deals, selectedFunnelId, statusFilter, query]);

  const closeDrawer = useCallback(() => {
    setSelectedDealId(null);
    setGuard(null);
    setMutationError(null);
  }, []);
  const closeCreate = useCallback(() => setCreateOpen(false), []);
  const closeConfig = useCallback(() => setConfigOpen(false), []);
  const openDeal = useCallback((dealId: string) => {
    setSelectedDealId(dealId);
    setGuard(null);
    setMutationError(null);
  }, []);

  async function moveDeal(deal: DealDto, targetStageId: string) {
    if (deal.stageId === targetStageId || deal.status !== 'OPEN') return;
    setBusy(`move:${targetStageId}`);
    setGuard(null);
    setMutationError(null);
    try {
      const updated = await apiRequest<DealDto>(`/api/deals/${encodeURIComponent(deal.id)}/stage`, { method: 'PATCH', body: { targetStageId } });
      setDeals((current) => current.map((item) => item.id === updated.id ? updated : item));
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 422 && reason.details?.code === 'STAGE_GUARD') {
        setGuard({ dealId: deal.id, targetStageId: reason.details.targetStageId ?? targetStageId, missing: reason.details.missing ?? [], nonce: ++guardNonce.current });
      } else {
        setMutationError(errorMessage(reason));
      }
      setSelectedDealId(deal.id);
    } finally {
      setBusy(null);
      setDraggedDealId(null);
      setDropStageId(null);
    }
  }

  async function updateChecklist(deal: DealDto, key: string, done: boolean) {
    setBusy(`checklist:${key}`);
    setGuard(null);
    setMutationError(null);
    try {
      const updated = await apiRequest<DealDto>(`/api/deals/${encodeURIComponent(deal.id)}/checklist/${encodeURIComponent(key)}`, { method: 'PATCH', body: { done } });
      setDeals((current) => current.map((item) => item.id === updated.id ? updated : item));
    } catch (reason) {
      setMutationError(errorMessage(reason));
    } finally {
      setBusy(null);
    }
  }

  async function setOutcome(deal: DealDto, status: 'WON' | 'LOST' | 'ARCHIVED') {
    setBusy(`outcome:${status}`);
    setGuard(null);
    setMutationError(null);
    try {
      const updated = await apiRequest<DealDto>(`/api/deals/${encodeURIComponent(deal.id)}/outcome`, { method: 'POST', body: { status } });
      setDeals((current) => current.map((item) => item.id === updated.id ? updated : item));
    } catch (reason) {
      setMutationError(errorMessage(reason));
    } finally {
      setBusy(null);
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
        <div className="funnel-toolbar-left"><label className="select-field funnel-select"><span className="sr-only">Selecionar funil</span><span className="funnel-dot" style={{ backgroundColor: funnel?.dot ?? '#FA541C' }} /><select value={selectedFunnelId} onChange={(event) => { setSelectedFunnelId(event.target.value); setGuard(null); setQuery(''); }} disabled={!funnels.length}>{funnels.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><Icon name="chevron-down" size={14} /></label><label className="search-field funnel-search"><span className="sr-only">Buscar negócios</span><Icon name="search" size={16} /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar negócio, contato ou empresa" /></label></div>
        <div className="funnel-toolbar-right"><label className="select-field compact-select"><span className="sr-only">Filtrar negócios por situação</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as 'OPEN' | 'CLOSED' | 'ALL')}><option value="OPEN">Em andamento</option><option value="CLOSED">Encerrados</option><option value="ALL">Todos</option></select><Icon name="chevron-down" size={14} /></label>{user?.role.permissions.includes('vendas.funnels') && <button className="button button-secondary button-compact" type="button" onClick={() => setConfigOpen(true)}><Icon name="gear" size={15} />Configurar funis</button>}{user?.role.permissions.includes('vendas.create') && <button className="button button-primary button-compact" type="button" onClick={() => setCreateOpen(true)} disabled={!funnels.length}><Icon name="plus" size={15} />Novo negócio</button>}</div>
      </div>
      {error && <div className="inline-error" role="alert">{error} <button type="button" onClick={reload}>Tentar novamente</button></div>}
      {!funnel ? <EmptyState title="Nenhum funil disponível" description="Os funis disponíveis no seu escopo aparecerão aqui." /> : (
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
                  ><div className="deal-card-top"><span className={`finance-badge finance-${deal.finStatus.toLowerCase().replace(/\s/g, '-').replace('á', 'a')}`}>{deal.finStatus}</span>{deal.status !== 'OPEN' && <span className={`status-badge status-${deal.status.toLowerCase()}`}>{deal.status === 'WON' ? 'Ganho' : deal.status === 'LOST' ? 'Perdido' : 'Arquivado'}</span>}<span className="deal-card-id">{deal.id}</span></div><h3>{deal.title}</h3><p className="deal-company"><Icon name="building" size={13} />{deal.contact.company.razao}</p><strong className="deal-value">{formatCurrency(deal.valueCents)}</strong><div className="deal-card-meta"><span className={deal.stalledDays > 0 ? 'stalled' : 'on-track'}><Icon name="calendar" size={12} />{deal.stalledDays === 0 ? 'Em dia' : `${deal.stalledDays} d parado`}</span><span>{deal.ownerName}</span></div></article>)}
                    {!stageDeals.length && <div className="stage-empty"><Icon name="deal" size={18} /><span>{draggedDealId ? 'Solte para mover para esta etapa' : 'Nenhum negócio nesta etapa'}</span></div>}
                  </div>
                </div>;
              })}
            </section>
          )}
        </>
      )}
      {selectedDeal && selectedDealFunnel && <DealDrawer key={selectedDeal.id} deal={selectedDeal} funnel={selectedDealFunnel} busy={busy} guard={guard} mutationError={mutationError} canArchive={user?.role.permissions.includes('vendas.archive') ?? false} canAddDetails={user?.role.permissions.includes('vendas.create') ?? false} onClose={closeDrawer} onUpdated={(updated) => setDeals((current) => current.map((item) => item.id === updated.id ? updated : item))} onMove={moveDeal} onChecklist={updateChecklist} onOutcome={setOutcome} />}
      {createOpen && <CreateDealModal contacts={contacts} funnels={funnels} onClose={closeCreate} onCreated={(deal) => { setDeals((current) => [...current, deal]); setSelectedFunnelId(deal.funnelId); setCreateOpen(false); setStatusFilter('OPEN'); setQuery(''); openDeal(deal.id); }} />}
      {configOpen && <FunnelConfigDrawer initialFunnelId={selectedFunnelId} onClose={closeConfig} onChanged={reload} />}
    </div>
  );
}
