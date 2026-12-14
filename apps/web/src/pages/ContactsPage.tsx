import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ContactDto } from '@avantcrm/contracts';
import { formatDocument } from '@avantcrm/contracts';
import { Link } from 'react-router-dom';
import { DataTable, type DataTableColumn } from '../components/DataTable';
import { Icon } from '../components/Icon';
import { EmptyState, ErrorState, LoadingSkeleton, Tooltip } from '../components/Ui';
import { apiRequest, errorMessage } from '../lib/api';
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

export function ContactsPage() {
  const [contacts, setContacts] = useState<ContactDto[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [type, setType] = useState<'Todos' | ContactDto['type']>('Todos');
  const [attempt, setAttempt] = useState(0);
  const [contactSort, setContactSort] = useState<{ column: string; direction: 'asc' | 'desc' | null } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<ContactDto[]>('/api/contacts', { signal: controller.signal })
      .then(setContacts)
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === 'AbortError') return;
        setError(errorMessage(reason));
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [attempt]);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase('pt-BR');
    const digitsQuery = normalized.replace(/\D/g, '');
    return (contacts ?? []).filter((contact) => {
      if (type !== 'Todos' && contact.type !== type) return false;
      if (!normalized) return true;
      const contactDoc = contact.documentType
        ? formatDocument(contact.documentType, contact.documentType === 'CNPJ' ? (contact.cnpj ?? '') : (contact.cpf ?? ''))
        : '';
      const rawDocs = [contact.cpf, contact.cnpj].filter((v): v is string => !!v);
      return [
        contact.name,
        contact.email,
        contact.phone,
        contact.roleTitle,
        contact.company?.razao ?? '',
        contact.company?.segment ?? '',
        contactDoc,
      ].some((value) => value.toLocaleLowerCase('pt-BR').includes(normalized))
        || (digitsQuery.length >= 3 && rawDocs.some((v) => v.includes(digitsQuery)));
    });
  }, [contacts, query, type]);

  const sorted = useMemo(() => sortContacts(filtered, contactSort), [filtered, contactSort]);

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    setAttempt((value) => value + 1);
  }, []);
  if (loading && !contacts) return <LoadingSkeleton variant="table" />;
  if (error && !contacts) return <ErrorState message={error} onRetry={reload} />;

  const columns: DataTableColumn<ContactDto>[] = [
    {
      key: 'contact',
      header: 'Contato',
      sortable: true,
      sticky: true,
      render: (_, contact) => (
        <div className="contact-person">
          <span className="contact-initials">{initials(contact.name)}</span>
          <div><strong>{contact.name}</strong><span>{contact.roleTitle}</span></div>
        </div>
      ),
    },
    {
      key: 'company',
      header: 'Empresa',
      sortable: true,
      render: (_, contact) => contact.company ? (
        <div className="company-cell"><strong>{contact.company.razao}</strong><span>{contact.company.segment} · {formatCompanyDocument(contact.company)}</span></div>
      ) : <span className="text-muted">Contato PF</span>,
    },
    {
      key: 'direct',
      header: 'Contato direto',
      render: (_, contact) => (
        <div className="direct-contact"><a href={`mailto:${contact.email}`}><Icon name="mail" size={14} />{contact.email}</a><a href={`tel:${contact.phone.replace(/\D/g, '')}`}><Icon name="phone" size={14} />{contact.phone}</a></div>
      ),
    },
    {
      key: 'type',
      header: 'Tipo',
      render: (_, contact) => <span className={`type-badge ${contact.type === 'Cliente' ? 'client' : 'lead'}`}><i />{contact.type}</span>,
    },
    {
      key: 'owner',
      header: 'Responsável',
      align: 'numeric',
      render: (_, contact) => <span className="owner-id"><Icon name="user" size={14} />{contact.ownerName?.trim() ? contact.ownerName : 'Responsável'}</span>,
    },
  ];

  return (
    <div className="contacts-page">
      <section className="contact-summary" aria-label="Resumo de contatos">
        <div><span className="summary-icon"><Icon name="contacts" /></span><div><strong>{contacts?.length ?? 0}</strong><span>contatos no escopo</span></div></div>
        <div className="contact-type-counts"><span><i className="lead-dot" />{contacts?.filter((contact) => contact.type === 'Lead').length ?? 0} Leads</span><span><i className="client-dot" />{contacts?.filter((contact) => contact.type === 'Cliente').length ?? 0} Clientes</span></div>
      </section>
      <section className="panel contacts-panel-main">
        <div className="contact-toolbar">
          <label className="search-field"><span className="sr-only">Buscar contatos</span><Icon name="search" size={16} /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar por nome, empresa ou e-mail" /></label>
          <label className="select-field compact-select"><span className="sr-only">Filtrar por tipo</span><select value={type} onChange={(event) => setType(event.target.value as 'Todos' | ContactDto['type'])}><option value="Todos">Todos os tipos</option><option value="Lead">Leads</option><option value="Cliente">Clientes</option></select><Icon name="chevron-down" size={14} /></label>
          <button className="icon-button bordered" type="button" onClick={reload} disabled={loading} aria-label="Atualizar contatos"><Tooltip label="Atualizar contatos"><Icon name="refresh" size={16} /></Tooltip></button>
        </div>
        {error && <div className="inline-error" role="alert">{error}</div>}
        {!contacts?.length ? <EmptyState title="Nenhum contato por aqui" description="Os contatos disponíveis no seu escopo aparecerão nesta lista." action={<Link to="/base" className="button button-primary"><Icon name="base" size={15} />Abrir cadastro base</Link>} /> : !filtered.length ? <EmptyState title="Nenhum resultado encontrado" description="Ajuste a busca ou o filtro para encontrar outro contato." action={<button className="button button-secondary" type="button" onClick={() => { setQuery(''); setType('Todos'); }}>Limpar filtros</button>} /> : (
          <>
            <DataTable<ContactDto>
              columns={columns}
              rows={sorted}
              getRowId={(contact) => contact.id}
              caption="Contatos do seu escopo"
              ariaLabel="Contatos"
              stickyHeader
              stickyFirstColumn
              {...(contactSort ? { sortColumn: contactSort.column, sortDirection: contactSort.direction } : {})}
              onSort={(column, direction) => setContactSort(direction ? { column, direction } : null)}
            />
            <footer className="table-footer"><span>Exibindo {filtered.length} de {contacts?.length ?? 0} contatos</span><span>Dados limitados pelo seu escopo de acesso</span></footer>
          </>
        )}
      </section>
    </div>
  );
}

function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toLocaleUpperCase('pt-BR');
}

function sortContacts(rows: ContactDto[], sort: { column: string; direction: 'asc' | 'desc' | null } | null): ContactDto[] {
  if (!sort) return rows;
  return [...rows].sort((a, b) => {
    const cmp = sort.column === 'company'
      ? (a.company?.razao ?? '').localeCompare(b.company?.razao ?? '', 'pt-BR')
      : a.name.localeCompare(b.name, 'pt-BR');
    return sort.direction === 'asc' ? cmp : -cmp;
  });
}
