import { useMemo, useState } from 'react';
import type { EquipeOverviewDto, MemberDto } from '@avantcrm/contracts';
import { DataTable, type DataTableColumn, type DataTableRowAction, type SortDirection } from '../DataTable';
import { Icon } from '../Icon';
import { EmptyState } from '../Ui';
import { formatCurrency, formatDataScope } from '../../lib/format';

interface MembersPanelProps {
  data: EquipeOverviewDto;
  canManage: boolean;
  highlightedMemberId: string | null;
  onEditMember: (member: MemberDto) => void;
  onInvite?: () => void;
}

function formatTrackedTime(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (hours === 0) return `${minutes}min`;
  return `${hours}h ${String(minutes).padStart(2, '0')}min`;
}

export function MembersPanel({ data, canManage, highlightedMemberId, onEditMember, onInvite }: MembersPanelProps) {
  const maxLoad = Math.max(1, ...data.load.values.flat());
  const showEditActions = canManage && data.members.some((member) => member.level !== 4);

  const [sortColumn, setSortColumn] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<SortDirection>(null);

  const sortedMembers = useMemo(() => {
    if (!sortDirection || sortColumn !== 'name') return data.members;
    return [...data.members].sort((a, b) => {
      const cmp = a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' });
      return sortDirection === 'asc' ? cmp : -cmp;
    });
  }, [data.members, sortColumn, sortDirection]);

  const editRowActions: DataTableRowAction<MemberDto>[] | undefined = showEditActions
    ? [
        {
          key: 'edit',
          label: 'Editar membro',
          icon: 'edit',
          variant: 'secondary',
          disabled: () => !canManage,
          hidden: (member: MemberDto) => member.level === 4,
        },
      ]
    : undefined;

  const columns: DataTableColumn<MemberDto>[] = [
    {
      key: 'name',
      header: 'Membro',
      sortable: true,
      render: (_, member) => (
        <div className="team-member-cell">
          <span className="avatar" style={{ backgroundColor: member.color }}>{member.initials}</span>
          <div>
            <strong>{member.name}{member.kind === 'ai' && <span className="badge-ai">IA</span>}</strong>
            <span>{member.email}</span>
          </div>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Cargo & escopo',
      render: (_, member) => (
        <div className="team-role-cell">
          <strong>{member.roleName}</strong>
          <span>{formatDataScope(member.dataScope)} · Nível {member.level}</span>
        </div>
      ),
    },
    { key: 'team', header: 'Equipe', render: (_, member) => member.teamName },
    {
      key: 'status',
      header: 'Status',
      align: 'center',
      render: (_, member) => (
        <span className="team-member-status" data-status={member.status}>
          <i />
          {member.status}
        </span>
      ),
    },
    { key: 'openDeals', header: 'Negócios', align: 'numeric' },
    { key: 'openTasks', header: 'Tarefas', align: 'numeric' },
    {
      key: 'pipeline',
      header: 'Pipeline',
      align: 'numeric',
      render: (_, member) => formatCurrency(member.pipelineCents),
    },
    {
      key: 'tracked',
      header: 'Tempo',
      align: 'numeric',
      render: (_, member) => formatTrackedTime(member.trackedSeconds),
    },
  ];

  return (
    <div className="team-overview">
      <section className="team-card team-members-card" aria-labelledby="team-members-heading">
        <header className="team-card-header">
          <div><h2 id="team-members-heading">Membros da equipe</h2><p>Capacidade, carteira e atividade de cada colaborador.</p></div>
          <span className="team-count-badge">{data.members.length} {data.members.length === 1 ? 'membro' : 'membros'}</span>
        </header>
        {data.members.length === 0 ? <EmptyState title="Nenhum membro encontrado" description="Convide colaboradores para formar sua equipe." action={canManage && onInvite ? <button className="button button-primary" type="button" onClick={onInvite}><Icon name="mail" size={15} />Convidar primeiro membro</button> : <button className="button button-secondary" type="button" disabled>Sem permissão para convidar</button>} /> : (
          <DataTable<MemberDto>
            columns={columns}
            rows={sortedMembers}
            getRowId={(member) => member.id}
            caption="Membros, escopos, atividades e resultados da equipe"
            ariaLabel="Membros da equipe"
            variant="operational"
            stickyHeader
            stickyFirstColumn
            showColumnVisibility
            rowClassName={(member) => (member.id === highlightedMemberId ? 'team-member-highlighted' : '')}
            {...(editRowActions ? { rowActions: editRowActions } : {})}
            onRowAction={(_key, member) => onEditMember(member)}
            {...(sortColumn ? { sortColumn } : {})}
            sortDirection={sortDirection}
            onSort={(column, direction) => {
              setSortColumn(column);
              setSortDirection(direction);
            }}
          />
        )}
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
