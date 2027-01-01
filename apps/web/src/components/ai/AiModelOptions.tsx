import { aiGovernanceProviders, aiModelCapabilityLabels, aiModelCatalog } from '@avantcrm/contracts';

/**
 * Opções do catálogo central de modelos agrupadas por provedor, com as
 * capacidades visíveis no próprio rótulo. Usado no modal de agente e na
 * governança de IA do Console SaaS. Os grupos derivam do próprio catálogo
 * (provedor único do modelo suportado) — nenhum provedor fictício aparece.
 */
export function AiModelOptions({ current }: { current: string }) {
  const known = !current || aiModelCatalog.some((model) => model.id === current);
  const providerIds = [...new Set(aiModelCatalog.map((model) => model.provider))];
  return (
    <>
      {current && !known && <option value={current}>{current} (atual)</option>}
      {providerIds.map((providerId) => {
        const models = aiModelCatalog.filter((model) => model.provider === providerId);
        return (
          <optgroup key={providerId} label={aiGovernanceProviders.find((provider) => provider.id === providerId)?.label ?? providerId}>
            {models.map((model) => (
              <option key={model.id} value={model.id}>
                {model.label} · {model.capabilities.map((capability) => aiModelCapabilityLabels[capability]).join(' / ')}
              </option>
            ))}
          </optgroup>
        );
      })}
    </>
  );
}
