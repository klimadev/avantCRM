import { useEffect, useLayoutEffect, useRef } from 'react';
import { Icon } from '../Icon';
import { FinanceBento } from './FinanceBento';
import { FinanceCommitmentsRail } from './FinanceCommitmentsRail';
import { FinanceInstallmentsView, FinanceRecurrencesView } from './FinanceManagement';
import { FinanceSheet } from './FinanceSheet';
import { FinanceStatement } from './FinanceStatement';
import { FinanceToast } from './FinanceToast';
import type { FinanceView } from './data/financeData';
import type { FinanceWorkspace as WorkspaceState } from './hooks/useFinanceWorkspace';

const VIEW_TABS: { id: FinanceView; label: string }[] = [
  { id: 'workspace', label: 'Workspace' },
  { id: 'recurrences', label: 'Recorrências' },
  { id: 'installments', label: 'Parcelamentos' },
];

interface FinanceWorkspaceProps {
  workspace: WorkspaceState;
  balanceCents: number | null;
}

export function FinanceWorkspace({ workspace, balanceCents }: FinanceWorkspaceProps) {
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const shellRef = useRef<HTMLDivElement | null>(null);
  const headRef = useRef<HTMLElement | null>(null);
  const { view, setView, toast, undoLast, hideToast, dataset, openNewSheet } = workspace;

  /* O offset de quem gruda abaixo da barra (.fin-statement-cols-head e .fin-rail)
     é a ALTURA REAL do .fin-page-head, e o sticky do browser ancora na CONTENT
     BOX do scroll container — ou seja, o padding-top do .page-content empurra a
     barra e deixa aquela faixa exposta ao conteúdo que rola. Medimos as duas
     coisas no DOM em vez de chutar pixel: getComputedStyle devolve o padding já
     resolvido em cada breakpoint, e o ResizeObserver mantém em dia (quebra em
     duas linhas, fonte carregando, zoom, i18n, mudança de padding do shell).
     O valor lido alimenta só os offsets, nunca o min-height da barra, então não
     há laço de realimentação. */
  useLayoutEffect(() => {
    const shell = shellRef.current;
    const head = headRef.current;
    if (!shell || !head || typeof ResizeObserver === 'undefined') return;
    const scroller = shell.parentElement;
    const sync = () => {
      const padTop = scroller ? parseFloat(getComputedStyle(scroller).paddingTop) || 0 : 0;
      shell.style.setProperty('--fin-pad-top', `${padTop}px`);
      shell.style.setProperty('--fin-sticky-top', `${head.offsetHeight}px`);
    };
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(head);
    if (scroller) observer.observe(scroller);
    return () => observer.disconnect();
  }, []);

  // "/" foca a busca do extrato (fora de campos de texto, sem modificadores).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;
      if (view !== 'workspace') return;
      event.preventDefault();
      searchInputRef.current?.focus();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [view]);

  return (
    <div className="fin-shell" ref={shellRef}>
      <header className="fin-page-head" ref={headRef}>
        <div className="fin-view-tabs" role="tablist" aria-label="Visão do financeiro">
          {VIEW_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={view === tab.id}
              className={`fin-view-tab ${view === tab.id ? 'is-active' : ''}`}
              onClick={() => setView(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <button type="button" className="btn btn-accent" onClick={() => openNewSheet('realized')}>
          <Icon name="plus" size={15} /> Novo lançamento
        </button>
      </header>

      {view === 'workspace' ? (
        <div className="fin-workspace">
          <FinanceBento
            chartRange={workspace.chartRange}
            setChartRange={workspace.setChartRange}
            monthlyCommitments={workspace.monthlyCommitments}
            dataset={dataset}
            setView={setView}
            balanceCents={balanceCents}
          />
          <div className="fin-lower-grid">
            <FinanceStatement workspace={workspace} searchInputRef={searchInputRef} />
            <FinanceCommitmentsRail workspace={workspace} />
          </div>
        </div>
      ) : view === 'recurrences' ? (
        <FinanceRecurrencesView workspace={workspace} />
      ) : (
        <FinanceInstallmentsView workspace={workspace} />
      )}

      <FinanceSheet dataset={dataset} workspace={workspace} />
      <FinanceToast toast={toast} onUndo={undoLast} onDismiss={hideToast} />
    </div>
  );
}
