import { NotFoundException } from '@nestjs/common';
import type { UserDto } from '@avantcrm/contracts';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toUserDto } from '../src/auth/user-dto.js';
import { encryptApiKey } from '../src/common/crypto.js';
import { CampaignsService } from '../src/crm/campaigns.service.js';
import { createDatabase, type AppDatabase } from '../src/database/database.js';
import { channelConnections, roles, users } from '../src/database/schema.js';
import { seedDatabase } from '../src/database/seed.js';

// Fakes nomeados dos endpoints reais do Baileygate (contrato em
// baileygate-pairing.ts): nenhum teste chama o gate real.
function fakeGate(overrides: {
  instance?: unknown;
  qrSvg?: string;
  qrStatus?: number;
  pairingCode?: { code?: unknown };
  pairingStatus?: number;
  /** GET vira 404 na 1ª leitura e existe após o POST (provisionamento). */
  missingUntilCreated?: boolean;
  createStatus?: number;
}) {
  const calls: string[] = [];
  let created = false;
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    calls.push(`${method} ${url}`);
    if (method === 'POST' && url.endsWith('/v1/instances')) {
      created = true;
      const status = overrides.createStatus ?? 201;
      return new Response(JSON.stringify({ instance: 'main', status: 'connecting' }), { status });
    }
    if (url.includes('/pairing-code')) {
      const status = overrides.pairingStatus ?? 200;
      return new Response(JSON.stringify(overrides.pairingCode ?? { code: 'FBAJ4LBZ' }), { status });
    }
    if (url.includes('/qr?')) {
      const status = overrides.qrStatus ?? 200;
      return new Response(overrides.qrSvg ?? '<svg viewBox="0 0 10 10"></svg>', {
        status,
        headers: { 'Content-Type': 'image/svg+xml' },
      });
    }
    if (url.includes('/v1/instances/')) {
      if (overrides.missingUntilCreated && !created) {
        return new Response(JSON.stringify({ error: 'not found' }), { status: 404 });
      }
      return new Response(JSON.stringify(overrides.instance ?? { instance: 'main', status: 'connecting' }), { status: 200 });
    }
    return new Response('{}', { status: 404 });
  });
  return { fetchMock, calls };
}

describe('Pairing (Baileygate adapter via CampaignsService)', () => {
  let db: AppDatabase;
  let service: CampaignsService;
  let owner: UserDto;
  let seller: UserDto;
  let connId: string;

  beforeEach(async () => {
    process.env.CAMPAIGN_ENCRYPTION_SECRET = 'test-secret-key-for-testing-only-32chars!!';
    delete process.env.BAILEYGATE_DEFAULT_API_KEY;
    db = createDatabase(':memory:');
    await seedDatabase(db);
    service = new CampaignsService(db);

    const ownerRole = db.select().from(roles).where(eq(roles.name, 'Dono (OWNER)')).get()!;
    const sellerRole = db.select().from(roles).where(eq(roles.name, 'Colaborador')).get()!;
    const ownerUser = db.select().from(users).where(eq(users.roleId, ownerRole.id)).get()!;
    const sellerUser = db.select().from(users).where(eq(users.roleId, sellerRole.id)).get()!;
    owner = toUserDto(ownerUser, ownerRole);
    seller = toUserDto(sellerUser, sellerRole);

    // Conexão sem fetch: insere direto (o createConnection chamaria o gate).
    connId = 'conn-pairing-1';
    db.insert(channelConnections).values({
      id: connId,
      tenantId: owner.tenantId,
      ownerId: owner.id,
      name: 'Principal',
      instance: 'main',
      baseUrl: 'https://baileygate.test',
      apiKeyEncrypted: encryptApiKey('gate-secret-key'),
      phone: null,
      color: '#2563EB',
      status: 'disconnected',
      createdAt: '2025-01-01T00:00:00.000Z',
    }).run();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    db.$client.close();
  });

  it('provisiona a instância no gate quando ela ainda não existe (404 -> POST -> QR)', async () => {
    const { fetchMock, calls } = fakeGate({
      missingUntilCreated: true,
      instance: { instance: 'main', status: 'connecting', qr: '2@raw-qr-text' },
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await service.getPairingQr(owner, connId);

    expect(result.status).toBe('qr');
    expect(result.qrSvg).toContain('<svg');
    expect(calls.some((c) => c.startsWith('POST ') && c.endsWith('/v1/instances'))).toBe(true);
  });

  it('nome de instância em uso no gate (POST 409) -> erro legível imediato, sem QR', async () => {
    const { fetchMock } = fakeGate({ missingUntilCreated: true, createStatus: 409 });
    vi.stubGlobal('fetch', fetchMock);

    const result = await service.getPairingQr(owner, connId);

    expect(result.status).toBe('error');
    expect(result.retryable).toBe(false);
    expect(result.message).toMatch(/já está em uso/i);
  });

  it('status de instância ainda não provisionada -> preparando (retryable), sem 404 cru', async () => {
    const { fetchMock } = fakeGate({ missingUntilCreated: true });
    vi.stubGlobal('fetch', fetchMock);

    const result = await service.getPairingStatus(owner, connId);

    expect(result.status).toBe('error');
    expect(result.retryable).toBe(true);
    expect(result.message).toMatch(/Preparando/i);
  });

  it('normaliza gate connecting+qr bruto -> contrato interno qr com SVG e expiração', async () => {
    const { fetchMock } = fakeGate({
      instance: { instance: 'main', status: 'connecting', qr: '2@raw-qr-text' },
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await service.getPairingQr(owner, connId);

    expect(result.status).toBe('qr');
    expect(result.qrSvg).toContain('<svg');
    expect(result.expiresAt).toBeTruthy();
    expect(new Date(result.expiresAt!).getTime()).toBeGreaterThan(Date.now());
    expect(JSON.stringify(result)).not.toContain('gate-secret-key');
    const row = db.select().from(channelConnections).where(eq(channelConnections.id, connId)).get()!;
    expect(row.status).toBe('connecting');
  });

  it('normaliza gate connecting sem QR -> pede o SVG (espera) e devolve qr', async () => {
    const { fetchMock, calls } = fakeGate({ instance: { instance: 'main', status: 'connecting' } });
    vi.stubGlobal('fetch', fetchMock);

    const result = await service.getPairingQr(owner, connId);

    expect(result.status).toBe('qr');
    expect(calls.some((c) => c.includes('format=svg'))).toBe(true);
  });

  it('gate connected -> contrato connected, sem SVG, e persiste connected', async () => {
    const { fetchMock } = fakeGate({
      instance: { instance: 'main', status: 'connected', phone: '5511999999999' },
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await service.getPairingQr(owner, connId);

    expect(result).toMatchObject({ status: 'connected', phone: '5511999999999' });
    expect(result.qrSvg).toBeUndefined();
    const row = db.select().from(channelConnections).where(eq(channelConnections.id, connId)).get()!;
    expect(row.status).toBe('connected');
    expect(row.phone).toBe('5511999999999');
  });

  it('gate sem QR dentro do timeout (409) -> desconectado com próximo passo legível', async () => {
    const { fetchMock } = fakeGate({
      instance: { instance: 'main', status: 'disconnected' },
      qrStatus: 409,
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await service.getPairingQr(owner, connId);

    expect(result.status).toBe('disconnected');
    expect(result.message).toMatch(/QR|Gerar/i);
    expect(result.message).not.toMatch(/stack|Baileygate respondeu \d+/i);
  });

  it('gate indisponível (fetch rejeita) -> erro pt-BR legível, sem vazar stack nem chave', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('ECONNREFUSED secret gate-secret-key'); }));

    const result = await service.getPairingQr(owner, connId);

    expect(result.status).toBe('error');
    expect(result.message).toMatch(/não respondeu/i);
    expect(JSON.stringify(result)).not.toContain('gate-secret-key');
    expect(JSON.stringify(result)).not.toContain('ECONNREFUSED');
  });

  it('escopo: outra conta (OWN) não pede QR de conexão alheia nem lê status', async () => {
    const { fetchMock, calls } = fakeGate({});
    vi.stubGlobal('fetch', fetchMock);

    await expect(service.getPairingQr(seller, connId)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.getPairingStatus(seller, connId)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.getPairingCode(seller, connId, '11 99999-9999')).rejects.toBeInstanceOf(NotFoundException);
    expect(calls).toHaveLength(0);
  });

  it('status leve: polling só consulta a instância e reflete connected', async () => {
    const { fetchMock, calls } = fakeGate({
      instance: { instance: 'main', status: 'connected', phone: '5511888888888' },
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await service.getPairingStatus(owner, connId);

    expect(result).toMatchObject({ status: 'connected', phone: '5511888888888' });
    expect(calls.some((c) => c.includes('/qr'))).toBe(false);
  });

  it('getPairingStatus: gate disconnected persiste disconnected e limpa telefone da sessão (logout remoto)', async () => {
    db.update(channelConnections)
      .set({ status: 'connected', phone: '5511999999999' })
      .where(eq(channelConnections.id, connId))
      .run();

    const { fetchMock } = fakeGate({
      instance: { instance: 'main', status: 'disconnected', phone: null },
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await service.getPairingStatus(owner, connId);
    expect(result.status).toBe('disconnected');
    expect(result.phone).toBeNull();

    const row = db.select().from(channelConnections).where(eq(channelConnections.id, connId)).get()!;
    expect(row.status).toBe('disconnected');
    expect(row.phone).toBeNull();
  });

  it('pairing-code: emite código agrupado, marca o estado local e o status passa a pairing', async () => {
    const { fetchMock } = fakeGate({
      instance: { instance: 'main', status: 'connecting' },
      pairingCode: { code: 'FBAJ4LBZ' },
    });
    vi.stubGlobal('fetch', fetchMock);

    const issued = await service.getPairingCode(owner, connId, '11 99999-9999');
    expect(issued).toMatchObject({ status: 'pairing', code: 'FBAJ-4LBZ', phone: '5511999999999' });
    expect(JSON.stringify(issued)).not.toContain('gate-secret-key');

    const status = await service.getPairingStatus(owner, connId);
    expect(status.status).toBe('pairing');
  });

  it('sem credencial em lugar nenhum do servidor -> erro legível sem chamar o gate', async () => {
    // Único cenário de erro: nem a conexão, nem outra conexão, nem a env têm chave.
    db.update(channelConnections).set({ apiKeyEncrypted: null }).run();
    const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await service.getPairingQr(owner, connId);

    expect(result.status).toBe('error');
    expect(result.message).toMatch(/credencial/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('auto-configuração no 1º uso: conexão sem chave herda a chave do servidor e persiste', async () => {
    // Conexão legada sem credencial (o caso real do print); outra conexão do
    // mesmo tenant já tem a chave do gate salva — nada na env.
    db.insert(channelConnections).values({
      id: 'conn-legacy',
      tenantId: owner.tenantId,
      ownerId: owner.id,
      name: 'Legada sem chave',
      instance: 'legacy',
      baseUrl: 'https://baileygate.test',
      apiKeyEncrypted: null,
      phone: null,
      color: '#2563EB',
      status: 'disconnected',
      createdAt: '2025-01-01T00:00:00.000Z',
    }).run();
    const { fetchMock } = fakeGate({ instance: { instance: 'legacy', status: 'connected', phone: '5511888888888' } });
    vi.stubGlobal('fetch', fetchMock);

    const result = await service.getPairingQr(owner, 'conn-legacy');

    expect(result).toMatchObject({ status: 'connected', phone: '5511888888888' });
    expect(JSON.stringify(result)).not.toContain('gate-secret-key');
    const row = db.select().from(channelConnections).where(eq(channelConnections.id, 'conn-legacy')).get()!;
    expect(row.apiKeyEncrypted).toBeTruthy();
    expect(encryptApiKey('gate-secret-key')).not.toBe(row.apiKeyEncrypted);
  });

  it('retryable: 409 sem QR e 5xx são transitórios; credencial/instância são erro imediato', async () => {
    const gate409 = fakeGate({ instance: { instance: 'main', status: 'disconnected' }, qrStatus: 409 });
    vi.stubGlobal('fetch', gate409.fetchMock);
    const r409 = await service.getPairingQr(owner, connId);
    expect(r409).toMatchObject({ status: 'disconnected', retryable: true });

    const gate500 = fakeGate({ instance: { instance: 'main', status: 'connecting', qr: '2@x' }, qrStatus: 500 });
    vi.stubGlobal('fetch', gate500.fetchMock);
    const r500 = await service.getPairingQr(owner, connId);
    expect(r500).toMatchObject({ status: 'error', retryable: true });

    const down = vi.fn(async () => { throw new Error('ECONNREFUSED'); });
    vi.stubGlobal('fetch', down);
    const rDown = await service.getPairingQr(owner, connId);
    expect(rDown).toMatchObject({ status: 'error', retryable: true });

    // Sem credencial em lugar nenhum: erro imediato, não-retryable, sem chamar o gate.
    db.update(channelConnections).set({ apiKeyEncrypted: null }).run();
    const noFetch = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', noFetch);
    const rKey = await service.getPairingQr(owner, connId);
    expect(rKey).toMatchObject({ status: 'error', retryable: false });
    expect(noFetch).not.toHaveBeenCalled();
  });

  it('dedupe: pedidos simultâneos ao mesmo QR compartilham 1 chamada ao gate', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const calls: string[] = [];
    const fetchMock = vi.fn(async (url: string) => {
      calls.push(url);
      if (url.includes('/qr?')) {
        await gate;
        return new Response('<svg viewBox="0 0 10 10"></svg>', { status: 200, headers: { 'Content-Type': 'image/svg+xml' } });
      }
      return new Response(JSON.stringify({ instance: 'main', status: 'connecting', qr: '2@raw' }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const p1 = service.getPairingQr(owner, connId);
    const p2 = service.getPairingQr(owner, connId);
    const p3 = service.getPairingQr(owner, connId);
    release();
    const [a, b, c] = await Promise.all([p1, p2, p3]);

    expect(a.status).toBe('qr');
    expect(b).toEqual(a);
    expect(c).toEqual(a);
    expect(calls.filter((u) => u.includes('/qr?'))).toHaveLength(1);
    expect(calls.filter((u) => u.endsWith('/v1/instances/main'))).toHaveLength(1);
  });

  it('versão/rotação: version muda quando o payload do QR muda; rotatedAt presente', async () => {
    vi.stubGlobal('fetch', fakeGate({ instance: { instance: 'main', status: 'connecting', qr: '2@raw-A' } }).fetchMock);
    const first = await service.getPairingQr(owner, connId);
    expect(first.status).toBe('qr');
    expect(first.version).toBeTruthy();
    expect(first.rotatedAt).toBeTruthy();
    expect(new Date(first.expiresAt!).getTime() - new Date(first.rotatedAt!).getTime()).toBe(25_000);

    vi.stubGlobal('fetch', fakeGate({ instance: { instance: 'main', status: 'connecting', qr: '2@raw-B' } }).fetchMock);
    const second = await service.getPairingQr(owner, connId);
    expect(second.version).toBeTruthy();
    expect(second.version).not.toBe(first.version);
    // Mesmo payload de novo: mesma versão (estável).
    const third = await service.getPairingQr(owner, connId);
    expect(third.version).toBe(second.version);
  });

  it('expirado pede novo QR: repetir a chamada apenas busca o QR de novo (nunca cria instância)', async () => {
    const { fetchMock, calls } = fakeGate({
      instance: { instance: 'main', status: 'connecting', qr: '2@raw' },
    });
    vi.stubGlobal('fetch', fetchMock);

    await service.getPairingQr(owner, connId);
    const second = await service.getPairingQr(owner, connId);

    expect(second.status).toBe('qr');
    expect(calls.filter((c) => c.startsWith('POST') && c.includes('/v1/instances'))).toHaveLength(0);
    expect(calls.filter((c) => c.includes('/qr?'))).toHaveLength(2);
  });
});
