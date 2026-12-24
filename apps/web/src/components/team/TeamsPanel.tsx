import type { TeamDto } from '@avantcrm/contracts';
import { Icon } from '../Icon';
import { EmptyState } from '../Ui';
import { Button } from '../ui/button';
import { formatDataScope } from '../../lib/format';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export function TeamsPanel({ teams, canManage, onCreateTeam }: { teams: TeamDto[]; canManage: boolean; onCreateTeam: () => void }) {
  if (teams.length === 0) {
    return <EmptyState
      title="Nenhuma equipe cadastrada"
      description="Crie equipes para organizar membros, responsáveis e escopos de trabalho."
      action={<Button type="button" disabled={!canManage} title={!canManage ? 'Você precisa da permissão equipe.manage para criar equipes.' : undefined} onClick={onCreateTeam}><Icon name="plus" size={15} />Criar equipe</Button>}
    />;
  }

  return <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
    {teams.map((team) => (
      <Card key={team.id} className="overflow-hidden">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <div className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full" style={{ backgroundColor: team.color }} aria-hidden="true" />
            <div>
              <CardTitle className="text-base font-semibold leading-none">{team.name}</CardTitle>
              <CardDescription className="text-xs">{team.desc || 'Sem descrição cadastrada.'}</CardDescription>
            </div>
          </div>
          <Badge variant="outline" className="text-xs">
            {team.managerName ? `Gerente: ${team.managerName}` : 'Sem gerente'}
          </Badge>
        </CardHeader>
        <CardContent className="pt-0">
          {team.members.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-4">Nenhum membro nesta equipe. Envie um convite interno para começar.</p>
          ) : (
            <div className="space-y-2">
              {team.members.map((member) => (
                <div key={member.id} className="flex items-center gap-2">
                  <span className="h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold text-ink-950" style={{ backgroundColor: member.color }}>{member.initials}</span>
                  <div className="flex-1 min-w-0">
                    <strong className="text-sm leading-none block truncate">{member.name}</strong>
                    <span className="text-xs text-muted-foreground">{member.roleName} · {formatDataScope(member.dataScope)}</span>
                  </div>
                  <div className="text-right text-xs hidden sm:block">
                    <div><strong>{member.openDeals}</strong> negócios</div>
                    <div><strong>{member.openTasks}</strong> tarefas</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
        <CardFooter className="pt-3">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Icon name="users" size={13} />
            {team.members.length} {team.members.length === 1 ? 'membro' : 'membros'}
          </div>
        </CardFooter>
      </Card>
    ))}
  </div>;
}
