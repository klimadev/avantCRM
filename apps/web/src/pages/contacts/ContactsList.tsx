import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ContactDto, DealDto, FunnelDto, TouchChannel } from '@avantcrm/contracts';
import { formatDocument } from '@avantcrm/contracts';
import { Icon } from '../../components/Icon';
import { Button } from '@/components/ui/button';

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
  if (!contact.lastTouch) return false;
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

export function ContactsList({ contacts, deals, funnels, currentUserId, canCreate, canEdit = false, canDelete = false, ownerOptions = [], onSelect, onOpenCreate, onMoveDeal, onRecordTouch, onToast, onEdit, onDelete, onReassign, toolbarSlot, detailSlot }: ContactsListProps) {
  const [detailOpen, setDetailOpen] = useState(true);
  const [mobile, setMobile] = useState(() => typeof window === 'undefined' ? true : window.innerWidth < 768);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setMobile(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const [view, setView] = useState<ContactsView>('todos');
  const [pageSize, setPageSize] = useState(25);
  const [page, setPage] = useState(0);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [compact, setCompact] = useState(false);
  const [moving, setMoving] = useState<string | null>(null);
  const [reassigning, setReassigning] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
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
      <div className="flex flex-wrap gap-1 overflow-x-auto pb-1" role="tablist" aria-label="Views de contatos" ref={viewsRef}>
        <span ref={indRef} className="h-[2px] bg-primary rounded-full hidden md:block transition-all" aria-hidden="true" />
        {VIEWS.map((item, idx) => (
          <button key={item.key} type="button" role="tab" aria-selected={view === item.key}
            ref={(el) => { btnRefs.current[idx] = el; }}
            className={`px-3 py-1 rounded-md text-xs font-medium border transition-all whitespace-nowrap ${view === item.key ? 'bg-primary text-primary-foreground border-primary' : 'border-transparent text-muted-foreground hover:text-foreground hover:bg-muted'}`}
            onClick={() => setView(item.key)}>
            {item.label}<span className="text-xs tabular-nums ml-1 opacity-60">· {viewCounts[item.key]}</span>
          </button>
        ))}
        {/* Distill (rodada 2): o "+ view" era um placebo ("em breve") — removido.
          Views reais nascem dos filtros abaixo; sem botão fake na interface. */}
      </div>

      {/* Linha da imagem: busca · Filtros · densidade · "N contatos".
          A página injeta busca/filtros (toolbarSlot); densidade e contagem
          moram aqui, na MESMA linha — sem toolbar duplicada. */}
      <div className="flex flex-wrap items-center gap-3 text-xs border-b border-border pb-3 mb-3">
        {toolbarSlot}
        <button type="button" className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-border text-muted-foreground hover:text-primary hover:bg-muted hover:border-primary transition-colors" aria-pressed={compact} title={compact ? 'Confortável' : 'Compacta'}
          aria-label="Alternar densidade" onClick={() => setCompact((v) => !v)}>
          <Icon name="rows" size={16} />
        </button>
        <span className="tabular-nums font-medium text-ink-900" aria-live="polite">{items.length} contato{items.length === 1 ? '' : 's'}</span>
        {selected.size > 0 && <span className="tabular-nums font-medium text-destructive">{selected.size} selecionado{selected.size === 1 ? '' : 's'}</span>}
      </div>

        <div className={`grid gap-4 ${detailSlot ? (mobile ? 'grid-cols-1' : 'lg:grid-cols-[1fr_420px]') : 'grid-cols-1'}`}>
        <section className="border border-border rounded-lg bg-card p-4" aria-label="Lista de contatos">
        <div className="grid grid-cols-12 gap-2 items-center border-b border-border pb-2 mb-3 font-medium text-xs text-muted-foreground px-2" aria-hidden="true">
          <span className="col-span-1"><input type="checkbox" checked={pageItems.length > 0 && pageItems.every((c) => selected.has(c.id))} onChange={toggleAll} aria-label="Selecionar todos" /></span>
          <span className="col-span-3">Contato</span>
          <span className="col-span-2">Etapa</span>
          <span className="col-span-2">Último</span>
          <span className="col-span-2">Follow-up</span>
          <span className="col-span-1">Resp.</span>
          <span className="col-span-1 text-right">Ações</span>
        </div>
        <div className="space-y-1" id="listWrap">
          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <p className="text-muted-foreground text-sm">Nenhum contato nesta view ainda.</p>
              <p>Troque de view ou cadastre o primeiro contato.</p>
              {canCreate && (
                <div className="mt-4 flex justify-center">
                  <Button type="button" onClick={onOpenCreate} className="px-4 py-2"><Icon name="plus" size={14} className="mr-2" />Novo contato</Button>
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
                <div className="group border-b border-border/50 last:border-0" data-id={contact.id} key={contact.id}>
                  <div className={`grid grid-cols-12 gap-2 items-center p-2 rounded-lg cursor-pointer transition-colors ${isExpanded ? 'bg-muted' : 'hover:bg-muted'}`} role="button" tabIndex={0}
                    aria-expanded={isExpanded} title="Clique para expandir"
                    onClick={(e) => {
                      if ((e.target as HTMLElement).closest('input,select,button,a')) return;
                      onSelect(contact);
                      setExpandedId(isExpanded ? null : contact.id);
                    }}
                    onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) { e.preventDefault(); onSelect(contact); setExpandedId(isExpanded ? null : contact.id); } }}>
                    <span className="col-span-1">
                      <input type="checkbox" checked={selected.has(contact.id)}
                        onChange={() => setSelected((prev) => { const n = new Set(prev); if (n.has(contact.id)) n.delete(contact.id); else n.add(contact.id); return n; })}
                        aria-label={`Selecionar ${contact.name}`} />
                    </span>
                    <span className="col-span-3 flex items-center gap-2 min-w-0">
                      <span className={`flex h-8 w-8 items-center justify-center rounded-full bg-muted text-muted-foreground font-medium shrink-0 ${isExpanded ? 'bg-primary text-primary-foreground' : ''}`} aria-hidden="true">{initials(contact.name)}</span>
                      <span className="flex flex-col gap-0.5 min-w-0">
                        <span className="font-medium text-ink-900 truncate">{contact.name}</span>
                        <span className="text-xs text-muted-foreground truncate">{companyLine}</span>
                      </span>
                    </span>
                    <span className="col-span-2" onClick={(e) => { if ((e.target as HTMLElement).closest('select')) e.stopPropagation(); }}>
                      {deal && funnel ? (
                        <select className="border border-border rounded-lg px-2 py-1 bg-background text-xs w-full truncate" value={deal.stageId} disabled={moving === deal.id}
                          aria-label={`Etapa de ${contact.name}`}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => { void handleStage(contact, e.target.value); }}>
                          {funnel.stages.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                        </select>
                      ) : (
                        <span className="text-xs text-muted-foreground">Sem negócio</span>
                      )}
                    </span>
                    <span className="col-span-2 text-xs text-muted-foreground tabular-nums truncate">{lastTouchLabel(contact)}</span>
                    <span className={`col-span-2 flex items-center gap-1 ${follow?.overdue ? 'text-destructive' : 'text-muted-foreground'}`}>
                      {follow ? (
                        <>
                          <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${follow.overdue ? 'bg-destructive' : 'hidden'}`} aria-hidden="true" />
                          <span className="text-xs font-medium truncate">{follow.main} <span className="text-xs text-muted-foreground">{follow.sub}</span></span>
                        </>
                      ) : <span className="text-xs text-muted-foreground">—</span>}
                    </span>
                    <span className="col-span-1 text-xs truncate" onClick={(e) => { if ((e.target as HTMLElement).closest('select')) e.stopPropagation(); }}>
                      {canEdit && ownerOptions.length > 0 ? (
                        <select className="border border-border rounded-lg px-2 py-1 bg-background text-xs w-full truncate" value={contact.ownerId} disabled={reassigning === contact.id}
                          aria-label={`Responsável de ${contact.name}`}
                          title="Trocar responsável"
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => { void handleReassign(contact, e.target.value); }}>
                          {ownerName ? null : <option value={contact.ownerId}>Sem responsável</option>}
                          {ownerOptions.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                        </select>
                      ) : ownerName ? (
                        <span className="text-xs font-medium text-ink-900 truncate" title={ownerName}>{ownerName}</span>
                      ) : '—'}
                    </span>
                    <span className="col-span-1 flex items-center justify-end gap-1 relative">
                      <a className="inline-flex items-center justify-center h-8 w-8 rounded-full bg-success/10 text-success hover:bg-success/20 transition-colors shrink-0" href={waHref(contact.phone)} target="_blank" rel="noreferrer"
                        aria-label={`WhatsApp de ${contact.name}`} title="WhatsApp"
                        onClick={() => { void onRecordTouch(contact, 'WhatsApp'); }}>
                        <Icon name="whatsapp" size={16} />
                      </a>
                      <button type="button" className="inline-flex items-center justify-center h-8 w-8 rounded-full border border-border text-muted-foreground hover:bg-muted hover:text-primary transition-colors shrink-0" aria-label={`Mais ações de ${contact.name}`} aria-haspopup="menu" aria-expanded={menuFor === contact.id}
                        onClick={(e) => { e.stopPropagation(); setMenuFor(menuFor === contact.id ? null : contact.id); }}>
                        <Icon name="more" size={16} />
                      </button>
                      {menuFor === contact.id && (
                        <span className="absolute right-0 top-full mt-2 w-48 bg-popover border border-border rounded-md shadow-lg p-1 z-50" role="menu" aria-label={`Ações de ${contact.name}`} onClick={(e) => e.stopPropagation()}>
                          <button type="button" className="flex w-full items-center gap-2 px-3 py-2 text-sm text-left hover:bg-accent transition-colors" role="menuitem" onClick={() => { setMenuFor(null); onSelect(contact); setExpandedId(contact.id); }}>
                            <Icon name="eye" size={14} /> Abrir detalhe
                          </button>
                          {canEdit && (
                            <button type="button" className="flex w-full items-center gap-2 px-3 py-2 text-sm text-left hover:bg-accent transition-colors" role="menuitem" onClick={() => { setMenuFor(null); onEdit(contact); }}>
                              <Icon name="edit" size={14} /> Editar contato
                            </button>
                          )}
                          {canDelete && (
                            <button type="button" className="flex w-full items-center gap-2 px-3 py-2 text-sm text-left hover:bg-destructive hover:text-destructive-foreground transition-colors text-destructive" role="menuitem" onClick={() => { setMenuFor(null); onDelete(contact); }}>
                              <Icon name="trash" size={14} /> Excluir contato
                            </button>
                          )}
                        </span>
                      )}
                    </span>
                  </div>
                  {isExpanded && (
                    <div className="col-span-12 mt-2 border border-border rounded-lg bg-card p-3">
                      <div className="grid grid-cols-2 gap-4 pt-3">
                        <div>
                          <div className="col-span-2 text-xs font-medium text-muted-foreground mb-2">Resumo</div>
                          <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs"><span className="text-muted-foreground">Empresa</span><span className="text-ink-900">{contact.company?.razao ?? 'Sem empresa'}</span></div>
                          <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs"><span className="text-muted-foreground">Origem</span><span className="text-ink-900">{contact.origin || 'Direto'}</span></div>
                          <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs"><span className="text-muted-foreground text-xs">Valor em aberto</span><span className="text-ink-900 tabular-nums">{(dealsByContact.get(contact.id) ?? []).filter((d) => d.status === 'OPEN').length ? moneyCents((dealsByContact.get(contact.id) ?? []).filter((d) => d.status === 'OPEN').reduce((s, d) => s + d.valueCents, 0)) : '—'}</span></div>
                        </div>
                        <div>
                          <div className="col-span-2 text-xs font-medium text-muted-foreground mb-2 mt-4">Último contato</div>
                          <p className="text-xs text-muted-foreground leading-relaxed"><span className="font-medium">{lastTouchLabel(contact)}</span><br />{contact.lastTouch?.summary || 'Toque registrado pelo detalhe do contato.'}</p>
                        </div>
                        <div>
                          <div className="col-span-2 text-xs font-medium text-muted-foreground mb-2">Próxima ação</div>
                          <p className="text-muted-foreground truncate">
                            {follow ? <>Seguir <span className={follow.overdue ? 'text-destructive' : undefined}>{follow.main.toLowerCase()}</span> ({follow.sub})</> : 'Sem follow-up agendado.'}
                          </p>
                          <div className="flex gap-2">
                            <a className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md border border-transparent bg-primary text-primary-foreground hover:bg-primary/90 transition-colors" href={waHref(contact.phone)} target="_blank" rel="noreferrer"
                              onClick={() => { void onRecordTouch(contact, 'WhatsApp'); }}>
                              <Icon name="whatsapp" size={15} />WhatsApp
                            </a>
                            <a className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md border border-transparent bg-transparent text-muted-foreground hover:bg-muted hover:text-primary transition-colors" href={`tel:${digits(contact.phone)}`}
                              onClick={() => { void onRecordTouch(contact, 'Ligação'); }}>
                              <Icon name="phone" size={15} />Ligar
                            </a>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                  {menuFor && (
                    <button type="button" className="fixed inset-0 z-40" aria-label="Fechar menu" onClick={(e) => { e.stopPropagation(); setMenuFor(null); }} />
                  )}
                </div>
              );
            })
          )}
        </div>
        <footer className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-border text-xs">
          <span className="tabular-nums">{items.length ? `${rangeFrom}–${rangeTo} de ${items.length}` : '0 de 0'}</span>
          <div className="flex items-center gap-3 ml-auto">
            <label className="flex items-center gap-2 text-muted-foreground">Itens por página
              <select className="border border-border rounded-lg px-2 py-1 bg-background text-xs" value={pageSize} onChange={(e) => setPageSize(Number(e.target.value))} aria-label="Itens por página">
                {[25, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <Button variant="outline" size="sm" type="button" disabled={safePage <= 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>Anterior</Button>
            <Button variant="outline" size="sm" type="button" disabled={safePage >= pageCount - 1} onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}>Próximo</Button>
          </div>
        </footer>
        </section>
        {detailSlot && (
          mobile && detailOpen ? (
            <div className="fixed inset-0 z-50 flex flex-col bg-card shadow-lg">
              <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-background shrink-0">
                <h3 className="text-sm font-semibold text-ink-950">Detalhe do contato</h3>
                <button type="button" className="-mr-1 p-1.5 text-ink-400 hover:text-ink-950" aria-label="Fechar detalhe" onClick={() => setDetailOpen(false)}>
                  <Icon name="close" size={16} />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-4">{detailSlot}</div>
            </div>
          ) : (
            <div>{detailSlot}</div>
          )
        )}
      </div>
    </>
  );
}
