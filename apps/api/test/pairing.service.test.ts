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
}) {
  const calls: string[] = [];
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    calls.push(`${method} ${url}`);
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

  it('sem credencial configurada -> erro legível sem chamar o gate', async () => {
    db.update(channelConnections).set({ apiKeyEncrypted: null }).where(eq(channelConnections.id, connId)).run();
    const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await service.getPairingQr(owner, connId);

    expect(result.status).toBe('error');
    expect(result.message).toMatch(/credencial/i);
    expect(fetchMock).not.toHaveBeenCalled();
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
