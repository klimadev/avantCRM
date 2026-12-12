import { useRef, useState, useEffect } from 'react';
import { Sheet } from './Sheet';
import '../styles/conexoes.css';
import { formatPhone } from '../lib/format';
import { apiRequest } from '../lib/api';
import type { ChannelConnectionDto } from '@avantcrm/contracts';

const COLOR_PRESETS = [
  { value: '#2563EB', label: 'Azul' },
  { value: '#EF4444', label: 'Vermelho' },
  { value: '#10B981', label: 'Verde' },
  { value: '#3B82F6', label: 'Azul Claro' },
  { value: '#8B5CF6', label: 'Roxo' },
  { value: '#F59E0B', label: 'Âmbar' },
];

const hexAlpha = (hex: string, alpha: number): string => {
  const h = hex.slice(1);
  const r = Number.parseInt(h.slice(0, 2), 16);
  const g = Number.parseInt(h.slice(2, 4), 16);
  const b = Number.parseInt(h.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

interface EditarConexaoSheetProps {
  open: boolean;
  onClose: () => void;
  connection: ChannelConnectionDto | null;
  onSuccess: (connection: ChannelConnectionDto) => void;
  triggerId?: string;
}
export function EditarConexaoSheet({ open, onClose, connection, onSuccess, triggerId }: EditarConexaoSheetProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const [name, setName] = useState('');
  const [instance, setInstance] = useState('');
  const [color, setColor] = useState('#2563EB');
  const [errors, setErrors] = useState<{ name?: string; instance?: string }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [syncingPhone, setSyncingPhone] = useState(false);
  const [syncResult, setSyncResult] = useState<{ success: boolean; message: string } | null>(null);

  useEffect(() => {
    if (connection) {
      setName(connection.name);
      setInstance(connection.instance);
      setColor(connection.color);
      setErrors({});
      setSubmitError(null);
      setSyncResult(null);
    }
  }, [connection]);

  const validate = () => {
    const nextErrors: typeof errors = {};
    if (!name.trim()) nextErrors.name = 'Nome é obrigatório';
    else if (name.length > 120) nextErrors.name = 'Nome deve ter no máximo 120 caracteres';
    if (!instance.trim()) nextErrors.instance = 'Instância é obrigatória';
    else if (instance.length > 80) nextErrors.instance = 'Instância deve ter no máximo 80 caracteres';
    else if (!/^[a-zA-Z0-9_-]+$/.test(instance)) nextErrors.instance = 'Instância deve conter apenas letras, números, _ ou -';
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const hasChanges = () => {
    if (!connection) return false;
    return name.trim() !== connection.name || instance.trim() !== connection.instance || color !== connection.color;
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
      onClose();
    } catch (error) {
      setSubmitError('Não foi possível salvar as alterações. Tente novamente.');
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
      } else {
        setSyncResult({ success: false, message: 'O WhatsApp não retornou o número ainda. Nenhuma alteração foi feita na conexão.' });
      }
      onSuccess({ ...connection, phone: response.phone || connection.phone, status: response.status as ChannelConnectionDto['status'] });
    } catch (error) {
      setSyncResult({ success: false, message: 'Não foi possível obter o número. Tente novamente mais tarde.' });
    } finally {
      setSyncingPhone(false);
    }
  };

  if (!connection) return null;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Editar conexão"
      width="md"
      triggerId={triggerId}
      testId="editar-conexao-sheet"
      footer={
        <>
          <button type="button" className="button button-secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button type="button" className="button button-primary" onClick={() => formRef.current?.requestSubmit()} disabled={busy || !hasChanges()}>
            {busy ? 'Salvando…' : 'Salvar alterações'}
          </button>
        </>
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
            <label htmlFor="edit-name" className="field-label">
              Nome da conexão
            </label>
            <input
              id="edit-name"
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
              aria-invalid={errors.name ? 'true' : 'false'}
              aria-describedby={errors.name ? 'edit-name-error' : undefined}
            />
            {errors.name && <p id="edit-name-error" className="field-error" role="alert">{errors.name}</p>}
          </div>
          <div className="field">
            <label htmlFor="edit-instance" className="field-label">
              Instância
            </label>
            <input
              id="edit-instance"
              className="text-input font-mono"
              type="text"
              value={instance}
              onChange={(e) => {
                setInstance(e.target.value);
                setErrors((prev) => {
                  const next = { ...prev };
                  delete next.instance;
                  return next;
                });
              }}
              placeholder="Ex: main, backup, whatsapp-1"
              maxLength={80}
              disabled={busy}
              aria-invalid={errors.instance ? 'true' : 'false'}
              aria-describedby={errors.instance ? 'edit-instance-error' : undefined}
            />
            {errors.instance && <p id="edit-instance-error" className="field-error" role="alert">{errors.instance}</p>}
            <p className="field-hint">Apenas letras, números, _ ou -</p>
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
              const selected = color === preset.value;
              return (
                <label
                  key={preset.value}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg border-2 cursor-pointer transition-colors ${selected ? '' : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'}`}
                  style={selected ? { borderColor: preset.value, backgroundColor: hexAlpha(preset.value, 0.1) } : undefined}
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
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-300">{preset.label}</span>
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
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <input
              id="edit-phone"
              className="text-input font-mono flex-1 min-w-0 w-full"
              type="text"
              value={connection.phone ? formatPhone(connection.phone) : 'Não disponível'}
              readOnly
              disabled
              aria-readonly="true"
            />
            <button
              type="button"
              className="button button-secondary button-compact whitespace-nowrap"
              onClick={handleSyncPhone}
              disabled={busy || syncingPhone}
            >
              {syncingPhone ? 'Sincronizando…' : 'Sincronizar número do WhatsApp'}
            </button>
          </div>
          <p className="field-hint">O número é obtido automaticamente via Baileygate</p>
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
