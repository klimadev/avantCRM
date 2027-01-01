import type { RefObject } from 'react';
import { Icon } from '../Icon';
import { FinanceCalendar } from './FinanceCalendar';
import { EntryIcon } from './FinancePrimitives';
import { formatCompactBrl, formatDateCompact, formatDecimal } from './financeFormat';
import { TODAY_ISO, type DirectionFilter, type OriginFilter } from './financeData';
import type { FinanceWorkspace } from './useFinanceWorkspace';

const ORIGIN_OPTIONS: { value: OriginFilter; label: string }[] = [
  { value: 'all', label: 'Origens' },
  { value: 'Assinatura', label: 'Assinaturas' },
  { value: 'Parcela', label: 'Parcelas' },
  { value: 'À vista', label: 'À vista' },
  { value: 'Antecipação', label: 'Antecipação' },
  { value: 'PIX Automático', label: 'PIX Automático' },
];

const DIRECTION_OPTIONS: { value: DirectionFilter; label: string }[] = [
  { value: 'all', label: 'Tudo' },
  { value: 'in', label: 'Entradas' },
  { value: 'out', label: 'Saídas' },
];

interface StatementProps {
  searchInputRef: RefObject<HTMLInputElement | null>;
  workspace: Pick<
    FinanceWorkspace,
    | 'filteredStatement'
    | 'search'
    | 'setSearch'
    | 'directionFilter'
    | 'setDirectionFilter'
    | 'originFilter'
    | 'setOriginFilter'
    | 'sortOrder'
    | 'setSortOrder'
    | 'dateRange'
    | 'setDateRange'
    | 'lastLandedId'
    | 'inspect'
  >;
}

export function FinanceStatement({ workspace, searchInputRef }: StatementProps) {
  const {
    filteredStatement, search, setSearch, directionFilter, setDirectionFilter, originFilter, setOriginFilter,
    dateRange, setDateRange, lastLandedId, inspect,
  } = workspace;
  const { items, aggregate } = filteredStatement;
  const visibleItems = items.slice(0, 60);

  return (
    <section className="fin-statement-card" aria-label="Extrato bancário">
      <header className="fin-statement-head">
        <div className="fin-statement-title">
          <span className="fin-statement-icon" aria-hidden="true">$</span>
          <div>
            <h2>Extrato Bancário</h2>
            <p className="fin-statement-agg">
              <strong>{aggregate.count.toLocaleString('pt-BR')}</strong> de {items.length.toLocaleString('pt-BR')}
              <span className="fin-agg-sep" aria-hidden="true">·</span>
              <span className="fin-agg-in">+{formatCompactBrl(aggregate.inCents)}</span>
              <span className="fin-agg-sep" aria-hidden="true">·</span>
              <span className="fin-agg-out">−{formatCompactBrl(aggregate.outCents)}</span>
            </p>
          </div>
        </div>
      </header>

      <div className="fin-statement-controls">
        <div className="search-input fin-statement-search">
          <Icon name="search" size={14} />
          <input
            ref={searchInputRef}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Pesquisar em 100.000+ lançamentos..."
            aria-label="Buscar lançamentos"
          />
          <kbd className="fin-kbd" title="Atalho: /">/</kbd>
        </div>
        <label className="fin-select-wrap">
          <span className="fin-visually-hidden">Direção</span>
          <select className="select-compact" value={directionFilter} onChange={(event) => setDirectionFilter(event.target.value as DirectionFilter)}>
            {DIRECTION_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
        <label className="fin-select-wrap">
          <span className="fin-visually-hidden">Origem</span>
          <select className="select-compact" value={originFilter} onChange={(event) => setOriginFilter(event.target.value as OriginFilter)}>
            {ORIGIN_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
        <FinanceCalendar value={dateRange} onChange={setDateRange} />
      </div>

      <div className="fin-statement-table">
        <div className="fin-statement-cols fin-statement-cols-head" aria-hidden="true">
          <span>Movimentação Realizada</span>
          <span>Origem</span>
          <span>Data</span>
          <span className="fin-align-right">Valor</span>
        </div>
        <div
          className="fin-statement-viewport"
          role="list"
          aria-label={`${items.length} lançamentos filtrados`}
        >
          {items.length === 0 ? (
            <div className="fin-statement-empty">
              <Icon name="search" size={22} />
              <strong>Nenhum lançamento encontrado</strong>
              <span>Tente outro período, direção ou termo de busca.</span>
            </div>
          ) : (
            visibleItems.map((item) => {
              const landed = item.id === lastLandedId;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="listitem"
                  className={`fin-statement-row ${landed ? 'fin-row-landed' : ''}`.trim()}
                  onClick={() => inspect('inspectStatement', item.id)}
                >
                  <span className="fin-row-main">
                    <EntryIcon item={item} />
                    <span className="fin-row-copy">
                      <span className="fin-row-title">{item.title}</span>
                      <span className="fin-row-meta">{item.entity} · {item.category}</span>
                    </span>
                  </span>
                  <span className="fin-row-origin">
                    <span className={`fin-origin-pill ${item.origin.startsWith('Assinatura') ? 'is-recurring' : item.origin.startsWith('Parcela') ? 'is-installment' : item.origin.startsWith('Antecipação') ? 'is-anticipation' : ''}`.trim()}>
                      {item.origin}
                    </span>
                  </span>
                  <span className="fin-row-date fin-money">{formatDateCompact(item.date, TODAY_ISO)}</span>
                  {(() => {
                    const [intPart, decPart] = formatDecimal(item.amountCents).split(',');
                    const sign = item.type === 'in' ? '+ ' : '− ';
                    return (
                      <span className={`fin-amount fin-amount-${item.type} fin-row-amount fin-money`}>
                        {sign}R$ {intPart}<span className="fin-row-amount-dec">,{decPart ?? '00'}</span>
                      </span>
                    );
                  })()}
                </button>
              );
            })
          )}
        </div>
        {items.length > visibleItems.length ? (
          <p className="fin-statement-more">
            Mostrando {visibleItems.length.toLocaleString('pt-BR')} de {items.length.toLocaleString('pt-BR')} lançamentos. Refine a busca ou o período para ver os demais.
          </p>
        ) : null}
      </div>
    </section>
  );
}

