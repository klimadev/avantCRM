import { useState } from 'react';
import { Icon } from '../Icon';
import { Sheet } from '../Sheet';
import { EntryIcon } from './FinancePrimitives';
import { formatBrl, formatDateShort, formatDecimal, installmentLabel, parseAmountToCents } from './data/financeFormat';
import { FINANCE_CATEGORIES, FREQUENCIES, frequencyHint, type EntryModality, type EntryType, type FinanceDataset, type Frequency } from './data/financeData';
import type { DraftEdits, FinanceWorkspace, NewDraft } from './hooks/useFinanceWorkspace';

interface FinanceSheetProps {
  dataset: FinanceDataset;
  workspace: Pick<
    FinanceWorkspace,
    | 'sheet'
    | 'closeSheet'
    | 'newDraft'
    | 'setNewDraft'
    | 'anticipationDiscount'
    | 'setAnticipationDiscount'
    | 'submitNewEntry'
    | 'saveSheetEdits'
    | 'anticipateInstallment'
    | 'toggleRecurrenceActive'
  >;
}

const MODALITY_OPTIONS: { id: EntryModality; label: string; hint: string; icon: 'receipt' | 'calendar' | 'refresh' | 'layers' }[] = [
  { id: 'realized', label: 'Pago agora', hint: 'Entra direto no Extrato', icon: 'receipt' },
  { id: 'scheduled', label: 'Agendar futuro', hint: 'Fila de compromissos', icon: 'calendar' },
  { id: 'recurring', label: 'Recorrente', hint: 'Contrato com ciclo', icon: 'refresh' },
  { id: 'installment', label: 'Parcelado', hint: 'Divide em N parcelas', icon: 'layers' },
];

function TypeToggle({ value, onChange }: { value: EntryType; onChange: (type: EntryType) => void }) {
  return (
    <div className="fin-type-toggle" role="group" aria-label="Tipo do lançamento">
      {(['in', 'out'] as EntryType[]).map((type) => (
        <button
          key={type}
          type="button"
          className={`fin-type-option fin-type-${type} ${value === type ? 'is-active' : ''}`}
          onClick={() => onChange(type)}
          aria-pressed={value === type}
        >
          <Icon name={type === 'in' ? 'download' : 'export'} size={14} />
          {type === 'in' ? 'Entrada' : 'Saída'}
        </button>
      ))}
    </div>
  );
}

function NewEntryBody({ draft, setDraft }: { draft: NewDraft; setDraft: (draft: NewDraft) => void }) {
  const patch = (partial: Partial<NewDraft>) => setDraft({ ...draft, ...partial });
  const amountCents = parseAmountToCents(draft.amount);
  const categoryOptions = FINANCE_CATEGORIES;
  const previewPer = amountCents && draft.installmentsTotal > 0 ? Math.round(amountCents / draft.installmentsTotal) : null;

  return (
    <div className="fin-sheet-body">
      <div className="fin-sheet-field">
        <span className="field-label">Fluxo</span>
        <TypeToggle value={draft.type} onChange={(type) => patch({ type })} />
      </div>

      <div className="fin-sheet-field">
        <span className="field-label">Como registrar?</span>
        <div className="fin-modality-grid">
          {MODALITY_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              className={`fin-modality ${draft.modality === option.id ? 'is-active' : ''}`}
              onClick={() => patch({ modality: option.id })}
              aria-pressed={draft.modality === option.id}
            >
              <Icon name={option.icon} size={16} />
              <strong>{option.label}</strong>
              <small>{option.hint}</small>
            </button>
          ))}
        </div>
      </div>

      <label className="fin-sheet-field">
        <span className="field-label">Valor ({draft.type === 'in' ? 'recebido' : 'pago'})</span>
        <div className="fin-amount-input-wrap">
          <span className="fin-amount-prefix">R$</span>
          <input
            className="text-input fin-amount-input"
            inputMode="decimal"
            value={draft.amount}
            onChange={(event) => patch({ amount: event.target.value })}
            placeholder="0,00"
            autoComplete="off"
            aria-invalid={draft.amount.length > 0 && amountCents === null}
          />
        </div>
        {amountCents !== null ? <span className="field-hint">Será registrado como {formatBrl(amountCents, draft.type)}.</span> : null}
      </label>

      {draft.modality === 'recurring' ? (
        <div className="fin-sheet-row">
          <label className="fin-sheet-field">
            <span className="field-label">Frequência</span>
            <select className="text-input" value={draft.frequency} onChange={(event) => patch({ frequency: event.target.value as Frequency })}>
              {FREQUENCIES.map((frequency) => (
                <option key={frequency} value={frequency}>{frequency} ({frequencyHint(frequency, draft.intervalDays)})</option>
              ))}
            </select>
          </label>
          <label className="fin-sheet-field">
            <span className="field-label">Primeiro ciclo</span>
            <input type="date" className="text-input" value={draft.date} onChange={(event) => patch({ date: event.target.value })} />
          </label>
        </div>
      ) : null}

      {draft.modality === 'recurring' && draft.frequency === 'Personalizada' ? (
        <label className="fin-sheet-field">
          <span className="field-label">Intervalo personalizado (dias)</span>
          <input
            type="number"
            min={1}
            max={365}
            className="text-input"
            value={draft.intervalDays}
            onChange={(event) => patch({ intervalDays: Math.max(1, Math.min(365, Math.trunc(Number(event.target.value)) || 1)) })}
          />
        </label>
      ) : null}

      {draft.modality === 'installment' ? (
        <div className="fin-sheet-row">
          <label className="fin-sheet-field">
            <span className="field-label">Número de parcelas</span>
            <input
              type="number"
              min={2}
              max={48}
              className="text-input"
              value={draft.installmentsTotal}
              onChange={(event) => patch({ installmentsTotal: Math.max(2, Math.min(48, Number(event.target.value) || 2)) })}
            />
          </label>
          <div className="fin-sheet-field fin-installment-preview">
            <span className="field-label">Prévia</span>
            <span className="fin-installment-preview-value fin-money">
              {previewPer ? `${draft.installmentsTotal}x de ${formatBrl(previewPer)}` : 'Informe o valor total'}
            </span>
          </div>
        </div>
      ) : null}

      <label className="fin-sheet-field">
        <span className="field-label">Título</span>
        <input className="text-input" value={draft.title} onChange={(event) => patch({ title: event.target.value })} placeholder="Ex.: Projeto Implantação CRM" />
      </label>

      <div className="fin-sheet-row">
        <label className="fin-sheet-field">
          <span className="field-label">Contraparte</span>
          <input className="text-input" value={draft.entity} onChange={(event) => patch({ entity: event.target.value })} placeholder="Cliente ou fornecedor" />
        </label>
        {draft.modality !== 'recurring' ? (
          <label className="fin-sheet-field">
            <span className="field-label">{draft.modality === 'installment' ? 'Primeira parcela' : 'Data'}</span>
            <input type="date" className="text-input" value={draft.date} onChange={(event) => patch({ date: event.target.value })} />
          </label>
        ) : null}
      </div>

      <label className="fin-sheet-field">
        <span className="field-label">Categoria</span>
        <select className="text-input" value={draft.category} onChange={(event) => patch({ category: event.target.value })}>
          {categoryOptions.map((category) => (
            <option key={category} value={category}>{category}</option>
          ))}
        </select>
      </label>

      <label className="fin-sheet-field">
        <span className="field-label">Observações</span>
        <textarea className="text-input fin-sheet-textarea" rows={2} value={draft.notes} onChange={(event) => patch({ notes: event.target.value })} placeholder="Notas internas, NF, conta..." />
      </label>
    </div>
  );
}

type InspectTarget =
  | { kind: 'statement'; item: FinanceDataset['statement'][number] }
  | { kind: 'scheduled'; item: FinanceDataset['scheduled'][number] }
  | { kind: 'recurrence'; item: FinanceDataset['recurrences'][number] }
  | { kind: 'installment'; item: FinanceDataset['installments'][number] };

function resolveTarget(dataset: FinanceDataset, sheet: FinanceWorkspace['sheet']): InspectTarget | null {
  if (!sheet || sheet.kind === 'new') return null;
  if (sheet.kind === 'inspectStatement') {
    const item = dataset.statement.find((entry) => entry.id === sheet.id);
    return item ? { kind: 'statement', item } : null;
  }
  if (sheet.kind === 'inspectScheduled') {
    const item = dataset.scheduled.find((entry) => entry.id === sheet.id);
    return item ? { kind: 'scheduled', item } : null;
  }
  if (sheet.kind === 'inspectRecurrence') {
    const item = dataset.recurrences.find((entry) => entry.id === sheet.id);
    return item ? { kind: 'recurrence', item } : null;
  }
  const item = dataset.installments.find((entry) => entry.id === sheet.id);
  return item ? { kind: 'installment', item } : null;
}

function initialEdits(target: InspectTarget): DraftEdits {
  const { item } = target;
  return {
    title: item.title,
    entity: item.entity,
    amount: formatDecimal(item.amountCents),
    date: item.date,
    notes: item.notes,
    frequency: target.kind === 'recurrence' ? target.item.frequency : undefined,
    intervalDays: target.kind === 'recurrence' ? (target.item.intervalDays ?? undefined) : undefined,
  };
}

function InspectBody({
  target,
  workspace,
  edits,
  onPatch,
}: {
  target: InspectTarget;
  workspace: FinanceSheetProps['workspace'];
  edits: DraftEdits;
  onPatch: (partial: Partial<DraftEdits>) => void;
}) {
  const { item } = target;
  const { anticipationDiscount, setAnticipationDiscount, anticipateInstallment, toggleRecurrenceActive } = workspace;
  const plan = target.kind === 'installment' ? target.item : null;
  const rec = target.kind === 'recurrence' ? target.item : null;
  const installmentInfo = plan ? `Parcela ${installmentLabel(plan.current, plan.total)}` : null;
  const remaining = plan ? plan.total - plan.current + 1 : 0;
  const grossCents = plan ? plan.amountCents * remaining : 0;
  const discount = Math.max(0, Math.min(60, anticipationDiscount));
  const netCents = Math.round(grossCents * (1 - discount / 100));

  return (
    <div className="fin-sheet-body">
      <div className="fin-inspect-hero">
        <EntryIcon item={item} />
        <div className="fin-inspect-hero-copy">
          <span className="fin-inspect-id">#{item.id.slice(-8).toUpperCase()}</span>
          <span className="fin-inspect-amount fin-money">{formatBrl(item.amountCents, item.type)}</span>
          <span className="fin-inspect-sub">
            {installmentInfo}
            {rec ? `${rec.frequency} (${frequencyHint(rec.frequency, rec.intervalDays)}) · Ciclo #${rec.cycleCount}` : null}
            {target.kind === 'scheduled' ? `Agendado para ${formatDateShort(item.date)}` : null}
            {target.kind === 'statement' ? `${item.entity} · ${item.category}` : null}
          </span>
        </div>
        {rec ? (
          <button
            type="button"
            className={`fin-status-toggle ${rec.active ? 'is-active' : 'is-paused'}`}
            onClick={() => toggleRecurrenceActive(rec.id)}
            aria-pressed={rec.active}
          >
            <Icon name={rec.active ? 'check' : 'pause'} size={13} />
            {rec.active ? 'Ativa' : 'Pausada'}
          </button>
        ) : null}
      </div>

      {plan && plan.status !== 'paid' ? (
        <div className="fin-anticipation-card">
          <div className="fin-anticipation-head">
            <span className="fin-anticipation-title">
              <Icon name="spark" size={15} /> Antecipar {remaining} Parcela{remaining === 1 ? '' : 's'} Restante{remaining === 1 ? '' : 's'}
            </span>
            <label className="fin-discount-field">
              <span>Desconto</span>
              <input
                type="number"
                min={0}
                max={60}
                value={discount}
                onChange={(event) => setAnticipationDiscount(Math.max(0, Math.min(60, Number(event.target.value) || 0)))}
                aria-label="Percentual de desconto na antecipação"
              />
              <span>%</span>
            </label>
          </div>
          <div className="fin-anticipation-lines">
            <span className="fin-anticipation-line">
              <span>Valor bruto ({remaining}x)</span>
              <s className="fin-money">{formatBrl(grossCents)}</s>
            </span>
            <span className="fin-anticipation-line fin-anticipation-total">
              <span>Total com desconto</span>
              <strong className="fin-money">{formatBrl(netCents)}</strong>
            </span>
          </div>
          <button type="button" className="button button-primary fin-anticipation-action" onClick={() => anticipateInstallment(plan.id)}>
            <Icon name="spark" size={14} /> Quitar e lançar no Extrato
          </button>
        </div>
      ) : null}

      <label className="fin-sheet-field">
        <span className="field-label">Título</span>
        <input className="text-input" value={edits.title} onChange={(event) => onPatch({ title: event.target.value })} />
      </label>

      <div className="fin-sheet-row">
        <label className="fin-sheet-field">
          <span className="field-label">Contraparte</span>
          <input className="text-input" value={edits.entity} onChange={(event) => onPatch({ entity: event.target.value })} />
        </label>
        <label className="fin-sheet-field">
          <span className="field-label">{rec ? 'Próximo ciclo' : plan ? 'Próxima parcela' : 'Data'}</span>
          <input type="date" className="text-input" value={edits.date} onChange={(event) => onPatch({ date: event.target.value })} />
        </label>
      </div>

      <label className="fin-sheet-field">
        <span className="field-label">Valor</span>
        <div className="fin-amount-input-wrap">
          <span className="fin-amount-prefix">R$</span>
          <input className="text-input fin-amount-input" inputMode="decimal" value={edits.amount} onChange={(event) => onPatch({ amount: event.target.value })} />
        </div>
        {parseAmountToCents(edits.amount) === null ? <span className="field-hint fin-field-error">Informe um valor válido.</span> : null}
      </label>

      <label className="fin-sheet-field">
        <span className="field-label">Observações</span>
        <textarea className="text-input fin-sheet-textarea" rows={2} value={edits.notes} onChange={(event) => onPatch({ notes: event.target.value })} />
      </label>
    </div>
  );
}

export function FinanceSheet({ dataset, workspace }: FinanceSheetProps) {
  const { sheet, closeSheet, newDraft, setNewDraft, submitNewEntry, saveSheetEdits } = workspace;
  const resolved = sheet && sheet.kind !== 'new' ? resolveTarget(dataset, sheet) : null;
  // A chave do alvo remonta o formulário a cada registro aberto; nada de reset manual de estado.
  const targetKey = resolved ? `${resolved.kind}:${resolved.item.id}` : 'none';
  const [draftState, setDraftState] = useState<{ key: string; edits: DraftEdits | null }>({ key: 'none', edits: null });
  const edits = draftState.key === targetKey && draftState.edits ? draftState.edits : resolved ? initialEdits(resolved) : null;

  if (!sheet) return null;
  if (sheet.kind !== 'new' && (!resolved || !edits)) return null;

  const patchEdits = (partial: Partial<DraftEdits>) => {
    if (!edits) return;
    setDraftState({ key: targetKey, edits: { ...edits, ...partial } });
  };

  if (sheet.kind === 'new') {
    const valid = newDraft.title.trim().length > 0 && parseAmountToCents(newDraft.amount) !== null;
    return (
      <Sheet
        open
        onClose={closeSheet}
        title="Novo Lançamento"
        subtitle="Extrato imediato, agendado, recorrente ou parcelado"
        width="md"
        testId="finance-sheet"
        footer={(
          <>
            <button type="button" className="button button-quiet" onClick={closeSheet}>Cancelar</button>
            <button type="button" className="button button-primary" disabled={!valid} onClick={() => { void submitNewEntry(); }}>Confirmar</button>
          </>
        )}
      >
        <NewEntryBody draft={newDraft} setDraft={setNewDraft} />
      </Sheet>
    );
  }

  const target = resolved!;
  const editing = edits!;
  const titles: Record<InspectTarget['kind'], string> = {
    recurrence: 'Editar Recorrência',
    installment: 'Detalhe do Parcelamento',
    scheduled: 'Compromisso Agendado',
    statement: 'Detalhe do Lançamento',
  };
  return (
    <Sheet
      open
      onClose={closeSheet}
      title={titles[target.kind]}
      subtitle="Inspecione, edite ou antecipe este compromisso"
      width="md"
      testId="finance-sheet"
      footer={(
        <>
          <button type="button" className="button button-quiet" onClick={closeSheet}>Fechar</button>
          <button type="button" className="button button-primary" disabled={parseAmountToCents(editing.amount) === null} onClick={() => saveSheetEdits(editing)}>Salvar</button>
        </>
      )}
    >
      <InspectBody target={target} workspace={workspace} edits={editing} onPatch={patchEdits} />
    </Sheet>
  );
}
