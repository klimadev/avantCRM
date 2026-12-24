import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { isPlan, plans, formatDocument, type PlatformTenantDto, type PlatformTenantStatus, type UpdatePlatformTenantInput } from '@avantcrm/contracts';
import { Icon } from '../Icon';
import { EmptyState, ErrorState, LoadingSkeleton } from '../Ui';
import { Sheet } from '../Sheet';
import { DataTable, type DataTableColumn, type DataTableRowAction, type SortDirection } from '../DataTable';
import { apiRequest, errorMessage } from '../../lib/api';
import { formatCurrency, formatNumber, parseCurrencyToCents } from '../../lib/format';
import { Button } from '@/components/ui/button';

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
          <div className="flex flex-col gap-0.5"><strong className="text-ink-900">{tenant.name}</strong><span className="text-xs text-muted-foreground">{formatted ? `${formatted} · ` : ''}{tenant.ownerName}</span></div>
        );
      },
    },
    { key: 'plan', header: 'Plano', render: (_, tenant) => tenant.plan },
    { key: 'status', header: 'Status', align: 'center', render: (_, tenant) => (<><span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${tenantStatusVariant(tenant.status)}`}><span className="h-1.5 w-1.5 rounded-full" aria-hidden="true" />{tenant.status}</span>{activeTenantId === tenant.id && <small className="text-xs text-primary font-medium ml-2">Acesso ativo</small>}</>) },
    { key: 'mrrCents', header: 'MRR', align: 'numeric', sortable: true, render: (_, tenant) => <span className="font-mono text-ink-900 tabular-nums">{formatCurrency(tenant.mrrCents)}</span> },
    { key: 'users', header: 'Usuários', render: (_, tenant) => <Quota used={tenant.usersUsed} max={tenant.maxUsers} label="Usuários" /> },
    { key: 'deals', header: 'Negócios', render: (_, tenant) => <Quota used={tenant.dealsUsed} max={tenant.maxDeals} label="Negócios" dark /> },
    { key: 'funnels', header: 'Funis', render: (_, tenant) => <Quota used={tenant.funnelsUsed} max={tenant.maxFunnels} label="Funis" /> },
    { key: 'apiCalls', header: 'Chamadas de API hoje', render: (_, tenant) => <Quota used={tenant.apiCallsToday} max={tenant.maxApiCalls} label="Chamadas de API" dark /> },
    { key: 'trialRemaining', header: 'Trial restante', render: (_, tenant) => (tenant.status === 'TRIAL' ? `${formatNumber(tenant.trialDays)} dias` : '—') },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">Planos, situação financeira e limites de uso por empresa.</p>
        <Button variant="outline" size="sm" type="button" onClick={reload} disabled={loading}><Icon name="refresh" size={14} />{loading ? 'Atualizando…' : 'Atualizar'}</Button>
      </div>
      {error && <div className="text-xs text-destructive mb-2 border border-destructive/20 bg-destructive/5 px-2 py-1 rounded-md" role="alert">{error}</div>}
      <section className="border border-border rounded-xl bg-card p-4" aria-labelledby="platform-tenants-title">
        <header className="flex items-center justify-between mb-3 pb-2 border-b border-border">
          <div>
            <h2 id="platform-tenants-title" className="text-lg font-semibold text-ink-950">Empresas clientes</h2>
            <p className="text-sm text-muted-foreground">Uso de cotas e ações administrativas</p>
          </div>
          <span className="text-sm font-medium text-ink-900">{formatNumber(tenants.length)} empresas</span>
        </header>
        {tenants.length === 0 ? <EmptyState title="Nenhuma empresa cliente" description="Crie um convite na aba Convites & Planos para ativar o primeiro workspace." action={<Button type="button" onClick={onOpenInvites}><Icon name="mail" size={15} />Criar primeiro convite</Button>} /> : (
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

function tenantStatusVariant(status: string): string {
  switch (status.toLowerCase()) {
    case 'em dia': return 'bg-success-bg text-success-foreground border border-success-border/50';
    case 'trial': return 'bg-warning-bg text-warning-foreground border border-warning-border/50';
    case 'atrasado': return 'bg-danger-bg text-danger-foreground border border-danger-border/50';
    default: return 'bg-muted text-muted-foreground border border-border/30';
  }
}

function Quota({ used, max, label, dark = false }: { used: number; max: number; label: string; dark?: boolean }) {
  const percentage = max > 0 ? Math.min(100, Math.max(0, used / max * 100)) : 0;
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-end gap-1">
        <span>{formatNumber(used)}</span><span className="text-xs text-muted-foreground">/ {formatNumber(max)}</span>
        <small className="text-xs text-muted-foreground">({Math.round(percentage)}%)</small>
      </div>
      <div className="flex-1 h-1.5 bg-border/50 rounded-full overflow-hidden" role="progressbar" aria-label={`${label}: ${formatNumber(used)} de ${formatNumber(max)}`} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(used, max)}>
        <span className={`${dark ? 'bg-ink-900' : 'bg-primary'} h-full block rounded-full transition-all duration-300`} style={{ width: `${percentage}%` }} /></div>
    </div>
  );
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
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button type="submit" form={formId} disabled={saving}>{saving ? <><span className="animate-spin h-4 w-4 border-2 border-current rounded-full border-b-transparent" aria-hidden="true" />Salvando…</> : <><Icon name="check" size={15} aria-hidden="true" />Salvar alterações</>}</Button>
        </>
      )}
    >
      <form id={formId} className="space-y-4" onSubmit={(event) => { void submit(event); }}>
        {error && <div className="text-xs text-destructive mb-2 border border-destructive/20 bg-destructive/5 px-2 py-1 rounded-md" role="alert"><Icon name="warning" size={16} /><span>{error}</span></div>}
        <div className="grid grid-cols-2 gap-4">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-ink-900">Plano</label>
            <select className="text-input border border-border rounded-lg px-3 py-2 text-sm bg-background" required value={form.plan} onChange={(event) => update('plan', event.target.value)} disabled={saving}>{!isPlan(form.plan) ? <option value={form.plan}>{form.plan}</option> : null}{plans.map((plan) => <option key={plan} value={plan}>{plan}</option>)}</select>{!isPlan(form.plan) ? <span className="text-xs text-muted-foreground">Plano atual fora dos planos válidos; escolha um plano para salvar.</span> : null}</div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-ink-900">Status</label>
            <select className="text-input border border-border rounded-lg px-3 py-2 text-sm bg-background" value={form.status} onChange={(event) => update('status', event.target.value as PlatformTenantStatus)} disabled={saving}><option value="EM DIA">EM DIA</option><option value="TRIAL">TRIAL</option><option value="ATRASADO">ATRASADO</option></select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-ink-900">MRR mensal (R$)</label>
            <input className="text-input border border-border rounded-lg px-3 py-2 text-sm bg-background" required inputMode="decimal" placeholder="0,00" value={form.mrr} onChange={(event) => update('mrr', event.target.value)} disabled={saving} />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-ink-900">Dias de trial restantes</label>
            <input className="text-input border border-border rounded-lg px-3 py-2 text-sm bg-background" type="number" required min={0} max={365} step={1} value={form.trialDays} onChange={(event) => update('trialDays', event.target.value)} disabled={saving} />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-ink-900">Máximo de usuários</label>
            <input className="text-input border border-border rounded-lg px-3 py-2 text-sm bg-background" type="number" required min={1} max={10000} step={1} value={form.maxUsers} onChange={(event) => update('maxUsers', event.target.value)} disabled={saving} />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-ink-900">Máximo de negócios</label>
            <input className="text-input border border-border rounded-lg px-3 py-2 text-sm bg-background" type="number" required min={1} max={1000000} step={1} value={form.maxDeals} onChange={(event) => update('maxDeals', event.target.value)} disabled={saving} />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-ink-900">Máximo de funis</label>
            <input className="text-input border border-border rounded-lg px-3 py-2 text-sm bg-background" type="number" required min={1} max={1000} step={1} value={form.maxFunnels} onChange={(event) => update('maxFunnels', event.target.value)} disabled={saving} />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-ink-900">Chamadas de API por dia</label>
            <input className="text-input border border-border rounded-lg px-3 py-2 text-sm bg-background" type="number" required min={1} max={100000000} step={1} value={form.maxApiCalls} onChange={(event) => update('maxApiCalls', event.target.value)} disabled={saving} />
          </div>
        </div>
      </form>
    </Sheet>
  );
}
