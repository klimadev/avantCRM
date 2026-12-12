import { useMemo, useState } from 'react';
import type { InviteDto } from '@avantcrm/contracts';
import { errorMessage } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { DataTable, type DataTableColumn, type DataTableRowAction, type SortDirection } from '../DataTable';
import { Icon } from '../Icon';
import { EmptyState } from '../Ui';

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
        <div className="team-invite-email"><strong>{invite.email}</strong><span>Criado em {formatDate(invite.createdAt)}</span></div>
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
        return <span className="team-invite-status" data-status={invite.status}><i />{statusLabel}</span>;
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

  return <section className="team-card team-invites-card" aria-labelledby="team-invites-heading">
    <header className="team-card-header"><div><h2 id="team-invites-heading">Convites internos</h2><p>Acompanhe acessos pendentes e links de entrada.</p></div>{invites.length > 0 && <button className="button button-primary button-compact" type="button" disabled={!canManage} title={!canManage ? createTitle : undefined} onClick={onCreate}><Icon name="plus" size={14} />Criar convite</button>}</header>
    {error && <div className="form-error" role="alert"><Icon name="warning" size={16} />{error}</div>}
    {invites.length === 0 ? <EmptyState title="Nenhum convite encontrado" description="Os convites internos criados para sua equipe aparecerão aqui." action={<button className="button button-primary" type="button" disabled={!canManage} title={!canManage ? createTitle : undefined} onClick={onCreate}><Icon name="mail" size={15} />Criar primeiro convite</button>} /> : (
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
