import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { plans, type CreateInviteInput, type InviteDto, type Plan } from '@avantcrm/contracts';
import { Icon } from '../Icon';
import { EmptyState, ErrorState, LoadingSkeleton } from '../Ui';
import { Sheet } from '../Sheet';
import { DataTable, type DataTableColumn, type DataTableRowAction, type SortDirection } from '../DataTable';
import { apiRequest, errorMessage } from '../../lib/api';
import { formatDate, formatNumber } from '../../lib/format';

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
    { key: 'email', header: 'Link / e-mail', sticky: true, render: (_, invite) => (<div className="platform-invite-link"><code>{import.meta.env.BASE_URL}registro/{invite.token}</code><span>{invite.email}</span></div>) },
    { key: 'plan', header: 'Plano', render: (_, invite) => invite.plan ?? '—' },
    { key: 'trial', header: 'Trial', render: (_, invite) => invite.trialDays === null ? '—' : invite.trialDays > 0 ? `${formatNumber(invite.trialDays)} dias` : 'Cobrança imediata' },
    { key: 'quota', header: 'Cotas', render: (_, invite) => <span className="platform-quota-summary">{nullableNumber(invite.maxUsers)} usuários<br />{nullableNumber(invite.maxFunnels)} funis · {nullableNumber(invite.maxDeals)} negócios</span> },
    { key: 'expiresAt', header: 'Expira em', sortable: true, render: (_, invite) => formatDate(invite.expiresAt) },
    { key: 'status', header: 'Status', align: 'center', render: (_, invite) => <span className={`platform-status invite-${invite.status.toLowerCase()}`}><i />{invite.status}</span> },
  ];

  return (
    <div className="platform-stack">
      <section className="platform-card platform-invite-intro">
        <div><h2>Convites de novas empresas</h2><p>Gere links de ativação com plano, cotas e trial definidos pela Avant.</p></div>
        <div className="platform-toolbar-actions"><button className="button button-secondary button-compact" type="button" onClick={reload} disabled={loading}><Icon name="refresh" size={14} />Atualizar</button><button className="button button-primary" type="button" onClick={() => { setCreating(true); setCreatedInvite(null); setCopyError(null); }}><Icon name="plus" size={15} />Gerar convite</button></div>
      </section>
      {error && <div className="inline-error" role="alert">{error}</div>}
      {copyError && <div className="inline-error" role="alert"><span>{copyError}</span><button type="button" onClick={() => setCopyError(null)}>Dispensar</button></div>}
      {createdInvite && (
        <section className="platform-created-invite" aria-live="polite">
          <span className="platform-created-icon"><Icon name="check" size={20} /></span>
          <div><strong>Convite criado para {createdInvite.email}</strong><p>Envie este link para o responsável concluir a ativação.</p><div className="platform-copy-field"><input className="text-input" readOnly value={registrationUrl(createdInvite.token)} aria-label="Link de registro gerado" onFocus={(event) => event.target.select()} /><button className="button button-primary" type="button" onClick={() => { void copyInvite(createdInvite); }}><Icon name={copiedToken === createdInvite.token ? 'check' : 'copy'} size={15} />{copiedToken === createdInvite.token ? 'Link copiado' : 'Copiar link'}</button></div></div>
        </section>
      )}
      <section className="platform-card platform-table-card" aria-labelledby="platform-invites-title">
        <header className="platform-card-header"><div><h2 id="platform-invites-title">Convites & planos</h2><p>Links de registro e seus limites contratados</p></div><span className="platform-count">{formatNumber(invites.length)} convites</span></header>
        {invites.length === 0 ? <EmptyState title="Nenhum convite criado" description="Gere um convite para uma nova empresa e compartilhe o link de ativação." action={<button className="button button-primary" type="button" onClick={() => setCreating(true)}><Icon name="plus" size={15} />Gerar primeiro convite</button>} /> : (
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
          <button type="button" className="button button-secondary" onClick={onClose} disabled={saving}>Cancelar</button>
          <button type="submit" form={formId} className="button button-primary" disabled={saving}>{saving ? <><span className="button-spinner" aria-hidden="true" />Gerando…</> : <><Icon name="plus" size={15} aria-hidden="true" />Gerar link de registro</>}</button>
        </>
      )}
    >
      <form id={formId} className="platform-form" onSubmit={(event) => { void submit(event); }}>
        {error && <div className="form-error" role="alert"><Icon name="warning" size={16} /><span>{error}</span></div>}
        <label className="field"><span>Empresa</span><input className="text-input" required minLength={2} maxLength={160} autoComplete="organization" value={form.companyName} onChange={(event) => update('companyName', event.target.value)} disabled={saving} /></label>
        <div className="platform-form-grid">
          <div className="field-row">
            <label className="field field-half"><span>Tipo de documento</span>
              <select className="text-input" value={form.documentType} onChange={(event) => update('documentType', event.target.value)} disabled={saving}>
                <option value="CNPJ">CNPJ</option>
                <option value="CPF">CPF</option>
              </select>
            </label>
            <label className="field field-half"><span>{form.documentType}</span>
              <input
                className="text-input"
                required
                minLength={form.documentType === 'CNPJ' ? 14 : 11}
                maxLength={form.documentType === 'CNPJ' ? 18 : 14}
                inputMode="numeric"
                placeholder={form.documentType === 'CNPJ' ? '00.000.000/0000-00' : '000.000.000-00'}
                value={form.document}
                onChange={(event) => update('document', event.target.value.replace(/\D/g, ''))}
                disabled={saving}
              />
            </label>
          </div>
          <label className="field"><span>E-mail do responsável <span className="optional-badge">(opcional)</span></span><input className="text-input" type="email" maxLength={254} autoComplete="email" value={form.email} onChange={(event) => update('email', event.target.value)} disabled={saving} placeholder="Deixe em branco para link genérico" /></label>
          <label className="field"><span>Plano</span><select className="text-input" required value={form.plan} onChange={(event) => update('plan', event.target.value)} disabled={saving}><option value="" disabled>Selecione um plano</option>{plans.map((plan) => <option key={plan} value={plan}>{plan}</option>)}</select></label>
          <InviteNumber label="Dias de trial" value={form.trialDays} min={0} max={365} onChange={(value) => update('trialDays', value)} disabled={saving} />
          <InviteNumber label="Máximo de usuários" value={form.maxUsers} min={1} max={10000} onChange={(value) => update('maxUsers', value)} disabled={saving} />
          <InviteNumber label="Máximo de negócios" value={form.maxDeals} min={1} max={1000000} onChange={(value) => update('maxDeals', value)} disabled={saving} />
          <InviteNumber label="Máximo de funis" value={form.maxFunnels} min={1} max={1000} onChange={(value) => update('maxFunnels', value)} disabled={saving} />
        </div>
      </form>
    </Sheet>
  );
}

function InviteNumber({ label, value, min, max, onChange, disabled }: { label: string; value: string; min: number; max: number; onChange: (value: string) => void; disabled: boolean }) {
  return <label className="field"><span>{label}</span><input className="text-input" type="number" required min={min} max={max} step={1} value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled} /></label>;
}
