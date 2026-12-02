import {
  BadRequestException,
  HttpException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { cnpjLookupParamsSchema, type CnpjIntegrationDto } from '@avantcrm/contracts';
import { z } from 'zod';

const CACHE_TTL_MS = 5 * 60_000;
const CACHE_MAX_ENTRIES = 100;
const REQUEST_TIMEOUT_MS = 5_000;

const providers = [
  { kind: 'brasilapi', url: (cnpj: string) => `https://brasilapi.com.br/api/cnpj/v1/${cnpj}` },
  { kind: 'receitaws', url: (cnpj: string) => `https://www.receitaws.com.br/v1/cnpj/${cnpj}` },
  { kind: 'minhareceita', url: (cnpj: string) => `https://minhareceita.org/${cnpj}` },
] as const;

type ProviderKind = (typeof providers)[number]['kind'];

type CacheEntry = { value: CnpjIntegrationDto; expiresAt: number };

const brasilApiSchema = z.object({
  cnpj: z.string(),
  razao_social: z.string().nullish(),
  nome: z.string().nullish(),
  nome_fantasia: z.string().nullish(),
  fantasia: z.string().nullish(),
  cnae_fiscal: z.union([z.string(), z.number()]),
  cnae_fiscal_descricao: z.string(),
  descricao_situacao_cadastral: z.string().nullish(),
  situacao: z.string().nullish(),
});

const receitaWsSchema = z.object({
  cnpj: z.string(),
  nome: z.string(),
  fantasia: z.string().nullish(),
  atividade_principal: z.array(z.object({
    code: z.union([z.string(), z.number()]),
    text: z.string(),
  })).min(1),
  situacao: z.string(),
});

function hasValidCheckDigits(cnpj: string): boolean {
  if (/^(\d)\1{13}$/.test(cnpj)) return false;
  const calculate = (length: number): number => {
    let factor = length - 7;
    let sum = 0;
    for (let index = 0; index < length; index += 1) {
      sum += Number(cnpj[index]) * factor;
      factor = factor === 2 ? 9 : factor - 1;
    }
    const remainder = sum % 11;
    return remainder < 2 ? 0 : 11 - remainder;
  };
  return calculate(12) === Number(cnpj[12]) && calculate(13) === Number(cnpj[13]);
}

function normalizeProviderPayload(kind: ProviderKind, payload: unknown, expectedCnpj: string): CnpjIntegrationDto | null {
  let razaoSocial = '';
  let nomeFantasia = '';
  let codigo = '';
  let descricao = '';
  let situacaoCadastral = '';

  if (kind === 'receitaws') {
    const parsed = receitaWsSchema.safeParse(payload);
    if (!parsed.success || parsed.data.cnpj.replace(/\D/g, '') !== expectedCnpj) return null;
    const data = parsed.data;
    const cnae = data.atividade_principal[0];
    if (!cnae) return null;
    razaoSocial = data.nome.trim();
    nomeFantasia = data.fantasia?.trim() ?? '';
    codigo = String(cnae.code).replace(/\D/g, '');
    descricao = cnae.text.trim();
    situacaoCadastral = data.situacao.trim().toUpperCase();
  } else {
    const parsed = brasilApiSchema.safeParse(payload);
    if (!parsed.success || parsed.data.cnpj.replace(/\D/g, '') !== expectedCnpj) return null;
    const data = parsed.data;
    razaoSocial = (data.razao_social ?? data.nome)?.trim() ?? '';
    nomeFantasia = (data.nome_fantasia ?? data.fantasia)?.trim() ?? '';
    codigo = String(data.cnae_fiscal).replace(/\D/g, '');
    descricao = data.cnae_fiscal_descricao.trim();
    situacaoCadastral = (data.descricao_situacao_cadastral ?? data.situacao)?.trim().toUpperCase() ?? '';
  }

  if (!razaoSocial || !codigo || !descricao || !situacaoCadastral) return null;
  return {
    razaoSocial,
    nomeFantasia,
    cnaePrincipal: { codigo, descricao },
    segmento: descricao,
    situacaoCadastral,
  };
}

@Injectable()
export class CnpjIntegrationService {
  private readonly cache = new Map<string, CacheEntry>();

  async lookup(value: string): Promise<CnpjIntegrationDto> {
    const parsed = cnpjLookupParamsSchema.safeParse({ cnpj: value });
    if (!parsed.success || !hasValidCheckDigits(parsed.data.cnpj)) {
      throw new BadRequestException({
        statusCode: 400,
        message: 'CNPJ inválido. Informe 14 dígitos e verificadores válidos.',
        code: 'CNPJ_INVALID',
      });
    }
    const cnpj = parsed.data.cnpj;
    const cached = this.cache.get(cnpj);
    if (cached) {
      if (cached.expiresAt > Date.now()) return cached.value;
      this.cache.delete(cnpj);
    }

    let notFound = false;
    let rateLimited = false;
    let unavailable = false;
    for (const provider of providers) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      try {
        const response = await fetch(provider.url(cnpj), {
          signal: controller.signal,
          redirect: 'error',
          headers: { accept: 'application/json' },
        });
        if (response.status === 404) {
          notFound = true;
          continue;
        }
        if (response.status === 429) {
          rateLimited = true;
          continue;
        }
        if (!response.ok) {
          unavailable = true;
          continue;
        }
        const normalized = normalizeProviderPayload(provider.kind, await response.json(), cnpj);
        if (!normalized) {
          unavailable = true;
          continue;
        }
        this.store(cnpj, normalized);
        return normalized;
      } catch {
        unavailable = true;
      } finally {
        clearTimeout(timeout);
      }
    }

    if (rateLimited) {
      throw new HttpException({
        statusCode: 429,
        message: 'Os provedores de CNPJ atingiram o limite de consultas. Tente novamente mais tarde.',
        code: 'CNPJ_RATE_LIMITED',
      }, 429);
    }
    if (notFound && !unavailable) {
      throw new NotFoundException({
        statusCode: 404,
        message: 'CNPJ não encontrado nos provedores consultados.',
        code: 'CNPJ_NOT_FOUND',
      });
    }
    throw new ServiceUnavailableException({
      statusCode: 503,
      message: 'Não foi possível consultar o CNPJ no momento. Tente novamente mais tarde.',
      code: 'CNPJ_UNAVAILABLE',
    });
  }

  private store(cnpj: string, value: CnpjIntegrationDto): void {
    this.cache.delete(cnpj);
    if (this.cache.size >= CACHE_MAX_ENTRIES) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    this.cache.set(cnpj, { value, expiresAt: Date.now() + CACHE_TTL_MS });
  }
}
