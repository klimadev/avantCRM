import { useAuth } from '../auth/auth-context';
import { EmptyState, ErrorState, LoadingSkeleton } from '../components/Ui';
import { FinanceWorkspace } from '../components/finance/FinanceWorkspace';
import { useFinanceWorkspace } from '../components/finance/hooks/useFinanceWorkspace';
import { errorMessage } from '../lib/api';
import '../styles/finance.css';

function FinancePageContent() {
  const workspace = useFinanceWorkspace();
  if (workspace.isLoading) return <LoadingSkeleton />;
  if (workspace.error) {
    return <ErrorState message={errorMessage(workspace.error)} onRetry={workspace.reload} />;
  }
  return <FinanceWorkspace workspace={workspace} balanceCents={workspace.dataset.balanceCents} />;
}

export function FinancePage() {
  const { user } = useAuth();
  const canView = user?.role.permissions.includes('financeiro.view') ?? false;
  if (!canView) {
    return (
      <EmptyState
        title="Sem acesso ao financeiro"
        description="Seu perfil não inclui a permissão “Visualizar financeiro”. Peça a um administrador do tenant para liberá-la."
        action={null}
      />
    );
  }
  return <FinancePageContent />;
}
