import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { AcceptInviteInput, AcceptInviteRequestInput, AcceptInviteResultDto, InvitePreviewDto, InviteValidationDto, RegistrationResultDto } from '@avantcrm/contracts';
import { BrandMark, Icon } from '../Icon';
import { ErrorState, LoadingSkeleton } from '../Ui';
import { ApiError, apiRequest, errorMessage } from '../../lib/api';
import { formatDate, formatNumber } from '../../lib/format';
import { useAuth } from '../../auth/auth-context';

interface OnboardingFlowProps {
  token: string | undefined;
  mode: 'company' | 'team';
}

type TokenState = 'loading' | 'ready' | 'invalid' | 'expired' | 'error';
type OnboardingPreview = InvitePreviewDto | InviteValidationDto;

export function OnboardingFlow({ token, mode }: OnboardingFlowProps) {
  const [preview, setPreview] = useState<OnboardingPreview | null>(null);
  const [tokenState, setTokenState] = useState<TokenState>('loading');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const isCompany = mode === 'company';

  useEffect(() => {
    const controller = new AbortController();
    if (!token) {
      queueMicrotask(() => {
        if (!controller.signal.aborted) setTokenState('invalid');
      });
      return () => controller.abort();
    }
    queueMicrotask(() => {
      if (!controller.signal.aborted) setTokenState('loading');
    });
    const path = isCompany
      ? `/api/registration/${encodeURIComponent(token)}`
      : `/api/invites/validate?token=${encodeURIComponent(token)}`;
    apiRequest<OnboardingPreview>(path, { signal: controller.signal })
      .then((invite) => {
        if (controller.signal.aborted) return;
        if (isCompany && (!('kind' in invite) || invite.kind !== 'COMPANY')) {
          setTokenState('invalid');
          return;
        }
        setPreview(invite);
        setLoadError(null);
        setTokenState('ready');
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted || (reason instanceof DOMException && reason.name === 'AbortError')) return;
        if (reason instanceof ApiError && (reason.status === 410 || reason.details?.code === 'TOKEN_EXPIRED')) setTokenState('expired');
        else if (reason instanceof ApiError && (reason.status === 404 || reason.status === 400 || reason.details?.code === 'TOKEN_INVALID')) setTokenState('invalid');
        else {
          setLoadError(errorMessage(reason));
          setTokenState('error');
        }
      });
    return () => controller.abort();
  }, [token, isCompany, attempt]);

  return (
    <main className="onboarding-page">
      <header className="onboarding-brand"><BrandMark size={39} /><div><strong>avantCRM</strong><span>Operação comercial</span></div></header>
      <section className="onboarding-shell" aria-label={isCompany ? 'Ativação da empresa' : 'Convite para equipe'}>
        {tokenState === 'loading' && (isCompany ? <div className="onboarding-loading" role="status"><span className="onboarding-symbol"><Icon name="lock" size={23} /></span><h1>Validando seu convite</h1><p>Aguarde enquanto conferimos os dados de acesso.</p><div className="loading-line shimmer" /></div> : <div className="onboarding-loading"><h1>Validando seu convite</h1><p>Aguarde enquanto conferimos os dados de acesso.</p><LoadingSkeleton /></div>)}
        {tokenState === 'invalid' && <TokenMessage icon="warning" title="Este convite não é válido" description="Confira se o link foi copiado por completo ou solicite um novo convite ao responsável." />}
        {tokenState === 'expired' && <TokenMessage icon="clock" title={isCompany ? 'Este convite expirou' : 'Este convite expirou ou já foi usado'} description={isCompany ? 'Por segurança, links de ativação têm validade. Solicite um novo convite ao responsável.' : 'Por segurança, cada link tem validade e uso único. Solicite um novo convite ao responsável.'} />}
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

function OnboardingForm({ preview, token, mode }: { preview: OnboardingPreview; token: string; mode: 'company' | 'team' }) {
  const navigate = useNavigate();
  const { retry } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [attemptedSubmit, setAttemptedSubmit] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submittingRef = useRef(false);
  const submitController = useRef<AbortController | null>(null);
  const strength = useMemo(() => passwordStrength(password), [password]);
  const isCompany = mode === 'company';
  const organizationName = 'kind' in preview ? preview.tenantName : preview.organizationName;
  const trimmedName = name.trim();
  const trimmedEmail = email.trim().toLowerCase();
  const hasPredefinedEmail = !!preview.email;
  const nameInvalid = !isCompany && trimmedName.length > 0 && trimmedName.length < 2;
  const emailInvalid = isCompany && !hasPredefinedEmail && (trimmedEmail.length === 0 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail));
  const passwordInvalid = !isCompany && (password.length < 8 || password.length > 128);
  const confirmationInvalid = !isCompany && (confirmation.length < 8 || confirmation.length > 128 || confirmation !== password);
  const showNameError = nameInvalid && (attemptedSubmit || name.length > 0);
  const showEmailError = emailInvalid && (attemptedSubmit || email.length > 0);
  const showPasswordError = passwordInvalid && (attemptedSubmit || password.length > 0);
  const showConfirmationError = confirmationInvalid && (attemptedSubmit || confirmation.length > 0);

  useEffect(() => () => submitController.current?.abort(), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current) return;
    if (!isCompany) {
      setAttemptedSubmit(true);
      if (nameInvalid || passwordInvalid || confirmationInvalid) return;
    } else {
      setAttemptedSubmit(true);
      if (emailInvalid || password !== confirmation) {
        if (emailInvalid) return;
        setError('A confirmação não coincide com a senha informada.');
        return;
      }
    }
    submittingRef.current = true;
    setSubmitting(true);
    setError(null);
    const controller = new AbortController();
    submitController.current = controller;
    try {
      if (isCompany) {
        const body: AcceptInviteInput = { name: trimmedName, password };
        if (!hasPredefinedEmail) {
          body.email = trimmedEmail;
        }
        await apiRequest<RegistrationResultDto>(`/api/registration/${encodeURIComponent(token)}`, { method: 'POST', body, signal: controller.signal });
        void navigate('/login', { replace: true, state: { successMessage: 'Empresa ativada com sucesso. Entre com seu e-mail e a senha criada.' } });
      } else {
        const body: AcceptInviteRequestInput = {
          token,
          password,
          confirmPassword: confirmation,
          ...(trimmedName ? { name: trimmedName } : {}),
        };
        await apiRequest<AcceptInviteResultDto>('/api/invites/accept', { method: 'POST', body, signal: controller.signal });
        retry();
        void navigate('/dashboard', { replace: true, state: { successMessage: `Bem-vindo à equipe ${organizationName ?? 'avantCRM'}. Seu acesso foi criado com sucesso.` } });
      }
    } catch (reason) {
      if (controller.signal.aborted || (reason instanceof DOMException && reason.name === 'AbortError')) return;
      if (reason instanceof ApiError && (reason.status === 410 || reason.details?.code === 'TOKEN_EXPIRED')) {
        setError(isCompany ? 'Este convite expirou. Solicite um novo link ao responsável.' : 'Este convite expirou ou já foi usado. Solicite um novo link ao responsável.');
      } else if (!isCompany && reason instanceof ApiError && (reason.status === 404 || reason.details?.code === 'TOKEN_INVALID')) {
        setError('Este convite não é válido. Confira o link ou solicite um novo convite ao responsável.');
      } else setError(errorMessage(reason));
      submittingRef.current = false;
      setSubmitting(false);
    } finally {
      if (submitController.current === controller) submitController.current = null;
    }
  }

  let emailField: React.ReactNode;
  if (isCompany && !hasPredefinedEmail) {
    emailField = (
      <label className="field">
        <span>E-mail de acesso <em>(obrigatório)</em></span>
        <input className="text-input" type="email" required minLength={5} maxLength={254} autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} disabled={submitting} aria-invalid={showEmailError} aria-describedby={showEmailError ? 'onboarding-email-error' : 'onboarding-email-hint'} />
        {showEmailError && <small className="onboarding-field-error" id="onboarding-email-error" role="alert">Informe um e-mail válido.</small>}
        <small className="field-hint" id="onboarding-email-hint">Este convite não tem e-mail pré-definido.</small>
      </label>
    );
  } else {
    emailField = (
      <label className="field"><span>E-mail de acesso</span><input className="text-input" type="email" readOnly disabled={submitting} value={preview.email ?? ''} autoComplete="email" aria-describedby="onboarding-email-hint" /><small className="field-hint" id="onboarding-email-hint">{hasPredefinedEmail ? 'Este é o e-mail vinculado ao convite.' : 'E-mail não vinculado ao convite.'}</small></label>
    );
  }

  return (
    <div className="onboarding-content">
      <div className="onboarding-heading"><span className="onboarding-symbol"><Icon name={isCompany ? 'building' : 'users'} size={23} /></span><div><p>{isCompany ? 'Ativação da empresa' : 'Convite para entrar na equipe'}</p><h1>{isCompany ? 'Crie seu acesso ao avantCRM' : `Você foi convidado para integrar a equipe ${organizationName ?? 'sua empresa'} como ${preview.roleName ?? 'membro'}. Defina sua senha de acesso para começar.`}</h1></div></div>
      <section className="onboarding-invite-summary" aria-label="Dados liberados no convite">
        <h2>Resumo do convite</h2>
        <dl>
          {isCompany && 'kind' in preview ? <>
            <div><dt>Empresa</dt><dd>{preview.companyName ?? 'Não informada'}</dd></div>
            <div><dt>Plano</dt><dd>{preview.plan ?? 'Não informado'}</dd></div>
            <div><dt>Trial</dt><dd>{preview.trialDays === null ? 'Não informado' : preview.trialDays > 0 ? `${formatNumber(preview.trialDays)} dias` : 'Sem período de trial'}</dd></div>
          </> : <>
            <div><dt>Empresa</dt><dd>{organizationName ?? 'Não informada'}</dd></div>
            <div><dt>Cargo</dt><dd>{preview.roleName ?? 'Não informado'}</dd></div>
            {'kind' in preview && preview.teamName && <div><dt>Equipe</dt><dd>{preview.teamName}</dd></div>}
          </>}
          {'kind' in preview && <div><dt>Validade</dt><dd>{formatDate(preview.expiresAt)}</dd></div>}
        </dl>
        {isCompany && 'kind' in preview && (preview.maxUsers !== null || preview.maxDeals !== null || preview.maxFunnels !== null) && <p className="onboarding-quotas">Cotas: {nullableNumber(preview.maxUsers)} usuários · {nullableNumber(preview.maxFunnels)} funis · {nullableNumber(preview.maxDeals)} negócios</p>}
      </section>
      <form className="onboarding-form" noValidate={!isCompany} onSubmit={(event) => { void submit(event); }}>
        {error && <div className="form-error" role="alert"><Icon name="warning" size={17} /><span>{error}</span></div>}
        <label className="field"><span>Seu nome completo{!isCompany && ' (opcional)'}</span><input className="text-input" required={isCompany} minLength={2} maxLength={120} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} disabled={submitting} aria-invalid={showNameError} aria-describedby={showNameError ? 'onboarding-name-error' : undefined} />{showNameError && <small className="onboarding-field-error" id="onboarding-name-error" role="alert">Informe pelo menos 2 caracteres ou deixe o nome em branco.</small>}</label>
        {emailField}
        <label className="field"><span>Crie uma senha</span><div className="input-with-icon password-input"><Icon name="lock" size={17} /><input type={showPassword ? 'text' : 'password'} required minLength={8} maxLength={128} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} disabled={submitting} aria-invalid={showPasswordError} aria-describedby={`password-strength${showPasswordError ? ' onboarding-password-error' : ''}`} /><button className="password-toggle" type="button" onClick={() => setShowPassword((value) => !value)} disabled={submitting} aria-pressed={showPassword} aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}><Icon name={showPassword ? 'eye-off' : 'eye'} size={17} /></button></div>{showPasswordError && <small className="onboarding-field-error" id="onboarding-password-error" role="alert">A senha deve ter entre 8 e 128 caracteres.</small>}</label>
        <div className="password-strength" id="password-strength" aria-live="polite"><div><span>Força da senha</span><strong>{strength.label}</strong></div><div className="password-strength-track" role="progressbar" aria-label="Força da senha" aria-valuemin={0} aria-valuemax={4} aria-valuenow={strength.score} aria-valuetext={strength.label}>{[1, 2, 3, 4].map((step) => <span key={step} className={strength.score >= step ? `is-filled strength-${strength.score}` : ''} />)}</div><small>Use pelo menos 8 caracteres. Combine maiúsculas, minúsculas, números e símbolos.</small></div>
        {isCompany ? <label className="field"><span>Confirme a senha</span><input className="text-input" type={showPassword ? 'text' : 'password'} required minLength={8} maxLength={128} autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} disabled={submitting} />{confirmation && confirmation !== password && <small className="onboarding-field-error">As senhas ainda não coincidem.</small>}</label> : <label className="field"><span>Confirme a senha</span><div className="input-with-icon password-input"><Icon name="lock" size={17} /><input type={showConfirmation ? 'text' : 'password'} required minLength={8} maxLength={128} autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} disabled={submitting} aria-invalid={showConfirmationError} aria-describedby={showConfirmationError ? 'onboarding-confirmation-error' : undefined} /><button className="password-toggle" type="button" onClick={() => setShowConfirmation((value) => !value)} disabled={submitting} aria-pressed={showConfirmation} aria-label={showConfirmation ? 'Ocultar confirmação da senha' : 'Mostrar confirmação da senha'}><Icon name={showConfirmation ? 'eye-off' : 'eye'} size={17} /></button></div>{showConfirmationError && <small className="onboarding-field-error" id="onboarding-confirmation-error" role="alert">A confirmação deve ter entre 8 e 128 caracteres e coincidir com a senha.</small>}</label>}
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
