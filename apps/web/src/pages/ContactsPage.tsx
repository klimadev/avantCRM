import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CompanyDto, ContactDto, ContactProfileDto, CreateContactInput, DealDto, DocumentType,
  EquipeOverviewDto, FunnelDto, ProductDto, TouchChannel, UpdateCompanyInput,
} from '@avantcrm/contracts';
import { contactOrigins, formatDocument } from '@avantcrm/contracts';
import { useSearchParams } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { CompanyFormModal } from '../components/base/CompanyFormModal';
import { ProductFormModal } from '../components/base/ProductFormModal';
import { Sheet } from '../components/Sheet';
import { ErrorState, LoadingSkeleton } from '../components/Ui';
import { useAuth } from '../auth/auth-context';
import { apiRequest, errorMessage, fieldErrorsOf } from '../lib/api';
import { createContactSchema } from '@avantcrm/contracts';
import { FieldError, validateForm } from '../components/FieldErrors';
import { ContactDetail } from './contacts/ContactDetail';
import { ContactsList, digits, docOf } from './contacts/ContactsList';
import '../styles/contacts.css';

/* ── Contatos fiel à imagem do protótipo Noite ────────────────────────────
   Pagehead "Contatos · N / Quem precisa de retorno, quem está quente e o
   que vem a seguir." + CTA · views com indicador deslizante · busca/
   filtros/popover em português · grade Etapa/Último/Follow-up/Resp com
   dados reais (profile.deals, lastTouch, nextFollowUp) · split-view.
   Seções Empresas/Produtos seguem acessíveis via rail (sistema) e deep
   links legados (?secao=), mas NÃO ocupam aba na página: a imagem manda. */
type Section = 'pessoas' | 'empresas' | 'produtos';
type Kind = 'PF' | 'PF_EMPRESA' | 'PJ_EMPRESA';

function companyDocText(company: CompanyDto): string {
  if (company.documentType === 'CNPJ' && company.cnpj) return formatDocument('CNPJ', company.cnpj);
  if (company.documentType === 'CPF' && company.cpf) return formatDocument('CPF', company.cpf);
  return '';
}
function catalogOrder(a: ProductDto, b: ProductDto): number {
  return Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, 'pt-BR');
}
function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0]}${parts[parts.length - 1]![0]}`.toUpperCase();
}
function money(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

interface Filters { ownerId: string; origin: string; hasDeal: '' | 'sim' | 'nao'; }
const EMPTY_FILTERS: Filters = { ownerId: '', origin: '', hasDeal: '' };
const FILTER_GROUPS: { key: keyof Filters; label: string }[] = [
  { key: 'ownerId', label: 'Responsável' },
  { key: 'origin', label: 'Origem' },
  { key: 'hasDeal', label: 'Negócio' },
];
function isFilterSet(f: Filters, key: keyof Filters): boolean { return f[key] !== ''; }

export function ContactsPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawSection = searchParams.get('secao');
  const section: Section = rawSection === 'empresas' || rawSection === 'produtos' ? rawSection : 'pessoas';
  const deepLink = useMemo(() => ({ create: searchParams.get('create'), contato: searchParams.get('contato') }), [searchParams]);

  const [contacts, setContacts] = useState<ContactDto[] | null>(null);
  const [companies, setCompanies] = useState<CompanyDto[]>([]);
  const [deals, setDeals] = useState<DealDto[]>([]);
  const [funnels, setFunnels] = useState<FunnelDto[]>([]);
  const [products, setProducts] = useState<ProductDto[] | null>(null);
  const [productsError, setProductsError] = useState<string | null>(null);
  const [members, setMembers] = useState<EquipeOverviewDto['members']>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [draft, setDraft] = useState<Filters | null>(null);
  const [fpQ, setFpQ] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState<ReadonlySet<string>>(new Set());
  const filtersBtnRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const [detailId, setDetailId] = useState<string | null>(null);
  const [profile, setProfile] = useState<{ id: string; value: ContactProfileDto } | null>(null);
  const [profileError, setProfileError] = useState<{ id: string; message: string } | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [companyOpen, setCompanyOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState<CompanyDto | null>(null);
  const [productEditor, setProductEditor] = useState<{ product: ProductDto | null } | null>(null);
  const [productBusy, setProductBusy] = useState<string | null>(null);
  const [companyQuery, setCompanyQuery] = useState('');
  const [productQuery, setProductQuery] = useState('');
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<ContactDto[] | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4200);
  }, []);

  const reload = useCallback(() => { setLoading(true); setError(null); setAttempt((v) => v + 1); }, []);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.allSettled([
      apiRequest<ContactDto[]>('/api/contacts', { signal: controller.signal }),
      apiRequest<CompanyDto[]>('/api/companies', { signal: controller.signal }),
      apiRequest<DealDto[]>('/api/deals', { signal: controller.signal }),
      apiRequest<FunnelDto[]>('/api/funnels', { signal: controller.signal }),
      apiRequest<EquipeOverviewDto>('/api/equipe', { signal: controller.signal }),
      apiRequest<ProductDto[]>('/api/products', { signal: controller.signal }),
    ]).then(([c, co, d, f, eq, pr]) => {
      if (controller.signal.aborted) return;
      if (c.status === 'fulfilled') setContacts(c.value); else setError(errorMessage(c.reason));
      if (co.status === 'fulfilled') setCompanies(co.value);
      if (d.status === 'fulfilled') setDeals(d.value);
      if (f.status === 'fulfilled') setFunnels(f.value);
      if (eq.status === 'fulfilled') setMembers(eq.value.members);
      if (pr.status === 'fulfilled') { setProducts(pr.value); setProductsError(null); }
      else setProductsError(errorMessage(pr.reason));
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [attempt]);

  // Deep links (?create=company|product|contact, ?contato=) — consumidos 1×.
  useEffect(() => {
    const { create, contato } = deepLink;
    if (!create && !contato) return;
    if (contacts === null) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const next = new URLSearchParams(searchParams);
      next.delete('create');
      if (create === 'company') { next.set('secao', 'empresas'); setCompanyOpen(true); }
      else if (create === 'product') { next.set('secao', 'produtos'); setProductEditor({ product: null }); }
      else if (create === 'contact') { next.delete('secao'); setCreateOpen(true); }
      if (contato && contacts.some((item) => item.id === contato)) { next.delete('secao'); setDetailId(contato); }
      if (contato) next.delete('contato');
      setSearchParams(next, { replace: true });
    });
    return () => { cancelled = true; };
  }, [contacts, deepLink, searchParams, setSearchParams]);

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
  const detailContact = currentProfile?.contact ?? (contacts ?? []).find((c) => c.id === detailId) ?? null;

  const ownerOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of contacts ?? []) if (c.ownerName) map.set(c.ownerId, c.ownerName);
    for (const m of members) map.set(m.id, m.name);
    return [...map.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [contacts, members]);

  const dealContactIds = useMemo(() => new Set(deals.map((d) => d.contactId)), [deals]);

  const matchesQuery = useCallback((c: ContactDto, raw: string) => {
    const q = raw.trim().toLocaleLowerCase('pt-BR');
    if (!q) return true;
    const dq = digits(q);
    const doc = docOf(c);
    const rawDocs = [c.cpf, c.cnpj].filter((v): v is string => !!v);
    return [c.name, c.email, c.phone, c.roleTitle, c.company?.razao ?? '', c.company?.segment ?? '', doc?.formatted ?? '']
      .some((v) => v.toLocaleLowerCase('pt-BR').includes(q))
      || (dq.length >= 3 && rawDocs.some((v) => v.includes(dq)));
  }, []);

  const filtered = useMemo(() => (contacts ?? []).filter((c) => {
    if (filters.ownerId === '__none__') { if (c.ownerName?.trim()) return false; }
    else if (filters.ownerId && c.ownerId !== filters.ownerId) return false;
    if (filters.origin && c.origin !== filters.origin) return false;
    if (filters.hasDeal === 'sim' && !dealContactIds.has(c.id)) return false;
    if (filters.hasDeal === 'nao' && dealContactIds.has(c.id)) return false;
    return matchesQuery(c, query);
  }), [contacts, filters, query, dealContactIds, matchesQuery]);

  const chips: { label: string; clear: () => void }[] = [];
  if (filters.ownerId) chips.push({ label: filters.ownerId === '__none__' ? 'Responsável: Sem responsável' : `Responsável: ${ownerOptions.find((o) => o.id === filters.ownerId)?.name ?? '—'}`, clear: () => setFilters((f) => ({ ...f, ownerId: '' })) });
  if (filters.origin) chips.push({ label: `Origem: ${filters.origin}`, clear: () => setFilters((f) => ({ ...f, origin: '' })) });
  if (filters.hasDeal) chips.push({ label: filters.hasDeal === 'sim' ? 'Com negócio' : 'Sem negócio', clear: () => setFilters((f) => ({ ...f, hasDeal: '' })) });

  const clearAll = useCallback(() => { setFilters(EMPTY_FILTERS); setQuery(''); }, []);

  const closePanel = useCallback(() => { setDraft(null); filtersBtnRef.current?.focus(); }, []);
  useEffect(() => {
    if (!draft) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') closePanel(); };
    const onPointer = (event: MouseEvent) => {
      const panel = panelRef.current;
      if (!panel) return;
      const target = event.target as Node | null;
      if (target && !panel.contains(target) && !filtersBtnRef.current?.contains(target)) closePanel();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onPointer);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onPointer); };
  }, [draft, closePanel]);

  function openFilters() { setFpQ(''); setCollapsedGroups(new Set()); setDraft({ ...filters }); }
  function applyDraft() { if (draft) setFilters(draft); setDraft(null); filtersBtnRef.current?.focus(); }
  function toggleGroup(key: string) {
    setCollapsedGroups((prev) => { const n = new Set(prev); if (n.has(key)) n.delete(key); else n.add(key); return n; });
  }
  function groupOptionsFor(key: keyof Filters): { value: string; label: string }[] {
    if (key === 'ownerId') return [...ownerOptions.map((o) => ({ value: o.id, label: o.name })), { value: '__none__', label: 'Sem responsável' }, { value: '', label: 'Todos' }];
    if (key === 'origin') return [...contactOrigins.map((o) => ({ value: o, label: o })), { value: '', label: 'Todas' }];
    return [{ value: 'sim', label: 'Com negócio' }, { value: 'nao', label: 'Sem negócio' }, { value: '', label: 'Todos' }];
  }
  function optionCount(list: ContactDto[], key: keyof Filters, value: string): number {
    return list.filter((c) => {
      if (key === 'ownerId') return value === '__none__' ? !c.ownerName?.trim() : value === '' ? true : c.ownerId === value;
      if (key === 'origin') return value === '' ? true : c.origin === value;
      if (key === 'hasDeal') return value === '' ? true : value === 'sim' ? dealContactIds.has(c.id) : !dealContactIds.has(c.id);
      return true;
    }).length;
  }
  const panelBase = useMemo(() => (contacts ?? []).filter((c) => matchesQuery(c, fpQ)), [contacts, fpQ, matchesQuery]);
  const draftActiveCount = draft ? FILTER_GROUPS.filter((g) => isFilterSet(draft, g.key)).length : 0;
  const draftDirty = draft !== null && FILTER_GROUPS.some((g) => draft[g.key] !== filters[g.key]);

  const canCreate = user?.role.permissions.includes('vendas.create') ?? false;
  const canDelete = user?.role.permissions.includes('vendas.archive') ?? false;

  const recordTouch = useCallback(async (contact: ContactDto, channel: TouchChannel) => {
    try {
      await apiRequest<void>(`/api/contacts/${encodeURIComponent(contact.id)}/touches`, { method: 'POST', body: { channel } });
      const at = new Date().toISOString();
      setContacts((prev) => prev?.map((c) => c.id === contact.id ? { ...c, lastTouch: { at, channel, summary: c.lastTouch?.summary ?? '' } } : c) ?? null);
    } catch { /* toque é best-effort: nunca bloqueia a ação principal */ }
  }, []);

  const reassignContact = useCallback(async (contact: ContactDto, ownerId: string) => {
    const updated = await apiRequest<ContactDto>(`/api/contacts/${encodeURIComponent(contact.id)}`, { method: 'PATCH', body: { ownerId } });
    setContacts((prev) => prev ? prev.map((c) => (c.id === updated.id ? updated : c)) : prev);
    setProfile((prev) => (prev && prev.value.contact.id === updated.id ? { ...prev, value: { ...prev.value, contact: updated } } : prev));
  }, []);

  const moveDeal = useCallback(async (deal: DealDto, targetStageId: string) => {
    const updated = await apiRequest<DealDto>(`/api/deals/${encodeURIComponent(deal.id)}/stage`, { method: 'PATCH', body: { targetStageId } });
    setDeals((prev) => prev.map((d) => d.id === updated.id ? updated : d));
    setProfile((prev) => prev ? { ...prev, value: { ...prev.value, deals: prev.value.deals.map((d) => d.id === updated.id ? updated : d) } } : prev);
  }, []);

  async function handleDelete() {
    if (!confirmDelete) return;
    let failed = 0;
    for (const target of confirmDelete) {
      try { await apiRequest<void>(`/api/contacts/${encodeURIComponent(target.id)}`, { method: 'DELETE' }); }
      catch { failed += 1; }
    }
    const targets = confirmDelete;
    setConfirmDelete(null);
    if (detailId && targets.some((t) => t.id === detailId)) setDetailId(null);
    reload();
    showToast(failed === 0
      ? targets.length === 1 ? `${targets[0]!.name} excluído.` : `${targets.length} contatos excluídos.`
      : failed === targets.length ? 'Não foi possível excluir. Contatos com negócios vinculados são mantidos.'
        : `${targets.length - failed} excluídos; ${failed} mantidos (negócios vinculados).`);
  }

  const linkedByCompany = useMemo(() => {
    const map = new Map<string, ContactDto[]>();
    for (const c of contacts ?? []) {
      if (!c.companyPjId) continue;
      const list = map.get(c.companyPjId) ?? [];
      list.push(c);
      map.set(c.companyPjId, list);
    }
    return map;
  }, [contacts]);

  const filteredCompanies = useMemo(() => {
    const normalized = companyQuery.trim().toLocaleLowerCase('pt-BR');
    const dq = digits(normalized);
    return companies.filter((company) => {
      if (!normalized) return true;
      const doc = companyDocText(company);
      const raw = company.cnpj ?? company.cpf ?? '';
      return [company.razao, company.segment, doc, company.documentType].some((v) => v.toLocaleLowerCase('pt-BR').includes(normalized)) || (dq.length >= 3 && raw.includes(dq));
    });
  }, [companies, companyQuery]);
  const filteredProducts = useMemo(() => {
    const normalized = productQuery.trim().toLocaleLowerCase('pt-BR');
    return (products ?? []).filter((p) => !normalized || p.name.toLocaleLowerCase('pt-BR').includes(normalized));
  }, [products, productQuery]);

  const openCompanyPeople = useCallback((company: CompanyDto) => {
    setFilters((prev) => ({ ...prev, ownerId: prev.ownerId }));
    const next = new URLSearchParams(searchParams);
    next.delete('secao');
    setSearchParams(next, { replace: true });
    setQuery(company.razao);
  }, [searchParams, setSearchParams]);

  async function toggleProduct(product: ProductDto) {
    setProductBusy(product.id);
    setMutationError(null);
    try {
      const updated = await apiRequest<ProductDto>(`/api/products/${encodeURIComponent(product.id)}`, { method: 'PATCH', body: { active: !product.active } });
      setProducts((prev) => prev ? prev.map((i) => i.id === updated.id ? updated : i).sort(catalogOrder) : prev);
      showToast(updated.active ? `${updated.name} ativado.` : `${updated.name} desativado.`);
    } catch (reason) { setMutationError(errorMessage(reason)); }
    finally { setProductBusy(null); }
  }

  if (loading && !contacts) return <LoadingSkeleton variant="table" />;
  if (error && !contacts) return <ErrorState message={error} onRetry={reload} />;

  const headTitle = section === 'empresas' ? 'Empresas' : section === 'produtos' ? 'Produtos' : 'Contatos';
  const headCount = section === 'empresas' ? companies.length : section === 'produtos' ? (products?.length ?? 0) : (contacts?.length ?? 0);
  const headSub = section === 'empresas' ? 'PJ e PF cadastradas, com quem está vinculado a cada uma.'
    : section === 'produtos' ? 'Catálogo comercial usado nos negócios.'
    : 'Quem precisa de retorno, quem está quente e o que vem a seguir.';

  return (
    <div className="contacts-page">
      <header className="pagehead">
        <div>
          <h1>{headTitle} <span className="hcount tabular-nums">· {headCount}</span></h1>
          <p className="sub">{headSub}</p>
        </div>
        {canCreate && section === 'pessoas' && <button type="button" className="btn btn-primary" onClick={() => setCreateOpen(true)}><Icon name="plus" size={16} />Novo contato</button>}
        {canCreate && section === 'empresas' && <button type="button" className="btn btn-primary" onClick={() => setCompanyOpen(true)}><Icon name="plus" size={16} />Nova empresa</button>}
        {canCreate && section === 'produtos' && <button type="button" className="btn btn-primary" onClick={() => setProductEditor({ product: null })}><Icon name="plus" size={16} />Novo produto</button>}
      </header>

      {section === 'pessoas' && (
        <>
          <ContactsList
            contacts={filtered}
            deals={deals}
            funnels={funnels}
            currentUserId={user?.id ?? ''}
            canCreate={canCreate}
            canEdit={canCreate}
            canDelete={canDelete}
            ownerOptions={ownerOptions}
            onSelect={(c) => setDetailId(c.id)}
            onEdit={(c) => setDetailId(c.id)}
            onDelete={(c) => setConfirmDelete([c])}
            onReassign={reassignContact}
            onOpenCreate={() => setCreateOpen(true)}
            onMoveDeal={moveDeal}
            onRecordTouch={recordTouch}
            onToast={showToast}
            detailSlot={detailContact ? (
              <ContactDetail
                key={detailContact.id}
                contact={detailContact}
                profile={currentProfile}
                profileError={currentProfileError}
                companies={companies}
                ownerOptions={ownerOptions}
                canEdit={canCreate}
                canDelete={canDelete}
                onClose={() => setDetailId(null)}
                onSaved={(updated) => {
                  setContacts((prev) => prev ? prev.map((c) => c.id === updated.id ? updated : c) : prev);
                  setProfile((prev) => prev ? { ...prev, value: { ...prev.value, contact: updated } } : prev);
                }}
                onDelete={() => setConfirmDelete([detailContact])}
                onToast={showToast}
                onRecordTouch={recordTouch}
              />
            ) : null}
            toolbarSlot={(
          <>
            <div className="toolbar">
              <label className="search field-control">
                <Icon name="search" size={16} />
                <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar por nome, telefone, e-mail ou CPF…" aria-label="Buscar contatos" />
              </label>
              <span className="filters-anchor">
                <button ref={filtersBtnRef} type="button"
                  className={`btn-filters${chips.length > 0 ? ' has-active' : ''}${draft ? ' is-open' : ''}`}
                  onClick={() => { if (draft) closePanel(); else openFilters(); }}
                  aria-haspopup="true" aria-expanded={draft !== null} aria-controls="contacts-filter-panel"
                  aria-label={chips.length > 0 ? `Filtros (${chips.length} ativos)` : 'Filtros'}>
                  <Icon name="filter" size={16} /><span>Filtros</span>
                  {chips.length > 0 && <span className="fb-badge tabular-nums" aria-hidden="true">{chips.length}</span>}
                </button>
                {draft && (
                  <div ref={panelRef} id="contacts-filter-panel" className="filter-panel" role="dialog" aria-label="Filtros">
                    <div className="fp-head">
                      <span className="fp-title">Filtros
                        {draftActiveCount > 0 && (
                          <button type="button" className="fp-count-pill tabular-nums" title="Limpar filtros" aria-label="Limpar filtros do rascunho" onClick={() => setDraft(EMPTY_FILTERS)}>
                            <span>{draftActiveCount}</span><Icon name="close" size={11} />
                          </button>
                        )}
                      </span>
                      <button type="button" className="fp-iconbtn" aria-label="Fechar filtros" onClick={closePanel}><Icon name="close" size={15} /></button>
                    </div>
                    <div className="fp-searchwrap">
                      <label className="search field-control fp-search">
                        <Icon name="search" size={16} />
                        <input type="search" value={fpQ} onChange={(e) => setFpQ(e.target.value)} placeholder="Buscar atributos…" aria-label="Buscar atributos" />
                      </label>
                    </div>
                    <div className="fp-body">
                      {FILTER_GROUPS.map((group) => {
                        const options = groupOptionsFor(group.key).filter((o) => o.label.toLocaleLowerCase('pt-BR').includes(fpQ.trim().toLocaleLowerCase('pt-BR')));
                        const collapsed = collapsedGroups.has(group.key);
                        return (
                          <div key={group.key} className={`fgroup2${collapsed ? ' is-collapsed' : ''}`}>
                            <div className="fg-headrow">
                              <button type="button" className="fg-toggle" aria-expanded={!collapsed} onClick={() => toggleGroup(group.key)}>
                                <span>{group.label}</span>
                                <span className="fg-chev" aria-hidden="true"><Icon name="chevron-down" size={15} /></span>
                              </button>
                              {isFilterSet(draft, group.key) && (
                                <button type="button" className="fg-clearpill tabular-nums" aria-label={`Limpar filtro ${group.label}`}
                                  onClick={() => setDraft((prev) => (prev ? { ...prev, [group.key]: group.key === 'hasDeal' ? '' : '' } : prev))}>
                                  <Icon name="close" size={11} />Limpar
                                </button>
                              )}
                            </div>
                            {!collapsed && (
                              <div className="fg-body" role="radiogroup" aria-label={group.label}>
                                {options.map((option) => {
                                  const checked = draft[group.key] === option.value;
                                  return (
                                    <label key={option.value || '__all__'} className={`fp-opt${checked ? ' is-checked' : ''}`}>
                                      <input type="radio" className="fp-radio" name={`contacts-filter-${group.key}`} checked={checked}
                                        onChange={() => setDraft((prev) => (prev ? { ...prev, [group.key]: option.value } : prev))} />
                                      <span className="fp-olabel">{option.label}</span>
                                      <span className="fp-ocount tabular-nums">{optionCount(panelBase, group.key, option.value)}</span>
                                    </label>
                                  );
                                })}
                                {options.length === 0 && <p className="fp-noopt">Nenhum atributo encontrado.</p>}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <div className="fp-foot">
                      <button type="button" className="btn btn-ghost" onClick={() => setDraft(EMPTY_FILTERS)}>Limpar</button>
                      <button type="button" className="btn btn-ink" disabled={!draftDirty} onClick={applyDraft}>Aplicar</button>
                    </div>
                  </div>
                )}
              </span>
            </div>
            {chips.length > 0 && (
              <div className="chips has" aria-label="Filtros ativos">
                {chips.map((chip) => (
                  <span key={chip.label} className="chip">
                    <span>{chip.label}</span>
                    <button type="button" onClick={chip.clear} aria-label={`Remover filtro ${chip.label}`}><Icon name="close" size={12} /></button>
                  </span>
                ))}
                <button type="button" className="clear-link" onClick={clearAll}>Limpar filtros</button>
              </div>
            )}
            {error && contacts && <div className="inline-error" role="alert">{error}</div>}
          </>
            )}
          />
        </>
      )}

      {section === 'empresas' && (
        <div className="section-body">
          <div className="catalog-toolbar">
            <label className="search field-control catalog-search">
              <Icon name="search" size={16} />
              <input type="search" value={companyQuery} onChange={(e) => setCompanyQuery(e.target.value)} placeholder="Buscar por razão social, segmento ou CPF/CNPJ…" aria-label="Buscar empresas" />
            </label>
            <span className="result-count tabular-nums" aria-live="polite">{filteredCompanies.length} empresa{filteredCompanies.length === 1 ? '' : 's'}</span>
          </div>
          {mutationError && <div className="inline-error" role="alert">{mutationError}<button type="button" onClick={() => setMutationError(null)}>Fechar</button></div>}
          {!companies.length ? (
            <div className="empty">
              <p className="et">Nenhuma empresa cadastrada</p>
              <p>Cadastre uma empresa (PJ com CNPJ ou PF autônomo) para vincular pessoas e negócios. Pessoas físicas sem empresa também podem ser cadastradas direto nos Contatos.</p>
              {canCreate && <div className="empty-actions"><button type="button" className="btn btn-primary" onClick={() => setCompanyOpen(true)}><Icon name="plus" size={16} />Nova empresa</button></div>}
            </div>
          ) : !filteredCompanies.length ? (
            <div className="empty">
              <p className="et">Nenhuma empresa bate com esta busca</p>
              <p>Ajuste a busca para encontrar outra empresa.</p>
              <div className="empty-actions"><button type="button" className="btn btn-primary" onClick={() => setCompanyQuery('')}>Limpar busca</button></div>
            </div>
          ) : (
            <section className="table-card" aria-label="Lista de empresas">
              <div className="thead" aria-hidden="true"><span>Empresa</span><span>Documento</span><span>Segmento</span><span>Contatos vinculados</span><span /></div>
              <div className="list-wrap catalog">
                {filteredCompanies.map((company) => {
                  const linked = linkedByCompany.get(company.id) ?? [];
                  const doc = companyDocText(company);
                  return (
                    <div className="row catalog-row" key={company.id} data-company-row={company.id}>
                      <span className="c-name">
                        <span className="c-avatar" aria-hidden="true">{initials(company.razao)}</span>
                        <span className="c-ntexts">
                          <span className="c-person">{company.documentType === 'CPF' ? 'PF · ' : 'PJ · '}{company.razao}</span>
                          <span className="c-company">{linked.length ? linked.map((c) => c.name).join(', ') : 'Nenhum contato no seu escopo'}</span>
                        </span>
                      </span>
                      <span className="c-cell tabular-nums">{doc || '—'}</span>
                      <span className="c-cell">{company.segment}</span>
                      <span className="c-cell">
                        {linked.length > 0 ? (
                          <button type="button" className="link-btn" onClick={() => openCompanyPeople(company)} aria-label={`Ver ${linked.length} ${linked.length === 1 ? 'contato' : 'contatos'} de ${company.razao}`}>
                            {linked.length} {linked.length === 1 ? 'contato' : 'contatos'}
                          </button>
                        ) : '0 contatos'}
                      </span>
                      <span>
                        {canCreate && <button type="button" className="icon-btn" aria-label={`Editar ${company.razao}`} title="Editar" onClick={() => setEditingCompany(company)}><Icon name="edit" size={16} /></button>}
                      </span>
                    </div>
                  );
                })}
              </div>
              <footer className="foot"><span className="tabular-nums">1–{filteredCompanies.length} de {companies.length}</span><span className="spacer" /><span>Dados limitados pelo seu escopo de acesso</span></footer>
            </section>
          )}
        </div>
      )}

      {section === 'produtos' && (
        <div className="section-body">
          <div className="catalog-toolbar">
            <label className="search field-control catalog-search">
              <Icon name="search" size={16} />
              <input type="search" value={productQuery} onChange={(e) => setProductQuery(e.target.value)} placeholder="Buscar produto ou serviço…" aria-label="Buscar produtos" />
            </label>
            <span className="result-count tabular-nums" aria-live="polite">{filteredProducts.length} produto{filteredProducts.length === 1 ? '' : 's'}</span>
          </div>
          {mutationError && <div className="inline-error" role="alert">{mutationError}<button type="button" onClick={() => setMutationError(null)}>Fechar</button></div>}
          {productsError && !products ? (
            <div className="empty">
              <p className="et">Não foi possível carregar os produtos</p>
              <p>{productsError}</p>
              <div className="empty-actions"><button type="button" className="btn btn-secondary" onClick={reload}>Tentar novamente</button></div>
            </div>
          ) : !products?.length ? (
            <div className="empty">
              <p className="et">Nenhum produto cadastrado</p>
              <p>Cadastre os produtos e serviços que você vende para montar o catálogo usado nos negócios.</p>
              {canCreate && <div className="empty-actions"><button type="button" className="btn btn-primary" onClick={() => setProductEditor({ product: null })}><Icon name="plus" size={16} />Novo produto</button></div>}
            </div>
          ) : !filteredProducts.length ? (
            <div className="empty">
              <p className="et">Nenhum produto bate com esta busca</p>
              <p>Ajuste a busca para encontrar outro produto.</p>
              <div className="empty-actions"><button type="button" className="btn btn-primary" onClick={() => setProductQuery('')}>Limpar busca</button></div>
            </div>
          ) : (
            <section className="table-card" aria-label="Lista de produtos">
              <div className="thead" aria-hidden="true"><span>Produto / serviço</span><span>Status</span><span>Preço base</span><span /></div>
              <div className="list-wrap catalog">
                {filteredProducts.map((product) => (
                  <div className="row catalog-row" key={product.id} data-product-row={product.id}>
                    <span className="c-person product-name">{product.name}</span>
                    <span className="c-cell"><span className={`product-status${product.active ? ' is-active' : ''}`}><i className="type-dot" aria-hidden="true" />{product.active ? 'Ativo' : 'Inativo'}</span></span>
                    <span className="c-cell tabular-nums">{money(product.priceCents)}</span>
                    <span>
                      {canCreate && <button type="button" className="icon-btn" aria-label={`Editar ${product.name}`} title="Editar" onClick={() => setProductEditor({ product })}><Icon name="edit" size={16} /></button>}
                      {canCreate && (
                        <button type="button" className="icon-btn" disabled={productBusy !== null} onClick={() => { void toggleProduct(product); }}
                          aria-label={product.active ? `Desativar ${product.name}` : `Ativar ${product.name}`} title={product.active ? 'Desativar' : 'Ativar'}>
                          <Icon name={product.active ? 'pause' : 'play'} size={16} />
                        </button>
                      )}
                    </span>
                  </div>
                ))}
              </div>
              <footer className="foot"><span className="tabular-nums">1–{filteredProducts.length} de {products.length}</span><span className="spacer" /><span>Dados limitados pelo seu escopo de acesso</span></footer>
            </section>
          )}
        </div>
      )}

      {companyOpen && <CompanyFormModal onClose={() => setCompanyOpen(false)}
        onSaved={(company) => { setCompanies((prev) => [...prev, company].sort((a, b) => a.razao.localeCompare(b.razao, 'pt-BR'))); setCompanyOpen(false); showToast(`${company.razao} cadastrada.`); }} />}
      {editingCompany && <CompanyEditSheet company={editingCompany} onClose={() => setEditingCompany(null)}
        onSaved={(company) => {
          setCompanies((prev) => prev.map((c) => c.id === company.id ? company : c).sort((a, b) => a.razao.localeCompare(b.razao, 'pt-BR')));
          setContacts((prev) => prev?.map((c) => c.companyPjId === company.id ? { ...c, company } : c) ?? null);
          setEditingCompany(null); showToast(`${company.razao} atualizada.`);
        }} />}
      {productEditor && <ProductFormModal product={productEditor.product ?? undefined} onClose={() => setProductEditor(null)}
        onSaved={(product) => {
          setProducts((prev) => {
            const list = prev ?? [];
            const exists = list.some((i) => i.id === product.id);
            return (exists ? list.map((i) => i.id === product.id ? product : i) : [...list, product]).sort(catalogOrder);
          });
          setProductEditor(null); showToast(`${product.name} salvo.`);
        }} />}

      {createOpen && <ContactCreateSheet companies={companies} onClose={() => setCreateOpen(false)}
        onSaved={(contact) => {
          setContacts((prev) => prev ? [...prev, contact].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')) : [contact]);
          setCreateOpen(false); setDetailId(contact.id); showToast(`${contact.name} criado.`);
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

function CompanyEditSheet({ company, onClose, onSaved }: { company: CompanyDto; onClose: () => void; onSaved: (company: CompanyDto) => void }) {
  const [razao, setRazao] = useState(company.razao);
  const [segment, setSegment] = useState(company.segment);
  const [documentType, setDocumentType] = useState<DocumentType>(company.documentType);
  const [document, setDocument] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const currentDoc = companyDocText(company);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const wire: Record<string, unknown> = {};
    if (razao.trim() !== company.razao) wire.razaoSocial = razao.trim();
    if (segment.trim() !== company.segment) wire.segmento = segment.trim();
    const input = wire as UpdateCompanyInput;
    const rawDoc = document.trim();
    if (rawDoc) input.document = { type: documentType, value: rawDoc };
    if (Object.keys(input).length === 0) { onClose(); return; }
    setSubmitting(true); setError(null);
    try { onSaved(await apiRequest<CompanyDto>(`/api/companies/${encodeURIComponent(company.id)}`, { method: 'PATCH', body: input })); }
    catch (reason) { setError(errorMessage(reason)); setSubmitting(false); }
  }

  return (
    <Sheet open title="Editar empresa" subtitle={company.razao} width="md" dismissDisabled={submitting} onClose={onClose}
      footer={<>
        <button type="button" className="button button-secondary" onClick={onClose} disabled={submitting}>Cancelar</button>
        <button type="submit" form="contacts-company-edit-form" className="button button-primary" disabled={submitting}>{submitting ? 'Salvando…' : 'Salvar alterações'}</button>
      </>}>
      <form id="contacts-company-edit-form" className="contacts-createform" onSubmit={(e) => { void handleSubmit(e); }}>
        <div className="contacts-form-err" role="alert" aria-live="polite">{error && <><Icon name="warning" size={15} /><span>{error}</span></>}</div>
        <label className="field"><span>{documentType === 'CPF' ? 'Nome do autônomo' : 'Razão social'}</span>
          <input className="text-input" required minLength={2} maxLength={160} value={razao} onChange={(e) => setRazao(e.target.value)} disabled={submitting} /></label>
        <div className="field-row">
          <label className="field field-half"><span>Tipo de documento</span>
            <select className="text-input" value={documentType} onChange={(e) => setDocumentType(e.target.value as DocumentType)} disabled={submitting}>
              <option value="CNPJ">CNPJ</option><option value="CPF">CPF</option>
            </select></label>
          <label className="field field-half"><span>{documentType}{currentDoc ? ` (atual: ${currentDoc})` : ''}</span>
            <input className="text-input tabular-nums" inputMode="numeric" maxLength={18} value={document} onChange={(e) => setDocument(e.target.value)} disabled={submitting} placeholder={currentDoc || (documentType === 'CNPJ' ? '00.000.000/0001-00' : '000.000.000-00')} /></label>
        </div>
        <label className="field"><span>Segmento</span>
          <input className="text-input" required minLength={2} maxLength={80} value={segment} onChange={(e) => setSegment(e.target.value)} disabled={submitting} /></label>
        <p className="field-hint">Deixe o documento vazio para manter o atual.</p>
      </form>
    </Sheet>
  );
}

function ContactCreateSheet({ companies, onClose, onSaved }: { companies: CompanyDto[]; onClose: () => void; onSaved: (contact: ContactDto) => void }) {
  const [name, setName] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [type, setType] = useState<ContactDto['type']>('Lead');
  const [origin, setOrigin] = useState<string>('Direto');
  const [kind, setKind] = useState<Kind>('PF');
  const [companyPjId, setCompanyPjId] = useState('');
  const [document, setDocument] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const companyRequired = kind !== 'PF';
  const documentType: DocumentType = kind === 'PJ_EMPRESA' ? 'CNPJ' : 'CPF';
  const eligibleCompanies = kind === 'PJ_EMPRESA' ? companies.filter((c) => c.documentType === 'CNPJ') : companies;
  const submitDisabled = submitting || (companyRequired && !eligibleCompanies.length);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const input: CreateContactInput = { name: name.trim(), roleTitle: roleTitle.trim(), email: email.trim(), phone: phone.trim(), type, origin: origin as CreateContactInput['origin'] };
    const value = document.trim();
    if (value) input.document = { type: documentType, value };
    if (companyRequired && companyPjId) input.companyPjId = companyPjId;
    // Mesmo schema do backend (contracts): valida aqui, feedback por campo.
    const check = validateForm(createContactSchema, input);
    setFieldErrors(check.fieldErrors);
    if (check.message) { setError(check.message); return; }
    setSubmitting(true); setError(null);
    try { onSaved(await apiRequest<ContactDto>('/api/contacts', { method: 'POST', body: check.data ?? input })); }
    catch (reason) { setFieldErrors(fieldErrorsOf(reason)); setError(errorMessage(reason)); setSubmitting(false); }
  }

  return (
    <Sheet open title="Novo contato" subtitle="Escolha o modo — o documento muda junto." width="md" dismissDisabled={submitting} onClose={onClose}
      footer={<>
        <button type="button" className="button button-secondary" onClick={onClose} disabled={submitting}>Cancelar</button>
        <button type="submit" form="contacts-create-form" className="button button-primary" disabled={submitDisabled}>{submitting ? 'Criando…' : 'Salvar contato'}</button>
      </>}>
      <form id="contacts-create-form" className="contacts-createform" onSubmit={(e) => { void handleSubmit(e); }}>
        <div className="contacts-form-err" role="alert" aria-live="polite">{error && <><Icon name="warning" size={15} /><span>{error}</span></>}</div>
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
        <label className="field"><span>Nome</span><input className="text-input" required value={name} onChange={(e) => setName(e.target.value)} disabled={submitting} placeholder="Nome completo" aria-invalid={!!fieldErrors.name} /><FieldError errors={fieldErrors} field="name" /></label>
        <label className="field"><span>Cargo</span><input className="text-input" required value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} disabled={submitting} placeholder="Cargo / função" aria-invalid={!!fieldErrors.roleTitle} /><FieldError errors={fieldErrors} field="roleTitle" /></label>
        <label className="field"><span>E-mail</span><input className="text-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} disabled={submitting} placeholder="nome@empresa.com.br" aria-invalid={!!fieldErrors.email} /><FieldError errors={fieldErrors} field="email" /></label>
        <label className="field"><span>Telefone / WhatsApp</span><input className="text-input tabular-nums" required type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} disabled={submitting} placeholder="(11) 90000-0000" aria-invalid={!!fieldErrors.phone} /><FieldError errors={fieldErrors} field="phone" /></label>
        <label className="field"><span>{documentType}{companyRequired ? '' : ' (opcional)'}</span>
          <input className="text-input tabular-nums" required={companyRequired} inputMode="numeric" maxLength={18} value={document} onChange={(e) => setDocument(e.target.value)} disabled={submitting} placeholder={documentType === 'CNPJ' ? '00.000.000/0001-00' : '000.000.000-00'} aria-invalid={!!(fieldErrors.document || fieldErrors['document.value'])} /><FieldError errors={fieldErrors} field={fieldErrors['document.value'] ? 'document.value' : 'document'} /></label>
        <label className="field"><span>Tipo</span>
          <select className="text-input" value={type} onChange={(e) => setType(e.target.value as ContactDto['type'])} disabled={submitting}>
            <option value="Lead">Lead</option><option value="Cliente">Cliente</option>
          </select></label>
        <label className="field"><span>Origem</span>
          <select className="text-input" value={origin} onChange={(e) => setOrigin(e.target.value)} disabled={submitting}>
            {contactOrigins.map((o) => <option key={o} value={o}>{o}</option>)}
          </select></label>
        {companyRequired && (
          <label className="field"><span>Empresa</span>
            <select className="text-input" required value={companyPjId} onChange={(e) => setCompanyPjId(e.target.value)} disabled={submitting || !eligibleCompanies.length}>
              <option value="">Selecione uma empresa</option>
              {eligibleCompanies.map((c) => <option key={c.id} value={c.id}>{c.razao}</option>)}
            </select>
            {!eligibleCompanies.length && <span className="field-hint">Cadastre uma empresa antes na seção Empresas.</span>}
          </label>
        )}
        {kind === 'PJ_EMPRESA' && (
          <p className="contacts-consequence">Modo PJ: a empresa terá a <strong>mesma razão social e o mesmo CNPJ</strong> informados.</p>
        )}
      </form>
    </Sheet>
  );
}

