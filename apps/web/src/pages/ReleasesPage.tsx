import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { ReleaseCategory } from '@avantcrm/contracts';
import { EmptyState, ErrorState, LoadingSkeleton } from '../components/Ui';
import { Icon } from '../components/Icon';
import { errorMessage } from '../lib/api';
import { useReleases } from '../releases/releases-context';
import { formatReleaseDate, releaseCategories } from '../releases/release-meta';
import '../styles/releases.css';

const categories = releaseCategories;

type ReleaseFilter = 'all' | ReleaseCategory;

export function ReleasesPage() {
  const { feed, loading, error, refresh, markAllRead } = useReleases();
  const [searchParams] = useSearchParams();
  const requestedVersion = searchParams.get('release');
  const [filter, setFilter] = useState<ReleaseFilter>('all');
  const [readError, setReadError] = useState<string | null>(null);
  const historyMarked = useRef(false);
  const scrolledRelease = useRef<string | null>(null);

  const visibleReleases = useMemo(() => feed?.releases.filter((release) => (
    filter === 'all' || release.items.some((item) => item.category === filter)
  )) ?? [], [feed, filter]);

  const reload = useCallback(() => {
    setReadError(null);
    refresh();
  }, [refresh]);

  const retryRead = useCallback(() => {
    setReadError(null);
    markAllRead().catch((reason: unknown) => setReadError(errorMessage(reason)));
  }, [markAllRead]);

  useEffect(() => {
    if (historyMarked.current || loading || error || !feed) return;
    historyMarked.current = true;
    if (!feed.releases.some((release) => release.readAt === null)) return;
    markAllRead().catch((reason: unknown) => setReadError(errorMessage(reason)));
  }, [error, feed, loading, markAllRead]);

  useEffect(() => {
    if (!requestedVersion || loading || !feed || scrolledRelease.current === requestedVersion) return;
    const frame = window.requestAnimationFrame(() => {
      const target = document.getElementById(`release-${requestedVersion}`);
      if (!target) return;
      scrolledRelease.current = requestedVersion;
      target.focus({ preventScroll: true });
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [feed, loading, requestedVersion]);

  if (loading && !feed) return <LoadingSkeleton variant="table" />;
  if (error && !feed) return <ErrorState message={error} onRetry={reload} />;

  return (
    <div className="releases-page">
      {feed && <>
        <section className="release-current" aria-label="Versão atual do Avant CRM">
          <div className="release-current-icon"><Icon name="spark" size={20} /></div>
          <div><span>Versão atual do seu CRM</span><strong>{feed.currentVersion}</strong></div>
          <p>Um histórico claro do que mudou para você e sua equipe.</p>
          {feed.unreadCount > 0 && <span className="release-unread-label">{feed.unreadCount} {feed.unreadCount === 1 ? 'versão não lida' : 'versões não lidas'}</span>}
        </section>

        <div className="release-filter-bar">
          <div className="release-filters" role="group" aria-label="Filtrar histórico por categoria">
            <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>Todas</button>
            {categories.map((category) => <button key={category.id} type="button" aria-pressed={filter === category.id} onClick={() => setFilter(category.id)}>{category.label}</button>)}
          </div>
          <span aria-live="polite">{visibleReleases.length} {visibleReleases.length === 1 ? 'versão' : 'versões'}</span>
        </div>

        {error && <div className="inline-error" role="alert"><span>{error}</span><button type="button" onClick={reload}>Tentar novamente</button></div>}
        {readError && <div className="inline-error" role="alert"><span>Não foi possível confirmar a leitura. {readError}</span><button type="button" onClick={retryRead}>Tentar novamente</button></div>}

        {!feed.releases.length ? (
          <EmptyState title="Nenhuma release publicada" description="Quando uma nova versão do Avant CRM for publicada, ela aparecerá nesta linha do tempo." action={<button className="button button-secondary" type="button" onClick={reload}><Icon name="refresh" size={15} />Atualizar histórico</button>} />
        ) : !visibleReleases.length ? (
          <EmptyState title="Nenhuma versão nesta categoria" description="Escolha outra categoria para continuar explorando o histórico." action={<button className="button button-secondary" type="button" onClick={() => setFilter('all')}>Ver todas as versões</button>} />
        ) : (
          <ol className="release-timeline" aria-label="Histórico de versões">
            {visibleReleases.map((release) => {
              const visibleCategories = filter === 'all' ? categories : categories.filter((category) => category.id === filter);
              const highlighted = requestedVersion === release.version;
              return <li
                id={`release-${release.version}`}
                className={`release-milestone${highlighted ? ' is-highlighted' : ''}${release.version === feed.currentVersion ? ' is-current' : ''}`}
                key={release.version}
                tabIndex={-1}
                data-release-version={release.version}
              >
                <span className="release-milestone-marker" aria-hidden="true"><Icon name={release.version === feed.currentVersion ? 'spark' : 'flag'} size={14} /></span>
                <article className="release-entry" aria-labelledby={`release-title-${release.version}`}>
                  <header className="release-entry-header">
                    <div className="release-entry-heading">
                      <div><h2 id={`release-title-${release.version}`}>Versão {release.version}</h2>{release.version === feed.currentVersion && <span className="release-current-badge">Em uso</span>}</div>
                      <time dateTime={release.releasedAt}>{formatReleaseDate(release.releasedAt)}</time>
                    </div>
                    <p>{release.summary}</p>
                  </header>
                  <div className="release-category-groups">
                    {visibleCategories.map((category) => {
                      const items = release.items.filter((item) => item.category === category.id);
                      if (!items.length) return null;
                      return <section className={`release-category release-category-${category.id}`} key={category.id} aria-labelledby={`release-${release.version}-${category.id}`}>
                        <h3 id={`release-${release.version}-${category.id}`}><Icon name={category.icon} size={15} />{category.label}<span>{items.length}</span></h3>
                        <ul>{items.map((item, index) => <li key={`${item.title}-${index}`}><strong>{item.title}</strong><p>{item.description}</p></li>)}</ul>
                      </section>;
                    })}
                  </div>
                </article>
              </li>;
            })}
          </ol>
        )}
      </>}
    </div>
  );
}
