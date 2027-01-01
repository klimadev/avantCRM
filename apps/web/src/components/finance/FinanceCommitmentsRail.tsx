import { useMemo } from 'react';
import { Icon } from '../Icon';
import { PayButton } from './FinancePrimitives';
import { formatBrl, formatDateCompact, installmentLabel, searchBlob } from './data/financeFormat';
import { TODAY_ISO, type EntryType, type FinanceDataset, type RailLens } from './data/financeData';
import type { FinanceWorkspace } from './hooks/useFinanceWorkspace';

interface RailRow {
  id: string;
  kind: 'recurrence' | 'installment' | 'scheduled';
  title: string;
  meta: string;
  amountCents: number;
  type: EntryType;
  tone: number;
  paused: boolean;
  done: boolean;
}

interface RailProps {
  workspace: Pick<
    FinanceWorkspace,
    | 'dataset'
    | 'railLens'
    | 'setRailLens'
    | 'railSearch'
    | 'setRailSearch'
    | 'setView'
    | 'openNewSheet'
    | 'statusOf'
    | 'payRecurrenceCycle'
    | 'payInstallmentNext'
    | 'settleScheduledItem'
    | 'inspect'
    | 'toggleRecurrenceActive'
  >;
}

const RAIL_LENSES: { id: RailLens; label: string }[] = [
  { id: 'urgent', label: 'Urgentes' },
  { id: 'recurrences', label: 'Recorrentes' },
  { id: 'installments', label: 'Parcelas' },
];

function buildRailRows(dataset: FinanceDataset, lens: RailLens): RailRow[] {
  const rows: RailRow[] = [];
  if (lens === 'urgent' || lens === 'recurrences') {
    for (const rec of dataset.recurrences) {
      if (lens === 'urgent' && (!rec.active || rec.date !== TODAY_ISO)) continue;
      rows.push({
        id: rec.id,
        kind: 'recurrence',
        title: rec.title,
        meta: `${rec.frequency} · ${formatBrl(rec.amountCents)}`,
        amountCents: rec.amountCents,
        type: rec.type,
        tone: rec.tone,
        paused: !rec.active,
        done: false,
      });
    }
  }
  if (lens === 'urgent' || lens === 'installments') {
    for (const inst of dataset.installments) {
      if (lens === 'urgent' && (inst.status === 'paid' || inst.date !== TODAY_ISO)) continue;
      rows.push({
        id: inst.id,
        kind: 'installment',
        title: inst.title,
        meta: `Parcela ${installmentLabel(inst.current, inst.total)} · ${formatBrl(inst.amountCents)}`,
        amountCents: inst.amountCents,
        type: inst.type,
        tone: inst.tone,
        paused: false,
        done: inst.status === 'paid',
      });
    }
  }
  if (lens === 'urgent') {
    for (const sch of dataset.scheduled) {
      rows.push({
        id: sch.id,
        kind: 'scheduled',
        title: sch.title,
        meta: `${formatDateCompact(sch.date, TODAY_ISO)} · ${formatBrl(sch.amountCents)}`,
        amountCents: sch.amountCents,
        type: sch.type,
        tone: sch.tone,
        paused: false,
        done: false,
      });
    }
  }
  return rows;
}

export function FinanceCommitmentsRail({ workspace }: RailProps) {
  const {
    dataset, railLens, setRailLens, railSearch, setRailSearch, setView, openNewSheet,
    statusOf, payRecurrenceCycle, payInstallmentNext, settleScheduledItem, inspect, toggleRecurrenceActive,
  } = workspace;

  const rows = useMemo(() => {
    const all = buildRailRows(dataset, railLens);
    const query = railSearch.trim().toLowerCase();
    return query ? all.filter((row) => searchBlob(row.title, row.meta).includes(query)) : all;
  }, [dataset, railLens, railSearch]);

  const visibleRows = railLens === 'urgent' ? rows.slice(0, 5) : rows.slice(0, 24);

  return (
    <aside className="fin-rail" aria-label="Compromissos vivos">
      <div className="fin-rail-card">
        <header className="fin-rail-head">
          <div>
            <h2>Compromissos Vivos</h2>
            <p className="fin-rail-sub">Pague aqui para lançar direto no extrato</p>
          </div>
          <button type="button" className="fin-rail-add" onClick={() => openNewSheet('recurring')} aria-label="Novo lançamento recorrente" title="Novo recorrente">
            <Icon name="plus" size={16} />
          </button>
        </header>

        <div className="fin-rail-lens" role="tablist" aria-label="Lente da fila">
          {RAIL_LENSES.map((lens) => (
            <button
              key={lens.id}
              type="button"
              role="tab"
              aria-selected={railLens === lens.id}
              className={`fin-rail-lens-button ${railLens === lens.id ? 'is-active' : ''}`}
              onClick={() => setRailLens(lens.id)}
            >
              {lens.label}
            </button>
          ))}
        </div>

        <div className="search-input fin-rail-search">
          <Icon name="search" size={14} />
          <input
            value={railSearch}
            onChange={(event) => setRailSearch(event.target.value)}
            placeholder="Filtrar contrato ou parcela..."
            aria-label="Filtrar compromissos"
          />
        </div>

        <ul className="fin-rail-list">
          {visibleRows.length === 0 ? (
            <li className="fin-rail-empty">
              <Icon name="check-check" size={18} />
              <span>Nada pendente nesta fila.</span>
            </li>
          ) : visibleRows.map((row) => {
            const busy = statusOf(row.id);
            const inspectKind = row.kind === 'recurrence' ? 'inspectRecurrence' : row.kind === 'installment' ? 'inspectInstallment' : 'inspectScheduled';
            const payLabel = row.kind === 'recurrence' ? 'Pagar' : row.kind === 'installment' ? 'Baixar' : 'Efetivar';
            return (
              <li key={row.id} className={`fin-rail-row ${row.paused ? 'is-paused' : ''} ${busy ? 'is-busy' : ''}`.trim()}>
                <button type="button" className="fin-rail-row-main" onClick={() => inspect(inspectKind, row.id)} title="Inspecionar">
                  <span className={`fin-rail-kind fin-kind-${row.kind}`} aria-hidden="true">
                    <Icon name={row.kind === 'recurrence' ? (row.type === 'in' ? 'download' : 'export') : row.kind === 'installment' ? 'layers' : 'clock'} size={15} />
                  </span>
                  <span className="fin-rail-copy">
                    <span className="fin-rail-title">{row.title}</span>
                    <span className={`fin-rail-meta is-${row.kind}`}>{row.meta}</span>
                  </span>
                </button>
                <div className="fin-rail-action">
                  {row.done ? (
                    <span className="fin-rail-paid"><Icon name="check" size={13} /> Quitado</span>
                  ) : row.paused ? (
                    <div className="fin-rail-paused-actions">
                      <span className="fin-rail-paused-tag">Pausada</span>
                      <button type="button" className="fin-rail-link" onClick={() => toggleRecurrenceActive(row.id)}>Retomar</button>
                    </div>
                  ) : (
                    <PayButton
                      active={busy}
                      busy={busy}
                      compact
                      variant="quiet"
                      label={payLabel}
                      onClick={() => {
                        if (row.kind === 'recurrence') payRecurrenceCycle(row.id);
                        else if (row.kind === 'installment') payInstallmentNext(row.id);
                        else settleScheduledItem(row.id);
                      }}
                      ariaLabel={`${payLabel}: ${row.title}`}
                    />
                  )}
                </div>
              </li>
            );
          })}
        </ul>

        <footer className="fin-rail-footer">
          {railLens === 'installments' ? (
            <button type="button" className="fin-rail-footer-link" onClick={() => setView('installments')}>
              Abrir gestão completa de Parcelamentos ({dataset.installments.length.toLocaleString('pt-BR')})
              <Icon name="external" size={14} />
            </button>
          ) : (
            <button type="button" className="fin-rail-footer-link" onClick={() => setView('recurrences')}>
              Abrir gestão completa de Recorrências ({dataset.recurrences.length.toLocaleString('pt-BR')})
              <Icon name="external" size={14} />
            </button>
          )}
        </footer>
      </div>
    </aside>
  );
}
