import { useState } from 'react';
import type { FormEvent } from 'react';
import { dataScopes } from '@avantcrm/contracts';
import type { CreateRoleInput, DataScope, Permission, RoleDto, UpdateRoleInput } from '@avantcrm/contracts';
import { errorMessage } from '../../lib/api';
import { Icon } from '../Icon';

const permissionGroups: Array<{ domain: string; items: Array<{ key: Permission; label: string }> }> = [
  { domain: 'Vendas', items: [
    { key: 'vendas.create', label: 'Criar negócios' },
    { key: 'vendas.archive', label: 'Arquivar negócios' },
    { key: 'vendas.funnels', label: 'Gerenciar funis' },
    { key: 'vendas.exportCsv', label: 'Exportar CSV' },
  ] },
  { domain: 'Tarefas', items: [
    { key: 'tarefas.self', label: 'Gerenciar as próprias tarefas' },
    { key: 'tarefas.manage', label: 'Gerenciar tarefas da equipe' },
  ] },
  { domain: 'Equipe', items: [
    { key: 'equipe.view', label: 'Visualizar equipe' },
    { key: 'equipe.manage', label: 'Gerenciar equipe e convites' },
  ] },
  { domain: 'Financeiro', items: [
    { key: 'financeiro.view', label: 'Visualizar financeiro' },
  ] },
  { domain: 'Tenant', items: [
    { key: 'tenant.billing', label: 'Gerenciar assinatura' },
    { key: 'tenant.roles', label: 'Gerenciar cargos e permissões' },
  ] },
];

interface RolesPanelProps {
  roles: RoleDto[];
  onCreate: (input: CreateRoleInput) => Promise<RoleDto>;
  onUpdate: (roleId: string, input: UpdateRoleInput) => Promise<void>;
}

export function RolesPanel({ roles, onCreate, onUpdate }: RolesPanelProps) {
  const [selectedId, setSelectedId] = useState(roles[0]?.id ?? '');
  const [creating, setCreating] = useState(roles.length === 0);
  const selectedRole = roles.find((role) => role.id === selectedId) ?? roles[0] ?? null;
  const editingRole = creating ? null : selectedRole;

  return <div className="team-roles-layout">
    <aside className="team-card team-role-list" aria-label="Cargos cadastrados">
      <header className="team-role-list-header"><div><h2>Cargos</h2><span>{roles.length} {roles.length === 1 ? 'registro' : 'registros'}</span></div><button className="button button-quiet button-compact" type="button" onClick={() => setCreating(true)}><Icon name="plus" size={13} />Novo cargo</button></header>
      {roles.length === 0 ? <p className="team-role-list-empty">Nenhum cargo cadastrado. Crie o primeiro cargo personalizado.</p> : <div className="team-role-options">{roles.map((role) => <button
        className="team-role-option"
        type="button"
        key={role.id}
        aria-pressed={!creating && editingRole?.id === role.id}
        onClick={() => { setSelectedId(role.id); setCreating(false); }}
      ><span><strong>{role.name}</strong><small>Escopo {role.dataScope} · Nível {role.level}</small></span>{role.level === 4 && <Icon name="lock" size={14} label="Cargo bloqueado" />}</button>)}</div>}
    </aside>
    <RoleEditor key={editingRole?.id ?? 'new-role'} role={editingRole} onCreate={onCreate} onUpdate={onUpdate} onCreated={(role) => { setSelectedId(role.id); setCreating(false); }} />
  </div>;
}

function RoleEditor({ role, onCreate, onUpdate, onCreated }: { role: RoleDto | null; onCreate: RolesPanelProps['onCreate']; onUpdate: RolesPanelProps['onUpdate']; onCreated: (role: RoleDto) => void }) {
  const [name, setName] = useState(role?.name ?? '');
  const [dataScope, setDataScope] = useState<DataScope>(role?.dataScope ?? 'OWN');
  const [selectedPermissions, setSelectedPermissions] = useState<Permission[]>(role?.permissions ?? []);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const locked = role?.level === 4;
  const level = locked ? 4 : dataScope === 'ALL' ? 3 : dataScope === 'TEAM' ? 2 : 1;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked) return;
    setSubmitting(true);
    setError(null);
    try {
      if (role) {
        const input: UpdateRoleInput = { name: name.trim(), dataScope, permissions: selectedPermissions };
        await onUpdate(role.id, input);
      } else {
        const input: CreateRoleInput = { name: name.trim(), dataScope, permissions: selectedPermissions };
        onCreated(await onCreate(input));
      }
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setSubmitting(false);
    }
  }

  return <section className="team-card team-role-editor" aria-labelledby="role-editor-heading">
    <header className="team-card-header"><div><h2 id="role-editor-heading">{role ? role.name : 'Novo cargo personalizado'}</h2><p>Defina o alcance dos dados e as ações permitidas para este cargo.</p></div><span className="team-role-level">Nível {level}</span></header>
    {locked && <div className="team-role-locked"><Icon name="lock" size={16} /><p><strong>Cargo Dono protegido.</strong> As permissões e o escopo deste cargo não podem ser alterados.</p></div>}
    <form className="team-role-form" onSubmit={(event) => { void handleSubmit(event); }}>
      {error && <div className="form-error" role="alert"><Icon name="warning" size={16} />{error}</div>}
      <label className="field"><span>Nome do cargo</span><input className="text-input" required minLength={2} maxLength={60} value={name} onChange={(event) => setName(event.target.value)} disabled={locked || submitting} placeholder="Ex.: Coordenador comercial" /></label>
      <fieldset className="team-scope-field" disabled={locked || submitting}><legend>Escopo de dados</legend><div className="team-scope-options">{dataScopes.map((scope) => <label key={scope} className="team-scope-option"><input type="radio" name="dataScope" value={scope} checked={dataScope === scope} onChange={() => setDataScope(scope)} /><span><strong>{scope}</strong><small>{scope === 'ALL' ? 'Todos os dados do tenant' : scope === 'TEAM' ? 'Dados da própria equipe' : 'Somente dados próprios'}</small></span></label>)}</div></fieldset>
      {!locked && dataScope === 'ALL' && <p className="team-scope-warning"><Icon name="warning" size={15} />O escopo ALL concede visibilidade sobre todos os registros do tenant.</p>}
      <fieldset className="team-permissions-field" disabled={locked || submitting}><legend>Permissões por domínio</legend><div className="team-permission-groups">{permissionGroups.map((group) => <section className="team-permission-group" key={group.domain}><h3>{group.domain}</h3><div>{group.items.map((permission) => {
        const checked = selectedPermissions.includes(permission.key);
        return <label className="team-permission-item" key={permission.key}><input type="checkbox" checked={checked} onChange={() => setSelectedPermissions((current) => checked ? current.filter((item) => item !== permission.key) : [...current, permission.key])} /><span><strong>{permission.label}</strong><code>{permission.key}</code></span></label>;
      })}</div></section>)}</div></fieldset>
      {!locked && <div className="team-role-actions"><span>{selectedPermissions.length} {selectedPermissions.length === 1 ? 'permissão selecionada' : 'permissões selecionadas'}</span><button className="button button-primary" type="submit" disabled={submitting || name.trim().length < 2 || selectedPermissions.length === 0}>{submitting ? <><span className="button-spinner" />Salvando…</> : <><Icon name="check" size={15} />{role ? 'Salvar alterações' : 'Criar cargo'}</>}</button></div>}
    </form>
  </section>;
}
