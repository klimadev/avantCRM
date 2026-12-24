"use client";
import { useRef, useState } from 'react';
import { Sheet } from './Sheet';
import { ParearConexaoSheet } from './ParearConexaoSheet';
import { apiRequest, errorMessage } from '../lib/api';
import { channelConnectionProviderCatalog, type ChannelConnectionDto, type ChannelConnectionProvider } from '@avantcrm/contracts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface NovaConexaoSheetProps {
  open: boolean;
  onClose: () => void;
  onSuccess?: (connection: ChannelConnectionDto) => void;
  onConnected?: (connection: ChannelConnectionDto) => void;
  triggerId?: string;
}

export function NovaConexaoSheet({ open, onClose, onConnected, triggerId }: NovaConexaoSheetProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [provider, setProvider] = useState<ChannelConnectionProvider>('baileygate');
  const [instance, setInstance] = useState('');
  const [errors, setErrors] = useState<{ name?: string; instance?: string }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [createdConnection, setCreatedConnection] = useState<ChannelConnectionDto | null>(null);

  const isDirty = name.trim() !== '' || instance.trim() !== '';
  const discardObjectName = name.trim() || instance.trim();

  const resetForm = () => {
    setName('');
    setInstance('');
    setProvider('baileygate');
    setErrors({});
    setSubmitError(null);
    setCreatedConnection(null);
  };

  const handleCloseRequest = () => {
    if (isDirty && !busy && !confirmDiscard) {
      setConfirmDiscard(true);
      return;
    }
    if (confirmDiscard) {
      resetForm();
      setConfirmDiscard(false);
    }
    onClose();
  };

  const handleDiscard = () => {
    resetForm();
    setConfirmDiscard(false);
    onClose();
  };

  const handleParearClose = () => {
    setCreatedConnection(null);
    if (open) onClose();
  };

  const validate = () => {
    const newErrors: { name?: string; instance?: string } = {};
    if (!name.trim()) newErrors.name = 'Informe o nome da conexão.';
    if (!instance.trim()) newErrors.instance = 'Informe a instância.';
    else if (!/^[a-zA-Z0-9_-]+$/.test(instance)) newErrors.instance = 'A instância só pode conter letras, números, _ ou -.';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) {
      const firstInvalid = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
      firstInvalid?.focus();
      return;
    }
    setBusy(true);
    setSubmitError(null);
    try {
      const response = await apiRequest<ChannelConnectionDto>('/api/conexoes', {
        method: 'POST',
        body: { name: name.trim(), instance: instance.trim(), provider },
      });
      resetForm();
      setCreatedConnection(response.status === 'connected' ? null : response);
      if (response.status === 'connected') onClose();
    } catch (error) {
      setSubmitError(`Não foi possível criar a conexão. ${errorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const providerOption = channelConnectionProviderCatalog.find((item) => item.id === provider);

  return (
    <>
      <Sheet
        open={open && !createdConnection}
        onClose={handleCloseRequest}
        title="Nova conexão"
        width="md"
        triggerId={triggerId}
        testId="nova-conexao-sheet"
        initialFocusRef={nameRef}
        footer={
          confirmDiscard ? (
            <div className="flex items-center gap-2 p-3 rounded-lg border border-destructive/20 bg-destructive/5" role="alertdialog" aria-label="Descartar alterações?">
              <p className="text-sm">
                Descartar alterações em <strong>{discardObjectName}</strong>?
              </p>
              <div className="flex items-center gap-2 ml-auto">
                <Button variant="secondary" size="sm" onClick={() => setConfirmDiscard(false)}>
                  Continuar editando
                </Button>
                <Button variant="destructive" size="sm" onClick={handleDiscard}>
                  Descartar
                </Button>
              </div>
            </div>
          ) : (
            <>
              <Button variant="secondary" size="sm" onClick={handleCloseRequest} disabled={busy}>
                Cancelar
              </Button>
              <Button type="submit" form={formRef?.current?.id} disabled={busy}>
                {busy && <span className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />}
                {busy ? 'Criando…' : 'Criar conexão'}
              </Button>
            </>
          )
        }
      >
        <form ref={formRef} id="nova-conexao-form" onSubmit={handleSubmit} className="space-y-6">
          <ol className="flex items-center gap-4 text-sm" aria-label="Etapas da conexão">
            <li className="flex items-center gap-2 text-foreground" aria-current="step">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-medium" aria-hidden="true">1</span>
              <span>Criar</span>
            </li>
            <li className="flex items-center gap-2 text-muted-foreground">
              <span className="flex h-6 w-6 items-center justify-center rounded-full border border-border text-xs font-medium" aria-hidden="true">2</span>
              <span>Parear</span>
            </li>
          </ol>

          <div className="space-y-2">
            <Label htmlFor="conexao-provider" className="text-sm font-medium">Provedor</Label>
            <Select value={provider} onValueChange={(v) => setProvider(v as ChannelConnectionProvider)} disabled={busy}>
              <SelectTrigger id="conexao-provider" aria-describedby="conexao-provider-hint">
                <SelectValue placeholder="Selecione o provedor" />
              </SelectTrigger>
              <SelectContent>
                {channelConnectionProviderCatalog.map((item) => (
                  <SelectItem key={item.id} value={item.id} disabled={!item.available}>
                    {item.label}{item.available ? '' : ' (em breve)'}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p id="conexao-provider-hint" className="text-xs text-muted-foreground">
              {providerOption?.description}
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="conexao-name" className="text-sm font-medium">Nome da conexão</Label>
            <Input
              ref={nameRef}
              id="conexao-name"
              name="name"
              autoComplete="off"
              spellCheck={false}
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setErrors((prev) => {
                  const next = { ...prev };
                  delete next.name;
                  return next;
                });
              }}
              placeholder="Ex: Comercial, Suporte, Vendas"
              maxLength={120}
              disabled={busy}
              required
              aria-required="true"
              aria-invalid={errors.name ? 'true' : 'false'}
              aria-describedby={errors.name ? 'conexao-name-error' : undefined}
            />
            {errors.name && <p id="conexao-name-error" className="text-sm text-destructive" role="alert">{errors.name}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="conexao-instance" className="text-sm font-medium">Instância</Label>
            <Input
              id="conexao-instance"
              name="instance"
              autoComplete="off"
              inputMode="text"
              spellCheck={false}
              type="text"
              value={instance}
              onChange={(e) => {
                setInstance(e.target.value.trimStart());
                setErrors((prev) => {
                  const next = { ...prev };
                  delete next.instance;
                  return next;
                });
              }}
              placeholder="Ex: main, backup, whatsapp-1"
              maxLength={80}
              disabled={busy}
              required
              aria-required="true"
              aria-invalid={errors.instance ? 'true' : 'false'}
              aria-describedby={errors.instance ? 'conexao-instance-error conexao-instance-hint' : 'conexao-instance-hint'}
              className="font-mono tabular-nums"
            />
            {errors.instance && <p id="conexao-instance-error" className="text-sm text-destructive" role="alert">{errors.instance}</p>}
            <p id="conexao-instance-hint" className="text-xs text-muted-foreground">Use apenas letras, números, _ ou -.</p>
          </div>

          {submitError && (
            <div className="flex items-start gap-2 p-3 rounded-lg border border-destructive/20 bg-destructive/5" role="alert">
              <p className="text-sm text-destructive">{submitError}</p>
            </div>
          )}
        </form>
      </Sheet>

      <ParearConexaoSheet
        open={open && createdConnection !== null}
        onClose={handleParearClose}
        connection={createdConnection}
        origin="criar"
        onConnected={(connected) => {
          onConnected?.(connected);
          setCreatedConnection(null);
        }}
      />
    </>
  );
}