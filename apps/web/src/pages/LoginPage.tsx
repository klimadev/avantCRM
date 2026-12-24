"use client";
import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/auth-context';
import { BrandMark, Icon } from '../components/Icon';
import { ApiError, errorMessage } from '../lib/api';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';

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

  return (
    <main className="min-h-screen flex items-center justify-center bg-muted/30 px-4 py-12">
      <div className="w-full max-w-md">
        <div className="flex items-center justify-center gap-2 mb-8">
          <BrandMark size={32} />
          <span className="text-2xl font-bold tracking-tight">avantCRM</span>
        </div>

        <Card className="shadow-sm">
          <CardHeader className="text-center pb-4">
            <CardTitle className="text-2xl font-bold">Entre na sua conta</CardTitle>
            <CardDescription>Use seu e-mail e senha para entrar.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {typeof successMessage === 'string' && (
              <div className="flex items-center gap-2 text-sm text-green-700 bg-green-50 border border-green-200 rounded-lg p-3" role="status">
                <Icon name="check" size={16} className="shrink-0" />
                <span>{successMessage}</span>
              </div>
            )}
            {error && (
              <div className="flex items-center gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3" role="alert">
                <Icon name="warning" size={16} className="shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={(event) => { void handleSubmit(event); }} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">E-mail</Label>
                <div className="relative">
                  <Icon name="mail" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    required
                    maxLength={254}
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="voce@empresa.com.br"
                    disabled={submitting}
                    className="pl-10"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">Senha</Label>
                <div className="relative">
                  <Icon name={showPassword ? 'eye-off' : 'eye'} size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    minLength={8}
                    maxLength={128}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Sua senha"
                    disabled={submitting}
                    className="pl-10 pr-10"
                  />
                  <button
                    type="button"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                    onClick={() => setShowPassword((visible) => !visible)}
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  >
                    <Icon name={showPassword ? 'eye-off' : 'eye'} size={16} />
                  </button>
                </div>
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
                    Entrando…
                  </>
                ) : (
                  <>
                    Entrar
                    <Icon name="arrow-right" size={16} className="ml-2" />
                  </>
                )}
              </Button>
            </form>

            <p className="text-center text-xs text-muted-foreground flex items-center justify-center gap-1">
              <Icon name="check" size={12} />
              Sessão protegida por cookie seguro.
            </p>

            {needsSetup === true && (
              <CardFooter className="flex justify-center pt-0">
                <Link to="/setup" className="text-sm font-medium text-primary hover:underline">
                  Primeiro acesso? Criar a primeira conta de administrador
                </Link>
              </CardFooter>
            )}
          </CardContent>
        </Card>

        <p className="text-center text-xs text-muted-foreground mt-6">
          Preciso por princípio. Simples por escolha.
        </p>
      </div>
    </main>
  );
}