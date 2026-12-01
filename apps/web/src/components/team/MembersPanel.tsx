import type { EquipeOverviewDto, MemberDto } from '@avantcrm/contracts';
import { Icon } from '../Icon';
import { EmptyState, Tooltip } from '../Ui';
import { formatCurrency } from '../../lib/format';

interface MembersPanelProps {
  data: EquipeOverviewDto;
  canManage: boolean;
  highlightedMemberId: string | null;
  onEditMember: (member: MemberDto) => void;
  onInvite?: () => void;
}

export function MembersPanel({ data, canManage, highlightedMemberId, onEditMember, onInvite }: MembersPanelProps) {
  const maxLoad = Math.max(1, ...data.load.values.flat());
  const showEditActions = canManage && data.members.some((member) => member.level !== 4);

  return (
    <div className="team-overview">
      <section className="team-card team-members-card" aria-labelledby="team-members-heading">
        <header className="team-card-header">
          <div><h2 id="team-members-heading">Membros da equipe</h2><p>Capacidade, carteira e atividade de cada colaborador.</p></div>
          <span className="team-count-badge">{data.members.length} {data.members.length === 1 ? 'membro' : 'membros'}</span>
        </header>
        {data.members.length === 0 ? <EmptyState title="Nenhum membro encontrado" description="Convide colaboradores para formar sua equipe." action={canManage && onInvite ? <button className="button button-primary" type="button" onClick={onInvite}><Icon name="mail" size={15} />Convidar primeiro membro</button> : <button className="button button-secondary" type="button" disabled>Sem permissão para convidar</button>} /> : <div className="team-table-wrap">
          <table className="team-table">
            <caption className="sr-only">Membros, escopos, atividades e resultados da equipe</caption>
            <thead><tr><th>Membro</th><th>Cargo & escopo</th><th>Equipe</th><th>Status</th><th className="numeric">Negócios</th><th className="numeric">Tarefas</th><th className="numeric">Pipeline</th><th className="numeric">Tempo</th>{showEditActions && <th><span className="sr-only">Ações</span></th>}</tr></thead>
            <tbody>{data.members.map((member) => <tr key={member.id} className={member.id === highlightedMemberId ? 'team-member-highlighted' : undefined}>
              <td><div className="team-member-cell"><span className="avatar" style={{ backgroundColor: member.color }}>{member.initials}</span><div><strong>{member.name}</strong><span>{member.email}</span></div></div></td>
              <td><div className="team-role-cell"><strong>{member.roleName}</strong><span>{member.dataScope} · Nível {member.level}</span></div></td>
              <td>{member.teamName}</td>
              <td><span className="team-member-status" data-status={member.status}><i />{member.status}</span></td>
              <td className="numeric">{member.openDeals}</td>
              <td className="numeric">{member.openTasks}</td>
              <td className="numeric">{formatCurrency(member.pipelineCents)}</td>
              <td className="numeric">{formatTrackedTime(member.trackedSeconds)}</td>
              {showEditActions && <td className="team-row-actions">{member.level !== 4 && <button className="icon-button bordered" type="button" disabled={!canManage} title={!canManage ? 'Você precisa da permissão equipe.manage para editar membros.' : undefined} onClick={() => onEditMember(member)} aria-label={`Editar ${member.name}`}><Tooltip label={`Editar ${member.name}`}><Icon name="edit" size={14} /></Tooltip></button>}</td>}
            </tr>)}</tbody>
          </table>
        </div>}
      </section>

      <section className="team-card team-load-card" aria-labelledby="team-load-heading">
        <header className="team-card-header">
          <div><h2 id="team-load-heading">Carga da equipe</h2><p>Tarefas distribuídas por dia da semana e turno.</p></div>
          <div className="team-load-legend" aria-label="Intensidade de baixa para alta"><span>0</span>{[1, 2, 3, 4].map((level) => <i key={level} data-level={level} />)}<span>Alta</span></div>
        </header>
        {data.load.slots.length === 0 || data.load.weekdays.length === 0 ? <p className="team-load-empty">Nenhuma carga de trabalho registrada neste período.</p> : <div className="team-load-scroll">
          <div className="team-load-grid" style={{ gridTemplateColumns: `minmax(74px, 0.8fr) repeat(${data.load.weekdays.length}, minmax(42px, 1fr))` }}>
            <span />
            {data.load.weekdays.map((weekday) => <strong className="team-load-weekday" key={weekday}>{weekday}</strong>)}
            {data.load.slots.map((slot, rowIndex) => <div className="team-load-row" key={slot} style={{ gridColumn: '1 / -1', gridTemplateColumns: `minmax(74px, 0.8fr) repeat(${data.load.weekdays.length}, minmax(42px, 1fr))` }}>
              <span className="team-load-slot">{slot}</span>
              {data.load.weekdays.map((weekday, columnIndex) => {
                const value = data.load.values[columnIndex]?.[rowIndex] ?? 0;
                const level = value === 0 ? 0 : Math.max(1, Math.ceil((value / maxLoad) * 4));
                return <span
                  key={weekday}
                  className="team-load-cell"
                  data-level={level}
                  title={`${value} ${value === 1 ? 'tarefa' : 'tarefas'} — ${weekday}, ${slot}`}
                  aria-label={`${weekday}, ${slot}: ${value} ${value === 1 ? 'tarefa' : 'tarefas'}`}
                ><span className="sr-only">{value}</span></span>;
              })}
            </div>)}
          </div>
        </div>}
      </section>
    </div>
  );
}

function formatTrackedTime(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (hours === 0) return `${minutes}min`;
  return `${hours}h ${String(minutes).padStart(2, '0')}min`;
}
