"use client";
import { useRef, useState, useEffect } from 'react';
import { Sheet } from './Sheet';
import { formatPhone } from '../lib/format';
import { apiRequest, errorMessage } from '../lib/api';
import type { ChannelConnectionDto } from '@avantcrm/contracts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

const DEFAULT_COLOR = '#2563EB';
const COLOR_PRESETS = [
  { value: DEFAULT_COLOR, label: 'Azul' },
  { value: '#EF4444', label: 'Vermelho' },
  { value: '#10B981', label: 'Verde' },
  { value: '#3B82F6', label: 'Azul Claro' },
  { value: '#8B5CF6', label: 'Roxo' },
  { value: '#F59E0B', label: 'Âmbar' },
] as const;

interface EditarConexaoSheetProps {
  open: boolean;
  onClose: () => void;
  connection: ChannelConnectionDto | null;
  onSuccess: (connection: ChannelConnectionDto) => void;
  triggerId?: string;
}

export function EditarConexaoSheet({ open, onClose, connection, onSuccess, triggerId }: EditarConexaoSheetProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [instance, setInstance] = useState('');
  const [color, setColor] = useState(DEFAULT_COLOR);
  const [errors, setErrors] = useState<{ name?: string; instance?: string }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [syncingPhone, setSyncingPhone] = useState(false);
  const [syncResult, setSyncResult] = useState<{ success: boolean; message: string } | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  useEffect(() => {
    if (connection) {
      setName(connection.name);
      setInstance(connection.instance);
      setColor(connection.color || DEFAULT_COLOR);
      setErrors({});
      setSubmitError(null);
      setSyncResult(null);
      setConfirmDiscard(false);
    }
  }, [connection]);

  const validate = () => {
    const newErrors: { name?: string; instance?: string } = {};
    if (!name.trim()) newErrors.name = 'Informe o nome da conexão.';
    if (!instance.trim()) newErrors.instance = 'Informe a instância.';
    else if (!/^[a-zA-Z0-9_-]+$/.test(instance)) newErrors.instance = 'A instância só pode conter letras, números, _ ou -.';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const hasChanges = () => {
    if (!connection) return false;
    return name !== connection.name || instance !== connection.instance || color !== (connection.color || DEFAULT_COLOR);
  };

  const discardObjectName = name.trim() || connection?.name || connection?.instance || 'conexão';

  const handleCloseRequest = () => {
    if (hasChanges() && !busy && !confirmDiscard) {
      setConfirmDiscard(true);
      return;
    }
    if (confirmDiscard) {
      setConfirmDiscard(false);
    }
    onClose();
  };

  const handleDiscard = () => {
    if (connection) {
      setName(connection.name);
      setInstance(connection.instance);
      setColor(connection.color || DEFAULT_COLOR);
    }
    setConfirmDiscard(false);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!connection || !validate() || !hasChanges()) return;
    setBusy(true);
    setSubmitError(null);
    try {
      const response = await apiRequest<ChannelConnectionDto>(`/api/conexoes/${connection.id}`, {
        method: 'PATCH',
        body: { name: name.trim(), instance: instance.trim(), color },
      });
      onSuccess(response);
      setConfirmDiscard(false);
      onClose();
    } catch (error) {
      setSubmitError(`Não foi possível salvar as alterações. ${errorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleSyncPhone = async () => {
    if (!connection) return;
    setSyncingPhone(true);
    setSyncResult(null);
    try {
      const response = await apiRequest<{ phone: string; status: string }>(`/api/conexoes/${connection.id}/sincronizar-telefone`, {
        method: 'POST',
      });
      if (response.phone) {
        setSyncResult({ success: true, message: 'Número atualizado com sucesso.' });
        onSuccess({ ...connection, phone: response.phone, status: response.status as ChannelConnectionDto['status'] });
      } else {
        setSyncResult({ success: false, message: 'O WhatsApp não retornou o número ainda. Nenhuma alteração foi feita na conexão.' });
      }
    } catch (error) {
      setSyncResult({ success: false, message: `Não foi possível obter o número. ${errorMessage(error)}` });
    } finally {
      setSyncingPhone(false);
    }
  };

  if (!connection) return null;

  return (
    <Sheet
      open={open}
      onClose={handleCloseRequest}
      title="Editar conexão"
      width="md"
      triggerId={triggerId}
      testId="editar-conexao-sheet"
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
            <Button type="submit" form={formRef?.current?.id} disabled={busy || !hasChanges()}>
              {busy && <span className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />}
              {busy ? 'Salvando…' : 'Salvar alterações'}
            </Button>
          </>
        )
      }
    >
      <form ref={formRef} id="editar-conexao-form" onSubmit={handleSubmit} className="space-y-6">
        <div className="space-y-6 border-t pt-6">
          <div>
            <h3 className="text-sm font-semibold">Identificação</h3>
            <p className="text-xs text-muted-foreground">Nome e instância da conexão WhatsApp.</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="conexao-edit-name" className="text-sm font-medium">Nome da conexão</Label>
            <Input
              ref={nameRef}
              id="conexao-edit-name"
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
              aria-describedby={errors.name ? 'conexao-edit-name-error' : undefined}
            />
            {errors.name && <p id="conexao-edit-name-error" className="text-sm text-destructive" role="alert">{errors.name}</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="conexao-edit-instance" className="text-sm font-medium">Instância</Label>
            <Input
              id="conexao-edit-instance"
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
              aria-describedby={errors.instance ? 'conexao-edit-instance-error conexao-edit-instance-hint' : 'conexao-edit-instance-hint'}
              className="font-mono tabular-nums"
            />
            {errors.instance && <p id="conexao-edit-instance-error" className="text-sm text-destructive" role="alert">{errors.instance}</p>}
            <p id="conexao-edit-instance-hint" className="text-xs text-muted-foreground">Use apenas letras, números, _ ou -.</p>
          </div>
        </div>

        <div className="space-y-4 border-t pt-6">
          <div>
            <h3 className="text-sm font-semibold">Cor da conexão</h3>
            <p className="text-xs text-muted-foreground">Escolha uma cor para identificar a conexão na lista.</p>
          </div>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Cor da conexão">
            {COLOR_PRESETS.map((preset) => {
              const selected = color === preset.value || (!COLOR_PRESETS.some((p) => p.value === color) && preset.value === DEFAULT_COLOR && color === '');
              return (
                <label
                  key={preset.label}
                  className={cn(
                    'flex items-center gap-2 px-3 py-2 rounded-lg border-2 cursor-pointer transition-colors',
                    selected
                      ? 'border-primary bg-primary/5'
                      : 'border-border hover:border-border-strong'
                  )}
                >
                  <input
                    type="radio"
                    name="color"
                    value={preset.value}
                    checked={selected}
                    onChange={() => setColor(preset.value)}
                    className="sr-only"
                    aria-label={preset.label}
                  />
                  <span className="w-4 h-4 rounded-full" style={{ backgroundColor: preset.value }} aria-hidden="true" />
                  <span className="text-sm font-medium text-foreground">{preset.label}</span>
                </label>
              );
            })}
          </div>
        </div>

        <div className="space-y-4 border-t pt-6">
          <div>
            <h3 className="text-sm font-semibold">Sincronização</h3>
            <p className="text-xs text-muted-foreground">O número é obtido automaticamente via Baileygate.</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="conexao-edit-phone" className="text-sm font-medium">Telefone do WhatsApp</Label>
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <span
                id="conexao-edit-phone"
                className="font-mono tabular-nums flex-1 min-w-0"
                role="textbox"
                aria-readonly="true"
              >
                {connection.phone ? formatPhone(connection.phone) : 'Número ainda não sincronizado'}
              </span>
              <Button
                variant="secondary"
                size="sm"
                onClick={handleSyncPhone}
                disabled={busy || syncingPhone}
                className="whitespace-nowrap"
              >
                {syncingPhone && <span className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />}
                {syncingPhone ? 'Sincronizando…' : 'Sincronizar número do WhatsApp'}
              </Button>
            </div>
          </div>
          {syncResult && (
            <div
              className={cn(
                'flex items-start gap-2 p-3 rounded-lg',
                syncResult.success
                  ? 'border-green-200 bg-green-50 text-green-800'
                  : 'border-destructive/20 bg-destructive/5 text-destructive'
              )}
              role="alert"
            >
              <p className="text-sm">{syncResult.message}</p>
            </div>
          )}
          {submitError && (
            <div className="flex items-start gap-2 p-3 rounded-lg border border-destructive/20 bg-destructive/5" role="alert">
              <p className="text-sm text-destructive">{submitError}</p>
            </div>
          )}
        </div>
      </form>
    </Sheet>
  );
}