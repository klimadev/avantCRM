import type { TeamDto } from '@avantcrm/contracts';
import { Icon } from '../Icon';
import { EmptyState } from '../Ui';
import { formatDataScope } from '../../lib/format';

export function TeamsPanel({ teams, canManage, onCreateTeam }: { teams: TeamDto[]; canManage: boolean; onCreateTeam: () => void }) {
  if (teams.length === 0) {
    return <EmptyState
      title="Nenhuma equipe cadastrada"
      description="Crie equipes para organizar membros, responsáveis e escopos de trabalho."
      action={<button className="button button-primary" type="button" disabled={!canManage} title={!canManage ? 'Você precisa da permissão equipe.manage para criar equipes.' : undefined} onClick={onCreateTeam}><Icon name="plus" size={15} />Criar equipe</button>}
    />;
  }

  return <div className="team-cards-grid">
    {teams.map((team) => <article className="team-card team-team-card" key={team.id}>
      <header className="team-team-header">
        <div className="team-team-title"><span className="team-color-bar" style={{ backgroundColor: team.color }} /><div><h2>{team.name}</h2><p>{team.desc || 'Sem descrição cadastrada.'}</p></div></div>
        <span className="team-manager-badge"><Icon name="user" size={12} />{team.managerName ? `Gerente: ${team.managerName}` : 'Sem gerente'}</span>
      </header>
      <div className="team-team-members">
        {team.members.length === 0 ? <p className="team-team-empty">Nenhum membro nesta equipe. Envie um convite interno para começar.</p> : team.members.map((member) => <div className="team-team-member" key={member.id}>
          <span className="avatar" style={{ backgroundColor: member.color }}>{member.initials}</span>
          <div className="team-team-member-copy"><strong>{member.name}</strong><span>{member.roleName} · {formatDataScope(member.dataScope)}</span></div>
          <div className="team-team-member-stats"><span><strong>{member.openDeals}</strong> negócios</span><span><strong>{member.openTasks}</strong> tarefas</span></div>
        </div>)}
      </div>
      <footer className="team-team-footer"><Icon name="users" size={13} />{team.members.length} {team.members.length === 1 ? 'membro' : 'membros'}</footer>
    </article>)}
  </div>;
}
