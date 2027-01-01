import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type {
  AiAgentDto,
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
import '../styles/team.css';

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

  function handleAgentSaved(agent: AiAgentDto) {
    setData((current) => {
      if (!current) return current;
      const agents = current.agents ?? [];
      const exists = agents.some((item) => item.id === agent.id);
      return {
        ...current,
        agents: exists ? agents.map((item) => (item.id === agent.id ? agent : item)) : [...agents, agent],
      };
    });
  }

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      apiRequest<EquipeOverviewDto>('/api/equipe', { signal: controller.signal }),
      canManage ? apiRequest<InviteDto[]>('/api/equipe/invites', { signal: controller.signal }) : Promise.resolve([]),
    ]).then(([overview, inviteList]) => {
      setData(overview);
      setInvites(inviteList);
      const requestedMember = overview.members.find((member) => member.id === requestedMemberId);
      if (requestedMember) {
        setActiveTab('members');
        setEditingMember(canManage && requestedMember.level !== 4 ? requestedMember : null);
      } else {
        setEditingMember(null);
      }
      // Destino do CTA "Convidar membro" do onboarding: abre a aba de convites com o modal.
      if (!requestedMember && requestedInvite && canManage) {
        setActiveTab('invites');
        setInviteModalOpen(true);
      }
    }).catch((reason: unknown) => {
      if (reason instanceof DOMException && reason.name === 'AbortError') return;
      setError(errorMessage(reason));
    }).finally(() => {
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
  if (!data) return <EmptyState title="Equipe indisponível" description="Nenhum dado da equipe foi retornado." action={<button className="button button-secondary" type="button" onClick={reload}>Recarregar</button>} />;

  const tabs: Array<{ id: TeamTab; label: string; icon: IconName; permission?: string }> = [
    { id: 'members', label: 'Visão geral', icon: 'users' },
    { id: 'teams', label: 'Equipes', icon: 'team' },
    { id: 'roles', label: 'Cargos & Permissões', icon: 'shield', permission: 'tenant.roles' },
    { id: 'invites', label: 'Convites', icon: 'mail', permission: 'equipe.manage' },
    { id: 'ai', label: 'Agentes de IA', icon: 'spark' },
  ];

  return (
    <div className="team-page">
      <header className="team-toolbar">
        <div className="team-tabs" role="tablist" aria-label="Seções da equipe">
          {tabs.map((tab) => {
            const allowed = !tab.permission || user?.role.permissions.includes(tab.permission as Permission);
            return <button
              id={`team-tab-${tab.id}`}
              key={tab.id}
              className="team-tab"
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              aria-disabled={!allowed}
              aria-controls={`team-panel-${tab.id}`}
              title={allowed ? undefined : `Sem permissão para acessar ${tab.label.toLowerCase()} (${tab.permission}).`}
              onClick={() => { if (!allowed) return; setActiveTab(tab.id); }}
            ><Icon name={tab.icon} size={14} />{tab.label}</button>;
          })}
        </div>
        <div className="team-toolbar-actions">
          <button className="button button-secondary button-compact" type="button" disabled={!canManage} title={!canManage ? 'Você precisa da permissão equipe.manage para convidar membros.' : undefined} onClick={() => { setActiveTab('invites'); setInviteModalOpen(true); }}><Icon name="mail" size={14} />Novo convite</button>
          <button className="button button-primary button-compact" type="button" disabled={!canManage} title={!canManage ? 'Você precisa da permissão equipe.manage para criar equipes.' : undefined} onClick={() => setTeamModalOpen(true)}><Icon name="plus" size={14} />Nova equipe</button>
        </div>
      </header>
      {error && <div className="inline-error" role="alert">{error}<button type="button" onClick={reload}>Tentar novamente</button></div>}
      <section id="team-panel-members" className="team-tabpanel" role="tabpanel" aria-labelledby="team-tab-members" hidden={activeTab !== 'members'}>
        {activeTab === 'members' && <MembersPanel data={data} canManage={canManage} highlightedMemberId={requestedMemberId} onEditMember={setEditingMember} />}
      </section>
      <section id="team-panel-teams" className="team-tabpanel" role="tabpanel" aria-labelledby="team-tab-teams" hidden={activeTab !== 'teams'}>
        {activeTab === 'teams' && <TeamsPanel teams={data.teams} canManage={canManage} onCreateTeam={() => setTeamModalOpen(true)} />}
      </section>
      <section id="team-panel-roles" className="team-tabpanel" role="tabpanel" aria-labelledby="team-tab-roles" hidden={activeTab !== 'roles'}>
        {activeTab === 'roles' && <RolesPanel roles={data.roles} onCreate={createRole} onUpdate={updateRole} />}
      </section>
      <section id="team-panel-invites" className="team-tabpanel" role="tabpanel" aria-labelledby="team-tab-invites" hidden={activeTab !== 'invites'}>
        {activeTab === 'invites' && <InvitesPanel invites={invites} canManage={canManage} onCreate={() => setInviteModalOpen(true)} onRevoke={revokeInvite} />}
      </section>
      <section id="team-panel-ai" className="team-tabpanel" role="tabpanel" aria-labelledby="team-tab-ai" hidden={activeTab !== 'ai'}>
        {activeTab === 'ai' && (
          <AiAgentsPanel
            agents={data.agents ?? []}
            canManage={user?.role.permissions.includes('ia.manage') ?? false}
            onAgentSaved={handleAgentSaved}
          />
        )}
      </section>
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
