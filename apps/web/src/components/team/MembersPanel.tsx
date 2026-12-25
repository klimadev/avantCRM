import { useMemo, useState } from 'react';
import type { EquipeOverviewDto, MemberDto } from '@avantcrm/contracts';
import { DataTable, type DataTableColumn, type DataTableRowAction, type SortDirection } from '../DataTable';
import { Icon } from '../Icon';
import { EmptyState } from '../Ui';
import { Button } from '../ui/button';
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
    return [...data.members].sort((a, b) => { return sortDirection === 'asc' ? a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' }) : b.name.localeCompare(a.name, 'pt-BR', { sensitivity: 'base' }); });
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
        <div className="flex items-center gap-3">
          <span className="h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold text-ink-950" style={{ backgroundColor: member.color }}>{member.initials}</span>
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-1.5">
              <strong className="text-foreground truncate">{member.name}</strong>
              {member.kind === 'ai' && <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 border border-amber-200 shrink-0">IA</span>}
            </div>
            <span className="text-xs text-muted-foreground truncate">{member.email}</span>
          </div>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Cargo & escopo',
      render: (_, member) => (
        <div className="flex flex-col gap-1">
          <strong className="text-ink-900">{member.roleName}</strong>
          <span className="text-xs text-muted-foreground">{formatDataScope(member.dataScope)} · Nível {member.level}</span>
        </div>
      ),
    },
    { key: 'team', header: 'Equipe', render: (_, member) => member.teamName },
    {
      key: 'status',
      header: 'Status',
      align: 'center',
      render: (_, member) => (
        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${memberStatusVariant(member.status)}`} data-status={member.status}><span className="h-1.5 w-1.5 rounded-full" aria-hidden="true" />{member.status}</span>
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
    <div className="space-y-5">
      <section className="border border-border rounded-xl bg-card p-4" aria-labelledby="team-members-heading">
        <header className="flex items-center justify-between mb-3 pb-2 border-b border-border">
          <div>
            <h2 id="team-members-heading" className="text-lg font-semibold text-ink-950">Membros da equipe</h2>
            <p className="text-sm text-muted-foreground">Capacidade, carteira e atividade de cada colaborador.</p>
          </div>
          <span className="text-xs font-medium text-ink-900">{data.members.length} {data.members.length === 1 ? 'membro' : 'membros'}</span>
        </header>
        {data.members.length === 0 ? <EmptyState title="Nenhum membro encontrado" description="Convide colaboradores para formar sua equipe." action={canManage && onInvite ? <Button type="button" onClick={onInvite}><Icon name="mail" size={15} />Convidar primeiro membro</Button> : <Button variant="outline" type="button" disabled>Sem permissão para convidar</Button>} /> : (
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
            rowClassName={(member) => (member.id === highlightedMemberId ? 'ring-2 ring-primary' : '')}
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

      <section className="border border-border rounded-xl bg-card p-4" aria-labelledby="team-load-heading">
        <header className="flex items-center justify-between mb-3 pb-2 border-b border-border">
          <div>
            <h2 id="team-load-heading" className="text-lg font-semibold text-ink-950">Carga da equipe</h2>
            <p className="text-sm text-muted-foreground">Tarefas distribuídas por dia da semana e turno.</p>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground" aria-label="Intensidade de baixa para alta"><span>0</span>{[1, 2, 3, 4].map((level) => <i key={level} className={`h-2 w-2 rounded-full ${['bg-transparent','bg-orange-50','bg-orange-100','bg-orange-200','bg-orange-300'][level]}`} data-level={level} aria-hidden="true" />)}<span>Alta</span></div>
        </header>
        {data.load.slots.length === 0 || data.load.weekdays.length === 0 ? <p className="text-sm text-muted-foreground text-center py-4">Nenhuma carga de trabalho registrada neste período.</p> : <div className="overflow-auto">
          <div className="grid" style={{ gridTemplateColumns: `minmax(74px, 0.8fr) repeat(${data.load.weekdays.length}, minmax(42px, 1fr))` }}>
            <span />
            {data.load.weekdays.map((weekday) => <strong className="text-xs font-medium text-ink-900" key={weekday}>{weekday}</strong>)}
            {data.load.slots.map((slot, rowIndex) => <div className="grid" key={slot} style={{ gridColumn: '1 / -1', gridTemplateColumns: `minmax(74px, 0.8fr) repeat(${data.load.weekdays.length}, minmax(42px, 1fr))` }}>
              <span className="text-xs font-medium text-ink-900">{slot}</span>
              {data.load.weekdays.map((weekday, columnIndex) => {
                const value = data.load.values[columnIndex]?.[rowIndex] ?? 0;
                const level = value === 0 ? 0 : Math.max(1, Math.ceil((value / maxLoad) * 4));
                const levelColors = ['bg-transparent', 'bg-orange-50', 'bg-orange-100', 'bg-orange-200', 'bg-orange-300'];
                return <span
                  key={weekday}
                  className={`h-2 w-2 rounded-full ${levelColors[level] ?? 'bg-transparent'}`}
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

function memberStatusVariant(status: string): string {
  switch (status.toLowerCase()) {
    case 'ativo': return 'bg-success-bg text-success-foreground border border-success-border/50';
    case 'inativo': return 'bg-danger-bg text-danger-foreground border border-danger-border/50';
    case 'suspenso': return 'bg-warning-bg text-warning-foreground border border-warning-border/50';
    default: return 'bg-muted text-muted-foreground border border-border/30';
  }

}
