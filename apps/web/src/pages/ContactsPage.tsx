import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CompanyDto, ContactDto, ContactProfileDto, CreateContactInput, DocumentType, EquipeOverviewDto, ProductDto, UpdateCompanyInput, UpdateContactInput } from '@avantcrm/contracts';
import { formatDocument } from '@avantcrm/contracts';
import { Link, useSearchParams } from 'react-router-dom';
import { Icon, type IconName } from '../components/Icon';
import { CompanyFormModal } from '../components/base/CompanyFormModal';
import { ProductFormModal } from '../components/base/ProductFormModal';
import { Sheet } from '../components/Sheet';
import { ErrorState, LoadingSkeleton } from '../components/Ui';
import { useAuth } from '../auth/auth-context';
import { apiRequest, apiUrl, errorMessage } from '../lib/api';
import '../styles/contacts.css';

type ViewKey = 'todos' | 'meus' | 'leads' | 'clientes';
type Density = 'comfortable' | 'compact';
type Kind = 'PF' | 'PF_EMPRESA' | 'PJ_EMPRESA';
// Seções da página única de Contatos (ex-BasePage): Pessoas é a lista atual;
// Empresas/Produtos foram fundidos aqui (?secao= na URL; /base redireciona).
type Section = 'pessoas' | 'empresas' | 'produtos';
const SECTIONS: { key: Section; label: string }[] = [
  { key: 'pessoas', label: 'Pessoas' },
  { key: 'empresas', label: 'Empresas' },
  { key: 'produtos', label: 'Produtos' },
];
function companyDocText(company: CompanyDto): string {
  if (company.documentType === 'CNPJ' && company.cnpj) return formatDocument('CNPJ', company.cnpj);
  if (company.documentType === 'CPF' && company.cpf) return formatDocument('CPF', company.cpf);
  return '';
}
function catalogOrder(a: ProductDto, b: ProductDto): number {
  return Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, 'pt-BR');
}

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

/* Empty state no idioma EXATO do protótipo Noite (.empty): respiro
   48px 24px, título 15px/600 ink-2, descrição muted 13px, ação primária
   accent sólido. SEM card: o empty ocupa a área da lista (a lista já é o
   card) — card-dentro-de-card é anti-ref explícita do DS §4. O ícone sai:
   o protótipo não usa ícone no empty. */
function ContactsEmpty({ icon: _icon, title, description, actions }: {
  icon: IconName;
  title: string;
  description: string;
  actions?: React.ReactNode;
}) {
  void _icon;
  return (
    <div className="contacts-empty" role="status">
      <p className="contacts-empty-title">{title}</p>
      <p className="contacts-empty-desc">{description}</p>
      {actions && <div className="contacts-empty-actions">{actions}</div>}
    </div>
  );
}

export function ContactsPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawSection = searchParams.get('secao');
  const initialSection: Section = rawSection === 'empresas' || rawSection === 'produtos' ? rawSection : 'pessoas';
  // Deep links legados de /base preservados pelo redirect: ?create= abre o modal
  // certo já na seção certa; ?contato= abre o detalhe. O param é consumido 1× e
  // removido da URL (history volta para a tela anterior, como a BasePage fazia).
  const deepLink = useMemo(() => ({
    create: searchParams.get('create'),
    contato: searchParams.get('contato'),
  }), [searchParams]);
  // Seção derivada da URL (?secao=): sem estado duplicado — clique e links
  // externos escrevem na URL e a seção segue a fonte única.
  const section: Section = initialSection;
  const setSection = useCallback((key: Section) => {
    const next = new URLSearchParams(searchParams);
    if (key === 'pessoas') next.delete('secao'); else next.set('secao', key);
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);
  const [products, setProducts] = useState<ProductDto[] | null>(null);
  const [productsError, setProductsError] = useState<string | null>(null);
  const [companyQuery, setCompanyQuery] = useState('');
  const [productQuery, setProductQuery] = useState('');
  const [companyOpen, setCompanyOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState<CompanyDto | null>(null);
  const [productEditor, setProductEditor] = useState<{ product: ProductDto | null } | null>(null);
  const [productBusy, setProductBusy] = useState<string | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [contacts, setContacts] = useState<ContactDto[] | null>(null);
  const [companies, setCompanies] = useState<CompanyDto[]>([]);
  const selectSection = setSection;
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
      apiRequest<ProductDto[]>('/api/products', { signal: controller.signal }),
    ]).then(([contactsResult, companiesResult, equipeResult, productsResult]) => {
      if (controller.signal.aborted) return;
      if (contactsResult.status === 'fulfilled') setContacts(contactsResult.value); else setError(errorMessage(contactsResult.reason));
      if (companiesResult.status === 'fulfilled') setCompanies(companiesResult.value);
      if (equipeResult.status === 'fulfilled') setMembers(equipeResult.value.members);
      if (productsResult.status === 'fulfilled') { setProducts(productsResult.value); setProductsError(null); }
      else setProductsError(errorMessage(productsResult.reason));
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [attempt]);

  // Consome ?create= / ?contato= uma única vez (deep links de /base e onboarding).
  useEffect(() => {
    const { create, contato } = deepLink;
    if (!create && !contato) return;
    if (contacts === null) return;
    const applyDeepLink = () => {
      const next = new URLSearchParams(searchParams);
      next.delete('create');
      if (create === 'company') { next.set('secao', 'empresas'); setCompanyOpen(true); }
      else if (create === 'product') { next.set('secao', 'produtos'); setProductEditor({ product: null }); }
      else if (create === 'contact') { next.delete('secao'); setCreateOpen(true); }
      if (contato && contacts.some((c) => c.id === contato)) { next.delete('secao'); setDetailId(contato); }
      if (contato) next.delete('contato');
      setSearchParams(next, { replace: true });
    };
    let cancelled = false;
    queueMicrotask(() => { if (!cancelled) applyDeepLink(); });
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
    const digitsQuery = digits(normalized);
    return companies.filter((company) => {
      if (!normalized) return true;
      const doc = companyDocText(company);
      const raw = company.cnpj ?? company.cpf ?? '';
      return [company.razao, company.segment, doc, company.documentType]
        .some((v) => v.toLocaleLowerCase('pt-BR').includes(normalized))
        || (digitsQuery.length >= 3 && raw.includes(digitsQuery));
    });
  }, [companies, companyQuery]);
  const filteredProducts = useMemo(() => {
    const normalized = productQuery.trim().toLocaleLowerCase('pt-BR');
    return (products ?? []).filter((product) => !normalized || product.name.toLocaleLowerCase('pt-BR').includes(normalized));
  }, [products, productQuery]);

  const openCompanyPeople = useCallback((company: CompanyDto) => {
    setFilters((prev) => ({ ...prev, companyId: company.id }));
    setSection('pessoas');
    const next = new URLSearchParams(searchParams);
    next.delete('secao');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams, setSection]);

  async function toggleProduct(product: ProductDto) {
    setProductBusy(product.id);
    setMutationError(null);
    try {
      const updated = await apiRequest<ProductDto>(`/api/products/${encodeURIComponent(product.id)}`, { method: 'PATCH', body: { active: !product.active } });
      setProducts((prev) => prev ? prev.map((item) => item.id === updated.id ? updated : item).sort(catalogOrder) : prev);
      showToast(updated.active ? `${updated.name} ativado.` : `${updated.name} desativado.`);
    } catch (reason) {
      setMutationError(errorMessage(reason));
    } finally {
      setProductBusy(null);
    }
  }

  if (loading && !contacts) return <LoadingSkeleton variant="table" />;
  if (error && !contacts) return <ErrorState message={error} onRetry={reload} />;

  const bulkList = (contacts ?? []).filter((c) => selected.has(c.id));

  return (
    <div className="contacts-page">
      <div className="contacts-head">
        <div className="contacts-head-copy">
          <h1>{section === 'empresas' ? 'Empresas' : section === 'produtos' ? 'Produtos' : 'Contatos'} <span className="contacts-count tabular-nums">· {section === 'empresas' ? companies.length : section === 'produtos' ? (products?.length ?? 0) : (contacts?.length ?? 0)}</span></h1>
          <p className="contacts-head-sub">{section === 'empresas' ? 'PJ e PF cadastradas, com quem está vinculado a cada uma.' : section === 'produtos' ? 'Catálogo comercial usado nos negócios.' : 'Quem está na carteira e quem responde a quem.'}</p>
        </div>
        {canCreate && section === 'pessoas' && <button type="button" className="button button-primary contacts-cta" onClick={() => setCreateOpen(true)}><Icon name="plus" size={16} />Novo contato</button>}
        {canCreate && section === 'empresas' && <button type="button" className="button button-primary contacts-cta" onClick={() => setCompanyOpen(true)}><Icon name="plus" size={16} />Nova empresa</button>}
        {canCreate && section === 'produtos' && <button type="button" className="button button-primary contacts-cta" onClick={() => setProductEditor({ product: null })}><Icon name="plus" size={16} />Novo produto</button>}
      </div>

      {/* Uma fileira só (protótipo: .views): Pessoas hospeda as views como
          sub-abas à direita, separadas por hairline vertical. Acaba a dupla
          fileira de abas que disputava o topo da página. */}
      <div className="contacts-navrow">
        <div className="contacts-sections" role="tablist" aria-label="Seções de Contatos">
          {SECTIONS.map((item) => (
            <button key={item.key} type="button" role="tab" id={`contacts-section-${item.key}`} aria-selected={section === item.key}
              aria-controls={item.key === 'pessoas' ? 'contacts-section-panel' : `contacts-section-panel-${item.key}`}
              className={`contacts-section-tab${section === item.key ? ' is-active' : ''}`}
              onClick={() => selectSection(item.key)}>
              {item.label}
              {item.key === 'pessoas' && <span className="contacts-section-count tabular-nums">· {contacts?.length ?? 0}</span>}
              {item.key === 'empresas' && <span className="contacts-section-count tabular-nums">· {companies.length}</span>}
              {item.key === 'produtos' && <span className="contacts-section-count tabular-nums">· {products?.length ?? 0}</span>}
            </button>
          ))}
        </div>
        {section === 'pessoas' && (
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
        )}
      </div>

      {section === 'pessoas' && <div id="contacts-section-panel" role="tabpanel" aria-labelledby="contacts-section-pessoas" className="contacts-section-body">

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
            <ContactsEmpty icon="users" title="Nenhum contato por aqui"
              description="Os contatos disponíveis no seu escopo aparecerão nesta lista. Cadastre a primeira pessoa ou uma empresa para começar."
              actions={<>
                {canCreate && <button type="button" className="button button-primary" onClick={() => setCreateOpen(true)}><Icon name="plus" size={15} />Novo contato</button>}
                {canCreate && <button type="button" className="button button-secondary" onClick={() => selectSection('empresas')}><Icon name="building" size={15} />Ver empresas</button>}
              </>} />
          ) : !filtered.length ? (
            <ContactsEmpty icon="search" title="Nenhum contato bate com estes filtros"
              description="Ajuste a busca ou limpe os filtros para encontrar outra pessoa."
              actions={<button type="button" className="button button-primary" onClick={clearAll}>Limpar filtros</button>} />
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
      </div>}

      {section === 'empresas' && (
        <div id="contacts-section-panel-empresas" role="tabpanel" aria-labelledby="contacts-section-empresas" className="contacts-section-panel">
          <div className="contacts-catalog-toolbar">
            <label className="search-field contacts-search contacts-catalog-search"><span className="sr-only">Buscar empresas</span><Icon name="search" size={16} />
              <input type="search" value={companyQuery} onChange={(e) => setCompanyQuery(e.target.value)} placeholder="Buscar por razão social, segmento ou CPF/CNPJ..." aria-label="Buscar empresas" />
            </label>
            <span className="tabular-nums contacts-catalog-count" aria-live="polite">{filteredCompanies.length} empresa{filteredCompanies.length === 1 ? '' : 's'}</span>
          </div>
          {mutationError && <div className="inline-error" role="alert">{mutationError}<button type="button" onClick={() => setMutationError(null)}>Fechar</button></div>}
          {!companies.length ? (
            <ContactsEmpty icon="building" title="Nenhuma empresa cadastrada"
              description="Cadastre uma empresa (PJ com CNPJ ou PF autônomo) para vincular pessoas e negócios. Pessoas físicas sem empresa também podem ser cadastradas direto em Pessoas."
              actions={canCreate ? <button type="button" className="button button-primary" onClick={() => setCompanyOpen(true)}><Icon name="plus" size={15} />Nova empresa</button> : undefined} />
          ) : !filteredCompanies.length ? (
            <ContactsEmpty icon="search" title="Nenhuma empresa bate com esta busca"
              description="Ajuste a busca para encontrar outra empresa."
              actions={<button type="button" className="button button-primary" onClick={() => setCompanyQuery('')}>Limpar busca</button>} />
          ) : (
            <section className="panel contacts-listpanel contacts-catalog-panel" aria-label="Lista de empresas">
              <div className="contacts-scroll">
                <table className="contacts-table">
                  <thead><tr><th>Empresa</th><th>Documento</th><th>Segmento</th><th>Contatos vinculados</th><th><span className="sr-only">Ações</span></th></tr></thead>
                  <tbody>
                    {filteredCompanies.map((company) => {
                      const linked = linkedByCompany.get(company.id) ?? [];
                      const doc = companyDocText(company);
                      return (
                        <tr key={company.id} data-company-row={company.id}>
                          <td>
                            <span className="contact-person">
                              <span className="contact-initials" aria-hidden="true">{initials(company.razao)}</span>
                              <span className="contact-person-copy">
                                <strong>{company.documentType === 'CPF' ? 'PF · ' : 'PJ · '}{company.razao}</strong>
                                <span>{linked.length ? linked.map((c) => c.name).join(', ') : 'Nenhum contato no seu escopo'}</span>
                              </span>
                            </span>
                          </td>
                          <td className="contacts-doc tabular-nums">{doc || '—'}</td>
                          <td>{company.segment}</td>
                          <td>
                            {linked.length > 0 ? (
                              <button type="button" className="contacts-linkbtn contacts-company-linked" onClick={() => openCompanyPeople(company)} aria-label={`Ver ${linked.length} ${linked.length === 1 ? 'contato' : 'contatos'} de ${company.razao}`}>
                                {linked.length} {linked.length === 1 ? 'contato' : 'contatos'}
                              </button>
                            ) : <span className="text-muted">0 contatos</span>}
                          </td>
                          <td className="contacts-rowactions">
                            {canCreate && <button type="button" className="contacts-iconbtn" aria-label={`Editar ${company.razao}`} title="Editar" onClick={() => setEditingCompany(company)}><Icon name="edit" size={16} /></button>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <footer className="contacts-foot">
                <span className="tabular-nums">1–{filteredCompanies.length} de {companies.length}</span>
                <span className="contacts-foot-spacer" />
                <span>Dados limitados pelo seu escopo de acesso</span>
              </footer>
            </section>
          )}
        </div>
      )}

      {section === 'produtos' && (
        <div id="contacts-section-panel-produtos" role="tabpanel" aria-labelledby="contacts-section-produtos" className="contacts-section-panel">
          <div className="contacts-catalog-toolbar">
            <label className="search-field contacts-search contacts-catalog-search"><span className="sr-only">Buscar produtos</span><Icon name="search" size={16} />
              <input type="search" value={productQuery} onChange={(e) => setProductQuery(e.target.value)} placeholder="Buscar produto ou serviço..." aria-label="Buscar produtos" />
            </label>
            <span className="tabular-nums contacts-catalog-count" aria-live="polite">{filteredProducts.length} produto{filteredProducts.length === 1 ? '' : 's'}</span>
          </div>
          {mutationError && <div className="inline-error" role="alert">{mutationError}<button type="button" onClick={() => setMutationError(null)}>Fechar</button></div>}
          {productsError && !products ? (
            <ContactsEmpty icon="warning" title="Não foi possível carregar os produtos"
              description={productsError}
              actions={<button type="button" className="button button-secondary" onClick={reload}>Tentar novamente</button>} />
          ) : !products?.length ? (
            <ContactsEmpty icon="briefcase" title="Nenhum produto cadastrado"
              description="Cadastre os produtos e serviços que você vende para montar o catálogo usado nos negócios."
              actions={canCreate ? <button type="button" className="button button-primary" onClick={() => setProductEditor({ product: null })}><Icon name="plus" size={15} />Novo produto</button> : undefined} />
          ) : !filteredProducts.length ? (
            <ContactsEmpty icon="search" title="Nenhum produto bate com esta busca"
              description="Ajuste a busca para encontrar outro produto."
              actions={<button type="button" className="button button-primary" onClick={() => setProductQuery('')}>Limpar busca</button>} />
          ) : (
            <section className="panel contacts-listpanel contacts-catalog-panel" aria-label="Lista de produtos">
              <div className="contacts-scroll">
                <table className="contacts-table">
                  <thead><tr><th>Produto / serviço</th><th>Status</th><th>Preço base</th><th><span className="sr-only">Ações</span></th></tr></thead>
                  <tbody>
                    {filteredProducts.map((product) => (
                      <tr key={product.id} data-product-row={product.id}>
                        <td><strong className="contacts-product-name">{product.name}</strong></td>
                        <td><span className={`contacts-product-status${product.active ? ' is-active' : ''}`}><i className="contacts-type-dot" aria-hidden="true" />{product.active ? 'Ativo' : 'Inativo'}</span></td>
                        <td className="contacts-doc tabular-nums">{money(product.priceCents)}</td>
                        <td className="contacts-rowactions">
                          {canCreate && <button type="button" className="contacts-iconbtn" aria-label={`Editar ${product.name}`} title="Editar" onClick={() => setProductEditor({ product })}><Icon name="edit" size={16} /></button>}
                          {canCreate && (
                            <button type="button" className="contacts-iconbtn" disabled={productBusy !== null} onClick={() => { void toggleProduct(product); }}
                              aria-label={product.active ? `Desativar ${product.name}` : `Ativar ${product.name}`}
                              title={product.active ? 'Desativar' : 'Ativar'}>
                              <Icon name={product.active ? 'pause' : 'play'} size={16} />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <footer className="contacts-foot">
                <span className="tabular-nums">1–{filteredProducts.length} de {products.length}</span>
                <span className="contacts-foot-spacer" />
                <span>Dados limitados pelo seu escopo de acesso</span>
              </footer>
            </section>
          )}
        </div>
      )}

      {companyOpen && <CompanyFormModal onClose={() => setCompanyOpen(false)}
        onSaved={(company) => {
          setCompanies((prev) => [...prev, company].sort((a, b) => a.razao.localeCompare(b.razao, 'pt-BR')));
          setCompanyOpen(false);
          showToast(`${company.razao} cadastrada.`);
        }} />}
      {editingCompany && <CompanyEditSheet company={editingCompany} onClose={() => setEditingCompany(null)}
        onSaved={(company) => {
          setCompanies((prev) => prev.map((c) => c.id === company.id ? company : c).sort((a, b) => a.razao.localeCompare(b.razao, 'pt-BR')));
          setContacts((prev) => prev?.map((c) => c.companyPjId === company.id ? { ...c, company } : c) ?? null);
          setEditingCompany(null);
          showToast(`${company.razao} atualizada.`);
        }} />}
      {productEditor && <ProductFormModal product={productEditor.product ?? undefined} onClose={() => setProductEditor(null)}
        onSaved={(product) => {
          setProducts((prev) => {
            const list = prev ?? [];
            const exists = list.some((item) => item.id === product.id);
            return (exists ? list.map((item) => item.id === product.id ? product : item) : [...list, product]).sort(catalogOrder);
          });
          setProductEditor(null);
          showToast(`${product.name} salvo.`);
        }} />}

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

/* Editar empresa via PATCH real (/api/companies/:id — updateCompanySchema:
   razaoSocial/segmento/document opcionais). Documento fica opcional: vazio
   mantém o atual; preenchido troca tipo+valor. */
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
    try {
      onSaved(await apiRequest<CompanyDto>(`/api/companies/${encodeURIComponent(company.id)}`, { method: 'PATCH', body: input }));
    } catch (reason) {
      setError(errorMessage(reason));
      setSubmitting(false);
    }
  }

  return (
    <Sheet open title="Editar empresa" subtitle={company.razao} width="md" dismissDisabled={submitting} onClose={onClose}
      footer={<>
        <button type="button" className="button button-secondary" onClick={onClose} disabled={submitting}>Cancelar</button>
        <button type="submit" form="contacts-company-edit-form" className="button button-primary" disabled={submitting}>{submitting ? 'Salvando…' : 'Salvar alterações'}</button>
      </>}>
      <form id="contacts-company-edit-form" className="contacts-createform" onSubmit={(e) => { void handleSubmit(e); }}>
        <div className="contacts-form-err" role="alert" aria-live="polite">
          {error && <><Icon name="warning" size={15} /><span>{error}</span></>}
        </div>
        <label className="field"><span>{documentType === 'CPF' ? 'Nome do autônomo' : 'Razão social'}</span>
          <input className="text-input" required minLength={2} maxLength={160} value={razao} onChange={(e) => setRazao(e.target.value)} disabled={submitting} /></label>
        <div className="field-row">
          <label className="field field-half"><span>Tipo de documento</span>
            <select className="text-input" value={documentType} onChange={(e) => setDocumentType(e.target.value as DocumentType)} disabled={submitting}>
              <option value="CNPJ">CNPJ</option>
              <option value="CPF">CPF</option>
            </select>
          </label>
          <label className="field field-half"><span>{documentType}{currentDoc ? ` (atual: ${currentDoc})` : ''}</span>
            <input className="text-input tabular-nums" inputMode="numeric" maxLength={18} value={document} onChange={(e) => setDocument(e.target.value)} disabled={submitting} placeholder={currentDoc || (documentType === 'CNPJ' ? '00.000.000/0001-00' : '000.000.000-00')} />
          </label>
        </div>
        <label className="field"><span>Segmento</span>
          <input className="text-input" required minLength={2} maxLength={80} value={segment} onChange={(e) => setSegment(e.target.value)} disabled={submitting} /></label>
        <p className="field-hint">Deixe o documento vazio para manter o atual.</p>
      </form>
    </Sheet>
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

  // Regra PF/PF-vinculada/PJ do endpoint de contatos (não duplicar validators):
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
