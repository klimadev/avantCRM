import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  addDaysIso,
  formatBrl,
  installmentLabel,
  pad2,
  parseAmountToCents,
  searchBlob,
} from '../data/financeFormat';
import {
  buildFinanceDataset,
  FREQUENCY_DAYS,
  TODAY_ISO,
  type ChartRange,
  type DirectionFilter,
  type EntryModality,
  type EntryType,
  type FinanceDataset,
  type FinanceView,
  type Frequency,
  type InstallmentPlan,
  type OriginFilter,
  type RailLens,
  type Recurrence,
  type ScheduledItem,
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
  canUndo: boolean;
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
}

export type SheetState =
  | { kind: 'new'; modality: EntryModality }
  | { kind: 'inspectStatement'; id: string }
  | { kind: 'inspectScheduled'; id: string }
  | { kind: 'inspectRecurrence'; id: string }
  | { kind: 'inspectInstallment'; id: string };

export interface Snapshot extends Pick<FinanceDataset, 'recurrences' | 'installments' | 'scheduled'> {
  /** Lançamentos prependados são removidos pelo delta deste tamanho no UNDO. */
  statementLength: number;
}

export interface StatementAggregate {
  count: number;
  inCents: number;
  outCents: number;
}

const EMPTY_NEW_DRAFT: Omit<NewDraft, 'modality'> = {
  type: 'in',
  title: '',
  entity: '',
  category: 'Serviços',
  amount: '',
  date: TODAY_ISO,
  frequency: 'Mensal',
  installmentsTotal: 6,
  notes: '',
};

export function useFinanceWorkspace() {
  const [dataset, setDataset] = useState<FinanceDataset>(buildFinanceDataset);
  const snapshotRef = useRef<Snapshot | null>(null);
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
  const [dateRange, setDateRange] = useState<DateRange>({ start: '2026-12-01', end: '2026-12-31', label: 'Dezembro 2026', preset: 'thisMonth' });
  const [animatingIds, setAnimatingIds] = useState<ReadonlySet<string>>(() => new Set());
  const [lastLandedId, setLastLandedId] = useState<string | null>(null);
  const [sheet, setSheet] = useState<SheetState | null>(null);
  const [newDraft, setNewDraft] = useState<NewDraft>({ ...EMPTY_NEW_DRAFT, modality: 'realized' });
  const [anticipationDiscount, setAnticipationDiscount] = useState(5);
  const [toast, setToast] = useState<ToastState | null>(null);

  const hideToast = useCallback(() => {
    window.clearTimeout(toastTimerRef.current);
    setToast(null);
  }, []);

  const showToast = useCallback((message: string, canUndo: boolean) => {
    window.clearTimeout(toastTimerRef.current);
    setToast({ message, canUndo });
    toastTimerRef.current = window.setTimeout(() => setToast(null), 5200);
  }, []);

  /** Salva o que uma mutação pode desfazer (arrays substituídos por cópia). */
  const saveSnapshot = useCallback(() => {
    snapshotRef.current = {
      statementLength: dataset.statement.length,
      recurrences: dataset.recurrences.map((item) => ({ ...item })),
      installments: dataset.installments.map((item) => ({ ...item })),
      scheduled: dataset.scheduled.map((item) => ({ ...item })),
    };
  }, [dataset]);

  const undoLast = useCallback(() => {
    const snapshot = snapshotRef.current;
    if (!snapshot) return;
    snapshotRef.current = null;
    setDataset((prev) => {
      const prepended = prev.statement.length - snapshot.statementLength;
      return {
        statement: prepended > 0 ? prev.statement.slice(prepended) : prev.statement,
        recurrences: snapshot.recurrences,
        installments: snapshot.installments,
        scheduled: snapshot.scheduled,
      };
    });
    hideToast();
  }, [hideToast]);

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
      if (rec.type === 'out') toPay += rec.amountCents;
      else toReceive += rec.amountCents;
    }
    return { toPay, toReceive };
  }, [dataset.recurrences]);

  const payRecurrenceCycle = useCallback((recId: string) => {
    const rec = dataset.recurrences.find((item) => item.id === recId);
    if (!rec || !rec.active || animatingIds.has(recId)) return;
    animateAndThen(recId, () => {
      saveSnapshot();
      const nextCount = rec.cycleCount + 1;
      const newId = `stmt-rec-${Date.now()}`;
      const title = `Ciclo #${nextCount} · ${rec.title}`;
      const landed: StatementItem = {
        id: newId, title, entity: rec.entity, category: rec.category, tone: rec.tone,
        origin: `Assinatura (${rec.frequency})`, type: rec.type, amountCents: rec.amountCents, date: TODAY_ISO,
        notes: 'Ciclo recorrente registrado.',
      };
      setDataset((prev) => ({
        ...prev,
        statement: [landed, ...prev.statement],
        recurrences: prev.recurrences.map((item) => (item.id === recId ? { ...item, cycleCount: nextCount, date: addDaysIso(item.date, FREQUENCY_DAYS[item.frequency] ?? 30) } : item)),
      }));
      setLastLandedId(newId);
      showToast(`Ciclo #${nextCount} lançado no Extrato à esquerda!`, true);
    });
  }, [animateAndThen, animatingIds, dataset.recurrences, saveSnapshot, showToast]);

  const payInstallmentNext = useCallback((instId: string) => {
    const plan = dataset.installments.find((item) => item.id === instId);
    if (!plan || plan.status === 'paid' || animatingIds.has(instId)) return;
    animateAndThen(instId, () => {
      saveSnapshot();
      const curLabel = installmentLabel(plan.current, plan.total);
      const newId = `stmt-inst-${Date.now()}`;
      const landed: StatementItem = {
        id: newId, title: `Parcela ${curLabel} · ${plan.title}`, entity: plan.entity, category: plan.category, tone: plan.tone,
        origin: `Parcela ${curLabel}`, type: plan.type, amountCents: plan.amountCents, date: TODAY_ISO,
        notes: `Parcela ${curLabel} compensada.`,
      };
      setDataset((prev) => ({
        ...prev,
        statement: [landed, ...prev.statement],
        installments: prev.installments.map((item) => {
          if (item.id !== instId) return item;
          if (item.current >= item.total) return { ...item, status: 'paid' };
          return { ...item, current: item.current + 1, date: addDaysIso(item.date, 30) };
        }),
      }));
      setLastLandedId(newId);
      showToast(`Parcela ${curLabel} lançada no Extrato!`, true);
    });
  }, [animateAndThen, animatingIds, dataset.installments, saveSnapshot, showToast]);

  const settleScheduledItem = useCallback((schId: string) => {
    const item = dataset.scheduled.find((entry) => entry.id === schId);
    if (!item || animatingIds.has(schId)) return;
    animateAndThen(schId, () => {
      saveSnapshot();
      const newId = `stmt-sch-${Date.now()}`;
      const landed: StatementItem = { ...item, id: newId, origin: 'À vista', date: TODAY_ISO };
      setDataset((prev) => ({
        ...prev,
        statement: [landed, ...prev.statement],
        scheduled: prev.scheduled.filter((entry) => entry.id !== schId),
      }));
      setLastLandedId(newId);
      showToast(`"${item.title}" efetivado no Extrato!`, true);
    });
  }, [animateAndThen, animatingIds, dataset.scheduled, saveSnapshot, showToast]);

  const anticipateInstallment = useCallback((instId: string) => {
    const plan = dataset.installments.find((item) => item.id === instId);
    if (!plan || plan.status === 'paid') return;
    saveSnapshot();
    const remaining = plan.total - plan.current + 1;
    const netCents = Math.round(plan.amountCents * remaining * (1 - anticipationDiscount / 100));
    const rangeLabel = `${pad2(plan.current)}–${pad2(plan.total)}/${pad2(plan.total)}`;
    const newId = `stmt-ant-${Date.now()}`;
    const landed: StatementItem = {
      id: newId, title: `Quitação Antecipada (${rangeLabel}) · ${plan.title}`, entity: plan.entity, category: plan.category, tone: plan.tone,
      origin: `Antecipação (${anticipationDiscount}%)`, type: plan.type, amountCents: netCents, date: TODAY_ISO,
      notes: `${remaining} parcelas quitadas.`,
    };
    setDataset((prev) => ({
      ...prev,
      statement: [landed, ...prev.statement],
      installments: prev.installments.map((item) => (item.id === instId ? { ...item, current: item.total, status: 'paid' } : item)),
    }));
    setLastLandedId(newId);
    setSheet(null);
    showToast(`${remaining} parcelas quitadas (${formatBrl(netCents)}) e lançadas no Extrato!`, true);
  }, [anticipationDiscount, dataset.installments, saveSnapshot, showToast]);

  const toggleRecurrenceActive = useCallback((recId: string) => {
    const rec = dataset.recurrences.find((item) => item.id === recId);
    if (!rec) return;
    saveSnapshot();
    const nextActive = !rec.active;
    setDataset((prev) => ({
      ...prev,
      recurrences: prev.recurrences.map((item) => (item.id === recId ? { ...item, active: nextActive } : item)),
    }));
    showToast(nextActive ? 'Recorrência reativada.' : 'Recorrência pausada.', true);
  }, [dataset.recurrences, saveSnapshot, showToast]);

  const openNewSheet = useCallback((modality: EntryModality = 'realized') => {
    setNewDraft({ ...EMPTY_NEW_DRAFT, modality });
    setSheet({ kind: 'new', modality });
  }, []);

  const closeSheet = useCallback(() => setSheet(null), []);

  const submitNewEntry = useCallback(() => {
    const amountCents = parseAmountToCents(newDraft.amount);
    const title = newDraft.title.trim();
    if (!title || amountCents === null) return false;
    saveSnapshot();
    const tone = newDraft.type === 'in' ? 1 : 0;
    const entity = newDraft.entity.trim() || 'Lançamento Direto';
    const notes = newDraft.notes.trim();
    const date = newDraft.date || TODAY_ISO;

    if (newDraft.modality === 'realized') {
      const newId = `stmt-${Date.now()}`;
      const landed: StatementItem = { id: newId, title, entity, category: newDraft.category, tone, origin: 'À vista', type: newDraft.type, amountCents, date, notes };
      setDataset((prev) => ({ ...prev, statement: [landed, ...prev.statement] }));
      setLastLandedId(newId);
      showToast(`"${title}" lançado no Extrato Bancário.`, true);
    } else if (newDraft.modality === 'scheduled') {
      const item: ScheduledItem = { id: `sch-${Date.now()}`, title, entity, category: newDraft.category, tone, type: newDraft.type, amountCents, date, notes };
      setDataset((prev) => ({ ...prev, scheduled: [item, ...prev.scheduled] }));
      showToast(`"${title}" agendado.`, true);
    } else if (newDraft.modality === 'recurring') {
      const item: Recurrence = { id: `rec-${Date.now()}`, title, entity: newDraft.entity.trim() || 'Assinante', category: newDraft.category, tone, frequency: newDraft.frequency, type: newDraft.type, amountCents, date, active: true, cycleCount: 0, notes };
      setDataset((prev) => ({ ...prev, recurrences: [item, ...prev.recurrences] }));
      showToast(`Recorrência "${title}" criada.`, true);
    } else {
      const total = Math.max(2, Math.min(48, Math.trunc(newDraft.installmentsTotal) || 2));
      const perInstCents = Math.round(amountCents / total);
      const item: InstallmentPlan = { id: `inst-${Date.now()}`, title, entity: newDraft.entity.trim() || 'Contrato', category: newDraft.category, tone, type: newDraft.type, amountCents: perInstCents, date, current: 1, total, status: 'open', notes };
      setDataset((prev) => ({ ...prev, installments: [item, ...prev.installments] }));
      showToast(`Parcelamento ${total}x de ${formatBrl(perInstCents)} criado.`, true);
    }
    setSheet(null);
    return true;
  }, [newDraft, saveSnapshot, showToast]);

  /** Salva a edição da gaveta de inspeção no item inspecionado. */
  const saveSheetEdits = useCallback((edits: DraftEdits) => {
    if (!sheet || sheet.kind === 'new') return;
    const { kind, id } = sheet;
    saveSnapshot();
    const amountCents = parseAmountToCents(edits.amount);
    const patch = <T extends { title: string; entity: string; amountCents: number; date: string; notes: string }>(item: T): T => ({
      ...item,
      title: edits.title.trim() || item.title,
      entity: edits.entity.trim() || item.entity,
      amountCents: amountCents ?? item.amountCents,
      date: edits.date || item.date,
      notes: edits.notes.trim(),
    });
    if (kind === 'inspectStatement') {
      setDataset((prev) => ({ ...prev, statement: prev.statement.map((item) => (item.id === id ? patch(item) : item)) }));
    } else if (kind === 'inspectScheduled') {
      setDataset((prev) => ({ ...prev, scheduled: prev.scheduled.map((item) => (item.id === id ? patch(item) : item)) }));
    } else if (kind === 'inspectRecurrence') {
      setDataset((prev) => ({ ...prev, recurrences: prev.recurrences.map((item) => (item.id === id ? { ...patch(item), frequency: edits.frequency ?? item.frequency } : item)) }));
    } else {
      setDataset((prev) => ({ ...prev, installments: prev.installments.map((item) => (item.id === id ? patch(item) : item)) }));
    }
    setSheet(null);
    showToast('Registro atualizado.', false);
  }, [sheet, saveSnapshot, showToast]);

  /** Abre a gaveta de inspeção a partir de qualquer lista. */
  const inspect = useCallback((kind: Exclude<SheetState['kind'], 'new'>, id: string) => setSheet({ kind, id }), []);

  const statusOf = useCallback((id: string) => animatingIds.has(id), [animatingIds]);

  return {
    dataset,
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
    undoLast,
    hideToast,
  };
}

export type FinanceWorkspace = ReturnType<typeof useFinanceWorkspace>;
