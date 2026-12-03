import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { rolePresetMetadata, rolePresets } from '@avantcrm/contracts';
import type { RoleDto, RolePreset } from '@avantcrm/contracts';
import { RolesPanel } from './RolesPanel';
import { roleDraftReducer } from './roleDraft';

function presetRole(preset: RolePreset): RoleDto {
  const metadata = rolePresetMetadata[preset];
  return {
    id: `role-${preset}`,
    name: metadata.name,
    level: metadata.level,
    dataScope: metadata.dataScope,
    permissions: [...metadata.permissions],
  };
}

function renderPanel(roles: RoleDto[]) {
  return renderToStaticMarkup(<RolesPanel roles={roles} onCreate={vi.fn()} onUpdate={vi.fn()} />);
}

describe('RolesPanel', () => {
  it('apresenta escopos em linguagem acessível e fallback do rascunho', () => {
    const html = renderPanel([]);

    expect(html).toContain('<em>Novo cargo sem nome</em>');
    expect(html).toContain('Rascunho');
    expect(html).toContain('border-style:dashed');
    expect(html).toContain('Acesso Global');
    expect(html).toContain('Toda a empresa — Enxerga negócios, tarefas e relatórios de todas as equipes.');
    expect(html).toContain('Acesso da Equipe');
    expect(html).toContain('Sua equipe — Enxerga apenas os dados e negócios dos membros do mesmo time.');
    expect(html).toContain('Acesso Individual');
    expect(html).toContain('Apenas seus registros — Enxerga somente os negócios e tarefas sob sua responsabilidade.');
  });

  it('usa os metadados completos dos presets para os badges Sistema e Personalizado', () => {
    const html = renderPanel(rolePresets.map(presetRole));

    expect(html.match(/>Sistema</g)).toHaveLength(3);
    expect(html.match(/>Personalizado</g)).toBeNull();

    const sameNameAsOwner = { ...presetRole('OWNER'), id: 'custom-owner', level: 3 as const };
    expect(renderPanel([sameNameAsOwner])).not.toContain('>Sistema<');
    expect(renderPanel([sameNameAsOwner])).toContain('>Personalizado<');
  });

  it('atualiza nome e escopo do rascunho sem mutar o estado anterior', () => {
    const initial = { name: '', dataScope: 'OWN' as const };
    const named = roleDraftReducer(initial, { type: 'edit-name', value: 'Coordenador comercial' });
    expect(named).toEqual({ name: 'Coordenador comercial', dataScope: 'OWN' });
    expect(initial).toEqual({ name: '', dataScope: 'OWN' });

    const scoped = roleDraftReducer(named, { type: 'edit-scope', value: 'TEAM' });
    expect(scoped).toEqual({ name: 'Coordenador comercial', dataScope: 'TEAM' });
    expect(named).toEqual({ name: 'Coordenador comercial', dataScope: 'OWN' });
  });

  it('limpa nome e escopo ao descartar qualquer estágio do rascunho', () => {
    const initial = { name: '', dataScope: 'OWN' as const };
    const named = roleDraftReducer(initial, { type: 'edit-name', value: 'Coordenador comercial' });
    const scoped = roleDraftReducer(initial, { type: 'edit-scope', value: 'TEAM' });
    const complete = roleDraftReducer(named, { type: 'edit-scope', value: 'TEAM' });

    for (const draft of [named, scoped, complete]) {
      expect(roleDraftReducer(draft, { type: 'discard' })).toEqual(initial);
    }
    expect(complete).toEqual({ name: 'Coordenador comercial', dataScope: 'TEAM' });
  });
});
