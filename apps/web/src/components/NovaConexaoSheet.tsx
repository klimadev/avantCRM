import { useRef, useState } from 'react';
import { Sheet } from './Sheet';
import '../styles/conexoes.css';
import { apiRequest } from '../lib/api';
import type { ChannelConnectionDto } from '@avantcrm/contracts';

interface NovaConexaoSheetProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (connection: ChannelConnectionDto) => void;
  triggerId?: string;
}
export function NovaConexaoSheet({ open, onClose, onSuccess, triggerId }: NovaConexaoSheetProps) {
  const formRef = useRef<HTMLFormElement>(null);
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
        body: { name: name.trim(), instance: instance.trim() },
      });
      // Sempre propaga a conexão criada (mesmo sem telefone ainda) para que ela apareça na lista
      onSuccess(response);
      onClose();
    } catch (error) {
      setSubmitError('Não foi possível criar a conexão. Tente novamente.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Nova conexão"
      width="md"
      triggerId={triggerId}
      testId="nova-conexao-sheet"
      footer={
        <>
          <button type="button" className="button button-secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button type="button" className="button button-primary" onClick={() => formRef.current?.requestSubmit()} disabled={busy}>
            {busy ? 'Criando…' : 'Criar conexão'}
          </button>
        </>
      }
    >
      <form ref={formRef} onSubmit={handleSubmit} className="space-y-5">
        <div className="field">
          <label htmlFor="name" className="field-label">
            Nome da conexão
          </label>
          <input
            id="name"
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
            aria-describedby={errors.name ? 'name-error' : undefined}
          />
          {errors.name && <p id="name-error" className="field-error" role="alert">{errors.name}</p>}
        </div>
        <div className="field">
          <label htmlFor="instance" className="field-label">
            Instância
          </label>
          <input
            id="instance"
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
            aria-describedby={errors.instance ? 'instance-error' : undefined}
          />
          {errors.instance && <p id="instance-error" className="field-error" role="alert">{errors.instance}</p>}
          <p className="field-hint">Apenas letras, números, _ ou -</p>
        </div>
        {submitError && (
          <div className="conexoes-banner conexoes-banner-warning" role="alert">
            {submitError}
          </div>
        )}
      </form>
    </Sheet>
  );
}
