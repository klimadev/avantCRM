import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { plans, type CreateInviteInput, type InviteDto, type Plan } from '@avantcrm/contracts';
import { Icon } from '../Icon';
import { EmptyState, ErrorState, LoadingSkeleton } from '../Ui';
import { Sheet } from '../Sheet';
import { DataTable, type DataTableColumn, type DataTableRowAction, type SortDirection } from '../DataTable';
import { apiRequest, errorMessage } from '../../lib/api';
import { formatDate, formatNumber } from '../../lib/format';
import { Button } from '@/components/ui/button';

export function InvitesTab() {
  const [invites, setInvites] = useState<InviteDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [sortColumn, setSortColumn] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<SortDirection>(null);
  const [creating, setCreating] = useState(false);
  const [createdInvite, setCreatedInvite] = useState<InviteDto | null>(null);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<InviteDto[]>('/api/platform/invites', { signal: controller.signal })
      .then((items) => { setInvites(items.filter((invite) => invite.kind === 'COMPANY')); setError(null); })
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
  const sortedInvites = useMemo(() => {
    if (!sortDirection || !sortColumn) return invites;
    return [...invites].sort((a, b) => {
      let cmp = 0;
      if (sortColumn === 'expiresAt') cmp = a.expiresAt.localeCompare(b.expiresAt);
      else if (sortColumn === 'status') cmp = a.status.localeCompare(b.status);
      return sortDirection === 'asc' ? cmp : -cmp;
    });
  }, [invites, sortColumn, sortDirection]);

  const handleSort = (column: string, direction: SortDirection) => {
    setSortColumn(column);
    setSortDirection(direction);
  };

  async function createInvite(input: CreateInviteInput) {
    const invite = await apiRequest<InviteDto>('/api/platform/invites', { method: 'POST', body: input });
    setInvites((items) => [invite, ...items]);
    setCreatedInvite(invite);
    setCreating(false);
  }

  async function copyInvite(invite: InviteDto) {
    setCopyError(null);
    try {
      if (!navigator.clipboard) throw new Error('A cópia automática não está disponível neste navegador. Selecione e copie o link manualmente.');
      await navigator.clipboard.writeText(registrationUrl(invite.token));
      setCopiedToken(invite.token);
    } catch (reason) {
      setCopyError(errorMessage(reason));
    }
  }

  if (loading && invites.length === 0) return <LoadingSkeleton variant="table" />;
  if (error && invites.length === 0) return <ErrorState message={error} onRetry={reload} />;

  const inviteRowActions: DataTableRowAction<InviteDto>[] = [
    { key: 'copy', label: 'Copiar link', icon: 'copy', variant: 'secondary' },
  ];

  const invitesColumns: DataTableColumn<InviteDto>[] = [
    { key: 'email', header: 'Link / e-mail', sticky: true, render: (_, invite) => (<div className="flex flex-col gap-1"><code className="text-xs font-mono text-muted-foreground break-all">{import.meta.env.BASE_URL}registro/{invite.token}</code><span className="text-sm text-ink-900">{invite.email}</span></div>) },
    { key: 'plan', header: 'Plano', render: (_, invite) => invite.plan ?? '—' },
    { key: 'trial', header: 'Trial', render: (_, invite) => invite.trialDays === null ? '—' : invite.trialDays > 0 ? `${formatNumber(invite.trialDays)} dias` : 'Cobrança imediata' },
    { key: 'quota', header: 'Cotas', render: (_, invite) => <span className="text-sm text-muted-foreground">{nullableNumber(invite.maxUsers)} usuários<br />{nullableNumber(invite.maxFunnels)} funis · {nullableNumber(invite.maxDeals)} negócios</span> },
    { key: 'expiresAt', header: 'Expira em', sortable: true, render: (_, invite) => formatDate(invite.expiresAt) },
    { key: 'status', header: 'Status', align: 'center', render: (_, invite) => <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${inviteStatusVariant(invite.status)}`}><span className="h-1.5 w-1.5 rounded-full" aria-hidden="true" />{invite.status}</span> },
  ];

  return (
    <div className="space-y-5">
      <section className="border border-border rounded-xl bg-card p-4 flex flex-col gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ink-950">Convites de novas empresas</h2>
          <p className="text-sm text-muted-foreground">Gere links de ativação com plano, cotas e trial definidos pela Avant.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" type="button" onClick={reload} disabled={loading}><Icon name="refresh" size={14} />Atualizar</Button>
          <Button type="button" onClick={() => { setCreating(true); setCreatedInvite(null); setCopyError(null); }}><Icon name="plus" size={15} />Gerar convite</Button>
        </div>
      </section>
      {error && <div className="text-xs text-destructive mb-2 border border-destructive/20 bg-destructive/5 px-2 py-1 rounded-md" role="alert">{error}</div>}
      {copyError && <div className="text-xs text-destructive mb-2 border border-destructive/20 bg-destructive/5 px-2 py-1 rounded-md" role="alert"><span>{copyError}</span><button type="button" onClick={() => setCopyError(null)} className="text-xs underline underline-offset-4">Dispensar</button></div>}
      {createdInvite && (
        <section className="flex items-center gap-3 px-3 py-2 border border-success/20 bg-success/5 rounded-lg" aria-live="polite">
          <span className="h-6 w-6 rounded bg-success/10 text-success-foreground flex items-center justify-center"><Icon name="check" size={20} /></span>
          <div>
            <strong className="text-ink-900">Convite criado para {createdInvite.email}</strong>
            <p className="text-sm text-muted-foreground">Envie este link para o responsável concluir a ativação.</p>
            <div className="flex items-center gap-2 mt-2">
              <input className="text-input border border-border rounded-lg px-3 py-2 text-sm w-64 bg-background" readOnly value={registrationUrl(createdInvite.token)} aria-label="Link de registro gerado" onFocus={(event) => event.target.select()} />
              <Button type="button" onClick={() => { void copyInvite(createdInvite); }}><Icon name={copiedToken === createdInvite.token ? 'check' : 'copy'} size={15} />{copiedToken === createdInvite.token ? 'Link copiado' : 'Copiar link'}</Button>
            </div>
          </div>
        </section>
      )}
      <section className="border border-border rounded-xl bg-card p-4" aria-labelledby="platform-invites-title">
        <header className="flex items-center justify-between mb-3 pb-2 border-b border-border">
          <div>
            <h2 id="platform-invites-title" className="text-lg font-semibold text-ink-950">Convites & planos</h2>
            <p className="text-sm text-muted-foreground">Links de registro e seus limites contratados</p>
          </div>
          <span className="text-sm font-medium text-ink-900">{formatNumber(invites.length)} convites</span>
        </header>
        {invites.length === 0 ? <EmptyState title="Nenhum convite criado" description="Gere um convite para uma nova empresa e compartilhe o link de ativação." action={<Button type="button" onClick={() => setCreating(true)}><Icon name="plus" size={15} />Gerar primeiro convite</Button>} /> : (
          <DataTable<InviteDto>
            columns={invitesColumns}
            rows={sortedInvites}
            getRowId={(invite) => invite.id}
            caption="Convites de empresas: links de registro e limites contratados"
            ariaLabel="Convites de empresas"
            variant="operational"
            stickyHeader
            stickyFirstColumn
            {...(sortColumn ? { sortColumn } : {})}
            sortDirection={sortDirection}
            onSort={handleSort}
            rowActions={inviteRowActions}
            onRowAction={(_key, invite) => { void copyInvite(invite); }}
          />
        )}
      </section>
      {creating && <InviteModal onClose={() => setCreating(false)} onCreate={createInvite} />}
    </div>
  );
}

function registrationUrl(token: string) {
  return `${window.location.origin}${import.meta.env.BASE_URL}registro/${encodeURIComponent(token)}`;
}

function nullableNumber(value: number | null) {
  return value === null ? '—' : formatNumber(value);
}

function inviteStatusVariant(status: string): string {
  switch (status.toLowerCase()) {
    case 'ativa': return 'bg-green-100 text-green-900 border border-green-200/50';
    case 'expirada': return 'bg-red-100 text-red-900 border border-red-200/50';
    case 'pendente': return 'bg-amber-100 text-amber-900 border border-amber-200/50';
    default: return 'bg-muted text-muted-foreground border border-border/30';
  }
}

interface InviteForm {
  companyName: string;
  documentType: 'CNPJ' | 'CPF';
  document: string;
  email: string;
  plan: Plan | '';
  maxUsers: string;
  maxDeals: string;
  maxFunnels: string;
  trialDays: string;
}

const initialInviteForm: InviteForm = { companyName: '', documentType: 'CNPJ', document: '', email: '', plan: '', maxUsers: '', maxDeals: '', maxFunnels: '', trialDays: '14' };

function InviteModal({ onClose, onCreate }: { onClose: () => void; onCreate: (input: CreateInviteInput) => Promise<void> }) {
  const [form, setForm] = useState<InviteForm>(initialInviteForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const formId = useId();

  function update(key: keyof InviteForm, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const plan = form.plan;
      const payload: CreateInviteInput = {
        kind: 'COMPANY',
        companyName: form.companyName.trim(),
        document: { type: form.documentType, value: form.document.trim() },
        ...(plan ? { plan } : {}),
        maxUsers: Number(form.maxUsers),
        maxDeals: Number(form.maxDeals),
        maxFunnels: Number(form.maxFunnels),
        trialDays: Number(form.trialDays),
      };
      if (form.email.trim()) {
        payload.email = form.email.trim();
      }
      await onCreate(payload);
    } catch (reason) {
      setError(errorMessage(reason));
      setSaving(false);
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title="Gerar convite de empresa"
      subtitle="O responsável usará o link gerado para criar o primeiro acesso da empresa."
      width="lg"
      dismissDisabled={saving}
      footer={(
        <>
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button type="submit" form={formId} disabled={saving}>{saving ? <><span className="animate-spin h-4 w-4 border-2 border-current rounded-full border-b-transparent" aria-hidden="true" />Gerando…</> : <><Icon name="plus" size={15} aria-hidden="true" />Gerar link de registro</>}</Button>
        </>
      )}
    >
      <form id={formId} className="space-y-4" onSubmit={(event) => { void submit(event); }}>
        {error && <div className="text-xs text-destructive mb-2 border border-destructive/20 bg-destructive/5 px-2 py-1 rounded-md" role="alert"><Icon name="warning" size={16} /><span>{error}</span></div>}
        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-ink-900">Empresa</label>
          <input className="text-input border border-border rounded-lg px-3 py-2 text-sm w-full bg-background" required minLength={2} maxLength={160} autoComplete="organization" value={form.companyName} onChange={(event) => update('companyName', event.target.value)} disabled={saving} />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-ink-900">Tipo de documento</label>
            <select className="text-input border border-border rounded-lg px-3 py-2 text-sm bg-background" value={form.documentType} onChange={(event) => update('documentType', event.target.value)} disabled={saving}>
              <option value="CNPJ">CNPJ</option>
              <option value="CPF">CPF</option>
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-ink-900">{form.documentType}</label>
            <input className="text-input border border-border rounded-lg px-3 py-2 text-sm bg-background" required minLength={form.documentType === 'CNPJ' ? 14 : 11} maxLength={form.documentType === 'CNPJ' ? 18 : 14} inputMode="numeric" placeholder={form.documentType === 'CNPJ' ? '00.000.000/0000-00' : '000.000.000-00'} value={form.document} onChange={(event) => update('document', event.target.value.replace(/\D/g, ''))} disabled={saving} />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-ink-900">E-mail do responsável           <span className="text-[9px] text-ink-400 font-medium ml-1">(opcional)</span></label>
          <input className="text-input border border-border rounded-lg px-3 py-2 text-sm w-full bg-background" type="email" maxLength={254} autoComplete="email" value={form.email} onChange={(event) => update('email', event.target.value)} disabled={saving} placeholder="Deixe em branco para link genérico" />
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-ink-900">Plano</label>
          <select className="text-input border border-border rounded-lg px-3 py-2 text-sm bg-background" required value={form.plan} onChange={(event) => update('plan', event.target.value)} disabled={saving}><option value="" disabled>Selecione um plano</option>{plans.map((plan) => <option key={plan} value={plan}>{plan}</option>)}</select>
        </div>
        <InviteNumber label="Dias de trial" value={form.trialDays} min={0} max={365} onChange={(value) => update('trialDays', value)} disabled={saving} />
        <InviteNumber label="Máximo de usuários" value={form.maxUsers} min={1} max={10000} onChange={(value) => update('maxUsers', value)} disabled={saving} />
        <InviteNumber label="Máximo de negócios" value={form.maxDeals} min={1} max={1000000} onChange={(value) => update('maxDeals', value)} disabled={saving} />
        <InviteNumber label="Máximo de funis" value={form.maxFunnels} min={1} max={1000} onChange={(value) => update('maxFunnels', value)} disabled={saving} />
      </form>
    </Sheet>
  );
}

function InviteNumber({ label, value, min, max, onChange, disabled }: { label: string; value: string; min: number; max: number; onChange: (value: string) => void; disabled: boolean }) {
  return <div className="flex items-center gap-2"><label className="text-xs font-medium text-ink-900">{label}</label><input className="text-input border border-border rounded-lg px-3 py-2 text-sm w-20 bg-background" type="number" required min={min} max={max} step={1} value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled} /></div>;
}
