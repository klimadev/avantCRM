import { useState } from 'react';
import type { FormEvent } from 'react';
import type { CreateInviteInput, CreateTeamInput, InviteDto, MemberDto, RoleDto, TeamDto } from '@avantcrm/contracts';
import { useAuth } from '../../auth/auth-context';
import { errorMessage } from '../../lib/api';
import { Icon } from '../Icon';
import { Drawer, Modal } from '../Ui';
import { formatDataScope } from '../../lib/format';

export function CreateTeamModal({ members, onClose, onSubmit }: { members: MemberDto[]; onClose: () => void; onSubmit: (input: CreateTeamInput) => Promise<void> }) {
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [color, setColor] = useState('#FA541C');
  const [managerId, setManagerId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit({ name: name.trim(), desc: desc.trim(), color, managerId: managerId || null });
      onClose();
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setSubmitting(false);
    }
  }

  return <Modal title="Nova equipe" onClose={onClose}><form className="team-modal-form" onSubmit={(event) => { void handleSubmit(event); }}>
    <p className="modal-intro">Organize os membros e defina um responsável pela equipe.</p>
    {error && <div className="form-error" role="alert"><Icon name="warning" size={16} />{error}</div>}
    <label className="field"><span>Nome da equipe</span><input className="text-input" required minLength={2} maxLength={80} value={name} onChange={(event) => setName(event.target.value)} disabled={submitting} placeholder="Ex.: Vendas Enterprise" /></label>
    <label className="field"><span>Descrição</span><textarea className="text-input team-textarea" maxLength={200} rows={3} value={desc} onChange={(event) => setDesc(event.target.value)} disabled={submitting} placeholder="Atuação e responsabilidades da equipe" /></label>
    <div className="team-form-row">
      <label className="field"><span>Cor de identificação</span><span className="team-color-input"><input type="color" value={color} onChange={(event) => setColor(event.target.value)} disabled={submitting} /><code>{color.toUpperCase()}</code></span></label>
      <label className="field"><span>Gerente</span><select className="text-input" value={managerId} onChange={(event) => setManagerId(event.target.value)} disabled={submitting}><option value="">Sem gerente</option>{members.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select></label>
    </div>
    <div className="modal-actions"><button className="button button-secondary" type="button" onClick={onClose} disabled={submitting}>Cancelar</button><button className="button button-primary" type="submit" disabled={submitting || name.trim().length < 2}>{submitting ? <><span className="button-spinner" />Criando…</> : <><Icon name="plus" size={15} />Criar equipe</>}</button></div>
  </form></Modal>;
}

interface MemberEditInput {
  roleId?: string;
  teamId: string;
  isSuperAdmin?: boolean;
}

export function EditMemberDrawer({ member, roles, teams, canManageRoles, canManageSuperAdmin, onClose, onSubmit }: { member: MemberDto; roles: RoleDto[]; teams: TeamDto[]; canManageRoles: boolean; canManageSuperAdmin: boolean; onClose: () => void; onSubmit: (input: MemberEditInput) => Promise<void> }) {
  const delegableRoles = roles.filter((role) => role.level < 4);
  const [roleId, setRoleId] = useState(member.roleId);
  const [teamId, setTeamId] = useState(member.teamId);
  const [isSuperAdmin, setIsSuperAdmin] = useState(member.isSuperAdmin);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const input: MemberEditInput = { teamId, ...(roleId !== member.roleId ? { roleId } : {}) };
      if (canManageSuperAdmin) input.isSuperAdmin = isSuperAdmin;
      await onSubmit(input);
      onClose();
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setSubmitting(false);
    }
  }

  return <Drawer title={member.name} eyebrow="Editar membro" onClose={onClose}><form className="team-modal-form team-member-form" onSubmit={(event) => { void handleSubmit(event); }}>
    <div className="team-edit-member-summary"><span className="avatar" style={{ backgroundColor: member.color }}>{member.initials}</span><div><strong>{member.name}</strong><span>{member.email}</span></div></div>
    {error && <div className="form-error" role="alert"><Icon name="warning" size={16} />{error}</div>}
    <label className="field"><span>Equipe</span><select className="text-input" required value={teamId} onChange={(event) => setTeamId(event.target.value)} disabled={submitting || !teams.length}>{teams.map((team) => <option value={team.id} key={team.id}>{team.name}</option>)}</select></label>
    <label className="field"><span>Cargo</span><select className="text-input" required value={roleId} onChange={(event) => setRoleId(event.target.value)} disabled={submitting || !canManageRoles || !delegableRoles.length}>{delegableRoles.map((role) => <option value={role.id} key={role.id}>{role.name} · {formatDataScope(role.dataScope)}</option>)}</select></label>
    {canManageSuperAdmin && (
      <>
        <label className="field"><span>Superadmin da plataforma</span><input type="checkbox" checked={isSuperAdmin} onChange={(event) => setIsSuperAdmin(event.target.checked)} disabled={submitting} /></label>
        <p className="field-hint">Concede ou revoga o status de superadmin da plataforma. Não é possível deixar a plataforma sem nenhum superadmin.</p>
      </>
    )}
    <p className="field-hint">O cargo altera o nível e o escopo de dados do membro. A equipe define sua lotação e sua hierarquia.</p>
    <div className="modal-actions"><button className="button button-secondary" type="button" onClick={onClose} disabled={submitting}>Cancelar</button><button className="button button-primary" type="submit" disabled={submitting || !roleId || !teamId}>{submitting ? <><span className="button-spinner" />Salvando…</> : <><Icon name="check" size={15} />Salvar alterações</>}</button></div>
  </form></Drawer>;
}

export function InviteMemberModal({ roles, teams, onClose, onSubmit }: { roles: RoleDto[]; teams: TeamDto[]; onClose: () => void; onSubmit: (input: CreateInviteInput) => Promise<InviteDto> }) {
  const { user } = useAuth();
  const delegableRoles = roles.filter((role) => role.level !== 4 || user?.role.level === 4);
  const [email, setEmail] = useState('');
  const [roleId, setRoleId] = useState(delegableRoles[0]?.id ?? '');
  const [teamId, setTeamId] = useState(teams[0]?.id ?? '');
  const [createdInvite, setCreatedInvite] = useState<InviteDto | null>(null);
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const input: CreateInviteInput = { kind: 'INTERNAL', email: email.trim(), roleId, teamId };
      setCreatedInvite(await onSubmit(input));
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setSubmitting(false);
    }
  }

  async function copyCreatedLink() {
    if (!createdInvite) return;
    setError(null);
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${import.meta.env.BASE_URL}entrar/${createdInvite.token}`);
      setCopied(true);
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }

  return <Modal title={createdInvite ? 'Convite criado' : 'Convidar membro'} onClose={onClose} dismissDisabled={submitting}>
    {createdInvite ? <div className="team-modal-form">
      <div className="team-invite-success"><span><Icon name="check" size={20} /></span><div><strong>Convite criado para {createdInvite.email}</strong><p>Compartilhe o link abaixo para concluir o cadastro.</p></div></div>
      {error && <div className="form-error" role="alert"><Icon name="warning" size={16} />{error}</div>}
      <label className="field"><span>Link de acesso</span><input className="text-input team-invite-link" readOnly value={`${window.location.origin}${import.meta.env.BASE_URL}entrar/${createdInvite.token}`} onFocus={(event) => event.currentTarget.select()} /></label>
      <div className="modal-actions"><button className="button button-secondary" type="button" onClick={() => { void copyCreatedLink(); }}><Icon name={copied ? 'check' : 'copy'} size={15} />{copied ? 'Link copiado' : 'Copiar link'}</button><button className="button button-primary" type="button" onClick={onClose}>Concluir</button></div>
    </div> : <form className="team-modal-form" onSubmit={(event) => { void handleSubmit(event); }}>
      <p className="modal-intro">O convite gera um link individual para entrada na equipe.</p>
      {error && <div className="form-error" role="alert"><Icon name="warning" size={16} />{error}</div>}
      <label className="field"><span>E-mail do colaborador</span><input className="text-input" type="email" required maxLength={254} autoComplete="off" value={email} onChange={(event) => setEmail(event.target.value)} disabled={submitting} placeholder="nome@empresa.com.br" /></label>
      <label className="field"><span>Cargo</span><select className="text-input" required value={roleId} onChange={(event) => setRoleId(event.target.value)} disabled={submitting || !delegableRoles.length}>{delegableRoles.map((role) => <option value={role.id} key={role.id}>{role.name} · {formatDataScope(role.dataScope)}</option>)}</select></label>
      <label className="field"><span>Equipe</span><select className="text-input" required value={teamId} onChange={(event) => setTeamId(event.target.value)} disabled={submitting || !teams.length}>{teams.map((team) => <option value={team.id} key={team.id}>{team.name}</option>)}</select></label>
      {(!delegableRoles.length || !teams.length) && <p className="field-hint">Cadastre ao menos uma equipe e um cargo antes de criar um convite.</p>}
      <div className="modal-actions"><button className="button button-secondary" type="button" onClick={onClose} disabled={submitting}>Cancelar</button><button className="button button-primary" type="submit" disabled={submitting || !roleId || !teamId}>{submitting ? <><span className="button-spinner" />Criando…</> : <><Icon name="mail" size={15} />Gerar convite</>}</button></div>
    </form>}
  </Modal>;
}
