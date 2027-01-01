import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type {
  CreateFinanceEntryInput,
  FinanceActionResultDto,
  FinanceActionInput,
  FinanceBaseItemDto,
  FinanceChartPointDto,
  FinanceEntryDto,
  FinanceEntryKind,
  FinanceInstallmentDto,
  FinanceRecurrenceDto,
  FinanceScheduledItemDto,
  FinanceStatementItemDto,
  FinanceWorkspaceDto,
  UserDto,
} from '@avantcrm/contracts';
import { and, desc, eq } from 'drizzle-orm';
import { requirePermission } from '../common/authorization.js';
import { newId } from '../common/ids.js';
import { DATABASE, type AppDatabase } from '../database/database.js';
import { financeEntries } from '../database/schema.js';

type FinanceRow = typeof financeEntries.$inferSelect;
const MONTH_LABELS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function addDaysIso(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, (day ?? 1) + days)).toISOString().slice(0, 10);
}

/** Avança meses de calendário preservando o dia (clampado ao último dia do mês). */
function addMonthsIso(iso: string, months: number): string {
  const [year, month, day] = iso.split('-').map(Number);
  const targetYear = (year ?? 1970) + Math.floor(((month ?? 1) - 1 + months) / 12);
  const targetMonth = (((month ?? 1) - 1 + months) % 12 + 12) % 12;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day ?? 1, lastDay);
  return `${targetYear}-${pad2(targetMonth + 1)}-${pad2(clampedDay)}`;
}

function nextRecurrenceDate(iso: string, frequency: FinanceRecurrenceDto['frequency'], intervalDays: number | null): string {
  if (frequency === 'Semanal') return addDaysIso(iso, 7);
  if (frequency === 'Mensal') return addMonthsIso(iso, 1);
  if (frequency === 'Anual') return addMonthsIso(iso, 12);
  if (!intervalDays || intervalDays < 1) {
    throw new BadRequestException({ statusCode: 400, message: 'Informe o intervalo em dias da recorrência personalizada.' });
  }
  return addDaysIso(iso, intervalDays);
}

function formatBrl(cents: number): string {
  const abs = Math.abs(Math.trunc(cents));
  const intPart = Math.floor(abs / 100).toLocaleString('pt-BR');
  return `R$ ${intPart},${String(abs % 100).padStart(2, '0')}`;
}

function installmentNumbers(row: FinanceRow): { current: number; total: number } {
  if (row.current === null || row.total === null || row.total < 1 || row.current < 1) {
    throw new BadRequestException({ statusCode: 400, message: 'Parcelamento com números de parcela inválidos no registro.' });
  }
  return { current: row.current, total: row.total };
}

function toBase(row: FinanceRow): FinanceBaseItemDto {
  return {
    id: row.id,
    title: row.title,
    entity: row.entity,
    category: row.category,
    tone: row.tone,
    type: row.type,
    amountCents: row.amountCents,
    date: row.date,
    notes: row.notes,
  };
}

function buildSeries(rows: FinanceRow[], count: number): FinanceChartPointDto[] {
  const now = new Date();
  const points = Array.from({ length: count }, (_, index) => {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (count - 1 - index), 1));
    return {
      key: date.toISOString().slice(0, 7),
      label: MONTH_LABELS[date.getUTCMonth()] ?? String(date.getUTCMonth() + 1),
      incCents: 0,
      expCents: 0,
    };
  });
  const byMonth = new Map(points.map((point) => [point.key, point]));
  for (const row of rows) {
    const point = byMonth.get(row.date.slice(0, 7));
    if (!point) continue;
    if (row.type === 'in') point.incCents += row.amountCents;
    else point.expCents += row.amountCents;
  }
  return points.map(({ label, incCents, expCents }) => ({ label, incCents, expCents }));
}

@Injectable()
export class FinanceService {
  constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

  getWorkspace(actor: UserDto): FinanceWorkspaceDto {
    requirePermission(actor, 'financeiro.view');
    const rows = this.db.select()
      .from(financeEntries)
      .where(eq(financeEntries.tenantId, actor.tenantId))
      .orderBy(desc(financeEntries.date), desc(financeEntries.createdAt))
      .all();

    const statement: FinanceStatementItemDto[] = [];
    const recurrences: FinanceRecurrenceDto[] = [];
    const installments: FinanceInstallmentDto[] = [];
    const scheduled: FinanceScheduledItemDto[] = [];
    for (const row of rows) {
      const base = toBase(row);
      if (row.kind === 'statement') statement.push({ ...base, origin: row.origin || 'À vista' });
      else if (row.kind === 'recurrence') {
        recurrences.push({
          ...base,
          frequency: row.frequency ?? 'Mensal',
          intervalDays: row.intervalDays ?? null,
          active: row.active,
          cycleCount: row.cycleCount,
        });
      } else if (row.kind === 'installment') {
        const numbers = installmentNumbers(row);
        installments.push({
          ...base,
          current: numbers.current,
          total: numbers.total,
          status: row.status ?? 'open',
        });
      } else {
        scheduled.push(base);
      }
    }

    const balanceCents = statement.reduce(
      (total, item) => total + (item.type === 'in' ? item.amountCents : -item.amountCents),
      0,
    );

    return {
      statement,
      recurrences,
      installments,
      scheduled,
      balanceCents,
      charts: {
        '6m': buildSeries(rows.filter((row) => row.kind === 'statement'), 6),
        '12m': buildSeries(rows.filter((row) => row.kind === 'statement'), 12),
      },
    };
  }

  create(actor: UserDto, input: CreateFinanceEntryInput): FinanceEntryDto {
    requirePermission(actor, 'financeiro.view');
    const now = new Date().toISOString();
    const date = input.date ?? now.slice(0, 10);
    const tone = input.type === 'in' ? 1 : 0;
    const base = {
      id: newId(input.modality === 'realized' ? 'stmt' : input.modality === 'scheduled' ? 'sch' : input.modality === 'recurring' ? 'rec' : 'inst'),
      tenantId: actor.tenantId,
      title: input.title.trim(),
      category: input.category,
      tone,
      type: input.type,
      date,
      notes: input.notes.trim(),
      createdById: actor.id,
      createdAt: now,
    };

    let kind: FinanceEntryKind;
    let values: typeof financeEntries.$inferInsert;
    if (input.modality === 'realized') {
      kind = 'statement';
      values = {
        ...base,
        kind,
        entity: input.entity.trim() || 'Lançamento Direto',
        origin: 'À vista',
        amountCents: input.amountCents,
      };
    } else if (input.modality === 'scheduled') {
      kind = 'scheduled';
      values = {
        ...base,
        kind,
        entity: input.entity.trim() || 'Lançamento Direto',
        origin: 'Agendado',
        amountCents: input.amountCents,
      };
    } else if (input.modality === 'recurring') {
      kind = 'recurrence';
      const intervalDays = input.frequency === 'Personalizada' ? (input.intervalDays ?? null) : null;
      if (input.frequency === 'Personalizada' && (intervalDays === null || intervalDays < 1)) {
        throw new BadRequestException({ statusCode: 400, message: 'Informe o intervalo em dias da recorrência personalizada.' });
      }
      values = {
        ...base,
        kind,
        entity: input.entity.trim() || 'Assinante',
        origin: `Assinatura (${input.frequency})`,
        frequency: input.frequency,
        intervalDays,
        active: true,
        cycleCount: 0,
        amountCents: input.amountCents,
      };
    } else {
      kind = 'installment';
      const total = Math.max(2, Math.min(48, input.installmentsTotal));
      const perInstallment = Math.max(1, Math.round(input.amountCents / total));
      values = {
        ...base,
        kind,
        entity: input.entity.trim() || 'Contrato',
        origin: `Parcela ${pad2(1)}/${pad2(total)}`,
        amountCents: perInstallment,
        current: 1,
        total,
        status: 'open',
      };
    }

    this.db.insert(financeEntries).values(values).run();
    const created = this.db.select().from(financeEntries).where(eq(financeEntries.id, values.id)).get();
    if (!created) throw new NotFoundException('Lançamento não encontrado após criação');
    return { ...toBase(created), kind };
  }

  applyAction(actor: UserDto, input: FinanceActionInput): FinanceActionResultDto {
    requirePermission(actor, 'financeiro.view');
    const row = this.db.select()
      .from(financeEntries)
      .where(and(eq(financeEntries.id, input.id), eq(financeEntries.tenantId, actor.tenantId)))
      .get();
    if (!row) throw new NotFoundException('Lançamento financeiro não encontrado');
    const now = new Date().toISOString();
    const today = now.slice(0, 10);

    const insertStatement = (values: Partial<typeof financeEntries.$inferInsert> & Pick<FinanceRow, 'title' | 'entity' | 'category' | 'tone' | 'type' | 'amountCents' | 'notes'>): void => {
      this.db.insert(financeEntries).values({
        id: newId('stmt'),
        tenantId: actor.tenantId,
        kind: 'statement',
        origin: 'À vista',
        date: today,
        ...values,
        createdById: actor.id,
        createdAt: now,
      }).run();
    };

    if (input.action === 'update') {
      const patch: Partial<typeof financeEntries.$inferInsert> = {};
      if (input.title !== undefined) patch.title = input.title;
      if (input.entity !== undefined) patch.entity = input.entity;
      if (input.amountCents !== undefined) patch.amountCents = input.amountCents;
      if (input.date !== undefined) patch.date = input.date;
      if (input.notes !== undefined) patch.notes = input.notes;
      if (input.frequency !== undefined && row.kind === 'recurrence') patch.frequency = input.frequency;
      if (input.intervalDays !== undefined && row.kind === 'recurrence') patch.intervalDays = input.intervalDays;
      if (Object.keys(patch).length > 0) {
        this.db.update(financeEntries).set(patch)
          .where(and(eq(financeEntries.id, row.id), eq(financeEntries.tenantId, actor.tenantId)))
          .run();
      }
      return { ok: true, message: 'Registro atualizado.' };
    }

    if (input.action === 'toggle-recurrence') {
      if (row.kind !== 'recurrence') throw new NotFoundException('Recorrência não encontrada');
      const nextActive = !row.active;
      this.db.update(financeEntries).set({ active: nextActive })
        .where(and(eq(financeEntries.id, row.id), eq(financeEntries.tenantId, actor.tenantId)))
        .run();
      return { ok: true, message: nextActive ? 'Recorrência reativada.' : 'Recorrência pausada.' };
    }

    if (input.action === 'pay-recurrence') {
      if (row.kind !== 'recurrence') throw new NotFoundException('Recorrência não encontrada');
      const nextCount = row.cycleCount + 1;
      const frequency = row.frequency ?? 'Mensal';
      const nextDate = nextRecurrenceDate(row.date, frequency, row.intervalDays ?? null);
      insertStatement({
        title: `Ciclo #${nextCount} · ${row.title}`,
        entity: row.entity,
        category: row.category,
        tone: row.tone,
        type: row.type,
        amountCents: row.amountCents,
        notes: 'Ciclo recorrente registrado.',
        origin: `Assinatura (${frequency})`,
      });
      this.db.update(financeEntries).set({
        cycleCount: nextCount,
        date: nextDate,
      }).where(and(eq(financeEntries.id, row.id), eq(financeEntries.tenantId, actor.tenantId))).run();
      return { ok: true, message: `Ciclo #${nextCount} lançado no Extrato!` };
    }

    if (input.action === 'pay-installment') {
      if (row.kind !== 'installment') throw new NotFoundException('Parcelamento não encontrado');
      if (row.status === 'paid') return { ok: true };
      const current = installmentNumbers(row).current;
      const total = installmentNumbers(row).total;
      const label = `${pad2(current)}/${pad2(total)}`;
      insertStatement({
        title: `Parcela ${label} · ${row.title}`,
        entity: row.entity,
        category: row.category,
        tone: row.tone,
        type: row.type,
        amountCents: row.amountCents,
        notes: `Parcela ${label} compensada.`,
        origin: `Parcela ${label}`,
      });
      const paid = current >= total;
      this.db.update(financeEntries).set(paid ? { status: 'paid' } : {
        current: current + 1,
        date: addMonthsIso(row.date, 1),
      }).where(and(eq(financeEntries.id, row.id), eq(financeEntries.tenantId, actor.tenantId))).run();
      return { ok: true, message: `Parcela ${label} lançada no Extrato!` };
    }

    if (input.action === 'settle-scheduled') {
      if (row.kind !== 'scheduled') throw new NotFoundException('Compromisso agendado não encontrado');
      insertStatement({
        title: row.title,
        entity: row.entity,
        category: row.category,
        tone: row.tone,
        type: row.type,
        amountCents: row.amountCents,
        notes: row.notes,
        origin: 'À vista',
      });
      this.db.delete(financeEntries)
        .where(and(eq(financeEntries.id, row.id), eq(financeEntries.tenantId, actor.tenantId)))
        .run();
      return { ok: true, message: `"${row.title}" efetivado no Extrato!` };
    }

    if (input.action !== 'anticipate-installment') {
      throw new BadRequestException({ statusCode: 400, message: 'Ação financeira não suportada.' });
    }
    if (row.kind !== 'installment') throw new NotFoundException('Parcelamento não encontrado');
    if (row.status === 'paid') return { ok: true, message: 'Parcelamento já está quitado.' };
    const current = installmentNumbers(row).current;
    const total = installmentNumbers(row).total;
    const remaining = total - current + 1;
    const netCents = Math.max(1, Math.round(row.amountCents * remaining * (1 - input.discountPct / 100)));
    const rangeLabel = `${pad2(current)}–${pad2(total)}/${pad2(total)}`;
    insertStatement({
      title: `Quitação Antecipada (${rangeLabel}) · ${row.title}`,
      entity: row.entity,
      category: row.category,
      tone: row.tone,
      type: row.type,
      amountCents: netCents,
      notes: `${remaining} parcelas quitadas.`,
      origin: `Antecipação (${input.discountPct}%)`,
    });
    this.db.update(financeEntries).set({ current: total, status: 'paid' })
      .where(and(eq(financeEntries.id, row.id), eq(financeEntries.tenantId, actor.tenantId)))
      .run();
    return { ok: true, message: `${remaining} parcelas (${rangeLabel}) quitadas (${formatBrl(netCents)}) e lançadas no Extrato!` };
  }
}
