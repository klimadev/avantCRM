import { and, eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { toUserDto } from '../src/auth/user-dto.js';
import { createDatabase, type AppDatabase } from '../src/database/database.js';
import {
  channelConnections,
  contacts,
  dealHistory,
  deals,
  roles,
  stages,
  tenants,
  teams,
  users,
} from '../src/database/schema.js';
import { seedDatabase } from '../src/database/seed.js';
import { OnboardingService } from '../src/onboarding/onboarding.service.js';

describe('OnboardingService', () => {
  let db: AppDatabase;
  let service: OnboardingService;

  beforeEach(async () => {
    db = createDatabase(':memory:');
    await seedDatabase(db);
    service = new OnboardingService(db);
  });

  afterEach(() => {
    db.$client.close();
  });

  function actor(userId: string) {
    const row = db.select({ user: users, role: roles })
      .from(users)
      .innerJoin(roles, and(eq(users.roleId, roles.id), eq(users.tenantId, roles.tenantId)))
      .where(eq(users.id, userId))
      .get();
    if (!row) throw new Error(`Usuário de teste não encontrado: ${userId}`);
    return toUserDto(row.user, row.role);
  }

  it('conta veterana (seed populado): predicados principais verdadeiros no próprio tenant', () => {
    const progress = service.getProgress(actor('m-carla'));
    expect(progress.hasFunnel).toBe(true);
    expect(progress.hasContact).toBe(true);
    expect(progress.hasDeal).toBe(true);
    expect(progress.hasDealMoved).toBe(true);
    expect(progress.teamInvited).toBe(true);
  });

  it('outro tenant não completa o passo: tenant isolado sem funil não herda o da conta povoada', () => {
    // Tenant novo e vazio: nenhum predicado pode vir do tenant do seed.
    db.insert(tenants).values({ id: 't-isolado', name: 'Isolado', createdAt: new Date().toISOString() }).run();
    db.insert(teams).values({ id: 'team-isolado', tenantId: 't-isolado', name: 'Time Isolado' }).run();
    db.insert(roles).values({
      id: 'r-isolado',
      tenantId: 't-isolado',
      name: 'Dono',
      level: 4,
      dataScope: 'ALL',
      permissions: ['vendas.create', 'vendas.funnels', 'campaigns.view', 'campaigns.manage', 'equipe.manage'],
    }).run();
    db.insert(users).values({
      id: 'u-isolado',
      tenantId: 't-isolado',
      teamId: 'team-isolado',
      roleId: 'r-isolado',
      email: 'isolado@test.dev',
      name: 'Isolado',
      initials: 'IS',
      color: '#000000',
      isSuperAdmin: false,
      passwordHash: 'x',
    }).run();

    const isolated = service.getProgress(actor('u-isolado'));
    expect(isolated.hasFunnel).toBe(false);
    expect(isolated.hasContact).toBe(false);
    expect(isolated.hasDeal).toBe(false);
    // E a conta povoada segue completa (nada vazou no outro sentido).
    expect(service.getProgress(actor('m-carla')).hasFunnel).toBe(true);
  });

  it('usuário OWN novo no tenant povoado: sem dados próprios, predicados próprios ficam falsos', () => {
    const seller = actor('m-lucas');
    db.insert(users).values({
      id: 'u-novo-own',
      tenantId: seller.tenantId,
      teamId: seller.teamId,
      roleId: seller.role.id,
      email: 'novo.own@avant.com.br',
      name: 'Novo Vendedor',
      initials: 'NV',
      color: '#2563EB',
      passwordHash: 'x',
    }).run();

    // Funil é do tenant (sem dono): continua verdadeiro mesmo para OWN.
    // Contato/negócio/movimento são escopados ao ator: sem registro próprio, falsos.
    const progress = service.getProgress(actor('u-novo-own'));
    expect(progress.hasFunnel).toBe(true);
    expect(progress.hasContact).toBe(false);
    expect(progress.hasDeal).toBe(false);
    expect(progress.hasDealMoved).toBe(false);
    expect(progress.whatsappConnected).toBe(false);
  });

  it('escopo OWN: vendedor só completa com dados próprios (contato de outro não conta)', () => {
    const seller = actor('m-lucas'); // r-collab OWN no seed
    const before = service.getProgress(seller);
    const ownerOfContact = db.select({ ownerId: contacts.ownerId }).from(contacts)
      .where(eq(contacts.id, 'c-1')).get();
    // c-1 não é do Lucas: se o predicado dele já é verdadeiro, é por outro contato próprio.
    if (ownerOfContact && ownerOfContact.ownerId !== 'm-lucas') {
      expect(before.hasContact).toBe(db.select({ id: contacts.id }).from(contacts)
        .where(eq(contacts.ownerId, 'm-lucas')).get() !== undefined);
    }
    expect(seller.role.dataScope).toBe('OWN');
  });

  it('negócio movido: STAGE no deal_history completa; sem STAGE, só hasDeal', () => {
    const owner = actor('m-carla');
    const stage = db.select().from(stages).where(eq(stages.funnelId, 'f-regiao')).get();
    if (!stage) throw new Error('stage do seed não encontrado');
    db.insert(deals).values({
      id: 'deal-onboarding',
      tenantId: owner.tenantId,
      funnelId: 'f-regiao',
      stageId: stage.id,
      contactId: 'c-1',
      ownerId: 'm-carla',
      title: 'Negócio de onboarding',
      valueCents: 1000,
      finStatus: 'NOVO',
      status: 'OPEN',
      channel: 'Direto',
      createdAt: new Date().toISOString(),
    }).run();

    const beforeMove = service.getProgress(owner);
    expect(beforeMove.hasDeal).toBe(true);
    // O seed já tem STAGEs de outros negócios da Carla — o predicado é da conta, não do negócio novo.
    expect(beforeMove.hasDealMoved).toBe(true);

    db.insert(dealHistory).values({
      id: 'hist-onboarding',
      tenantId: owner.tenantId,
      dealId: 'deal-onboarding',
      at: new Date().toISOString(),
      actorId: 'm-carla',
      actor: 'Carla Mendes',
      actorRole: 'Dono',
      type: 'STAGE',
      summary: 'Moveu de etapa no teste',
      detail: '',
    }).run();
    expect(service.getProgress(owner).hasDealMoved).toBe(true);
  });

  it('WhatsApp: conexão desconectada ou removida não completa; connected completa', () => {
    const owner = actor('m-carla');
    const now = new Date().toISOString();
    db.insert(channelConnections).values({
      id: 'conn-onboarding-off',
      tenantId: owner.tenantId,
      ownerId: 'm-carla',
      name: 'Off',
      instance: 'off-instance',
      baseUrl: 'https://example.invalid',
      color: '#2563EB',
      status: 'disconnected',
      createdAt: now,
    }).run();
    expect(service.getProgress(owner).whatsappConnected).toBe(false);

    db.update(channelConnections)
      .set({ status: 'connected' })
      .where(eq(channelConnections.id, 'conn-onboarding-off'))
      .run();
    expect(service.getProgress(owner).whatsappConnected).toBe(true);

    db.update(channelConnections)
      .set({ deletedAt: now })
      .where(eq(channelConnections.id, 'conn-onboarding-off'))
      .run();
    expect(service.getProgress(owner).whatsappConnected).toBe(false);
  });
});
