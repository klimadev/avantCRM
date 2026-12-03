import type { DataScope } from '@avantcrm/contracts';

export interface RoleDraft {
  name: string;
  dataScope: DataScope;
}

export type RoleDraftAction =
  | { type: 'edit-name'; value: string }
  | { type: 'edit-scope'; value: DataScope }
  | { type: 'discard' };

export function roleDraftReducer(state: RoleDraft, action: RoleDraftAction): RoleDraft {
  switch (action.type) {
    case 'edit-name': return { ...state, name: action.value };
    case 'edit-scope': return { ...state, dataScope: action.value };
    case 'discard': return { name: '', dataScope: 'OWN' };
  }
}
