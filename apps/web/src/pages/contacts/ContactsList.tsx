import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ContactDto, DealDto, FunnelDto, TouchChannel } from '@avantcrm/contracts';
import { formatDocument } from '@avantcrm/contracts';
import { Icon } from '../../components/Icon';
import { useNavigate } from 'react-router-dom';
/* ── Lista fiel à imagem do protótipo Noite ───────────────────────────────
   Colunas: ☐ · CONTATO (avatar+nome+empresa) · ETAPA (select real do
   negócio aberto) · ÚLTIMO (há Xd · canal, do toque real) · FOLLOW-UP
   (hoje/amanhã/em Xd/Xd atrás) · RESP (avatar) · WhatsApp · ⋯.
   Views do protótipo com dado real: Meus (owner), Quentes (≥2 deals abertos
   ou Cliente com ≥1), Sem retorno há 7d (sem toque há ≥7d). */
export type ContactsView = 'todos' | 'meus' | 'quentes' | 'semretorno';

export const VIEWS: { key: ContactsView; label: string }[] = [
  { key: 'todos', label: 'Todos' },
  { key: 'meus', label: 'Meus contatos' },
  { key: 'quentes', label: 'Quentes' },
  { key: 'semretorno', label: 'Sem retorno há 7d' },
];

const STALE_MS = 7 * 86_400_000;
const DAY_MS = 86_400_000;

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0]}${parts[parts.length - 1]![0]}`.toUpperCase();
}

export function digits(value: string): string {
  return value.replace(/\D/g, '');
}

export function docOf(contact: ContactDto): { type: 'CPF' | 'CNPJ'; formatted: string } | null {
  if (!contact.documentType) return null;
  const raw = contact.documentType === 'CNPJ' ? contact.cnpj : contact.cpf;
  if (!raw) return null;
  return { type: contact.documentType, formatted: formatDocument(contact.documentType, raw) };
}

export function moneyCents(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
}

/** Negócio "principal" do contato = aberto mais recente (o deals[0] do
 *  protótipo). Sem negócio aberto → "Sem negócio". */
export function primaryDeal(contactId: string, deals: DealDto[]): DealDto | null {
  return deals.find((d) => d.contactId === contactId && d.status === 'OPEN') ?? null;
}

export function isHot(contact: ContactDto, deals: DealDto[]): boolean {
  const open = deals.filter((d) => d.contactId === contact.id && d.status === 'OPEN');
  return open.length >= 2 || (contact.type === 'Cliente' && open.length >= 1);
}

export function isStale(contact: ContactDto, now = Date.now()): boolean {
  // Nunca tocado também é "sem retorno": não há interação registrada com o contato.
  if (!contact.lastTouch) return true;
  return now - Date.parse(contact.lastTouch.at) >= STALE_MS;
}

/** "há 2d · WhatsApp" / "ontem · Ligação" / "hoje · E-mail". */
export function lastTouchLabel(contact: ContactDto): string {
  if (!contact.lastTouch) return 'Sem toque';
  const days = Math.floor((Date.now() - Date.parse(contact.lastTouch.at)) / DAY_MS);
  const when = days <= 0 ? 'hoje' : days === 1 ? 'ontem' : `há ${days}d`;
  return `${when} · ${contact.lastTouch.channel}`;
}

export interface FollowUpLabel { main: string; sub: string; overdue: boolean }

/** FOLLOW-UP do protótipo: Hoje/Amanhã/em Xd/Xd atrás + data dd/mm/aaaa. */
export function followLabel(contact: ContactDto): FollowUpLabel | null {
  if (!contact.nextFollowUp) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(`${contact.nextFollowUp.date}T12:00:00`);
  const diff = Math.round((target.getTime() - today.getTime()) / DAY_MS);
  const sub = target.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  if (diff < 0) return { main: `${-diff}d atraso`, sub, overdue: true };
  if (diff === 0) return { main: 'Hoje', sub, overdue: false };
  if (diff === 1) return { main: 'Amanhã', sub, overdue: false };
  return { main: `em ${diff}d`, sub, overdue: false };
}

function waHref(phone: string): string {
  const d = digits(phone);
  return `https://wa.me/${d.startsWith('55') && d.length > 11 ? d : `55${d}`}`;
}

export interface ContactsListProps {
  contacts: ContactDto[];
  deals: DealDto[];
  funnels: FunnelDto[];
  currentUserId: string;
  canCreate: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  ownerOptions?: { id: string; name: string }[];
  onSelect: (contact: ContactDto) => void;
  onEdit: (contact: ContactDto) => void;
  onDelete: (contact: ContactDto) => void;
  onDeleteMany?: (contacts: ContactDto[]) => void;
  onReassign: (contact: ContactDto, ownerId: string) => Promise<void>;
  onOpenCreate: () => void;
  onMoveDeal: (deal: DealDto, targetStageId: string) => Promise<void>;
  onRecordTouch: (contact: ContactDto, channel: TouchChannel) => Promise<void>;
  onToast: (message: string) => void;
  /** Busca/filtros montados pela página (ordem da imagem: views → busca). */
  toolbarSlot?: React.ReactNode;
  /** Split-view do contato selecionado (renderizado pela página). */
  detailSlot?: React.ReactNode;
}

export function ContactsList({ contacts, deals, funnels, currentUserId, canCreate, canEdit = false, canDelete = false, ownerOptions = [], onSelect, onOpenCreate, onMoveDeal, onRecordTouch, onToast, onEdit, onDelete, onDeleteMany, onReassign, toolbarSlot, detailSlot }: ContactsListProps) {
  const [view, setView] = useState<ContactsView>('todos');
  const [pageSize, setPageSize] = useState(25);
  const [page, setPage] = useState(0);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [compact, setCompact] = useState(false);
  const [moving, setMoving] = useState<string | null>(null);
  const [reassigning, setReassigning] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const navigate = useNavigate();
  const viewsRef = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const indRef = useRef<HTMLSpanElement | null>(null);

  const dealsByContact = useMemo(() => {
    const map = new Map<string, DealDto[]>();
    for (const d of deals) {
      const list = map.get(d.contactId) ?? [];
      list.push(d);
      map.set(d.contactId, list);
    }
    return map;
  }, [deals]);

  const inView = useCallback((c: ContactDto, v: ContactsView) => {
    if (v === 'meus') return c.ownerId === currentUserId;
    if (v === 'quentes') return isHot(c, deals);
    if (v === 'semretorno') return isStale(c);
    return true;
  }, [deals, currentUserId]);

  const viewCounts = useMemo(() => {
    const counts = {} as Record<ContactsView, number>;
    for (const v of VIEWS) counts[v.key] = contacts.filter((c) => inView(c, v.key)).length;
    return counts;
  }, [contacts, inView]);

  const items = useMemo(() => contacts.filter((c) => inView(c, view)), [contacts, view, inView]);
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const pageItems = items.slice(safePage * pageSize, safePage * pageSize + pageSize);

  useEffect(() => { setPage(0); }, [view, pageSize, contacts.length]);
  useEffect(() => {
    const ind = indRef.current;
    const idx = VIEWS.findIndex((v) => v.key === view);
    const btn = btnRefs.current[idx];
    if (!ind || !btn) return;
    ind.style.transform = `translateX(${btn.offsetLeft - 4}px) scaleX(${btn.offsetWidth / 60})`;

  }, [view, contacts.length]);

  const handleReassign = async (contact: ContactDto, ownerId: string) => {
    if (!ownerId || ownerId === contact.ownerId) return;
    setReassigning(contact.id);
    try {
      await onReassign(contact, ownerId);
      const name = ownerOptions.find((o) => o.id === ownerId)?.name ?? 'novo responsável';
      onToast(`${contact.name} agora é de ${name}.`);
    } catch {
      onToast('Não foi possível trocar o responsável.');
    } finally {
      setReassigning(null);
    }
  };

  const toggleAll = () => {
    const all = pageItems.length > 0 && pageItems.every((c) => selected.has(c.id));
    setSelected(all ? new Set() : new Set(pageItems.map((c) => c.id)));
  };

  const handleStage = async (contact: ContactDto, stageId: string) => {
    const deal = primaryDeal(contact.id, deals);
    if (!deal) { onToast(`Contato sem negócio para mudar de etapa.`); return; }
    setMoving(deal.id);
    try {
      await onMoveDeal(deal, stageId);
      const funnel = funnels.find((f) => f.id === deal.funnelId);
      const stage = funnel?.stages.find((s) => s.id === stageId);
      onToast(`Etapa de ${contact.name} movida para ${stage?.name ?? 'nova etapa'}.`);
    } catch {
      onToast('Não foi possível mover a etapa.');
    } finally {
      setMoving(null);
    }
  };

  const rangeFrom = items.length ? safePage * pageSize + 1 : 0;
  const rangeTo = Math.min(items.length, safePage * pageSize + pageSize);

  return (
    <>
      <div className="contacts-views" role="tablist" aria-label="Views de contatos" ref={viewsRef}>
        <span ref={indRef} className="view-indicator" aria-hidden="true" />
        {VIEWS.map((item, idx) => (
          <button key={item.key} type="button" role="tab" aria-selected={view === item.key}
            ref={(el) => { btnRefs.current[idx] = el; }}
            className={`view-btn${view === item.key ? ' is-active' : ''}`}
            onClick={() => setView(item.key)}>
            {item.label}<span className="view-count tabular-nums">· {viewCounts[item.key]}</span>
          </button>
        ))}
        {/* Distill (rodada 2): o "+ view" era um placebo ("em breve") — removido.
          Views reais nascem dos filtros abaixo; sem botão fake na interface. */}
      </div>

      {/* Linha da imagem: busca · Filtros · densidade · "N contatos".
          A página injeta busca/filtros (toolbarSlot); densidade e contagem
          moram aqui, na MESMA linha — sem toolbar duplicada. */}
      <div className="toolbar-line">
        {toolbarSlot}
        <button type="button" className="density-btn" aria-pressed={compact} title={compact ? 'Confortável' : 'Compacta'}
          aria-label="Alternar densidade" onClick={() => setCompact((v) => !v)}>
          <Icon name="rows" size={16} />
        </button>
        <span className="result-count tabular-nums" aria-live="polite">{items.length} contato{items.length === 1 ? '' : 's'}</span>
        {selected.size > 0 && <span className="bulk-count tabular-nums">{selected.size} selecionado{selected.size === 1 ? '' : 's'}</span>}
        {selected.size > 0 && canDelete && onDeleteMany && (
          <button type="button" className="btn btn-danger-ghost btn-sm" onClick={() => {
            const targets = contacts.filter((c) => selected.has(c.id));
            setSelected(new Set());
            onDeleteMany(targets);
          }}>
            <Icon name="trash" size={14} /> Excluir selecionados
          </button>
        )}
      </div>

      <div className={`contacts-split${detailSlot ? ' has-detail' : ''}`}>
        <section className="table-card" aria-label="Lista de contatos">
        <div className="thead" aria-hidden="true">
          <span><input type="checkbox" className="rowcheck" checked={pageItems.length > 0 && pageItems.every((c) => selected.has(c.id))} onChange={toggleAll} aria-label="Selecionar todos" /></span>
          <span>Contato</span><span>Etapa</span><span>Último</span><span>Follow-up</span><span className="col-last">Resp.</span><span className="col-wa" /><span />
        </div>
        <div className={`list-wrap${compact ? ' is-compact' : ''}`} id="listWrap">
          {items.length === 0 ? (
            <div className="empty">
              <p className="et">Nenhum contato nesta view ainda.</p>
              <p>Troque de view ou cadastre o primeiro contato.</p>
              {canCreate && (
                <div className="empty-actions">
                  <button type="button" className="btn btn-primary" onClick={onOpenCreate}><Icon name="plus" size={16} />Novo contato</button>
                </div>
              )}
            </div>
          ) : (
            pageItems.map((contact) => {
              const deal = primaryDeal(contact.id, deals);
              const funnel = deal ? funnels.find((f) => f.id === deal.funnelId) : undefined;
              const follow = followLabel(contact);
              const isExpanded = expandedId === contact.id;
              const companyLine = contact.company?.razao ?? contact.roleTitle ?? 'Sem empresa';
              const ownerName = contact.ownerName?.trim();
              return (
                <div className="row-wrap" data-id={contact.id} key={contact.id}>
                  <div className={`row${isExpanded ? ' is-expanded' : ''}`} role="button" tabIndex={0}
                    aria-expanded={isExpanded} title="Clique para expandir"
                    onClick={(e) => {
                      if ((e.target as HTMLElement).closest('input,select,button,a')) return;
                      onSelect(contact);
                      setExpandedId(isExpanded ? null : contact.id);
                    }}
                    onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) { e.preventDefault(); onSelect(contact); setExpandedId(isExpanded ? null : contact.id); } }}>
                    <span>
                      <input type="checkbox" className="rowcheck" checked={selected.has(contact.id)}
                        onChange={() => setSelected((prev) => { const n = new Set(prev); if (n.has(contact.id)) n.delete(contact.id); else n.add(contact.id); return n; })}
                        aria-label={`Selecionar ${contact.name}`} />
                    </span>
                    <span className="c-name">
                      <span className={`c-avatar${isExpanded ? ' is-sel' : ''}`} aria-hidden="true">{initials(contact.name)}</span>
                      <span className="c-ntexts">
                        <span className="c-person">{contact.name}{contact.isTest && <span className="contact-test-badge" title="Contato de teste — criado pelo Criar contato de teste no inbox, não é um lead real">TESTE</span>}</span>
                        <span className="c-company">{companyLine}</span>
                      </span>
                    </span>
                    <span className="c-stage">
                      <span className="sdot" aria-hidden="true" />
                      {deal && funnel ? (
                        <select className="stage-sel" value={deal.stageId} disabled={moving === deal.id}
                          aria-label={`Etapa de ${contact.name}`}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => { void handleStage(contact, e.target.value); }}>
                          {funnel.stages.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                        </select>
                      ) : (
                        <span className="c-cell">Sem negócio</span>
                      )}
                    </span>
                    <span className="c-cell">{lastTouchLabel(contact)}</span>
                    <span className={`c-follow${follow?.overdue ? ' is-overdue' : ''}`}>
                      {follow ? (
                        <>
                          <span className="sdot" style={follow.overdue ? undefined : { visibility: 'hidden' }} aria-hidden="true" />
                          <span className="follow-main">{follow.main}<span className="c-follow-sub">{follow.sub}</span></span>
                        </>
                      ) : <span className="c-cell">—</span>}
                    </span>
                    <span className="c-cell last-col" onClick={(e) => { if ((e.target as HTMLElement).closest('select')) e.stopPropagation(); }}>
                      {canEdit && ownerOptions.length > 0 ? (
                        <select className="owner-sel" value={contact.ownerId} disabled={reassigning === contact.id}
                          aria-label={`Responsável de ${contact.name}`}
                          title="Trocar responsável"
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => { void handleReassign(contact, e.target.value); }}>
                          {ownerName ? null : <option value={contact.ownerId}>Sem responsável</option>}
                          {ownerOptions.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                        </select>
                      ) : ownerName ? (
                        <>
                          <span className="c-owner-name">{ownerName}</span>
                          <span className="c-owner-avatar" aria-hidden="true">{initials(ownerName)}</span>
                        </>
                      ) : 'Sem responsável'}
                    </span>
                    <span className="c-icon-cell wa-col">
                      {contact.isTest ? (
                        <span className="icon-btn" role="note" aria-label={`${contact.name} é contato de teste — sem WhatsApp real`} title="Contato de teste: número reservado, sem WhatsApp real" aria-disabled="true">
                          <Icon name="whatsapp" size={18} />
                        </span>
                      ) : (
                        <a className="icon-btn wa" href={waHref(contact.phone)} target="_blank" rel="noreferrer"
                          aria-label={`WhatsApp de ${contact.name}`} title="WhatsApp"
                          onClick={() => { void onRecordTouch(contact, 'WhatsApp'); }}>
                          <Icon name="whatsapp" size={18} />
                        </a>
                      )}
                    </span>
                    <span className="row-menu-cell">
                      <button type="button" className="icon-btn" aria-label={`Mais ações de ${contact.name}`} aria-haspopup="menu" aria-expanded={menuFor === contact.id}
                        onClick={(e) => { e.stopPropagation(); setMenuFor(menuFor === contact.id ? null : contact.id); }}>
                        <Icon name="more" size={18} />
                      </button>
                      {menuFor === contact.id && (
                        <span className="row-menu" role="menu" aria-label={`Ações de ${contact.name}`} onClick={(e) => e.stopPropagation()}>
                          <button type="button" className="row-menu-item" role="menuitem" onClick={() => { setMenuFor(null); onSelect(contact); setExpandedId(contact.id); }}>
                            <Icon name="eye" size={14} /> Abrir detalhe
                          </button>
                          <button type="button" className="row-menu-item" role="menuitem" onClick={() => { setMenuFor(null); navigate(`/leads/${encodeURIComponent(contact.id)}`); }}>
                            <Icon name="analytics" size={14} /> Ver workspace
                          </button>
                          {canEdit && (
                            <button type="button" className="row-menu-item" role="menuitem" onClick={() => { setMenuFor(null); onEdit(contact); }}>
                              <Icon name="edit" size={14} /> Editar contato
                            </button>
                          )}
                          {canDelete && (
                            <button type="button" className="row-menu-item is-danger" role="menuitem" onClick={() => { setMenuFor(null); onDelete(contact); }}>
                              <Icon name="trash" size={14} /> Excluir contato
                            </button>
                          )}
                        </span>
                      )}
                    </span>
                  </div>
                  {isExpanded && (
                    <div className="expand is-ready">
                      <div className="expand-inner">
                        <div>
                          <div className="xlabel">Resumo</div>
                          <div className="xrow"><span className="k">Empresa</span><span className="v">{contact.company?.razao ?? 'Sem empresa'}</span></div>
                          <div className="xrow"><span className="k">Origem</span><span className="v">{contact.origin || 'Direto'}{contact.isTest ? ' — contato de teste (Criar contato de teste), não é lead real' : ''}</span></div>
                          <div className="xrow"><span className="k">Valor em aberto</span><span className="v num">{(dealsByContact.get(contact.id) ?? []).filter((d) => d.status === 'OPEN').length ? moneyCents((dealsByContact.get(contact.id) ?? []).filter((d) => d.status === 'OPEN').reduce((s, d) => s + d.valueCents, 0)) : '—'}</span></div>
                        </div>
                        <div>
                          <div className="xlabel">Último contato</div>
                          <p className="xnote"><b>{lastTouchLabel(contact)}</b>{contact.lastTouch?.summary ? <><br />{contact.lastTouch.summary}</> : null}</p>
                        </div>
                        <div>
                          <div className="xlabel">Próxima ação</div>
                          <p className="xnote">
                            {follow ? <>Seguir <span className={follow.overdue ? 'x-overdue' : undefined}>{follow.main.toLowerCase()}</span> ({follow.sub})</> : 'Sem follow-up agendado.'}
                          </p>
                          <div className="xactions">
                            {contact.isTest ? (
                              <span className="btn btn-secondary btn-sm" role="note" title="Contato de teste: número reservado, sem WhatsApp real">
                                <Icon name="whatsapp" size={15} />Sem WhatsApp (teste)
                              </span>
                            ) : (
                              <a className="btn btn-primary btn-sm" href={waHref(contact.phone)} target="_blank" rel="noreferrer"
                                onClick={() => { void onRecordTouch(contact, 'WhatsApp'); }}>
                                <Icon name="whatsapp" size={15} />WhatsApp
                              </a>
                            )}
                            <a className="btn btn-secondary btn-sm" href={`tel:${digits(contact.phone)}`}
                              onClick={() => { void onRecordTouch(contact, 'Ligação'); }}>
                              <Icon name="phone" size={15} />Ligar
                            </a>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                  {menuFor && (
                    <button type="button" className="row-menu-scrim" aria-label="Fechar menu" onClick={(e) => { e.stopPropagation(); setMenuFor(null); }} />
                  )}
                </div>
              );
            })
          )}
        </div>
        <footer className="foot">
          <span className="tabular-nums">{items.length ? `${rangeFrom}–${rangeTo} de ${items.length}` : '0 de 0'}</span>
          <span className="spacer" />
          <label>Itens por página
            <select className="field-control page-size" value={pageSize} onChange={(e) => setPageSize(Number(e.target.value))} aria-label="Itens por página">
              {[25, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <button type="button" disabled={safePage <= 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>Anterior</button>
          <button type="button" disabled={safePage >= pageCount - 1} onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}>Próximo</button>
        </footer>
        </section>
        {detailSlot}
      </div>
    </>
  );
}
