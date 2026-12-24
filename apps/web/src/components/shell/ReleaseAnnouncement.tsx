import { useCallback, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Sheet } from '../Sheet';
import { Icon } from '../Icon';
import { useReleases } from '../../releases/releases-context';
import { formatReleaseDate, releaseCategories } from '../../releases/release-meta';
import { Button } from '../ui/button';

export function ReleaseAnnouncement() {
  const { feed, markRead } = useReleases();
  const location = useLocation();
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null);
  const latest = feed?.releases[0] ?? null;

  const close = useCallback(() => {
    if (!latest) return;
    setDismissedVersion(latest.version);
    markRead(latest.version).catch(() => undefined);
  }, [latest, markRead]);

  if (
    location.pathname === '/novidades'
    || !latest
    || latest.readAt !== null
    || latest.version === dismissedVersion
    || !/^\d+\.\d+\.0$/.test(latest.version)
  ) return null;

  const remaining = Math.max(0, latest.items.length - 3);
  return (
    <Sheet open onClose={close} title={`Versão ${latest.version}`} subtitle="Novidades no seu CRM" testId="release-announcement" width="md" initialSnap="full" footer={
      <>
        <Button variant="secondary" onClick={close}>Continuar trabalhando</Button>
        <Link to={`/novidades?release=${encodeURIComponent(latest.version)}`} onClick={close} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium bg-primary text-primary-foreground rounded-md hover:bg-primary/90">
          Ver todas as novidades<Icon name="arrow-right" size={15} />
        </Link>
      </>
    }>
      <div className="space-y-4">
        <div className="space-y-2">
          <time className="text-xs text-muted-foreground" dateTime={latest.releasedAt}>Publicada em {formatReleaseDate(latest.releasedAt)}</time>
          <p className="text-sm text-foreground">{latest.summary}</p>
        </div>
        <ul className="space-y-3">
          {latest.items.slice(0, 3).map((item, index) => {
            const category = releaseCategories.find((entry) => entry.id === item.category);
            return <li key={`${item.title}-${index}`} className="flex gap-3">
              <span className="flex-shrink-0 w-5 h-5 text-primary"><Icon name={category?.icon ?? 'spark'} size={15} /></span>
              <div className="flex-1 min-w-0">
                <span className="text-xs font-medium text-primary">{category?.label ?? 'Novidades'}</span>
                <strong className="block text-sm text-foreground">{item.title}</strong>
                <p className="mt-1 text-sm text-muted-foreground">{item.description}</p>
              </div>
            </li>;
          })}
        </ul>
        {remaining > 0 && <p className="text-xs text-muted-foreground">Mais {remaining} {remaining === 1 ? 'mudança' : 'mudanças'} no histórico</p>}
      </div>
    </Sheet>
  );
}