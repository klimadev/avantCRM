import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/auth-context';
import { BrandMark, Icon } from '../components/Icon';
import { ApiError, errorMessage } from '../lib/api';

export function LoginPage() {
  const { login, needsSetup } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const successMessage = (location.state as { successMessage?: unknown } | null)?.successMessage;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await login({ email, password });
      const state = location.state as { from?: unknown } | null;
      const destination = typeof state?.from === 'string' && state.from.startsWith('/') ? state.from : '/dashboard';
      void navigate(destination, { replace: true });
    } catch (reason) {
      if (reason instanceof ApiError && (reason.status === 401 || reason.details?.code === 'INVALID_CREDENTIALS')) {
        setError('E-mail ou senha incorretos. Confira os dados e tente novamente.');
      } else {
        setError(errorMessage(reason));
      }
      setSubmitting(false);
    }
  }

  /* Intenção (varredura 12/12): split — esquerda apresenta o produto (sem ação), direita é a única porta (formulário). Ícone/seta decorativos do heading removidos: sem função. */
  return (
    <main className="login-page">
      <section className="login-story" aria-label="Sobre o avantCRM">
        <div className="login-brand"><BrandMark size={40} /><span>avantCRM</span></div>
        <div className="login-story-copy">
          <span className="login-kicker"><span /> Operação comercial, sob controle</span>
          <h1>Cada negócio no lugar.<br />Cada avanço com respaldo.</h1>
          <p>Pipeline, relacionamentos e critérios de avanço em uma mesa de trabalho clara para sua equipe.</p>
          <div className="login-proof"><Icon name="check" size={17} /><span>Histórico rastreável e acesso definido por equipe.</span></div>
        </div>
        <p className="login-footnote">Preciso por princípio. Simples por escolha.</p>
      </section>
      <section className="login-form-section">
        <div className="login-mobile-brand"><BrandMark /><strong>avantCRM</strong></div>
        <form className="login-form" onSubmit={(event) => { void handleSubmit(event); }}>
          <div className="login-form-heading"><h2>Entre na sua conta</h2><p>Use seu e-mail e senha para entrar.</p></div>
          {typeof successMessage === 'string' && <div className="form-success" role="status"><Icon name="check" size={17} /><span>{successMessage}</span></div>}
          {error && <div className="form-error" role="alert"><Icon name="warning" size={17} /><span>{error}</span></div>}
          <label className="field"><span>E-mail</span><div className="input-with-icon"><Icon name="mail" size={17} /><input type="email" name="email" autoComplete="email" inputMode="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="voce@empresa.com.br" disabled={submitting} /></div></label>
          <label className="field"><span>Senha</span><div className="input-with-icon password-input"><Icon name="eye-off" size={17} /><input type={showPassword ? 'text' : 'password'} name="password" autoComplete="current-password" required minLength={8} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Sua senha" disabled={submitting} /><button type="button" className="password-toggle" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}><Icon name={showPassword ? 'eye-off' : 'eye'} size={17} /></button></div></label>
          <button className="button button-primary button-pill login-submit" type="submit" disabled={submitting}>{submitting ? <><span className="button-spinner" /> Entrando…</> : <>Entrar <Icon name="arrow-right" size={16} /></>}</button>
          <p className="login-security"><Icon name="check" size={14} /> Sessão protegida por cookie seguro.</p>
          </form>
          {needsSetup === true && (
            <p className="login-link"><Link to="/setup">Primeiro acesso? Criar a primeira conta de administrador</Link></p>
          )}
        </section>
    </main>
  );
}
