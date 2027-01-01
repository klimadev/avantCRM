import { useReducer, useState } from 'react';
import type { Dispatch, FormEvent } from 'react';
import { dataScopes, rolePresetMetadata, rolePresets } from '@avantcrm/contracts';
import type { CreateRoleInput, DataScope, Permission, RoleDto, UpdateRoleInput } from '@avantcrm/contracts';
import { errorMessage } from '../../lib/api';
import { Icon } from '../Icon';
import { roleDraftReducer } from './roleDraft';
import type { RoleDraft, RoleDraftAction } from './roleDraft';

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
  { domain: 'Campanhas', items: [
    { key: 'campaigns.view', label: 'Visualizar campanhas' },
    { key: 'campaigns.manage', label: 'Gerenciar campanhas' },
  ] },
  { domain: 'IA', items: [
    { key: 'ia.manage', label: 'Gerenciar agentes de IA' },
    { key: 'ia.use', label: 'Usar IA nas conversas' },
  ] },
  { domain: 'Financeiro', items: [
    { key: 'financeiro.view', label: 'Visualizar financeiro' },
  ] },
  { domain: 'Tenant', items: [
    { key: 'tenant.roles', label: 'Gerenciar cargos e permissões' },
  ] },
];

const scopePresentation: Record<DataScope, { label: string; description: string }> = {
  ALL: {
    label: 'Acesso Global',
    description: 'Toda a empresa — Enxerga negócios, tarefas e relatórios de todas as equipes.',
  },
  TEAM: {
    label: 'Acesso da Equipe',
    description: 'Sua equipe — Enxerga apenas os dados e negócios dos membros do mesmo time.',
  },
  OWN: {
    label: 'Acesso Individual',
    description: 'Apenas seus registros — Enxerga somente os negócios e tarefas sob sua responsabilidade.',
  },
};

function levelForScope(scope: DataScope): 1 | 2 | 3 {
  return scope === 'ALL' ? 3 : scope === 'TEAM' ? 2 : 1;
}

function presetForRole(role: RoleDto) {
  return rolePresets.find((preset) => {
    const metadata = rolePresetMetadata[preset];
    return role.name === metadata.name
      && role.level === metadata.level
      && role.dataScope === metadata.dataScope
      && role.permissions.length === metadata.permissions.length
      && metadata.permissions.every((permission) => role.permissions.includes(permission));
  });
}

interface RolesPanelProps {
  roles: RoleDto[];
  onCreate: (input: CreateRoleInput) => Promise<RoleDto>;
  onUpdate: (roleId: string, input: UpdateRoleInput) => Promise<void>;
}

export function RolesPanel({ roles, onCreate, onUpdate }: RolesPanelProps) {
  const [selectedId, setSelectedId] = useState(roles[0]?.id ?? '');
  const [creating, setCreating] = useState(roles.length === 0);
  const [draft, dispatchDraft] = useReducer(roleDraftReducer, { name: '', dataScope: 'OWN' });
  const selectedRole = roles.find((role) => role.id === selectedId) ?? roles[0] ?? null;
  const editingRole = creating ? null : selectedRole;

  function startCreating() {
    dispatchDraft({ type: 'discard' });
    setCreating(true);
  }

  function discardDraft() {
    dispatchDraft({ type: 'discard' });
    setCreating(false);
  }

  return <div className="team-roles-layout">
    <aside className="team-card team-role-list" aria-label="Cargos cadastrados">
      <header className="team-role-list-header"><div><h2>Cargos</h2><span>{roles.length} {roles.length === 1 ? 'registro' : 'registros'}</span></div><button className="button button-quiet button-compact" type="button" onClick={startCreating}><Icon name="plus" size={13} />Novo cargo</button></header>
      {roles.length === 0 && !creating ? <p className="team-role-list-empty">Nenhum cargo cadastrado. Crie o primeiro cargo personalizado.</p> : <div className="team-role-options">
        {creating && <div
          className="team-role-option"
          aria-current="true"
          style={{ color: 'var(--orange-600)', background: 'var(--orange-100)', borderColor: 'var(--orange-200)', borderStyle: 'dashed' }}
        ><span>{draft.name.trim() ? <strong>{draft.name}</strong> : <strong><em>Novo cargo sem nome</em></strong>}<small>{scopePresentation[draft.dataScope].label} · Nível {levelForScope(draft.dataScope)}</small></span><span className="team-role-level">Rascunho</span></div>}
        {roles.map((role) => {
          const preset = presetForRole(role);
          return <button
            className="team-role-option"
            type="button"
            key={role.id}
            aria-pressed={!creating && editingRole?.id === role.id}
            onClick={() => { setSelectedId(role.id); discardDraft(); }}
          ><span><strong>{role.name}</strong><small>{scopePresentation[role.dataScope].label} · Nível {role.level}</small></span><span className="team-role-level">{preset ? 'Sistema' : 'Personalizado'}</span>{role.level === 4 && <Icon name="lock" size={14} label="Cargo bloqueado" />}</button>;
        })}
      </div>}
    </aside>
    {(creating || editingRole) && <RoleEditor
      key={editingRole?.id ?? 'new-role'}
      role={editingRole}
      draft={draft}
      onDraftChange={dispatchDraft}
      onCreate={onCreate}
      onUpdate={onUpdate}
      onCreated={(role) => { setSelectedId(role.id); setCreating(false); }}
      onCancel={discardDraft}
    />}
  </div>;
}

function RoleEditor({ role, draft, onDraftChange, onCreate, onUpdate, onCreated, onCancel }: {
  role: RoleDto | null;
  draft: RoleDraft;
  onDraftChange: Dispatch<RoleDraftAction>;
  onCreate: RolesPanelProps['onCreate'];
  onUpdate: RolesPanelProps['onUpdate'];
  onCreated: (role: RoleDto) => void;
  onCancel: () => void;
}) {
  const [existingName, setExistingName] = useState(role?.name ?? '');
  const [existingDataScope, setExistingDataScope] = useState<DataScope>(role?.dataScope ?? 'OWN');
  const [selectedPermissions, setSelectedPermissions] = useState<Permission[]>(role?.permissions.filter((permission) => permission !== 'tenant.billing') ?? []);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const locked = role?.level === 4;
  const name = role ? existingName : draft.name;
  const dataScope = role ? existingDataScope : draft.dataScope;
  const level = locked ? 4 : levelForScope(dataScope);

  function changeName(value: string) {
    if (role) setExistingName(value);
    else onDraftChange({ type: 'edit-name', value });
  }

  function changeDataScope(value: DataScope) {
    if (role) setExistingDataScope(value);
    else onDraftChange({ type: 'edit-scope', value });
  }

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
      <label className="field"><span>Nome do cargo</span><input className="text-input" required minLength={2} maxLength={60} value={name} onChange={(event) => changeName(event.target.value)} disabled={locked || submitting} placeholder="Ex.: Coordenador comercial" /></label>
      <fieldset className="team-scope-field" disabled={locked || submitting}><legend>Escopo de dados</legend><div className="team-scope-options">{dataScopes.map((scope) => <label key={scope} className="team-scope-option"><input type="radio" name="dataScope" value={scope} checked={dataScope === scope} onChange={() => changeDataScope(scope)} /><span><strong>{scopePresentation[scope].label}</strong><small>{scopePresentation[scope].description}</small></span></label>)}</div></fieldset>
      {!locked && dataScope === 'ALL' && <p className="team-scope-warning"><Icon name="warning" size={15} />Acesso Global concede visibilidade sobre todos os registros da empresa.</p>}
      <fieldset className="team-permissions-field" disabled={locked || submitting}><legend>Permissões por domínio</legend><div className="team-permission-groups">{permissionGroups.map((group) => <section className="team-permission-group" key={group.domain}><h3>{group.domain}</h3><div>{group.items.map((permission) => {
        const checked = selectedPermissions.includes(permission.key);
        return <label className="team-permission-item" key={permission.key}><input type="checkbox" checked={checked} onChange={() => setSelectedPermissions((current) => checked ? current.filter((item) => item !== permission.key) : [...current, permission.key])} /><span><strong>{permission.label}</strong><code>{permission.key}</code></span></label>;
      })}</div></section>)}</div></fieldset>
      {!locked && <div className="team-role-actions"><span>{selectedPermissions.length} {selectedPermissions.length === 1 ? 'permissão selecionada' : 'permissões selecionadas'}</span><span>{!role && <button className="button button-quiet" type="button" onClick={onCancel} disabled={submitting}>Cancelar</button>}<button className="button button-primary" type="submit" disabled={submitting || name.trim().length < 2 || selectedPermissions.length === 0}>{submitting ? <><span className="button-spinner" />Salvando…</> : <><Icon name="check" size={15} />{role ? 'Salvar alterações' : 'Criar cargo'}</>}</button></span></div>}
    </form>
  </section>;
}
