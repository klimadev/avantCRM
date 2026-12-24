import { useCallback, useEffect, useState } from 'react';
import type { AuditLogDto, PlatformAuditPageDto } from '@avantcrm/contracts';
import { Icon } from '../Icon';
import { EmptyState, ErrorState, LoadingSkeleton } from '../Ui';
import { DataTable, type DataTableColumn } from '../DataTable';
import { apiRequest, errorMessage } from '../../lib/api';
import { formatDate, formatNumber } from '../../lib/format';
import { Button } from '@/components/ui/button';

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

  const auditColumns: DataTableColumn<AuditLogDto>[] = [
    { key: 'at', header: 'Data', align: 'center', render: (_, log) => <span className="text-xs text-muted-foreground">{formatDate(log.at)}</span> },
    { key: 'actorName', header: 'Ator', render: (_, log) => <span className="font-medium text-ink-900">{log.actorName}</span> },
    { key: 'action', header: 'Ação', render: (_, log) => <code className="text-xs font-mono text-muted-foreground">{log.action}</code> },
    { key: 'detail', header: 'Detalhe', render: (_, log) => log.detail },
    { key: 'tenantName', header: 'Empresa', render: (_, log) => log.tenantName ?? 'Plataforma' },
  ];

  return (
    <div className="space-y-4">
      <section className="border border-border rounded-xl bg-card p-4" aria-labelledby="platform-audit-title">
        <header className="flex items-center justify-between mb-3 pb-2 border-b border-border">
          <div>
            <h2 id="platform-audit-title" className="text-lg font-semibold text-ink-950">Auditoria global imutável</h2>
            <p className="text-sm text-muted-foreground">Eventos administrativos registrados em todos os workspaces</p>
          </div>
          <Button variant="outline" size="sm" type="button" onClick={reload} disabled={loading}><Icon name="refresh" size={14} />{loading ? 'Atualizando…' : 'Atualizar'}</Button>
        </header>
        {error && <div className="text-xs text-destructive mb-2 border border-destructive/20 bg-destructive/5 px-2 py-1 rounded-md" role="alert">{error}</div>}
        {!audit || audit.items.length === 0 ? <EmptyState title="Nenhum evento de auditoria" description="As ações administrativas da plataforma aparecerão aqui." action={<Button variant="outline" type="button" onClick={reload}>Recarregar</Button>} /> : (
          <>
            <DataTable<AuditLogDto>
              columns={auditColumns}
              rows={audit.items}
              getRowId={(log) => log.id}
              caption="Eventos de auditoria administrativa em todos os workspaces"
              ariaLabel="Auditoria global"
              variant="compact"
              density="compact"
              stickyHeader
              page={audit.page}
              pageSize={audit.pageSize}
              totalPages={totalPages}
              totalRows={audit.total}
            />
            <footer className="flex items-center justify-between mt-4 pt-4 border-t border-border">
              <span className="text-sm text-muted-foreground">{formatNumber(audit.total)} eventos · Página {currentPage} de {totalPages}</span>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" type="button" onClick={() => goToPage(currentPage - 1)} disabled={loading || currentPage === 1}>Anterior</Button>
                <Button variant="outline" size="sm" type="button" onClick={() => goToPage(currentPage + 1)} disabled={loading || currentPage === totalPages}>Próxima</Button>
              </div>
            </footer>
          </>
        )}
      </section>
    </div>
  );
}
