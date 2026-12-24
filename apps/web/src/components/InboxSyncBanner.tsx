import { useEffect, useState } from 'react';
import { Icon } from './Icon';
import type { InboxSyncStateDto } from '@avantcrm/contracts';

function formatCount(value: number): string {
  return value.toLocaleString('pt-BR');
}

const BANNER =
  'flex items-start gap-2 rounded-lg border border-border bg-subtle px-3 py-2 text-sm text-ink-900';

interface InboxSyncBannerProps {
  sync: InboxSyncStateDto | null;
  /** Nome amigável da conexão em sincronização, quando aplicável. */
  connectionName?: string | undefined;
  /** A lista de conversas está visível (desktop ou mobile sem conversa aberta)? O hint "abaixo" só faz sentido nela. */
  listVisible?: boolean | undefined;
}

/**
 * Feedback honesto de sincronização do histórico: enquanto o gate ingere o
 * histórico, a caixa mostra progresso real (nunca um spinner mudo); ao atingir
 * 100% vira confirmação de uma linha que se dispensa sozinha em 6s. Sem sync
 * conhecido, não renderiza. O hint "abaixo" só aparece onde a lista está visível.
 */
export function InboxSyncBanner({ sync, connectionName, listVisible = true }: InboxSyncBannerProps) {
  const [dismissed, setDismissed] = useState(false);
  const syncKey = sync ? `${sync.state}:${sync.progress ?? ''}:${sync.messagesCount ?? ''}` : '';

  // Re-apresenta o banner apenas quando o estado da sincronização muda
  // (ex: syncing → synced / error). progress e messagesCount mudam a cada
  // tick do polling e não devem reabrir um banner já dispensado.
  useEffect(() => {
    setDismissed(false);
  }, [sync?.state]);

  const progress =
    sync?.progress !== undefined && sync.progress > 0 ? Math.min(100, Math.round(sync.progress)) : null;
  const done = sync?.state === 'synced' || progress === 100;

  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(() => setDismissed(true), 6000);
    return () => clearTimeout(timer);
  }, [done, syncKey]);

  if (!sync || sync.state === 'initial' || dismissed) return null;

  const where = connectionName ? ` da conexão ${connectionName}` : '';

  if (sync.state === 'error' && !done) {
    return (
      <div className={BANNER} role="status">
        <Icon name="warning" size={14} />
        <span>
          <strong>Não conseguimos terminar de sincronizar o histórico</strong>
          {where}. As conversas já recebidas continuam disponíveis — tente abrir a caixa de entrada de novo em instantes.
        </span>
      </div>
    );
  }

  if (!done) {
    return (
      <div className={BANNER} role="status" aria-live="polite">
        <span className="inline-block h-3.5 w-3.5 flex-none animate-spin rounded-full border-2 border-current border-b-transparent" aria-hidden="true" />
        <span>
          <strong>Sincronizando suas conversas…</strong>
          {progress !== null ? ` ${progress}%` : ''}
          {sync.messagesCount !== undefined && sync.messagesCount > 0
            ? ` · ${formatCount(sync.messagesCount)} mensagens carregadas`
            : ''}
          {connectionName ? ` · conexão ${connectionName}` : ''}
          {listVisible && (
            <span className="mt-0.5 block text-xs text-muted-foreground">Você já pode usar as conversas abaixo — as mais antigas chegam nesta lista automaticamente.</span>
          )}
        </span>
        {progress !== null && (
          <span
            className="relative h-1 w-20 flex-none overflow-hidden rounded-full bg-border"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
            aria-label="Progresso da sincronização"
          >
            <span className="absolute inset-0 origin-left bg-primary transition-transform duration-300" style={{ transform: `scaleX(${progress / 100})` }} />

          </span>
        )}
      </div>
    );
  }

  return (
    <div className={BANNER} role="status">
      <Icon name="check-check" size={14} />
      <span>
        <strong>Histórico sincronizado.</strong>
        {sync.messagesCount !== undefined && sync.messagesCount > 0
          ? ` ${formatCount(sync.messagesCount)} mensagens carregadas${where}.`
          : ' Todas as conversas estão atualizadas.'}
      </span>
      <button type="button" className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md border border-transparent bg-transparent text-muted-foreground hover:bg-muted hover:text-primary transition-colors" onClick={() => setDismissed(true)} aria-label="Dispensar aviso de sincronização">
        Entendi
      </button>
    </div>
  );
}
