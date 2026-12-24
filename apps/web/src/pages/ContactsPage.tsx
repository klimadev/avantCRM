import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CompanyDto, ContactDto, ContactProfileDto, DealDto,
  EquipeOverviewDto, FunnelDto, ProductDto, TouchChannel,
} from '@avantcrm/contracts';
import { contactOrigins, formatDocument } from '@avantcrm/contracts';
import { useSearchParams } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { CompanyFormModal } from '../components/base/CompanyFormModal';
import { ProductFormModal } from '../components/base/ProductFormModal';
import { ErrorState, LoadingSkeleton } from '../components/Ui';
import { useAuth } from '../auth/auth-context';
import { usePageHeader } from '../components/shell/page-header-context';
import { apiRequest, errorMessage } from '../lib/api';

import { ContactDetail } from './contacts/ContactDetail';
import { CompanyEditSheet } from './contacts/CompanyEditSheet';
import { ContactCreateSheet } from './contacts/ContactCreateSheet';
import { ContactsList, digits, docOf } from './contacts/ContactsList';

import { Button } from '../components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog';
import { Input } from '../components/ui/input';
import { Badge } from '../components/ui/badge';
import { Avatar, AvatarFallback } from '../components/ui/avatar';

/* ── Contatos fiel à imagem do protótipo Noite ────────────────────────────
   Pagehead "Contatos · N / Quem precisa de retorno, quem está quente e o
   que vem a seguir." + CTA (topbar via usePageHeader) · views com
   indicador deslizante · busca/filtros/popover em português · grade
   Etapa/Último/Follow-up/Resp com dados reais (profile.deals, lastTouch,
   nextFollowUp) · split-view. Seções Empresas/Produtos seguem acessíveis
   via rail (sistema) e deep links legados (?secao=), mas NÃO ocupam aba na
   página: a imagem manda. A página agora é composta sobre shadcn/ui +
   Radix + Tailwind v4 (components/ui); contacts.css foi removida. */
type Section = 'pessoas' | 'empresas' | 'produtos';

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

  const canCreate = user?.role.permissions.includes('vendas.create') ?? false;
  const canDelete = user?.role.permissions.includes('vendas.archive') ?? false;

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

  usePageHeader({
    subtitle: 'Quem precisa de retorno, quem está quente e o que vem a seguir.',
  });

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

  const chipList = (
    <div className="flex flex-wrap gap-2" aria-label="Filtros ativos">
      {chips.map((chip) => (
        <span key={chip.label} className="inline-flex items-center gap-2 rounded-full border border-border bg-muted px-3 py-1 text-[12px] font-medium text-muted-foreground">
          <span>{chip.label}</span>
          <button type="button" onClick={chip.clear} aria-label={`Remover filtro ${chip.label}`} className="w-5 h-5 rounded-full flex items-center justify-center text-muted-foreground hover:bg-accent/50">
            <Icon name="close" size={12} aria-hidden="true" />
          </button>
        </span>
      ))}
      <button type="button" onClick={clearAll} className="text-[12px] font-medium text-muted-foreground underline-offset-4 hover:underline px-1">Limpar filtros</button>
    </div>
  );

  const filterPanel = draft && (
    <div ref={panelRef} id="contacts-filter-panel" className="absolute z-50 mt-2 w-[340px] max-w-[calc(100vw-24px)] max-h-[calc(100dvh-260px)] overflow-y-auto border border-border rounded-xl bg-background shadow-lg flex flex-col" role="dialog" aria-label="Filtros">
      <div className="flex items-center justify-between gap-2 p-3 border-b border-border bg-background">
        <span className="font-semibold text-sm text-foreground">Filtros</span>
        {draftActiveCount > 0 && (
          <Button variant="outline" size="sm" className="px-2" onClick={() => setDraft(EMPTY_FILTERS)} title="Limpar filtros do rascunho" aria-label="Limpar filtros do rascunho">
            <span className="tabular-nums text-xs">{draftActiveCount}</span> <Icon name="close" size={11} aria-hidden="true" />
          </Button>
        )}
        <Button variant="ghost" size="sm" className="p-1" aria-label="Fechar filtros" onClick={closePanel}>
          <Icon name="close" size={15} aria-hidden="true" />
        </Button>
      </div>
      <div className="p-3">
        <div className="relative">
          <Icon name="search" size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            type="search"
            value={fpQ}
            onChange={(e) => setFpQ(e.target.value)}
            placeholder="Buscar atributos…"
            aria-label="Buscar atributos"
            className="pl-10"
          />
        </div>
      </div>
      <div className="p-3 space-y-1 border-t border-border">
        {FILTER_GROUPS.map((group) => {
          const options = groupOptionsFor(group.key).filter((o) => o.label.toLocaleLowerCase('pt-BR').includes(fpQ.trim().toLocaleLowerCase('pt-BR')));
          const collapsed = collapsedGroups.has(group.key);
          return (
            <div key={group.key} className="border-b border-border last:border-0">
              <div className="flex items-center justify-between gap-2">
                <Button variant="ghost" className="flex w-full items-center gap-2 text-sm font-semibold text-foreground text-left px-0 py-2" aria-expanded={!collapsed} onClick={() => toggleGroup(group.key)}>
                  {group.label}
                  <Icon name="chevron-down" size={14} className={`ml-auto ${collapsed ? '' : 'rotate-180'}`} aria-hidden="true" />
                </Button>
                {isFilterSet(draft, group.key) && (
                  <Button variant="outline" size="sm" className="px-2" aria-label={`Limpar filtro ${group.label}`} onClick={() => setDraft((prev) => (prev ? { ...prev, [group.key]: group.key === 'hasDeal' ? '' : '' } : prev))}>
                    <Icon name="close" size={11} aria-hidden="true" /> <span className="hidden sm:inline">Limpar</span>
                  </Button>
                )}
              </div>
              {!collapsed && (
                <div role="radiogroup" aria-label={group.label} className="p-2 space-y-1">
                  {options.map((option) => {
                    const checked = draft[group.key] === option.value;
                    return (
                      <label key={option.value || '__all__'} className="flex items-center gap-3 rounded-lg border border-transparent p-2 text-sm cursor-pointer select-none hover:bg-accent/50 hover:text-foreground transition-colors">
                        <input
                          type="radio"
                          checked={checked}
                          name={`contacts-filter-${group.key}`}
                          onChange={() => setDraft((prev) => (prev ? { ...prev, [group.key]: option.value } : prev))}
                          className={`w-4 h-4 shrink-0 rounded-full border-2 text-primary ${checked ? 'border-primary bg-primary' : 'border-input'}`}
                        />
                        <span className="flex-1 truncate">{option.label}</span>
                        <span className="text-[12px] tabular-nums text-muted-foreground">{optionCount(panelBase, group.key, option.value)}</span>
                      </label>
                    );
                  })}
                  {options.length === 0 && <p className="text-sm text-muted-foreground px-2">Nenhum atributo encontrado.</p>}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="border-t border-border p-3 flex justify-end gap-2 bg-background/50">
        <Button variant="outline" size="sm" onClick={() => setDraft(EMPTY_FILTERS)}>Limpar</Button>
        <Button size="sm" disabled={!draftDirty} onClick={applyDraft}>Aplicar</Button>
      </div>
    </div>
  );

  const toolbarSlot = (
    <div className="flex items-center gap-3 flex-wrap min-w-0">
      <div className="flex-1 min-w-[260px] relative">
        <Icon name="search" size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar por nome, telefone, e-mail ou CPF…"
          aria-label="Buscar contatos"
          className="pl-10"
        />
      </div>
      <div className="relative inline-block shrink-0">
        <Button ref={filtersBtnRef} variant="outline" size="sm" onClick={() => { if (draft) closePanel(); else openFilters(); }}
          aria-haspopup="true" aria-expanded={draft !== null} aria-controls="contacts-filter-panel"
          aria-label={chips.length > 0 ? `Filtros (${chips.length} ativos)` : 'Filtros'}>
          <Icon name="filter" size={15} aria-hidden="true" />
          <span>Filtros</span>
          {chips.length > 0 && <Badge variant="outline" className="ml-2 hidden md:inline-block">{chips.length}</Badge>}
        </Button>
        {filterPanel}
      </div>
      {chips.length > 0 && chipList}
      {error && contacts &&         <div className="flex items-center gap-[7px] p-2 px-2.5 text-danger bg-danger-bg border border-danger-border rounded-lg text-[11px] flex-wrap" role="alert">{error}</div>}
    </div>
  );

  return (
    <div className="flex flex-col min-w-0 min-h-0 h-full gap-0 p-4 sm:p-6">
      <header className="flex items-center justify-between gap-3 px-4 py-3">
        {canCreate && section === 'pessoas' && (
          <Button onClick={() => setCreateOpen(true)}>
            <Icon name="plus" size={15} aria-hidden="true" /> Novo contato
          </Button>
        )}
        {canCreate && section === 'empresas' && (
          <Button onClick={() => setCompanyOpen(true)}>
            <Icon name="plus" size={15} aria-hidden="true" /> Nova empresa
          </Button>
        )}
        {canCreate && section === 'produtos' && (
          <Button onClick={() => setProductEditor({ product: null })}>
            <Icon name="plus" size={15} aria-hidden="true" /> Novo produto
          </Button>
        )}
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
            toolbarSlot={toolbarSlot}
          />
        </>
      )}

      {section === 'empresas' && (
        <div className="flex flex-col min-h-0">
          <div className="flex items-center gap-3 flex-wrap pb-2">
            <div className="flex-1 min-w-[260px] relative">
              <Icon name="search" size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                type="search"
                value={companyQuery}
                onChange={(e) => setCompanyQuery(e.target.value)}
                placeholder="Buscar por razão social, segmento ou CPF/CNPJ…"
                aria-label="Buscar empresas"
                className="pl-10"
              />
            </div>
            <span className="text-sm text-muted-foreground tabular-nums whitespace-nowrap">{filteredCompanies.length} empresa{filteredCompanies.length === 1 ? '' : 's'}</span>
          </div>
          {mutationError &&         <div className="mb-2 flex items-center gap-[7px] p-2 px-2.5 text-danger bg-danger-bg border border-danger-border rounded-lg text-[11px] flex-wrap" role="alert">{mutationError}<button type="button" onClick={() => setMutationError(null)}>Fechar</button></div>}
          {!companies.length ? (
            <div className="flex flex-col items-center justify-center pt-16 text-center">
              <p className="font-semibold text-sm text-foreground">Nenhuma empresa cadastrada</p>
              <p className="text-sm text-muted-foreground max-w-[52ch]">Cadastre uma empresa (PJ com CNPJ ou PF autônomo) para vincular pessoas e negócios. Pessoas físicas sem empresa também podem ser cadastradas direto nos Contatos.</p>
              {canCreate && <div className="mt-6"><Button onClick={() => setCompanyOpen(true)}><Icon name="plus" size={15} aria-hidden="true" /> Nova empresa</Button></div>}
            </div>
          ) : !filteredCompanies.length ? (
            <div className="flex flex-col items-center justify-center pt-16 text-center">
              <p className="font-semibold text-sm text-foreground">Nenhuma empresa bate com esta busca</p>
              <p className="text-sm text-muted-foreground max-w-[52ch]">Ajuste a busca para encontrar outra empresa.</p>
              <div className="mt-6"><Button variant="outline" onClick={() => setCompanyQuery('')}>Limpar busca</Button></div>
            </div>
          ) : (
            <section className="rounded-xl border border-border bg-background flex flex-col overflow-hidden" aria-label="Lista de empresas">
              <div className="grid grid-cols-[2fr_1fr_1fr_1fr_36px] items-center gap-3 border-b border-border px-4 py-3 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                <span>Empresa</span><span>Documento</span><span>Segmento</span><span>Contatos vinculados</span><span className="sr-only" />
              </div>
              <div className="flex flex-col min-h-0 overflow-y-auto">
                {filteredCompanies.map((company) => {
                  const linked = linkedByCompany.get(company.id) ?? [];
                  const doc = companyDocText(company);
                  return (
                    <div className="grid grid-cols-[2fr_1fr_1fr_1fr_36px] items-center gap-3 px-4 py-3 border-b border-border hover:bg-accent/50" key={company.id} data-company-row={company.id}>
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar className="shrink-0"><AvatarFallback className="text-[12px] font-semibold">{initials(company.razao)}</AvatarFallback></Avatar>
                        <div className="flex flex-col min-w-0">
                          <span className="font-medium text-foreground truncate">{company.documentType === 'CPF' ? 'PF · ' : 'PJ · '}{company.razao}</span>
                          <span className="text-[12px] text-muted-foreground truncate">{linked.length ? linked.map((c) => c.name).join(', ') : 'Nenhum contato no seu escopo'}</span>
                        </div>
                      </div>
                      <span className="text-[12px] tabular-nums text-muted-foreground">{doc || '—'}</span>
                      <span className="text-[12px] text-muted-foreground truncate">{company.segment}</span>
                      <span className="min-w-0">
                        {linked.length > 0 ? (
                          <Button variant="link" size="sm" className="p-0 min-w-[fit]" onClick={() => openCompanyPeople(company)} aria-label={`Ver ${linked.length} ${linked.length === 1 ? 'contato' : 'contatos'} de ${company.razao}`}>
                            {linked.length} {linked.length === 1 ? 'contato' : 'contatos'}
                          </Button>
                        ) : '0 contatos'}
                      </span>
                      <span>
                        {canCreate && <Button variant="ghost" size="icon" className="p-0" aria-label={`Editar ${company.razao}`} title="Editar" onClick={() => setEditingCompany(company)}><Icon name="edit" size={16} aria-hidden="true" /></Button>}
                      </span>
                    </div>
                  );
                })}
              </div>
              <footer className="flex items-center gap-4 border-t border-border px-4 py-3 text-sm text-muted-foreground bg-background">
                <span className="tabular-nums">1–{filteredCompanies.length} de {companies.length}</span><span className="flex-1" /><span>Dados limitados pelo seu escopo de acesso</span>
              </footer>
            </section>
          )}
        </div>
      )}

      {section === 'produtos' && (
        <div className="flex flex-col min-h-0">
          <div className="flex items-center gap-3 flex-wrap pb-2">
            <div className="flex-1 min-w-[260px] relative">
              <Icon name="search" size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                type="search"
                value={productQuery}
                onChange={(e) => setProductQuery(e.target.value)}
                placeholder="Buscar produto ou serviço…"
                aria-label="Buscar produtos"
                className="pl-10"
              />
            </div>
            <span className="text-sm text-muted-foreground tabular-nums whitespace-nowrap">{filteredProducts.length} produto{filteredProducts.length === 1 ? '' : 's'}</span>
          </div>
          {mutationError &&         <div className="mb-2 flex items-center gap-[7px] p-2 px-2.5 text-danger bg-danger-bg border border-danger-border rounded-lg text-[11px] flex-wrap" role="alert">{mutationError}<button type="button" onClick={() => setMutationError(null)}>Fechar</button></div>}
          {productsError && !products ? (
            <div className="flex flex-col items-center justify-center pt-16 text-center">
              <p className="font-semibold text-sm text-foreground">Não foi possível carregar os produtos</p>
              <p className="text-sm text-muted-foreground max-w-[52ch]">{productsError}</p>
              <div className="mt-6"><Button variant="outline" onClick={reload}>Tentar novamente</Button></div>
            </div>
          ) : !products?.length ? (
            <div className="flex flex-col items-center justify-center pt-16 text-center">
              <p className="font-semibold text-sm text-foreground">Nenhum produto cadastrado</p>
              <p className="text-sm text-muted-foreground max-w-[52ch]">Cadastre os produtos e serviços que você vende para montar o catálogo usado nos negócios.</p>
              {canCreate && <div className="mt-6"><Button onClick={() => setProductEditor({ product: null })}><Icon name="plus" size={15} aria-hidden="true" /> Novo produto</Button></div>}
            </div>
          ) : !filteredProducts.length ? (
            <div className="flex flex-col items-center justify-center pt-16 text-center">
              <p className="font-semibold text-sm text-foreground">Nenhum produto bate com esta busca</p>
              <p className="text-sm text-muted-foreground max-w-[52ch]">Ajuste a busca para encontrar outro produto.</p>
              <div className="mt-6"><Button variant="outline" onClick={() => setProductQuery('')}>Limpar busca</Button></div>
            </div>
          ) : (
            <section className="rounded-xl border border-border bg-background flex flex-col overflow-hidden" aria-label="Lista de produtos">
              <div className="grid grid-cols-[2fr_1fr_1fr_1fr_36px] items-center gap-3 border-b border-border px-4 py-3 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                <span>Produto / serviço</span><span>Status</span><span>Preço base</span><span className="sr-only" />
              </div>
              <div className="flex flex-col min-h-0 overflow-y-auto">
                {filteredProducts.map((product) => (
                  <div className="grid grid-cols-[2fr_1fr_1fr_1fr_36px] items-center gap-3 px-4 py-3 border-b border-border hover:bg-accent/50" key={product.id} data-product-row={product.id}>
                    <span className="font-medium text-foreground truncate">{product.name}</span>
                    <span className="flex items-center gap-1.5 text-[12px]">
                      <span className={`w-1.5 h-1.5 rounded-full ${product.active ? 'bg-success' : 'bg-muted'}`} aria-hidden="true" />
                      {product.active ? 'Ativo' : 'Inativo'}
                    </span>
                    <span className="text-[12px] tabular-nums text-muted-foreground">{money(product.priceCents)}</span>
                    <span>
                      {canCreate && <Button variant="ghost" size="icon" className="p-0" aria-label={`Editar ${product.name}`} title="Editar" onClick={() => setProductEditor({ product })}><Icon name="edit" size={16} aria-hidden="true" /></Button>}
                      {canCreate && (
                        <Button variant="ghost" size="icon" className="p-0" disabled={productBusy !== null} onClick={() => { void toggleProduct(product); }}
                          aria-label={product.active ? `Desativar ${product.name}` : `Ativar ${product.name}`} title={product.active ? 'Desativar' : 'Ativar'}>
                          <Icon name={product.active ? 'pause' : 'play'} size={16} aria-hidden="true" />
                        </Button>
                      )}
                    </span>
                  </div>
                ))}
              </div>
              <footer className="flex items-center gap-4 border-t border-border px-4 py-3 text-sm text-muted-foreground bg-background">
                <span className="tabular-nums">1–{filteredProducts.length} de {products.length}</span><span className="flex-1" /><span>Dados limitados pelo seu escopo de acesso</span>
              </footer>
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
        <Dialog open={confirmDelete != null} onOpenChange={(open) => { if (!open) setConfirmDelete(null); }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Excluir contato</DialogTitle>
              <DialogDescription>{confirmDelete.length === 1 ? `Excluir ${confirmDelete[0]!.name}?` : `Excluir ${confirmDelete.length} contatos?`}</DialogDescription>
            </DialogHeader>
            <p className="text-sm text-muted-foreground">Esta ação não pode ser desfeita. {confirmDelete.length === 1
              ? 'Se houver negócios vinculados, a exclusão é bloqueada com explicação — nenhum negócio é apagado junto.'
              : 'Contatos com negócios vinculados são mantidos; os demais são excluídos.'}</p>
            <DialogFooter>
              <Button variant="outline" onClick={() => setConfirmDelete(null)}>Cancelar</Button>
              <Button variant="destructive" onClick={() => { void handleDelete(); }}>Excluir</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {toast && (
        <div className="fixed z-[80] left-1/2 -translate-x-1/2 bottom-6 max-w-[calc(100vw-32px)] flex items-center gap-3 rounded-xl border border-border bg-background px-4 py-3 text-sm font-medium text-foreground shadow-lg" role="status">
          <Icon name="check" size={15} className="text-primary" aria-hidden="true" />{toast}
        </div>
      )}
    </div>
  );
}
