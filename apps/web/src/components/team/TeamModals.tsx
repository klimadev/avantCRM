import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import type { CreateInviteInput, CreateTeamInput, InviteDto, MemberDto, RoleDto, TeamDto } from '@avantcrm/contracts';
import { useAuth } from '../../auth/auth-context';
import { errorMessage } from '../../lib/api';
import { Icon } from '../Icon';
import { Sheet } from '../Sheet';
import { Button } from '@/components/ui/button';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { formatDataScope } from '../../lib/format';

/* Contrato de Sheets: formulários curtos em Sheet md com rodapé fixo fora do
   scroll (primário via form=). EditMemberDrawer (Drawer legado redesenhado)
   também migra: título nome + subtítulo "Editar membro" via subtitle. */

export function CreateTeamModal({ members, onClose, onSubmit }: { members: MemberDto[]; onClose: () => void; onSubmit: (input: CreateTeamInput) => Promise<void> }) {
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [color, setColor] = useState('#FF6A2B');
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

  const formId = useId();
  return <Sheet open onClose={onClose} title="Nova equipe" subtitle="Organize os membros e defina um responsável pela equipe." width="md" dismissDisabled={submitting} footer={<>
    <Button variant="outline" type="button" onClick={onClose} disabled={submitting}>Cancelar</Button>
    <Button type="submit" form={formId} disabled={submitting || name.trim().length < 2}>{submitting ? <><span className="animate-spin h-4 w-4 border-2 border-current rounded-full border-b-transparent" aria-hidden="true" />Criando…</> : <><Icon name="plus" size={15} aria-hidden="true" />Criar equipe</>}</Button>
  </>}><form id={formId} className="space-y-4" onSubmit={(event) => { void handleSubmit(event); }}>
    {error && <div className="text-xs text-destructive mb-2 border border-destructive/20 bg-destructive/5 px-2 py-1 rounded-md" role="alert"><Icon name="warning" size={16} />{error}</div>}
    <div className="flex items-center gap-2">
      <label className="text-xs font-medium text-ink-900">Nome da equipe</label>
      <input className="text-input border border-border rounded-lg px-3 py-2 text-sm w-full bg-background" required minLength={2} maxLength={80} value={name} onChange={(event) => setName(event.target.value)} disabled={submitting} placeholder="Ex.: Vendas Enterprise" />
    </div>
    <div className="flex items-center gap-2">
      <label className="text-xs font-medium text-ink-900">Descrição</label>
      <textarea className="text-input border border-border rounded-lg px-3 py-2 text-sm w-full bg-background" maxLength={200} rows={3} value={desc} onChange={(event) => setDesc(event.target.value)} disabled={submitting} placeholder="Atuação e responsabilidades da equipe" />
    </div>
    <div className="grid grid-cols-2 gap-4">
      <div className="flex items-center gap-2">
        <label className="text-xs font-medium text-ink-900">Cor de identificação</label>
        <div className="relative flex items-center gap-2">
          <input type="color" value={color} onChange={(event) => setColor(event.target.value)} disabled={submitting} />
          <span className="text-xs font-mono text-muted-foreground">{color.toUpperCase()}</span>
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-medium text-ink-900">Gerente</label>
        <SearchableSelect
          value={managerId || '__none__'}
          onValueChange={(v) => setManagerId(v === '__none__' ? '' : v)}
          disabled={submitting}
          placeholder="Sem gerente"
          searchPlaceholder="Buscar membro…"
          options={[
            { value: '__none__', label: 'Sem gerente' },
            ...members.map((member) => ({ value: member.id, label: member.name, description: member.email })),
          ]}
        />
      </div>
    </div>
  </form></Sheet>;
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

  const formId = useId();
  return <Sheet open onClose={onClose} title={member.name} subtitle="Editar membro" width="md" dismissDisabled={submitting} footer={<>
    <Button variant="outline" type="button" onClick={onClose} disabled={submitting}>Cancelar</Button>
    <Button type="submit" form={formId} disabled={submitting || !roleId || !teamId}>{submitting ? <><span className="animate-spin h-4 w-4 border-2 border-current rounded-full border-b-transparent" aria-hidden="true" />Salvando…</> : <><Icon name="check" size={15} aria-hidden="true" />Salvar alterações</>}</Button>
  </>}><form id={formId} className="space-y-4" onSubmit={(event) => { void handleSubmit(event); }}>
    <div className="flex items-center gap-3">
      <span className="h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold text-ink-950" style={{ backgroundColor: member.color }}>{member.initials}</span>
      <div>
        <strong className="text-ink-900">{member.name}</strong>
        <span className="text-xs text-muted-foreground">{member.email}</span>
      </div>
    </div>
    {error && <div className="text-xs text-destructive mb-2 border border-destructive/20 bg-destructive/5 px-2 py-1 rounded-md" role="alert"><Icon name="warning" size={16} />{error}</div>}
    <div className="flex flex-col gap-1.5">
      <label className="text-xs font-medium text-ink-900">Equipe</label>
      <SearchableSelect
        value={teamId}
        onValueChange={setTeamId}
        disabled={submitting || !teams.length}
        placeholder="Selecionar equipe"
        searchPlaceholder="Buscar equipe…"
        options={teams.map((team) => ({ value: team.id, label: team.name }))}
      />
    </div>
    <div className="flex flex-col gap-1.5">
      <label className="text-xs font-medium text-ink-900">Cargo</label>
      <SearchableSelect
        value={roleId}
        onValueChange={setRoleId}
        disabled={submitting || !canManageRoles || !delegableRoles.length}
        placeholder="Selecionar cargo"
        searchPlaceholder="Buscar cargo…"
        options={delegableRoles.map((role) => ({ value: role.id, label: `${role.name} · ${formatDataScope(role.dataScope)}` }))}
      />
    </div>
    {canManageSuperAdmin && (
      <>
        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-ink-900">Superadmin da plataforma</label>
          <input type="checkbox" checked={isSuperAdmin} onChange={(event) => setIsSuperAdmin(event.target.checked)} disabled={submitting} />
        </div>
        <p className="text-xs text-muted-foreground">Concede ou revoga o status de superadmin da plataforma. Não é possível deixar a plataforma sem nenhum superadmin.</p>
      </>
    )}
    <p className="text-xs text-muted-foreground">O cargo altera o nível e o escopo de dados do membro. A equipe define sua lotação e sua hierarquia.</p>
  </form></Sheet>;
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

  const formId = useId();
  return <Sheet open onClose={onClose} title={createdInvite ? 'Convite criado' : 'Convidar membro'} subtitle={createdInvite ? undefined : 'O convite gera um link individual para entrada na equipe.'} width="md" dismissDisabled={submitting} footer={createdInvite ? <>
    <Button variant="outline" type="button" onClick={() => { void copyCreatedLink(); }}><Icon name={copied ? 'check' : 'copy'} size={15} aria-hidden="true" />{copied ? 'Link copiado' : 'Copiar link'}</Button>
    <Button type="button" onClick={onClose}>Concluir</Button>
  </> : <>
    <Button variant="outline" type="button" onClick={onClose} disabled={submitting}>Cancelar</Button>
    <Button type="submit" form={formId} disabled={submitting || !roleId || !teamId}>{submitting ? <><span className="animate-spin h-4 w-4 border-2 border-current rounded-full border-b-transparent" aria-hidden="true" />Criando…</> : <><Icon name="mail" size={15} aria-hidden="true" />Gerar convite</>}</Button>
  </>}>
    {createdInvite ? <div className="space-y-3">
      <div className="flex items-center gap-3">
        <span className="h-8 w-8 rounded bg-success-bg text-success-foreground flex items-center justify-center"><Icon name="check" size={20} /></span>
        <div>
          <strong className="text-ink-900">Convite criado para {createdInvite.email}</strong>
          <p className="text-xs text-muted-foreground">Compartilhe o link abaixo para concluir o cadastro.</p>
        </div>
      </div>
      {error && <div className="text-xs text-destructive mb-2 border border-destructive/20 bg-destructive/5 px-2 py-1 rounded-md" role="alert"><Icon name="warning" size={16} />{error}</div>}
      <div className="flex items-center gap-2">
        <label className="text-xs font-medium text-ink-900">Link de acesso</label>
        <input className="text-input border border-border rounded-lg px-3 py-2 text-sm w-full bg-background" readOnly value={`${window.location.origin}${import.meta.env.BASE_URL}entrar/${createdInvite.token}`} onFocus={(event) => event.currentTarget.select()} />
      </div>
    </div> : <form id={formId} className="space-y-3" onSubmit={(event) => { void handleSubmit(event); }}>
      {error && <div className="text-xs text-destructive mb-2 border border-destructive/20 bg-destructive/5 px-2 py-1 rounded-md" role="alert"><Icon name="warning" size={16} />{error}</div>}
      <div className="flex items-center gap-2">
        <label className="text-xs font-medium text-ink-900">E-mail do colaborador</label>
        <input className="text-input border border-border rounded-lg px-3 py-2 text-sm w-full bg-background" type="email" required maxLength={254} autoComplete="off" value={email} onChange={(event) => setEmail(event.target.value)} disabled={submitting} placeholder="nome@empresa.com.br" />
      </div>
      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-medium text-ink-900">Cargo</label>
        <SearchableSelect
          value={roleId}
          onValueChange={setRoleId}
          disabled={submitting || !delegableRoles.length}
          placeholder="Selecionar cargo"
          searchPlaceholder="Buscar cargo…"
          options={delegableRoles.map((role) => ({ value: role.id, label: `${role.name} · ${formatDataScope(role.dataScope)}` }))}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-medium text-ink-900">Equipe</label>
        <SearchableSelect
          value={teamId}
          onValueChange={setTeamId}
          disabled={submitting || !teams.length}
          placeholder="Selecionar equipe"
          searchPlaceholder="Buscar equipe…"
          options={teams.map((team) => ({ value: team.id, label: team.name }))}
        />
      </div>
      {(!delegableRoles.length || !teams.length) && <p className="text-xs text-muted-foreground">Cadastre ao menos uma equipe e um cargo antes de criar um convite.</p>}
    </form>}
  </Sheet>;
}
