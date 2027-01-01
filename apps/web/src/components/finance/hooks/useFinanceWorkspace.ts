import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CreateFinanceEntryInput,
  FinanceActionInput,
  FinanceActionResultDto,
  FinanceEntryDto,
  FinanceWorkspaceDto,
} from '@avantcrm/contracts';
import { apiRequest, errorMessage } from '../../../lib/api';
import {
  formatBrl,
  monthLabel,
  pad2,
  parseAmountToCents,
  searchBlob,
} from '../data/financeFormat';
import {
  TODAY_ISO,
  todayIso,
  monthlyEquivalentCents,
  type ChartRange,
  type DirectionFilter,
  type EntryModality,
  type EntryType,
  type FinanceDataset,
  type FinanceView,
  type Frequency,
  type OriginFilter,
  type RailLens,
  type SortOrder,
  type StatementItem,
} from '../data/financeData';

export interface DateRange {
  start: string | null;
  end: string | null;
  label: string;
  preset: string;
}

export interface ToastState {
  message: string;
}

export interface NewDraft {
  type: EntryType;
  title: string;
  entity: string;
  category: string;
  /** Texto livre em reais (campo do formulário); convertido em centavos no submit. */
  amount: string;
  date: string;
  modality: EntryModality;
  frequency: Frequency;
  /** Intervalo em dias quando frequency === 'Personalizada'. */
  intervalDays: number;
  installmentsTotal: number;
  notes: string;
}

export interface DraftEdits {
  title: string;
  entity: string;
  amount: string;
  date: string;
  notes: string;
  frequency?: Frequency | undefined;
  intervalDays?: number | undefined;
}

export type SheetState =
  | { kind: 'new'; modality: EntryModality }
  | { kind: 'inspectStatement'; id: string }
  | { kind: 'inspectScheduled'; id: string }
  | { kind: 'inspectRecurrence'; id: string }
  | { kind: 'inspectInstallment'; id: string };

export interface StatementAggregate {
  count: number;
  inCents: number;
  outCents: number;
}

export const FINANCE_QUERY_KEY = ['finance'] as const;

const EMPTY_DATASET: FinanceWorkspaceDto = {
  statement: [],
  recurrences: [],
  installments: [],
  scheduled: [],
  balanceCents: 0,
  charts: { '6m': [], '12m': [] },
};

const EMPTY_NEW_DRAFT: Omit<NewDraft, 'modality'> = {
  type: 'in',
  title: '',
  entity: '',
  category: 'Serviços',
  amount: '',
  date: TODAY_ISO,
  frequency: 'Mensal',
  intervalDays: 15,
  installmentsTotal: 6,
  notes: '',
};

function currentMonthRange(): DateRange {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const start = `${year}-${pad2(month + 1)}-01`;
  const lastDay = new Date(year, month + 1, 0).getDate();
  const end = `${year}-${pad2(month + 1)}-${pad2(lastDay)}`;
  return { start, end, label: monthLabel(year, month), preset: 'thisMonth' };
}

export function useFinanceWorkspace() {
  const queryClient = useQueryClient();
  const toastTimerRef = useRef<number | undefined>(undefined);
  const pendingTimersRef = useRef<Set<number>>(new Set());

  useEffect(() => () => {
    window.clearTimeout(toastTimerRef.current);
    pendingTimersRef.current.forEach((timer) => window.clearTimeout(timer));
    pendingTimersRef.current.clear();
  }, []);

  const [view, setView] = useState<FinanceView>('workspace');
  const [search, setSearch] = useState('');
  const [railLens, setRailLens] = useState<RailLens>('urgent');
  const [railSearch, setRailSearch] = useState('');
  const [chartRange, setChartRange] = useState<ChartRange>('6m');
  const [hoveredPointIdx, setHoveredPointIdx] = useState(5);
  const [directionFilter, setDirectionFilter] = useState<DirectionFilter>('all');
  const [originFilter, setOriginFilter] = useState<OriginFilter>('all');
  const [sortOrder, setSortOrder] = useState<SortOrder>('date_desc');
  const [dateRange, setDateRange] = useState<DateRange>(() => currentMonthRange());
  const [animatingIds, setAnimatingIds] = useState<ReadonlySet<string>>(() => new Set());
  const [lastLandedId, setLastLandedId] = useState<string | null>(null);
  const [sheet, setSheet] = useState<SheetState | null>(null);
  const [newDraft, setNewDraft] = useState<NewDraft>({ ...EMPTY_NEW_DRAFT, modality: 'realized' });
  const [anticipationDiscount, setAnticipationDiscount] = useState(5);
  const [toast, setToast] = useState<ToastState | null>(null);

  const financeQuery = useQuery({
    queryKey: FINANCE_QUERY_KEY,
    queryFn: ({ signal }) => apiRequest<FinanceWorkspaceDto>('/api/finance', { signal }),
  });
  const dataset: FinanceDataset = financeQuery.data ?? EMPTY_DATASET;

  const createEntryMutation = useMutation({
    mutationFn: (input: CreateFinanceEntryInput) => apiRequest<FinanceEntryDto>('/api/finance', {
      method: 'POST',
      body: input,
    }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: FINANCE_QUERY_KEY });
    },
  });

  const actionMutation = useMutation({
    mutationFn: (input: FinanceActionInput) => apiRequest<FinanceActionResultDto>('/api/finance/actions', {
      method: 'POST',
      body: input,
    }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: FINANCE_QUERY_KEY });
    },
  });

  const hideToast = useCallback(() => {
    window.clearTimeout(toastTimerRef.current);
    setToast(null);
  }, []);

  const showToast = useCallback((message: string) => {
    window.clearTimeout(toastTimerRef.current);
    setToast({ message });
    toastTimerRef.current = window.setTimeout(() => setToast(null), 5200);
  }, []);

  /** Executa uma mutação após a animação de 460ms do botão "pago". */
  const animateAndThen = useCallback((id: string, apply: () => void) => {
    setAnimatingIds((prev) => new Set(prev).add(id));
    const timer = window.setTimeout(() => {
      pendingTimersRef.current.delete(timer);
      setAnimatingIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      apply();
    }, 460);
    pendingTimersRef.current.add(timer);
  }, []);

  const runAction = useCallback((input: FinanceActionInput, fallbackMessage: string) => {
    void actionMutation.mutateAsync(input)
      .then((result) => {
        setLastLandedId(null);
        showToast(result.message ?? fallbackMessage);
      })
      .catch((error: unknown) => showToast(errorMessage(error)));
  }, [actionMutation, showToast]);

  const filteredStatement = useMemo(() => {
    const query = search.trim().toLowerCase();
    const { start, end } = dateRange;
    const result: StatementItem[] = [];
    let inCents = 0;
    let outCents = 0;
    for (const item of dataset.statement) {
      if (directionFilter !== 'all' && item.type !== directionFilter) continue;
      if (originFilter !== 'all' && !item.origin.startsWith(originFilter)) continue;
      if (start && item.date < start) continue;
      if (end && item.date > end) continue;
      if (query && searchBlob(item.title, item.entity, item.category, item.origin).indexOf(query) === -1) continue;
      result.push(item);
      if (item.type === 'in') inCents += item.amountCents;
      else outCents += item.amountCents;
    }
    if (sortOrder === 'amount_desc') result.sort((a, b) => b.amountCents - a.amountCents);
    else if (sortOrder === 'amount_asc') result.sort((a, b) => a.amountCents - b.amountCents);
    return { items: result, aggregate: { count: result.length, inCents, outCents } satisfies StatementAggregate };
  }, [dataset.statement, dateRange, directionFilter, originFilter, search, sortOrder]);

  const filteredRecurrences = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return dataset.recurrences;
    return dataset.recurrences.filter((item) => searchBlob(item.title, item.entity).includes(query));
  }, [dataset.recurrences, search]);

  const filteredInstallments = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return dataset.installments;
    return dataset.installments.filter((item) => searchBlob(item.title, item.entity).includes(query));
  }, [dataset.installments, search]);

  const monthlyCommitments = useMemo(() => {
    let toPay = 0;
    let toReceive = 0;
    for (const rec of dataset.recurrences) {
      if (!rec.active) continue;
      const monthly = monthlyEquivalentCents(rec.amountCents, rec.frequency, rec.intervalDays);
      if (rec.type === 'out') toPay += monthly;
      else toReceive += monthly;
    }
    return { toPay, toReceive };
  }, [dataset.recurrences]);

  const payRecurrenceCycle = useCallback((recId: string) => {
    const rec = dataset.recurrences.find((item) => item.id === recId);
    if (!rec || !rec.active || animatingIds.has(recId)) return;
    animateAndThen(recId, () => {
      runAction({ action: 'pay-recurrence', id: recId }, 'Ciclo lançado no Extrato!');
    });
  }, [animateAndThen, animatingIds, dataset.recurrences, runAction]);

  const payInstallmentNext = useCallback((instId: string) => {
    const plan = dataset.installments.find((item) => item.id === instId);
    if (!plan || plan.status === 'paid' || animatingIds.has(instId)) return;
    animateAndThen(instId, () => {
      runAction({ action: 'pay-installment', id: instId }, 'Parcela lançada no Extrato!');
    });
  }, [animateAndThen, animatingIds, dataset.installments, runAction]);

  const settleScheduledItem = useCallback((schId: string) => {
    const item = dataset.scheduled.find((entry) => entry.id === schId);
    if (!item || animatingIds.has(schId)) return;
    animateAndThen(schId, () => {
      runAction({ action: 'settle-scheduled', id: schId }, `"${item.title}" efetivado no Extrato!`);
    });
  }, [animateAndThen, animatingIds, dataset.scheduled, runAction]);

  const anticipateInstallment = useCallback((instId: string) => {
    const plan = dataset.installments.find((item) => item.id === instId);
    if (!plan || plan.status === 'paid') return;
    setSheet(null);
    void actionMutation.mutateAsync({ action: 'anticipate-installment', id: instId, discountPct: anticipationDiscount })
      .then((result) => {
        setLastLandedId(null);
        showToast(result.message ?? 'Parcelas antecipadas e lançadas no Extrato!');
      })
      .catch((error: unknown) => showToast(errorMessage(error)));
  }, [actionMutation, anticipationDiscount, dataset.installments, showToast]);

  const toggleRecurrenceActive = useCallback((recId: string) => {
    const rec = dataset.recurrences.find((item) => item.id === recId);
    if (!rec) return;
    runAction(
      { action: 'toggle-recurrence', id: recId },
      rec.active ? 'Recorrência pausada.' : 'Recorrência reativada.',
    );
  }, [dataset.recurrences, runAction]);

  const openNewSheet = useCallback((modality: EntryModality = 'realized') => {
    setNewDraft({ ...EMPTY_NEW_DRAFT, modality, date: todayIso() });
    setSheet({ kind: 'new', modality });
  }, []);

  const closeSheet = useCallback(() => setSheet(null), []);

  const submitNewEntry = useCallback(async (): Promise<boolean> => {
    const amountCents = parseAmountToCents(newDraft.amount);
    const title = newDraft.title.trim();
    if (!title || amountCents === null) return false;
    const input: CreateFinanceEntryInput = {
      type: newDraft.type,
      modality: newDraft.modality,
      title,
      entity: newDraft.entity.trim(),
      category: newDraft.category as CreateFinanceEntryInput['category'],
      amountCents,
      date: newDraft.date || todayIso(),
      frequency: newDraft.frequency,
      ...(newDraft.modality === 'recurring' ? { intervalDays: newDraft.intervalDays } : {}),
      installmentsTotal: newDraft.installmentsTotal,
      notes: newDraft.notes.trim(),
    };
    try {
      const created = await createEntryMutation.mutateAsync(input);
      setLastLandedId(created.kind === 'statement' ? created.id : null);
      setSheet(null);
      const total = Math.max(2, Math.min(48, Math.trunc(newDraft.installmentsTotal) || 2));
      const message = newDraft.modality === 'realized'
        ? `"${title}" lançado no Extrato Bancário.`
        : newDraft.modality === 'scheduled'
          ? `"${title}" agendado.`
          : newDraft.modality === 'recurring'
            ? `Recorrência "${title}" criada.`
            : `Parcelamento ${total}x de ${formatBrl(Math.round(amountCents / total))} criado.`;
      showToast(message);
      return true;
    } catch (error) {
      showToast(errorMessage(error));
      return false;
    }
  }, [createEntryMutation, newDraft, showToast]);

  /** Salva a edição da gaveta de inspeção no item inspecionado. */
  const saveSheetEdits = useCallback((edits: DraftEdits) => {
    if (!sheet || sheet.kind === 'new') return;
    const amountCents = parseAmountToCents(edits.amount);
    if (amountCents === null) return;
    const input: FinanceActionInput = {
      action: 'update',
      id: sheet.id,
      title: edits.title.trim(),
      entity: edits.entity.trim(),
      amountCents,
      date: edits.date,
      notes: edits.notes.trim(),
      ...(sheet.kind === 'inspectRecurrence' && edits.frequency ? { frequency: edits.frequency } : {}),
      ...(sheet.kind === 'inspectRecurrence' && edits.intervalDays !== undefined ? { intervalDays: edits.intervalDays } : {}),
    };
    setSheet(null);
    void actionMutation.mutateAsync(input)
      .then((result) => showToast(result.message ?? 'Registro atualizado.'))
      .catch((error: unknown) => showToast(errorMessage(error)));
  }, [actionMutation, sheet, showToast]);

  /** Abre a gaveta de inspeção a partir de qualquer lista. */
  const inspect = useCallback((kind: Exclude<SheetState['kind'], 'new'>, id: string) => setSheet({ kind, id }), []);

  const statusOf = useCallback((id: string) => animatingIds.has(id), [animatingIds]);

  const reload = useCallback(() => {
    void financeQuery.refetch();
  }, [financeQuery]);

  return {
    dataset,
    isLoading: financeQuery.isLoading,
    error: financeQuery.error,
    reload,
    view, setView,
    search, setSearch,
    railLens, setRailLens,
    railSearch, setRailSearch,
    chartRange, setChartRange,
    hoveredPointIdx, setHoveredPointIdx,
    directionFilter, setDirectionFilter,
    originFilter, setOriginFilter,
    sortOrder, setSortOrder,
    dateRange, setDateRange,
    sheet,
    newDraft, setNewDraft,
    anticipationDiscount, setAnticipationDiscount,
    toast,
    filteredStatement,
    filteredRecurrences,
    filteredInstallments,
    monthlyCommitments,
    lastLandedId,
    statusOf,
    payRecurrenceCycle,
    payInstallmentNext,
    settleScheduledItem,
    anticipateInstallment,
    toggleRecurrenceActive,
    openNewSheet,
    closeSheet,
    submitNewEntry,
    saveSheetEdits,
    inspect,
    hideToast,
  };
}

export type FinanceWorkspace = ReturnType<typeof useFinanceWorkspace>;
