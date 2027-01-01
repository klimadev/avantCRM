import { useRef } from 'react';
import { FinanceBento } from './FinanceBento';
import { FinanceCommitmentsRail } from './FinanceCommitmentsRail';
import { FinanceInstallmentsView, FinanceRecurrencesView } from './FinanceManagement';
import { FinanceSheet } from './FinanceSheet';
import { FinanceStatement } from './FinanceStatement';
import { FinanceToast } from './FinanceToast';
import type { FinanceWorkspace as WorkspaceState } from './useFinanceWorkspace';

interface FinanceWorkspaceProps {
  workspace: WorkspaceState;
  balanceCents: number | null;
}

export function FinanceWorkspace({ workspace, balanceCents }: FinanceWorkspaceProps) {
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const { view, setView, toast, undoLast, hideToast, dataset } = workspace;

  return (
    <div className="fin-shell">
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
