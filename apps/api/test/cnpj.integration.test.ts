import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { CnpjIntegrationService } from '../src/integrations/cnpj-integration.service.js';

const VALID_CNPJ = '06990590000123';
const MASKED_CNPJ = '06.990.590/0001-23';
const OTHER_VALID_CNPJ = '11222333000181';

const brasilApiPayload = {
  cnpj: MASKED_CNPJ,
  razao_social: 'Empresa Brasil Ltda',
  nome_fantasia: 'Brasil',
  cnae_fiscal: 6201501,
  cnae_fiscal_descricao: 'Desenvolvimento de programas de computador sob encomenda',
  descricao_situacao_cadastral: 'ATIVA',
};

const receitaWsPayload = {
  cnpj: VALID_CNPJ,
  nome: 'Empresa Receita Ltda',
  fantasia: 'Receita',
  atividade_principal: [{
    code: '62.01-5-01',
    text: 'Desenvolvimento de programas de computador sob encomenda',
  }],
  situacao: 'ATIVA',
};

const minhaReceitaPayload = {
  cnpj: VALID_CNPJ,
  razao_social: 'Empresa Minha Receita Ltda',
  nome_fantasia: 'Minha Receita',
  cnae_fiscal: 6201501,
  cnae_fiscal_descricao: 'Desenvolvimento de programas de computador sob encomenda',
  descricao_situacao_cadastral: 'Ativa',
};

function json(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('Consulta CNPJ', () => {
  let service: CnpjIntegrationService;
  let fetchMock: Mock<typeof fetch>;

  beforeEach(() => {
    service = new CnpjIntegrationService();
    fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('rejeita formato e dígitos verificadores inválidos sem qualquer rede', async () => {
    for (const cnpj of ['0699059000012', '069905900001230', '06.990.590/0001-24', '00.000.000/0000-00']) {
      await expect(service.lookup(cnpj)).rejects.toMatchObject({
        status: 400,
        response: { code: 'CNPJ_INVALID' },
      });
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('normaliza BrasilAPI e consulta somente URL fixa sem redirects', async () => {
    fetchMock.mockResolvedValue(json(brasilApiPayload));

    await expect(service.lookup(MASKED_CNPJ)).resolves.toEqual({
      razaoSocial: 'Empresa Brasil Ltda',
      nomeFantasia: 'Brasil',
      cnaePrincipal: {
        codigo: '6201501',
        descricao: 'Desenvolvimento de programas de computador sob encomenda',
      },
      segmento: 'Desenvolvimento de programas de computador sob encomenda',
      situacaoCadastral: 'ATIVA',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      `https://brasilapi.com.br/api/cnpj/v1/${VALID_CNPJ}`,
      expect.objectContaining({ redirect: 'error' }),
    );
  });

  it('usa ReceitaWS como fallback e normaliza atividade_principal', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(json(receitaWsPayload));

    await expect(service.lookup(VALID_CNPJ)).resolves.toEqual({
      razaoSocial: 'Empresa Receita Ltda',
      nomeFantasia: 'Receita',
      cnaePrincipal: {
        codigo: '6201501',
        descricao: 'Desenvolvimento de programas de computador sob encomenda',
      },
      segmento: 'Desenvolvimento de programas de computador sob encomenda',
      situacaoCadastral: 'ATIVA',
    });
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      `https://brasilapi.com.br/api/cnpj/v1/${VALID_CNPJ}`,
      `https://www.receitaws.com.br/v1/cnpj/${VALID_CNPJ}`,
    ]);
  });

  it('usa MinhaReceita como terceiro provedor e normaliza sua resposta', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(new Response(null, { status: 429 }))
      .mockResolvedValueOnce(json(minhaReceitaPayload));

    await expect(service.lookup(VALID_CNPJ)).resolves.toMatchObject({
      razaoSocial: 'Empresa Minha Receita Ltda',
      nomeFantasia: 'Minha Receita',
      cnaePrincipal: { codigo: '6201501' },
      situacaoCadastral: 'ATIVA',
    });
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      `https://brasilapi.com.br/api/cnpj/v1/${VALID_CNPJ}`,
      `https://www.receitaws.com.br/v1/cnpj/${VALID_CNPJ}`,
      `https://minhareceita.org/${VALID_CNPJ}`,
    ]);
  });

  it('retorna 404 quando todos os provedores não encontram o CNPJ', async () => {
    fetchMock.mockImplementation(async () => new Response(null, { status: 404 }));

    await expect(service.lookup(VALID_CNPJ)).rejects.toMatchObject({
      status: 404,
      response: { code: 'CNPJ_NOT_FOUND' },
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('retorna 429 quando limite é a falha relevante', async () => {
    fetchMock.mockImplementation(async () => new Response(null, { status: 429 }));

    await expect(service.lookup(VALID_CNPJ)).rejects.toMatchObject({
      status: 429,
      response: { code: 'CNPJ_RATE_LIMITED' },
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('retorna 503 para respostas inválidas e não as coloca no cache', async () => {
    fetchMock.mockImplementation(async () => json({ cnpj: VALID_CNPJ, nome: 'sem CNAE' }));
    await expect(service.lookup(VALID_CNPJ)).rejects.toMatchObject({
      status: 503,
      response: { code: 'CNPJ_UNAVAILABLE' },
    });

    fetchMock.mockReset();
    fetchMock.mockResolvedValue(json(brasilApiPayload));
    await expect(service.lookup(VALID_CNPJ)).resolves.toMatchObject({ razaoSocial: 'Empresa Brasil Ltda' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('não aceita nem cacheia dados retornados para outro CNPJ', async () => {
    fetchMock
      .mockResolvedValueOnce(json({ ...brasilApiPayload, cnpj: OTHER_VALID_CNPJ }))
      .mockResolvedValueOnce(json({ ...receitaWsPayload, cnpj: OTHER_VALID_CNPJ }))
      .mockResolvedValueOnce(json({ ...minhaReceitaPayload, cnpj: OTHER_VALID_CNPJ }))
      .mockResolvedValueOnce(json(brasilApiPayload));

    await expect(service.lookup(VALID_CNPJ)).rejects.toMatchObject({ status: 503 });
    await expect(service.lookup(VALID_CNPJ)).resolves.toMatchObject({ razaoSocial: 'Empresa Brasil Ltda' });
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('interrompe cada tentativa em 5 segundos e responde 503 após timeouts', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation((_url: string | URL | Request, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      const signal = init?.signal;
      if (!signal) throw new Error('AbortSignal ausente');
      signal.addEventListener('abort', () => reject(new Error('Requisição abortada')), { once: true });
    }));

    const request = service.lookup(VALID_CNPJ);
    const rejection = expect(request).rejects.toMatchObject({
      status: 503,
      response: { code: 'CNPJ_UNAVAILABLE' },
    });
    await vi.runAllTimersAsync();
    await rejection;
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('mantém o timeout ativo enquanto response.json() está pendente', async () => {
    vi.useFakeTimers();
    const signals: AbortSignal[] = [];
    fetchMock.mockImplementation(async (_url: string | URL | Request, init?: RequestInit) => {
      const signal = init?.signal;
      if (!signal) throw new Error('AbortSignal ausente');
      signals.push(signal);
      const response = json(brasilApiPayload);
      vi.spyOn(response, 'json').mockImplementation(() => new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(new Error('Requisição abortada')), { once: true });
      }));
      return response;
    });

    const request = service.lookup(VALID_CNPJ);
    const rejection = expect(request).rejects.toMatchObject({
      status: 503,
      response: { code: 'CNPJ_UNAVAILABLE' },
    });
    await vi.advanceTimersByTimeAsync(5_000);
    expect(signals[0]?.aborted).toBe(true);
    await vi.runAllTimersAsync();
    await rejection;
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('reutiliza cache durante o TTL e consulta novamente após expirar', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime('2026-12-01T12:00:00.000Z');
    fetchMock.mockImplementation(async () => json(brasilApiPayload));

    const first = await service.lookup(VALID_CNPJ);
    expect(await service.lookup(VALID_CNPJ)).toEqual(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    vi.setSystemTime(Date.now() + 300_001);
    expect(await service.lookup(VALID_CNPJ)).toEqual(first);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
