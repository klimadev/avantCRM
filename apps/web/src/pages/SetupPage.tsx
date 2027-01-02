import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/auth-context';
import { BrandMark, Icon } from '../components/Icon';
import { ApiError, errorMessage } from '../lib/api';
import type { SetupInput } from '@avantcrm/contracts';

export function SetupPage() {
  const { setup } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [tenantName, setTenantName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function validate(): string | null {
    if (!name.trim() || name.trim().length < 2) {
      return 'Informe o nome completo (mínimo de 2 caracteres).';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return 'Informe um e-mail válido.';
    }
    if (password.length < 8 || password.length > 128) {
      return 'A senha deve ter entre 8 e 128 caracteres.';
    }
    return null;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    const problem = validate();
    if (problem) {
      setError(problem);
      setSubmitting(false);
      return;
    }

    try {
      const input: SetupInput = {
        name: name.trim(),
        email: email.trim(),
        password,
        tenantName: tenantName.trim() || undefined,
      };
      await setup(input);
      void navigate('/dashboard', { replace: true });
    } catch (reason) {
      setSubmitting(false);
      if (reason instanceof ApiError && reason.details?.code === 'SETUP_UNAVAILABLE') {
        setError('O setup de primeiro acesso já foi realizado. Entre com sua conta.');
        void navigate('/login', { replace: true });
        return;
      }
      setError(errorMessage(reason));
    }
  }

  return (
    <main className="login-page">
      <section className="login-story" aria-label="Sobre o avantCRM">
        <div className="login-brand"><BrandMark size={40} /><span>avantCRM</span></div>
        <div className="login-story-copy">
          <span className="login-kicker"><span /> CONFIGURAÇÃO INICIAL DO WORKSPACE</span>
          <h1>Controle da operação desde o primeiro acesso.</h1>
          <p>Crie a conta de administração que organizará sua equipe, os acessos e o trabalho comercial.</p>
          <div className="login-proof"><Icon name="check" size={17} /><span>Depois, convide sua equipe e defina permissões por cargo.</span></div>
        </div>
        <p className="login-footnote">Preciso por princípio. Simples por escolha.</p>
      </section>
      <section className="login-form-section">
        <div className="login-mobile-brand"><BrandMark /><strong>avantCRM</strong></div>
        <form className="login-form" onSubmit={(event) => { void handleSubmit(event); }}>
          <div className="login-form-heading"><span className="login-icon"><Icon name="arrow-right" size={20} /></span><h2>Primeiro acesso</h2><p>Crie a conta de superadmin e o workspace inicial.</p></div>
          {error && <div className="form-error" role="alert"><Icon name="warning" size={17} /><span>{error}</span></div>}
          <label className="field"><span>Nome completo</span><div className="input-with-icon"><Icon name="user" size={17} /><input type="text" name="name" autoComplete="name" required maxLength={160} value={name} onChange={(event) => setName(event.target.value)} placeholder="Carla Mendes" disabled={submitting} /></div></label>
          <label className="field"><span>E-mail</span><div className="input-with-icon"><Icon name="mail" size={17} /><input type="email" name="email" autoComplete="email" inputMode="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="voce@empresa.com.br" disabled={submitting} /></div></label>
          <label className="field"><span>Nome do tenant (opcional)</span><div className="input-with-icon"><Icon name="building" size={17} /><input type="text" name="tenantName" autoComplete="organization" maxLength={160} value={tenantName} onChange={(event) => setTenantName(event.target.value)} placeholder="avantCRM" disabled={submitting} /></div></label>
          <label className="field"><span>Senha</span><div className="input-with-icon password-input"><Icon name="lock" size={17} /><input type={showPassword ? 'text' : 'password'} name="password" autoComplete="new-password" required minLength={8} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Sua senha" disabled={submitting} /><button type="button" className="password-toggle" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}><Icon name={showPassword ? 'eye-off' : 'eye'} size={17} /></button></div></label>
          <button className="button button-primary button-pill login-submit" type="submit" disabled={submitting}>{submitting ? <><span className="button-spinner" /> Criando…</> : <>Criar conta e entrar <Icon name="arrow-right" size={16} /></>}</button>
          <p className="login-security"><Icon name="check" size={14} /><span>Sessão protegida por cookie seguro.</span></p>
          <p className="login-link"><Link to="/login">Já tem conta? Entrar</Link></p>
        </form>
      </section>
    </main>
  );
}
