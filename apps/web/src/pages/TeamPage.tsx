"use client";
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type {
  CreateInviteInput,
  CreateRoleInput,
  CreateTeamInput,
  EquipeOverviewDto,
  InviteDto,
  MemberDto,
  Permission,
  RoleDto,
  UpdateRoleInput,
} from '@avantcrm/contracts';
import { useAuth } from '../auth/auth-context';
import { Icon } from '../components/Icon';
import type { IconName } from '../components/Icon';
import { EmptyState, ErrorState, LoadingSkeleton } from '../components/Ui';
import { AiAgentsPanel } from '../components/team/AiAgentsPanel';
import { InvitesPanel } from '../components/team/InvitesPanel';
import { MembersPanel } from '../components/team/MembersPanel';
import { RolesPanel } from '../components/team/RolesPanel';
import { CreateTeamModal, EditMemberDrawer, InviteMemberModal } from '../components/team/TeamModals';
import { TeamsPanel } from '../components/team/TeamsPanel';
import { apiRequest, errorMessage, toggleSuperAdmin } from '../lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';

type TeamTab = 'members' | 'teams' | 'roles' | 'invites' | 'ai';

export function TeamPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedMemberId = searchParams.get('member');
  const requestedInvite = searchParams.get('invite') === 'true';
  const [data, setData] = useState<EquipeOverviewDto | null>(null);
  const [invites, setInvites] = useState<InviteDto[]>([]);
  const [activeTab, setActiveTab] = useState<TeamTab>('members');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [teamModalOpen, setTeamModalOpen] = useState(false);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<MemberDto | null>(null);

  const canManage = user?.role.permissions.includes('equipe.manage') ?? false;
  const canManageRoles = user?.role.permissions.includes('tenant.roles') ?? false;
  const canManageSuperAdmin = user?.isSuperAdmin ?? false;

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      apiRequest<EquipeOverviewDto>('/api/equipe/overview', { signal: controller.signal }),
      apiRequest<InviteDto[]>('/api/equipe/invites', { signal: controller.signal }),
    ])
      .then(([overviewData, invitesData]) => {
        setData(overviewData);
        setInvites(invitesData);
        setError(null);
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === 'AbortError') return;
        setError(errorMessage(reason));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [attempt, canManage, requestedInvite, requestedMemberId]);

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    setAttempt((value) => value + 1);
  }, []);
  const closeTeamModal = useCallback(() => setTeamModalOpen(false), []);
  const closeInviteModal = useCallback(() => setInviteModalOpen(false), []);
  const closeMemberDrawer = useCallback(() => {
    setEditingMember(null);
    const next = new URLSearchParams(searchParams);
    next.delete('member');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const createTeam = useCallback(async (input: CreateTeamInput) => {
    const team = await apiRequest<EquipeOverviewDto['teams'][number]>('/api/equipe/teams', { method: 'POST', body: input });
    setData((current) => current ? { ...current, teams: [...current.teams, team] } : current);
  }, []);

  const updateMember = useCallback(async (memberId: string, input: { roleId?: string; teamId: string; isSuperAdmin?: boolean }) => {
    if (input.isSuperAdmin !== undefined) {
      await toggleSuperAdmin(memberId, input.isSuperAdmin);
      setData((current) => {
        if (!current) return current;
        return {
          ...current,
          members: current.members.map((member) => member.id === memberId ? { ...member, isSuperAdmin: input.isSuperAdmin! } : member),
        };
      });
      return;
    }
    const updated = await apiRequest<MemberDto>(`/api/equipe/members/${encodeURIComponent(memberId)}`, { method: 'PATCH', body: input });
    setData((current) => {
      if (!current) return current;
      return {
        ...current,
        members: current.members.map((member) => member.id === updated.id ? updated : member),
        teams: current.teams.map((team) => {
          const members = team.members.filter((member) => member.id !== updated.id);
          return { ...team, members: team.id === updated.teamId ? [...members, updated] : members };
        }),
      };
    });
  }, []);

  const createRole = useCallback(async (input: CreateRoleInput) => {
    const role = await apiRequest<RoleDto>('/api/equipe/roles', { method: 'POST', body: input });
    setData((current) => current ? { ...current, roles: [...current.roles, role] } : current);
    return role;
  }, []);

  const updateRole = useCallback(async (roleId: string, input: UpdateRoleInput) => {
    const role = await apiRequest<RoleDto>(`/api/equipe/roles/${encodeURIComponent(roleId)}`, { method: 'PATCH', body: input });
    setData((current) => current ? syncRole(current, role) : current);
  }, []);

  const createInvite = useCallback(async (input: CreateInviteInput) => {
    const invite = await apiRequest<InviteDto>('/api/equipe/invites', { method: 'POST', body: input });
    setInvites((current) => [invite, ...current]);
    return invite;
  }, []);

  const revokeInvite = useCallback(async (inviteId: string) => {
    await apiRequest<void>(`/api/equipe/invites/${encodeURIComponent(inviteId)}`, { method: 'DELETE' });
    setInvites((current) => current.filter((invite) => invite.id !== inviteId));
  }, []);

  if (loading && !data) return <LoadingSkeleton variant="table" />;
  if (error && !data) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <EmptyState title="Equipe indisponível" description="Nenhum dado da equipe foi retornado." action={<Button variant="secondary" onClick={reload}>Recarregar</Button>} />;

  const tabs: Array<{ id: TeamTab; label: string; icon: IconName; permission?: string }> = [
    { id: 'members', label: 'Visão geral', icon: 'users' },
    { id: 'teams', label: 'Equipes', icon: 'team' },
    { id: 'roles', label: 'Cargos & Permissões', icon: 'shield', permission: 'tenant.roles' },
    { id: 'invites', label: 'Convites', icon: 'mail', permission: 'equipe.manage' },
    { id: 'ai', label: 'Agentes de IA', icon: 'spark' },
  ];

  const allowedTabs = tabs.filter((tab) => !tab.permission || user?.role.permissions.includes(tab.permission as Permission));

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as TeamTab)} className="w-full sm:w-auto">
              <TabsList className="grid w-full grid-cols-5 bg-muted p-1 rounded-lg" role="tablist" aria-label="Seções da equipe">
                {allowedTabs.map((tab) => (
                  <TabsTrigger
                    key={tab.id}
                    id={`team-tab-${tab.id}`}
                    value={tab.id}
                    className="flex items-center justify-center gap-1.5 min-h-[28px] px-3 text-xs font-medium data-[state=active]:bg-background data-[state=active]:shadow-sm"
                  >
                    <Icon name={tab.icon} size={14} />
                    <span>{tab.label}</span>
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
            <div className="flex items-center gap-2 flex-wrap">
              <Button
                variant="secondary"
                size="sm"
                disabled={!canManage}
                onClick={() => { setActiveTab('invites'); setInviteModalOpen(true); }}
                title={!canManage ? 'Você precisa da permissão equipe.manage para convidar membros.' : undefined}
              >
                <Icon name="mail" size={14} className="mr-1" />
                Novo convite
              </Button>
              <Button
                size="sm"
                disabled={!canManage}
                onClick={() => setTeamModalOpen(true)}
                title={!canManage ? 'Você precisa da permissão equipe.manage para criar equipes.' : undefined}
              >
                <Icon name="plus" size={14} className="mr-1" />
                Nova equipe
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-0">
          {error && (
            <div className="flex items-center gap-2 text-sm text-danger-foreground bg-danger-bg border border-danger-border rounded-lg p-3 mb-4" role="alert">
              <Icon name="warning" size={16} className="shrink-0" />
              <span className="flex-1">{error}</span>
              <Button variant="ghost" size="sm" onClick={reload}>Tentar novamente</Button>
            </div>
          )}

          <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as TeamTab)}>
            <TabsContent value="members" className="pt-0" id="team-panel-members" role="tabpanel" aria-labelledby="team-tab-members">
              <MembersPanel data={data} canManage={canManage} highlightedMemberId={requestedMemberId} onEditMember={setEditingMember} />
            </TabsContent>
            <TabsContent value="teams" className="pt-0" id="team-panel-teams" role="tabpanel" aria-labelledby="team-tab-teams">
              <TeamsPanel teams={data.teams} canManage={canManage} onCreateTeam={() => setTeamModalOpen(true)} />
            </TabsContent>
            <TabsContent value="roles" className="pt-0" id="team-panel-roles" role="tabpanel" aria-labelledby="team-tab-roles">
              <RolesPanel roles={data.roles}           onCreate={async (input) => { await createRole(input); }} onUpdate={updateRole} />
            </TabsContent>
            <TabsContent value="invites" className="pt-0" id="team-panel-invites" role="tabpanel" aria-labelledby="team-tab-invites">
              <InvitesPanel invites={invites} canManage={canManage} onCreate={() => setInviteModalOpen(true)} onRevoke={revokeInvite} />
            </TabsContent>
            <TabsContent value="ai" className="pt-0" id="team-panel-ai" role="tabpanel" aria-labelledby="team-tab-ai">
              <AiAgentsPanel agents={data.agents ?? []} canManage={user?.role.permissions.includes('ia.manage') ?? false} onRefresh={reload} />
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {teamModalOpen && <CreateTeamModal members={data.members} onClose={closeTeamModal} onSubmit={createTeam} />}
      {inviteModalOpen && <InviteMemberModal roles={data.roles} teams={data.teams} onClose={closeInviteModal} onSubmit={createInvite} />}
      {editingMember && <EditMemberDrawer member={editingMember} roles={data.roles} teams={data.teams} canManageRoles={canManageRoles} canManageSuperAdmin={canManageSuperAdmin} onClose={closeMemberDrawer} onSubmit={(input) => updateMember(editingMember.id, input)} />}
    </div>
  );
}

function syncRole(data: EquipeOverviewDto, role: RoleDto): EquipeOverviewDto {
  const update = (member: MemberDto): MemberDto => member.roleId === role.id
    ? { ...member, roleName: role.name, level: role.level, dataScope: role.dataScope }
    : member;
  return {
    ...data,
    roles: data.roles.map((item) => item.id === role.id ? role : item),
    members: data.members.map(update),
    teams: data.teams.map((team) => ({ ...team, members: team.members.map(update) })),
  };
}