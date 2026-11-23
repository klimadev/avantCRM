import { useCallback, useEffect, useState } from 'react';
import type { AuditLogDto } from '@avantcrm/contracts';
import { Icon } from '../Icon';
import { EmptyState, ErrorState, LoadingSkeleton } from '../Ui';
import { apiRequest, errorMessage } from '../../lib/api';
import { formatDate, formatNumber } from '../../lib/format';

const pageSize = 12;

export function AuditTab() {
  const [logs, setLogs] = useState<AuditLogDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [page, setPage] = useState(1);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<AuditLogDto[]>('/api/platform/audit', { signal: controller.signal })
      .then((items) => { setLogs(items); setError(null); setPage(1); })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === 'AbortError') return;
        setError(errorMessage(reason));
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [attempt]);

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    setAttempt((value) => value + 1);
  }, []);

  if (loading && logs.length === 0) return <LoadingSkeleton variant="table" />;
  if (error && logs.length === 0) return <ErrorState message={error} onRetry={reload} />;

  const totalPages = Math.max(1, Math.ceil(logs.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const visibleLogs = logs.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  return (
    <div className="platform-stack">
      <section className="platform-card platform-table-card" aria-labelledby="platform-audit-title">
        <header className="platform-card-header"><div><h2 id="platform-audit-title">Auditoria global imutável</h2><p>Eventos administrativos registrados em todos os workspaces</p></div><button className="button button-secondary button-compact" type="button" onClick={reload} disabled={loading}><Icon name="refresh" size={14} />{loading ? 'Atualizando…' : 'Atualizar'}</button></header>
        {error && <div className="inline-error" role="alert">{error}</div>}
        {logs.length === 0 ? <EmptyState title="Nenhum evento de auditoria" description="As ações administrativas da plataforma aparecerão aqui." /> : (
          <>
            <div className="platform-table-wrap"><table className="platform-table platform-audit-table"><thead><tr><th>Data</th><th>Ator</th><th>Ação</th><th>Detalhe</th><th>Empresa</th></tr></thead><tbody>{visibleLogs.map((log) => (
              <tr key={log.id}><td className="platform-audit-date">{formatDate(log.at)}</td><td className="platform-primary-cell">{log.actorName}</td><td><code className="platform-action-code">{log.action}</code></td><td>{log.detail}</td><td>{log.tenantName ?? 'Plataforma'}</td></tr>
            ))}</tbody></table></div>
            <footer className="platform-pagination"><span>{formatNumber(logs.length)} eventos · Página {currentPage} de {totalPages}</span><div><button className="button button-secondary button-compact" type="button" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={currentPage === 1}>Anterior</button><button className="button button-secondary button-compact" type="button" onClick={() => setPage((value) => Math.min(totalPages, value + 1))} disabled={currentPage === totalPages}>Próxima</button></div></footer>
          </>
        )}
      </section>
    </div>
  );
}
