import { useCallback, useEffect, useRef, useState } from 'react';
import { NovaConexaoSheet } from '../components/NovaConexaoSheet';
import { EditarConexaoSheet } from '../components/EditarConexaoSheet';
import { ParearConexaoSheet } from '../components/ParearConexaoSheet';
import { DataTable, DataTableColumn, DataTableRowAction } from '../components/DataTable/DataTable';
import { Icon } from '../components/Icon';
import { Sheet } from '../components/Sheet';
import { AiAgentConnectionPin } from '../components/ai/AiAgentConnectionPin';
import { fetchEquipeAgents, fetchAiAgents } from '../components/ai/aiApi';
import { apiRequest, errorMessage } from '../lib/api';
import { formatPhone } from '../lib/format';
import { useAuth } from '../auth/auth-context';
import type { AiAgentDto, ChannelConnectionDto, UserDto } from '@avantcrm/contracts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

function getStatusBadge(status: ChannelConnectionDto['status']) {
  switch (status) {
    case 'connected':
      return <Badge variant="success">Conectado</Badge>;
    case 'disconnected':
      return <Badge variant="secondary">Desconectado</Badge>;
    case 'error':
      return <Badge variant="destructive">Erro</Badge>;
    case 'connecting':
      return <Badge variant="outline">Aguardando QR</Badge>;
    default:
      return <Badge variant="secondary">Desconhecido</Badge>;
  }
}

function getOwnerLabel(user: UserDto | null, connection: ChannelConnectionDto): string {
  if (user && connection.ownerId === user.id) return 'Você';
  return 'Membro do time';
}

export function ConexoesPage() {
  const { user } = useAuth();
  const [connections, setConnections] = useState<ChannelConnectionDto[]>([]);
  const [aiAgents, setAiAgents] = useState<AiAgentDto[]>([]);
  useEffect(() => {
    let cancelled = false;
    const load = user?.role.permissions.includes('ia.manage') ? fetchAiAgents() : fetchEquipeAgents();
    load.then((list) => { if (!cancelled) setAiAgents(list.filter((a) => a.enabled)); }).catch(() => { if (!cancelled) setAiAgents([]); });
    return () => { cancelled = true; };
  }, [user]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [novaConexaoOpen, setNovaConexaoOpen] = useState(false);
  const [editarConexaoOpen, setEditarConexaoOpen] = useState(false);
  const [editingConnection, setEditingConnection] = useState<ChannelConnectionDto | null>(null);
  const [parearConnection, setParearConnection] = useState<ChannelConnectionDto | null>(null);
  const [undones, setUndones] = useState<ChannelConnectionDto[]>([]);
  const [removerOpen, setRemoverOpen] = useState(false);
  const [removerTarget, setRemoverTarget] = useState<ChannelConnectionDto | null>(null);
  const [restoredNames, setRestoredNames] = useState<{ id: string; name: string }[]>([]);
  const [connectedNames, setConnectedNames] = useState<{ id: string; name: string; phone: string | null }[]>([]);
  const [restoreErrors, setRestoreErrors] = useState<{ id: string; name: string; message: string }[]>([]);
  const [restoringIds, setRestoringIds] = useState<string[]>([]);
  const undoTimers = useRef(new Map<string, number>());
  const restoredTimers = useRef<number[]>([]);
  const connectedTimers = useRef<number[]>([]);

  useEffect(() => () => {
    undoTimers.current.forEach((timer) => window.clearTimeout(timer));
    restoredTimers.current.forEach((timer) => window.clearTimeout(timer));
    connectedTimers.current.forEach((timer) => window.clearTimeout(timer));
  }, []);

  const clearUndoTimer = (id: string) => {
    const timer = undoTimers.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      undoTimers.current.delete(id);
    }
  };

  const scheduleUndoExpiry = (connection: ChannelConnectionDto) => {
    clearUndoTimer(connection.id);
    const timer = window.setTimeout(() => {
      undoTimers.current.delete(connection.id);
      setUndones((prev) => prev.filter((c) => c.id !== connection.id));
      setRestoreErrors((prev) => prev.filter((item) => item.id !== connection.id));
    }, 10000);
    undoTimers.current.set(connection.id, timer);
  };

  const fetchConnections = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<ChannelConnectionDto[]>('/api/conexoes');
      setConnections(data);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchConnections();
  }, [fetchConnections]);

  const handleCreateConnection = async (newConnection: ChannelConnectionDto) => {
    setConnections((prev) => (prev.some((c) => c.id === newConnection.id) ? prev : [newConnection, ...prev]));
  };

  const handleConnectedConnection = async (connectedConnection: ChannelConnectionDto) => {
    setConnections((prev) => prev.map((c) => (c.id === connectedConnection.id ? connectedConnection : c)));
    setError(null);
    const banner = { id: connectedConnection.id, name: connectedConnection.name, phone: connectedConnection.phone ?? null };
    setConnectedNames((prev) => [...prev.filter((b) => b.id !== banner.id), banner]);
    const timer = window.setTimeout(() => {
      setConnectedNames((prev) => prev.filter((b) => b.id !== banner.id));
    }, 8_000);
    connectedTimers.current.push(timer);
  };

  const handleUpdateConnection = async (updatedConnection: ChannelConnectionDto) => {
    setConnections((prev) => prev.map((c) => (c.id === updatedConnection.id ? updatedConnection : c)));
  };

  const handleDeleteConnection = async (connection: ChannelConnectionDto) => {
    try {
      await apiRequest(`/api/conexoes/${connection.id}`, { method: 'DELETE' });
      setConnections((prev) => prev.filter((c) => c.id !== connection.id));
      setUndones((prev) => [...prev, connection]);
      scheduleUndoExpiry(connection);
    } catch (error) {
      setError(errorMessage(error));
    }
  };

  // CONEX-162/171: undo restaura o objeto completo (mesmo id/campos) via
  // POST /api/conexoes/:id/restore. Falha mantém o undo com banner próprio
  // nomeando a conexão e ação que re-tenta o RESTORE (sem perder o undo).
  const handleUndoDelete = async (connection: ChannelConnectionDto) => {
    if (restoringIds.includes(connection.id)) return;
    setRestoringIds((prev) => [...prev, connection.id]);
    try {
      const restored = await apiRequest<ChannelConnectionDto>(`/api/conexoes/${encodeURIComponent(connection.id)}/restore`, {
        method: 'POST',
      });
      clearUndoTimer(connection.id);
      setConnections((prev) =>
        prev.some((c) => c.id === restored.id)
          ? prev.map((c) => (c.id === restored.id ? restored : c))
          : [restored, ...prev]
      );
      setUndones((prev) => prev.filter((c) => c.id !== connection.id));
      setRestoreErrors((prev) => prev.filter((item) => item.id !== connection.id));
      setRestoredNames((prev) => [...prev, { id: restored.id, name: restored.name }]);
      const timer = window.setTimeout(() => {
        setRestoredNames((prev) => prev.filter((item) => item.id !== restored.id));
      }, 5000);
      restoredTimers.current.push(timer);
    } catch (error) {
      setRestoreErrors((prev) => [
        ...prev.filter((item) => item.id !== connection.id),
        { id: connection.id, name: connection.name, message: errorMessage(error) },
      ]);
      // Nova janela de undo: a tentativa de retry não perde o desfazer.
      scheduleUndoExpiry(connection);
    } finally {
      setRestoringIds((prev) => prev.filter((id) => id !== connection.id));
    }
  };

  const handleSyncPhone = async (connection: ChannelConnectionDto) => {
    try {
      const response = await apiRequest<{ phone: string; status: string }>(`/api/conexoes/${connection.id}/sincronizar-telefone`, {
        method: 'POST',
      });
      if (!response.phone) {
        setError('Não foi possível obter o número do WhatsApp. Verifique se a instância está conectada e sincronize novamente.');
        return;
      }
      setError(null);
      setConnections((prev) =>
        prev.map((c) => (c.id === connection.id ? { ...c, phone: response.phone, status: response.status as ChannelConnectionDto['status'] } : c))
      );
    } catch (error) {
      setError(errorMessage(error));
    }
  };

  const columns: DataTableColumn<ChannelConnectionDto>[] = [
    {
      key: 'name',
      header: 'Nome',
      render: (_, connection) => (
        <div>
          <div className="font-medium" title={connection.name}>{connection.name}</div>
          <div className="text-xs text-muted-foreground">Dono: {getOwnerLabel(user, connection)}</div>
        </div>
      ),
    },
    {
      key: 'provider',
      header: 'Provedor',
      render: (_, connection) => (
        <span className="text-muted-foreground">{connection.provider === 'instagram' ? 'Instagram' : 'Baileygate'}</span>
      ),
    },
    {
      key: 'instance',
      header: 'Instância',
      render: (_, connection) => (
        <code className="font-mono tabular-nums text-muted-foreground" title={connection.instance}>{connection.instance}</code>
      ),
    },
    {
      key: 'phone',
      header: 'Telefone',
      render: (_, connection) => (
        <span className="font-mono tabular-nums text-muted-foreground">{formatPhone(connection.phone)}</span>
      ),
    },
    {
      key: 'aiAgent',
      header: 'Agente IA padrão',
      render: (_, connection) => (
        <AiAgentConnectionPin
          connection={connection}
          agents={aiAgents}
          onPinned={(updated) => setConnections((prev) => prev.map((c) => (c.id === updated.id ? updated : c)))}
        />
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (_, connection) => (
        <div className="flex items-center gap-2">
          {getStatusBadge(connection.status)}
          {connection.status !== 'connected' && (
            <Button
              variant="default"
              size="sm"
              onClick={() => setParearConnection(connection)}
              aria-label={`Parear WhatsApp de ${connection.name}`}
            >
              <Icon name="phone" size={13} aria-hidden="true" />
              Parear
            </Button>
          )}
        </div>
      ),
    },
  ];

  const rowActions: DataTableRowAction<ChannelConnectionDto>[] = [
    {
      key: 'edit',
      label: 'Editar conexão',
      icon: 'edit',
      onClick: (connection) => {
        setEditingConnection(connection);
        setEditarConexaoOpen(true);
      },
    },
    {
      key: 'sync',
      label: 'Sincronizar número do WhatsApp',
      icon: 'refresh',
      onClick: (connection) => handleSyncPhone(connection),
    },
    {
      key: 'delete',
      label: 'Remover conexão',
      icon: 'trash',
      variant: 'danger',
      onClick: (connection) => {
        setRemoverTarget(connection);
        setRemoverOpen(true);
      },
    },
  ];

  return (
    <section aria-label="Conexões WhatsApp" className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <Button onClick={() => setNovaConexaoOpen(true)} data-testid="nova-conexao-button">
          <Icon name="plus" size={16} className="mr-2" />
          Nova conexão
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Conexões WhatsApp</CardTitle>
        </CardHeader>
        <CardContent className="pt-0 space-y-4">
          {error && (
            <div className="flex items-start gap-3 p-4 rounded-lg border border-destructive/20 bg-destructive/5" role="alert">
              <Icon name="warning" size={16} className="text-destructive shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="font-medium text-destructive">Erro ao carregar conexões</p>
                <p className="text-sm text-muted-foreground">{error}</p>
              </div>
              <Button variant="ghost" size="sm" onClick={fetchConnections}>
                Tentar novamente
              </Button>
            </div>
          )}

          {connectedNames.map((item) => (
            <div key={item.id} className="flex items-start gap-3 p-4 rounded-lg border border-green-200 bg-green-50" role="status">
              <Icon name="check-check" size={16} className="text-green-600 shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="font-medium text-green-800">
                  WhatsApp conectado{item.phone ? ` — ${formatPhone(item.phone)}` : ''}.
                </p>
                <p className="text-sm text-green-700">{item.name} já pode atender.</p>
              </div>
            </div>
          ))}

          {undones.map((connection) => {
            const restoreError = restoreErrors.find((item) => item.id === connection.id);
            const restoring = restoringIds.includes(connection.id);
            if (restoreError) {
              return (
                <div key={connection.id} className="flex items-start gap-3 p-4 rounded-lg border border-destructive/20 bg-destructive/5" role="alert">
                  <Icon name="warning" size={16} className="text-destructive shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <p className="font-medium text-destructive">Não foi possível desfazer a remoção de {connection.name}.</p>
                    <p className="text-sm text-muted-foreground">{restoreError.message}</p>
                  </div>
                  <Button variant="secondary" size="sm" onClick={() => handleUndoDelete(connection)} disabled={restoring}>
                    {restoring ? 'Desfazendo…' : 'Tentar novamente'}
                  </Button>
                </div>
              );
            }
            return (
              <div key={connection.id} className="flex items-start gap-3 p-4 rounded-lg border border-orange-200 bg-orange-50" role="alert">
                <Icon name="check-check" size={16} className="text-orange-600 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="font-medium text-orange-800">Conexão {connection.name} removida.</p>
                </div>
                <Button variant="secondary" size="sm" onClick={() => handleUndoDelete(connection)} disabled={restoring}>
                  {restoring ? 'Desfazendo…' : 'Desfazer'}
                </Button>
              </div>
            );
          })}

          {restoredNames.map((item) => (
            <div key={item.id} className="flex items-start gap-3 p-4 rounded-lg border border-green-200 bg-green-50" role="status">
              <Icon name="check-check" size={16} className="text-green-600 shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="font-medium text-green-800">Conexão {item.name} restaurada.</p>
              </div>
            </div>
          ))}

          {loading && connections.length === 0 ? (
            <div className="space-y-3" role="status" aria-label="Carregando conexões">
              <div className="h-12 animate-pulse bg-muted rounded-lg" />
              <div className="h-12 animate-pulse bg-muted rounded-lg w-3/4" />
              <div className="h-12 animate-pulse bg-muted rounded-lg w-1/2" />
            </div>
          ) : connections.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-4">
                <Icon name="chat" size={24} className="text-muted-foreground" />
              </div>
              <p className="font-medium text-lg">Nenhuma conexão ainda</p>
              <p className="text-muted-foreground">Crie uma conexão para começar a enviar e receber mensagens pelo WhatsApp.</p>
              <Button variant="secondary" size="sm" className="mt-4" onClick={() => setNovaConexaoOpen(true)}>
                Criar conexão
              </Button>
            </div>
          ) : (
            <DataTable
              columns={columns}
              rows={connections}
              getRowId={(c) => c.id}
              rowActions={rowActions}
              onRowAction={(key, row) => {
                const action = rowActions.find((a) => a.key === key);
                if (action && action.onClick) action.onClick(row);
              }}
              ariaLabel="Lista de conexões WhatsApp"
              emptyState={null}
              loading={loading}
            />
          )}
        </CardContent>
      </Card>

      <NovaConexaoSheet
        open={novaConexaoOpen}
        onClose={() => setNovaConexaoOpen(false)}
        onSuccess={handleCreateConnection}
        onConnected={handleConnectedConnection}
        triggerId="nova-conexao-button"
      />

      <ParearConexaoSheet
        open={parearConnection !== null}
        onClose={() => setParearConnection(null)}
        connection={parearConnection}
        origin="lista"
        onConnected={handleConnectedConnection}
      />

      <EditarConexaoSheet
        open={editarConexaoOpen}
        onClose={() => {
          setEditarConexaoOpen(false);
          setEditingConnection(null);
        }}
        connection={editingConnection}
        onSuccess={handleUpdateConnection}
      />

      <Sheet
        open={removerOpen}
        onClose={() => {
          setRemoverOpen(false);
          setRemoverTarget(null);
        }}
        title="Remover conexão"
        width="sm"
        testId="remover-conexao-sheet"
        footer={
          <>
            <Button variant="secondary" onClick={() => { setRemoverOpen(false); setRemoverTarget(null); }}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={async () => { if (!removerTarget) return; await handleDeleteConnection(removerTarget); setRemoverOpen(false); setRemoverTarget(null); }}>
              Remover conexão
            </Button>
          </>
        }
      >
        {removerTarget && (
          <p className="text-sm">
            <strong>{removerTarget.name}</strong> será excluída; conversas vinculadas param de sincronizar.
          </p>
        )}
      </Sheet>
    </section>
  );
}
