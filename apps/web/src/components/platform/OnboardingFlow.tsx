import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { AcceptInviteInput, InvitePreviewDto, RegistrationResultDto } from '@avantcrm/contracts';
import { BrandMark, Icon } from '../Icon';
import { ErrorState } from '../Ui';
import { ApiError, apiRequest, errorMessage } from '../../lib/api';
import { formatDate, formatNumber } from '../../lib/format';

interface OnboardingFlowProps {
  token: string | undefined;
  mode: 'company' | 'team';
}

type TokenState = 'loading' | 'ready' | 'invalid' | 'expired' | 'error';

export function OnboardingFlow({ token, mode }: OnboardingFlowProps) {
  const [preview, setPreview] = useState<InvitePreviewDto | null>(null);
  const [tokenState, setTokenState] = useState<TokenState>('loading');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!token) {
      queueMicrotask(() => setTokenState('invalid'));
      return;
    }
    const controller = new AbortController();
    queueMicrotask(() => {
      if (!controller.signal.aborted) setTokenState('loading');
    });
    apiRequest<InvitePreviewDto>(`/api/registration/${encodeURIComponent(token)}`, { signal: controller.signal })
      .then((invite) => {
        const expectedKind = mode === 'company' ? 'COMPANY' : 'INTERNAL';
        if (invite.kind !== expectedKind) {
          setTokenState('invalid');
          return;
        }
        setPreview(invite);
        setLoadError(null);
        setTokenState('ready');
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === 'AbortError') return;
        if (reason instanceof ApiError && (reason.status === 410 || reason.details?.code === 'TOKEN_EXPIRED')) setTokenState('expired');
        else if (reason instanceof ApiError && (reason.status === 404 || reason.status === 400 || reason.details?.code === 'TOKEN_INVALID')) setTokenState('invalid');
        else {
          setLoadError(errorMessage(reason));
          setTokenState('error');
        }
      });
    return () => controller.abort();
  }, [token, mode, attempt]);

  const isCompany = mode === 'company';
  return (
    <main className="onboarding-page">
      <header className="onboarding-brand"><BrandMark size={39} /><div><strong>avantCRM</strong><span>Operação comercial</span></div></header>
      <section className="onboarding-shell" aria-label={isCompany ? 'Ativação da empresa' : 'Convite para equipe'}>
        {tokenState === 'loading' && <div className="onboarding-loading" role="status"><span className="onboarding-symbol"><Icon name="lock" size={23} /></span><h1>Validando seu convite</h1><p>Aguarde enquanto conferimos os dados de acesso.</p><div className="loading-line shimmer" /></div>}
        {tokenState === 'invalid' && <TokenMessage icon="warning" title="Este convite não é válido" description="Confira se o link foi copiado por completo ou solicite um novo convite ao responsável." />}
        {tokenState === 'expired' && <TokenMessage icon="clock" title="Este convite expirou" description="Por segurança, links de ativação têm validade. Solicite um novo convite ao responsável." />}
        {tokenState === 'error' && <ErrorState message={loadError ?? 'Não foi possível validar o convite.'} onRetry={() => setAttempt((value) => value + 1)} />}
        {tokenState === 'ready' && preview && token && <OnboardingForm preview={preview} token={token} mode={mode} />}
      </section>
      <footer className="onboarding-footer"><Icon name="shield" size={14} /><span>Convite individual e protegido por validade.</span></footer>
    </main>
  );
}

function TokenMessage({ icon, title, description }: { icon: 'warning' | 'clock'; title: string; description: string }) {
  return <div className="onboarding-message" role="alert"><span className="onboarding-symbol"><Icon name={icon} size={24} /></span><h1>{title}</h1><p>{description}</p><Link className="button button-secondary" to="/login">Voltar para o login</Link></div>;
}

function OnboardingForm({ preview, token, mode }: { preview: InvitePreviewDto; token: string; mode: 'company' | 'team' }) {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const strength = useMemo(() => passwordStrength(password), [password]);
  const isCompany = mode === 'company';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password !== confirmation) {
      setError('A confirmação não coincide com a senha informada.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const body: AcceptInviteInput = { name: name.trim(), password };
      await apiRequest<RegistrationResultDto>(`/api/registration/${encodeURIComponent(token)}`, { method: 'POST', body });
      const successMessage = isCompany ? 'Empresa ativada com sucesso. Entre com seu e-mail e a senha criada.' : 'Convite aceito com sucesso. Entre com seu e-mail e a senha criada.';
      void navigate('/login', { replace: true, state: { successMessage } });
    } catch (reason) {
      if (reason instanceof ApiError && (reason.status === 410 || reason.details?.code === 'TOKEN_EXPIRED')) setError('Este convite expirou. Solicite um novo link ao responsável.');
      else setError(errorMessage(reason));
      setSubmitting(false);
    }
  }

  return (
    <div className="onboarding-content">
      <div className="onboarding-heading"><span className="onboarding-symbol"><Icon name={isCompany ? 'building' : 'users'} size={23} /></span><div><p>{isCompany ? 'Ativação da empresa' : 'Convite para entrar na equipe'}</p><h1>{isCompany ? 'Crie seu acesso ao avantCRM' : `Entre em ${preview.tenantName ?? 'sua nova equipe'}`}</h1></div></div>
      <section className="onboarding-invite-summary" aria-label="Dados liberados no convite">
        <h2>Resumo do convite</h2>
        <dl>
          {isCompany ? <>
            <div><dt>Empresa</dt><dd>{preview.companyName ?? 'Não informada'}</dd></div>
            <div><dt>Plano</dt><dd>{preview.plan ?? 'Não informado'}</dd></div>
            <div><dt>Trial</dt><dd>{preview.trialDays === null ? 'Não informado' : preview.trialDays > 0 ? `${formatNumber(preview.trialDays)} dias` : 'Sem período de trial'}</dd></div>
          </> : <>
            <div><dt>Empresa</dt><dd>{preview.tenantName ?? 'Não informada'}</dd></div>
            {preview.roleName && <div><dt>Cargo</dt><dd>{preview.roleName}</dd></div>}
            {preview.teamName && <div><dt>Equipe</dt><dd>{preview.teamName}</dd></div>}
          </>}
          <div><dt>Validade</dt><dd>{formatDate(preview.expiresAt)}</dd></div>
        </dl>
        {isCompany && (preview.maxUsers !== null || preview.maxDeals !== null || preview.maxFunnels !== null) && <p className="onboarding-quotas">Cotas: {nullableNumber(preview.maxUsers)} usuários · {nullableNumber(preview.maxFunnels)} funis · {nullableNumber(preview.maxDeals)} negócios</p>}
      </section>
      <form className="onboarding-form" onSubmit={(event) => { void submit(event); }}>
        {error && <div className="form-error" role="alert"><Icon name="warning" size={17} /><span>{error}</span></div>}
        <label className="field"><span>Seu nome completo</span><input className="text-input" required minLength={2} maxLength={120} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} disabled={submitting} /></label>
        <label className="field"><span>E-mail de acesso</span><input className="text-input" type="email" readOnly value={preview.email} autoComplete="email" aria-describedby="onboarding-email-hint" /><small className="field-hint" id="onboarding-email-hint">Este é o e-mail vinculado ao convite.</small></label>
        <label className="field"><span>Crie uma senha</span><div className="input-with-icon password-input"><Icon name="lock" size={17} /><input type={showPassword ? 'text' : 'password'} required minLength={8} maxLength={128} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} disabled={submitting} aria-describedby="password-strength" /><button className="password-toggle" type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}><Icon name={showPassword ? 'eye-off' : 'eye'} size={17} /></button></div></label>
        <div className="password-strength" id="password-strength" aria-live="polite"><div><span>Força da senha</span><strong>{strength.label}</strong></div><div className="password-strength-track" role="progressbar" aria-label="Força da senha" aria-valuemin={0} aria-valuemax={4} aria-valuenow={strength.score}>{[1, 2, 3, 4].map((step) => <span key={step} className={strength.score >= step ? `is-filled strength-${strength.score}` : ''} />)}</div><small>Use pelo menos 8 caracteres. Combine maiúsculas, minúsculas, números e símbolos.</small></div>
        <label className="field"><span>Confirme a senha</span><input className="text-input" type={showPassword ? 'text' : 'password'} required minLength={8} maxLength={128} autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} disabled={submitting} />{confirmation && confirmation !== password && <small className="onboarding-field-error">As senhas ainda não coincidem.</small>}</label>
        <button className="button button-primary onboarding-submit" type="submit" disabled={submitting}>{submitting ? <span className="button-spinner" /> : <Icon name="check" size={16} />}{submitting ? 'Criando acesso…' : isCompany ? 'Ativar empresa e criar acesso' : 'Aceitar convite e criar acesso'}</button>
      </form>
    </div>
  );
}

function nullableNumber(value: number | null) {
  return value === null ? '—' : formatNumber(value);
}

function passwordStrength(password: string) {
  if (!password) return { score: 0, label: 'Não informada' };
  const checks = [password.length >= 8, password.length >= 12, /[a-z]/.test(password) && /[A-Z]/.test(password), /\d/.test(password), /[^A-Za-z0-9]/.test(password)];
  const score = Math.min(4, checks.filter(Boolean).length);
  const labels = ['Muito fraca', 'Fraca', 'Razoável', 'Boa', 'Forte'];
  return { score, label: labels[score] ?? 'Muito fraca' };
}
