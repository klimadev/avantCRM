"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { ReleaseCategory } from '@avantcrm/contracts';
import { EmptyState, ErrorState, LoadingSkeleton } from '../components/Ui';
import { Icon } from '../components/Icon';
import { errorMessage } from '../lib/api';
import { useReleases } from '../releases/releases-context';
import { formatReleaseDate, releaseCategories } from '../releases/release-meta';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';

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
    if (error && !historyMarked.current) {
      historyMarked.current = true;
      setReadError(null);
      markAllRead().catch((reason: unknown) => setReadError(errorMessage(reason)));
    }
  }, [error, feed, loading, markAllRead]);

  useEffect(() => {
    if (!feed || loading) return;
    const targetVersion = requestedVersion ?? (feed.unreadCount > 0 ? feed.releases.find((r) => !r.readAt)?.version : null);
    if (!targetVersion) return;
    const element = document.getElementById(`release-${targetVersion}`);
    if (!element || scrolledRelease.current === targetVersion) return;
    scrolledRelease.current = targetVersion;
    let frame = 0;
    const scrollIntoView = () => {
      if (frame > 0) window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        element.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    };
    scrollIntoView();
    return () => window.cancelAnimationFrame(frame);
  }, [feed, loading, requestedVersion]);

  if (loading && !feed) return <LoadingSkeleton variant="table" />;
  if (error && !feed) return <ErrorState message={error} onRetry={reload} />;

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      {feed && (
        <>
          <Card className="bg-muted border-none shadow-none">
            <CardContent className="flex items-center gap-4 p-4">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-orange-100 text-orange-600">
                <Icon name="spark" size={20} />
              </div>
              <div className="flex-1">
                <p className="text-xs text-muted-foreground">Versão atual do seu CRM</p>
                <strong className="text-xl font-bold">{feed.currentVersion}</strong>
                <p className="text-sm text-muted-foreground mt-1">Um histórico claro do que mudou para você e sua equipe.</p>
              </div>
              {feed.unreadCount > 0 && (
                <Badge variant="secondary" className="text-xs font-medium">
                  {feed.unreadCount} {feed.unreadCount === 1 ? 'versão não lida' : 'versões não lidas'}
                </Badge>
              )}
            </CardContent>
          </Card>

          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar histórico por categoria">
              <Button
                variant={filter === 'all' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setFilter('all')}
                aria-pressed={filter === 'all'}
              >
                Todas
              </Button>
              {categories.map((category) => (
                <Button
                  key={category.id}
                  variant={filter === category.id ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setFilter(category.id)}
                  aria-pressed={filter === category.id}
                >
                  {category.label}
                </Button>
              ))}
            </div>
            <span className="text-sm text-muted-foreground shrink-0">
              {visibleReleases.length} {visibleReleases.length === 1 ? 'versão' : 'versões'}
            </span>
          </div>

          {error && (
            <div className="flex items-center gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3" role="alert">
              <Icon name="warning" size={16} className="shrink-0" />
              <span className="flex-1">{error}</span>
              <Button variant="ghost" size="sm" onClick={reload}>Tentar novamente</Button>
            </div>
          )}
          {readError && (
            <div className="flex items-center gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3" role="alert">
              <Icon name="warning" size={16} className="shrink-0" />
              <span className="flex-1">Não foi possível confirmar a leitura. {readError}</span>
              <Button variant="ghost" size="sm" onClick={retryRead}>Tentar novamente</Button>
            </div>
          )}

          {!feed.releases.length ? (
            <EmptyState
              title="Nenhuma release publicada"
              description="Quando uma nova versão do Avant CRM for publicada, ela aparecerá nesta linha do tempo."
              action={
                <Button variant="secondary" onClick={reload}>
                  <Icon name="refresh" size={15} className="mr-1" />
                  Atualizar histórico
                </Button>
              }
            />
          ) : !visibleReleases.length ? (
            <EmptyState
              title="Nenhuma versão nesta categoria"
              description="Escolha outra categoria para continuar explorando o histórico."
              action={
                <Button variant="secondary" onClick={() => setFilter('all')}>
                  Ver todas as versões
                </Button>
              }
            />
          ) : (
            <div className="space-y-3" role="list" aria-label="Histórico de versões">
              {visibleReleases.map((release) => {
                const visibleCategories = filter === 'all' ? categories : categories.filter((category) => category.id === filter);
                const highlighted = requestedVersion === release.version;
                const isCurrent = release.version === feed.currentVersion;
                return (
                  <Card
                    key={release.version}
                    id={`release-${release.version}`}
                    className={cn(
                      "relative",
                      highlighted && "ring-2 ring-orange-500 ring-offset-2 ring-offset-background",
                      isCurrent && "ring-1 ring-orange-200"
                    )}
                    data-release-version={release.version}
                    tabIndex={-1}
                    role="listitem"
                  >
                    <CardContent className="p-4 space-y-3">
                      <div className="flex items-start gap-3">
                        <div
                          className={cn(
                            "relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-4 z-10",
                            isCurrent
                              ? "text-orange-600 bg-orange-100 border-white shadow-[0_0_0_1px_rgb(255,170,0)]"
                              : "text-muted-foreground bg-muted border-background shadow-[0_0_0_1px_rgb(156,163,175)]"
                          )}
                          aria-hidden="true"
                        >
                          <Icon name={isCurrent ? 'spark' : 'flag'} size={14} />
                        </div>
                        <div className="flex-1 min-w-0 pt-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center flex-wrap gap-2">
                              <CardTitle className="text-base font-bold">Versão {release.version}</CardTitle>
                              {isCurrent && (
                                <Badge variant="secondary" className="text-[8px] font-medium">
                                  Em uso
                                </Badge>
                              )}
                            </div>
                            <time className="text-xs text-muted-foreground shrink-0" dateTime={release.releasedAt}>
                              {formatReleaseDate(release.releasedAt)}
                            </time>
                          </div>
                          <p className="text-sm text-muted-foreground mt-1 max-w-[68ch]">{release.summary}</p>
                        </div>
                      </div>

                      <Separator />

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {visibleCategories.map((category) => {
                          const items = release.items.filter((item) => item.category === category.id);
                          if (!items.length) return null;
                          return (
                            <div key={category.id} className="space-y-2">
                              <div className="flex items-center justify-between">
                                <h4 className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                                  <Icon name={category.icon} size={15} className={cn(
                                    category.id === 'feature' && 'text-orange-600',
                                    category.id === 'improvement' && 'text-blue-600',
                                    category.id === 'fix' && 'text-green-600',
                                    category.id === 'security' && 'text-yellow-600'
                                  )} />
                                  {category.label}
                                </h4>
                                <span className="text-xs text-muted-foreground bg-muted px-2 py-0.5 rounded-full">
                                  {items.length}
                                </span>
                              </div>
                              <ul className="space-y-2 pl-4 border-l border-muted/50">
                                {items.map((item, index) => (
                                  <li key={`${item.title}-${index}`} className="relative">
                                    <strong className="block text-sm text-foreground leading-snug">{item.title}</strong>
                                    <p className="text-sm text-muted-foreground mt-0.5 leading-relaxed">{item.description}</p>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          );
                        })}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}