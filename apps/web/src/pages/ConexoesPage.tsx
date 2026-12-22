import { useCallback, useEffect, useRef, useState } from 'react';
import { NovaConexaoSheet } from '../components/NovaConexaoSheet';
import { EditarConexaoSheet } from '../components/EditarConexaoSheet';
import { ParearConexaoSheet } from '../components/ParearConexaoSheet';
import { DataTable, DataTableColumn, DataTableRowAction } from '../components/DataTable/DataTable';
import { Icon } from '../components/Icon';
import { Sheet } from '../components/Sheet';
import { AiAgentConnectionPin } from '../components/ai/AiAgentConnectionPin';
import { fetchEquipeAgents, fetchAiAgents } from '../components/ai/aiApi';
import '../styles/conexoes.css';
import { apiRequest, errorMessage } from '../lib/api';
import { formatPhone } from '../lib/format';
import { useAuth } from '../auth/auth-context';
import type { AiAgentDto, ChannelConnectionDto, UserDto } from '@avantcrm/contracts';

function getStatusClass(status: ChannelConnectionDto['status']): string {
  switch (status) {
    case 'connected':
      return 'conex-status connected';
    case 'disconnected':
      return 'conex-status disconnected';
    case 'error':
      return 'conex-status error';
    case 'connecting':
      return 'conex-status connecting';
    default:
      return 'conex-status disconnected';
  }
}

function getStatusLabel(status: ChannelConnectionDto['status']): string {
  switch (status) {
    case 'connected':
      return 'Conectado';
    case 'disconnected':
      return 'Desconectado';
    case 'error':
      return 'Erro';
    case 'connecting':
      return 'Aguardando QR';
    default:
      return 'Desconhecido';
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
          <div className="conexoes-cell-name" title={connection.name}>{connection.name}</div>
          <div className="conexoes-cell-owner">Dono: {getOwnerLabel(user, connection)}</div>
        </div>
      ),
    },
    {
      key: 'provider',
      header: 'Provedor',
      render: (_, connection) => (
        <span className="conexoes-muted">{connection.provider === 'instagram' ? 'Instagram' : 'Baileygate'}</span>
      ),
    },
    {
      key: 'instance',
      header: 'Instância',
      render: (_, connection) => (
        <code className="font-data tabular-nums conexoes-muted" title={connection.instance}>{connection.instance}</code>
      ),
    },
    /* Coluna 'Tipo' removida (limpeza 12/12): a página inteira é WhatsApp — valor
       constante em todas as linhas não decide nada. */
    {
      key: 'phone',
      header: 'Telefone',
      render: (_, connection) => (
        <span className="font-data tabular-nums conexoes-muted">{formatPhone(connection.phone)}</span>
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
        <span className="conex-status-cell">
          <span className={getStatusClass(connection.status)}>
            <span className="conex-dot" aria-hidden="true" />
            {getStatusLabel(connection.status)}
          </span>
          {connection.status !== 'connected' && (
            <button
              type="button"
              className="button button-primary button-compact conex-parear-button"
              onClick={() => setParearConnection(connection)}
              aria-label={`Parear WhatsApp de ${connection.name}`}
            >
              <Icon name="phone" size={13} aria-hidden="true" />
              Parear
            </button>
          )}
        </span>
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
    <section className="conexoes-page" aria-label="Conexões WhatsApp">
      <div className="page-toolbar">
        <div>
          {/* Intenção: nomear a tela; o subtítulo-topbar ("Gerencie suas conexões…")
              já diz a função — repetir aqui era ruído (cortado na limpeza 12/12). */}
          <h2 className="conexoes-title">Conexões WhatsApp</h2>
        </div>
        <button
          type="button"
          id="nova-conexao-button"
          className="button button-primary"
          onClick={() => setNovaConexaoOpen(true)}
          data-testid="nova-conexao-button"
        >
          <Icon name="plus" size={16} />
          Nova conexão
        </button>
      </div>

      <div className="conexoes-panel">
        {error && (
          <div className="inline-error" role="alert">
            <Icon name="warning" size={14} />
            <div>
              <strong>Erro ao carregar conexões</strong>
              <span>{error}</span>
            </div>
            <button className="button-quiet" type="button" onClick={fetchConnections}>
              Tentar novamente
            </button>
          </div>
        )}

        {connectedNames.map((item) => (
          <div key={item.id} className="conexoes-undo conexoes-banner-success" role="status">
            <Icon name="check-check" size={14} aria-hidden="true" />
            <div>
              <strong>WhatsApp conectado{item.phone ? ` — ${formatPhone(item.phone)}` : ''}.</strong>{' '}
              <span>{item.name} já pode atender.</span>
            </div>
          </div>
        ))}
        {undones.map((connection) => {
          const restoreError = restoreErrors.find((item) => item.id === connection.id);
          const restoring = restoringIds.includes(connection.id);
          if (restoreError) {
            return (
              <div key={connection.id} className="conexoes-undo conexoes-undo-error" role="alert">
                <Icon name="warning" size={14} />
                <div>
                  <strong>Não foi possível desfazer a remoção de {connection.name}.</strong>{' '}
                  <span>{restoreError.message}</span>
                </div>
                <button className="button button-secondary button-compact" type="button" onClick={() => handleUndoDelete(connection)} disabled={restoring}>
                  {restoring ? 'Desfazendo…' : 'Tentar novamente'}
                </button>
              </div>
            );
          }
          return (
            <div key={connection.id} className="conexoes-undo" role="alert">
              <Icon name="check-check" size={14} />
              <div>
                <strong>Conexão {connection.name} removida.</strong>
              </div>
              <button className="button button-secondary button-compact" type="button" onClick={() => handleUndoDelete(connection)} disabled={restoring}>
                {restoring ? 'Desfazendo…' : 'Desfazer'}
              </button>
            </div>
          );
        })}
        {restoredNames.map((item) => (
          <div key={item.id} className="conexoes-undo" role="alert">
            <Icon name="check-check" size={14} />
            <div>
              <strong>Conexão {item.name} restaurada.</strong>
            </div>
          </div>
        ))}

        {loading && connections.length === 0 ? (
          <div className="state-panel">
            <span className="sr-only" role="status">Carregando conexões…</span>
            <div className="skeleton-layout conexoes-skeleton" aria-hidden="true">
              <div className="shimmer w-full" />
              <div className="shimmer w-3/4" />
              <div className="shimmer w-1/2" />
            </div>
          </div>
        ) : connections.length === 0 ? (
          <div className="inbox-empty state-panel empty-state">
            <span className="state-icon"><Icon name="chat" size={20} /></span>
            <strong>Nenhuma conexão ainda</strong>
            <p>Crie uma conexão para começar a enviar e receber mensagens pelo WhatsApp.</p>
            <button id="empty-create-button" className="button button-secondary button-compact" type="button" onClick={() => setNovaConexaoOpen(true)}>
              Criar conexão
            </button>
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
      </div>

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
            <button
              type="button"
              className="button button-secondary"
              onClick={() => {
                setRemoverOpen(false);
                setRemoverTarget(null);
              }}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="button conexoes-danger"
              onClick={async () => {
                if (!removerTarget) return;
                await handleDeleteConnection(removerTarget);
                setRemoverOpen(false);
                setRemoverTarget(null);
              }}
            >
              Remover conexão
            </button>
          </>
        }
      >
        {removerTarget && (
          <p>
            <strong>{removerTarget.name}</strong> será excluída; conversas vinculadas param de sincronizar.
          </p>
        )}
      </Sheet>
    </section>
  );
}
