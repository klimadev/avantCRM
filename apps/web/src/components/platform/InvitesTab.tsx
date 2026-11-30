import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { CreateInviteInput, InviteDto } from '@avantcrm/contracts';
import { Icon } from '../Icon';
import { EmptyState, ErrorState, LoadingSkeleton, Modal } from '../Ui';
import { apiRequest, errorMessage } from '../../lib/api';
import { formatDate, formatNumber } from '../../lib/format';

export function InvitesTab() {
  const [invites, setInvites] = useState<InviteDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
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
          <div className="platform-table-wrap"><table className="platform-table platform-invites-table"><thead><tr><th>Link / e-mail</th><th>Plano</th><th>Trial</th><th>Cotas</th><th>Expira em</th><th>Status</th><th className="is-numeric">Ação</th></tr></thead><tbody>{invites.map((invite) => (
            <tr key={invite.id}>
              <td><div className="platform-invite-link"><code>{import.meta.env.BASE_URL}registro/{invite.token}</code><span>{invite.email}</span></div></td>
              <td>{invite.plan ?? '—'}</td>
              <td>{invite.trialDays === null ? '—' : invite.trialDays > 0 ? `${formatNumber(invite.trialDays)} dias` : 'Cobrança imediata'}</td>
              <td><span className="platform-quota-summary">{nullableNumber(invite.maxUsers)} usuários<br />{nullableNumber(invite.maxFunnels)} funis · {nullableNumber(invite.maxDeals)} negócios</span></td>
              <td>{formatDate(invite.expiresAt)}</td>
              <td><span className={`platform-status invite-${invite.status.toLowerCase()}`}><i />{invite.status}</span></td>
              <td className="is-numeric"><button className="button button-secondary button-compact" type="button" onClick={() => { void copyInvite(invite); }} aria-label={`Copiar link de registro para ${invite.email}`}><Icon name={copiedToken === invite.token ? 'check' : 'copy'} size={13} />{copiedToken === invite.token ? 'Copiado' : 'Copiar'}</button></td>
            </tr>
          ))}</tbody></table></div>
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
  cnpj: string;
  email: string;
  plan: string;
  maxUsers: string;
  maxDeals: string;
  maxFunnels: string;
  trialDays: string;
}

const initialInviteForm: InviteForm = { companyName: '', cnpj: '', email: '', plan: '', maxUsers: '', maxDeals: '', maxFunnels: '', trialDays: '14' };

function InviteModal({ onClose, onCreate }: { onClose: () => void; onCreate: (input: CreateInviteInput) => Promise<void> }) {
  const [form, setForm] = useState<InviteForm>(initialInviteForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function update(key: keyof InviteForm, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onCreate({ kind: 'COMPANY', companyName: form.companyName.trim(), cnpj: form.cnpj.trim(), email: form.email.trim(), plan: form.plan.trim(), maxUsers: Number(form.maxUsers), maxDeals: Number(form.maxDeals), maxFunnels: Number(form.maxFunnels), trialDays: Number(form.trialDays) });
    } catch (reason) {
      setError(errorMessage(reason));
      setSaving(false);
    }
  }

  return (
    <Modal title="Gerar convite de empresa" onClose={onClose} dismissDisabled={saving}>
      <form className="platform-form" onSubmit={(event) => { void submit(event); }}>
        <p className="modal-intro">O responsável usará o link gerado para criar o primeiro acesso da empresa.</p>
        {error && <div className="form-error" role="alert"><Icon name="warning" size={16} /><span>{error}</span></div>}
        <label className="field"><span>Empresa</span><input className="text-input" required minLength={2} maxLength={160} autoComplete="organization" value={form.companyName} onChange={(event) => update('companyName', event.target.value)} disabled={saving} /></label>
        <div className="platform-form-grid">
          <label className="field"><span>CNPJ</span><input className="text-input" required minLength={11} maxLength={18} inputMode="numeric" value={form.cnpj} onChange={(event) => update('cnpj', event.target.value)} disabled={saving} /></label>
          <label className="field"><span>E-mail do responsável</span><input className="text-input" type="email" required maxLength={254} autoComplete="email" value={form.email} onChange={(event) => update('email', event.target.value)} disabled={saving} /></label>
          <label className="field"><span>Plano</span><input className="text-input" required minLength={2} maxLength={40} value={form.plan} onChange={(event) => update('plan', event.target.value)} disabled={saving} /></label>
          <InviteNumber label="Dias de trial" value={form.trialDays} min={0} max={365} onChange={(value) => update('trialDays', value)} disabled={saving} />
          <InviteNumber label="Máximo de usuários" value={form.maxUsers} min={1} max={10000} onChange={(value) => update('maxUsers', value)} disabled={saving} />
          <InviteNumber label="Máximo de negócios" value={form.maxDeals} min={1} max={1000000} onChange={(value) => update('maxDeals', value)} disabled={saving} />
          <InviteNumber label="Máximo de funis" value={form.maxFunnels} min={1} max={1000} onChange={(value) => update('maxFunnels', value)} disabled={saving} />
        </div>
        <div className="modal-actions"><button className="button button-secondary" type="button" onClick={onClose} disabled={saving}>Cancelar</button><button className="button button-primary" type="submit" disabled={saving}>{saving ? <span className="button-spinner" /> : <Icon name="plus" size={15} />}{saving ? 'Gerando…' : 'Gerar link de registro'}</button></div>
      </form>
    </Modal>
  );
}

function InviteNumber({ label, value, min, max, onChange, disabled }: { label: string; value: string; min: number; max: number; onChange: (value: string) => void; disabled: boolean }) {
  return <label className="field"><span>{label}</span><input className="text-input" type="number" required min={min} max={max} step={1} value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled} /></label>;
}
