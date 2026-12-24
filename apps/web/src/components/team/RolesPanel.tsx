import { useReducer, useState } from 'react';
import type { Dispatch, FormEvent } from 'react';
import { dataScopes, rolePresets } from '@avantcrm/contracts';
import type { CreateRoleInput, DataScope, Permission, RoleDto, UpdateRoleInput } from '@avantcrm/contracts';
import { errorMessage } from '../../lib/api';
import { Icon } from '../Icon';
import { Button } from '../ui/button';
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
    { key: 'tarefas.self', label: 'Minhas tarefas' },
    { key: 'tarefas.manage', label: 'Gerenciar tarefas' },
  ] },
  { domain: 'Equipe', items: [
    { key: 'equipe.view', label: 'Ver equipe' },
    { key: 'equipe.manage', label: 'Gerenciar equipe' },
  ] },
  { domain: 'Financeiro', items: [
    { key: 'financeiro.view', label: 'Visualizar financeiro' },
  ] },
  { domain: 'Tenant', items: [
    { key: 'tenant.roles', label: 'Gerenciar cargos e permissões' },
    { key: 'tenant.billing', label: 'Cobrança e planos' },
  ] },
];

const scopePresentation: Record<DataScope, { label: string; description: string }> = {
  ALL: { label: 'Acesso Global', description: 'Toda a empresa — Enxerga negócios, tarefas e relatórios de todas as equipes.' },
  TEAM: { label: 'Acesso da Equipe', description: 'Sua equipe — Enxerga apenas os dados e negócios dos membros do mesmo time.' },
  OWN: { label: 'Acesso Individual', description: 'Apenas seus registros — Enxerga somente os negócios e tarefas sob sua responsabilidade.' },
};

function levelForScope(scope: DataScope): 1 | 2 | 3 {
  return scope === 'ALL' ? 3 : scope === 'TEAM' ? 2 : 1;
}

/* Resolve o id do preset (`role-OWNER`, etc.) primeiro; só então
   rolePresetMetadata[preset].name fica disponível para rotulos. */
function presetForRole(role: RoleDto) {
  return rolePresets.find((preset) => role.id === `role-${preset}`);
}

interface RolesPanelProps {
  roles: RoleDto[];
  onCreate: (input: CreateRoleInput) => Promise<void>;
  onUpdate: (roleId: string, input: UpdateRoleInput) => Promise<void>;
}

function RoleEditor({ role, draft, onDraftChange, onCreate, onUpdate, onCancel }: {
  role: RoleDto | null;
  draft: RoleDraft;
  onDraftChange: Dispatch<RoleDraftAction>;
  onCreate: RolesPanelProps['onCreate'];
  onUpdate: RolesPanelProps['onUpdate'];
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
        await onCreate(input);
      }
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setSubmitting(false);
    }
  }

  return <section className="border border-border rounded-xl bg-card p-4" aria-labelledby="role-editor-heading">
    <header className="flex items-center justify-between mb-3 pb-2 border-b border-border">
      <div>
        <h2 id="role-editor-heading" className="text-lg font-semibold text-ink-950">{role ? role.name : 'Novo cargo personalizado'}</h2>
        <p className="text-sm text-muted-foreground">Defina o alcance dos dados e as ações permitidas para este cargo.</p>
      </div>
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-border text-ink-900 border border-border/30">Nível {level}</span>
    </header>
    {locked && <div className="flex items-center gap-2 px-2 py-2 border border-orange-100 bg-orange-50 text-orange-900 rounded-lg mb-3"><Icon name="lock" size={16} /><p className="text-sm"><strong>Cargo Dono protegido.</strong> As permissões e o escopo deste cargo não podem ser alterados.</p></div>}
    <form className="space-y-3" onSubmit={(event) => { void handleSubmit(event); }}>
      {error && <div className="text-xs text-destructive border border-destructive/20 bg-destructive/5 px-2 py-1 rounded-md" role="alert"><Icon name="warning" size={16} />{error}</div>}
      <div className="flex items-center gap-2">
        <label className="text-xs font-medium text-ink-900">Nome do cargo</label>
        <input className="text-input border border-border rounded-lg px-3 py-2 text-sm w-full bg-background" required minLength={2} maxLength={60} value={name} onChange={(event) => changeName(event.target.value)} disabled={locked || submitting} placeholder="Ex.: Coordenador comercial" />
      </div>
      <fieldset className="border border-border rounded-lg p-2" disabled={locked || submitting}>
        <legend className="px-2 text-xs font-medium text-ink-900">Escopo de dados</legend>
        <div className="grid grid-cols-3 gap-2">
          {dataScopes.map((scope) => (
            <label key={scope} className="flex items-center gap-2 px-2 py-1.5 rounded border border-border hover:bg-muted/50 cursor-pointer">
              <input type="radio" name="dataScope" value={scope} checked={dataScope === scope} onChange={() => changeDataScope(scope)} disabled={locked || submitting} />
              <span className="text-xs text-muted-foreground"><strong>{scopePresentation[scope].label}</strong><br /><span className="leading-tight">{scopePresentation[scope].description}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      {!locked && dataScope === 'ALL' && <p className="text-xs text-muted-foreground"><Icon name="warning" size={15} className="mr-1 mt-0.5" />Acesso Global concede visibilidade sobre todos os registros da empresa.</p>}
      <fieldset className="border border-border rounded-lg p-2" disabled={locked || submitting}>
        <legend className="px-2 text-xs font-medium text-ink-900">Permissões por domínio</legend>
        <div className="grid gap-2">
          {permissionGroups.map((group) => (
            <section key={group.domain} className="flex flex-col gap-1">
              <h3 className="text-xs font-semibold text-ink-900">{group.domain}</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {group.items.map((permission) => {
                  const checked = selectedPermissions.includes(permission.key);
                  return <label key={permission.key} className="flex items-center gap-2 px-2 py-1 rounded border border-border hover:bg-muted/50 cursor-pointer">
                    <input type="checkbox" checked={checked} onChange={() => setSelectedPermissions((current) => checked ? current.filter((item) => item !== permission.key) : [...current, permission.key])} disabled={locked || submitting} />
                    <span className="text-xs text-muted-foreground"><strong>{permission.label}</strong><code className="block text-xs text-muted-foreground ml-1">{permission.key}</code></span>
                  </label>;
                })}
              </div>
            </section>
          ))}
        </div>
      </fieldset>
      {!locked && <div className="flex items-center justify-between gap-2 pt-2 border-t border-border">
        <span className="text-xs text-muted-foreground">{selectedPermissions.length} {selectedPermissions.length === 1 ? 'permissão selecionada' : 'permissões selecionadas'}</span>
        <span className="flex items-center gap-2">
          {!role && <Button variant="ghost" type="button" onClick={onCancel} disabled={submitting}>Cancelar</Button>}
          <Button type="submit" disabled={submitting || name.trim().length < 2 || selectedPermissions.length === 0}>{submitting ? <><span className="animate-spin h-4 w-4 border-2 border-current rounded-full border-b-transparent" aria-hidden="true" />Salvando…</> : <><Icon name="check" size={15} aria-hidden="true" />{role ? 'Salvar alterações' : 'Criar cargo'}</>}</Button>
        </span>
      </div>}
    </form>
  </section>;
}

export function RolesPanel({ roles, onCreate, onUpdate }: RolesPanelProps) {
  const [creating, setCreating] = useState(false);
  const [editingRole, setEditingRole] = useState<RoleDto | null>(null);
  const [draft, dispatchDraft] = useReducer(roleDraftReducer, { name: '', dataScope: 'OWN' } as RoleDraft);

  function discardDraft() {
    dispatchDraft({ type: 'discard' });
    setCreating(false);
  }

  function startCreating() {
    dispatchDraft({ type: 'discard' });
    setEditingRole(null);
    setCreating(true);
  }

  return <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
    <aside className="lg:col-span-4 border border-border rounded-xl bg-card p-4" aria-label="Cargos cadastrados">
      <header className="flex items-center justify-between mb-3 pb-2 border-b border-border">
        <div>
          <h2 className="text-lg font-semibold text-ink-950">Cargos</h2>
          <span className="text-xs text-muted-foreground">{roles.length} {roles.length === 1 ? 'registro' : 'registros'}</span>
        </div>
        <Button variant="ghost" size="sm" type="button" onClick={startCreating}><Icon name="plus" size={13} />Novo cargo</Button>
      </header>
      {roles.length === 0 && !creating ? <p className="text-sm text-muted-foreground text-center py-4">Nenhum cargo cadastrado. Crie o primeiro cargo personalizado.</p> : <div className="space-y-2">
        {creating && <div className="flex items-center gap-2 px-3 py-2 rounded-lg border-2 border-dashed border-orange-300 bg-orange-50" aria-current="true">
          <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-orange-100 text-orange-900 border border-orange-200/50">{draft.name.trim() ? <strong>{draft.name}</strong> : <strong><em>Novo cargo sem nome</em></strong>}</span>
          <span className="text-xs text-muted-foreground">{scopePresentation[draft.dataScope].label} · Nível {levelForScope(draft.dataScope)}</span>
          <span className="ml-auto text-xs font-medium text-orange-900 border border-orange-200/50 px-1.5 rounded">Rascunho</span>
        </div>}
        {roles.map((role) => {
          const preset = presetForRole(role);
          return <button
            type="button"
            key={role.id}
            className={`flex items-center justify-between gap-2 px-3 py-2 rounded border border-border hover:bg-muted/50 transition-colors text-left w-full ${!creating && editingRole?.id === role.id ? 'bg-muted ring-1 ring-primary' : ''}`}
            aria-pressed={!creating && editingRole?.id === role.id}
            onClick={() => { setEditingRole(role); discardDraft(); }}
          >
            <span><strong className="text-ink-900">{role.name}</strong><br /><span className="text-xs text-muted-foreground">{scopePresentation[role.dataScope].label} · Nível {role.level}</span></span>
            <span className="text-xs font-medium text-ink-900">{preset ? 'Sistema' : 'Personalizado'}</span>{role.level === 4 && <Icon name="lock" size={14} label="Cargo bloqueado" />}
          </button>;
        })}
      </div>}
    </aside>
    {(creating || editingRole) && <div className="lg:col-span-8"><RoleEditor
      key={editingRole?.id ?? 'new-role'}
      role={editingRole}
      draft={draft}
      onDraftChange={dispatchDraft}
      onCreate={onCreate}
      onUpdate={onUpdate}
      onCancel={discardDraft}
    /></div>}
  </div>;
}
