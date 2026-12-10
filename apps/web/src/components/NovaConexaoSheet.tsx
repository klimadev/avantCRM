import { useState } from 'react';
import { Sheet } from './Sheet';
import { apiRequest } from '../lib/api';
import type { ChannelConnectionDto } from '@avantcrm/contracts';

interface NovaConexaoSheetProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (connection: ChannelConnectionDto) => void;
  triggerId?: string;
}
export function NovaConexaoSheet({ open, onClose, onSuccess, triggerId }: NovaConexaoSheetProps) {
  const [name, setName] = useState('');
  const [instance, setInstance] = useState('');
  const [errors, setErrors] = useState<{ name?: string; instance?: string }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setBusy(true);
    setSubmitError(null);
    try {
      const response = await apiRequest<ChannelConnectionDto>('/api/conexoes', {
        method: 'POST',
        body: { name: name.trim(), instance: instance.trim() },
      });
      if (response.status === 'connected' && response.phone) {
        onSuccess(response);
        onClose();
      } else {
        setSubmitError(`Conexão "${response.name}" criada. Número não disponível ainda.`);
        setBusy(false);
      }
    } catch (error) {
      setSubmitError('Não foi possível criar a conexão. Tente novamente.');
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Nova conexão"
      width="md"
      triggerId={triggerId}
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label htmlFor="name" className="field-label">
            Nome da conexão
          </label>
          <input
            id="name"
            className="text-input"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex: Comercial, Suporte, Vendas"
            maxLength={120}
            disabled={busy}
            aria-invalid={errors.name ? 'true' : 'false'}
            aria-describedby={errors.name ? 'name-error' : undefined}
          />
          {errors.name && <p id="name-error" className="field-error" role="alert">{errors.name}</p>}
        </div>
        <div>
          <label htmlFor="instance" className="field-label">
            Instância
          </label>
          <input
            id="instance"
            className="text-input font-mono"
            type="text"
            value={instance}
            onChange={(e) => setInstance(e.target.value)}
            placeholder="Ex: main, backup, whatsapp-1"
            maxLength={80}
            disabled={busy}
            aria-invalid={errors.instance ? 'true' : 'false'}
            aria-describedby={errors.instance ? 'instance-error' : undefined}
          />
          {errors.instance && <p id="instance-error" className="field-error" role="alert">{errors.instance}</p>}
          <p className="field-hint">Apenas letras, números, _ ou -</p>
        </div>
        {submitError && (
          <div className="inbox-error-banner" role="alert" style={{ background: 'var(--warning-100)', borderColor: 'var(--warning-300)' }}>
            <span style={{ color: 'var(--warning)' }}>{submitError}</span>
          </div>
        )}
        <div className="flex justify-end gap-3 pt-2">
          <button type="button" className="button button-secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button type="submit" className="button button-primary" disabled={busy || Object.keys(errors).length > 0}>
            {busy ? 'Criando…' : 'Criar conexão'}
          </button>
        </div>
      </form>
    </Sheet>
  );
}