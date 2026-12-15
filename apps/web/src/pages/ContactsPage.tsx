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
      if (filters.ownerId && c.ownerId !== filters.ownerId) return false;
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
  if (filters.ownerId) chips.push({ label: `Responsável: ${ownerOptions.find((o) => o.id === filters.ownerId)?.name ?? '—'}`, clear: () => setFilters((f) => ({ ...f, ownerId: '' })) });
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

  useEffect(() => {
    if (!draft) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setDraft(null); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [draft]);

  function openFilters() { setDraft({ ...filters }); }
  function applyDraft() { if (draft) setFilters(draft); setDraft(null); }

  const detailContact = currentProfile?.contact ?? (contacts ?? []).find((c) => c.id === detailId) ?? null;

  if (loading && !contacts) return <LoadingSkeleton variant="table" />;
  if (error && !contacts) return <ErrorState message={error} onRetry={reload} />;

  const bulkList = (contacts ?? []).filter((c) => selected.has(c.id));

  return (
    <div className="contacts-page">
      <div className="contacts-head">
        <h2>Contatos <span className="contacts-count tabular-nums">{contacts?.length ?? 0}</span></h2>
        {canCreate && <button type="button" className="button button-primary" onClick={() => setCreateOpen(true)}><Icon name="plus" size={15} />Novo contato</button>}
      </div>

      <div className="contacts-views" role="tablist" aria-label="Visões de contatos">
        {VIEWS.map((item) => (
          <button key={item.key} type="button" role="tab" aria-selected={view === item.key}
            className={`contacts-view${view === item.key ? ' is-active' : ''}`}
            onClick={() => setView(item.key)}>
            {item.label} <span className="tabular-nums">{viewFiltered(contacts ?? [], item.key).length}</span>
          </button>
        ))}
      </div>

      {selected.size > 0 ? (
        <div className="contacts-bulkbar" role="region" aria-label="Ações em massa">
          <span className="tabular-nums">{selected.size} selecionado{selected.size === 1 ? '' : 's'}</span>
          <span className="contacts-bulk-actions">
            <a className="contacts-bulkbtn" href={apiUrl('/api/base/export/csv?entity=contacts')} download><Icon name="download" size={14} />Exportar contatos</a>
            {canDelete && <button type="button" className="contacts-bulkbtn is-danger" onClick={() => setConfirmDelete(bulkList)}><Icon name="trash" size={14} />Excluir</button>}
            <button type="button" className="contacts-bulkbtn" onClick={() => setSelected(new Set())}>Limpar seleção</button>
          </span>
        </div>
      ) : (
        <div className="contacts-toolbar">
          <label className="search-field contacts-search"><span className="sr-only">Buscar contatos</span><Icon name="search" size={16} />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar por nome, empresa, e-mail ou documento" />
          </label>
          <button type="button" className="button button-secondary" onClick={openFilters} aria-expanded={draft !== null}><Icon name="filter" size={14} />Filtros{chips.length ? ` (${chips.length})` : ''}</button>
          <span className="contacts-density" role="group" aria-label="Densidade da lista">
            <button type="button" aria-pressed={density === 'comfortable'} className={density === 'comfortable' ? 'is-active' : ''} onClick={() => applyDensity('comfortable')} title="Confortável"><Icon name="list" size={14} /></button>
            <button type="button" aria-pressed={density === 'compact'} className={density === 'compact' ? 'is-active' : ''} onClick={() => applyDensity('compact')} title="Compacta"><Icon name="grid" size={14} /></button>
          </span>
          <button type="button" className="icon-button bordered" onClick={reload} disabled={loading} aria-label="Atualizar contatos" title="Atualizar contatos"><Icon name="refresh" size={16} /></button>
        </div>
      )}

      {draft && (
        <div className="contacts-filterpanel" role="dialog" aria-label="Filtros de contatos">
          <label className="field"><span>Tipo</span>
            <select className="text-input" value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value as Filters['type'] })}>
              <option value="Todos">Todos os tipos</option><option value="Lead">Leads</option><option value="Cliente">Clientes</option>
            </select></label>
          <label className="field"><span>Responsável</span>
            <select className="text-input" value={draft.ownerId} onChange={(e) => setDraft({ ...draft, ownerId: e.target.value })}>
              <option value="">Todos</option>{ownerOptions.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select></label>
          <label className="field"><span>Empresa</span>
            <select className="text-input" value={draft.companyId} onChange={(e) => setDraft({ ...draft, companyId: e.target.value })}>
              <option value="">Todas</option>{companies.map((c) => <option key={c.id} value={c.id}>{c.razao}</option>)}
            </select></label>
          <label className="field"><span>Documento</span>
            <select className="text-input" value={draft.hasDocument} onChange={(e) => setDraft({ ...draft, hasDocument: e.target.value as Filters['hasDocument'] })}>
              <option value="">Todos</option><option value="sim">Com documento</option><option value="nao">Sem documento</option>
            </select></label>
          <div className="contacts-filterpanel-actions">
            <button type="button" className="button button-quiet" onClick={() => setDraft(null)}>Cancelar (Esc)</button>
            <button type="button" className="button button-secondary" onClick={() => setDraft(EMPTY_FILTERS)}>Limpar</button>
            <button type="button" className="button button-primary" onClick={applyDraft}>Aplicar filtros</button>
          </div>
        </div>
      )}

      {chips.length > 0 && (
        <div className="contacts-chips" aria-label="Filtros ativos">
          {chips.map((chip) => (
            <button key={chip.label} type="button" className="contacts-chip" onClick={chip.clear} aria-label={`Remover filtro ${chip.label}`}>{chip.label}<Icon name="close" size={12} /></button>
          ))}
          <button type="button" className="contacts-chip-clear" onClick={clearAll}>Limpar tudo</button>
        </div>
      )}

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
                    <th className="col-check"><input type="checkbox" checked={allFilteredSelected} onChange={toggleAll} aria-label="Selecionar todos os contatos visíveis" /></th>
                    <th>Contato</th><th>Tipo</th><th>Responsável</th><th><span className="sr-only">Ações</span></th>
                  </tr></thead>
                  <tbody>
                    {filtered.map((contact) => {
                      const doc = docOf(contact);
                      const isExpanded = expandedId === contact.id;
                      return [
                        <tr key={contact.id} className={`${detailId === contact.id ? 'is-selected' : ''}${isExpanded ? ' is-expanded' : ''}`}
                          onClick={() => setDetailId(contact.id)}>
                          <td className="col-check" onClick={(e) => e.stopPropagation()}>
                            <input type="checkbox" checked={selected.has(contact.id)} onChange={() => toggleSelect(contact.id)} aria-label={`Selecionar ${contact.name}`} />
                          </td>
                          <td>
                            <span className="contact-person">
                              <span className="contact-initials" aria-hidden="true">{initials(contact.name)}</span>
                              <span className="contact-person-copy">
                                <strong>{contact.name}</strong>
                                <span>{contact.company?.razao ?? contact.roleTitle}</span>
                              </span>
                            </span>
                          </td>
                          <td><span className="contacts-type"><i aria-hidden="true" />{contact.type}</span></td>
                          <td className="contacts-owner">{contact.ownerName?.trim() ? contact.ownerName : 'Sem responsável'}</td>
                          <td className="contacts-rowactions" onClick={(e) => e.stopPropagation()}>
                            <a className="contacts-iconbtn is-wa" href={waHref(contact.phone)} target="_blank" rel="noreferrer" aria-label={`WhatsApp de ${contact.name}`} title="WhatsApp"><Icon name="whatsapp" size={15} /></a>
                            <a className="contacts-iconbtn" href={`tel:${digits(contact.phone)}`} aria-label={`Ligar para ${contact.name}`} title="Ligar"><Icon name="phone" size={15} /></a>
                            {contact.email && <a className="contacts-iconbtn" href={`mailto:${contact.email}`} aria-label={`E-mail de ${contact.name}`} title="E-mail"><Icon name="mail" size={15} /></a>}
                            <button type="button" className="contacts-iconbtn" aria-expanded={isExpanded} aria-label={isExpanded ? `Recolher ${contact.name}` : `Expandir ${contact.name}`}
                              onClick={() => setExpandedId(isExpanded ? null : contact.id)}><Icon name={isExpanded ? 'chevron-down' : 'chevron-left'} size={15} /></button>
                          </td>
                        </tr>,
                        isExpanded && (
                          <tr key={`${contact.id}-expand`} className="contacts-expanded-row">
                            <td colSpan={5}>
                              <div className="contacts-expand-grid">
                                <div><h4>Contato</h4>
                                  <p>{contact.roleTitle}</p>
                                  {contact.email ? <p><a href={`mailto:${contact.email}`}>{contact.email}</a></p> : <p className="text-muted">Sem e-mail</p>}
                                  <p><a href={`tel:${digits(contact.phone)}`}>{contact.phone}</a></p>
                                  {doc && <p className="tabular-nums">{doc.type}: {doc.formatted}</p>}
                                </div>
                                <div><h4>Empresa</h4>
                                  {contact.company ? <><p><strong>{contact.company.razao}</strong></p><p>{contact.company.segment}</p></> : <p className="text-muted">Sem empresa vinculada</p>}
                                </div>
                                <div><h4>Resumo</h4>
                                  <p>Tipo: {contact.type}</p>
                                  <p>Responsável: {contact.ownerName?.trim() ? contact.ownerName : 'Sem responsável'}</p>
                                  <p><button type="button" className="contacts-linkbtn" onClick={() => setDetailId(contact.id)}>Ver detalhe e negócios</button></p>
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
              <footer className="table-footer"><span>Exibindo {filtered.length} de {contacts?.length ?? 0} contatos</span><span>Dados limitados pelo seu escopo de acesso</span></footer>
            </>
          )}
        </section>

        {detailContact && (
          <aside className="contacts-detail" aria-label={`Detalhe de ${detailContact.name}`} key={detailContact.id}>
            <header className="contacts-detail-head">
              <span className="contact-initials contact-initials-lg" aria-hidden="true">{initials(detailContact.name)}</span>
              <div className="contacts-detail-title">
                <h3>{detailContact.name}</h3>
                <p>{detailContact.roleTitle}{detailContact.company ? ` · ${detailContact.company.razao}` : ''}</p>
              </div>
              <button type="button" className="icon-button" aria-label="Fechar detalhe" onClick={() => setDetailId(null)}><Icon name="close" size={16} /></button>
            </header>
            {currentProfileError && <div className="inline-error" role="alert">{currentProfileError}</div>}
            <div className="contacts-detail-body">
              <InlineEditForm contact={detailContact} companies={companies} members={members} ownerOptions={ownerOptions}
                canDelete={canDelete}
                onSaved={(updated) => {
                  setContacts((prev) => prev ? prev.map((c) => c.id === updated.id ? updated : c) : prev);
                  setProfile((prev) => prev ? { ...prev, contact: updated } : prev);
                  showToast(`${updated.name} atualizado.`);
                }}
                onDelete={() => setConfirmDelete([detailContact])} />
              <section className="contacts-detail-deals">
                <h4>Negócios {currentProfile && <span className="tabular-nums">· {money(currentProfile.totalCents)}</span>}</h4>
                {!currentProfile ? <p className="text-muted">Carregando negócios…</p>
                  : currentProfile.deals.length === 0 ? <p className="text-muted">Nenhum negócio vinculado.</p>
                  : <ul>{currentProfile.deals.map((deal) => (
                    <li key={deal.id} className="contacts-deal">
                      <span className="contacts-deal-bar" aria-hidden="true" />
                      <div>
                        <strong>{deal.title}</strong>
                        <span>{deal.status} · {money(deal.valueCents)}</span>
                      </div>
                      <Link to={`/funnel?deal=${encodeURIComponent(deal.id)}`} className="contacts-deal-open" aria-label={`Abrir negócio ${deal.title}`}><Icon name="arrow-right" size={14} /></Link>
                    </li>))}</ul>}
              </section>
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
    return (
      <div className="contacts-detail-data">
        <div className="contacts-detail-actions">
          <a className="contacts-circlebtn is-wa" href={waHref(contact.phone)} target="_blank" rel="noreferrer" aria-label={`WhatsApp de ${contact.name}`} title="WhatsApp"><Icon name="whatsapp" size={16} /></a>
          <a className="contacts-circlebtn" href={`tel:${digits(contact.phone)}`} aria-label={`Ligar para ${contact.name}`} title="Ligar"><Icon name="phone" size={16} /></a>
          {contact.email && <a className="contacts-circlebtn" href={`mailto:${contact.email}`} aria-label={`E-mail de ${contact.name}`} title="E-mail"><Icon name="mail" size={16} /></a>}
          <button type="button" className="contacts-circlebtn" aria-label="Editar contato" title="Editar" onClick={startEditing}><Icon name="edit" size={16} /></button>
        </div>
        <dl>
          <div><dt>E-mail</dt><dd>{contact.email || '—'}</dd></div>
          <div><dt>Telefone</dt><dd>{contact.phone || '—'}</dd></div>
          <div><dt>Documento</dt><dd className="tabular-nums">{doc ? `${doc.type} ${doc.formatted}` : '—'}</dd></div>
          <div><dt>Empresa</dt><dd>{contact.company?.razao ?? 'Sem empresa vinculada'}</dd></div>
          <div><dt>Responsável</dt><dd>{contact.ownerName?.trim() ? contact.ownerName : 'Sem responsável'}</dd></div>
          <div><dt>Tipo</dt><dd>{contact.type}</dd></div>
        </dl>
        {canDelete && <button type="button" className="contacts-deletebtn" onClick={onDelete}><Icon name="trash" size={14} />Excluir contato</button>}
      </div>
    );
  }

  return (
    <form className="contacts-editform" onSubmit={(e) => { void save(e); }}>
      {error && <div className="form-error" role="alert"><Icon name="warning" size={15} /><span>{error}</span></div>}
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
    <Sheet open title="Novo contato" subtitle="Pessoa física, empresa ou pessoa vinculada a uma empresa." width="md" dismissDisabled={submitting} onClose={onClose}
      footer={<>
        <button type="button" className="button button-secondary" onClick={onClose} disabled={submitting}>Cancelar</button>
        <button type="submit" form="contacts-create-form" className="button button-primary" disabled={submitDisabled}>{submitting ? 'Criando…' : <><Icon name="plus" size={15} />Criar contato</>}</button>
      </>}>
      <form id="contacts-create-form" className="contacts-createform" onSubmit={(e) => { void handleSubmit(e); }}>
        {error && <div className="form-error" role="alert"><Icon name="warning" size={15} /><span>{error}</span></div>}
        <div className="field"><span>Modo de cadastro</span>
          <div className="contacts-kindseg" role="radiogroup" aria-label="Modo de cadastro">
            {([['PF', 'Pessoa física'], ['PF_EMPRESA', 'Vinculada a empresa'], ['PJ_EMPRESA', 'Empresa (PJ)']] as [Kind, string][]).map(([value, label]) => (
              <button key={value} type="button" role="radio" aria-checked={kind === value} className={kind === value ? 'is-active' : ''}
                onClick={() => { setKind(value); setCompanyPjId(''); setDocument(''); }}>{label}</button>
            ))}
          </div>
        </div>
        <label className="field"><span>Nome completo</span><input className="text-input" required minLength={2} maxLength={160} value={name} onChange={(e) => setName(e.target.value)} disabled={submitting} /></label>
        <label className="field"><span>Cargo</span><input className="text-input" required minLength={2} maxLength={120} value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} disabled={submitting} /></label>
        <label className="field"><span>E-mail (opcional)</span><input className="text-input" type="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} disabled={submitting} /></label>
        <label className="field"><span>Telefone</span><input className="text-input" required type="tel" minLength={8} maxLength={32} value={phone} onChange={(e) => setPhone(e.target.value)} disabled={submitting} /></label>
        <label className="field"><span>{documentType}{companyRequired ? '' : ' (opcional)'}</span>
          <input className="text-input tabular-nums" required={companyRequired} inputMode="numeric" maxLength={18} value={document} onChange={(e) => setDocument(e.target.value)} disabled={submitting} /></label>
        {companyRequired && (
          <label className="field"><span>Empresa</span>
            <select className="text-input" required value={companyPjId} onChange={(e) => setCompanyPjId(e.target.value)} disabled={submitting || !eligibleCompanies.length}>
              <option value="">Selecione uma empresa</option>
              {eligibleCompanies.map((c) => <option key={c.id} value={c.id}>{c.razao}</option>)}
            </select>
            {!eligibleCompanies.length && <span className="field-hint">Cadastre uma empresa antes em Base.</span>}
          </label>
        )}
        <label className="field"><span>Tipo</span>
          <select className="text-input" value={type} onChange={(e) => setType(e.target.value as ContactDto['type'])} disabled={submitting}>
            <option value="Lead">Lead</option><option value="Cliente">Cliente</option>
          </select></label>
      </form>
    </Sheet>
  );
}
