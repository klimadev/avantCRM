"use client";
import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/auth-context';
import { BrandMark, Icon } from '../components/Icon';
import { ApiError, errorMessage } from '../lib/api';
import type { SetupInput } from '@avantcrm/contracts';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';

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
    <main className="min-h-screen flex items-center justify-center bg-muted/30 px-4 py-12">
      <div className="w-full max-w-md">
        <div className="flex items-center justify-center gap-2 mb-8">
          <BrandMark size={32} />
          <span className="text-2xl font-bold tracking-tight">avantCRM</span>
        </div>

        <Card className="shadow-sm">
          <CardHeader className="text-center pb-4">
            <CardTitle className="text-2xl font-bold">Primeiro acesso</CardTitle>
            <CardDescription>Crie a conta de superadmin e o workspace inicial.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {error && (
              <div className="flex items-center gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3" role="alert">
                <Icon name="warning" size={16} className="shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={(event) => { void handleSubmit(event); }} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name">Nome completo</Label>
                <div className="relative">
                  <Icon name="user" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="name"
                    type="text"
                    autoComplete="name"
                    required
                    maxLength={160}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Carla Mendes"
                    disabled={submitting}
                    className="pl-10"
                  />
                </div>
              </div>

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
                <Label htmlFor="tenantName">Nome do tenant (opcional)</Label>
                <div className="relative">
                  <Icon name="building" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="tenantName"
                    type="text"
                    autoComplete="organization"
                    maxLength={160}
                    value={tenantName}
                    onChange={(event) => setTenantName(event.target.value)}
                    placeholder="avantCRM"
                    disabled={submitting}
                    className="pl-10"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">Senha</Label>
                <div className="relative">
                  <Icon name="lock" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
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
                    Criando…
                  </>
                ) : (
                  <>
                    Criar conta e entrar
                    <Icon name="arrow-right" size={16} className="ml-2" />
                  </>
                )}
              </Button>
            </form>

            <p className="text-center text-xs text-muted-foreground flex items-center justify-center gap-1">
              <Icon name="check" size={12} />
              Sessão protegida por cookie seguro.
            </p>

            <CardFooter className="flex justify-center pt-0">
              <Link to="/login" className="text-sm font-medium text-primary hover:underline">
                Já tem conta? Entrar
              </Link>
            </CardFooter>
          </CardContent>
        </Card>

        <p className="text-center text-xs text-muted-foreground mt-6">
          Preciso por princípio. Simples por escolha.
        </p>
      </div>
    </main>
  );
}