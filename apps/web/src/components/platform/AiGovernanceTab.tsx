import { useCallback, useEffect, useId, useState, type FormEvent } from 'react';
import {
  aiModelCapabilityLabels,
  aiModelCatalog,
  plans,
  type AiPlanTier,
  type PlatformAiGovernanceDto,
  type PlatformAiProviderDto,
  type UpdatePlatformAiGovernanceInput,
  type UpdatePlatformAiProviderInput,
} from '@avantcrm/contracts';
import { Icon } from '../Icon';
import { Toast, type ToastNotice } from '../Toast';
import { ErrorState, LoadingSkeleton } from '../Ui';
import { AiModelOptions } from '../ai/AiModelOptions';
import { apiRequest, errorMessage } from '../../lib/api';
import { formatDate } from '../../lib/format';

// Planos reais do produto (contratos `plans`: Starter/Enterprise) — a mesma
// fonte das abas "Convites & Planos" e "Empresas Clientes", sem lista paralela.
const emptyModelsByPlan = (): Record<AiPlanTier, string[]> =>
  Object.fromEntries(plans.map((plan) => [plan, []])) as unknown as Record<AiPlanTier, string[]>;

export function AiGovernanceTab() {
  const [data, setData] = useState<PlatformAiGovernanceDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [embeddedEnabled, setEmbeddedEnabled] = useState(true);
  const [fallbackModel, setFallbackModel] = useState('');
  const [modelsByPlan, setModelsByPlan] = useState<Record<AiPlanTier, string[]>>(emptyModelsByPlan);
  const [savingGeneral, setSavingGeneral] = useState(false);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [generalSuccess, setGeneralSuccess] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const notify = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    setToast({ id: Date.now(), message, tone });
  }, []);
  const dismissToast = useCallback(() => setToast(null), []);

  const applyGovernance = useCallback((result: PlatformAiGovernanceDto) => {
    setData(result);
    setEmbeddedEnabled(result.embeddedEnabled);
    setFallbackModel(result.fallbackModel ?? '');
    setModelsByPlan(
      Object.fromEntries(plans.map((plan) => [plan, [...(result.modelsByPlan[plan] ?? [])]])) as unknown as Record<AiPlanTier, string[]>,
    );
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<PlatformAiGovernanceDto>('/api/platform/ai-governance', { signal: controller.signal })
      .then((result) => {
        applyGovernance(result);
        setError(null);
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === 'AbortError') return;
        setError(errorMessage(reason));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [attempt, applyGovernance]);

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    setAttempt((value) => value + 1);
  }, []);

  const togglePlanModel = (tier: AiPlanTier, modelId: string) => {
    setGeneralSuccess(null);
    setModelsByPlan((current) => {
      const selected = current[tier] ?? [];
      return {
        ...current,
        [tier]: selected.includes(modelId) ? selected.filter((id) => id !== modelId) : [...selected, modelId],
      };
    });
  };

  const setTierModels = (tier: AiPlanTier, modelIds: string[]) => {
    setGeneralSuccess(null);
    setModelsByPlan((current) => ({ ...current, [tier]: modelIds }));
  };

  async function saveGovernance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingGeneral(true);
    setGeneralError(null);
    setGeneralSuccess(null);
    try {
      const body: UpdatePlatformAiGovernanceInput = {
        embeddedEnabled,
        fallbackModel: fallbackModel.trim() || null,
        modelsByPlan: Object.fromEntries(plans.map((plan) => [plan, modelsByPlan[plan] ?? []])) as unknown as Record<AiPlanTier, string[]>,
      };
      const updated = await apiRequest<PlatformAiGovernanceDto>('/api/platform/ai-governance', { method: 'PUT', body });
      applyGovernance(updated);
      setGeneralSuccess('Governança de IA salva.');
      notify('Governança de IA atualizada com sucesso', 'success');
    } catch (reason) {
      const message = errorMessage(reason);
      setGeneralError(message);
      notify(message, 'error');
    } finally {
      setSavingGeneral(false);
    }
  }

  if (loading && !data) return <LoadingSkeleton variant="table" />;
  if (error && !data) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return null;

  return (
    <div className="platform-stack ai-gov">
      <section className="platform-card platform-invite-intro">
        <div>
          <h2>Governança de IA</h2>
          <p>Defina se a plataforma fornece as chaves globais ou se cada empresa usa as próprias (BYOK), o fallback global e os modelos liberados por plano.</p>
          {data.updatedAt && <p className="ai-gov-updated">Última atualização: {formatDate(data.updatedAt)}</p>}
        </div>
        <div className="platform-toolbar-actions">
          <button className="button button-secondary button-compact" type="button" onClick={reload} disabled={loading}>
            <Icon name="refresh" size={14} />Atualizar
          </button>
        </div>
      </section>

      {error && <div className="inline-error" role="alert"><span>{error}</span><button type="button" onClick={() => setError(null)}>Dispensar</button></div>}

      <form className="platform-stack" onSubmit={(event) => { void saveGovernance(event); }}>
        <section className="platform-card">
          <header className="platform-card-header">
            <div>
              <h2>Modelo de operação</h2>
              <p>Chaves globais criptografadas no servidor x chaves da própria empresa (BYOK).</p>
            </div>
          </header>
          <div className="ai-gov-mode" role="radiogroup" aria-label="Modelo de operação da IA">
            <label className={`ai-gov-mode-option${embeddedEnabled ? ' is-selected' : ''}`}>
              <input type="radio" name="ai-governance-mode" checked={embeddedEnabled} onChange={() => { setEmbeddedEnabled(true); setGeneralSuccess(null); }} />
              <span>
                <strong>Plataforma embutida</strong>
                <small>A Avant fornece as chaves globais dos provedores configurados abaixo.</small>
              </span>
            </label>
            <label className={`ai-gov-mode-option${!embeddedEnabled ? ' is-selected' : ''}`}>
              <input type="radio" name="ai-governance-mode" checked={!embeddedEnabled} onChange={() => { setEmbeddedEnabled(false); setGeneralSuccess(null); }} />
              <span>
                <strong>BYOK (chaves das empresas)</strong>
                <small>Cada empresa cliente usa a própria chave de provedor; as globais ficam como reserva.</small>
              </span>
            </label>
          </div>
          <div className="field ai-gov-fallback">
            <label className="field-label" htmlFor="ai-gov-fallback-model">Fallback global</label>
            <select
              id="ai-gov-fallback-model"
              className="text-input ai-model-select"
              value={fallbackModel}
              onChange={(event) => { setFallbackModel(event.target.value); setGeneralSuccess(null); }}
            >
              <option value="">Nenhum — usar apenas fallback dos agentes</option>
              <AiModelOptions current={fallbackModel} />
            </select>
            <span className="field-hint">Usado quando o modelo principal e o fallback do agente falham ou ficam sem resposta.</span>
          </div>
        </section>

        <section className="platform-card">
          <header className="platform-card-header">
            <div>
              <h2>Modelos liberados por plano</h2>
              <p>Marque os modelos disponíveis para cada plano. O catálogo central define provedor e capacidades.</p>
            </div>
          </header>
          <div className="ai-gov-plans">
            {plans.map((tier) => {
              const selected = modelsByPlan[tier] ?? [];
              return (
                <div key={tier} className="ai-gov-plan">
                  <header className="ai-gov-plan-header">
                    <div>
                      <h3>{tier}</h3>
                      <span className="platform-count">{selected.length} de {aiModelCatalog.length} modelos</span>
                    </div>
                    <div className="ai-gov-plan-actions">
                      <button type="button" className="button-quiet" onClick={() => setTierModels(tier, aiModelCatalog.map((model) => model.id))}>Todos</button>
                      <button type="button" className="button-quiet" onClick={() => setTierModels(tier, [])}>Nenhum</button>
                    </div>
                  </header>
                  <ul className="ai-gov-model-list">
                    {aiModelCatalog.map((model) => (
                      <li key={model.id}>
                        <label className="ai-gov-model-option">
                          <input
                            type="checkbox"
                            checked={selected.includes(model.id)}
                            onChange={() => togglePlanModel(tier, model.id)}
                          />
                          <span className="ai-gov-model-info">
                            <strong>{model.label}</strong>
                            <small>
                              {data.providers.find((provider) => provider.provider === model.provider)?.label ?? model.provider} · {model.capabilities.map((capability) => aiModelCapabilityLabels[capability]).join(' / ')}
                            </small>
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
          {generalError && <p className="inline-error" role="alert">{generalError}</p>}
          {generalSuccess && <p className="form-success" role="status">{generalSuccess}</p>}
          <div className="ai-gov-actions">
            <button type="submit" className="button button-primary" disabled={savingGeneral}>
              {savingGeneral ? <><span className="button-spinner" aria-hidden="true" />Salvando…</> : <><Icon name="check" size={15} aria-hidden="true" />Salvar governança</>}
            </button>
          </div>
        </section>
      </form>

      <section className="platform-card">
        <header className="platform-card-header">
          <div>
            <h2>Chaves globais por provedor</h2>
            <p>Chaves ficam criptografadas no servidor; apenas o final mascarado é exibido. Remover a chave desativa o provedor global.</p>
          </div>
          <span className="platform-count">{data.providers.filter((provider) => provider.hasKey).length} com chave</span>
        </header>
        <div className="ai-gov-providers">
          {data.providers.map((provider) => (
            <ProviderCard
              key={`${provider.provider}-${provider.updatedAt ?? 'empty'}`}
              provider={provider}
              onChanged={setData}
              notify={notify}
            />
          ))}
        </div>
      </section>

      <Toast notice={toast} onDismiss={dismissToast} />
    </div>
  );
}

function ProviderCard({
  provider,
  onChanged,
  notify,
}: {
  provider: PlatformAiProviderDto;
  onChanged: (governance: PlatformAiGovernanceDto) => void;
  notify: (message: string, tone?: 'success' | 'error') => void;
}) {
  const formId = useId();
  const [apiKey, setApiKey] = useState('');
  const [baseUrl, setBaseUrl] = useState(provider.baseUrl ?? '');
  const [enabled, setEnabled] = useState(provider.enabled);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function saveProvider(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body: UpdatePlatformAiProviderInput = {
        enabled,
        baseUrl: baseUrl.trim() || null,
      };
      if (apiKey.trim()) body.apiKey = apiKey.trim();
      const updated = await apiRequest<PlatformAiGovernanceDto>(
        `/api/platform/ai-governance/providers/${encodeURIComponent(provider.provider)}`,
        { method: 'PUT', body },
      );
      onChanged(updated);
      notify(`${provider.label} atualizado com sucesso`, 'success');
    } catch (reason) {
      const message = errorMessage(reason);
      setError(message);
      notify(message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function removeProvider() {
    if (!window.confirm(`Remover a configuração global de ${provider.label}?`)) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await apiRequest<PlatformAiGovernanceDto>(
        `/api/platform/ai-governance/providers/${encodeURIComponent(provider.provider)}`,
        { method: 'DELETE' },
      );
      onChanged(updated);
      notify(`Provedor ${provider.label} removido`, 'success');
    } catch (reason) {
      const message = errorMessage(reason);
      setError(message);
      notify(message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="ai-gov-provider" onSubmit={(event) => { void saveProvider(event); }}>
      <header className="ai-gov-provider-head">
        <div>
          <strong>{provider.label}</strong>
          <span className="platform-status ai-gov-provider-status">
            <i />{provider.enabled ? 'Habilitado' : 'Desabilitado'}
          </span>
        </div>
        <span className={`ai-gov-key-hint${provider.hasKey ? ' has-key' : ''}`}>
          <Icon name={provider.hasKey ? 'lock' : 'warning'} size={13} aria-hidden="true" />
          {provider.hasKey ? `Chave ${provider.keyHint ?? '••••'}` : 'Sem chave global'}
        </span>
      </header>
      <div className="platform-form-grid">
        <div className="field">
          <label className="field-label" htmlFor={`${formId}-key`}>Nova chave (deixe vazio para manter)</label>
          <input
            id={`${formId}-key`}
            className="text-input"
            type="password"
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
            placeholder={provider.hasKey ? '•••••••• (manter atual)' : 'Cole a chave da API'}
            autoComplete="new-password"
            maxLength={500}
            disabled={busy}
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor={`${formId}-base`}>Base URL (opcional)</label>
          <input
            id={`${formId}-base`}
            className="text-input"
            type="url"
            value={baseUrl}
            onChange={(event) => setBaseUrl(event.target.value)}
            placeholder="https://api.exemplo.com/v1"
            maxLength={500}
            disabled={busy}
          />
        </div>
      </div>
      <label className="team-scope-option ai-gov-provider-toggle" htmlFor={`${formId}-enabled`}>
        <input
          id={`${formId}-enabled`}
          type="checkbox"
          checked={enabled}
          onChange={(event) => setEnabled(event.target.checked)}
          disabled={busy}
        />
        <span><strong>Provedor habilitado</strong><small>Disponível para a governança global e para os agentes.</small></span>
      </label>
      {provider.updatedAt && <p className="platform-muted">Atualizado em {formatDate(provider.updatedAt)}</p>}
      {error && <p className="inline-error" role="alert">{error}</p>}
      <div className="ai-gov-provider-actions">
        <button type="submit" className="button button-primary button-compact" disabled={busy}>
          {busy ? <><span className="button-spinner" aria-hidden="true" />Salvando…</> : <><Icon name="check" size={14} aria-hidden="true" />Salvar provedor</>}
        </button>
        {provider.hasKey && (
          <button type="button" className="button button-secondary button-compact" onClick={() => void removeProvider()} disabled={busy}>
            <Icon name="trash" size={14} aria-hidden="true" />Remover chave
          </button>
        )}
      </div>
    </form>
  );
}
