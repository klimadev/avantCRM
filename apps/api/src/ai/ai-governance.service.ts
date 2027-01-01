import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import {
  aiGovernanceProviders,
  aiModelCatalog,
  aiPlanTiers,
  type AiGovernanceProviderId,
  type AiPlanTier,
  type PlatformAiGovernanceDto,
  type PlatformAiProviderDto,
  type UpdatePlatformAiGovernanceInput,
  type UpdatePlatformAiProviderInput,
  type UserDto,
} from '@avantcrm/contracts';
import { eq } from 'drizzle-orm';
import { AuditService } from '../common/audit.service.js';
import { requireSuperAdmin } from '../common/authorization.js';
import { encryptApiKey } from '../common/crypto.js';
import { DATABASE, type AppDatabase } from '../database/database.js';
import { platformAiProviderKeys, platformAiSettings } from '../database/schema.js';

const SETTINGS_ID = 'default';

type SettingsRow = typeof platformAiSettings.$inferSelect;
type ProviderRow = typeof platformAiProviderKeys.$inferSelect;

function defaultModelsByPlan(): Record<AiPlanTier, string[]> {
  // O modelo do catálogo (único suportado) é liberado globalmente para todos
  // os planos reais (Starter/Enterprise, `plans` dos contratos).
  const all = aiModelCatalog.map((model) => model.id);
  return Object.fromEntries(aiPlanTiers.map((tier) => [tier, [...all]])) as Record<AiPlanTier, string[]>;
}

function uniqueStrings(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

function normalizeModelsByPlan(value: unknown): Record<AiPlanTier, string[]> {
  const defaults = defaultModelsByPlan();
  const catalogIds = new Set(aiModelCatalog.map((model) => model.id));
  if (!value || typeof value !== 'object') return defaults;
  const source = value as Record<string, unknown>;
  const result = {} as Record<AiPlanTier, string[]>;
  for (const tier of aiPlanTiers) {
    const stored = source[tier];
    // Só ids do catálogo sobrevivem: planos legados (Free/Pro) e modelos fora
    // do catálogo são descartados; plano sem modelo válido volta ao default.
    const valid = Array.isArray(stored)
      ? uniqueStrings(stored.filter((item): item is string => typeof item === 'string' && catalogIds.has(item)))
      : [];
    result[tier] = valid.length > 0 ? valid : defaults[tier];
  }
  return result;
}

function keyHint(apiKey: string): string {
  const tail = apiKey.slice(-4);
  return tail.length > 0 ? `••••${tail}` : '••••';
}

/**
 * Governança de IA da plataforma: chaves globais por provedor (criptografadas),
 * liberação de modelos por plano, modo plataforma-embutida vs BYOK e fallback
 * global. O runner consulta apenas o fallback global (sem autenticação).
 */
@Injectable()
export class AiGovernanceService {
  constructor(
    @Inject(DATABASE) private readonly db: AppDatabase,
    private readonly audit: AuditService,
  ) {}

  getGovernance(actor: UserDto): PlatformAiGovernanceDto {
    requireSuperAdmin(actor);
    const settings = this.settingsRow();
    const rows = new Map(this.db.select().from(platformAiProviderKeys).all().map((row) => [row.provider, row]));
    // Provedores orientados a dados: união do provedor do modelo do catálogo
    // com os provedores já configurados (chave global) no banco — nada de
    // cards fixos de provedores não configurados no JSX/serviço.
    const providerIds: AiGovernanceProviderId[] = [];
    for (const model of aiModelCatalog) {
      if (!providerIds.includes(model.provider)) providerIds.push(model.provider);
    }
    for (const providerId of rows.keys()) {
      if (!providerIds.includes(providerId)) providerIds.push(providerId);
    }
    const providers: PlatformAiProviderDto[] = providerIds.map((providerId) => {
      const row = rows.get(providerId);
      return {
        provider: providerId,
        label: aiGovernanceProviders.find((provider) => provider.id === providerId)?.label ?? providerId,
        enabled: row?.enabled ?? false,
        baseUrl: row?.baseUrl ?? null,
        hasKey: Boolean(row?.apiKeyEncrypted),
        keyHint: row?.apiKeyHint ?? null,
        updatedAt: row?.updatedAt ?? null,
      };
    });
    return {
      embeddedEnabled: settings?.embeddedEnabled ?? true,
      fallbackModel: settings?.fallbackModel ?? null,
      modelsByPlan: normalizeModelsByPlan(settings?.modelsByPlan),
      providers,
      updatedAt: settings?.updatedAt ?? null,
    };
  }

  updateGovernance(actor: UserDto, input: UpdatePlatformAiGovernanceInput): PlatformAiGovernanceDto {
    requireSuperAdmin(actor);
    const current = this.settingsRow();
    const modelsByPlan = input.modelsByPlan
      ? normalizeModelsByPlan({ ...normalizeModelsByPlan(current?.modelsByPlan), ...input.modelsByPlan })
      : normalizeModelsByPlan(current?.modelsByPlan);
    const fallbackModel = input.fallbackModel !== undefined
      ? input.fallbackModel?.trim() || null
      : current?.fallbackModel ?? null;
    const embeddedEnabled = input.embeddedEnabled ?? current?.embeddedEnabled ?? true;
    const now = new Date().toISOString();
    const values = {
      embeddedEnabled,
      fallbackModel,
      modelsByPlan,
      updatedAt: now,
      updatedById: actor.id,
    };
    if (current) {
      this.db.update(platformAiSettings).set(values).where(eq(platformAiSettings.id, SETTINGS_ID)).run();
    } else {
      this.db.insert(platformAiSettings).values({ id: SETTINGS_ID, ...values }).run();
    }
    this.audit.record({
      tenantId: null,
      actorId: actor.id,
      actorName: actor.name,
      action: 'PLATFORM_AI_GOVERNANCE_UPDATED',
      detail: `Governança de IA atualizada (modo=${embeddedEnabled ? 'plataforma' : 'byok'}, fallback=${fallbackModel ?? 'nenhum'}).`,
    });
    return this.getGovernance(actor);
  }

  updateProvider(
    actor: UserDto,
    provider: AiGovernanceProviderId,
    input: UpdatePlatformAiProviderInput,
  ): PlatformAiGovernanceDto {
    requireSuperAdmin(actor);
    const current = this.providerRow(provider);
    const now = new Date().toISOString();
    let apiKeyEncrypted = current?.apiKeyEncrypted ?? null;
    let apiKeyHint = current?.apiKeyHint ?? null;
    if (input.apiKey !== undefined) {
      if (input.apiKey === null) {
        apiKeyEncrypted = null;
        apiKeyHint = null;
      } else {
        try {
          apiKeyEncrypted = encryptApiKey(input.apiKey);
          apiKeyHint = keyHint(input.apiKey);
        } catch {
          throw new BadRequestException({
            statusCode: 400,
            message: 'Criptografia de chaves não configurada no servidor (CAMPAIGN_ENCRYPTION_SECRET).',
          });
        }
      }
    }
    const baseUrl = input.baseUrl !== undefined ? input.baseUrl?.trim() || null : current?.baseUrl ?? null;
    const enabled = input.enabled ?? current?.enabled ?? true;
    if (current) {
      this.db.update(platformAiProviderKeys)
        .set({ apiKeyEncrypted, apiKeyHint, baseUrl, enabled, updatedAt: now })
        .where(eq(platformAiProviderKeys.provider, provider))
        .run();
    } else {
      this.db.insert(platformAiProviderKeys).values({
        provider,
        apiKeyEncrypted,
        apiKeyHint,
        baseUrl,
        enabled,
        updatedAt: now,
      }).run();
    }
    const label = aiGovernanceProviders.find((item) => item.id === provider)?.label ?? provider;
    this.audit.record({
      tenantId: null,
      actorId: actor.id,
      actorName: actor.name,
      action: 'PLATFORM_AI_PROVIDER_UPDATED',
      detail: `Provedor ${label} atualizado (chave ${apiKeyEncrypted ? 'configurada' : 'removida'}, ${enabled ? 'ativo' : 'inativo'}).`,
    });
    return this.getGovernance(actor);
  }

  removeProvider(actor: UserDto, provider: AiGovernanceProviderId): PlatformAiGovernanceDto {
    requireSuperAdmin(actor);
    const current = this.providerRow(provider);
    if (current) {
      this.db.delete(platformAiProviderKeys).where(eq(platformAiProviderKeys.provider, provider)).run();
      const label = aiGovernanceProviders.find((item) => item.id === provider)?.label ?? provider;
      this.audit.record({
        tenantId: null,
        actorId: actor.id,
        actorName: actor.name,
        action: 'PLATFORM_AI_PROVIDER_REMOVED',
        detail: `Chave global do provedor ${label} removida.`,
      });
    }
    return this.getGovernance(actor);
  }

  /** Fallback global (sem checagem de ator): lido pelo AiRunnerService. */
  resolveGlobalFallbackModel(): string | null {
    try {
      return this.settingsRow()?.fallbackModel?.trim() || null;
    } catch {
      return null;
    }
  }

  private settingsRow(): SettingsRow | undefined {
    return this.db.select().from(platformAiSettings).where(eq(platformAiSettings.id, SETTINGS_ID)).get();
  }

  private providerRow(provider: AiGovernanceProviderId): ProviderRow | undefined {
    return this.db.select().from(platformAiProviderKeys).where(eq(platformAiProviderKeys.provider, provider)).get();
  }
}
