import { useCallback, useEffect, useState } from 'react';
import { NovaConexaoSheet } from '../components/NovaConexaoSheet';
import { EditarConexaoSheet } from '../components/EditarConexaoSheet';
import { DataTable, DataTableColumn, DataTableRowAction } from '../components/DataTable/DataTable';
import { Icon } from '../components/Icon';
import { apiRequest, errorMessage } from '../lib/api';
import { formatPhone } from '../lib/format';
import { useAuth } from '../auth/auth-context';
import type { ChannelConnectionDto, UserDto } from '@avantcrm/contracts';

function getStatusColor(status: ChannelConnectionDto['status']): string {
  switch (status) {
    case 'connected':
      return '#22C55E';
    case 'disconnected':
      return '#9CA3AF';
    case 'error':
      return '#EF4444';
    case 'connecting':
      return '#F59E0B';
    default:
      return '#9CA3AF';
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
      return 'Conectando';
    default:
      return 'Desconhecido';
  }
}

function getOwnerLabel(user: UserDto | null, connection: ChannelConnectionDto): string {
  if (!user) return connection.ownerId;
  if (connection.ownerId === user.id) return 'Você';
  return 'Membro do time';
}

export function ConexoesPage() {
  const { user } = useAuth();
  const [connections, setConnections] = useState<ChannelConnectionDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [novaConexaoOpen, setNovaConexaoOpen] = useState(false);
  const [editarConexaoOpen, setEditarConexaoOpen] = useState(false);
  const [editingConnection, setEditingConnection] = useState<ChannelConnectionDto | null>(null);
  const [undoConnection, setUndoConnection] = useState<ChannelConnectionDto | null>(null);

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
    setConnections((prev) => [newConnection, ...prev]);
  };

  const handleUpdateConnection = async (updatedConnection: ChannelConnectionDto) => {
    setConnections((prev) => prev.map((c) => (c.id === updatedConnection.id ? updatedConnection : c)));
  };

  const handleDeleteConnection = async (connection: ChannelConnectionDto) => {
    try {
      await apiRequest(`/api/conexoes/${connection.id}`, { method: 'DELETE' });
      setConnections((prev) => prev.filter((c) => c.id !== connection.id));
      setUndoConnection(connection);
      setTimeout(() => setUndoConnection(null), 5000);
    } catch (error) {
      setError(errorMessage(error));
    }
  };

  const handleUndoDelete = async () => {
    if (!undoConnection) return;
    try {
      const response = await apiRequest<ChannelConnectionDto>('/api/conexoes', {
        method: 'POST',
        body: { name: undoConnection.name, instance: undoConnection.instance },
      });
      setConnections((prev) => [response, ...prev]);
      setUndoConnection(null);
    } catch (error) {
      setError(errorMessage(error));
    }
  };

  const handleSyncPhone = async (connection: ChannelConnectionDto) => {
    try {
      const response = await apiRequest<{ phone: string; status: string }>(`/api/conexoes/${connection.id}/sincronizar-telefone`, {
        method: 'POST',
      });
      if (!response.phone) {
        setError('Não foi possível obter o número do WhatsApp. Tente novamente em instantes.');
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
          <div className="font-semibold" style={{ color: 'var(--ink-950)' }}>{connection.name}</div>
          <div className="text-xs" style={{ color: 'var(--ink-500)' }}>Dono: {getOwnerLabel(user, connection)}</div>
        </div>
      ),
    },
    {
      key: 'instance',
      header: 'Instância',
      render: (_, connection) => (
        <code className="text-xs font-mono" style={{ color: 'var(--ink-700)' }}>{connection.instance}</code>
      ),
    },
    {
      key: 'type',
      header: 'Tipo',
      render: () => (
        <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--ink-700)' }}>
          <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5c-1.5 0-3-.4-4.2-1.1L3 20l1.2-4.6A8.5 8.5 0 1 1 21 11.5Z" />
          </svg>
          <span>WhatsApp</span>
        </div>
      ),
    },
    {
      key: 'phone',
      header: 'Telefone',
      render: (_, connection) => (
        <span className="text-xs font-mono" style={{ color: 'var(--ink-700)' }}>{formatPhone(connection.phone)}</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (_, connection) => (
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: getStatusColor(connection.status) }} aria-hidden="true" />
          <span className="text-xs font-medium" style={{ color: 'var(--ink-700)' }}>{getStatusLabel(connection.status)}</span>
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
      onClick: (connection) => handleDeleteConnection(connection),
    },
  ];

  return (
    <section className="conexoes-page" aria-label="Conexões WhatsApp">
      <div className="page-toolbar">
        <div className="flex items-center gap-4">
          <h2 className="text-lg font-semibold">Conexões WhatsApp</h2>
        </div>
        <button
          type="button"
          id="nova-conexao-button"
          className="button button-primary"
          onClick={() => setNovaConexaoOpen(true)}
          data-testid="nova-conexao-button"
        >
          <Icon name="plus" size={14} />
          Nova conexão
        </button>
      </div>

      {error && (
        <div className="inbox-error-banner" role="alert">
          <Icon name="warning" size={14} />
          <strong>Erro ao carregar conexões</strong>
          <span>{error}</span>
          <button className="button-quiet" type="button" onClick={fetchConnections}>
            Tentar novamente
          </button>
        </div>
      )}

      {undoConnection && (
        <div className="inbox-error-banner" role="alert" style={{ background: 'var(--success-100)', borderColor: 'var(--success-300)' }}>
          <Icon name="check-check" size={14} style={{ color: 'var(--success)' }} />
          <strong>Conexão removida.</strong>
          <span>{undoConnection.name}</span>
          <button className="button button-secondary button-compact" type="button" onClick={handleUndoDelete}>
            Desfazer
          </button>
        </div>
      )}

      {loading && connections.length === 0 ? (
        <div className="state-panel" style={{ padding: '24px 12px' }}>
          <p style={{ fontSize: '11px', color: 'var(--ink-500)' }}>Carregando conexões…</p>
        </div>
      ) : connections.length === 0 ? (
        <div className="inbox-empty state-panel empty-state">
          <span className="state-icon"><Icon name="chat" size={20} /></span>
          <strong>Você ainda não tem conexões</strong>
          <p>Crie uma para começar a enviar e receber mensagens pelo WhatsApp.</p>
          <button id="empty-create-button" className="button button-primary button-compact" type="button" onClick={() => setNovaConexaoOpen(true)}>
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

      <NovaConexaoSheet
        open={novaConexaoOpen}
        onClose={() => setNovaConexaoOpen(false)}
        onSuccess={handleCreateConnection}
        triggerId="nova-conexao-button"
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
    </section>
  );
}