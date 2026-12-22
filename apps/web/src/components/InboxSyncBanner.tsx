import { useEffect, useState } from 'react';
import { Icon } from './Icon';
import type { InboxSyncStateDto } from '@avantcrm/contracts';

function formatCount(value: number): string {
  return value.toLocaleString('pt-BR');
}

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
      <div className="inbox-sync-banner inbox-sync-banner-error" role="status">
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
      <div className="inbox-sync-banner" role="status" aria-live="polite">
        <span className="button-spinner dark" aria-hidden="true" />
        <span className="inbox-sync-banner-text">
          <strong>Sincronizando suas conversas…</strong>
          {progress !== null ? ` ${progress}%` : ''}
          {sync.messagesCount !== undefined && sync.messagesCount > 0
            ? ` · ${formatCount(sync.messagesCount)} mensagens carregadas`
            : ''}
          {connectionName ? ` · conexão ${connectionName}` : ''}
          {listVisible && (
            <span className="inbox-sync-banner-hint">Você já pode usar as conversas abaixo — as mais antigas chegam nesta lista automaticamente.</span>
          )}
        </span>
        {progress !== null && (
          <span
            className="inbox-sync-progress"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
            aria-label="Progresso da sincronização"
          >
            <span className="inbox-sync-progress-fill" style={{ transform: `scaleX(${progress / 100})` }} />

          </span>
        )}
      </div>
    );
  }

  return (
    <div className="inbox-sync-banner inbox-sync-banner-done" role="status">
      <Icon name="check-check" size={14} />
      <span>
        <strong>Histórico sincronizado.</strong>
        {sync.messagesCount !== undefined && sync.messagesCount > 0
          ? ` ${formatCount(sync.messagesCount)} mensagens carregadas${where}.`
          : ' Todas as conversas estão atualizadas.'}
      </span>
      <button type="button" className="button-quiet inbox-sync-dismiss" onClick={() => setDismissed(true)} aria-label="Dispensar aviso de sincronização">
        Entendi
      </button>
    </div>
  );
}
