import { Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type {
  AcceptInviteResultDto,
  ApiErrorDto,
  InvitePreviewDto,
  InviteValidationDto,
  RegistrationResultDto,
} from '@avantcrm/contracts';
import cookieParser from 'cookie-parser';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AuthService } from '../src/auth/auth.service.js';
import { verifyPassword } from '../src/auth/password.js';
import { AuditService } from '../src/common/audit.service.js';
import { QuotaService } from '../src/common/quota.service.js';
import { createDatabase, type AppDatabase } from '../src/database/database.js';
import { invites, roles, tenants, users } from '../src/database/schema.js';
import { seedDatabase } from '../src/database/seed.js';
import { InvitesController } from '../src/registration/invites.controller.js';
import { RegistrationController } from '../src/registration/registration.controller.js';
import { RegistrationService } from '../src/registration/registration.service.js';

const password = 'senha-segura-123';

function seedInvite(token: string) {
  return dbFixture.select().from(invites).where(eq(invites.token, token)).get()!;
}

let dbFixture: AppDatabase;
let authHttp: AuthService;
let registrationHttp: RegistrationService;

@Module({
  controllers: [RegistrationController, InvitesController],
  providers: [
    { provide: RegistrationService, useFactory: () => registrationHttp },
    { provide: AuthService, useFactory: () => authHttp },
  ],
})
class RegistrationHttpTestModule {}

describe('RegistrationService — aceite de convite', () => {
  let registration: RegistrationService;
  let auth: AuthService;

  beforeEach(async () => {
    dbFixture = createDatabase(':memory:');
    await seedDatabase(dbFixture);
    const audit = new AuditService(dbFixture);
    registration = new RegistrationService(dbFixture, new QuotaService(dbFixture));
    auth = new AuthService(dbFixture, audit);
  });

  afterEach(() => dbFixture.$client.close());

  it('mantém o retorno legado, cria os três presets e autentica a senha da empresa', async () => {
    const invite = seedInvite('demo-convite-empresa');

    const result = await registration.accept(invite.token, { name: 'Responsável Empresa', password });

    expect(result).toEqual({ ok: true, email: invite.email ?? '', tenantId: expect.any(String) as string });
    const createdRoles = dbFixture.select().from(roles).where(eq(roles.tenantId, result.tenantId!)).all();
    expect(createdRoles.map((role) => role.name).sort()).toEqual(['Dono', 'Gerente Comercial', 'Vendedor / SDR'].sort());

    const session = await auth.login({ email: invite.email ?? '', password });
    expect(session.user).toMatchObject({ email: invite.email ?? '', name: 'Responsável Empresa', tenantId: result.tenantId });
    expect(auth.authenticate(session.token).id).toBe(session.user.id);
  });

  it('convite legado com plano fora do enum cria tenant no plano padrão válido', async () => {
    const invite = seedInvite('demo-convite-empresa');
    dbFixture.update(invites).set({ plan: '90' as never }).where(eq(invites.id, invite.id)).run();

    const result = await registration.accept(invite.token, { name: 'Responsável Empresa', password });

    expect(dbFixture.select().from(tenants).where(eq(tenants.id, result.tenantId!)).get()!.plan).toBe('Starter');
  });

  it('retorna 404 para token inválido e 410 para expirado ou já utilizado', async () => {
    await expect(registration.accept('token-inexistente', { name: 'Novo Usuário', password }))
      .rejects.toMatchObject({ status: 404, response: { code: 'TOKEN_INVALID' } });

    const expired = seedInvite('demo-convite-equipe');
    dbFixture.update(invites).set({ expiresAt: new Date(Date.now() - 1).toISOString() })
      .where(eq(invites.id, expired.id)).run();
    await expect(registration.accept(expired.token, { name: 'Novo Usuário', password }))
      .rejects.toMatchObject({ status: 410, response: { code: 'TOKEN_EXPIRED' } });

    dbFixture.update(invites).set({ expiresAt: new Date(Date.now() + 60_000).toISOString(), acceptedAt: null })
      .where(eq(invites.id, expired.id)).run();
    await registration.accept(expired.token, { name: 'Novo Usuário', password });
    await expect(registration.accept(expired.token, { name: 'Outro Usuário', password }))
      .rejects.toMatchObject({ status: 410, response: { code: 'TOKEN_EXPIRED' } });
    expect(dbFixture.select({ id: users.id }).from(users).where(eq(users.email, expired.email ?? '')).all()).toHaveLength(1);
  });

  it('permite apenas um vencedor em dois aceites concorrentes', async () => {
    const invite = seedInvite('demo-convite-equipe');

    const results = await Promise.allSettled([
      registration.accept(invite.token, { name: 'Primeiro Usuário', password }),
      registration.accept(invite.token, { name: 'Segundo Usuário', password }),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.filter((result) => result.status === 'rejected');
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toMatchObject({ status: 410, response: { code: 'TOKEN_EXPIRED' } });
    expect(dbFixture.select({ id: users.id }).from(users).where(eq(users.email, invite.email ?? '')).all()).toHaveLength(1);
  });
});

describe('HTTP — validação e aceite de convites', () => {
  let app: INestApplication;
  let httpServer: Parameters<typeof request>[0];
  let previousNodeEnv: string | undefined;
  let previousSeedPassword: string | undefined;

  beforeEach(async () => {
    previousNodeEnv = process.env.NODE_ENV;
    previousSeedPassword = process.env.SEED_DEMO_PASSWORD;
    process.env.NODE_ENV = 'test';
    process.env.SEED_DEMO_PASSWORD = 'avant2026';

    dbFixture = createDatabase(':memory:');
    await seedDatabase(dbFixture);
    const audit = new AuditService(dbFixture);
    authHttp = new AuthService(dbFixture, audit);
    registrationHttp = new RegistrationService(dbFixture, new QuotaService(dbFixture));
    app = await NestFactory.create(RegistrationHttpTestModule, { logger: ['error'] });
    app.use(cookieParser());
    app.setGlobalPrefix('api');
    await app.init();
    httpServer = app.getHttpServer() as Parameters<typeof request>[0];
  });

  afterEach(async () => {
    await app.close();
    dbFixture.$client.close();
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
    if (previousSeedPassword === undefined) delete process.env.SEED_DEMO_PASSWORD;
    else process.env.SEED_DEMO_PASSWORD = previousSeedPassword;
  });

  it('valida com e-mail mascarado e somente organização e cargo, sem dados sensíveis', async () => {
    const internal = await request(httpServer)
      .get('/api/invites/validate')
      .query({ token: 'demo-convite-equipe' })
      .expect(200);
    expect(internal.body as InviteValidationDto).toEqual({
      email: 'n***@avant.com.br',
      organizationName: 'Avant Operação',
      roleName: 'Colaborador',
    });

    const company = await request(httpServer)
      .get('/api/invites/validate')
      .query({ token: 'demo-convite-empresa' })
      .expect(200);
    expect(company.body as InviteValidationDto).toEqual({
      email: 'n***@exemplo.com.br',
      organizationName: 'Empresa Exemplo Ltda',
      roleName: 'Dono',
    });
    expect(JSON.stringify(company.body as InviteValidationDto)).not.toContain('52.908.411/0001-27');
  });

  it('aceita sem name, mantém o e-mail do convite e emite payload, cookie e sessão válidos', async () => {
    const invite = seedInvite('demo-convite-equipe');
    process.env.NODE_ENV = 'production';

    const response = await request(httpServer)
      .post('/api/invites/accept')
      .send({ token: invite.token, password, confirmPassword: password })
      .expect(201);
    const body = response.body as AcceptInviteResultDto;

    expect(Object.keys(body).sort()).toEqual(['maxAge', 'token', 'user']);
    expect(body.maxAge).toBeGreaterThan(0);
    expect(body.user).toMatchObject({ email: invite.email, name: 'novo.colaborador', tenantId: invite.tenantId });

    const responseHeaders = response.headers as Record<string, string | string[] | undefined>;
    const setCookie = responseHeaders['set-cookie'];
    const cookie = (Array.isArray(setCookie) ? setCookie : [setCookie])
      .find((value) => value?.startsWith('avant_session='));
    if (!cookie) throw new Error('Cookie avant_session ausente');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
    expect(cookie).toContain('Secure');
    expect(cookie).toContain('Path=/');
    expect(cookie).toContain('Max-Age=');

    const cookieToken = decodeURIComponent(cookie.split(';', 1)[0]!.slice('avant_session='.length));
    expect(cookieToken).toBe(body.token);
    expect(authHttp.authenticate(cookieToken)).toMatchObject({ id: body.user.id, email: invite.email ?? '' });

    const created = dbFixture.select().from(users).where(eq(users.email, invite.email ?? '')).get()!;
    expect(created.id).toBe(body.user.id);
    expect(await verifyPassword(created.passwordHash, password)).toBe(true);
  });

  it('rejeita confirmação divergente e campos que tentam trocar e-mail, cargo, tenant ou equipe', async () => {
    const invite = seedInvite('demo-convite-equipe');

    const mismatch = await request(httpServer)
      .post('/api/invites/accept')
      .send({ token: invite.token, password, confirmPassword: `${password}x` })
      .expect(400);
    const mismatchBody = mismatch.body as ApiErrorDto;
    expect(mismatchBody.message).not.toBe('Dados inválidos');
    expect(mismatchBody.message.trim().length).toBeGreaterThan(0);

    await request(httpServer)
      .post('/api/invites/accept')
      .send({
        token: invite.token,
        password,
        confirmPassword: password,
        email: 'atacante@example.com',
        roleId: 'r-owner',
        tenantId: 'tenant-beta',
        teamId: 'team-beta',
      })
      .expect(400);

    expect(seedInvite(invite.token).acceptedAt).toBeNull();
    expect(dbFixture.select({ id: users.id }).from(users).where(eq(users.email, invite.email ?? '')).get()).toBeUndefined();
    expect(dbFixture.select({ id: users.id }).from(users).where(eq(users.email, 'atacante@example.com')).get()).toBeUndefined();
  });

  it('mantém GET/POST /api/registration/:token compatíveis com o fluxo legado', async () => {
    const invite = seedInvite('demo-convite-equipe');

    const preview = await request(httpServer)
      .get(`/api/registration/${invite.token}`)
      .expect(200);
    expect(preview.body as InvitePreviewDto).toMatchObject({
      kind: 'INTERNAL',
      email: invite.email ?? '',
      tenantName: 'Avant Operação',
      roleName: 'Colaborador',
      teamName: 'Comercial Sul',
    });

    const accepted = await request(httpServer)
      .post(`/api/registration/${invite.token}`)
      .send({ name: 'Usuário Legado', password })
      .expect(201);
    expect(accepted.body as RegistrationResultDto).toEqual({ ok: true, email: invite.email ?? '', tenantId: invite.tenantId });
    const acceptedHeaders = accepted.headers as Record<string, string | string[] | undefined>;
    expect(acceptedHeaders['set-cookie']).toBeUndefined();
  });
});
