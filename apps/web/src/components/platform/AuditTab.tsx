import { useCallback, useEffect, useState } from 'react';
import type { PlatformAuditPageDto } from '@avantcrm/contracts';
import { Icon } from '../Icon';
import { EmptyState, ErrorState, LoadingSkeleton } from '../Ui';
import { apiRequest, errorMessage } from '../../lib/api';
import { formatDate, formatNumber } from '../../lib/format';

const pageSize = 12;

export function AuditTab() {
  const [audit, setAudit] = useState<PlatformAuditPageDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [page, setPage] = useState(1);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<PlatformAuditPageDto>(`/api/platform/audit?page=${page}&pageSize=${pageSize}`, { signal: controller.signal })
      .then((result) => { setAudit(result); setError(null); })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === 'AbortError') return;
        setError(errorMessage(reason));
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [attempt, page]);

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    setPage(1);
    setAttempt((value) => value + 1);
  }, []);

  const goToPage = useCallback((nextPage: number) => {
    setLoading(true);
    setError(null);
    setPage(nextPage);
  }, []);

  if (loading && !audit) return <LoadingSkeleton variant="table" />;
  if (error && !audit) return <ErrorState message={error} onRetry={reload} />;

  const currentPage = audit?.page ?? page;
  const totalPages = Math.max(1, Math.ceil((audit?.total ?? 0) / (audit?.pageSize ?? pageSize)));

  return (
    <div className="platform-stack">
      <section className="platform-card platform-table-card" aria-labelledby="platform-audit-title">
        <header className="platform-card-header"><div><h2 id="platform-audit-title">Auditoria global imutável</h2><p>Eventos administrativos registrados em todos os workspaces</p></div><button className="button button-secondary button-compact" type="button" onClick={reload} disabled={loading}><Icon name="refresh" size={14} />{loading ? 'Atualizando…' : 'Atualizar'}</button></header>
        {error && <div className="inline-error" role="alert">{error}</div>}
        {!audit || audit.items.length === 0 ? <EmptyState title="Nenhum evento de auditoria" description="As ações administrativas da plataforma aparecerão aqui." action={<button className="button button-secondary" type="button" onClick={reload}>Recarregar</button>} /> : (
          <>
            <div className="platform-table-wrap"><table className="platform-table platform-audit-table"><thead><tr><th>Data</th><th>Ator</th><th>Ação</th><th>Detalhe</th><th>Empresa</th></tr></thead><tbody>{audit.items.map((log) => (
              <tr key={log.id}><td className="platform-audit-date">{formatDate(log.at)}</td><td className="platform-primary-cell">{log.actorName}</td><td><code className="platform-action-code">{log.action}</code></td><td>{log.detail}</td><td>{log.tenantName ?? 'Plataforma'}</td></tr>
            ))}</tbody></table></div>
            <footer className="platform-pagination"><span>{formatNumber(audit.total)} eventos · Página {currentPage} de {totalPages}</span><div><button className="button button-secondary button-compact" type="button" onClick={() => goToPage(currentPage - 1)} disabled={loading || currentPage === 1}>Anterior</button><button className="button button-secondary button-compact" type="button" onClick={() => goToPage(currentPage + 1)} disabled={loading || currentPage === totalPages}>Próxima</button></div></footer>
          </>
        )}
      </section>
    </div>
  );
}
