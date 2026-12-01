import { useState } from 'react';
import type { InviteDto } from '@avantcrm/contracts';
import { errorMessage } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { Icon } from '../Icon';
import { EmptyState } from '../Ui';

export function InvitesPanel({ invites, canManage, onCreate, onRevoke }: { invites: InviteDto[]; canManage: boolean; onCreate: () => void; onRevoke: (inviteId: string) => Promise<void> }) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function copyLink(invite: InviteDto) {
    setError(null);
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${import.meta.env.BASE_URL}entrar/${invite.token}`);
      setCopiedId(invite.id);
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
  const copyTitle = 'Você precisa da permissão equipe.manage para copiar o link de acesso.';
  const revokeTitle = 'Você precisa da permissão equipe.manage para revogar convites.';

  return <section className="team-card team-invites-card" aria-labelledby="team-invites-heading">
    <header className="team-card-header"><div><h2 id="team-invites-heading">Convites internos</h2><p>Acompanhe acessos pendentes e links de entrada da equipe.</p></div><button className="button button-primary button-compact" type="button" disabled={!canManage} title={!canManage ? createTitle : undefined} onClick={onCreate}><Icon name="plus" size={14} />Criar convite</button></header>
    {error && <div className="form-error" role="alert"><Icon name="warning" size={16} />{error}</div>}
    {invites.length === 0 ? <EmptyState title="Nenhum convite encontrado" description="Os convites internos criados para sua equipe aparecerão aqui." action={<button className="button button-primary" type="button" disabled={!canManage} title={!canManage ? createTitle : undefined} onClick={onCreate}><Icon name="mail" size={15} />Criar primeiro convite</button>} /> : <div className="team-table-wrap"><table className="team-table team-invites-table">
      <caption className="sr-only">Convites internos e seus status</caption>
      <thead><tr><th>Convidado</th><th>Cargo</th><th>Equipe</th><th>Validade</th><th>Status</th><th>Link de acesso</th><th><span className="sr-only">Ações</span></th></tr></thead>
      <tbody>{invites.map((invite) => {
        const statusLabel = invite.status === 'ATIVO' ? 'Pendente' : invite.status === 'ACEITO' ? 'Aceito' : 'Expirado';
        return <tr key={invite.id}>
          <td><div className="team-invite-email"><strong>{invite.email}</strong><span>Criado em {formatDate(invite.createdAt)}</span></div></td>
          <td>{invite.roleName ?? '—'}</td><td>{invite.teamName ?? '—'}</td><td>{formatDate(invite.expiresAt)}</td>
          <td><span className="team-invite-status" data-status={invite.status}><i />{statusLabel}</span></td>
          <td><button className="button button-quiet button-compact team-copy-button" type="button" disabled={!canManage || invite.status !== 'ATIVO'} title={!canManage ? copyTitle : undefined} onClick={() => { void copyLink(invite); }}><Icon name={copiedId === invite.id ? 'check' : 'copy'} size={13} />{copiedId === invite.id ? 'Copiado' : 'Copiar link'}</button></td>
          <td className="team-row-actions"><button className="button button-secondary button-compact team-revoke-button" type="button" disabled={!canManage || busyId !== null} title={!canManage ? revokeTitle : undefined} onClick={() => { void revoke(invite); }}>{busyId === invite.id ? <span className="button-spinner dark" /> : <Icon name="trash" size={13} />}Revogar</button></td>
        </tr>;
      })}</tbody>
    </table></div>}
  </section>;
}
