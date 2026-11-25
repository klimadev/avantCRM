import { ForbiddenException } from '@nestjs/common';
import type { CreateTaskInput, Permission, UserDto } from '@avantcrm/contracts';
import { and, eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toUserDto } from '../src/auth/user-dto.js';
import { NotificationService } from '../src/common/notification.service.js';
import { createDatabase, type AppDatabase } from '../src/database/database.js';
import { contacts, funnels, roles, stages, tasks, users } from '../src/database/schema.js';
import { seedDatabase } from '../src/database/seed.js';
import { SearchService } from '../src/search/search.service.js';
import { TasksService } from '../src/tasks/tasks.service.js';

describe('TasksService e SearchService', () => {
  let db: AppDatabase;
  let service: TasksService;
  let search: SearchService;
  const input: CreateTaskInput = {
    title: 'Delegar tarefa com permissão de gestão',
    notes: '',
    priority: 'Média',
    assigneeId: 'm-lucas',
    dealId: null,
    group: 'Em Execução Hoje',
    scheduledDate: '2026-11-24',
    startHour: 9,
    durationHours: 1,
    subtasks: [],
  };

  beforeEach(async () => {
    db = createDatabase(':memory:');
    await seedDatabase(db);
    service = new TasksService(db, new NotificationService(db));
    search = new SearchService(db);
  });

  afterEach(() => {
    vi.useRealTimers();
    db.$client.close();
  });

  function actor(userId: string, permissions?: Permission[]): UserDto {
    const row = db.select({ user: users, role: roles })
      .from(users)
      .innerJoin(roles, and(eq(users.roleId, roles.id), eq(users.tenantId, roles.tenantId)))
      .where(eq(users.id, userId))
      .get();
    if (!row) throw new Error(`Usuário de teste não encontrado: ${userId}`);
    const dto = toUserDto(row.user, row.role);
    if (permissions) dto.role.permissions = permissions;
    return dto;
  }

  function insertContact(id: string, name: string): void {
    db.insert(contacts).values({
      id,
      tenantId: 'tenant-avant',
      companyPjId: 'pj-1',
      ownerId: 'm-carla',
      name,
      roleTitle: 'Contato de teste',
      email: `${id}@teste.local`,
      phone: '',
      type: 'Lead',
    }).run();
  }

  function taskResults(user: UserDto, query: string): string[] {
    return search.command(user, query).filter((result) => result.kind === 'TASK').map((result) => result.id);
  }

  it('permite listar, obter e criar tarefas apenas com tarefas.manage', () => {
    const manager = actor('m-rafael', ['tarefas.manage']);

    expect(service.get(manager, 'task-01').assigneeId).toBe('m-lucas');
    const created = service.create(manager, input);

    expect(created.assigneeId).toBe('m-lucas');
    expect(service.list(manager, '2026-11-24').map((task) => task.id)).toContain(created.id);
  });

  it('nega leitura e criação sem tarefas.self ou tarefas.manage', () => {
    const unauthorized = actor('m-lucas', []);

    expect(() => service.list(unauthorized)).toThrow(ForbiddenException);
    expect(() => service.get(unauthorized, 'task-01')).toThrow(ForbiddenException);
    expect(() => service.create(unauthorized, input)).toThrow(ForbiddenException);
    expect(taskResults(unauthorized, 'Revisar proposta')).toEqual([]);
  });

  it('lista responsáveis inativos no escopo sem exigir equipe.view', () => {
    const manager = actor('m-rafael', ['tarefas.manage']);

    const assignees = service.assignees(manager);

    expect(assignees.map((assignee) => assignee.id)).toEqual(['m-lucas', 'm-mariana', 'm-rafael']);
    expect(assignees.find((assignee) => assignee.id === 'm-mariana')).toMatchObject({
      name: 'Mariana Silva',
      initials: 'MS',
      color: '#059669',
    });
    expect(() => service.assignees(actor('m-lucas', ['tarefas.self']))).toThrow(ForbiddenException);
  });

  it('inclui timers de qualquer data e não duplica o intervalo em execução', () => {
    const now = new Date();
    vi.useFakeTimers();
    vi.setSystemTime(now);
    const runningSince = new Date(now.getTime() - 3_600_000).toISOString();
    db.update(tasks).set({
      scheduledDate: '2000-01-02',
      elapsedSeconds: 120,
      runningSince,
    }).where(eq(tasks.id, 'task-09')).run();
    const manager = actor('m-rafael', ['tarefas.manage']);

    const listed = service.list(manager).find((task) => task.id === 'task-09');
    expect(listed).toMatchObject({ elapsedSeconds: 120, runningSince });
    expect(service.get(manager, 'task-09').elapsedSeconds).toBe(120);
    expect(service.list(manager, '2000-01-02').map((task) => task.id)).toContain('task-09');
    expect(service.list(manager, '2000-01-03').map((task) => task.id)).not.toContain('task-09');

    service.timer(manager, 'task-09', false);
    expect(service.get(manager, 'task-09')).toMatchObject({ elapsedSeconds: 3_720, runningSince: null });
  });

  it('usa a visibilidade canônica das tarefas na busca para self e manage', () => {
    const manager = actor('m-rafael', ['tarefas.manage']);
    const collaborator = actor('m-lucas', ['tarefas.self']);

    expect(taskResults(manager, 'Revisar proposta da Alpha')).toEqual(['task-01']);
    expect(taskResults(manager, 'Planejar expansão de carteira')).toEqual([]);
    expect(taskResults(collaborator, 'Acompanhar homologação')).toEqual([]);
  });

  it('filtra contatos e tarefas no SQL antes de aplicar os limites', () => {
    for (let index = 0; index < 20; index += 1) {
      insertContact(`search-filler-${index}`, `Aaa contato ${String(index).padStart(2, '0')}`);
    }
    insertContact('search-target', 'Zzz contato único');

    const results = search.command(actor('m-carla'), 'Zzz contato único');
    expect(results.filter((result) => result.kind === 'CONTACT').map((result) => result.id)).toEqual(['search-target']);
    expect(taskResults(actor('m-carla'), 'Validar dados de faturamento')).toEqual(['task-11']);
  });

  it('trata curingas LIKE como caracteres literais', () => {
    insertContact('literal-percent', '100% Real');
    insertContact('wildcard-percent', '100 percent Real');
    insertContact('literal-underscore', 'A_B');
    insertContact('wildcard-underscore', 'AxB');
    const user = actor('m-carla');

    const percent = search.command(user, '100%')
      .filter((result) => result.kind === 'CONTACT').map((result) => result.id);
    const underscore = search.command(user, 'A_B')
      .filter((result) => result.kind === 'CONTACT').map((result) => result.id);

    expect(percent).toEqual(['literal-percent']);
    expect(underscore).toEqual(['literal-underscore']);
  });

  it('retorna funis vazios e não consome o limite com linhas de etapas', () => {
    db.insert(funnels).values([
      { id: 'search-heavy-funnel', tenantId: 'tenant-avant', name: 'Aaa funil com etapas', dot: '#000000' },
      { id: 'search-empty-funnel', tenantId: 'tenant-avant', name: 'Funil vazio único', dot: '#000000' },
      { id: 'search-target-funnel', tenantId: 'tenant-avant', name: 'Zzz funil alvo único', dot: '#000000' },
    ]).run();
    db.insert(stages).values([
      ...Array.from({ length: 10 }, (_, position) => ({
        id: `search-heavy-stage-${position}`,
        tenantId: 'tenant-avant',
        funnelId: 'search-heavy-funnel',
        name: `Etapa ${position}`,
        position,
      })),
      { id: 'search-target-stage', tenantId: 'tenant-avant', funnelId: 'search-target-funnel', name: 'Etapa alvo', position: 0 },
    ]).run();
    const user = actor('m-carla');

    const empty = search.command(user, 'Funil vazio único')
      .filter((result) => result.kind === 'FUNNEL').map((result) => result.id);
    const target = search.command(user, 'Zzz funil alvo único')
      .filter((result) => result.kind === 'FUNNEL').map((result) => result.id);

    expect(empty).toEqual(['search-empty-funnel']);
    expect(target).toEqual(['search-target-funnel']);
  });
});
