import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import type { CompanyDto, ContactDto, CreateContactInput, DealDto, DocumentType, FunnelDto, ProductDto } from '@avantcrm/contracts';
import { formatDocument } from '@avantcrm/contracts';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/auth-context';
import { CompanyFormModal } from '../components/base/CompanyFormModal';
import { ContactProfileDrawer } from '../components/base/ContactProfileDrawer';
import { DataTable, type DataTableColumn, type DataTableRowAction, type SortDirection } from '../components/DataTable';
import { ProductFormModal } from '../components/base/ProductFormModal';
import { Icon } from '../components/Icon';
import { EmptyState, ErrorState, LoadingSkeleton } from '../components/Ui';
import { Sheet } from '../components/Sheet';
import { apiRequest, errorMessage } from '../lib/api';
import { formatCurrency } from '../lib/format';
import '../styles/base.css';

function formatCompanyDocument(company: { documentType: string | null; cnpj: string | null; cpf: string | null }): string {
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

type BaseTab = 'CONTATOS' | 'PJ' | 'PRODUTOS' | 'NEGOCIOS';
type ContactFilter = 'ALL' | ContactDto['type'];
type ExportEntity = 'contacts' | 'deals';

interface BaseData {
  contacts: ContactDto[];
  companies: CompanyDto[];
  products: ProductDto[];
  deals: DealDto[];
  funnels: FunnelDto[];
}

const tabs: Array<{ id: BaseTab; label: string }> = [
  { id: 'CONTATOS', label: 'Contatos' },
  { id: 'PJ', label: 'Empresas' },
  { id: 'PRODUTOS', label: 'Produtos' },
  { id: 'NEGOCIOS', label: 'Negócios' },
];

const dealStatusLabels = { OPEN: 'Em andamento', WON: 'Ganho', LOST: 'Perdido', ARCHIVED: 'Arquivado' } as const;

function sortRows<T>(rows: T[], sort: { column: string; direction: SortDirection } | null, value: (row: T) => string): T[] {
  if (!sort) return rows;
  return [...rows].sort((a, b) => {
    const cmp = String(value(a)).localeCompare(String(value(b)), 'pt-BR');
    return sort.direction === 'asc' ? cmp : -cmp;
  });
}

export function BasePage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const [data, setData] = useState<BaseData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [activeTab, setActiveTab] = useState<BaseTab>('CONTATOS');
  const [query, setQuery] = useState('');
  const [contactFilter, setContactFilter] = useState<ContactFilter>('ALL');
  const [companyOpen, setCompanyOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [productEditor, setProductEditor] = useState<{ product: ProductDto | null } | null>(null);
  const [selectedContactId, setSelectedContactId] = useState<string | null>(null);
  const [exporting, setExporting] = useState<ExportEntity | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [productBusy, setProductBusy] = useState<string | null>(null);
  const [contactSort, setContactSort] = useState<{ column: string; direction: SortDirection } | null>(null);
  const [companySort, setCompanySort] = useState<{ column: string; direction: SortDirection } | null>(null);
  const [productSort, setProductSort] = useState<{ column: string; direction: SortDirection } | null>(null);
  const [dealSort, setDealSort] = useState<{ column: string; direction: SortDirection } | null>(null);
  const requestedContactId = searchParams.get('contato');
  const requestedCreate = searchParams.get('create');
  const canCreate = user?.role.permissions.includes('vendas.create') === true;
  const canExport = user?.role.permissions.includes('vendas.exportCsv') === true;

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      apiRequest<ContactDto[]>('/api/contacts', { signal: controller.signal }),
      apiRequest<CompanyDto[]>('/api/companies', { signal: controller.signal }),
      apiRequest<ProductDto[]>('/api/products', { signal: controller.signal }),
      apiRequest<DealDto[]>('/api/deals', { signal: controller.signal }),
      apiRequest<FunnelDto[]>('/api/funnels', { signal: controller.signal }),
    ]).then(([contacts, companies, products, deals, funnels]) => {
      setData({ contacts, companies, products, deals, funnels });
      setError(null);
    }).catch((reason: unknown) => {
      if (reason instanceof DOMException && reason.name === 'AbortError') return;
      setError(errorMessage(reason));
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    if (!data) return;
    const requestedContact = requestedContactId && data.contacts.some((contact) => contact.id === requestedContactId) ? requestedContactId : null;
    if (!requestedContact && requestedCreate === null) return;
    const next = new URLSearchParams(searchParams);
    if (requestedCreate !== null) next.delete('create');

    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      if (requestedContact) {
        setActiveTab('CONTATOS');
        setSelectedContactId(requestedContact);
      } else if (canCreate && requestedCreate === 'company') {
        setActiveTab('PJ');
        setContactOpen(false);
        setCompanyOpen(true);
      } else if (canCreate && requestedCreate === 'contact') {
        setActiveTab('CONTATOS');
        setCompanyOpen(false);
        setContactOpen(true);
      }
      if (requestedCreate !== null) setSearchParams(next, { replace: true });
    });
    return () => { cancelled = true; };
  }, [canCreate, data, requestedContactId, requestedCreate, searchParams, setSearchParams]);

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    setAttempt((value) => value + 1);
  }, []);
  const openContact = useCallback((contactId: string) => {
    setSelectedContactId(contactId);
    const next = new URLSearchParams(searchParams);
    next.set('contato', contactId);
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);
  const closeContact = useCallback(() => {
    setSelectedContactId(null);
    const next = new URLSearchParams(searchParams);
    next.delete('contato');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const filteredContacts = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase('pt-BR');
    const digitsQuery = normalized.replace(/\D/g, '');
    return (data?.contacts ?? []).filter((contact) => {
      if (contactFilter !== 'ALL' && contact.type !== contactFilter) return false;
      if (!normalized) return true;
      const companyDoc = contact.company ? formatCompanyDocument(contact.company) : '';
      const contactDoc = contact.documentType
        ? formatDocument(contact.documentType, contact.documentType === 'CNPJ' ? (contact.cnpj ?? '') : (contact.cpf ?? ''))
        : '';
      const rawDocs = [contact.cpf, contact.cnpj].filter((v): v is string => !!v);
      return [
        contact.name,
        contact.email,
        contact.phone,
        contact.roleTitle,
        companyDoc,
        contact.ownerId,
        contactDoc,
      ].some((value) => value.toLocaleLowerCase('pt-BR').includes(normalized))
        || (digitsQuery.length >= 3 && rawDocs.some((v) => v.includes(digitsQuery)));
    });
  }, [contactFilter, data, query]);

  const stageNames = useMemo(() => new Map(
    (data?.funnels ?? []).flatMap((funnel) => funnel.stages.map((stage) => [stage.id, stage.name] as const)),
  ), [data]);
  const ownerNames = useMemo(() => new Map((data?.deals ?? []).map((deal) => [deal.ownerId, deal.ownerName])), [data]);
  const selectedContact = data?.contacts.find((contact) => contact.id === selectedContactId) ?? null;

  const sortedContacts = useMemo(() => sortRows(filteredContacts, contactSort, (contact) => contact.name), [filteredContacts, contactSort]);
  const sortedCompanies = useMemo(() => sortRows(data?.companies ?? [], companySort, (company) => company.razao), [data, companySort]);
  const sortedProducts = useMemo(() => sortRows(data?.products ?? [], productSort, (product) => product.name), [data, productSort]);
  const sortedDeals = useMemo(() => {
    const rows = data?.deals ?? [];
    if (!dealSort) return rows;
    return [...rows].sort((a, b) => {
      if (dealSort.column === 'value') {
        const cmp = a.valueCents - b.valueCents;
        return dealSort.direction === 'asc' ? cmp : -cmp;
      }
      const cmp = a.title.localeCompare(b.title, 'pt-BR');
      return dealSort.direction === 'asc' ? cmp : -cmp;
    });
  }, [data, dealSort]);

  const onContactSort = useCallback((column: string, direction: SortDirection) => setContactSort(direction ? { column, direction } : null), []);
  const onCompanySort = useCallback((column: string, direction: SortDirection) => setCompanySort(direction ? { column, direction } : null), []);
  const onProductSort = useCallback((column: string, direction: SortDirection) => setProductSort(direction ? { column, direction } : null), []);
  const onDealSort = useCallback((column: string, direction: SortDirection) => setDealSort(direction ? { column, direction } : null), []);

  const contactColumns = useMemo<DataTableColumn<ContactDto>[]>(() => [
    {
      key: 'person',
      header: 'Pessoa (contato)',
      sortable: true,
      sticky: true,
      render: (_, contact) => (
        <button className="base-person-button" type="button" onClick={(event) => { event.stopPropagation(); openContact(contact.id); }} aria-label={`Abrir perfil de ${contact.name}`}>
          <span className="base-avatar">{initials(contact.name)}</span>
          <span className="base-person-copy"><strong>{contact.name}</strong><span>{contact.roleTitle}</span><span>{contact.email} · {contact.phone}</span></span>
        </button>
      ),
    },
      {
        key: 'company',
        header: 'Empresa',
      render: (_, contact) => contact.company ? <div className="base-company-cell"><strong>{contact.company.razao}</strong><span>{contact.company.segment} · {formatCompanyDocument(contact.company)}</span></div> : <span className="text-muted">Contato PF</span>,
    },
    {
      key: 'owner',
      header: 'Responsável',
      render: (_, contact) => <span className="base-owner">{contact.ownerName?.trim() ? contact.ownerName : ownerNames.get(contact.ownerId) ?? 'Responsável'}</span>,
    },
    {
      key: 'type',
      header: 'Tipo',
      render: (_, contact) => <span className={`base-badge ${contact.type === 'Cliente' ? 'base-badge-client' : 'base-badge-lead'}`}>{contact.type}</span>,
    },
    {
      key: 'deals',
      header: 'Negócios',
      align: 'numeric',
      render: (_, contact) => {
        const contactDeals = (data?.deals ?? []).filter((deal) => deal.contactId === contact.id);
        const n = contactDeals.length;
        return <span>{n} {n === 1 ? 'negócio' : 'negócios'}</span>;
      },
    },
    {
      key: 'volume',
      header: 'Volume total',
      align: 'numeric',
      render: (_, contact) => {
        const contactDeals = (data?.deals ?? []).filter((deal) => deal.contactId === contact.id);
        return <span className="base-value">{formatCurrency(contactDeals.reduce((sum, deal) => sum + deal.valueCents, 0))}</span>;
      },
    },
  ], [data, openContact, ownerNames]);

  const contactRowActions: DataTableRowAction<ContactDto>[] = [
    { key: 'view', label: 'Ver perfil', icon: 'user', onClick: (contact) => openContact(contact.id) },
  ];

  const companyColumns = useMemo<DataTableColumn<CompanyDto>[]>(() => [
    {
      key: 'razao',
      header: 'Razão social',
      sortable: true,
      sticky: true,
      render: (_, company) => <strong>{company.documentType === 'CPF' ? 'PF · ' : 'PJ · '}{company.razao}</strong>,
    },
      {
        key: 'cnpj',
        header: 'Documento',
        render: (_, company) => <span className="base-cnpj">{formatCompanyDocument(company)}</span>,
      },
    {
      key: 'segment',
      header: 'Segmento',
      render: (_, company) => company.segment,
    },
    {
      key: 'linked',
      header: 'Contatos vinculados',
      align: 'numeric',
      render: (_, company) => {
        const linked = (data?.contacts ?? []).filter((contact) => contact.companyPjId === company.id);
        return (
          <div className="base-linked-contacts">
            <strong>{linked.length} {linked.length === 1 ? 'contato' : 'contatos'}</strong>
            <span>{linked.length ? linked.map((contact) => contact.name).join(', ') : 'Nenhum contato no seu escopo'}</span>
          </div>
        );
      },
    },
  ], [data]);

  const productColumns = useMemo<DataTableColumn<ProductDto>[]>(() => [
    {
      key: 'name',
      header: 'Produto / serviço',
      sortable: true,
      sticky: true,
      render: (_, product) => <strong>{product.name}</strong>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (_, product) => <span className={`base-badge ${product.active ? 'base-badge-active' : 'base-badge-inactive'}`}>{product.active ? 'Ativo' : 'Inativo'}</span>,
    },
    {
      key: 'price',
      header: 'Preço base',
      align: 'numeric',
      render: (_, product) => <span className="base-value">{formatCurrency(product.priceCents, true)}</span>,
    },
  ], []);

  const productRowActions: DataTableRowAction<ProductDto>[] = [
    {
      key: 'toggle',
      label: 'Alterar status',
      disabled: () => productBusy !== null,
      onClick: (product) => { void toggleProduct(product); },
    },
    { key: 'edit', label: 'Editar', icon: 'edit', hidden: () => !canCreate, onClick: (product) => setProductEditor({ product }) },
  ];

  const dealColumns = useMemo<DataTableColumn<DealDto>[]>(() => [
    {
      key: 'title',
      header: 'Negócio (contrato)',
      sortable: true,
      sticky: true,
      render: (_, deal) => <div className="base-deal-cell"><strong>{deal.title}</strong><span>{deal.id}</span></div>,
    },
    {
      key: 'contact',
      header: 'Contraparte',
      render: (_, deal) => deal.contact.company ? <div className="base-company-cell"><strong>{deal.contact.name}</strong><span>{deal.contact.company.razao} · {formatCompanyDocument(deal.contact.company)}</span></div> : <span className="text-muted">{deal.contact.name} (PF)</span>,
    },
    {
      key: 'stage',
      header: 'Etapa',
      render: (_, deal) => stageNames.get(deal.stageId) ?? 'Etapa não encontrada',
    },
    {
      key: 'owner',
      header: 'Responsável',
      render: (_, deal) => deal.ownerName,
    },
    {
      key: 'status',
      header: 'Status',
      render: (_, deal) => <span className={`base-badge base-status-${deal.status.toLowerCase()}`}>{dealStatusLabels[deal.status]}</span>,
    },
    {
      key: 'value',
      header: 'Valor',
      align: 'numeric',
      render: (_, deal) => <span className="base-value">{formatCurrency(deal.valueCents)}</span>,
    },
  ], [stageNames]);

  const dealRowActions: DataTableRowAction<DealDto>[] = [
    { key: 'funnel', label: 'Funil', icon: 'external', onClick: (deal) => { void navigate(`/funnel?deal=${encodeURIComponent(deal.id)}`); } },
  ];

  async function exportCsv(entity: ExportEntity) {
    setExporting(entity);
    setExportError(null);
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}api/export/csv?entity=${entity}`, { credentials: 'include', headers: { Accept: 'text/csv' } });
      if (!response.ok) {
        const payload: unknown = await response.json().catch(() => null);
        const message = typeof payload === 'object' && payload !== null && 'message' in payload && typeof payload.message === 'string'
          ? payload.message
          : 'Não foi possível exportar o arquivo. Tente novamente.';
        throw new Error(message);
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      const disposition = response.headers.get('Content-Disposition');
      anchor.href = url;
      anchor.download = disposition?.match(/filename="?([^";]+)"?/)?.[1] ?? (entity === 'contacts' ? 'contatos.csv' : 'negocios.csv');
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (reason) {
      setExportError(errorMessage(reason));
    } finally {
      setExporting(null);
    }
  }

  async function toggleProduct(product: ProductDto) {
    setProductBusy(product.id);
    setMutationError(null);
    try {
      const updated = await apiRequest<ProductDto>(`/api/products/${encodeURIComponent(product.id)}`, { method: 'PATCH', body: { active: !product.active } });
      setData((current) => current ? { ...current, products: current.products.map((item) => item.id === updated.id ? updated : item).sort(catalogOrder) } : current);
    } catch (reason) {
      setMutationError(errorMessage(reason));
    } finally {
      setProductBusy(null);
    }
  }

  if (loading && !data) return <LoadingSkeleton variant="table" />;
  if (error && !data) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <EmptyState title="Base indisponível" description="Nenhum dado foi retornado." action={<button className="button button-secondary" type="button" onClick={reload}>Recarregar</button>} />;

  return (
    <div className="base-page">
      <div className="base-toolbar">
        <div className="base-tabs" role="tablist" aria-label="Seções da base comercial">
          {tabs.map((tab) => <button id={`base-tab-${tab.id}`} key={tab.id} type="button" role="tab" aria-selected={activeTab === tab.id} aria-controls="base-tab-panel" className={activeTab === tab.id ? 'active' : ''} onClick={() => { setActiveTab(tab.id); setExportError(null); setMutationError(null); }}>{tab.label}</button>)}
        </div>
        <div className="base-actions">
          {activeTab === 'CONTATOS' && <>
            <label className="search-field base-search"><span className="sr-only">Buscar contatos</span><Icon name="search" size={15} /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar contato, empresa ou e-mail" /></label>
            <div className="base-contact-filter" aria-label="Filtrar contatos por tipo">
              {(['ALL', 'Lead', 'Cliente'] as const).map((filter) => <button key={filter} type="button" aria-pressed={contactFilter === filter} className={contactFilter === filter ? 'active' : ''} onClick={() => setContactFilter(filter)}>{filter === 'ALL' ? 'Todos' : `${filter}s`}</button>)}
            </div>
          </>}
          {activeTab === 'CONTATOS' && canCreate && <button className="button button-secondary" type="button" onClick={() => setContactOpen(true)}><Icon name="plus" size={15} />Novo contato</button>}
          {activeTab === 'PJ' && canCreate && <button className="button button-secondary" type="button" onClick={() => setCompanyOpen(true)}><Icon name="plus" size={15} />Nova empresa</button>}
          {activeTab === 'PRODUTOS' && canCreate && <button className="button button-secondary" type="button" onClick={() => setProductEditor({ product: null })}><Icon name="plus" size={15} />Novo produto</button>}
          {canExport && (activeTab === 'CONTATOS' || activeTab === 'NEGOCIOS') && (() => {
            const entity: ExportEntity = activeTab === 'CONTATOS' ? 'contacts' : 'deals';
            return <button className="button button-primary" type="button" onClick={() => { void exportCsv(entity); }} disabled={exporting !== null}>{exporting === entity ? <span className="button-spinner" /> : <Icon name="export" size={15} />}{exporting === entity ? 'Exportando…' : 'Exportar CSV'}</button>;
          })()}
          <button className="icon-button bordered" type="button" onClick={reload} disabled={loading} aria-label="Atualizar base"><Icon name="refresh" size={15} /></button>
        </div>
      </div>

      <div className="base-content">
        {/* Nota removida na varredura 12/12: explicação permanente sem ação; o empty de Contatos já orienta o cadastro de pessoas. */}
        {error && <div className="inline-error" role="alert">{error}<button type="button" onClick={reload}>Tentar novamente</button></div>}
        {exportError && <div className="inline-error" role="alert">{exportError}<button type="button" onClick={() => setExportError(null)}>Fechar</button></div>}
        {mutationError && <div className="inline-error" role="alert">{mutationError}<button type="button" onClick={() => setMutationError(null)}>Fechar</button></div>}

        <section id="base-tab-panel" className="base-table-panel" role="tabpanel" aria-labelledby={`base-tab-${activeTab}`}>
          {activeTab === 'CONTATOS' && (
            !data.contacts.length ? <EmptyState title="Nenhum contato cadastrado" description="Cadastre o primeiro contato para vincular negócios." action={<button className="button button-primary" type="button" disabled={!canCreate} title={!canCreate ? 'Seu perfil não tem permissão para criar.' : undefined} onClick={() => setContactOpen(true)}><Icon name="plus" size={15} />Novo contato</button>} /> : !filteredContacts.length ? <EmptyState title="Nenhum contato encontrado" description="Ajuste a busca ou o filtro de tipo para ver outros contatos." action={<button className="button button-secondary" type="button" onClick={() => { setQuery(''); setContactFilter('ALL'); }}>Limpar filtros</button>} /> : (
              <DataTable<ContactDto>
                columns={contactColumns}
                rows={sortedContacts}
                getRowId={(contact) => contact.id}
                caption="Contatos da sua base comercial"
                ariaLabel="Contatos"
                stickyHeader
                stickyFirstColumn
                {...(contactSort ? { sortColumn: contactSort.column, sortDirection: contactSort.direction } : {})}
                onSort={onContactSort}
                rowActions={contactRowActions}
              />
            )
          )}

          {activeTab === 'PJ' && (
            !data.companies.length ? <EmptyState title="Nenhuma empresa cadastrada" description="Cadastre uma empresa (PJ ou PF) para vincular pessoas e negócios. Pessoas físicas também podem ser cadastradas direto em Contatos." action={<button className="button button-primary" type="button" disabled={!canCreate} title={!canCreate ? 'Seu perfil não tem permissão para criar.' : undefined} onClick={() => setCompanyOpen(true)}><Icon name="plus" size={15} />Nova empresa</button>} /> : (
              <DataTable<CompanyDto>
                columns={companyColumns}
                rows={sortedCompanies}
                getRowId={(company) => company.id}
                caption="Empresas cadastradas"
                ariaLabel="Empresas"
                stickyHeader
                stickyFirstColumn
                {...(companySort ? { sortColumn: companySort.column, sortDirection: companySort.direction } : {})}
                onSort={onCompanySort}
              />
            )
          )}

          {activeTab === 'PRODUTOS' && (
            !data.products.length ? <EmptyState title="Nenhum produto cadastrado" description="Cadastre produtos e serviços para formar o catálogo comercial." action={<button className="button button-primary" type="button" disabled={!canCreate} title={!canCreate ? 'Seu perfil não tem permissão para criar.' : undefined} onClick={() => setProductEditor({ product: null })}><Icon name="plus" size={15} />Novo produto</button>} /> : (
              <DataTable<ProductDto>
                columns={productColumns}
                rows={sortedProducts}
                getRowId={(product) => product.id}
                caption="Catálogo de produtos e serviços"
                ariaLabel="Produtos"
                stickyHeader
                stickyFirstColumn
                {...(productSort ? { sortColumn: productSort.column, sortDirection: productSort.direction } : {})}
                onSort={onProductSort}
                rowActions={productRowActions}
                rowActionLabel="Ações"
              />
            )
          )}

          {activeTab === 'NEGOCIOS' && (
            !data.deals.length ? <EmptyState title="Nenhum negócio cadastrado" description="Os negócios do seu escopo aparecerão aqui." action={<Link className="button button-primary" to="/funnel"><Icon name="funnel" size={15} />Abrir funil</Link>} /> : (
              <DataTable<DealDto>
                columns={dealColumns}
                rows={sortedDeals}
                getRowId={(deal) => deal.id}
                caption="Negócios (contratos) do seu escopo"
                ariaLabel="Negócios"
                stickyHeader
                stickyFirstColumn
                {...(dealSort ? { sortColumn: dealSort.column, sortDirection: dealSort.direction } : {})}
                onSort={onDealSort}
                rowActions={dealRowActions}
                rowActionLabel="Ações"
              />
            )
          )}
        </section>
        <footer className="base-footer">Mostrando apenas os registros do seu escopo de acesso.</footer>
      </div>

      {selectedContact && <ContactProfileDrawer contact={selectedContact} funnels={data.funnels} onClose={closeContact} />}
      {contactOpen && <ContactFormModal companies={data.companies} onClose={() => setContactOpen(false)} onSaved={(contact) => { setData((current) => current ? { ...current, contacts: [...current.contacts, contact].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')) } : current); setContactOpen(false); }} />}
      {companyOpen && <CompanyFormModal onClose={() => setCompanyOpen(false)} onSaved={(company) => { setData((current) => current ? { ...current, companies: [...current.companies, company].sort((a, b) => a.razao.localeCompare(b.razao, 'pt-BR')) } : current); setCompanyOpen(false); }} />}
      {productEditor && <ProductFormModal product={productEditor.product ?? undefined} onClose={() => setProductEditor(null)} onSaved={(product) => { setData((current) => { if (!current) return current; const exists = current.products.some((item) => item.id === product.id); return { ...current, products: (exists ? current.products.map((item) => item.id === product.id ? product : item) : [...current.products, product]).sort(catalogOrder) }; }); setProductEditor(null); }} />}
    </div>
  );
}

function ContactFormModal({ companies, onClose, onSaved }: { companies: CompanyDto[]; onClose: () => void; onSaved: (contact: ContactDto) => void }) {
  const [name, setName] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [type, setType] = useState<ContactDto['type']>('Lead');
  const [kind, setKind] = useState<'PF' | 'PF_EMPRESA' | 'PJ_EMPRESA'>('PF');
  const [companyPjId, setCompanyPjId] = useState('');
  const [document, setDocument] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const formId = useId();

  const hasCompanies = companies.length > 0;
  const companyRequired = kind !== 'PF';
  const documentType: DocumentType = kind === 'PJ_EMPRESA' ? 'CNPJ' : 'CPF';
  const eligibleCompanies = kind === 'PJ_EMPRESA' ? companies.filter((company) => company.documentType === 'CNPJ') : companies;
  const documentLabel = kind === 'PJ_EMPRESA'
    ? (companyRequired ? 'CNPJ' : 'CNPJ (opcional)')
    : (companyRequired ? 'CPF' : 'CPF (opcional)');
  const submitDisabled = submitting || (companyRequired && !eligibleCompanies.length);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input: CreateContactInput = {
      name: name.trim(),
      roleTitle: roleTitle.trim(),
      email: email.trim(),
      phone: phone.trim(),
      type,
    };
    const value = document.trim();
    if (value) input.document = { type: documentType, value };
    if (companyRequired && companyPjId) input.companyPjId = companyPjId;
    setSubmitting(true);
    setError(null);
    try {
      const contact = await apiRequest<ContactDto>('/api/contacts', { method: 'POST', body: input });
      onSaved(contact);
    } catch (reason) {
      setError(errorMessage(reason));
      setSubmitting(false);
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title="Novo contato"
      subtitle="Cadastre pessoa física, empresa ou pessoa vinculada a uma empresa."
      width="md"
      dismissDisabled={submitting}
      footer={(
        <>
          <button type="button" className="button button-secondary" onClick={onClose} disabled={submitting}>Cancelar</button>
          <button type="submit" form={formId} className="button button-primary" disabled={submitDisabled}>{submitting ? <><span className="button-spinner" aria-hidden="true" />Criando…</> : <><Icon name="plus" size={15} aria-hidden="true" />Criar contato</>}</button>
        </>
      )}
    >
      <form id={formId} className="create-deal-form" onSubmit={(event) => { void handleSubmit(event); }}>
        {error && <div className="form-error" role="alert"><Icon name="warning" size={17} /><span>{error}</span></div>}
        <label className="field"><span>Nome completo</span><input className="text-input" required minLength={2} maxLength={160} value={name} onChange={(event) => setName(event.target.value)} disabled={submitting} /></label>
        <label className="field"><span>Cargo</span><input className="text-input" required minLength={2} maxLength={120} value={roleTitle} onChange={(event) => setRoleTitle(event.target.value)} disabled={submitting} /></label>
        <label className="field"><span>E-mail (opcional)</span><input className="text-input" type="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} disabled={submitting} /></label>
        <label className="field"><span>Telefone</span><input className="text-input" required type="tel" minLength={8} maxLength={32} value={phone} onChange={(event) => setPhone(event.target.value)} disabled={submitting} /></label>
        <div className="field">
          <span>Tipo de contato</span>
          <div className="tasks-segmented" role="radiogroup" aria-label="Tipo de contato">
            {(['PF', 'PF_EMPRESA', 'PJ_EMPRESA'] as const).map((value) => (
              <button key={value} type="button" role="radio" aria-checked={kind === value} aria-pressed={kind === value} onClick={() => { setKind(value); setCompanyPjId(''); setDocument(''); }}>
                {value === 'PF' ? 'Pessoa física' : value === 'PJ_EMPRESA' ? 'Empresa' : 'Pessoa física vinculada a empresa'}
              </button>
            ))}
          </div>
        </div>
        <label className="field"><span>{documentLabel}</span><input className="text-input" type="tel" {...(companyRequired ? { required: true } : {})} maxLength={18} value={document} onChange={(event) => setDocument(event.target.value)} disabled={submitting} /></label>
        {companyRequired && (
          <>
            <label className="field"><span>Empresa</span><select className="text-input" required value={companyPjId} onChange={(event) => setCompanyPjId(event.target.value)} disabled={submitting || !eligibleCompanies.length}><option value="">Selecione uma empresa</option>{eligibleCompanies.map((company) => <option key={company.id} value={company.id}>{company.razao}</option>)}</select></label>
            {!hasCompanies && <p className="field-hint">Cadastre uma empresa antes.</p>}
            {hasCompanies && eligibleCompanies.length === 0 && kind === 'PJ_EMPRESA' && <p className="field-hint">Cadastre uma empresa com CNPJ antes.</p>}
          </>
        )}
        <label className="field"><span>Tipo</span><select className="text-input" required value={type} onChange={(event) => setType(event.target.value as ContactDto['type'])} disabled={submitting}><option value="Lead">Lead</option><option value="Cliente">Cliente</option></select></label>
      </form>
    </Sheet>
  );
}

function catalogOrder(a: ProductDto, b: ProductDto): number {
  return Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, 'pt-BR');
}

function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toLocaleUpperCase('pt-BR');
}
