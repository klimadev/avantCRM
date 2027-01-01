import { useMemo } from 'react';
import { Icon } from '../Icon';
import { EntryIcon, PayButton, SignedAmount } from './FinancePrimitives';
import { formatCompactBrl, formatDateCompact, formatDateShort, installmentLabel } from './financeFormat';
import { TODAY_ISO } from './financeData';
import type { FinanceWorkspace } from './useFinanceWorkspace';

interface ManagementListProps {
  workspace: Pick<
    FinanceWorkspace,
    | 'filteredRecurrences'
    | 'filteredInstallments'
    | 'search'
    | 'statusOf'
    | 'payRecurrenceCycle'
    | 'payInstallmentNext'
    | 'toggleRecurrenceActive'
    | 'openNewSheet'
    | 'inspect'
    | 'setView'
  >;
}

/** Lista de recorrências e lista de parcelamentos compartilham o mesmo esqueleto de linha. */
export function FinanceRecurrencesView({ workspace }: ManagementListProps) {
  const { filteredRecurrences, search, statusOf, payRecurrenceCycle, toggleRecurrenceActive, openNewSheet, inspect, setView } = workspace;
  const totals = useMemo(() => {
    let inCents = 0;
    let outCents = 0;
    for (const rec of filteredRecurrences) {
      if (!rec.active) continue;
      if (rec.type === 'in') inCents += rec.amountCents;
      else outCents += rec.amountCents;
    }
    return { inCents, outCents };
  }, [filteredRecurrences]);

  return (
    <div className="fin-management">
      <div className="fin-management-bar">
        <button type="button" className="button button-quiet button-compact" onClick={() => setView('workspace')}>
          <Icon name="chevron-left" size={15} /> Voltar ao Workspace
        </button>
        <button type="button" className="button button-primary button-compact" onClick={() => openNewSheet('recurring')}>
          <Icon name="plus" size={15} /> Nova Recorrência
        </button>
      </div>

      <section className="fin-statement-card fin-list-card" aria-label="Recorrências">
        <header className="fin-list-head">
          <div>
            <h2>Gerenciamento Completo de Recorrências</h2>
            <p>
              {filteredRecurrences.length.toLocaleString('pt-BR')} contrato(s) · ativas {formatCompactBrl(totals.inCents)} recebem / {formatCompactBrl(totals.outCents)} pagam
              {search.trim() ? ` · filtro "${search.trim()}"` : ''}
            </p>
          </div>
        </header>
        <div className="fin-list-cols fin-list-cols-rec" aria-hidden="true">
          <span>Contrato recorrente</span>
          <span>Frequência</span>
          <span>Próximo ciclo</span>
          <span className="fin-align-right">Valor</span>
          <span className="fin-align-right">Ação</span>
        </div>
        <ul className="fin-list-scroll">
          {filteredRecurrences.slice(0, 200).map((rec) => {
            const busy = statusOf(rec.id);
            return (
              <li key={rec.id} className={`fin-list-row ${rec.active ? '' : 'is-paused'}`.trim()}>
                <button type="button" className="fin-list-main" onClick={() => inspect('inspectRecurrence', rec.id)}>
                  <EntryIcon item={rec} icon="refresh" />
                  <span className="fin-list-copy">
                    <span className="fin-row-title">{rec.title}</span>
                    <span className="fin-row-meta">{rec.entity} · Ciclo #{rec.cycleCount} · Próx: {formatDateShort(rec.date)}</span>
                  </span>
                </button>
                <span className="fin-list-cell">
                  <span className="fin-freq-pill">{rec.frequency}</span>
                </span>
                <span className="fin-list-cell fin-money fin-list-date">{formatDateCompact(rec.date, TODAY_ISO)}</span>
                <SignedAmount item={rec} className="fin-list-amount" />
                <span className="fin-list-action">
                  {rec.active ? (
                    <PayButton active={busy} busy={busy} compact label="Registrar Pago" busyLabel="No Extrato!" onClick={() => payRecurrenceCycle(rec.id)} />
                  ) : (
                    <div className="fin-rail-paused-actions">
                      <span className="fin-rail-paused-tag">Pausada</span>
                      <button type="button" className="fin-rail-link" onClick={() => toggleRecurrenceActive(rec.id)}>Retomar</button>
                    </div>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
        {filteredRecurrences.length > 200 ? <p className="fin-list-footnote">Exibindo 200 de {filteredRecurrences.length.toLocaleString('pt-BR')} · refine com a busca global.</p> : null}
      </section>
    </div>
  );
}

export function FinanceInstallmentsView({ workspace }: ManagementListProps) {
  const { filteredInstallments, search, statusOf, payInstallmentNext, openNewSheet, inspect, setView } = workspace;
  const openCount = useMemo(() => filteredInstallments.filter((inst) => inst.status !== 'paid').length, [filteredInstallments]);

  return (
    <div className="fin-management">
      <div className="fin-management-bar">
        <button type="button" className="button button-quiet button-compact" onClick={() => setView('workspace')}>
          <Icon name="chevron-left" size={15} /> Voltar ao Workspace
        </button>
        <button type="button" className="button button-primary button-compact" onClick={() => openNewSheet('installment')}>
          <Icon name="plus" size={15} /> Novo Parcelamento
        </button>
      </div>

      <section className="fin-statement-card fin-list-card" aria-label="Parcelamentos">
        <header className="fin-list-head">
          <div>
            <h2>Gerenciamento Completo de Parcelamentos</h2>
            <p>
              {filteredInstallments.length.toLocaleString('pt-BR')} plano(s) · {openCount.toLocaleString('pt-BR')} em aberto
              {search.trim() ? ` · filtro "${search.trim()}"` : ''}
            </p>
          </div>
        </header>
        <div className="fin-list-cols fin-list-cols-inst" aria-hidden="true">
          <span>Contrato parcelado</span>
          <span>Andamento</span>
          <span className="fin-align-right">Parcela</span>
          <span className="fin-align-right">Ação</span>
        </div>
        <ul className="fin-list-scroll">
          {filteredInstallments.slice(0, 200).map((inst) => {
            const busy = statusOf(inst.id);
            const paid = inst.status === 'paid';
            const progress = Math.round((inst.current / inst.total) * 100);
            return (
              <li key={inst.id} className={`fin-list-row ${paid ? 'is-paid' : ''}`.trim()}>
                <button type="button" className="fin-list-main" onClick={() => inspect('inspectInstallment', inst.id)}>
                  <EntryIcon item={inst} icon="layers" />
                  <span className="fin-list-copy">
                    <span className="fin-row-title">{inst.title}</span>
                    <span className="fin-row-meta">{inst.entity} · {paid ? 'Quitado' : `Próx. ${formatDateShort(inst.date)}`}</span>
                  </span>
                </button>
                <span className="fin-list-cell fin-progress-cell">
                  <span className="fin-progress-track" aria-hidden="true">
                    <span className="fin-progress-fill" style={{ width: `${progress}%` }} />
                  </span>
                  <span className="fin-money fin-progress-label">{installmentLabel(inst.current, inst.total)}</span>
                </span>
                <SignedAmount item={inst} className="fin-list-amount" />
                <span className="fin-list-action">
                  {paid ? (
                    <span className="fin-rail-paid"><Icon name="check" size={13} /> Quitado</span>
                  ) : (
                    <PayButton active={busy} busy={busy} compact label={`Baixar ${installmentLabel(inst.current, inst.total)}`} busyLabel="No Extrato!" onClick={() => payInstallmentNext(inst.id)} />
                  )}
                </span>
              </li>
            );
          })}
        </ul>
        {filteredInstallments.length > 200 ? <p className="fin-list-footnote">Exibindo 200 de {filteredInstallments.length.toLocaleString('pt-BR')} · refine com a busca global.</p> : null}
      </section>
    </div>
  );
}
