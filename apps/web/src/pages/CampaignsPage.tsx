import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type {
  CampaignDto,
  ChannelConnectionDto,
  CreateCampaignResult,
  CampaignRecipientDto,
  RecipientPage,
  ContactDto,
} from '@avantcrm/contracts';
import { useAuth } from '../auth/auth-context';
import { Icon } from '../components/Icon';
import { Drawer, EmptyState, ErrorState, LoadingSkeleton, Modal } from '../components/Ui';
import { apiRequest, errorMessage } from '../lib/api';
import { formatDate } from '../lib/format';
import { DataTable } from '../components/DataTable';
import type { DataTableColumn, DataTableRowAction } from '../components/DataTable';
import '../styles/campaigns.css';

type CampaignStatus = CampaignDto['status'];
type RecipientStatus = CampaignRecipientDto['status'];

const STATUS_LABELS: Record<CampaignStatus, string> = {
  running: 'Em execução',
  paused: 'Pausada',
  finished: 'Finalizada',
};

const RECIPIENT_STATUS_LABELS: Record<RecipientStatus, string> = {
  pending: 'Pendente',
  sending: 'Enviando',
  sent: 'Enviado',
  failed: 'Falhou',
};

const RECIPIENT_STATUS_COLORS: Record<RecipientStatus, string> = {
  pending: 'var(--ink-500)',
  sending: 'var(--orange-500)',
  sent: 'var(--success)',
  failed: 'var(--orange-600)',
};

interface CreateCampaignState {
  step: 'connection' | 'source' | 'message' | 'review';
  connectionId: string | null;
  name: string;
  sourceType: 'csv' | 'contacts';
  dailyLimit: number;
  timezone: string;
  messageVariants: string[];
  csvFile: File | null;
  csvPreview: { headers: string[]; rows: Record<string, string>[] } | null;
  phoneColumn: string | null;
  selectedContactIds: string[];
  contacts: ContactDto[];
  error: string | null;
  busy: boolean;
}

interface CampaignDetailState {
  campaign: CampaignDto | null;
  recipients: CampaignRecipientDto[];
  loading: boolean;
  error: string | null;
  page: number;
  pageSize: number;
  total: number;
  statusFilter: RecipientStatus | 'all';
  editing: { name?: string; dailyLimit?: number; messageVariants?: string[] } | null;
}

function interpolatePreview(template: string, csvRow?: Record<string, string>, contact?: ContactDto): string {
  const context = csvRow ?? (contact ? {
    nome: contact.name,
    telefone: contact.phone,
    email: contact.email,
    empresa: contact.company?.razao ?? '—',
  } : {});
  const result = template.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (placeholder, key: string) => context[key.trim()] ?? placeholder);
  return result || '(vazio)';
}

function canProceed(step: CreateCampaignState['step'], state: CreateCampaignState): boolean {
  if (step === 'connection') return !!state.connectionId && !!state.name.trim();
  if (step === 'source') {
    if (state.sourceType === 'csv') return !!state.csvFile && !!state.phoneColumn && !!state.csvPreview;
    return state.selectedContactIds.length > 0;
  }
  if (step === 'message') return state.messageVariants.every((v) => v.trim().length > 0);
  return true;
}

const campaignRow_actions = (canManage: boolean, openDetail: (id: string) => void, handlePause: (id: string) => Promise<void>, handleResume: (id: string) => Promise<void>): DataTableRowAction<CampaignDto>[] => {
  const actions: DataTableRowAction<CampaignDto>[] = [
    {
      key: 'detail',
      label: 'Ver detalhes',
      icon: 'eye',
      variant: 'ghost',
      onClick: (campaign: CampaignDto) => openDetail(campaign.id),
    },
  ];
  if (canManage) {
    actions.push({
      key: 'pause',
      label: 'Pausar',
      icon: 'pause',
      variant: 'secondary',
      hidden: (campaign: CampaignDto) => campaign.status !== 'running',
      onClick: (campaign: CampaignDto) => { void handlePause(campaign.id); },
    });
    actions.push({
      key: 'resume',
      label: 'Retomar',
      icon: 'play',
      variant: 'primary',
      hidden: (campaign: CampaignDto) => campaign.status !== 'paused',
      onClick: (campaign: CampaignDto) => { void handleResume(campaign.id); },
    });
  }
  return actions;
};

const handleCampaignRowAction = (actionKey: string, campaign: CampaignDto, canManage: boolean, openDetail: (id: string) => void, handlePause: (id: string) => Promise<void>, handleResume: (id: string) => Promise<void>) => {
  const actions = campaignRow_actions(canManage, openDetail, handlePause, handleResume);
  const action = actions.find(a => a.key === actionKey);
  if (action?.onClick) action.onClick(campaign);
};

type CsvPreviewRow = Record<string, string>;

const csvPreviewColumns = (headers: string[]): DataTableColumn<CsvPreviewRow>[] =>
  headers.map((h) => ({
    key: h,
    header: h,
    render: (_, row) => row[h] ?? '—',
  }));

const contactsSelectionColumns: DataTableColumn<ContactDto>[] = [
  {
    key: 'select',
    header: '',
    width: 44,
    render: () => null, // Selection handled by DataTable variant="selector"
  },
  {
    key: 'name',
    header: 'Contato',
    sticky: true,
    sortable: true,
    render: (_, contact) => contact.name,
  },
  {
    key: 'phone',
    header: 'Telefone',
    align: 'center',
    render: (_, contact) => contact.phone,
  },
  {
    key: 'company',
    header: 'Empresa',
    render: (_, contact) => contact.company?.razao ?? '—',
  },
];

export function CampaignsPage() {
  const { user } = useAuth();
  const canManage = user?.role?.permissions?.includes('campaigns.manage') ?? false;

  const [searchParams, setSearchParams] = useSearchParams();
  const [campaigns, setCampaigns] = useState<CampaignDto[] | null>(null);
  const [connections, setConnections] = useState<ChannelConnectionDto[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createState, setCreateState] = useState<CreateCampaignState>({
    step: 'connection',
    connectionId: null,
    name: '',
    sourceType: 'csv',
    dailyLimit: 10,
    timezone: 'America/Sao_Paulo',
    messageVariants: [''],
    csvFile: null,
    csvPreview: null,
    phoneColumn: null,
    selectedContactIds: [],
    contacts: [],
    error: null,
    busy: false,
  });
  const detailRef = useRef<CampaignDetailState>({
    campaign: null,
    recipients: [],
    loading: true,
    error: null,
    page: 1,
    pageSize: 20,
    total: 0,
    statusFilter: 'all',
    editing: null,
  });
  const [, forceDetailUpdate] = useState(0);
  const [sortColumn, setSortColumn] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc' | null>(null);

  const handleSort = useCallback((column: string, direction: 'asc' | 'desc' | null) => {
    setSortColumn(column);
    setSortDirection(direction);
  }, []);

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    setAttempt((v) => v + 1);
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    detailRef.current = { ...detailRef.current, loading: true, error: null, campaign: null, recipients: [], page: 1, total: 0 };
    forceDetailUpdate((v) => v + 1);
    try {
      const [campaign, recipientsPage] = await Promise.all([
        apiRequest<CampaignDto>(`/api/campaigns/${id}`),
        apiRequest<RecipientPage>(`/api/campaigns/${id}/recipients?page=1&pageSize=20`),
      ]);
      detailRef.current = {
        ...detailRef.current,
        campaign,
        recipients: recipientsPage.items,
        total: recipientsPage.total,
        loading: false,
      };
    } catch (e) {
      detailRef.current = { ...detailRef.current, error: errorMessage(e), loading: false };
    }
    forceDetailUpdate((v) => v + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      apiRequest<CampaignDto[]>('/api/campaigns', { signal: controller.signal }),
      apiRequest<ChannelConnectionDto[]>('/api/channel-connections', { signal: controller.signal }),
    ])
      .then(([camps, conns]) => {
        setCampaigns(camps);
        setConnections(conns);
        setError(null);
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === 'AbortError') return;
        setError(errorMessage(reason));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    const id = searchParams.get('detail');
    if (id) {
      setDetailId(id);
      void loadDetail(id);
    } else {
      setDetailId(null);
      detailRef.current = {
        campaign: null,
        recipients: [],
        loading: true,
        error: null,
        page: 1,
        pageSize: 20,
        total: 0,
        statusFilter: 'all',
        editing: null,
      };
    }
  }, [searchParams, loadDetail]);

  const openDetail = useCallback((id: string) => {
    const next = new URLSearchParams(searchParams);
    next.set('detail', id);
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const closeDetail = useCallback(() => {
    const next = new URLSearchParams(searchParams);
    next.delete('detail');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const handleCreateOpen = useCallback(() => {
    setCreateState({
      step: 'connection',
      connectionId: null,
      name: '',
      sourceType: 'csv',
      dailyLimit: 10,
      timezone: 'America/Sao_Paulo',
      messageVariants: [''],
      csvFile: null,
      csvPreview: null,
      phoneColumn: null,
      selectedContactIds: [],
      contacts: [],
      error: null,
      busy: false,
    });
    setCreateOpen(true);
  }, []);

  const handleCreateClose = useCallback(() => {
    setCreateOpen(false);
  }, []);

  const nextStep = useCallback(() => {
    setCreateState((s) => {
      if (s.step === 'connection') return { ...s, step: 'source', error: null };
      if (s.step === 'source') return { ...s, step: 'message', error: null };
      if (s.step === 'message') return { ...s, step: 'review', error: null };
      return s;
    });
  }, []);

  const prevStep = useCallback(() => {
    setCreateState((s) => {
      if (s.step === 'source') return { ...s, step: 'connection', error: null };
      if (s.step === 'message') return { ...s, step: 'source', error: null };
      if (s.step === 'review') return { ...s, step: 'message', error: null };
      return s;
    });
  }, []);

  const handleCsvFileChange = useCallback((file: File | null) => {
    setCreateState((s) => ({ ...s, csvFile: file, csvPreview: null, phoneColumn: null, error: null }));
  }, []);

  const handleCsvPreview = useCallback(async () => {
    const { csvFile } = createState;
    if (!csvFile) {
      setCreateState((s) => ({ ...s, error: 'Selecione o arquivo CSV' }));
      return;
    }
    setCreateState((s) => ({ ...s, busy: true, error: null }));
    try {
      const formData = new FormData();
      formData.append('file', csvFile);
      const preview = await apiRequest<{ headers: string[]; rows: Record<string, string>[] }>(
        '/api/campaigns/csv-preview',
        { method: 'POST', body: formData }
      );
      setCreateState((s) => ({ ...s, csvPreview: preview, busy: false }));
    } catch (e) {
      setCreateState((s) => ({ ...s, error: errorMessage(e), busy: false }));
    }
  }, [createState]);

  const loadContactsForSelection = useCallback(async () => {
    setCreateState((s) => ({ ...s, busy: true, error: null }));
    try {
      const contacts = await apiRequest<ContactDto[]>('/api/contacts');
      setCreateState((s) => ({ ...s, contacts, busy: false }));
    } catch (e) {
      setCreateState((s) => ({ ...s, error: errorMessage(e), busy: false }));
    }
  }, []);

  const submitCampaign = useCallback(async () => {
    const { connectionId, name, sourceType, dailyLimit, timezone, messageVariants, csvFile, phoneColumn, selectedContactIds } = createState;
    if (!connectionId || !name.trim()) {
      setCreateState((s) => ({ ...s, error: 'Preencha nome e selecione conexão' }));
      return;
    }
    if (messageVariants.some((v) => !v.trim())) {
      setCreateState((s) => ({ ...s, error: 'Todas as variantes devem ter conteúdo' }));
      return;
    }
    if (sourceType === 'csv' && (!csvFile || !phoneColumn)) {
      setCreateState((s) => ({ ...s, error: 'Arquivo CSV e coluna de telefone são obrigatórios' }));
      return;
    }
    if (sourceType === 'contacts' && selectedContactIds.length === 0) {
      setCreateState((s) => ({ ...s, error: 'Selecione pelo menos um contato' }));
      return;
    }

    setCreateState((s) => ({ ...s, busy: true, error: null }));
    try {
      let result: CreateCampaignResult;
      if (sourceType === 'csv') {
        const formData = new FormData();
        formData.append('file', csvFile!);
        formData.append('connectionId', connectionId);
        formData.append('name', name);
        formData.append('sourceType', 'csv');
        formData.append('phoneColumn', phoneColumn!);
        formData.append('dailyLimit', String(dailyLimit));
        formData.append('timezone', timezone);
        formData.append('messageVariants', JSON.stringify(messageVariants));
        result = await apiRequest<CreateCampaignResult>('/api/campaigns', { method: 'POST', body: formData });
      } else {
        result = await apiRequest<CreateCampaignResult>('/api/campaigns', {
          method: 'POST',
          body: { connectionId, name, sourceType: 'contacts', contactIds: selectedContactIds, dailyLimit, timezone, messageVariants },
        });
      }
      setCreateOpen(false);
      reload();
      const next = new URLSearchParams(searchParams);
      next.set('detail', result.campaign.id);
      setSearchParams(next, { replace: true });
    } catch (e) {
      setCreateState((s) => ({ ...s, error: errorMessage(e), busy: false }));
    }
  }, [createState, reload, searchParams, setSearchParams]);

  const handlePause = useCallback(async (id: string) => {
    try {
      await apiRequest<CampaignDto>(`/api/campaigns/${id}/pause`, { method: 'POST' });
      reload();
      if (detailId === id) await loadDetail(id);
    } catch (e) {
      alert(errorMessage(e));
    }
  }, [reload, detailId, loadDetail]);

  const handleResume = useCallback(async (id: string) => {
    try {
      await apiRequest<CampaignDto>(`/api/campaigns/${id}/resume`, { method: 'POST' });
      reload();
      if (detailId === id) await loadDetail(id);
    } catch (e) {
      alert(errorMessage(e));
    }
  }, [reload, detailId, loadDetail]);
  const campaignColumns = useMemo((): DataTableColumn<CampaignDto>[] => [
    {
      key: 'name',
      header: 'Campanha',
      sticky: true,
      sortable: true,
      render: (_, campaign) => (
        <div className="campaign-name-cell">
          <strong>{campaign.name}</strong>
          {campaign.blockedUntil && (
            <span className="blocked-badge" title={`Bloqueada até ${new Date(campaign.blockedUntil).toLocaleString('pt-BR')}`}>
              <Icon name="warning" size={10} /> Bloqueada
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      align: 'center',
      render: (_, campaign) => (
        <span className={`status-badge ${campaign.status}`}>{STATUS_LABELS[campaign.status]}</span>
      ),
    },
    {
      key: 'connection',
      header: 'Conexão',
      render: (_, campaign) => connections?.find((c) => c.id === campaign.connectionId)?.name ?? '—',
    },
    {
      key: 'sourceType',
      header: 'Origem',
      align: 'center',
      render: (_, campaign) => (campaign.sourceType === 'csv' ? 'CSV' : 'Contatos'),
    },
    {
      key: 'dailyLimit',
      header: 'Limite/dia',
      align: 'numeric',
      render: (_, campaign) => <span className="tabular-nums">{campaign.dailyLimit}</span>,
    },
    {
      key: 'todaySent',
      header: 'Hoje',
      align: 'numeric',
      render: (_, campaign) => (
        <span className="tabular-nums" style={{ color: campaign.today.sent >= campaign.dailyLimit ? 'var(--orange-600)' : 'inherit', fontWeight: campaign.today.sent >= campaign.dailyLimit ? 700 : 400 }}>
          {campaign.today.sent} / {campaign.dailyLimit}
        </span>
      ),
    },
    {
      key: 'createdAt',
      header: 'Criada',
      sortable: true,
      render: (_, campaign) => formatDate(campaign.createdAt),
    },
  ], [connections]);
  const sortedCampaigns = useMemo(() => {
    if (!campaigns || !sortColumn || !sortDirection) return campaigns ?? [];
    if (sortColumn !== 'name' && sortColumn !== 'createdAt') return campaigns;
    return [...campaigns].sort((a, b) => {
      const comparison = sortColumn === 'name'
        ? a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' })
        : a.createdAt.localeCompare(b.createdAt, 'pt-BR', { numeric: true });
      return sortDirection === 'asc' ? comparison : -comparison;
    });
  }, [campaigns, sortColumn, sortDirection]);

  const handleUpdateCampaign = useCallback(async (id: string, patch: { name?: string; dailyLimit?: number; messageVariants?: string[] }) => {
    try {
      await apiRequest<CampaignDto>(`/api/campaigns/${id}`, { method: 'PATCH', body: patch });
      reload();
      if (detailId === id) await loadDetail(id);
    } catch (e) {
      alert(errorMessage(e));
    }
  }, [reload, detailId, loadDetail]);

  const handleLoadMoreRecipients = useCallback(async () => {
    const { campaign, page, pageSize, statusFilter } = detailRef.current;
    if (!campaign) return;
    detailRef.current = { ...detailRef.current, loading: true };
    forceDetailUpdate((v) => v + 1);
    try {
      const params = new URLSearchParams({ page: String(page + 1), pageSize: String(pageSize) });
      if (statusFilter !== 'all') params.set('status', statusFilter);
      const nextPage = await apiRequest<RecipientPage>(`/api/campaigns/${campaign.id}/recipients?${params}`);
      detailRef.current = {
        ...detailRef.current,
        recipients: [...detailRef.current.recipients, ...nextPage.items],
        page: page + 1,
        loading: false,
      };
    } catch (e) {
      detailRef.current = { ...detailRef.current, error: errorMessage(e), loading: false };
    }
    forceDetailUpdate((v) => v + 1);
  }, []);

  const statusCounts = useMemo(() => {
    const counts: Record<CampaignStatus, number> = { running: 0, paused: 0, finished: 0 };
    campaigns?.forEach((c) => counts[c.status]++);
    return counts;
  }, [campaigns]);

  if (loading && !campaigns) return <LoadingSkeleton variant="table" />;
  if (error && !campaigns) return <ErrorState message={error} onRetry={reload} />;

  return (
    <div className="campaigns-page">
      <section className="campaigns-summary" aria-label="Resumo de campanhas">
        <div>
          <span className="summary-icon"><Icon name="target" /></span>
          <div>
            <strong>{campaigns?.length ?? 0}</strong>
            <span>campanhas</span>
          </div>
        </div>
        <div className="campaign-status-counts">
          <span className="status-count running" title="Em execução">
            <Icon name="play" size={12} />{statusCounts.running}
          </span>
          <span className="status-count paused" title="Pausadas">
            <Icon name="pause" size={12} />{statusCounts.paused}
          </span>
          <span className="status-count finished" title="Finalizadas">
            <Icon name="check" size={12} />{statusCounts.finished}
          </span>
        </div>
      </section>
      <section className="panel campaigns-panel">
        <div className="panel-header">
          <div>
            <h2>Campanhas</h2>
            <p>Gerencie disparos em massa via Baileygate</p>
          </div>
          {canManage && (
            <button className="button button-primary" type="button" onClick={handleCreateOpen} disabled={createOpen}>
              <Icon name="plus" size={14} />Nova campanha
            </button>
          )}
        </div>
        {error && <div className="inline-error" role="alert">{error}</div>}
        {!campaigns?.length ? (
          <EmptyState
            title="Nenhuma campanha ainda"
            description={canManage ? 'Crie sua primeira campanha para disparar mensagens via Baileygate.' : 'Você não tem permissão para criar campanhas.'}
            action={canManage ? <button className="button button-primary" type="button" onClick={handleCreateOpen}><Icon name="plus" size={15} />Criar campanha</button> : null}
          />
        ) : (
          <>
            <DataTable<CampaignDto>
              columns={campaignColumns}
              rows={sortedCampaigns}
              getRowId={(c) => c.id}
              caption="Campanhas ativas"
              ariaLabel="Lista de campanhas"
              variant="operational"
              density="comfortable"
              stickyHeader
              stickyFirstColumn
              showColumnVisibility
              rowActions={campaignRow_actions(canManage, openDetail, handlePause, handleResume)}
              onRowAction={(actionKey, campaign) => handleCampaignRowAction(actionKey, campaign, canManage, openDetail, handlePause, handleResume)}
              rowActionLabel="Ações"
              {...(sortColumn !== null ? { sortColumn } : {})}
              sortDirection={sortDirection}
              onSort={handleSort}
            />
          </>
        )}
      </section>

      {createOpen && (
        <CreateCampaignDrawer
          onClose={handleCreateClose}
          connections={connections ?? []}
          createState={createState}
          setCreateState={setCreateState}
          nextStep={nextStep}
          prevStep={prevStep}
          handleCsvFileChange={handleCsvFileChange}
          handleCsvPreview={handleCsvPreview}
          loadContactsForSelection={loadContactsForSelection}
          submitCampaign={submitCampaign}
          onConnectionCreated={(connection) => setConnections((current) => [...(current ?? []), connection])}
          canManage={canManage}
        />
      )}

      {detailId && (
        <CampaignDetailDrawer
          campaign={detailRef.current.campaign}
          recipients={detailRef.current.recipients}
          loading={detailRef.current.loading}
          error={detailRef.current.error}
          total={detailRef.current.total}
          page={detailRef.current.page}
          pageSize={detailRef.current.pageSize}
          statusFilter={detailRef.current.statusFilter}
          setStatusFilter={(v: RecipientStatus | 'all') => { detailRef.current = { ...detailRef.current, statusFilter: v, page: 1, recipients: [] }; forceDetailUpdate((n) => n + 1); }}
          onClose={closeDetail}
          onPause={handlePause}
          onResume={handleResume}
          onUpdate={handleUpdateCampaign}
          onLoadMore={handleLoadMoreRecipients}
          editing={detailRef.current.editing}
          setEditing={(v) => { detailRef.current = { ...detailRef.current, editing: v }; forceDetailUpdate((n) => n + 1); }}
          connections={connections ?? []}
          canManage={canManage}
        />
      )}
    </div>
  );
}

interface CreateCampaignDrawerProps {
  onClose: () => void;
  connections: ChannelConnectionDto[];
  createState: CreateCampaignState;
  setCreateState: React.Dispatch<React.SetStateAction<CreateCampaignState>>;
  nextStep: () => void;
  prevStep: () => void;
  handleCsvFileChange: (file: File | null) => void;
  handleCsvPreview: () => Promise<void>;
  loadContactsForSelection: () => Promise<void>;
  submitCampaign: () => Promise<void>;
  onConnectionCreated: (connection: ChannelConnectionDto) => void;
  canManage: boolean;
}

function CreateCampaignDrawer({
  onClose,
  connections,
  createState,
  setCreateState,
  nextStep,
  prevStep,
  handleCsvFileChange,
  handleCsvPreview,
  loadContactsForSelection,
  submitCampaign,
  onConnectionCreated,
  canManage,
}: CreateCampaignDrawerProps) {
  const { step, connectionId, name, sourceType, dailyLimit, timezone, messageVariants, csvFile, csvPreview, phoneColumn, selectedContactIds, contacts, error, busy } = createState;

  const connection = connections.find((c) => c.id === connectionId);

  const [showNewConnection, setShowNewConnection] = useState(false);

  const handleCreateConnection = useCallback(async (data: { name: string; instance: string; baseUrl: string; apiKey: string }) => {
    setCreateState((s) => ({ ...s, busy: true, error: null }));
    try {
      const newConnection = await apiRequest<ChannelConnectionDto>('/api/channel-connections', {
        method: 'POST',
        body: data,
      });
      onConnectionCreated(newConnection);
      setCreateState((s) => ({ ...s, connectionId: newConnection.id, busy: false }));
      setShowNewConnection(false);
    } catch (e) {
      setCreateState((s) => ({ ...s, error: errorMessage(e), busy: false }));
      throw e;
    }
  }, [onConnectionCreated, setCreateState]);

  const renderStepIndicator = () => (
    <div className="step-indicator" role="progressbar" aria-valuenow={['connection', 'source', 'message', 'review'].indexOf(step) + 1} aria-valuemin={1} aria-valuemax={4}>
      {['connection', 'source', 'message', 'review'].map((s, i) => (
        <span key={s} className={`step ${i < ['connection', 'source', 'message', 'review'].indexOf(step) ? 'completed' : ''} ${i === ['connection', 'source', 'message', 'review'].indexOf(step) ? 'active' : ''}`}>
          <span className="step-number">{i + 1}</span>
          <span className="step-label">{s === 'connection' ? 'Conexão' : s === 'source' ? 'Origem' : s === 'message' ? 'Mensagem' : 'Revisão'}</span>
        </span>
      ))}
    </div>
  );

  const renderConnectionStep = () => (
    <div className="drawer-section">
      <div className="section-heading">
        <div><h3>Conexão Baileygate</h3><p>Selecione a instância que fará os envios</p></div>
        {canManage && connections.length === 0 && (
          <button className="button button-quiet" type="button" onClick={() => setShowNewConnection(true)}>
            <Icon name="plus" size={14} />Criar primeira conexão
          </button>
        )}
        {canManage && connections.length > 0 && (
          <button className="button button-quiet" type="button" onClick={() => setShowNewConnection(true)}>
            <Icon name="plus" size={14} />Nova conexão
          </button>
        )}
      </div>
      {error && <div className="inline-error" role="alert">{error}</div>}
      <div className="field">
        <label className="select-field" htmlFor="campaign-connection">
          <span className="sr-only">Conexão</span>
          <select
            id="campaign-connection"
            value={connectionId ?? ''}
            onChange={(e) => setCreateState((s) => ({ ...s, connectionId: e.target.value || null }))}
            disabled={busy}
          >
            <option value="">Selecione uma conexão</option>
            {connections.map((c) => (
              <option key={c.id} value={c.id}>{c.name} ({c.instance})</option>
            ))}
          </select>
          <Icon name="chevron-down" size={14} />
        </label>
      </div>
      <div className="field">
        <label htmlFor="campaign-name">Nome da campanha</label>
        <input
          id="campaign-name"
          className="text-input"
          type="text"
          value={name}
          onChange={(e) => setCreateState((s) => ({ ...s, name: e.target.value }))}
          placeholder="Ex: Black Friday 2024"
          disabled={busy}
        />
      </div>

      {showNewConnection && (
        <NewConnectionModal
          onClose={() => setShowNewConnection(false)}
          onCreate={handleCreateConnection}
          busy={busy}
        />
      )}
    </div>
  );

  const renderSourceStep = () => (
    <div className="drawer-section">
      <div className="section-heading"><div><h3>Origem dos destinatários</h3><p>Escolha entre upload de CSV ou seleção de contatos existentes</p></div></div>
      {error && <div className="inline-error" role="alert">{error}</div>}
      <div className="radio-group">
        <label className="radio-option">
          <input
            type="radio"
            name="sourceType"
            value="csv"
            checked={sourceType === 'csv'}
            onChange={() => setCreateState((s) => ({ ...s, sourceType: 'csv', csvPreview: null, phoneColumn: null }))}
            disabled={busy}
          />
          <span className="radio-content">
            <Icon name="download" size={16} />
            <div><strong>Arquivo CSV</strong><span>Upload com coluna de telefone e variáveis</span></div>
          </span>
        </label>
        <label className="radio-option">
          <input
            type="radio"
            name="sourceType"
            value="contacts"
            checked={sourceType === 'contacts'}
            onChange={() => { setCreateState((s) => ({ ...s, sourceType: 'contacts' })); void loadContactsForSelection(); }}
            disabled={busy}
          />
          <span className="radio-content">
            <Icon name="contacts" size={16} />
            <div><strong>Contatos existentes</strong><span>Selecione da base respeitando seu escopo</span></div>
          </span>
        </label>
      </div>

      {sourceType === 'csv' && (
        <div className="csv-upload-section">
          <div className="field">
            <label htmlFor="csv-file">Arquivo CSV</label>
            <input
              id="csv-file"
              type="file"
              accept=".csv"
              className="text-input"
              onChange={(e) => handleCsvFileChange(e.target.files?.[0] ?? null)}
              disabled={busy}
            />
          </div>
          {csvFile && (
            <div className="field">
              <label className="select-field" htmlFor="phone-column">
                <span className="sr-only">Coluna de telefone</span>
                <select
                  id="phone-column"
                  value={phoneColumn ?? ''}
                  onChange={(e) => setCreateState((s) => ({ ...s, phoneColumn: e.target.value || null }))}
                  disabled={busy || !csvPreview}
                >
                  <option value="">Selecione a coluna de telefone</option>
                  {csvPreview?.headers.map((h) => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
                <Icon name="chevron-down" size={14} />
              </label>
            </div>
          )}
          {csvFile && !csvPreview && (
            <button className="button button-secondary" type="button" onClick={() => { void handleCsvPreview(); }} disabled={busy}>
              {busy ? <><span className="button-spinner" />Visualizando...</> : <><Icon name="eye" size={14} />Visualizar amostra</>}
            </button>
          )}
          {csvPreview && (
            <div className="csv-preview">
              <h4>Amostra (até 5 linhas)</h4>
              <DataTable<CsvPreviewRow>
                className="datatable--preserve-table"
                columns={csvPreviewColumns(csvPreview.headers)}
                rows={csvPreview.rows}
                getRowId={(row) => Object.values(row).join('|')}
                caption="Amostra do CSV"
                ariaLabel="Pré-visualização dos dados do CSV"
                variant="compact"
                density="compact"
              />
            </div>
          )}
        </div>
      )}

      {sourceType === 'contacts' && (
        <div className="contacts-selection-section">
          {contacts.length === 0 && !busy && (
            <button className="button button-secondary" type="button" onClick={() => { void loadContactsForSelection(); }}>
              <Icon name="refresh" size={14} />Carregar contatos
            </button>
          )}
          {busy && <div className="skeleton-layout skeleton-table" role="status" />}
          {contacts.length > 0 && (
            <>
              <p className="selection-hint">{selectedContactIds.length} de {contacts.length} selecionados</p>
              <DataTable<ContactDto>
                columns={contactsSelectionColumns}
                rows={contacts}
                getRowId={(c) => c.id}
                caption="Contatos disponíveis"
                ariaLabel="Seleção de contatos para a campanha"
                variant="selector"
                density="compact"
                selectedRowIds={new Set(selectedContactIds)}
                onSelectionChange={(ids) => setCreateState((s) => ({ ...s, selectedContactIds: Array.from(ids) }))}
                showPagination={false}
              />
            </>
          )}
        </div>
      )}

      <div className="field">
        <label htmlFor="daily-limit">Limite diário de envios</label>
        <input
          id="daily-limit"
          type="number"
          className="text-input"
          min="1"
          max="500"
          value={dailyLimit}
          onChange={(e) => setCreateState((s) => ({ ...s, dailyLimit: Math.max(1, Math.min(500, parseInt(e.target.value) || 10)) }))}
          disabled={busy}
        />
        <span className="field-hint">Máximo 500 envios por dia por campanha</span>
      </div>
      <div className="field">
        <label className="select-field" htmlFor="timezone">
          <span className="sr-only">Fuso horário</span>
          <select id="timezone" value={timezone} onChange={(e) => setCreateState((s) => ({ ...s, timezone: e.target.value }))} disabled={busy}>
            <option value="America/Sao_Paulo">America/Sao_Paulo (UTC-3)</option>
            <option value="America/Manaus">America/Manaus (UTC-4)</option>
            <option value="America/Belem">America/Belem (UTC-3)</option>
            <option value="America/Fortaleza">America/Fortaleza (UTC-3)</option>
            <option value="America/Recife">America/Recife (UTC-3)</option>
            <option value="UTC">UTC</option>
          </select>
          <Icon name="chevron-down" size={14} />
        </label>
      </div>
    </div>
  );

  const renderMessageStep = () => (
    <div className="drawer-section">
      <div className="section-heading"><div><h3>Variantes de mensagem</h3><p>Adicione múltiplas variantes para rotação aleatória. Use &#123;&#123;coluna&#125;&#125; para interpolar dados do CSV ou contato</p></div></div>
      {error && <div className="inline-error" role="alert">{error}</div>}
      <div className="variants-list">
        {messageVariants.map((variant, idx) => (
          <div key={idx} className="variant-item">
            <label className="field" style={{ flex: 1 }}>
              <span>Variante {idx + 1}</span>
              <textarea
                className="text-input"
                value={variant}
                onChange={(e) => setCreateState((s) => { const arr = [...s.messageVariants]; arr[idx] = e.target.value; return { ...s, messageVariants: arr }; })}
                rows={3}
                placeholder="Ex: Olá {{nome}}, tudo bem?"
                disabled={busy}
              />
            </label>
            {messageVariants.length > 1 && (
              <button className="icon-button bordered variant-remove" type="button" onClick={() => setCreateState((s) => ({ ...s, messageVariants: s.messageVariants.filter((_, i) => i !== idx) }))} disabled={busy} aria-label={`Remover variante ${idx + 1}`}>
                <Icon name="trash" size={14} />
              </button>
            )}
          </div>
        ))}
        {messageVariants.length < 5 && (
          <button className="button button-quiet variant-add" type="button" onClick={() => setCreateState((s) => ({ ...s, messageVariants: [...s.messageVariants, ''] }))} disabled={busy}>
            <Icon name="plus" size={14} />Adicionar variante
          </button>
        )}
      </div>
      <div className="message-preview" aria-live="polite">
        <h4>Preview de interpolação</h4>
        {messageVariants.map((variant, idx) => (
          <div key={idx} className="preview-item">
            <code>{interpolatePreview(variant, csvPreview?.rows[0], contacts[0])}</code>
          </div>
        ))}
      </div>
    </div>
  );

  const renderReviewStep = () => (
    <div className="drawer-section">
      <div className="section-heading"><div><h3>Revisão</h3><p>Confira os dados antes de criar e iniciar a campanha</p></div></div>
      {error && <div className="inline-error" role="alert">{error}</div>}
      <dl className="review-summary">
        <div><dt>Nome</dt><dd>{name || '—'}</dd></div>
        <div><dt>Conexão</dt><dd>{connection?.name ?? '—'}</dd></div>
        <div><dt>Origem</dt><dd>{sourceType === 'csv' ? `CSV (${csvPreview?.rows.length ?? 0} linhas na amostra)` : `Contatos (${selectedContactIds.length} selecionados)`}</dd></div>
        <div><dt>Limite diário</dt><dd>{dailyLimit} envios/dia</dd></div>
        <div><dt>Fuso horário</dt><dd>{timezone}</dd></div>
        <div><dt>Variantes</dt><dd>{messageVariants.length}</dd></div>
      </dl>
    </div>
  );

  return (
    <Drawer
      title="Nova Campanha"
      eyebrow={`Passo ${['connection', 'source', 'message', 'review'].indexOf(step) + 1} de 4`}
      onClose={onClose}
      dismissDisabled={busy}
      testId="create-campaign-drawer"
    >
      {renderStepIndicator()}
      <div className="drawer-body">
        {step === 'connection' && renderConnectionStep()}
        {step === 'source' && renderSourceStep()}
        {step === 'message' && renderMessageStep()}
        {step === 'review' && renderReviewStep()}
      </div>
      <div className="drawer-footer">
        {step !== 'connection' && (
          <button className="button button-secondary" type="button" onClick={prevStep} disabled={busy}>
            <Icon name="chevron-down" size={14} />Voltar
          </button>
        )}
        {step !== 'review' ? (
          <button className="button button-primary" type="button" onClick={nextStep} disabled={busy || !canProceed(step, createState)}>
            Próximo<Icon name="chevron-down" size={14} />
          </button>
        ) : (
          <button className="button button-primary" type="button" onClick={() => { void submitCampaign(); }} disabled={busy}>
            {busy ? <><span className="button-spinner" />Criando...</> : <><Icon name="play" size={14} />Criar e iniciar</>}
          </button>
        )}
      </div>
    </Drawer>
  );
}
function NewConnectionModal({
  onClose,
  onCreate,
  busy,
}: { onClose: () => void; onCreate: (data: { name: string; instance: string; baseUrl: string; apiKey: string }) => Promise<void>; busy: boolean }) {
  const [form, setForm] = useState({ name: '', instance: '', baseUrl: '', apiKey: '' });
  const [errors, setErrors] = useState<Partial<typeof form>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const nextErrors: Partial<typeof form> = {};
    if (!form.name.trim()) nextErrors.name = 'Nome é obrigatório';
    if (!form.instance.trim()) nextErrors.instance = 'Instância é obrigatória';
    if (!form.baseUrl.trim()) nextErrors.baseUrl = 'URL base é obrigatória';
    else if (!/^https?:\/\//.test(form.baseUrl)) nextErrors.baseUrl = 'URL deve começar com http:// ou https://';
    if (!form.apiKey.trim()) nextErrors.apiKey = 'API Key é obrigatória';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitError(null);
    try {
      await onCreate(form);
    } catch (error) {
      setSubmitError(errorMessage(error));
    }
  };

  return (
    <Modal title="Nova conexão Baileygate" onClose={onClose} dismissDisabled={busy}>
      <form onSubmit={(event) => { void handleSubmit(event); }}>
          <div className="modal-body">
            {submitError && <div className="inline-error" role="alert">{submitError}</div>}
            <div className="field">
              <label htmlFor="conn-name">Nome</label>
              <input id="conn-name" className="text-input" type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ex: Produção Principal" disabled={busy} autoFocus />
              {errors.name && <span className="field-error">{errors.name}</span>}
            </div>
            <div className="field">
              <label htmlFor="conn-instance">Instância</label>
              <input id="conn-instance" className="text-input" type="text" value={form.instance} onChange={(e) => setForm({ ...form, instance: e.target.value })} placeholder="Ex: main" disabled={busy} />
              {errors.instance && <span className="field-error">{errors.instance}</span>}
            </div>
            <div className="field">
              <label htmlFor="conn-baseUrl">URL base</label>
              <input id="conn-baseUrl" className="text-input" type="url" value={form.baseUrl} onChange={(e) => setForm({ ...form, baseUrl: e.target.value })} placeholder="https://baileygate.exemplo.com" disabled={busy} />
              {errors.baseUrl && <span className="field-error">{errors.baseUrl}</span>}
            </div>
            <div className="field">
              <label htmlFor="conn-apiKey">API Key</label>
              <input id="conn-apiKey" className="text-input" type="password" value={form.apiKey} onChange={(e) => setForm({ ...form, apiKey: e.target.value })} placeholder="••••••••" disabled={busy} autoComplete="new-password" />
              {errors.apiKey && <span className="field-error">{errors.apiKey}</span>}
              <span className="field-hint">A chave não será exibida novamente após salvar</span>
            </div>
          </div>
          <div className="modal-footer">
            <button className="button button-secondary" type="button" onClick={onClose} disabled={busy}>Cancelar</button>
            <button className="button button-primary" type="submit" disabled={busy}>
              {busy ? <><span className="button-spinner" />Salvando...</> : 'Salvar'}
            </button>
          </div>
      </form>
    </Modal>
  );
}

interface CampaignDetailDrawerProps {
  campaign: CampaignDto | null;
  recipients: CampaignRecipientDto[];
  loading: boolean;
  error: string | null;
  total: number;
  page: number;
  pageSize: number;
  statusFilter: RecipientStatus | 'all';
  setStatusFilter: (v: RecipientStatus | 'all') => void;
  onClose: () => void;
  onPause: (id: string) => Promise<void>;
  onResume: (id: string) => Promise<void>;
  onUpdate: (id: string, patch: { name?: string; dailyLimit?: number; messageVariants?: string[] }) => Promise<void>;
  onLoadMore: () => Promise<void>;
  editing: { name?: string; dailyLimit?: number; messageVariants?: string[] } | null;
  setEditing: (v: { name?: string; dailyLimit?: number; messageVariants?: string[] } | null) => void;
  connections: ChannelConnectionDto[];
  canManage: boolean;
}

function CampaignDetailDrawer({
  campaign,
  recipients,
  loading,
  error,
  total,
  page,
  pageSize,
  statusFilter,
  setStatusFilter,
  onClose,
  onPause,
  onResume,
  onUpdate,
  onLoadMore,
  editing,
  setEditing,
  connections,
  canManage,
}: CampaignDetailDrawerProps) {
  if (!campaign) return null;

  const connection = connections.find((c) => c.id === campaign.connectionId);

  const handleSaveEdit = () => {
    if (!editing) return;
    void onUpdate(campaign.id, editing);
    setEditing(null);
  };

  const handleCancelEdit = () => setEditing(null);

  const renderRecipientRow = (recipient: CampaignRecipientDto) => (
    <article className="recipient-item" key={recipient.id}>
      <header className="recipient-item-header">
        <div className="recipient-contact">
          <strong>{recipient.chatId}</strong>
          <span>{recipient.phone}</span>
        </div>
        <span className="recipient-status" style={{ color: RECIPIENT_STATUS_COLORS[recipient.status] }}>
          <Icon name={recipient.status === 'sent' ? 'check' : recipient.status === 'sending' ? 'timer' : recipient.status === 'failed' ? 'warning' : 'clock'} size={12} />
          {RECIPIENT_STATUS_LABELS[recipient.status]}
        </span>
      </header>
      <div className="recipient-meta">
        <span>{recipient.attempts} tentativa{recipient.attempts === 1 ? '' : 's'}</span>
        <span>{recipient.sentAt ? `Enviado em ${formatDate(recipient.sentAt)}` : 'Ainda não enviado'}</span>
      </div>
      {(recipient.renderedMessage ?? recipient.chosenVariant) && (
        <p className="recipient-message">{recipient.renderedMessage ?? recipient.chosenVariant}</p>
      )}
      {recipient.lastError && <p className="recipient-error">{recipient.lastError}</p>}
    </article>
  );

  return (
    <Drawer
      title={campaign.name}
      eyebrow={`${STATUS_LABELS[campaign.status]} · ${connection?.name ?? '—'}`}
      onClose={onClose}
      testId="campaign-detail-drawer"
    >
      <div className="drawer-body">
        {error && <div className="inline-error" role="alert">{error}</div>}
        {loading && campaign && <div className="skeleton-layout skeleton-table" role="status" />}

        <div className="detail-stats">
          <div className="stat-card">
            <dt>Total</dt><dd className="tabular-nums">{campaign.stats?.total ?? 0}</dd>
          </div>
          <div className="stat-card">
            <dt>Pendentes</dt><dd className="tabular-nums">{campaign.stats?.pending ?? 0}</dd>
          </div>
          <div className="stat-card">
            <dt>Enviando</dt><dd className="tabular-nums">{campaign.stats?.sending ?? 0}</dd>
          </div>
          <div className="stat-card">
            <dt>Enviados</dt><dd className="tabular-nums">{campaign.stats?.sent ?? 0}</dd>
          </div>
          <div className="stat-card">
            <dt>Falhou</dt><dd className="tabular-nums">{campaign.stats?.failed ?? 0}</dd>
          </div>
          <div className="stat-card today">
            <dt>Hoje</dt><dd className="tabular-nums">{campaign.today?.sent ?? 0} / {campaign.today?.limit ?? 0} <span className={(campaign.today?.remaining ?? 0) <= 0 ? 'exhausted' : ''}>({campaign.today?.remaining ?? 0} restantes)</span></dd>
          </div>
          {campaign.blockedUntil && (
            <div className="stat-card blocked">
              <dt>Bloqueada até</dt><dd>{formatDate(campaign.blockedUntil)}</dd>
            </div>
          )}
        </div>

        {!editing ? (
          <div className="detail-actions">
            {canManage && (
              <button className="button button-quiet" type="button" onClick={() => setEditing({ name: campaign.name, dailyLimit: campaign.dailyLimit, messageVariants: campaign.messageVariants })}>
                <Icon name="edit" size={14} />Editar
              </button>
            )}
            {canManage && campaign.status === 'running' && (
              <button className="button button-quiet" type="button" onClick={() => { void onPause(campaign.id); }}>
                <Icon name="pause" size={14} />Pausar
              </button>
            )}
            {canManage && campaign.status === 'paused' && (
              <button className="button button-primary" type="button" onClick={() => { void onResume(campaign.id); }}>
                <Icon name="play" size={14} />Retomar
              </button>
            )}
          </div>
        ) : (
          <div className="edit-form">
            <div className="field">
              <label htmlFor="edit-name">Nome</label>
              <input id="edit-name" className="text-input" type="text" value={editing.name ?? ''} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="edit-limit">Limite diário</label>
              <input id="edit-limit" className="text-input" type="number" min="1" max="500" value={editing.dailyLimit ?? 10} onChange={(e) => setEditing({ ...editing, dailyLimit: Math.max(1, Math.min(500, parseInt(e.target.value) || 10)) })} />
            </div>
            <div className="field">
              <label>Variantes de mensagem</label>
              <div className="variants-list">
                {(editing.messageVariants ?? []).map((variant, idx) => (
                  <div key={idx} className="variant-item">
                    <textarea className="text-input" value={variant} onChange={(e) => setEditing({ ...editing, messageVariants: editing.messageVariants!.map((v, i) => i === idx ? e.target.value : v) })} rows={2} />
                    {(editing.messageVariants ?? []).length > 1 && (
                      <button className="icon-button bordered variant-remove" type="button" onClick={() => setEditing({ ...editing, messageVariants: editing.messageVariants!.filter((_, i) => i !== idx) })} aria-label={`Remover variante ${idx + 1}`}>
                        <Icon name="trash" size={14} />
                      </button>
                    )}
                  </div>
                ))}
                {(editing.messageVariants ?? []).length < 5 && (
                  <button className="button button-quiet variant-add" type="button" onClick={() => setEditing({ ...editing, messageVariants: [...(editing.messageVariants ?? []), ''] })}>
                    <Icon name="plus" size={14} />Adicionar
                  </button>
                )}
              </div>
            </div>
            <div className="edit-actions">
              <button className="button button-secondary" type="button" onClick={handleCancelEdit}>Cancelar</button>
              <button className="button button-primary" type="button" onClick={handleSaveEdit}>Salvar</button>
            </div>
          </div>
        )}

        <div className="recipients-section">
          <div className="section-heading">
            <div><h3>Destinatários</h3><p>Exibindo {recipients?.length ?? 0} de {total}</p></div>
            <div className="recipient-filters">
              <label className="select-field compact-select">
                <span className="sr-only">Filtrar por status</span>
                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as RecipientStatus | 'all')}>
                  <option value="all">Todos</option>
                  <option value="pending">Pendente</option>
                  <option value="sending">Enviando</option>
                  <option value="sent">Enviado</option>
                  <option value="failed">Falhou</option>
                </select>
                <Icon name="chevron-down" size={14} />
              </label>
            </div>
          </div>
          {(recipients?.length ?? 0) === 0 && !loading && (
            <EmptyState title="Nenhum destinatário" description="Esta campanha ainda não possui destinatários processados." action={null} />
          )}
          {(recipients?.length ?? 0) > 0 && (
            <div className="recipient-list">{recipients.map(renderRecipientRow)}</div>
          )}
          {page * pageSize < total && (
            <button className="button button-secondary load-more" type="button" onClick={() => { void onLoadMore(); }} disabled={loading}>
              {loading ? <><span className="button-spinner" />Carregando...</> : `Carregar mais (${Math.min(pageSize, total - page * pageSize)} de ${total - page * pageSize} restantes)`}
            </button>
          )}
        </div>
      </div>
    </Drawer>
  );
}