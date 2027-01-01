/* Modelo do "Meu Financeiro" — tipos espelham os DTOs de @avantcrm/contracts.
   Tudo em centavos (int) para evitar erro de ponto flutuante; a formatação
   fica centralizada em financeFormat.ts. */

import {
  financeCategories,
  financeFrequencies,
  type FinanceEntryType,
  type FinanceFrequency,
  type FinanceInstallmentDto,
  type FinanceRecurrenceDto,
  type FinanceScheduledItemDto,
  type FinanceStatementItemDto,
  type FinanceWorkspaceDto,
} from '@avantcrm/contracts';

export type EntryType = FinanceEntryType;
export type FinanceView = 'workspace' | 'recurrences' | 'installments';
export type RailLens = 'urgent' | 'recurrences' | 'installments';
export type ChartRange = '6m' | '12m';
export type EntryModality = 'realized' | 'scheduled' | 'recurring' | 'installment';
export type Frequency = FinanceFrequency;
export type DirectionFilter = 'all' | EntryType;
export type OriginFilter = 'all' | 'Assinatura' | 'Parcela' | 'À vista' | 'Antecipação' | 'PIX Automático';
export type SortOrder = 'date_desc' | 'amount_desc' | 'amount_asc';

export type FinanceItem = FinanceStatementItemDto;
export type StatementItem = FinanceStatementItemDto;
export type Recurrence = FinanceRecurrenceDto;
export type InstallmentPlan = FinanceInstallmentDto;
export type ScheduledItem = FinanceScheduledItemDto;
export type FinanceDataset = FinanceWorkspaceDto;

/** Data local de hoje em AAAA-MM-DD (nunca uma data fixa de protótipo). */
export function todayIso(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export const TODAY_ISO = todayIso();
export const ROW_HEIGHT = 68;

export const FREQUENCIES: Frequency[] = [...financeFrequencies];
export const FINANCE_CATEGORIES = financeCategories;

/** Descrição legível da cadência da recorrência (Personalizada usa o intervalo informado). */
export function frequencyHint(frequency: Frequency, intervalDays?: number | null): string {
  if (frequency === 'Semanal') return 'a cada 7 dias';
  if (frequency === 'Mensal') return 'todo mês';
  if (frequency === 'Anual') return 'todo ano';
  return intervalDays && intervalDays > 0 ? `a cada ${intervalDays} dias` : 'intervalo personalizado';
}

/** Equivalente mensal em centavos para somas de MRR/compromissos. */
export function monthlyEquivalentCents(amountCents: number, frequency: Frequency, intervalDays?: number | null): number {
  if (frequency === 'Semanal') return Math.round((amountCents * 52) / 12);
  if (frequency === 'Anual') return Math.round(amountCents / 12);
  if (frequency === 'Personalizada') {
    return intervalDays && intervalDays > 0 ? Math.round((amountCents * 30) / intervalDays) : amountCents;
  }
  return amountCents;
}
