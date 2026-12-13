import { useRef, useState } from 'react';
import { Sheet } from './Sheet';
import { ParearConexaoSheet } from './ParearConexaoSheet';
import '../styles/conexoes.css';
import { apiRequest, errorMessage } from '../lib/api';
import { channelConnectionProviderCatalog, type ChannelConnectionDto, type ChannelConnectionProvider } from '@avantcrm/contracts';

interface NovaConexaoSheetProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (connection: ChannelConnectionDto) => void;
  /** Recebe a conexão já conectada (passo 2 concluído) para a lista refletir na hora. */
  onConnected?: (connection: ChannelConnectionDto) => void;
  triggerId?: string;
}
export function NovaConexaoSheet({ open, onClose, onSuccess, onConnected, triggerId }: NovaConexaoSheetProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [provider, setProvider] = useState<ChannelConnectionProvider>('baileygate');
  const [instance, setInstance] = useState('');
  const [errors, setErrors] = useState<{ name?: string; instance?: string }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  // Passo 2 da jornada: após o 201, a MESMA jornada continua no pareamento
  // (Sheet própria por cima, sem remontar o formulário). Fechar ali volta
  // ao silêncio da lista — a conexão já existe e fica com a ação "Parear".
  const [createdConnection, setCreatedConnection] = useState<ChannelConnectionDto | null>(null);

  const isDirty = name.trim() !== '' || instance.trim() !== '';
  const discardObjectName = name.trim() || instance.trim();

  const resetForm = () => {
    setName('');
    setProvider('baileygate');
    setInstance('');
    setErrors({});
    setSubmitError(null);
    setConfirmDiscard(false);
  };

  // CONEX-118/168: fechamento sujo (X, overlay, Esc ou Cancelar) pede confirmação
  // inline no rodapé, sem fechar o Sheet. O Sheet chama onClose nesses casos —
  // interceptamos aqui em vez de mudar o Sheet.tsx.
  const handleCloseRequest = () => {
    if (busy) return;
    if (isDirty) {
      setConfirmDiscard(true);
      return;
    }
    resetForm();
    onClose();
  };

  const handleDiscard = () => {
    resetForm();
    setCreatedConnection(null);
    onClose();
  };

  const handleParearClose = () => {
    setCreatedConnection(null);
    resetForm();
    onClose();
  };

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
      // Sempre propaga a conexão criada (mesmo sem telefone ainda) para que ela apareça na lista.
      // Não fecha: transiciona para o passo 2 "Parear" mantendo o contexto.
      onSuccess(response);
      setCreatedConnection(response.status === 'connected' ? null : response);
      resetForm();
      if (response.status === 'connected') onClose();
    } catch (error) {
      setSubmitError(`Não foi possível criar a conexão. ${errorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  /* Intenção (Sheet Nova conexão): coletar os 2 identificadores que ligam a instância
     Baileygate — nome humano (label) + instância (chave técnica, validada pelo helper).
     Uma ação primária no rodapé ("Criar conexão"); Cancelar é secundário. Placeholders
     são exemplos de formato, não repetição do label. */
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
            <button type="button" className="button button-primary" onClick={() => formRef.current?.requestSubmit()} disabled={busy}>
              {busy && <span className="button-spinner" aria-hidden="true" />}
              {busy ? 'Criando…' : 'Criar conexão'}
            </button>
          </>
        )
      }
    >
      <form ref={formRef} onSubmit={handleSubmit} className="space-y-5">
        <ol className="parear-stepper" aria-label="Etapas da conexão">
          <li className="parear-step parear-step-active" aria-current="step">
            <span className="parear-step-rail" aria-hidden="true" />
            <span className="parear-step-num" aria-hidden="true">1</span>
            <span>Criar</span>
          </li>
          <li className="parear-step">
            <span className="parear-step-rail parear-step-rail-done" aria-hidden="true" />
            <span className="parear-step-num" aria-hidden="true">2</span>
            <span>Parear</span>
          </li>
        </ol>
        <div className="field">
          <label htmlFor="conexao-provider" className="field-label">
            Provedor
          </label>
          <select
            id="conexao-provider"
            name="provider"
            className="text-input"
            value={provider}
            onChange={(e) => setProvider(e.target.value as ChannelConnectionProvider)}
            disabled={busy}
            aria-describedby="conexao-provider-hint"
          >
            {channelConnectionProviderCatalog.map((item) => (
              <option key={item.id} value={item.id} disabled={!item.available}>
                {item.label}{item.available ? '' : ' (em breve)'}
              </option>
            ))}
          </select>
          <p id="conexao-provider-hint" className="field-hint">
            {channelConnectionProviderCatalog.find((item) => item.id === provider)?.description}
          </p>
        </div>
        <div className="field">
          <label htmlFor="conexao-name" className="field-label">
            Nome da conexão
          </label>
          <input
            ref={nameRef}
            id="conexao-name"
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
            aria-describedby={errors.name ? 'conexao-name-error' : undefined}
          />
          {errors.name && <p id="conexao-name-error" className="field-error">{errors.name}</p>}
        </div>
        <div className="field">
          <label htmlFor="conexao-instance" className="field-label">
            Instância
          </label>
          <input
            id="conexao-instance"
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
            aria-describedby={errors.instance ? 'conexao-instance-error conexao-instance-hint' : 'conexao-instance-hint'}
          />
          {errors.instance && <p id="conexao-instance-error" className="field-error">{errors.instance}</p>}
          <p id="conexao-instance-hint" className="field-hint">Use apenas letras, números, _ ou -.</p>
        </div>
        {submitError && (
          <div className="conexoes-banner conexoes-banner-warning" role="alert">
            {submitError}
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
