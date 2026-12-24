import { useMemo, useState } from 'react';
import type { InviteDto } from '@avantcrm/contracts';
import { errorMessage } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { DataTable, type DataTableColumn, type DataTableRowAction, type SortDirection } from '../DataTable';
import { Icon } from '../Icon';
import { EmptyState } from '../Ui';
import { Button } from '../ui/button';

export function InvitesPanel({ invites, canManage, onCreate, onRevoke }: { invites: InviteDto[]; canManage: boolean; onCreate: () => void; onRevoke: (inviteId: string) => Promise<void> }) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sortColumn, setSortColumn] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<SortDirection>(null);

  async function copyLink(invite: InviteDto) {
    setError(null);
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${import.meta.env.BASE_URL}entrar/${invite.token}`);
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }

  async function revoke(invite: InviteDto) {
    if (!window.confirm(`Revogar o convite de ${invite.email}?`)) return;
    setBusyId(invite.id);
    setError(null);
    try {
      await onRevoke(invite.id);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusyId(null);
    }
  }

  const createTitle = 'Você precisa da permissão equipe.manage para criar convites.';

  const sortedInvites = useMemo(() => {
    if (!sortDirection || !sortColumn) return invites;
    return [...invites].sort((a, b) => {
      let cmp = 0;
      if (sortColumn === 'email') {
        const emailA = a.email ?? '';
        const emailB = b.email ?? '';
        cmp = emailA.localeCompare(emailB, 'pt-BR', { sensitivity: 'base' });
      } else if (sortColumn === 'expiresAt') cmp = a.expiresAt.localeCompare(b.expiresAt);
      return sortDirection === 'asc' ? cmp : -cmp;
    });
  }, [invites, sortColumn, sortDirection]);

  const columns: DataTableColumn<InviteDto>[] = [
    {
      key: 'email',
      header: 'Convidado',
      sortable: true,
      render: (_, invite) => (
        <div className="flex flex-col gap-1">
          <strong className="text-ink-900">{invite.email}</strong>
          <span className="text-xs text-muted-foreground">Criado em {formatDate(invite.createdAt)}</span>
        </div>
      ),
    },
    { key: 'role', header: 'Cargo', render: (_, invite) => invite.roleName ?? '—' },
    { key: 'team', header: 'Equipe', render: (_, invite) => invite.teamName ?? '—' },
    { key: 'expiresAt', header: 'Validade', sortable: true, render: (_, invite) => formatDate(invite.expiresAt) },
    {
      key: 'status',
      header: 'Status',
      align: 'center',
      render: (_, invite) => {
        const statusLabel = invite.status === 'ATIVO' ? 'Pendente' : invite.status === 'ACEITO' ? 'Aceito' : 'Expirado';
        const variant = invite.status === 'ATIVO' ? 'bg-warning-bg text-warning-foreground border border-warning-border/50' : invite.status === 'ACEITO' ? 'bg-success-bg text-success-foreground border border-success-border/50' : 'bg-danger-bg text-danger-foreground border border-danger-border/50';
        return <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${variant}`} data-status={invite.status}><span className="h-1.5 w-1.5 rounded-full" aria-hidden="true" />{statusLabel}</span>;
      },
    },
  ];

  const rowActions: DataTableRowAction<InviteDto>[] = [
    {
      key: 'copy',
      label: 'Copiar link',
      icon: 'copy',
      variant: 'secondary',
      disabled: (invite) => !canManage || invite.status !== 'ATIVO',
    },
    {
      key: 'revoke',
      label: 'Revogar convite',
      icon: 'trash',
      variant: 'danger',
      disabled: () => !canManage || busyId !== null,
    },
  ];

  return <section className="border border-border rounded-xl bg-card p-4" aria-labelledby="team-invites-heading">
    <header className="flex items-center justify-between mb-3 pb-2 border-b border-border">
      <div>
        <h2 id="team-invites-heading" className="text-lg font-semibold text-ink-950">Convites internos</h2>
        <p className="text-sm text-muted-foreground">Acompanhe acessos pendentes e links de entrada.</p>
      </div>
      {invites.length > 0 && <Button size="sm" type="button" disabled={!canManage} title={!canManage ? createTitle : undefined} onClick={onCreate}><Icon name="plus" size={14} />Criar convite</Button>}
    </header>
    {error && <div className="text-xs text-destructive mb-2 border border-destructive/20 bg-destructive/5 px-2 py-1 rounded-md" role="alert"><Icon name="warning" size={16} />{error}</div>}
    {invites.length === 0 ? <EmptyState title="Nenhum convite encontrado" description="Os convites internos criados para sua equipe aparecerão aqui." action={<Button type="button" disabled={!canManage} title={!canManage ? createTitle : undefined} onClick={onCreate}><Icon name="mail" size={15} />Criar primeiro convite</Button>} /> : (
      <DataTable<InviteDto>
        columns={columns}
        rows={sortedInvites}
        getRowId={(invite) => invite.id}
        caption="Convites internos e seus status"
        ariaLabel="Convites internos"
        variant="operational"
        stickyHeader
        stickyFirstColumn
        rowActions={rowActions}
        onRowAction={(key, invite) => {
          if (key === 'copy') { void copyLink(invite); } else { void revoke(invite); }
        }}
        {...(sortColumn ? { sortColumn } : {})}
        sortDirection={sortDirection}
        onSort={(column, direction) => {
          setSortColumn(column);
          setSortDirection(direction);
        }}
      />
    )}
  </section>;
}
