import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { ChecklistItemDto, DealDto, FunnelDto, ProductDto } from '@avantcrm/contracts';
import { apiRequest, errorMessage } from '../lib/api';
import { formatCurrency, formatDate } from '../lib/format';
import { Sheet } from './Sheet';
import { Icon } from './Icon';

function formatCompanyDocument(company: { documentType: string | null; cnpj: string | null; cpf: string | null; segment?: string }): string {
  if (company.documentType === 'CNPJ' && company.cnpj) {
    const digits = company.cnpj.replace(/\D/g, '');
    return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12, 14)}`;
  }
  if (company.documentType === 'CPF' && company.cpf) {
    const digits = company.cpf.replace(/\D/g, '');
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9, 11)}`;
  }
  return '';
}

export interface GuardFailure {
  dealId: string;
  targetStageId: string | null;
  missing: ChecklistItemDto[];
  nonce: number;
}

interface DealDrawerProps {
  deal: DealDto;
  funnel: FunnelDto;
  busy: string | null;
  guard: GuardFailure | null;
  mutationError: string | null;
  canArchive: boolean;
  canAddDetails: boolean;
  onClose: () => void;
  onUpdated: (deal: DealDto) => void;
  onMutationStart: (key: string) => boolean;
  onMutationEnd: () => void;
  onMove: (deal: DealDto, targetStageId: string) => Promise<void>;
  onChecklist: (deal: DealDto, key: string, done: boolean) => Promise<void>;
  onOutcome: (deal: DealDto, status: 'WON' | 'LOST' | 'ARCHIVED') => Promise<void>;
}

const outcomeLabels = { OPEN: 'Em andamento', WON: 'Ganho', LOST: 'Perdido', ARCHIVED: 'Arquivado' } as const;

export function DealDrawer({ deal, funnel, busy, guard, mutationError, canArchive, canAddDetails, onClose, onUpdated, onMutationStart, onMutationEnd, onMove, onChecklist, onOutcome }: DealDrawerProps) {
  const currentStage = funnel.stages.find((stage) => stage.id === deal.stageId);
  const completedChecklist = deal.checklist.filter((item) => item.done).length;
  const orderedStages = [...funnel.stages].sort((a, b) => a.position - b.position);
  const activeGuard = guard?.dealId === deal.id ? guard : null;
  const [noteText, setNoteText] = useState('');
  const [productCatalog, setProductCatalog] = useState<ProductDto[]>([]);
  const [productId, setProductId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [catalogLoading, setCatalogLoading] = useState(canAddDetails);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogAttempt, setCatalogAttempt] = useState(0);
  const [detailBusy, setDetailBusy] = useState<'note' | 'product' | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailSuccess, setDetailSuccess] = useState<string | null>(null);
  const guardRef = useRef<HTMLDivElement>(null);
  const mutationBusy = busy !== null || detailBusy !== null;

  useEffect(() => {
    if (!activeGuard) return;
    guardRef.current?.focus({ preventScroll: true });
    guardRef.current?.scrollIntoView({ block: 'nearest' });
  }, [activeGuard]);

  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => {
      if (controller.signal.aborted) return;
      if (!canAddDetails) {
        setProductCatalog([]);
        setCatalogLoading(false);
        setCatalogError(null);
        return;
      }
      setCatalogLoading(true);
      setCatalogError(null);
    });
    if (!canAddDetails) return;
    apiRequest<ProductDto[]>('/api/products', { signal: controller.signal })
      .then((data) => {
        const activeProducts = data.filter((product) => product.active);
        setProductCatalog(activeProducts);
        setProductId((current) => activeProducts.some((product) => product.id === current) ? current : activeProducts[0]?.id ?? '');
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === 'AbortError') return;
        setCatalogError(errorMessage(reason));
      })
      .finally(() => { if (!controller.signal.aborted) setCatalogLoading(false); });
    return () => controller.abort();
  }, [canAddDetails, catalogAttempt]);

  async function addNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = noteText.trim();
    if (!text || mutationBusy || !onMutationStart('detail:note')) return;
    setDetailBusy('note');
    setDetailError(null);
    setDetailSuccess(null);
    try {
      const updated = await apiRequest<DealDto>(`/api/deals/${encodeURIComponent(deal.id)}/notes`, { method: 'POST', body: { text } });
      onUpdated(updated);
      setNoteText('');
      setDetailSuccess('Nota adicionada ao negócio.');
    } catch (reason) {
      setDetailError(errorMessage(reason));
    } finally {
      setDetailBusy(null);
      onMutationEnd();
    }
  }

  async function addProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsedQuantity = Number(quantity);
    if (!productId || !Number.isInteger(parsedQuantity) || parsedQuantity < 1 || mutationBusy || !onMutationStart('detail:product')) return;
    setDetailBusy('product');
    setDetailError(null);
    setDetailSuccess(null);
    try {
      const updated = await apiRequest<DealDto>(`/api/deals/${encodeURIComponent(deal.id)}/products`, {
        method: 'POST',
        body: { productId, quantity: parsedQuantity },
      });
      onUpdated(updated);
      setQuantity('1');
      setDetailSuccess('Produto adicionado ao negócio.');
    } catch (reason) {
      setDetailError(errorMessage(reason));
    } finally {
      setDetailBusy(null);
      onMutationEnd();
    }
  }

  return (
    <Sheet open onClose={onClose} title={deal.title} subtitle={`${deal.id} · ${funnel.name}`} testId="deal-drawer" width="md" dismissDisabled={mutationBusy}>
      <div className="deal-drawer-status"><span className={`status-badge status-${deal.status.toLowerCase()}`}><i />{outcomeLabels[deal.status]}</span><span>{currentStage?.name ?? 'Etapa não encontrada'}</span></div>
      {activeGuard && (
        <div className="guard-error guard-shake" data-testid="guard-error" role="alert" tabIndex={-1} ref={guardRef}>
          <span className="guard-error-icon"><Icon name="warning" size={20} /></span>
          <div><strong>Avanço bloqueado pelo Stage Guard</strong><p>Conclua os requisitos obrigatrios antes de entrar em <b>{orderedStages.find((stage) => stage.id === activeGuard.targetStageId)?.name ?? 'etapa selecionada'}</b>. O negócio permaneceu em {currentStage?.name ?? 'etapa atual'}.</p>
            {activeGuard.missing.length > 0 ? <ul>{activeGuard.missing.map((item) => <li key={item.key}><Icon name="x-circle" size={14} />{item.label}</li>)}</ul> : <p className="guard-missing-generic">O servidor não detalhou os requisitos ausentes. Revise o checklist antes de tentar novamente.</p>}
          </div>
        </div>
      )}
      {mutationError && <div className="form-error" role="alert"><Icon name="warning" size={17} /><span>{mutationError}</span></div>}
      {detailError && <div className="form-error" role="alert"><Icon name="warning" size={17} /><span>{detailError}</span></div>}
      {detailSuccess && <div className="form-success" role="status"><Icon name="check" size={17} /><span>{detailSuccess}</span></div>}
      <section className="drawer-section deal-overview" aria-labelledby="deal-overview-title">
        <div className="section-heading"><h3 id="deal-overview-title">Resumo do negócio</h3><span className={`finance-badge finance-${deal.finStatus.toLowerCase().replace(/\s/g, '-').replace('á', 'a')}`}>{deal.finStatus}</span></div>
        <strong className="drawer-deal-value">{formatCurrency(deal.valueCents, true)}</strong>
        <dl className="deal-facts"><div><dt>Responsável</dt><dd>{deal.ownerName}</dd></div><div><dt>Dias parado</dt><dd>{deal.stalledDays === 0 ? 'Em dia' : `${deal.stalledDays} dias`}</dd></div><div><dt>Etapa atual</dt><dd>{currentStage?.name ?? deal.stageId}</dd></div></dl>
      </section>
      <section className="drawer-section" aria-labelledby="deal-contact-title">
        <div className="section-heading"><h3 id="deal-contact-title">Contato e empresa</h3><span className={`type-badge ${deal.contact.type === 'Cliente' ? 'client' : 'lead'}`}><i />{deal.contact.type}</span></div>
        <div className="drawer-contact"><span className="contact-initials">{deal.contact.name.split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('')}</span><div><strong>{deal.contact.name}{deal.contact.isTest && <span className="contact-test-badge" title="Contato de teste — criado pelo Criar contato de teste, não é um lead real">TESTE</span>}</strong><span>{deal.contact.roleTitle}{deal.contact.isTest ? ' · de teste' : ''}</span></div></div>
        {deal.contact.company ? (
          <div className="drawer-company"><Icon name="building" size={16} /><div><strong>{deal.contact.company.razao}</strong><span>{deal.contact.company.segment} · {formatCompanyDocument(deal.contact.company)}</span></div></div>
        ) : (
          <div className="drawer-company"><Icon name="building" size={16} /><div><strong>Contato PF (sem empresa vinculada)</strong></div></div>
        )}
        <div className="drawer-contact-links"><a href={`mailto:${deal.contact.email}`}><Icon name="mail" size={14} />{deal.contact.email}</a><a href={`tel:${deal.contact.phone.replace(/\D/g, '')}`}><Icon name="phone" size={14} />{deal.contact.phone}</a></div>
        {deal.contactId && <Link className="contact-profile-link" to={`/contacts?contato=${encodeURIComponent(deal.contactId)}`}>Ver perfil do contato<Icon name="external" size={13} /></Link>}
      </section>
      <section className="drawer-section" aria-labelledby="deal-products-title">
        <div className="section-heading"><div><h3 id="deal-products-title">Produtos e serviços</h3><p>Itens vinculados a este negócio.</p></div><span className="history-count">{deal.products.length}</span></div>
        {deal.products.length ? <ul className="deal-product-list">{deal.products.map((product) => <li className="deal-product-item" key={product.id}>
          <div className="deal-product-info"><strong>{product.name}</strong><span>{product.quantity} {product.quantity === 1 ? 'unidade' : 'unidades'} × {formatCurrency(product.priceCents, true)}</span></div>
          <div className="deal-product-price"><strong>{formatCurrency(product.priceCents * product.quantity, true)}</strong><span>Subtotal</span></div>
        </li>)}</ul> : <p className="section-empty">Nenhum produto ou serviço vinculado.</p>}
        {canAddDetails && <>
          {catalogLoading && <div className="deal-detail-loading" role="status"><span className="button-spinner dark" />Carregando catálogo de produtos…</div>}
          {catalogError && <div className="inline-error" role="alert"><span>{catalogError}</span><button type="button" onClick={() => setCatalogAttempt((current) => current + 1)}>Tentar novamente</button></div>}
          {!catalogLoading && !catalogError && !productCatalog.length && <p className="section-empty">Nenhum produto ativo disponível no catálogo.</p>}
          {productCatalog.length > 0 && <form className="deal-detail-form deal-product-form" onSubmit={(event) => { void addProduct(event); }}>
            <label className="field"><span>Produto ou serviço</span><select className="text-input" value={productId} onChange={(event) => setProductId(event.target.value)} disabled={mutationBusy} required>{productCatalog.map((product) => <option key={product.id} value={product.id}>{product.name} — {formatCurrency(product.priceCents, true)}</option>)}</select></label>
            <label className="field"><span>Quantidade</span><input className="text-input" type="number" min={1} step={1} required value={quantity} onChange={(event) => setQuantity(event.target.value)} disabled={mutationBusy} /></label>
            <button className="button button-secondary button-compact" type="submit" disabled={mutationBusy}><Icon name="plus" size={14} />{detailBusy === 'product' ? 'Adicionando…' : 'Adicionar'}</button>
          </form>}
        </>}
      </section>
      <section className="drawer-section" aria-labelledby="deal-notes-title">
        <div className="section-heading"><div><h3 id="deal-notes-title">Notas do negócio</h3><p>Contexto comercial registrado pela equipe.</p></div><span className="history-count">{deal.notes.length}</span></div>
        {deal.notes.length ? <ol className="deal-note-list">{[...deal.notes].reverse().map((note) => <li className="deal-note" key={note.id}><div className="deal-note-meta"><strong>{note.author}</strong><time dateTime={note.at}>{formatDate(note.at)}</time></div><p>{note.text}</p></li>)}</ol> : <p className="section-empty">Nenhuma nota registrada neste negócio.</p>}
        {canAddDetails && <form className="deal-detail-form" onSubmit={(event) => { void addNote(event); }}>
          <label className="field"><span>Nova nota</span><textarea className="text-input" required maxLength={2000} value={noteText} onChange={(event) => setNoteText(event.target.value)} disabled={mutationBusy} placeholder="Registre um alinhamento, decisão ou próximo passo" /></label>
          <button className="button button-secondary button-compact" type="submit" disabled={mutationBusy || !noteText.trim()}><Icon name="plus" size={14} />{detailBusy === 'note' ? 'Adicionando…' : 'Adicionar nota'}</button>
        </form>}
      </section>
      <section className="drawer-section" aria-labelledby="deal-checklist-title">
        <div className="section-heading"><div><h3 id="deal-checklist-title">Checklist do negócio</h3><p>Requisitos concluídos ficam registrados no histórico.</p></div><span className="checklist-count">{completedChecklist}/{deal.checklist.length}</span></div>
        {deal.checklist.length > 0 && <div className="checklist-progress" role="progressbar" aria-label="Progresso do checklist" aria-valuemin={0} aria-valuemax={deal.checklist.length} aria-valuenow={completedChecklist}><span style={{ width: `${(completedChecklist / deal.checklist.length) * 100}%` }} /></div>}
        {deal.checklist.length ? <div className="checklist-items">{deal.checklist.map((item) => <label className={`checklist-item${item.done ? ' done' : ''}`} key={item.key}><input type="checkbox" data-testid={`checklist-${item.key}`} checked={item.done} disabled={mutationBusy || deal.status !== 'OPEN'} onChange={(event) => { void onChecklist(deal, item.key, event.target.checked); }} /><span className="custom-checkbox"><Icon name="check" size={13} /></span><span className="checklist-label">{item.label}</span>{busy === `checklist:${item.key}` && <span className="button-spinner dark" />}</label>)}</div> : <p className="section-empty">Nenhum item de checklist foi cadastrado para este negócio.</p>}
      </section>
      {deal.status === 'OPEN' && <section className="drawer-section" aria-labelledby="deal-move-title">
        <div className="section-heading"><div><h3 id="deal-move-title">Mover no funil</h3><p>Movimentos livres respeitam os requisitos da etapa de entrada.</p></div></div>
        <div className="stage-move-list">{orderedStages.map((stage, index) => {
          const current = stage.id === deal.stageId;
          const requirements = stage.reqs.map((key) => {
            const item = deal.checklist.find((checklistItem) => checklistItem.key === key);
            return { key, label: item?.label ?? key, met: item?.done ?? false };
          });
          return <div className={`stage-move-item${current ? ' current' : ''}`} key={stage.id}>
            <span className="stage-move-index" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
            <div className="stage-move-copy"><div className="stage-move-heading"><strong>{stage.name}</strong>{current && <span className="stage-current-badge">Atual</span>}</div>{requirements.length > 0 ? <ul className="stage-requirements" aria-label={`Requisitos para ${stage.name}`}>{requirements.map((requirement) => <li className={requirement.met ? 'is-met' : ''} key={requirement.key}><Icon name={requirement.met ? 'check' : 'clock'} size={12} /><span>{requirement.label}</span></li>)}</ul> : <p className="stage-no-requirements">Entrada livre, sem requisitos.</p>}</div>
            <button type="button" className="button button-secondary button-compact" data-testid={`move-to-${stage.id}`} disabled={current || mutationBusy} onClick={() => { void onMove(deal, stage.id); }}>{busy === `move:${stage.id}` ? <span className="button-spinner dark" /> : current ? <Icon name="check" size={14} /> : <Icon name="arrow-right" size={14} />}{current ? 'Etapa atual' : 'Mover'}</button>
          </div>;
        })}</div>
      </section>}
      {deal.status === 'OPEN' && <section className="drawer-section outcome-section" aria-labelledby="deal-outcome-title"><div className="section-heading"><div><h3 id="deal-outcome-title">Encerrar negócio</h3><p>O resultado será adicionado ao histórico.</p></div></div><div className="outcome-actions"><button type="button" className="button outcome-won" disabled={mutationBusy} onClick={() => { void onOutcome(deal, 'WON'); }}><Icon name="trophy" size={15} />{busy === 'outcome:WON' ? 'Registrando…' : 'Marcar como ganho'}</button><button type="button" className="button button-secondary outcome-lost" disabled={mutationBusy} onClick={() => { void onOutcome(deal, 'LOST'); }}><Icon name="x-circle" size={15} />{busy === 'outcome:LOST' ? 'Registrando…' : 'Marcar como perdido'}</button>{canArchive && <button type="button" className="button button-quiet outcome-archive" disabled={mutationBusy} onClick={() => { void onOutcome(deal, 'ARCHIVED'); }}><Icon name="archive" size={15} />{busy === 'outcome:ARCHIVED' ? 'Arquivando…' : 'Arquivar'}</button>}</div></section>}
      <section className="drawer-section history-section" aria-labelledby="deal-history-title"><div className="section-heading"><div><h3 id="deal-history-title">Histórico</h3><p>Registro de atividades em ordem cronológica.</p></div><span className="history-count">{deal.history.length}</span></div>{deal.history.length ? <ol className="deal-history" data-testid="deal-history">{[...deal.history].reverse().map((entry) => <li key={entry.id}><span className="history-marker" aria-hidden="true" /><div className="history-entry"><div className="history-meta"><strong>{entry.summary}</strong><time dateTime={entry.at}>{formatDate(entry.at)}</time></div><p>{entry.detail}</p><span className="history-actor">{entry.actor} · {entry.actorRole}</span></div></li>)}</ol> : <p className="section-empty">Nenhuma atividade registrada.</p>}</section>
    </Sheet>
  );
}
