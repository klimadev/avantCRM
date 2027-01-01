import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  type CreateTaskInput,
  type TaskAssigneeDto,
  type TaskDto,
  type UpdateTaskInput,
  type UserDto,
} from '@avantcrm/contracts';
import { and, asc, eq, gte, inArray, isNotNull, lte, or } from 'drizzle-orm';
import { NotificationService } from '../common/notification.service.js';
import { newId } from '../common/ids.js';
import { requirePermission } from '../common/authorization.js';
import { DATABASE, type AppDatabase } from '../database/database.js';
import { deals, taskSubtasks, tasks, users } from '../database/schema.js';
import { scopeCondition } from '../crm/data-scope.js';

type TaskDatabase = Pick<AppDatabase, 'select' | 'insert' | 'update' | 'delete'>;
type TaskRow = {
  task: typeof tasks.$inferSelect;
  assignee: typeof users.$inferSelect;
  dealTitle: string | null;
};

@Injectable()
export class TasksService {
  constructor(
    @Inject(DATABASE) private readonly db: AppDatabase,
    private readonly notifications: NotificationService,
  ) {}

  list(actor: UserDto, date?: string, month?: string): TaskDto[] {
    this.requireRead(actor);
    let dateCondition;
    if (month && /^\d{4}-\d{2}$/.test(month)) {
      const parts = month.split('-').map(Number);
      const year = parts[0] ?? new Date().getFullYear();
      const mon = parts[1] ?? 1;
      const from = `${month}-01`;
      const lastDay = new Date(year, mon, 0).getDate();
      const to = `${month}-${String(lastDay).padStart(2, '0')}`;
      dateCondition = and(gte(tasks.scheduledDate, from), lte(tasks.scheduledDate, to));
    } else if (date !== undefined) {
      dateCondition = eq(tasks.scheduledDate, date);
    } else {
      dateCondition = or(eq(tasks.scheduledDate, new Date().toISOString().slice(0, 10)), isNotNull(tasks.runningSince));
    }
    const rows = this.selection(this.db)
      .where(and(
        eq(tasks.tenantId, actor.tenantId),
        dateCondition,
        this.visibleCondition(actor),
      ))
      .orderBy(asc(tasks.startHour), asc(tasks.createdAt), asc(tasks.id))
      .all();
    return this.hydrate(rows);
  }

  get(actor: UserDto, id: string): TaskDto {
    this.requireRead(actor);
    const row = this.visibleTask(this.db, actor, id);
    const [task] = this.hydrate([row]);
    if (!task) throw this.notFound();
    return task;
  }

  assignees(actor: UserDto): TaskAssigneeDto[] {
    requirePermission(actor, 'tarefas.manage');
    return this.db.select({
      id: users.id,
      name: users.name,
      initials: users.initials,
      color: users.color,
    }).from(users)
      .where(and(eq(users.tenantId, actor.tenantId), scopeCondition(actor, users.id)))
      .orderBy(asc(users.name), asc(users.id))
      .all();
  }

  create(actor: UserDto, input: CreateTaskInput): TaskDto {
    this.requireRead(actor);
    const id = this.db.transaction((tx) => {
      this.assertAssignee(tx, actor, input.assigneeId);
      if (input.dealId) this.assertDeal(tx, actor, input.dealId);
      const taskId = newId('task');
      const createdAt = new Date().toISOString();
      tx.insert(tasks).values({
        id: taskId,
        tenantId: actor.tenantId,
        title: input.title,
        notes: input.notes,
        priority: input.priority,
        assigneeId: input.assigneeId,
        dealId: input.dealId,
        group: input.group,
        scheduledDate: input.scheduledDate,
        startHour: Math.round(input.startHour * 60),
        durationMinutes: Math.round(input.durationHours * 60),
        elapsedSeconds: 0,
        runningSince: null,
        done: false,
        createdById: actor.id,
        createdAt,
      }).run();
      if (input.subtasks.length) {
        tx.insert(taskSubtasks).values(input.subtasks.map((subtask, position) => ({
          id: newId('subtask'),
          taskId,
          text: subtask.text,
          done: false,
          position,
        }))).run();
      }
      this.notifications.notify({
        tenantId: actor.tenantId,
        userId: input.assigneeId,
        type: 'TASK_ASSIGNED',
        title: 'Nova tarefa atribuída',
        body: `${actor.name} atribuiu “${input.title}” para ${input.scheduledDate}.`,
      });
      return taskId;
    });
    return this.get(actor, id);
  }

  update(actor: UserDto, id: string, input: UpdateTaskInput): TaskDto {
    this.db.transaction((tx) => {
      const current = this.visibleTask(tx, actor, id);
      this.requireWrite(actor, current.task.assigneeId);
      if (input.assigneeId !== undefined) this.assertAssignee(tx, actor, input.assigneeId);
      if (input.dealId) this.assertDeal(tx, actor, input.dealId);

      const changes: Partial<typeof tasks.$inferInsert> = {};
      if (input.title !== undefined) changes.title = input.title;
      if (input.notes !== undefined) changes.notes = input.notes;
      if (input.priority !== undefined) changes.priority = input.priority;
      if (input.assigneeId !== undefined) changes.assigneeId = input.assigneeId;
      if (input.dealId !== undefined) changes.dealId = input.dealId;
      if (input.group !== undefined) changes.group = input.group;
      if (input.scheduledDate !== undefined) changes.scheduledDate = input.scheduledDate;
      if (input.startHour !== undefined) changes.startHour = Math.round(input.startHour * 60);
      if (input.durationHours !== undefined) changes.durationMinutes = Math.round(input.durationHours * 60);
      if (input.done !== undefined) {
        changes.done = input.done;
        if (input.done) {
          changes.elapsedSeconds = this.elapsedAt(current.task, new Date());
          changes.runningSince = null;
        }
      }
      if (Object.keys(changes).length) {
        tx.update(tasks).set(changes)
          .where(and(eq(tasks.id, id), eq(tasks.tenantId, actor.tenantId)))
          .run();
      }
      if (input.assigneeId !== undefined && input.assigneeId !== current.task.assigneeId) {
        this.notifications.notify({
          tenantId: actor.tenantId,
          userId: input.assigneeId,
          type: 'TASK_ASSIGNED',
          title: 'Tarefa atribuída a você',
          body: `${actor.name} atribuiu “${changes.title ?? current.task.title}” para você.`,
        });
      }
      if (input.done === true && !current.task.done) {
        this.notifications.notify({
          tenantId: actor.tenantId,
          userId: current.task.assigneeId,
          type: 'TASK_COMPLETED',
          title: 'Tarefa concluída',
          body: `${actor.name} concluiu “${changes.title ?? current.task.title}”.`,
        });
      }
    });
    return this.get(actor, id);
  }

  remove(actor: UserDto, id: string): void {
    this.db.transaction((tx) => {
      const current = this.visibleTask(tx, actor, id);
      this.requireWrite(actor, current.task.assigneeId);
      tx.delete(taskSubtasks).where(eq(taskSubtasks.taskId, id)).run();
      tx.delete(tasks).where(and(eq(tasks.id, id), eq(tasks.tenantId, actor.tenantId))).run();
    });
  }

  timer(actor: UserDto, id: string, running: boolean): TaskDto {
    this.db.transaction((tx) => {
      const current = this.visibleTask(tx, actor, id);
      this.requireWrite(actor, current.task.assigneeId);
      if (running && current.task.done) {
        throw new BadRequestException({ statusCode: 400, message: 'Reabra a tarefa antes de iniciar o cronômetro' });
      }
      if (running && !current.task.runningSince) {
        tx.update(tasks).set({ runningSince: new Date().toISOString() })
          .where(and(eq(tasks.id, id), eq(tasks.tenantId, actor.tenantId)))
          .run();
      }
      if (!running && current.task.runningSince) {
        tx.update(tasks).set({
          elapsedSeconds: this.elapsedAt(current.task, new Date()),
          runningSince: null,
        }).where(and(eq(tasks.id, id), eq(tasks.tenantId, actor.tenantId))).run();
      }
    });
    return this.get(actor, id);
  }

  updateSubtask(actor: UserDto, id: string, subtaskId: string, input: { text?: string | undefined; done?: boolean | undefined }): TaskDto {
    this.db.transaction((tx) => {
      const current = this.visibleTask(tx, actor, id);
      this.requireWrite(actor, current.task.assigneeId);
      const result = tx.update(taskSubtasks).set({
        ...(input.text !== undefined ? { text: input.text } : {}),
        ...(input.done !== undefined ? { done: input.done } : {}),
      }).where(and(eq(taskSubtasks.id, subtaskId), eq(taskSubtasks.taskId, id))).run();
      if (!result.changes) throw new NotFoundException({ statusCode: 404, message: 'Subtarefa não encontrada' });
    });
    return this.get(actor, id);
  }

  addSubtask(actor: UserDto, id: string, text: string): TaskDto {
    this.db.transaction((tx) => {
      const current = this.visibleTask(tx, actor, id);
      this.requireWrite(actor, current.task.assigneeId);
      const existing = tx.select().from(taskSubtasks).where(eq(taskSubtasks.taskId, id)).all();
      tx.insert(taskSubtasks).values({
        id: newId('subtask'),
        taskId: id,
        text,
        done: false,
        position: existing.length,
      }).run();
    });
    return this.get(actor, id);
  }

  private selection(db: TaskDatabase) {
    return db.select({ task: tasks, assignee: users, dealTitle: deals.title })
      .from(tasks)
      .innerJoin(users, and(eq(tasks.assigneeId, users.id), eq(tasks.tenantId, users.tenantId)))
      .leftJoin(deals, and(eq(tasks.dealId, deals.id), eq(tasks.tenantId, deals.tenantId)));
  }

  private visibleTask(db: TaskDatabase, actor: UserDto, id: string): TaskRow {
    const row = this.selection(db)
      .where(and(
        eq(tasks.id, id),
        eq(tasks.tenantId, actor.tenantId),
        this.visibleCondition(actor),
      ))
      .get();
    if (!row) throw this.notFound();
    return row;
  }

  private visibleCondition(actor: UserDto) {
    return actor.role.permissions.includes('tarefas.manage')
      ? scopeCondition(actor, tasks.assigneeId)
      : eq(tasks.assigneeId, actor.id);
  }

  private assertAssignee(db: TaskDatabase, actor: UserDto, assigneeId: string): void {
    if (!actor.role.permissions.includes('tarefas.manage')) {
      if (assigneeId !== actor.id) {
        throw new ForbiddenException({ statusCode: 403, message: 'Você só pode atribuir tarefas a si mesmo', code: 'FORBIDDEN_SCOPE' });
      }
      return;
    }
    const assignee = db.select({ id: users.id }).from(users)
      .where(and(
        eq(users.id, assigneeId),
        eq(users.tenantId, actor.tenantId),
        scopeCondition(actor, users.id),
      ))
      .get();
    if (!assignee) {
      throw new BadRequestException({ statusCode: 400, message: 'Responsável inválido ou fora do seu escopo' });
    }
  }

  private assertDeal(db: TaskDatabase, actor: UserDto, dealId: string): void {
    const deal = db.select({ id: deals.id }).from(deals)
      .where(and(
        eq(deals.id, dealId),
        eq(deals.tenantId, actor.tenantId),
        scopeCondition(actor, deals.ownerId),
      ))
      .get();
    if (!deal) throw new BadRequestException({ statusCode: 400, message: 'Negócio inválido ou fora do seu escopo' });
  }

  private requireRead(actor: UserDto): void {
    if (!actor.role.permissions.includes('tarefas.self') && !actor.role.permissions.includes('tarefas.manage')) {
      requirePermission(actor, 'tarefas.self');
    }
  }

  private requireWrite(actor: UserDto, assigneeId: string): void {
    const manages = actor.role.permissions.includes('tarefas.manage');
    const owns = actor.role.permissions.includes('tarefas.self') && assigneeId === actor.id;
    if (!manages && !owns) {
      throw new ForbiddenException({ statusCode: 403, message: 'Você não pode alterar esta tarefa', code: 'FORBIDDEN_SCOPE' });
    }
  }

  private hydrate(rows: TaskRow[]): TaskDto[] {
    if (!rows.length) return [];
    // task_subtasks não tem tenantId: o filtro por taskIds já visíveis (tenant+escopo
    // aplicados na seleção das tarefas) impede exposição cross-tenant.
    const taskIds = [...new Set(rows.map((row) => row.task.id))];
    const subtaskRows = this.db.select().from(taskSubtasks)
      .where(inArray(taskSubtasks.taskId, taskIds))
      .orderBy(asc(taskSubtasks.position), asc(taskSubtasks.id))
      .all();
    const subtasksByTask = new Map<string, TaskDto['subtasks']>();
    for (const subtask of subtaskRows) {
      const list = subtasksByTask.get(subtask.taskId) ?? [];
      list.push({ id: subtask.id, text: subtask.text, done: subtask.done });
      subtasksByTask.set(subtask.taskId, list);
    }
    return rows.map(({ task, assignee, dealTitle }) => ({
      id: task.id,
      title: task.title,
      notes: task.notes,
      priority: task.priority,
      assigneeId: task.assigneeId,
      assigneeName: assignee.name,
      assigneeInitials: assignee.initials,
      assigneeColor: assignee.color,
      dealId: task.dealId,
      dealTitle,
      group: task.group,
      scheduledDate: task.scheduledDate,
      startHour: task.startHour / 60,
      durationHours: task.durationMinutes / 60,
      elapsedSeconds: task.elapsedSeconds,
      runningSince: task.runningSince,
      done: task.done,
      subtasks: subtasksByTask.get(task.id) ?? [],
      createdAt: task.createdAt,
    }));
  }

  private elapsedAt(task: typeof tasks.$inferSelect, now: Date): number {
    const runningSeconds = task.runningSince
      ? Math.max(0, Math.floor((now.getTime() - Date.parse(task.runningSince)) / 1000))
      : 0;
    return task.elapsedSeconds + runningSeconds;
  }

  private notFound(): NotFoundException {
    return new NotFoundException({ statusCode: 404, message: 'Tarefa não encontrada' });
  }
}
