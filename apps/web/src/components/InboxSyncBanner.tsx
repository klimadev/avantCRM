import { Icon } from './Icon';
import type { InboxSyncStateDto } from '@avantcrm/contracts';

function formatCount(value: number): string {
  return value.toLocaleString('pt-BR');
}

interface InboxSyncBannerProps {
  sync: InboxSyncStateDto | null;
  /** Nome amigável da conexão em sincronização, quando aplicável. */
  connectionName?: string | undefined;
}

/**
 * Feedback honesto de sincronização do histórico: enquanto o gate ingere o
 * histórico, a caixa mostra progresso real (nunca um spinner mudo); ao
 * concluir, confirma em uma linha discreta. Sem sync conhecido, não renderiza.
 */
export function InboxSyncBanner({ sync, connectionName }: InboxSyncBannerProps) {
  if (!sync || sync.state === 'initial') return null;

  if (sync.state === 'error') {
    return (
      <div className="inbox-sync-banner inbox-sync-banner-error" role="status">
        <Icon name="warning" size={14} />
        <span>
          <strong>Não conseguimos terminar de sincronizar o histórico</strong>
          {connectionName ? ` da conexão ${connectionName}` : ''}. As conversas já recebidas continuam disponíveis — tente abrir a caixa de entrada de novo em instantes.
        </span>
      </div>
    );
  }

  if (sync.state === 'syncing') {
    const progress = sync.progress !== undefined && sync.progress > 0 ? Math.min(100, Math.round(sync.progress)) : null;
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
          <span className="inbox-sync-banner-hint">Você já pode usar as conversas abaixo — as mais antigas chegam nesta lista automaticamente.</span>
        </span>
        {progress !== null && (
          <span className="inbox-sync-progress" aria-hidden="true">
            <span className="inbox-sync-progress-fill" style={{ width: `${progress}%` }} />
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
          ? ` ${formatCount(sync.messagesCount)} mensagens carregadas${connectionName ? ` da conexão ${connectionName}` : ''}.`
          : ' Todas as conversas estão atualizadas.'}
      </span>
    </div>
  );
}
