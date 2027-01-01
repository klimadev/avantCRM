import { useEffect, useRef, useState, type RefObject } from 'react';
import { Icon } from '../Icon';
import { FinanceCalendar } from './FinanceCalendar';
import { EntryIcon } from './FinancePrimitives';
import { formatCompactBrl, formatDateCompact, formatDecimal } from './data/financeFormat';
import { ROW_HEIGHT, TODAY_ISO, type DirectionFilter, type OriginFilter, type StatementItem } from './data/financeData';
import type { FinanceWorkspace } from './hooks/useFinanceWorkspace';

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

const OVERSCAN_ROWS = 10;

interface VirtualRange {
  start: number;
  end: number;
}

/**
 * Virtualização sobre o scroll nativo: o spacer tem a altura total da lista e
 * só as linhas do viewport (+overscan) são renderizadas. O listener em captura
 * enxerga o scroll do documento e também o do container do shell (.page-content),
 * sem criar nenhuma área de rolagem interna.
 */
function useVirtualRange(count: number) {
  const spacerRef = useRef<HTMLDivElement | null>(null);
  const [range, setRange] = useState<VirtualRange>({ start: 0, end: 40 });

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const spacer = spacerRef.current;
      if (!spacer || count === 0) {
        setRange((prev) => (prev.start === 0 && prev.end === 0 ? prev : { start: 0, end: 0 }));
        return;
      }
      const rect = spacer.getBoundingClientRect();
      const pastTop = -rect.top;
      const firstVisible = Math.max(0, Math.floor(pastTop / ROW_HEIGHT) - OVERSCAN_ROWS);
      const visibleCount = Math.ceil(window.innerHeight / ROW_HEIGHT) + OVERSCAN_ROWS * 2;
      const end = Math.min(count, firstVisible + visibleCount);
      const start = Math.min(firstVisible, end);
      setRange((prev) => (prev.start === start && prev.end === end ? prev : { start, end }));
    };
    const schedule = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', schedule, { capture: true, passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('scroll', schedule, { capture: true });
      window.removeEventListener('resize', schedule);
    };
  }, [count]);

  return { spacerRef, range };
}

function StatementRow({ item, landed, index, total, onInspect }: { item: StatementItem; landed: boolean; index: number; total: number; onInspect: () => void }) {
  const [intPart, decPart] = formatDecimal(item.amountCents).split(',');
  const sign = item.type === 'in' ? '+ ' : '− ';
  const originClass = item.origin.startsWith('Assinatura')
    ? 'is-recurring'
    : item.origin.startsWith('Parcela')
      ? 'is-installment'
      : item.origin.startsWith('Antecipação')
        ? 'is-anticipation'
        : '';
  return (
    <button
      type="button"
      role="listitem"
      aria-posinset={index + 1}
      aria-setsize={total}
      className={`fin-statement-grid fin-statement-row ${landed ? 'fin-row-landed' : ''}`.trim()}
      onClick={onInspect}
    >
      <span className="fin-row-main">
        <EntryIcon item={item} />
        <span className="fin-row-copy">
          <span className="fin-row-title">{item.title}</span>
          <span className="fin-row-meta">{item.entity} · {item.category}</span>
        </span>
      </span>
      <span className="fin-row-origin">
        <span className={`fin-origin-pill ${originClass}`.trim()}>{item.origin}</span>
      </span>
      <span className="fin-row-date fin-money">{formatDateCompact(item.date, TODAY_ISO)}</span>
      <span className={`fin-amount fin-amount-${item.type} fin-row-amount fin-money`}>
        {sign}R$ {intPart}<span className="fin-row-amount-dec">,{decPart ?? '00'}</span>
      </span>
    </button>
  );
}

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
  const { spacerRef, range } = useVirtualRange(items.length);
  const visibleItems = items.slice(range.start, range.end);

  return (
    <section className="fin-statement-card" aria-label="Extrato bancário">
      <header className="fin-statement-head">
        <div className="fin-statement-title">
          <span className="fin-statement-icon" aria-hidden="true">
            <Icon name="finance" size={17} />
          </span>
          <div>
            <h2>Extrato Bancário</h2>
            <p className="fin-statement-agg">
              <strong>{aggregate.count.toLocaleString('pt-BR')}</strong> lançamentos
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
        <div className="fin-statement-grid fin-statement-cols fin-statement-cols-head" aria-hidden="true">
          <span>Movimentação Realizada</span>
          <span>Origem</span>
          <span>Data</span>
          <span className="fin-align-right">Valor</span>
        </div>
        {items.length === 0 ? (
          <div className="fin-statement-empty">
            <Icon name="search" size={22} />
            <strong>Nenhum lançamento encontrado</strong>
            <span>Tente outro período, direção ou termo de busca.</span>
          </div>
        ) : (
          <div
            className="fin-statement-viewport"
            role="list"
            aria-label={`${items.length.toLocaleString('pt-BR')} lançamentos filtrados`}
          >
            <div className="fin-statement-spacer" ref={spacerRef} style={{ height: items.length * ROW_HEIGHT }}>
              <div className="fin-statement-window" style={{ transform: `translateY(${range.start * ROW_HEIGHT}px)` }}>
                {visibleItems.map((item, offset) => (
                  <StatementRow
                    key={item.id}
                    item={item}
                    index={range.start + offset}
                    total={items.length}
                    landed={item.id === lastLandedId}
                    onInspect={() => inspect('inspectStatement', item.id)}
                  />
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
