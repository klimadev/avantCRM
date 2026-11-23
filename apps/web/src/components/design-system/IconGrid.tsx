import { Icon } from '../Icon';
import type { IconName } from '../Icon';

const ICON_NAMES: IconName[] = [
  'analytics', 'archive', 'arrow-right', 'base', 'bell', 'briefcase',
  'building', 'calendar', 'check', 'chevron-down', 'clients', 'close',
  'clock', 'contacts', 'copy', 'dashboard', 'deal', 'docs', 'download',
  'edit', 'export', 'external', 'eye', 'eye-off', 'filter', 'flag',
  'funnel', 'gear', 'grid', 'home', 'kanban', 'layers', 'list',
  'lock', 'logout', 'mail', 'menu', 'pause', 'phone', 'play', 'plus',
  'receipt', 'refresh', 'search', 'shield', 'spark', 'target', 'task',
  'team', 'timer', 'trash', 'trophy', 'user', 'users', 'warning',
  'x-circle',
];

export function IconGrid() {
  return (
    <div className="ds-icon-grid">
      {ICON_NAMES.map((name) => (
        <div className="ds-icon-cell" key={name}>
          <Icon name={name} size={20} />
          <span title={name}>{name}</span>
        </div>
      ))}
    </div>
  );
}
