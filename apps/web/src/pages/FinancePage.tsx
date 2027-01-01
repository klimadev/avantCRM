import { useAuth } from '../auth/auth-context';
import { EmptyState } from '../components/Ui';
import { FinanceWorkspace } from '../components/finance/FinanceWorkspace';
import { useFinanceWorkspace } from '../components/finance/hooks/useFinanceWorkspace';
import '../styles/finance.css';

function FinancePageContent() {
  const workspace = useFinanceWorkspace();
  // Dataset-protótipo em memória (sem API nesta reconstrução); saldo real entra via prop quando a API voltar.
  return <FinanceWorkspace workspace={workspace} balanceCents={null} />;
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
