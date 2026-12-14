import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { isPlan, plans, formatDocument, type PlatformTenantDto, type PlatformTenantStatus, type UpdatePlatformTenantInput } from '@avantcrm/contracts';
import { Icon } from '../Icon';
import { EmptyState, ErrorState, LoadingSkeleton } from '../Ui';
import { Sheet } from '../Sheet';
import { DataTable, type DataTableColumn, type DataTableRowAction, type SortDirection } from '../DataTable';
import { apiRequest, errorMessage } from '../../lib/api';
import { formatCurrency, formatNumber, parseCurrencyToCents } from '../../lib/format';

interface TenantsTabProps {
  onImpersonate: (tenantId: string) => Promise<void>;
  impersonationTarget: string | null;
  activeTenantId: string | null;
  onOpenInvites: () => void;
}

export function TenantsTab({ onImpersonate, impersonationTarget, activeTenantId, onOpenInvites }: TenantsTabProps) {

  const [tenants, setTenants] = useState<PlatformTenantDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [sortColumn, setSortColumn] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<SortDirection>(null);
  const [editing, setEditing] = useState<PlatformTenantDto | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<PlatformTenantDto[]>('/api/platform/tenants', { signal: controller.signal })
      .then((items) => { setTenants(items); setError(null); })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === 'AbortError') return;
        setError(errorMessage(reason));
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [attempt]);

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    setAttempt((value) => value + 1);
  }, []);

  const sortedTenants = useMemo(() => {
    if (!sortDirection || !sortColumn) return tenants;
    return [...tenants].sort((a, b) => {
      let cmp = 0;
      if (sortColumn === 'name') cmp = a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' });
      else if (sortColumn === 'mrrCents') cmp = a.mrrCents - b.mrrCents;
      return sortDirection === 'asc' ? cmp : -cmp;
    });
  }, [tenants, sortColumn, sortDirection]);

  const handleSort = (column: string, direction: SortDirection) => {
    setSortColumn(column);
    setSortDirection(direction);
  };

  async function saveTenant(tenantId: string, input: UpdatePlatformTenantInput) {
    const updated = await apiRequest<PlatformTenantDto>(`/api/platform/tenants/${tenantId}`, { method: 'PATCH', body: input });
    setTenants((items) => items.map((item) => item.id === tenantId ? updated : item));
    setEditing(null);
  }

  if (loading && tenants.length === 0) return <LoadingSkeleton variant="table" />;
  if (error && tenants.length === 0) return <ErrorState message={error} onRetry={reload} />;

  const tenantRowActions: DataTableRowAction<PlatformTenantDto>[] = [
    { key: 'edit', label: 'Editar', icon: 'edit', variant: 'secondary' },
    {
      key: 'impersonate',
      label: 'Acessar como',
      icon: 'external',
      variant: 'primary',
      disabled: (tenant) => impersonationTarget !== null || activeTenantId === tenant.id,
    },
  ];

  const tenantsColumns: DataTableColumn<PlatformTenantDto>[] = [
    {
      key: 'name',
      header: 'Empresa',
      sortable: true,
      sticky: true,
      render: (_, tenant) => {
        const document = tenant.documentType === 'CPF' ? tenant.cpf : tenant.cnpj;
        const formatted = document ? formatDocument(tenant.documentType, document) : '';
        return (
          <div className="platform-tenant-name"><strong>{tenant.name}</strong><span>{formatted ? `${formatted} · ` : ''}{tenant.ownerName}</span></div>
        );
      },
    },
    { key: 'plan', header: 'Plano', render: (_, tenant) => tenant.plan },
    { key: 'status', header: 'Status', align: 'center', render: (_, tenant) => (<><span className={`platform-status tenant-${tenant.status.toLowerCase().replace(' ', '-')}`}><i />{tenant.status}</span>{activeTenantId === tenant.id && <small className="platform-active-label">Acesso ativo</small>}</>) },
    { key: 'mrrCents', header: 'MRR', align: 'numeric', sortable: true, render: (_, tenant) => <span className="platform-money">{formatCurrency(tenant.mrrCents)}</span> },
    { key: 'users', header: 'Usuários', render: (_, tenant) => <Quota used={tenant.usersUsed} max={tenant.maxUsers} label="Usuários" /> },
    { key: 'deals', header: 'Negócios', render: (_, tenant) => <Quota used={tenant.dealsUsed} max={tenant.maxDeals} label="Negócios" dark /> },
    { key: 'funnels', header: 'Funis', render: (_, tenant) => <Quota used={tenant.funnelsUsed} max={tenant.maxFunnels} label="Funis" /> },
    { key: 'apiCalls', header: 'Chamadas de API hoje', render: (_, tenant) => <Quota used={tenant.apiCallsToday} max={tenant.maxApiCalls} label="Chamadas de API" dark /> },
    { key: 'trialRemaining', header: 'Trial restante', render: (_, tenant) => (tenant.status === 'TRIAL' ? `${formatNumber(tenant.trialDays)} dias` : '—') },
  ];

  return (
    <div className="platform-stack">
      <div className="platform-toolbar"><p>Planos, situação financeira e limites de uso por empresa.</p><button className="button button-secondary button-compact" type="button" onClick={reload} disabled={loading}><Icon name="refresh" size={14} />{loading ? 'Atualizando…' : 'Atualizar'}</button></div>
      {error && <div className="inline-error" role="alert">{error}</div>}
      <section className="platform-card platform-table-card" aria-labelledby="platform-tenants-title">
        <header className="platform-card-header"><div><h2 id="platform-tenants-title">Empresas clientes</h2><p>Uso de cotas e ações administrativas</p></div><span className="platform-count">{formatNumber(tenants.length)} empresas</span></header>
        {tenants.length === 0 ? <EmptyState title="Nenhuma empresa cliente" description="Crie um convite na aba Convites & Planos para ativar o primeiro workspace." action={<button className="button button-primary" type="button" onClick={onOpenInvites}><Icon name="mail" size={15} />Criar primeiro convite</button>} /> : (
          <DataTable<PlatformTenantDto>
            className="datatable--preserve-table"
            columns={tenantsColumns}
            rows={sortedTenants}
            getRowId={(tenant) => tenant.id}
            caption="Empresas clientes: uso de cotas e ações administrativas"
            ariaLabel="Empresas clientes"
            variant="operational"
            stickyHeader
            stickyFirstColumn
            showColumnVisibility
            {...(sortColumn ? { sortColumn } : {})}
            sortDirection={sortDirection}
            onSort={handleSort}
            rowActions={tenantRowActions}
            onRowAction={(key, tenant) => {
              if (key === 'edit') { setEditing(tenant); } else { void onImpersonate(tenant.id); }
            }}
          />
        )}
      </section>
      {editing && <TenantEditModal key={editing.id} tenant={editing} onClose={() => setEditing(null)} onSave={(input) => saveTenant(editing.id, input)} />}
    </div>
  );
}

function Quota({ used, max, label, dark = false }: { used: number; max: number; label: string; dark?: boolean }) {
  const percentage = max > 0 ? Math.min(100, Math.max(0, used / max * 100)) : 0;
  return <div className="platform-quota"><div><span>{formatNumber(used)} / {formatNumber(max)}</span><small>{Math.round(percentage)}%</small></div><div className="platform-quota-track" role="progressbar" aria-label={`${label}: ${formatNumber(used)} de ${formatNumber(max)}`} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(used, max)}><span className={dark ? 'is-dark' : ''} style={{ width: `${percentage}%` }} /></div></div>;
}

interface TenantForm {
  plan: string;
  status: PlatformTenantStatus;
  mrr: string;
  trialDays: string;
  maxUsers: string;
  maxDeals: string;
  maxFunnels: string;
  maxApiCalls: string;
}

function TenantEditModal({ tenant, onClose, onSave }: { tenant: PlatformTenantDto; onClose: () => void; onSave: (input: UpdatePlatformTenantInput) => Promise<void> }) {
  const [form, setForm] = useState<TenantForm>({ plan: tenant.plan, status: tenant.status, mrr: (tenant.mrrCents / 100).toFixed(2).replace('.', ','), trialDays: String(tenant.trialDays), maxUsers: String(tenant.maxUsers), maxDeals: String(tenant.maxDeals), maxFunnels: String(tenant.maxFunnels), maxApiCalls: String(tenant.maxApiCalls) });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const formId = useId();

  function update<Key extends keyof TenantForm>(key: Key, value: TenantForm[Key]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const mrrCents = parseCurrencyToCents(form.mrr);
    if (mrrCents === null || mrrCents > 1_000_000_000_000) { setError('Informe um MRR válido de até R$ 10 bilhões.'); return; }
    const plan = form.plan.trim();
    if (!isPlan(plan)) { setError('Selecione um plano válido para salvar.'); return; }
    setSaving(true);
    setError(null);
    try {
      await onSave({ plan, status: form.status, mrrCents, trialDays: Number(form.trialDays), maxUsers: Number(form.maxUsers), maxDeals: Number(form.maxDeals), maxFunnels: Number(form.maxFunnels), maxApiCalls: Number(form.maxApiCalls) });
    } catch (reason) {
      setError(errorMessage(reason));
      setSaving(false);
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={`Editar ${tenant.name}`}
      subtitle="Atualize o plano, a situação, o MRR e os limites deste workspace."
      width="lg"
      dismissDisabled={saving}
      footer={(
        <>
          <button type="button" className="button button-secondary" onClick={onClose} disabled={saving}>Cancelar</button>
          <button type="submit" form={formId} className="button button-primary" disabled={saving}>{saving ? <><span className="button-spinner" aria-hidden="true" />Salvando…</> : <><Icon name="check" size={15} aria-hidden="true" />Salvar alterações</>}</button>
        </>
      )}
    >
      <form id={formId} className="platform-form" onSubmit={(event) => { void submit(event); }}>
        {error && <div className="form-error" role="alert"><Icon name="warning" size={16} /><span>{error}</span></div>}
        <div className="platform-form-grid">
          <label className="field"><span>Plano</span><select className="text-input" required value={form.plan} onChange={(event) => update('plan', event.target.value)} disabled={saving}>{!isPlan(form.plan) ? <option value={form.plan}>{form.plan}</option> : null}{plans.map((plan) => <option key={plan} value={plan}>{plan}</option>)}</select>{!isPlan(form.plan) ? <span className="field-hint">Plano atual fora dos planos válidos; escolha um plano para salvar.</span> : null}</label>
          <label className="field"><span>Status</span><select className="text-input" value={form.status} onChange={(event) => update('status', event.target.value as PlatformTenantStatus)} disabled={saving}><option value="EM DIA">EM DIA</option><option value="TRIAL">TRIAL</option><option value="ATRASADO">ATRASADO</option></select></label>
          <label className="field"><span>MRR mensal (R$)</span><input className="text-input" required inputMode="decimal" placeholder="0,00" value={form.mrr} onChange={(event) => update('mrr', event.target.value)} disabled={saving} /></label>
          <NumberField label="Dias de trial restantes" value={form.trialDays} min={0} max={365} onChange={(value) => update('trialDays', value)} disabled={saving} />
          <NumberField label="Máximo de usuários" value={form.maxUsers} min={1} max={10000} onChange={(value) => update('maxUsers', value)} disabled={saving} />
          <NumberField label="Máximo de negócios" value={form.maxDeals} min={1} max={1000000} onChange={(value) => update('maxDeals', value)} disabled={saving} />
          <NumberField label="Máximo de funis" value={form.maxFunnels} min={1} max={1000} onChange={(value) => update('maxFunnels', value)} disabled={saving} />
          <NumberField label="Chamadas de API por dia" value={form.maxApiCalls} min={1} max={100000000} onChange={(value) => update('maxApiCalls', value)} disabled={saving} />
        </div>
      </form>
    </Sheet>
  );
}

function NumberField({ label, value, min, max, onChange, disabled }: { label: string; value: string; min: number; max: number; onChange: (value: string) => void; disabled: boolean }) {
  return <label className="field"><span>{label}</span><input className="text-input" type="number" required min={min} max={max} step={1} value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled} /></label>;
}
