import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import type { CompanyDto, ContactDto, CreateContactInput, DealDto, FunnelDto, ProductDto } from '@avantcrm/contracts';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/auth-context';
import { CompanyFormModal } from '../components/base/CompanyFormModal';
import { ContactProfileDrawer } from '../components/base/ContactProfileDrawer';
import { ProductFormModal } from '../components/base/ProductFormModal';
import { Icon } from '../components/Icon';
import { EmptyState, ErrorState, LoadingSkeleton, Modal } from '../components/Ui';
import { apiRequest, errorMessage } from '../lib/api';
import { formatCurrency } from '../lib/format';
import '../styles/base.css';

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
  { id: 'PJ', label: 'Empresas (PJ)' },
  { id: 'PRODUTOS', label: 'Produtos' },
  { id: 'NEGOCIOS', label: 'Negócios' },
];

const dealStatusLabels = { OPEN: 'Em andamento', WON: 'Ganho', LOST: 'Perdido', ARCHIVED: 'Arquivado' } as const;

export function BasePage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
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
    return (data?.contacts ?? []).filter((contact) => {
      if (contactFilter !== 'ALL' && contact.type !== contactFilter) return false;
      if (!normalized) return true;
      return [contact.name, contact.email, contact.phone, contact.roleTitle, contact.company.razao, contact.ownerId]
        .some((value) => value.toLocaleLowerCase('pt-BR').includes(normalized));
    });
  }, [contactFilter, data, query]);

  const stageNames = useMemo(() => new Map(
    (data?.funnels ?? []).flatMap((funnel) => funnel.stages.map((stage) => [stage.id, stage.name] as const)),
  ), [data]);
  const ownerNames = useMemo(() => new Map((data?.deals ?? []).map((deal) => [deal.ownerId, deal.ownerName])), [data]);
  const selectedContact = data?.contacts.find((contact) => contact.id === selectedContactId) ?? null;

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
          {activeTab === 'CONTATOS' && canCreate && <button className="button button-secondary" type="button" onClick={() => setContactOpen(true)} disabled={!data.companies.length}><Icon name="plus" size={15} />Novo contato</button>}
          {activeTab === 'PJ' && canCreate && <button className="button button-secondary" type="button" onClick={() => setCompanyOpen(true)}><Icon name="plus" size={15} />Nova empresa PJ</button>}
          {activeTab === 'PRODUTOS' && canCreate && <button className="button button-secondary" type="button" onClick={() => setProductEditor({ product: null })}><Icon name="plus" size={15} />Novo produto</button>}
          {canExport && (activeTab === 'CONTATOS' || activeTab === 'NEGOCIOS') && (() => {
            const entity: ExportEntity = activeTab === 'CONTATOS' ? 'contacts' : 'deals';
            return <button className="button button-primary" type="button" onClick={() => { void exportCsv(entity); }} disabled={exporting !== null}>{exporting === entity ? <span className="button-spinner" /> : <Icon name="export" size={15} />}{exporting === entity ? 'Exportando…' : 'Exportar CSV'}</button>;
          })()}
          <button className="icon-button bordered" type="button" onClick={reload} disabled={loading} aria-label="Atualizar base"><Icon name="refresh" size={15} /></button>
        </div>
      </div>

      <div className="base-content">
        <div className="base-architecture-note"><strong>Arquitetura clara:</strong><span><b>Lead / Cliente</b> é a pessoa ou contraparte. Um <b>negócio</b> é um contrato específico para ela — um mesmo cliente pode possuir múltiplos negócios.</span></div>
        {error && <div className="inline-error" role="alert">{error}<button type="button" onClick={reload}>Tentar novamente</button></div>}
        {exportError && <div className="inline-error" role="alert">{exportError}<button type="button" onClick={() => setExportError(null)}>Fechar</button></div>}
        {mutationError && <div className="inline-error" role="alert">{mutationError}<button type="button" onClick={() => setMutationError(null)}>Fechar</button></div>}

        <section id="base-tab-panel" className="base-table-panel" role="tabpanel" aria-labelledby={`base-tab-${activeTab}`}>
          {activeTab === 'CONTATOS' && (
            !data.contacts.length ? <EmptyState title="Nenhum contato cadastrado" description={data.companies.length ? 'Cadastre o primeiro contato para vincular negócios.' : 'Cadastre uma empresa PJ antes de criar o primeiro contato.'} action={data.companies.length ? <button className="button button-primary" type="button" disabled={!canCreate} title={!canCreate ? 'Seu perfil não tem permissão para criar.' : undefined} onClick={() => setContactOpen(true)}><Icon name="plus" size={15} />Novo contato</button> : <button className="button button-primary" type="button" disabled={!canCreate} title={!canCreate ? 'Seu perfil não tem permissão para criar.' : undefined} onClick={() => setCompanyOpen(true)}><Icon name="plus" size={15} />Nova empresa PJ</button>} /> : !filteredContacts.length ? <EmptyState title="Nenhum contato encontrado" description="Ajuste a busca ou o filtro de tipo para ver outros contatos." action={<button className="button button-secondary" type="button" onClick={() => { setQuery(''); setContactFilter('ALL'); }}>Limpar filtros</button>} /> : <div className="base-table-scroll"><table className="base-table"><thead><tr><th>Pessoa (contato)</th><th>Empresa PJ</th><th>Responsável</th><th>Tipo</th><th>Negócios</th><th className="base-number">Volume total</th></tr></thead><tbody>{filteredContacts.map((contact) => {
              const contactDeals = data.deals.filter((deal) => deal.contactId === contact.id);
              return <tr key={contact.id} className="base-clickable-row" onClick={() => openContact(contact.id)}><td><button className="base-person-button" type="button" onClick={(event) => { event.stopPropagation(); openContact(contact.id); }} aria-label={`Abrir perfil de ${contact.name}`}><span className="base-avatar">{initials(contact.name)}</span><span className="base-person-copy"><strong>{contact.name}</strong><span>{contact.roleTitle}</span><span>{contact.email} · {contact.phone}</span></span></button></td><td><div className="base-company-cell"><strong>{contact.company.razao}</strong><span>{contact.company.segment}</span></div></td><td><span className="base-owner" title={`ID do responsável: ${contact.ownerId}`}>{ownerNames.get(contact.ownerId) ?? contact.ownerId}</span></td><td><span className={`base-badge ${contact.type === 'Cliente' ? 'base-badge-client' : 'base-badge-lead'}`}>{contact.type}</span></td><td>{contactDeals.length} {contactDeals.length === 1 ? 'negócio' : 'negócios'}</td><td className="base-number base-value">{formatCurrency(contactDeals.reduce((sum, deal) => sum + deal.valueCents, 0))}</td></tr>;
            })}</tbody></table></div>
          )}

          {activeTab === 'PJ' && (
            !data.companies.length ? <EmptyState title="Nenhuma empresa cadastrada" description="Cadastre a primeira empresa para vincular contatos e negócios." action={<button className="button button-primary" type="button" disabled={!canCreate} title={!canCreate ? 'Seu perfil não tem permissão para criar.' : undefined} onClick={() => setCompanyOpen(true)}><Icon name="plus" size={15} />Nova empresa PJ</button>} /> : <div className="base-table-scroll"><table className="base-table"><thead><tr><th>Razão social</th><th>CNPJ</th><th>Segmento</th><th>Contatos vinculados</th></tr></thead><tbody>{data.companies.map((company) => {
              const linked = data.contacts.filter((contact) => contact.companyPjId === company.id);
              return <tr key={company.id}><td><strong>{company.razao}</strong></td><td><span className="base-cnpj">{company.cnpj}</span></td><td>{company.segment}</td><td><div className="base-linked-contacts"><strong>{linked.length} {linked.length === 1 ? 'contato' : 'contatos'}</strong><span>{linked.length ? linked.map((contact) => contact.name).join(', ') : 'Nenhum contato no seu escopo'}</span></div></td></tr>;
            })}</tbody></table></div>
          )}

          {activeTab === 'PRODUTOS' && (
            !data.products.length ? <EmptyState title="Nenhum produto cadastrado" description="Cadastre produtos e serviços para formar o catálogo comercial." action={<button className="button button-primary" type="button" disabled={!canCreate} title={!canCreate ? 'Seu perfil não tem permissão para criar.' : undefined} onClick={() => setProductEditor({ product: null })}><Icon name="plus" size={15} />Novo produto</button>} /> : <div className="base-table-scroll"><table className="base-table"><thead><tr><th>Produto / serviço</th><th>Status</th><th className="base-number">Preço base</th>{canCreate && <th><span className="sr-only">Ações</span></th>}</tr></thead><tbody>{data.products.map((product) => <tr key={product.id}><td><strong>{product.name}</strong></td><td>{canCreate ? <button className={`base-badge base-product-status ${product.active ? 'base-badge-active' : 'base-badge-inactive'}`} type="button" disabled={productBusy !== null} onClick={() => { void toggleProduct(product); }} aria-label={`${product.active ? 'Inativar' : 'Ativar'} ${product.name}`}>{productBusy === product.id ? <span className="button-spinner dark" /> : null}{product.active ? 'Ativo' : 'Inativo'}</button> : <span className={`base-badge ${product.active ? 'base-badge-active' : 'base-badge-inactive'}`}>{product.active ? 'Ativo' : 'Inativo'}</span>}</td><td className="base-number base-value">{formatCurrency(product.priceCents, true)}</td>{canCreate && <td className="base-row-actions"><button className="icon-button" type="button" onClick={() => setProductEditor({ product })} aria-label={`Editar ${product.name}`}><Icon name="edit" size={15} /></button></td>}</tr>)}</tbody></table></div>
          )}

          {activeTab === 'NEGOCIOS' && (
            !data.deals.length ? <EmptyState title="Nenhum negócio cadastrado" description="Os negócios do seu escopo aparecerão aqui." action={<Link className="button button-primary" to="/funnel"><Icon name="funnel" size={15} />Abrir funil</Link>} /> : <div className="base-table-scroll"><table className="base-table"><thead><tr><th>Negócio (contrato)</th><th>Contraparte</th><th>Etapa</th><th>Responsável</th><th>Status</th><th className="base-number">Valor</th><th><span className="sr-only">Ações</span></th></tr></thead><tbody>{data.deals.map((deal) => <tr key={deal.id}><td><div className="base-deal-cell"><strong>{deal.title}</strong><span>{deal.id}</span></div></td><td><div className="base-company-cell"><strong>{deal.contact.name}</strong><span>{deal.contact.company.razao}</span></div></td><td>{stageNames.get(deal.stageId) ?? 'Etapa não encontrada'}</td><td>{deal.ownerName}</td><td><span className={`base-badge base-status-${deal.status.toLowerCase()}`}>{dealStatusLabels[deal.status]}</span></td><td className="base-number base-value">{formatCurrency(deal.valueCents)}</td><td className="base-row-actions"><Link className="button button-secondary button-compact" to={`/funnel?deal=${encodeURIComponent(deal.id)}`} aria-label={`Abrir ${deal.title} no funil`}><Icon name="external" size={13} />Funil</Link></td></tr>)}</tbody></table></div>
          )}
        </section>
        <footer className="base-footer">Dados limitados pelo seu escopo de acesso.</footer>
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
  const [companyPjId, setCompanyPjId] = useState(companies[0]?.id ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input: CreateContactInput = {
      name: name.trim(),
      roleTitle: roleTitle.trim(),
      email: email.trim(),
      phone: phone.trim(),
      type,
      companyPjId,
    };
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
    <Modal title="Novo contato" onClose={onClose} dismissDisabled={submitting}>
      <form className="create-deal-form" onSubmit={(event) => { void handleSubmit(event); }}>
        <p className="modal-intro">Cadastre a pessoa e vincule-a a uma empresa PJ.</p>
        {error && <div className="form-error" role="alert"><Icon name="warning" size={17} /><span>{error}</span></div>}
        <label className="field"><span>Nome completo</span><input className="text-input" required minLength={2} maxLength={160} value={name} onChange={(event) => setName(event.target.value)} disabled={submitting} /></label>
        <label className="field"><span>Cargo</span><input className="text-input" required minLength={2} maxLength={120} value={roleTitle} onChange={(event) => setRoleTitle(event.target.value)} disabled={submitting} /></label>
        <label className="field"><span>E-mail</span><input className="text-input" required type="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} disabled={submitting} /></label>
        <label className="field"><span>Telefone</span><input className="text-input" required type="tel" minLength={8} maxLength={32} value={phone} onChange={(event) => setPhone(event.target.value)} disabled={submitting} /></label>
        <label className="field"><span>Empresa PJ</span><select className="text-input" required value={companyPjId} onChange={(event) => setCompanyPjId(event.target.value)} disabled={submitting || !companies.length}>{companies.map((company) => <option key={company.id} value={company.id}>{company.razao}</option>)}</select></label>
        <label className="field"><span>Tipo</span><select className="text-input" required value={type} onChange={(event) => setType(event.target.value as ContactDto['type'])} disabled={submitting}><option value="Lead">Lead</option><option value="Cliente">Cliente</option></select></label>
        {!companies.length && <p className="field-hint">Cadastre uma empresa PJ antes de criar um contato.</p>}
        <div className="modal-actions"><button className="button button-secondary" type="button" onClick={onClose} disabled={submitting}>Cancelar</button><button className="button button-primary" type="submit" disabled={submitting || !companies.length}>{submitting ? <><span className="button-spinner" /> Criando…</> : <><Icon name="plus" size={15} /> Criar contato</>}</button></div>
      </form>
    </Modal>
  );
}

function catalogOrder(a: ProductDto, b: ProductDto): number {
  return Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, 'pt-BR');
}

function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toLocaleUpperCase('pt-BR');
}
