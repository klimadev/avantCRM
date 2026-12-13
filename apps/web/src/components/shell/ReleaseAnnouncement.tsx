import { useCallback, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Sheet } from '../Sheet';
import { Icon } from '../Icon';
import { useReleases } from '../../releases/releases-context';
import { formatReleaseDate, releaseCategories } from '../../releases/release-meta';
import '../../styles/releases.css';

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
    <Sheet open onClose={close} title={`Versão ${latest.version}`} subtitle="Novidades no seu CRM" testId="release-announcement" width="md" initialSnap="full" footer={<><button className="button button-secondary" type="button" onClick={close}>Continuar trabalhando</button><Link className="button button-primary" to={`/novidades?release=${encodeURIComponent(latest.version)}`} onClick={close}>Ver todas as novidades<Icon name="arrow-right" size={15} /></Link></>}>
      <div className="release-announcement">
        <div className="release-announcement-intro">
          <time dateTime={latest.releasedAt}>Publicada em {formatReleaseDate(latest.releasedAt)}</time>
          <p>{latest.summary}</p>
        </div>
        <ul className="release-announcement-list">
          {latest.items.slice(0, 3).map((item, index) => {
            const category = releaseCategories.find((entry) => entry.id === item.category);
            return <li key={`${item.title}-${index}`}>
              <span><Icon name={category?.icon ?? 'spark'} size={15} /></span>
              <div><span className="release-announcement-category">{category?.label ?? 'Novidades'}</span><strong>{item.title}</strong><p>{item.description}</p></div>
            </li>;
          })}
        </ul>
        {remaining > 0 && <p className="release-announcement-more">Mais {remaining} {remaining === 1 ? 'mudança' : 'mudanças'} no histórico</p>}
        {/* Ações no rodapé fixo do Sheet (contrato único) — fora do scroll. */}
      </div>
    </Sheet>
  );
}
