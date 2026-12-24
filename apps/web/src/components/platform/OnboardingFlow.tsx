"use client";
import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { AcceptInviteInput, AcceptInviteRequestInput, AcceptInviteResultDto, InvitePreviewDto, InviteValidationDto, RegistrationResultDto } from '@avantcrm/contracts';
import { BrandMark, Icon } from '../Icon';
import { ApiError, apiRequest, errorMessage } from '../../lib/api';
import { formatDate, formatNumber } from '../../lib/format';
import { useAuth } from '../../auth/auth-context';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';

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
    let cancelled = false;
    if (!token) {
      setTokenState('invalid');
      return;
    }
    setTokenState('loading');
    const controller = new AbortController();
    const fetchPreview = async () => {
      try {
        const url = isCompany ? `/api/registration/${encodeURIComponent(token)}` : `/api/invites/${encodeURIComponent(token)}`;
        const data = await apiRequest<OnboardingPreview>(url, { signal: controller.signal });
        if (!cancelled) {
          setPreview(data);
          setTokenState('ready');
        }
      } catch (reason) {
        if (cancelled) return;
        if (reason instanceof ApiError) {
          if (reason.status === 410 || reason.details?.code === 'TOKEN_EXPIRED') {
            setTokenState('expired');
          } else if (reason.status === 404 || reason.details?.code === 'TOKEN_INVALID') {
            setTokenState('invalid');
          } else {
            setLoadError(errorMessage(reason));
            setTokenState('error');
          }
        } else {
          setLoadError(errorMessage(reason));
          setTokenState('error');
        }
      }
    };
    fetchPreview();
    return () => { cancelled = true; controller.abort(); };
  }, [token, isCompany, attempt]);

  return (
    <main className="min-h-screen flex flex-col items-center justify-center bg-muted/30 px-4 py-12">
      <header className="flex items-center gap-3 mb-8 w-full max-w-md justify-center">
        <BrandMark size={39} />
        <div>
          <strong className="text-lg font-bold">avantCRM</strong>
          <span className="text-sm text-muted-foreground">Operação comercial</span>
        </div>
      </header>

      <Card className="w-full max-w-md shadow-sm">
        <CardContent className="pt-6">
          {tokenState === 'loading' && (
            <div className="text-center space-y-4" role="status">
              <div className="flex items-center justify-center gap-2">
                <Icon name={isCompany ? 'lock' : 'users'} size={23} className="text-primary" />
              </div>
              <h1 className="text-xl font-bold">Validando seu convite</h1>
              <p className="text-muted-foreground">Aguarde enquanto conferimos os dados de acesso.</p>
              <div className="h-1 bg-muted animate-pulse rounded-full" />
            </div>
          )}

          {tokenState === 'invalid' && (
            <TokenMessage
              icon="warning"
              title="Este convite não é válido"
              description="Confira se o link foi copiado por completo ou solicite um novo convite ao responsável."
            />
          )}

          {tokenState === 'expired' && (
            <TokenMessage
              icon="clock"
              title={isCompany ? 'Este convite expirou' : 'Este convite expirou ou já foi usado'}
              description={isCompany
                ? 'Por segurança, links de ativação têm validade. Solicite um novo convite ao responsável.'
                : 'Por segurança, cada link tem validade e uso único. Solicite um novo convite ao responsável.'}
            />
          )}

          {tokenState === 'error' && (
            <div className="text-center space-y-4" role="alert">
              <Icon name="warning" size={32} className="text-destructive mx-auto" />
              <h1 className="text-xl font-bold">Não foi possível validar o convite</h1>
              <p className="text-muted-foreground">{loadError}</p>
              <Button variant="outline" onClick={() => setAttempt((value) => value + 1)}>
                Tentar novamente
              </Button>
            </div>
          )}

          {tokenState === 'ready' && preview && token && (
            <OnboardingForm preview={preview} token={token} mode={mode} />
          )}
        </CardContent>
        <CardFooter className="flex justify-center pt-0 pb-6">
          <Icon name="shield" size={14} className="text-muted-foreground mr-1" />
          <span className="text-xs text-muted-foreground">Convite individual e protegido por validade.</span>
        </CardFooter>
      </Card>
    </main>
  );
}

function TokenMessage({ icon, title, description }: { icon: 'warning' | 'clock'; title: string; description: string }) {
  return (
    <div className="text-center space-y-4" role="alert">
      <div className="flex items-center justify-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
          <Icon name={icon} size={24} className={icon === 'warning' ? 'text-warning' : 'text-primary'} />
        </div>
      </div>
      <h1 className="text-xl font-bold">{title}</h1>
      <p className="text-muted-foreground max-w-[320px] mx-auto">{description}</p>
      <Link to="/login">
        <Button variant="secondary">Voltar para o login</Button>
      </Link>
    </div>
  );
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

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-4">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary shrink-0">
          <Icon name={isCompany ? 'building' : 'users'} size={23} />
        </div>
        <div>
          <p className="text-sm font-medium text-primary">{isCompany ? 'Ativação da empresa' : 'Convite para entrar na equipe'}</p>
          <h1 className="text-xl font-bold mt-1">
            {isCompany
              ? 'Crie seu acesso ao avantCRM'
              : `Você foi convidado para integrar a equipe ${organizationName ?? 'sua empresa'} como ${preview.roleName ?? 'membro'}. Defina sua senha de acesso para começar.`}
          </h1>
        </div>
      </div>

      <Card className="p-4 bg-transparent border-0 shadow-none">
        <h2 className="text-sm font-semibold mb-4">Resumo do convite</h2>
        <dl className="grid grid-cols-2 gap-3 text-sm">
          {isCompany && 'kind' in preview ? (
            <>
              <dt className="text-muted-foreground">Empresa</dt>
              <dd className="font-medium text-right">{preview.companyName ?? 'Não informada'}</dd>
              <dt className="text-muted-foreground">Plano</dt>
              <dd className="font-medium text-right">{preview.plan ?? 'Não informado'}</dd>
              <dt className="text-muted-foreground">Trial</dt>
              <dd className="font-medium text-right">
                {preview.trialDays === null
                  ? 'Não informado'
                  : preview.trialDays > 0
                    ? `${formatNumber(preview.trialDays)} dias`
                    : 'Sem período de trial'}
              </dd>
            </>
          ) : (
            <>
              <dt className="text-muted-foreground">Empresa</dt>
              <dd className="font-medium text-right">{organizationName ?? 'Não informada'}</dd>
              <dt className="text-muted-foreground">Cargo</dt>
              <dd className="font-medium text-right">{preview.roleName ?? 'Não informado'}</dd>
              {'kind' in preview && preview.teamName && (
                <>
                  <dt className="text-muted-foreground">Equipe</dt>
                  <dd className="font-medium text-right">{preview.teamName}</dd>
                </>
              )}
            </>
          )}
          {'kind' in preview && (
            <>
              <dt className="text-muted-foreground">Validade</dt>
              <dd className="font-medium text-right">{formatDate(preview.expiresAt)}</dd>
            </>
          )}
        </dl>
        {isCompany && 'kind' in preview && (preview.maxUsers !== null || preview.maxDeals !== null || preview.maxFunnels !== null) && (
          <p className="text-xs text-warning mt-3 pt-3 border-t">
            Cotas: {nullableNumber(preview.maxUsers)} usuários · {nullableNumber(preview.maxFunnels)} funis · {nullableNumber(preview.maxDeals)} negócios
          </p>
        )}
      </Card>

      <form noValidate={!isCompany} onSubmit={(event) => { void submit(event); }} className="space-y-4">
        {error && (
          <div className="flex items-center gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3" role="alert">
            <Icon name="warning" size={16} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-2">
          <Label htmlFor="name">Seu nome completo{!isCompany && ' (opcional)'}</Label>
          <Input
            id="name"
            required={isCompany}
            minLength={2}
            maxLength={120}
            autoComplete="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            disabled={submitting}
            aria-invalid={showNameError}
            aria-describedby={showNameError ? 'onboarding-name-error' : undefined}
            placeholder="Carla Mendes"
          />
          {showNameError && (
            <small className="text-sm text-red-600" id="onboarding-name-error" role="alert">
              Informe pelo menos 2 caracteres ou deixe o nome em branco.
            </small>
          )}
        </div>

        {isCompany && !hasPredefinedEmail ? (
          <div className="space-y-2">
            <Label htmlFor="email">E-mail de acesso <em className="text-muted-foreground">(obrigatório)</em></Label>
            <Input
              id="email"
              type="email"
              required
              minLength={5}
              maxLength={254}
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={submitting}
              aria-invalid={showEmailError}
              aria-describedby={showEmailError ? 'onboarding-email-error' : 'onboarding-email-hint'}
              placeholder="voce@empresa.com.br"
            />
            {showEmailError && (
              <small className="text-sm text-red-600" id="onboarding-email-error" role="alert">
                Informe um e-mail válido.
              </small>
            )}
            <small className="text-sm text-muted-foreground" id="onboarding-email-hint">
              Este convite não tem e-mail pré-definido.
            </small>
          </div>
        ) : (
          <div className="space-y-2">
            <Label htmlFor="email-preview">E-mail de acesso</Label>
            <Input
              id="email-preview"
              type="email"
              readOnly
              disabled
              value={preview.email ?? ''}
              autoComplete="email"
              aria-describedby="onboarding-email-hint"
              className="bg-muted"
            />
            <small className="text-sm text-muted-foreground" id="onboarding-email-hint">
              {hasPredefinedEmail ? 'Este é o e-mail vinculado ao convite.' : 'E-mail não vinculado ao convite.'}
            </small>
          </div>
        )}

        <div className="space-y-2">
          <Label htmlFor="password">Crie uma senha</Label>
          <div className="relative">
            <Icon name="lock" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="password"
              type={showPassword ? 'text' : 'password'}
              required
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={submitting}
              aria-invalid={showPasswordError}
              aria-describedby={`password-strength${showPasswordError ? ' onboarding-password-error' : ''}`}
              className="pl-10 pr-10"
              placeholder="Mínimo 8 caracteres"
            />
            <button
              type="button"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
              onClick={() => setShowPassword((value) => !value)}
              disabled={submitting}
              aria-pressed={showPassword}
              aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
            >
              <Icon name={showPassword ? 'eye-off' : 'eye'} size={16} />
            </button>
          </div>
          {showPasswordError && (
            <small className="text-sm text-red-600" id="onboarding-password-error" role="alert">
              A senha deve ter entre 8 e 128 caracteres.
            </small>
          )}

          <div id="password-strength" aria-live="polite" className="mt-2">
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="text-muted-foreground">Força da senha</span>
              <strong className={strength.score >= 3 ? 'text-success' : strength.score >= 1 ? 'text-warning' : 'text-destructive'}>
                {strength.label}
              </strong>
            </div>
            <Progress value={strength.score * 25} className="h-1.5" max={100}>
              {strength.score >= 3 && <span className="bg-success" />}
            </Progress>
            <p className="text-xs text-muted-foreground mt-1">
              Use pelo menos 8 caracteres. Combine maiúsculas, minúsculas, números e símbolos.
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="confirmation">Confirme a senha</Label>
          {isCompany ? (
            <Input
              id="confirmation"
              type={showPassword ? 'text' : 'password'}
              required
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              disabled={submitting}
              placeholder="Repita a senha"
            />
          ) : (
            <div className="relative">
              <Icon name="lock" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="confirmation"
                type={showConfirmation ? 'text' : 'password'}
                required
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                disabled={submitting}
                aria-invalid={showConfirmationError}
                className="pl-10 pr-10"
                placeholder="Repita a senha"
              />
              <button
                type="button"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                onClick={() => setShowConfirmation((value) => !value)}
                disabled={submitting}
                aria-pressed={showConfirmation}
                aria-label={showConfirmation ? 'Ocultar senha' : 'Mostrar senha'}
              >
                <Icon name={showConfirmation ? 'eye-off' : 'eye'} size={16} />
              </button>
            </div>
          )}
          {confirmation && confirmation !== password && (
            <small className="text-sm text-red-600">As senhas ainda não coincidem.</small>
          )}
        </div>

        <Button
          type="submit"
          className="w-full"
          size="lg"
          disabled={submitting}
        >
          {submitting ? (
            <>
              <span className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
              {isCompany ? 'Criando acesso…' : 'Aceitando convite…'}
            </>
          ) : (
            <>
              <Icon name="check" size={16} className="mr-2" />
              {isCompany ? 'Ativar empresa e criar acesso' : 'Aceitar convite e criar acesso'}
            </>
          )}
        </Button>
      </form>
    </div>
  );
}

function nullableNumber(value: number | null) {
  return value === null ? '—' : formatNumber(value);
}

function passwordStrength(password: string) {
  if (!password) return { score: 0, label: 'Não informada' };
  const checks = [
    password.length >= 8,
    password.length >= 12,
    /[a-z]/.test(password) && /[A-Z]/.test(password),
    /\d/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ];
  const score = Math.min(4, checks.filter(Boolean).length);
  const labels = ['Muito fraca', 'Fraca', 'Razoável', 'Boa', 'Forte'];
  return { score, label: labels[score] ?? 'Muito fraca' };
}