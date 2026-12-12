import { useRef, useState, useEffect } from 'react';
import { Sheet } from './Sheet';
import '../styles/conexoes.css';
import { formatPhone } from '../lib/format';
import { apiRequest, errorMessage } from '../lib/api';
import type { ChannelConnectionDto } from '@avantcrm/contracts';

const DEFAULT_COLOR = '#2563EB';
const COLOR_PRESETS = [
  { value: DEFAULT_COLOR, label: 'Azul', token: '--conn-preset-azul' },
  { value: '#EF4444', label: 'Vermelho', token: '--conn-preset-vermelho' },
  { value: '#10B981', label: 'Verde', token: '--conn-preset-verde' },
  { value: '#3B82F6', label: 'Azul Claro', token: '--conn-preset-azul-claro' },
  { value: '#8B5CF6', label: 'Roxo', token: '--conn-preset-roxo' },
  { value: '#F59E0B', label: 'Âmbar', token: '--conn-preset-ambar' },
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
    const nextErrors: typeof errors = {};
    if (!name.trim()) nextErrors.name = 'Informe um nome para a conexão.';
    else if (name.length > 120) nextErrors.name = 'Informe um nome com até 120 caracteres.';
    if (!instance.trim()) nextErrors.instance = 'Informe uma instância para a conexão.';
    else if (instance.length > 80) nextErrors.instance = 'Informe uma instância com até 80 caracteres.';
    else if (!/^[a-zA-Z0-9_-]+$/.test(instance)) nextErrors.instance = 'Use apenas letras, números, _ ou -.';
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const hasChanges = () => {
    if (!connection) return false;
    return name.trim() !== connection.name || instance.trim() !== connection.instance || color !== connection.color;
  };

  const discardObjectName = name.trim() || connection?.name || connection?.instance || 'conexão';

  // CONEX-119/120/168: hasChanges() também bloqueia o fechamento sujo (X, overlay,
  // Esc ou Cancelar) com confirmação inline no rodapé, sem fechar o Sheet.
  const handleCloseRequest = () => {
    if (busy) return;
    if (hasChanges()) {
      setConfirmDiscard(true);
      return;
    }
    setConfirmDiscard(false);
    onClose();
  };

  const handleDiscard = () => {
    setConfirmDiscard(false);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) {
      const firstInvalid = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
      firstInvalid?.focus();
      return;
    }
    if (!hasChanges()) return;
    setBusy(true);
    setSubmitError(null);
    try {
      const response = await apiRequest<ChannelConnectionDto>(`/api/conexoes/${connection!.id}`, {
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

  /* Intenção (Sheet Editar conexão): ajustar nome/instância, cor de identificação na
     lista e o número sincronizado — os únicos campos editáveis da conexão. Sem mudanças,
     rodapé fica inerte ("Salvar alterações" desabilitado diz isso). */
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
          <div className="conexoes-discard-confirm" role="alertdialog" aria-label="Descartar alterações?">
            <p>
              Descartar alterações em <strong>{discardObjectName}</strong>?
            </p>
            <div className="conexoes-discard-actions">
              <button type="button" className="button button-secondary" onClick={() => setConfirmDiscard(false)}>
                Continuar editando
              </button>
              <button type="button" className="button button-primary" onClick={handleDiscard}>
                Descartar
              </button>
            </div>
          </div>
        ) : (
          <>
            <button type="button" className="button button-secondary" onClick={handleCloseRequest} disabled={busy}>
              Cancelar
            </button>
            <button type="button" className="button button-primary" onClick={() => formRef.current?.requestSubmit()} disabled={busy || !hasChanges()}>
              {busy && <span className="button-spinner" aria-hidden="true" />}
              {busy ? 'Salvando…' : 'Salvar alterações'}
            </button>
          </>
        )
      }
    >
      <form ref={formRef} onSubmit={handleSubmit} className="space-y-5">
        <div className="drawer-section">
          <div className="section-heading">
            <div>
              <h3>Identificação</h3>
              <p>Nome e instância da conexão WhatsApp.</p>
            </div>
          </div>
          <div className="field">
            <label htmlFor="conexao-edit-name" className="field-label">
              Nome da conexão
            </label>
            <input
              ref={nameRef}
              id="conexao-edit-name"
              name="name"
              autoComplete="off"
              spellCheck={false}
              className="text-input"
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
            {errors.name && <p id="conexao-edit-name-error" className="field-error">{errors.name}</p>}
          </div>
          <div className="field">
            <label htmlFor="conexao-edit-instance" className="field-label">
              Instância
            </label>
            <input
              id="conexao-edit-instance"
              name="instance"
              autoComplete="off"
              inputMode="text"
              spellCheck={false}
              className="text-input font-data tabular-nums"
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
            />
            {errors.instance && <p id="conexao-edit-instance-error" className="field-error">{errors.instance}</p>}
            <p id="conexao-edit-instance-hint" className="field-hint">Use apenas letras, números, _ ou -.</p>
          </div>
        </div>
        <div className="drawer-section">
          <div className="section-heading">
            <div>
              <h3>Cor da conexão</h3>
              <p>Escolha uma cor para identificar a conexão na lista.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Cor da conexão">
            {COLOR_PRESETS.map((preset) => {
              const selected = color === preset.value || (!COLOR_PRESETS.some((p) => p.value === color) && preset.value === DEFAULT_COLOR && color === '');
              return (
                <label
                  key={preset.label}
                  className={`conexoes-color-option flex items-center gap-2 px-3 py-2 rounded-lg border-2 cursor-pointer transition-colors ${selected ? '' : 'border-[var(--border)] hover:border-[var(--border-strong)]'}`}
                  style={selected ? { borderColor: `var(${preset.token})`, backgroundColor: `color-mix(in srgb, var(${preset.token}) 10%, transparent)` } : undefined}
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
                  <span className="conexoes-color-swatch w-4 h-4 rounded-full" style={{ backgroundColor: `var(${preset.token})` }} aria-hidden="true" />
                  <span className="text-sm font-medium" style={{ color: 'var(--ink-700)' }}>{preset.label}</span>
                </label>
              );
            })}
          </div>
        </div>
        <div className="drawer-section">
          <div className="section-heading">
            <div>
              <h3>Sincronização</h3>
              <p>O número é obtido automaticamente via Baileygate.</p>
            </div>
          </div>
          <div className="field">
            <label htmlFor="conexao-edit-phone" className="field-label">
              Telefone do WhatsApp
            </label>
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <span
                id="conexao-edit-phone"
                className="conexoes-phone font-data tabular-nums flex-1 min-w-0"
                role="textbox"
                aria-readonly="true"
              >
                {connection.phone ? formatPhone(connection.phone) : 'Número ainda não sincronizado'}
              </span>
              <button
                type="button"
                className="button button-secondary button-compact whitespace-nowrap"
                onClick={handleSyncPhone}
                disabled={busy || syncingPhone}
              >
                {syncingPhone && <span className="button-spinner" aria-hidden="true" />}
                {syncingPhone ? 'Sincronizando…' : 'Sincronizar número do WhatsApp'}
              </button>
            </div>
          </div>
          {syncResult && (
            <div className={`conexoes-banner ${syncResult.success ? 'conexoes-banner-success' : 'conexoes-banner-warning'}`} role="alert">
              {syncResult.message}
            </div>
          )}
          {submitError && (
            <div className="conexoes-banner conexoes-banner-warning" role="alert">
              {submitError}
            </div>
          )}
        </div>
      </form>
    </Sheet>
  );
}
