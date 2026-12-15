import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CompanyDto, ContactDto, ContactProfileDto, CreateContactInput, DocumentType, EquipeOverviewDto, UpdateContactInput } from '@avantcrm/contracts';
import { formatDocument } from '@avantcrm/contracts';
import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { Sheet } from '../components/Sheet';
import { EmptyState, ErrorState, LoadingSkeleton } from '../components/Ui';
import { useAuth } from '../auth/auth-context';
import { apiRequest, apiUrl, errorMessage } from '../lib/api';
import '../styles/contacts.css';

type ViewKey = 'todos' | 'meus' | 'leads' | 'clientes';
type Density = 'comfortable' | 'compact';
type Kind = 'PF' | 'PF_EMPRESA' | 'PJ_EMPRESA';

interface Filters { type: 'Todos' | ContactDto['type']; ownerId: string; companyId: string; hasDocument: '' | 'sim' | 'nao'; }

const EMPTY_FILTERS: Filters = { type: 'Todos', ownerId: '', companyId: '', hasDocument: '' };
// Ordem dos grupos do painel ancorado (protótipo): Atributo → opções com contagem real.
const FILTER_GROUPS: { key: 'type' | 'ownerId' | 'companyId' | 'hasDocument'; label: string }[] = [
  { key: 'ownerId', label: 'Responsável' },
  { key: 'companyId', label: 'Empresa' },
  { key: 'type', label: 'Tipo' },
  { key: 'hasDocument', label: 'Documento' },
];
function filterValue(f: Filters, key: (typeof FILTER_GROUPS)[number]['key']): string {
  return key === 'type' ? f.type : f[key];
}
function withFilterValue(f: Filters, key: (typeof FILTER_GROUPS)[number]['key'], value: string): Filters {
  if (key === 'type') return { ...f, type: value === 'Todos' ? 'Todos' : (value as ContactDto['type']) };
  if (key === 'hasDocument') return { ...f, hasDocument: value as Filters['hasDocument'] };
  return { ...f, [key]: value };
}
function isFilterSet(f: Filters, key: (typeof FILTER_GROUPS)[number]['key']): boolean {
  return key === 'type' ? f.type !== 'Todos' : f[key] !== '';
}
function filterOptionCount(list: ContactDto[], key: (typeof FILTER_GROUPS)[number]['key'], value: string): number {
  return list.filter((c) => {
    if (key === 'ownerId') return value === '__none__' ? !c.ownerName?.trim() : c.ownerId === value;
    if (key === 'companyId') return value === '__none__' ? !c.companyPjId : c.companyPjId === value;
    if (key === 'type') return value === 'Todos' || c.type === value;
    if (key === 'hasDocument') return value === '' || (value === 'sim' ? !!docOf(c) : !docOf(c));
    return true;
  }).length;
}
const VIEWS: { key: ViewKey; label: string }[] = [
  { key: 'todos', label: 'Todos' },
  { key: 'meus', label: 'Meus contatos' },
  { key: 'leads', label: 'Leads' },
  { key: 'clientes', label: 'Clientes' },
];

function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toLocaleUpperCase('pt-BR');
}
function digits(value: string): string { return value.replace(/\D/g, ''); }
function docOf(contact: ContactDto): { type: DocumentType; formatted: string } | null {
  if (!contact.documentType) return null;
  const raw = contact.documentType === 'CNPJ' ? contact.cnpj : contact.cpf;
  if (!raw) return null;
  return { type: contact.documentType, formatted: formatDocument(contact.documentType, raw) };
}
function money(cents: number): string {
  return cents.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}
const DEAL_STATUS_LABEL: Record<ContactProfileDto['deals'][number]['status'], string> = {
  OPEN: 'Aberto',
  WON: 'Ganho',
  LOST: 'Perdido',
  ARCHIVED: 'Arquivado',
};
function waHref(phone: string): string {
  const d = digits(phone);
  return `https://wa.me/${d.startsWith('55') && d.length > 11 ? d : `55${d}`}`;
}

export function ContactsPage() {
  const { user } = useAuth();
  const [contacts, setContacts] = useState<ContactDto[] | null>(null);
  const [companies, setCompanies] = useState<CompanyDto[]>([]);
  const [members, setMembers] = useState<EquipeOverviewDto['members']>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');
  const [view, setView] = useState<ViewKey>('todos');
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [draft, setDraft] = useState<Filters | null>(null);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [detailId, setDetailId] = useState<string | null>(null);
  const [profile, setProfile] = useState<{ id: string; value: ContactProfileDto } | null>(null);
  const [profileError, setProfileError] = useState<{ id: string; message: string } | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [density, setDensity] = useState<Density>(() => {
    try { return localStorage.getItem('avant-contacts-density') === 'compact' ? 'compact' : 'comfortable'; } catch { return 'comfortable'; }
  });
  const [createOpen, setCreateOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<ContactDto[] | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const viewsRef = useRef<HTMLDivElement | null>(null);
  const viewBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const indicatorRef = useRef<HTMLSpanElement | null>(null);
  const filtersBtnRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [fpQ, setFpQ] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState<ReadonlySet<string>>(new Set());
  // Indicador deslizante das views (protótipo: #viewIndicator, 220ms).
  useEffect(() => {
    const ind = indicatorRef.current;
    const idx = VIEWS.findIndex((v) => v.key === view);
    const btn = viewBtnRefs.current[idx];
    if (!ind || !btn) return;
    ind.style.left = `${btn.offsetLeft}px`;
    ind.style.width = `${btn.offsetWidth}px`;
  }, [view, contacts]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4200);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.allSettled([
      apiRequest<ContactDto[]>('/api/contacts', { signal: controller.signal }),
      apiRequest<CompanyDto[]>('/api/companies', { signal: controller.signal }),
      apiRequest<EquipeOverviewDto>('/api/equipe', { signal: controller.signal }),
    ]).then(([contactsResult, companiesResult, equipeResult]) => {
      if (controller.signal.aborted) return;
      if (contactsResult.status === 'fulfilled') setContacts(contactsResult.value); else setError(errorMessage(contactsResult.reason));
      if (companiesResult.status === 'fulfilled') setCompanies(companiesResult.value);
      if (equipeResult.status === 'fulfilled') setMembers(equipeResult.value.members);
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    if (!detailId) return;
    const id = detailId;
    const controller = new AbortController();
    apiRequest<ContactProfileDto>(`/api/contacts/${encodeURIComponent(id)}`, { signal: controller.signal })
      .then((value) => { setProfile({ id, value }); setProfileError(null); })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === 'AbortError') return;
        setProfileError({ id, message: errorMessage(reason) });
      });
    return () => controller.abort();
  }, [detailId, attempt]);
  const currentProfile = profile && profile.id === detailId ? profile.value : null;
  const currentProfileError = profileError && profileError.id === detailId ? profileError.message : null;

  const reload = useCallback(() => { setLoading(true); setError(null); setAttempt((v) => v + 1); }, []);

  const ownerOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of contacts ?? []) if (c.ownerName) map.set(c.ownerId, c.ownerName);
    for (const m of members) map.set(m.id, m.name);
    return [...map.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [contacts, members]);

  const viewFiltered = useCallback((list: ContactDto[], active: ViewKey) => list.filter((c) => {
    if (active === 'meus') return user ? c.ownerId === user.id : false;
    if (active === 'leads') return c.type === 'Lead';
    if (active === 'clientes') return c.type === 'Cliente';
    return true;
  }), [user]);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase('pt-BR');
    const digitsQuery = digits(normalized);
    let list = viewFiltered(contacts ?? [], view);
    list = list.filter((c) => {
      if (filters.type !== 'Todos' && c.type !== filters.type) return false;
      if (filters.ownerId === '__none__') { if (c.ownerName?.trim()) return false; }
      else if (filters.ownerId && c.ownerId !== filters.ownerId) return false;
      if (filters.companyId && c.companyPjId !== filters.companyId) return false;
      if (filters.hasDocument === 'sim' && !docOf(c)) return false;
      if (filters.hasDocument === 'nao' && docOf(c)) return false;
      if (!normalized) return true;
      const doc = docOf(c);
      const rawDocs = [c.cpf, c.cnpj].filter((v): v is string => !!v);
      return [
        c.name, c.email, c.phone, c.roleTitle,
        c.company?.razao ?? '', c.company?.segment ?? '', doc?.formatted ?? '',
      ].some((v) => v.toLocaleLowerCase('pt-BR').includes(normalized))
        || (digitsQuery.length >= 3 && rawDocs.some((v) => v.includes(digitsQuery)));
    });
    return list;
  }, [contacts, view, viewFiltered, filters, query]);

  const chips: { label: string; clear: () => void }[] = [];
  if (filters.type !== 'Todos') chips.push({ label: `Tipo: ${filters.type}`, clear: () => setFilters((f) => ({ ...f, type: 'Todos' })) });
  if (filters.ownerId) chips.push({ label: filters.ownerId === '__none__' ? 'Responsável: Sem responsável' : `Responsável: ${ownerOptions.find((o) => o.id === filters.ownerId)?.name ?? '—'}`, clear: () => setFilters((f) => ({ ...f, ownerId: '' })) });
  if (filters.companyId) chips.push({ label: `Empresa: ${companies.find((c) => c.id === filters.companyId)?.razao ?? '—'}`, clear: () => setFilters((f) => ({ ...f, companyId: '' })) });
  if (filters.hasDocument) chips.push({ label: filters.hasDocument === 'sim' ? 'Com documento' : 'Sem documento', clear: () => setFilters((f) => ({ ...f, hasDocument: '' })) });

  const clearAll = useCallback(() => { setFilters(EMPTY_FILTERS); setQuery(''); setView('todos'); }, []);

  const toggleSelect = (id: string) => setSelected((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const allFilteredSelected = filtered.length > 0 && filtered.every((c) => selected.has(c.id));
  const toggleAll = () => setSelected(allFilteredSelected ? new Set() : new Set(filtered.map((c) => c.id)));

  const applyDensity = (value: Density) => {
    setDensity(value);
    try { localStorage.setItem('avant-contacts-density', value); } catch { /* sem storage */ }
  };

  const canCreate = user?.role.permissions.includes('vendas.create') ?? false;
  const canDelete = user?.role.permissions.includes('vendas.archive') ?? false;

  async function handleDelete() {
    if (!confirmDelete) return;
    const targets = confirmDelete;
    let failed = 0;
    for (const target of targets) {
      try { await apiRequest<void>(`/api/contacts/${encodeURIComponent(target.id)}`, { method: 'DELETE' }); }
      catch { failed += 1; }
    }
    setConfirmDelete(null);
    setSelected(new Set());
    if (detailId && targets.some((t) => t.id === detailId)) setDetailId(null);
    reload();
    showToast(failed === 0
      ? targets.length === 1 ? `${targets[0]!.name} excluído.` : `${targets.length} contatos excluídos.`
      : failed === targets.length ? 'Não foi possível excluir. Contatos com negócios vinculados são mantidos.'
        : `${targets.length - failed} excluídos; ${failed} mantidos (negócios vinculados).`);
  }

  const closePanel = useCallback(() => {
    setDraft(null);
    filtersBtnRef.current?.focus();
  }, []);
  // ESC descarta o rascunho e devolve o foco ao botão Filtros (protótipo).
  useEffect(() => {
    if (!draft) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') closePanel(); };
    document.addEventListener('keydown', onKey);
    const onPointer = (event: MouseEvent) => {
      const panel = panelRef.current;
      if (!panel) return;
      const target = event.target as Node | null;
      if (target && !panel.contains(target) && !filtersBtnRef.current?.contains(target)) closePanel();
    };
    document.addEventListener('mousedown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onPointer);
    };
  }, [draft, closePanel]);

  function openFilters() { setFpQ(''); setCollapsedGroups(new Set()); setDraft({ ...filters }); }
  function applyDraft() { if (draft) setFilters(draft); setDraft(null); filtersBtnRef.current?.focus(); }
  function toggleGroup(key: string) {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  }
  // Opções de um grupo com contagem real (viewFiltered + busca, sem os filtros).
  function groupOptionsFor(key: (typeof FILTER_GROUPS)[number]['key']): { value: string; label: string }[] {
    if (key === 'ownerId') {
      return [
        ...ownerOptions.map((o) => ({ value: o.id, label: o.name })),
        { value: '__none__', label: 'Sem responsável' },
        { value: '', label: 'Todos' },
      ];
    }
    if (key === 'companyId') {
      return [
        ...companies.map((c) => ({ value: c.id, label: c.razao })),
        { value: '__none__', label: 'Sem empresa' },
        { value: '', label: 'Todas' },
      ];
    }
    if (key === 'type') return [
      { value: 'Lead', label: 'Lead' },
      { value: 'Cliente', label: 'Cliente' },
      { value: 'Todos', label: 'Todos' },
    ];
    return [
      { value: 'sim', label: 'Com documento' },
      { value: 'nao', label: 'Sem documento' },
      { value: '', label: 'Todos' },
    ];
  }
  const panelBase = useMemo(() => {
    const base = viewFiltered(contacts ?? [], view);
    const normalized = fpQ.trim().toLocaleLowerCase('pt-BR');
    const digitsQuery = digits(normalized);
    if (!normalized) return base;
    return base.filter((c) => {
      const doc = docOf(c);
      const rawDocs = [c.cpf, c.cnpj].filter((v): v is string => !!v);
      return [
        c.name, c.email, c.phone, c.roleTitle,
        c.company?.razao ?? '', c.company?.segment ?? '', doc?.formatted ?? '',
      ].some((v) => v.toLocaleLowerCase('pt-BR').includes(normalized))
        || (digitsQuery.length >= 3 && rawDocs.some((v) => v.includes(digitsQuery)));
    });
  }, [contacts, view, viewFiltered, fpQ]);
  const draftActiveCount = draft ? FILTER_GROUPS.filter((g) => isFilterSet(draft, g.key)).length : 0;
  const draftDirty = draft !== null && FILTER_GROUPS.some((g) => filterValue(draft, g.key) !== filterValue(filters, g.key));

  const detailContact = currentProfile?.contact ?? (contacts ?? []).find((c) => c.id === detailId) ?? null;

  if (loading && !contacts) return <LoadingSkeleton variant="table" />;
  if (error && !contacts) return <ErrorState message={error} onRetry={reload} />;

  const bulkList = (contacts ?? []).filter((c) => selected.has(c.id));

  return (
    <div className="contacts-page">
      <div className="contacts-head">
        <div className="contacts-head-copy">
          <h2>Contatos <span className="contacts-count tabular-nums">· {contacts?.length ?? 0}</span></h2>
          <p className="contacts-head-sub">Quem está na carteira e quem responde a quem.</p>
        </div>
        {canCreate && <button type="button" className="button button-primary" onClick={() => setCreateOpen(true)}><Icon name="plus" size={15} />Novo contato</button>}
      </div>

      <div className="contacts-views" role="tablist" aria-label="Visões de contatos" ref={viewsRef}>
        <span ref={indicatorRef} className="contacts-view-indicator" aria-hidden="true" />
        {VIEWS.map((item, idx) => (
          <button key={item.key} type="button" role="tab" aria-selected={view === item.key}
            ref={(el) => { viewBtnRefs.current[idx] = el; }}
            className={`contacts-view${view === item.key ? ' is-active' : ''}`}
            onClick={() => setView(item.key)}>
            {item.label} <span className="contacts-view-count tabular-nums">· {viewFiltered(contacts ?? [], item.key).length}</span>
          </button>
        ))}
      </div>

      <div className="contacts-toolbar-zone">
        {selected.size > 0 ? (
          <div className="contacts-bulkbar" role="region" aria-label="Ações em massa">
            <span className="tabular-nums contacts-bulk-count">{selected.size} selecionado{selected.size === 1 ? '' : 's'}</span>
            <span className="contacts-bulk-actions">
              <a className="contacts-bulkbtn contacts-bulk-primary" href={apiUrl('/api/base/export/csv?entity=contacts')} download><Icon name="download" size={14} />Exportar contatos</a>
              {canDelete && <button type="button" className="contacts-bulkbtn is-danger" onClick={() => setConfirmDelete(bulkList)}><Icon name="trash" size={14} />Excluir</button>}
              <button type="button" className="contacts-bulkbtn contacts-bulk-ghost" onClick={() => setSelected(new Set())}>Limpar seleção</button>
            </span>
          </div>
        ) : (
          <div className="contacts-toolbar">
            <label className="search-field contacts-search"><span className="sr-only">Buscar contatos</span><Icon name="search" size={16} />
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar por nome, telefone, e-mail ou CPF/CNPJ..." aria-label="Buscar contatos" />
            </label>
            <span className="contacts-filters-anchor">
              <button ref={filtersBtnRef} type="button"
                className={`contacts-filters-btn${chips.length > 0 ? ' has-active' : ''}${draft ? ' is-open' : ''}`}
                onClick={() => { if (draft) closePanel(); else openFilters(); }}
                aria-haspopup="true" aria-expanded={draft !== null} aria-controls="contacts-filter-panel"
                aria-label={chips.length > 0 ? `Filtros (${chips.length} ativos)` : 'Filtros'}>
                <Icon name="filter" size={15} />Filtros
                {chips.length > 0 && <span className="contacts-fb-badge tabular-nums" aria-hidden="true">{chips.length}</span>}
              </button>
              {draft && (
                <div ref={panelRef} id="contacts-filter-panel" className="contacts-filterpanel" role="dialog" aria-label="Filtros">
                  <div className="fp2-head">
                    <span className="fp2-title">Filtros
                      {draftActiveCount > 0 && (
                        <button type="button" className="fp2-countpill tabular-nums" title="Limpar filtros" aria-label="Limpar filtros do rascunho"
                          onClick={() => setDraft(EMPTY_FILTERS)}><span>{draftActiveCount}</span><Icon name="close" size={11} /></button>
                      )}
                    </span>
                    <button type="button" className="fp2-iconbtn" aria-label="Fechar filtros" onClick={closePanel}><Icon name="close" size={15} /></button>
                  </div>
                  <div className="fp2-searchwrap">
                    <label className="search-field contacts-fp-search"><span className="sr-only">Buscar atributos</span><Icon name="search" size={15} />
                      <input type="search" value={fpQ} onChange={(e) => setFpQ(e.target.value)} placeholder="Buscar atributos..." aria-label="Buscar atributos" />
                    </label>
                  </div>
                  <div className="fp2-body">
                    {FILTER_GROUPS.map((group) => {
                      const options = groupOptionsFor(group.key).filter((o) => o.label.toLocaleLowerCase('pt-BR').includes(fpQ.trim().toLocaleLowerCase('pt-BR')));
                      const collapsed = collapsedGroups.has(group.key);
                      const groupSet = isFilterSet(draft, group.key);
                      return (
                        <div key={group.key} className={`fp2-group${collapsed ? ' is-collapsed' : ''}`}>
                          <div className="fp2-grouphead">
                            <button type="button" className="fp2-grouptoggle" aria-expanded={!collapsed} onClick={() => toggleGroup(group.key)}>
                              <span>{group.label}</span>
                              <span className="fp2-chev" aria-hidden="true"><Icon name="chevron-down" size={15} /></span>
                            </button>
                            {groupSet && (
                              <button type="button" className="fp2-groupclear tabular-nums" aria-label={`Limpar filtro ${group.label}`}
                                onClick={() => setDraft((prev) => (prev ? withFilterValue(prev, group.key, group.key === 'type' ? 'Todos' : '') : prev))}>
                                <Icon name="close" size={11} />Limpar
                              </button>
                            )}
                          </div>
                          {!collapsed && (
                            <div className="fp2-groupbody" role="radiogroup" aria-label={group.label}>
                              {options.map((option) => {
                                const checked = filterValue(draft, group.key) === option.value;
                                const count = filterOptionCount(panelBase, group.key, option.value);
                                return (
                                  <label key={option.value || '__all__'} className={`fp2-opt${checked ? ' is-checked' : ''}`}>
                                    <input type="radio" className="fp2-radio" name={`contacts-filter-${group.key}`} checked={checked}
                                      onChange={() => setDraft((prev) => (prev ? withFilterValue(prev, group.key, option.value) : prev))} />
                                    <span className="fp2-olabel">{option.label}</span>
                                    <span className="fp2-ocount tabular-nums">{count}</span>
                                  </label>
                                );
                              })}
                              {options.length === 0 && <p className="fp2-noopt">Nenhum atributo encontrado.</p>}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <div className="fp2-foot">
                    <button type="button" className="button button-quiet" onClick={() => setDraft(EMPTY_FILTERS)}>Limpar</button>
                    <button type="button" className="button button-primary" disabled={!draftDirty} onClick={applyDraft}>Aplicar</button>
                  </div>
                </div>
              )}
            </span>
            <button type="button" className="contacts-density-btn" aria-pressed={density === 'compact'}
              aria-label={density === 'compact' ? 'Densidade confortável' : 'Alternar densidade'}
              title={density === 'compact' ? 'Confortável' : 'Compacta'}
              onClick={() => applyDensity(density === 'compact' ? 'comfortable' : 'compact')}>
              <span className="sr-only">{density === 'compact' ? 'Confortável' : 'Compacta'}</span><Icon name="list" size={16} />
            </button>
            <span className="contacts-result-count tabular-nums" aria-live="polite">{filtered.length} contato{filtered.length === 1 ? '' : 's'}</span>
          </div>
        )}
        {chips.length > 0 && (
          <div className="contacts-chips" aria-label="Filtros ativos">
            {chips.map((chip) => (
              <span key={chip.label} className="contacts-chip">
                <span>{chip.label}</span>
                <button type="button" className="contacts-chip-x" onClick={chip.clear} aria-label={`Remover filtro ${chip.label}`}><Icon name="close" size={12} /></button>
              </span>
            ))}
            <button type="button" className="contacts-chip-clear" onClick={clearAll}>Limpar tudo</button>
          </div>
        )}
      </div>

      {error && contacts && <div className="inline-error" role="alert">{error}</div>}

      <div className={`contacts-split${detailContact ? ' has-detail' : ''}`}>
        <section className="panel contacts-listpanel" aria-label="Lista de contatos">
          {!contacts?.length ? (
            <EmptyState title="Nenhum contato por aqui" description="Os contatos disponíveis no seu escopo aparecerão nesta lista." action={
              <span className="contacts-empty-actions">
                {canCreate && <button type="button" className="button button-primary" onClick={() => setCreateOpen(true)}><Icon name="plus" size={15} />Novo contato</button>}
                <Link to="/base" className="button button-secondary"><Icon name="base" size={15} />Abrir cadastro base</Link>
              </span>} />
          ) : !filtered.length ? (
            <EmptyState title="Nenhum resultado encontrado" description="Ajuste a busca ou os filtros para encontrar outro contato." action={
              <button type="button" className="button button-secondary" onClick={clearAll}>Limpar filtros</button>} />
          ) : (
            <>
              <div className="contacts-scroll" ref={gridRef}>
                <table className={`contacts-table is-${density}`}>
                  <thead><tr>
                    <th className="col-check"><input type="checkbox" className="rowcheck" checked={allFilteredSelected} onChange={toggleAll} aria-label="Selecionar todos os contatos visíveis" /></th>
                    <th>Contato</th><th>Documento</th><th>Tipo</th><th>Responsável</th><th><span className="sr-only">Ações</span></th>
                  </tr></thead>
                  <tbody>
                    {filtered.map((contact) => {
                      const doc = docOf(contact);
                      const isExpanded = expandedId === contact.id;
                      const isSelectedRow = detailId === contact.id;
                      return [
                        <tr key={contact.id} tabIndex={0} data-contact-row={contact.id}
                          className={`${isSelectedRow ? 'is-selected' : ''}${isExpanded ? ' is-expanded' : ''}`}
                          onClick={() => setDetailId(contact.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') { e.preventDefault(); setExpandedId(isExpanded ? null : contact.id); }
                          }}>
                          <td className="col-check" onClick={(e) => e.stopPropagation()}>
                            <input type="checkbox" className="rowcheck" checked={selected.has(contact.id)} onChange={() => toggleSelect(contact.id)} aria-label={`Selecionar ${contact.name}`} />
                          </td>
                          <td>
                            <span className="contact-person">
                              <span className={`contact-initials${isSelectedRow ? ' is-selected' : ''}`} aria-hidden="true">{initials(contact.name)}</span>
                              <span className="contact-person-copy">
                                <strong>{contact.name}</strong>
                                <span>{contact.company?.razao ?? contact.roleTitle}</span>
                              </span>
                            </span>
                          </td>
                          <td className="contacts-doc tabular-nums">{doc ? doc.formatted : '—'}</td>
                          <td><span className="contacts-type"><i className="contacts-type-dot" aria-hidden="true" />{contact.type}</span></td>
                          <td className="contacts-owner">{contact.ownerName?.trim() ? contact.ownerName : 'Sem responsável'}</td>
                          <td className="contacts-rowactions" onClick={(e) => e.stopPropagation()}>
                            <a className="contacts-iconbtn is-wa" href={waHref(contact.phone)} target="_blank" rel="noreferrer" aria-label={`WhatsApp de ${contact.name}`} title="WhatsApp"><Icon name="whatsapp" size={17} /></a>
                            <a className="contacts-iconbtn" href={`tel:${digits(contact.phone)}`} aria-label={`Ligar para ${contact.name}`} title="Ligar"><Icon name="phone" size={16} /></a>
                            {contact.email && <a className="contacts-iconbtn" href={`mailto:${contact.email}`} aria-label={`E-mail de ${contact.name}`} title="E-mail"><Icon name="mail" size={16} /></a>}
                            <button type="button" className="contacts-iconbtn contacts-chevbtn" aria-expanded={isExpanded} aria-label={isExpanded ? `Recolher ${contact.name}` : `Expandir ${contact.name}`}
                              onClick={() => setExpandedId(isExpanded ? null : contact.id)}><Icon name="chevron-down" size={16} /></button>
                          </td>
                        </tr>,
                        isExpanded && (
                          <tr key={`${contact.id}-expand`} className="contacts-expanded-row">
                            <td colSpan={6}>
                              <div className="contacts-expand">
                                <div className="contacts-expand-grid">
                                  <div>
                                    <h4>Contato</h4>
                                    <div className="contacts-xrow"><span className="contacts-xk">Cargo</span><span className="contacts-xv">{contact.roleTitle}</span></div>
                                    <div className="contacts-xrow"><span className="contacts-xk">Telefone</span><span className="contacts-xv tabular-nums">{contact.phone}</span></div>
                                    <div className="contacts-xrow"><span className="contacts-xk">E-mail</span><span className="contacts-xv">{contact.email ? <a href={`mailto:${contact.email}`}>{contact.email}</a> : '—'}</span></div>
                                    {doc && <div className="contacts-xrow"><span className="contacts-xk">{doc.type}</span><span className="contacts-xv tabular-nums">{doc.formatted}</span></div>}
                                  </div>
                                  <div>
                                    <h4>Empresa</h4>
                                    {contact.company ? <>
                                      <div className="contacts-xrow"><span className="contacts-xk">Razão</span><span className="contacts-xv">{contact.company.razao}</span></div>
                                      <div className="contacts-xrow"><span className="contacts-xk">Segmento</span><span className="contacts-xv">{contact.company.segment}</span></div>
                                    </> : <p className="text-muted contacts-xnote">Sem empresa vinculada</p>}
                                  </div>
                                  <div>
                                    <h4>Resumo</h4>
                                    <div className="contacts-xrow"><span className="contacts-xk">Tipo</span><span className="contacts-xv">{contact.type}</span></div>
                                    <div className="contacts-xrow"><span className="contacts-xk">Responsável</span><span className="contacts-xv">{contact.ownerName?.trim() ? contact.ownerName : 'Sem responsável'}</span></div>
                                    <p className="contacts-xactions"><button type="button" className="contacts-linkbtn" onClick={() => setDetailId(contact.id)}>Ver detalhe e negócios</button></p>
                                  </div>
                                </div>
                              </div>
                            </td>
                          </tr>
                        ),
                      ];
                    })}
                  </tbody>
                </table>
              </div>
              <footer className="contacts-foot">
                <span className="tabular-nums">1–{filtered.length} de {contacts?.length ?? 0}</span>
                <span className="contacts-foot-spacer" />
                <span>Dados limitados pelo seu escopo de acesso</span>
              </footer>
            </>
          )}
        </section>

        {detailContact && (
          <aside className="contacts-detail" aria-label={`Detalhe de ${detailContact.name}`} key={detailContact.id}>
            <div className="contacts-detail-fixed">
              <header className="contacts-detail-head">
                <span className="contact-initials contact-initials-lg" aria-hidden="true">{initials(detailContact.name)}</span>
                <div className="contacts-detail-title">
                  <h3>{detailContact.name}</h3>
                  <p className="contacts-detail-role">{detailContact.roleTitle || detailContact.type}</p>
                  {(() => { const d = docOf(detailContact); return d ? <p className="contacts-detail-doc tabular-nums">{d.type} {d.formatted}</p> : null; })()}
                </div>
                <button type="button" className="contacts-detail-close" aria-label="Fechar detalhe" onClick={() => setDetailId(null)}><Icon name="close" size={16} /></button>
              </header>
            </div>
            <div className="contacts-detail-scroll">
              <div className="contacts-detail-body">
                {currentProfileError && <div className="inline-error" role="alert">{currentProfileError}</div>}
                <InlineEditForm contact={detailContact} companies={companies} members={members} ownerOptions={ownerOptions}
                  canDelete={canDelete}
                  onSaved={(updated) => {
                    setContacts((prev) => prev ? prev.map((c) => c.id === updated.id ? updated : c) : prev);
                    setProfile((prev) => prev ? { ...prev, contact: updated } : prev);
                    showToast(`${updated.name} atualizado.`);
                  }}
                  onDelete={() => setConfirmDelete([detailContact])} />
                <section className="contacts-detail-section contacts-detail-deals" aria-label="Negócios">
                  <h4>Negócios {currentProfile && <span className="tabular-nums contacts-deals-total">· {money(currentProfile.totalCents)}</span>}</h4>
                  {!currentProfile ? <p className="text-muted">Carregando negócios…</p>
                    : currentProfile.deals.length === 0 ? <p className="text-muted">Nenhum negócio vinculado.</p>
                    : <ul>{currentProfile.deals.map((deal) => (
                      <li key={deal.id} className="contacts-deal">
                        <Link to={`/funnel?deal=${encodeURIComponent(deal.id)}`} className="contacts-deal-main" aria-label={`Abrir negócio ${deal.title}`}>
                          <span className="contacts-deal-top">
                            <span className="contacts-deal-title">{deal.title}</span>
                            <span className="contacts-deal-val tabular-nums">{money(deal.valueCents)}</span>
                          </span>
                          <span className="contacts-deal-stage">{DEAL_STATUS_LABEL[deal.status]}</span>
                        </Link>
                      </li>))}</ul>}
                </section>
              </div>
            </div>
          </aside>
        )}
      </div>

      {createOpen && <ContactCreateSheet companies={companies} onClose={() => setCreateOpen(false)}
        onSaved={(contact) => {
          setContacts((prev) => prev ? [...prev, contact].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')) : [contact]);
          setCreateOpen(false);
          setDetailId(contact.id);
          showToast(`${contact.name} criado.`);
        }} />}

      {confirmDelete && (
        <Sheet open title="Excluir contato" subtitle={confirmDelete.length === 1 ? `Excluir ${confirmDelete[0]!.name}?` : `Excluir ${confirmDelete.length} contatos?`} width="sm"
          onClose={() => setConfirmDelete(null)}
          footer={<>
            <button type="button" className="button button-secondary" onClick={() => setConfirmDelete(null)}>Cancelar</button>
            <button type="button" className="button contacts-btn-danger" onClick={() => { void handleDelete(); }}>Excluir</button>
          </>}>
          <p className="contacts-confirm-copy">Esta ação não pode ser desfeita. {confirmDelete.length === 1
            ? 'Se houver negócios vinculados, a exclusão é bloqueada com explicação — nenhum negócio é apagado junto.'
            : 'Contatos com negócios vinculados são mantidos; os demais são excluídos.'}</p>
        </Sheet>
      )}

      {toast && <div className="contacts-toast" role="status"><Icon name="check" size={15} />{toast}</div>}
    </div>
  );
}

function InlineEditForm({ contact, companies, members, ownerOptions, canDelete, onSaved, onDelete }: {
  contact: ContactDto;
  companies: CompanyDto[];
  members: EquipeOverviewDto['members'];
  ownerOptions: { id: string; name: string }[];
  canDelete: boolean;
  onSaved: (contact: ContactDto) => void;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(contact.name);
  const [roleTitle, setRoleTitle] = useState(contact.roleTitle);
  const [email, setEmail] = useState(contact.email);
  const [phone, setPhone] = useState(contact.phone);
  const [type, setType] = useState<ContactDto['type']>(contact.type);
  const [ownerId, setOwnerId] = useState(contact.ownerId);
  const [companyPjId, setCompanyPjId] = useState(contact.companyPjId ?? '');
  const [document, setDocument] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const doc = docOf(contact);

  const startEditing = () => {
    setName(contact.name); setRoleTitle(contact.roleTitle); setEmail(contact.email); setPhone(contact.phone);
    setType(contact.type); setOwnerId(contact.ownerId); setCompanyPjId(contact.companyPjId ?? ''); setDocument('');
    setError(null); setEditing(true);
  };

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const input: UpdateContactInput = {};
    if (name.trim() !== contact.name) input.name = name.trim();
    if (roleTitle.trim() !== contact.roleTitle) input.roleTitle = roleTitle.trim();
    if (email.trim() !== contact.email) input.email = email.trim();
    if (phone.trim() !== contact.phone) input.phone = phone.trim();
    if (type !== contact.type) input.type = type;
    if (ownerId !== contact.ownerId) input.ownerId = ownerId;
    if (companyPjId !== (contact.companyPjId ?? '')) input.companyPjId = companyPjId === '' ? null : companyPjId;
    const rawDoc = document.trim();
    if (rawDoc) {
      const d = digits(rawDoc);
      input.document = { type: d.length === 14 ? 'CNPJ' : 'CPF', value: rawDoc };
    }
    if (Object.keys(input).length === 0) { setEditing(false); return; }
    setSaving(true); setError(null);
    try {
      const updated = await apiRequest<ContactDto>(`/api/contacts/${encodeURIComponent(contact.id)}`, { method: 'PATCH', body: input });
      onSaved(updated);
      setEditing(false);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally { setSaving(false); }
  }

  if (!editing) {
    const coDoc = contact.company ? (contact.company.documentType === 'CNPJ' ? contact.company.cnpj : contact.company.cpf) : null;
    const coDocText = contact.company && coDoc ? `${contact.company.documentType} ${formatDocument(contact.company.documentType, coDoc)}` : null;
    return (
      <div className="contacts-detail-data">
        <div className="contacts-detail-actions">
          <a className="contacts-circlebtn is-wa" href={waHref(contact.phone)} target="_blank" rel="noreferrer" aria-label={`WhatsApp de ${contact.name}`} title="WhatsApp"><Icon name="whatsapp" size={17} /></a>
          <a className="contacts-circlebtn" href={`tel:${digits(contact.phone)}`} aria-label={`Ligar para ${contact.name}`} title="Ligar"><Icon name="phone" size={17} /></a>
          {contact.email && <a className="contacts-circlebtn" href={`mailto:${contact.email}`} aria-label={`E-mail de ${contact.name}`} title="E-mail"><Icon name="mail" size={17} /></a>}
        </div>
        <section className="contacts-detail-section" aria-label="Dados">
          <h4>Dados</h4>
          <div className="contacts-kv"><span className="contacts-kv-k">Telefone</span><span className="contacts-kv-v tabular-nums">{contact.phone || '—'}</span></div>
          <div className="contacts-kv"><span className="contacts-kv-k">E-mail</span><span className="contacts-kv-v">{contact.email || '—'}</span></div>
          <div className="contacts-kv"><span className="contacts-kv-k">Tipo</span><span className="contacts-kv-v"><span className="contacts-type-dot" aria-hidden="true" />{contact.type}</span></div>
          <div className="contacts-kv"><span className="contacts-kv-k">Responsável</span><span className="contacts-kv-v">{contact.ownerName?.trim() ? contact.ownerName : 'Sem responsável'}</span></div>
          <div className="contacts-kv"><span className="contacts-kv-k">Cargo</span><span className="contacts-kv-v">{contact.roleTitle || '—'}</span></div>
        </section>
        <section className="contacts-detail-section" aria-label="Empresa">
          <h4>Empresa</h4>
          {contact.company ? (
            <>
              <p className="contacts-co-name">{contact.company.razao}</p>
              <p className="contacts-co-sub">{contact.company.segment}{coDocText ? ` · ${coDocText}` : ''}</p>
            </>
          ) : <p className="text-muted">Sem empresa vinculada</p>}
        </section>
        <div className="contacts-edit-actions">
          <button type="button" className="button button-secondary" aria-label="Editar contato" onClick={startEditing}><Icon name="edit" size={14} /> Editar</button>
          {canDelete && <button type="button" className="contacts-btn-danger-ghost" onClick={onDelete}><Icon name="trash" size={14} />Excluir</button>}
        </div>
      </div>
    );
  }

  return (
    <form className="contacts-editform" onSubmit={(e) => { void save(e); }}>
      <div className="contacts-form-err" role="alert" aria-live="polite">
        {error && <><Icon name="warning" size={15} /><span>{error}</span></>}
      </div>
      <h4 className="contacts-form-title">Editar contato</h4>
      <p className="contacts-form-sub">{contact.name}</p>
      <label className="field"><span>Nome completo</span><input className="text-input" required minLength={2} maxLength={160} value={name} onChange={(e) => setName(e.target.value)} disabled={saving} /></label>
      <label className="field"><span>Cargo</span><input className="text-input" required minLength={2} maxLength={120} value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} disabled={saving} /></label>
      <label className="field"><span>E-mail (opcional)</span><input className="text-input" type="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} disabled={saving} /></label>
      <label className="field"><span>Telefone</span><input className="text-input" required type="tel" minLength={8} maxLength={32} value={phone} onChange={(e) => setPhone(e.target.value)} disabled={saving} /></label>
      <label className="field"><span>Documento{doc ? ` (${doc.type} atual: ${doc.formatted})` : ''}</span>
        <input className="text-input tabular-nums" inputMode="numeric" maxLength={18} value={document} onChange={(e) => setDocument(e.target.value)} disabled={saving} placeholder={doc?.formatted ?? 'CPF ou CNPJ (opcional)'} /></label>
      <label className="field"><span>Empresa</span>
        <select className="text-input" value={companyPjId} onChange={(e) => setCompanyPjId(e.target.value)} disabled={saving}>
          <option value="">Sem empresa vinculada</option>
          {companies.map((c) => <option key={c.id} value={c.id}>{c.razao}</option>)}
        </select></label>
      <label className="field"><span>Responsável</span>
        <select className="text-input" value={ownerId} onChange={(e) => setOwnerId(e.target.value)} disabled={saving}>
          {(members.length ? members.map((m) => ({ id: m.id, name: m.name })) : ownerOptions).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select></label>
      <label className="field"><span>Tipo</span>
        <select className="text-input" value={type} onChange={(e) => setType(e.target.value as ContactDto['type'])} disabled={saving}>
          <option value="Lead">Lead</option><option value="Cliente">Cliente</option>
        </select></label>
      <div className="contacts-editform-actions">
        <button type="button" className="button button-secondary" onClick={() => setEditing(false)} disabled={saving}>Cancelar</button>
        <button type="submit" className="button button-primary" disabled={saving}>{saving ? 'Salvando…' : 'Salvar'}</button>
      </div>
    </form>
  );
}

function ContactCreateSheet({ companies, onClose, onSaved }: { companies: CompanyDto[]; onClose: () => void; onSaved: (contact: ContactDto) => void }) {
  const [name, setName] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [type, setType] = useState<ContactDto['type']>('Lead');
  const [kind, setKind] = useState<Kind>('PF');
  const [companyPjId, setCompanyPjId] = useState('');
  const [document, setDocument] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Mesma regra de BasePage/ContactFormModal (não duplicar validators novos):
  // PF sem empresa (doc opcional) / PF vinculada (CPF + empresa) / PJ (CNPJ + empresa).
  const companyRequired = kind !== 'PF';
  const documentType: DocumentType = kind === 'PJ_EMPRESA' ? 'CNPJ' : 'CPF';
  const eligibleCompanies = kind === 'PJ_EMPRESA' ? companies.filter((c) => c.documentType === 'CNPJ') : companies;
  const submitDisabled = submitting || (companyRequired && !eligibleCompanies.length);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const input: CreateContactInput = { name: name.trim(), roleTitle: roleTitle.trim(), email: email.trim(), phone: phone.trim(), type };
    const value = document.trim();
    if (value) input.document = { type: documentType, value };
    if (companyRequired && companyPjId) input.companyPjId = companyPjId;
    setSubmitting(true); setError(null);
    try {
      onSaved(await apiRequest<ContactDto>('/api/contacts', { method: 'POST', body: input }));
    } catch (reason) {
      setError(errorMessage(reason));
      setSubmitting(false);
    }
  }

  return (
    <Sheet open title="Novo contato" subtitle="Escolha o modo — o documento muda junto." width="md" dismissDisabled={submitting} onClose={onClose}
      footer={<>
        <button type="button" className="button button-secondary" onClick={onClose} disabled={submitting}>Cancelar</button>
        <button type="submit" form="contacts-create-form" className="button button-primary" disabled={submitDisabled}>{submitting ? 'Criando…' : <>Salvar contato</>}</button>
      </>}>
      <form id="contacts-create-form" className="contacts-createform" onSubmit={(e) => { void handleSubmit(e); }}>
        <div className="contacts-form-err" role="alert" aria-live="polite">
          {error && <><Icon name="warning" size={15} /><span>{error}</span></>}
        </div>
        <div className="contacts-mode-row" role="radiogroup" aria-label="Tipo de contato">
          {([
            ['PF', 'PF sem empresa', 'CPF, sem vínculo.'],
            ['PF_EMPRESA', 'PF vinculada', 'CPF e empresa existente.'],
            ['PJ_EMPRESA', 'PJ com CNPJ', 'Empresa é o próprio contato.'],
          ] as [Kind, string, string][]).map(([value, title, desc]) => (
            <button key={value} type="button" role="radio" aria-checked={kind === value} className="contacts-mode-card"
              onClick={() => { setKind(value); setCompanyPjId(''); setDocument(''); }}>
              <span className="contacts-mode-t">{title}</span>
              <span className="contacts-mode-d">{desc}</span>
            </button>
          ))}
        </div>
        <label className="field"><span>Nome</span><input className="text-input" required minLength={2} maxLength={160} value={name} onChange={(e) => setName(e.target.value)} disabled={submitting} placeholder="Nome completo" /></label>
        <label className="field"><span>Cargo</span><input className="text-input" required minLength={2} maxLength={120} value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} disabled={submitting} placeholder="Cargo / função" /></label>
        <label className="field"><span>E-mail</span><input className="text-input" type="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} disabled={submitting} placeholder="nome@empresa.com.br" /></label>
        <label className="field"><span>Telefone / WhatsApp</span><input className="text-input tabular-nums" required type="tel" minLength={8} maxLength={32} value={phone} onChange={(e) => setPhone(e.target.value)} disabled={submitting} placeholder="(11) 90000-0000" /></label>
        <label className="field"><span>{documentType}{companyRequired ? '' : ' (opcional)'}</span>
          <input className="text-input tabular-nums" required={companyRequired} inputMode="numeric" maxLength={18} value={document} onChange={(e) => setDocument(e.target.value)} disabled={submitting} placeholder={documentType === 'CNPJ' ? '00.000.000/0001-00' : '000.000.000-00'} /></label>
        <label className="field"><span>Tipo</span>
          <select className="text-input" value={type} onChange={(e) => setType(e.target.value as ContactDto['type'])} disabled={submitting}>
            <option value="Lead">Lead</option><option value="Cliente">Cliente</option>
          </select></label>
        {companyRequired && (
          <label className="field"><span>Empresa</span>
            <select className="text-input" required value={companyPjId} onChange={(e) => setCompanyPjId(e.target.value)} disabled={submitting || !eligibleCompanies.length}>
              <option value="">Selecione uma empresa</option>
              {eligibleCompanies.map((c) => <option key={c.id} value={c.id}>{c.razao}</option>)}
            </select>
            {!eligibleCompanies.length && <span className="field-hint">Cadastre uma empresa antes em Base.</span>}
          </label>
        )}
        {kind === 'PJ_EMPRESA' && (
          <p className="contacts-consequence">Modo PJ: a empresa terá a <strong>mesma razão social e o mesmo CNPJ</strong> informados.</p>
        )}
      </form>
    </Sheet>
  );
}
