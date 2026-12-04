import type { ReleaseCategory } from '@avantcrm/contracts';
import type { IconName } from '../components/Icon';

export const releaseCategories: Array<{ id: ReleaseCategory; label: string; icon: IconName }> = [
  { id: 'feature', label: 'Novidades', icon: 'spark' },
  { id: 'improvement', label: 'Melhorias', icon: 'target' },
  { id: 'fix', label: 'Correções', icon: 'check' },
  { id: 'security', label: 'Segurança', icon: 'shield' },
];

const dateFormatter = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
});

export function formatReleaseDate(date: string): string {
  return dateFormatter.format(new Date(`${date}T00:00:00Z`));
}
