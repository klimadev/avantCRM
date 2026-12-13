import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { Sheet } from '../components/Sheet';
import { EmptyState, ErrorState, LoadingSkeleton } from '../components/Ui';
import { NovaConexaoSheet } from '../components/NovaConexaoSheet';
import { apiRequest, errorMessage } from '../lib/api';
import { formatDate, formatNumber } from '../lib/format';
import { useAnimatedNumber } from '../lib/useAnimatedNumber';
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

const STATUS_COUNT_TITLES: Record<CampaignStatus, string> = {
  running: 'Em execução',
  paused: 'Pausadas',
  finished: 'Finalizadas',
};

const RECIPIENT_STATUS_LABELS: Record<RecipientStatus, string> = {
  pending: 'Pendente',
  sending: 'Enviando',
  sent: 'Enviado',
  failed: 'Falhou',
};

const createSteps = [
  { key: 'connection', label: 'Conexão' },
  { key: 'source', label: 'Origem' },
  { key: 'message', label: 'Mensagem' },
  { key: 'review', label: 'Revisão' },
] as const;

type CreateStepKey = (typeof createSteps)[number]['key'];

const STEP_URL_VALUES: Record<CreateStepKey, string> = {
  connection: 'conexao',
  source: 'origem',
  message: 'mensagem',
  review: 'revisao',
};

const STEP_KEY_BY_URL: Record<string, CreateStepKey> = {
  conexao: 'connection',
  origem: 'source',
  mensagem: 'message',
  revisao: 'review',
};

const STEP_NEXT_LABEL: Record<CreateStepKey, string> = {
  connection: 'Continuar para Origem',
  source: 'Continuar para Mensagem',
  message: 'Continuar para Revisão',
  review: '',
};

const STEP_PREV_LABEL: Record<string, string> = {
  source: 'Voltar para Conexão',
  message: 'Voltar para Origem',
  review: 'Voltar para Mensagem',
};

/** Linhas "Falta: …" do passo atual — mesma fonte dos erros de submitCampaign. */
function missingForStep(state: CreateCampaignState): string[] {
  if (state.step === 'connection') {
    const missing: string[] = [];
    if (!state.connectionId) missing.push('Falta: selecionar a conexão');
    if (!state.name.trim()) missing.push('Falta: informar o nome da campanha');
    return missing;
  }
  if (state.step === 'source') {
    if (state.sourceType === 'csv') {
      const missing: string[] = [];
      if (!state.csvFile) missing.push('Falta: enviar o arquivo CSV');
      else if (!state.csvPreview) missing.push('Falta: visualizar a amostra');
      else if (!state.phoneColumn) missing.push('Falta: escolher a coluna de telefone');
      return missing;
    }
    return state.selectedContactIds.length === 0 ? ['Falta: selecionar pelo menos 1 contato'] : [];
  }
  if (state.step === 'message') {
    const idx = state.messageVariants.findIndex((v) => !v.trim());
    return idx >= 0 ? [`Falta: escrever o texto da variante ${idx + 1}`] : [];
  }
  return [];
}

function firstInvalidFieldId(state: CreateCampaignState): string | null {
  if (state.step === 'connection') {
    if (!state.connectionId) return 'campaign-connection';
    if (!state.name.trim()) return 'campaign-name';
    return null;
  }
  if (state.step === 'source') {
    if (state.sourceType === 'csv') {
      if (!state.csvFile || !state.csvPreview) return 'csv-dropzone';
      if (!state.phoneColumn) return 'phone-column';
      return null;
    }
    return state.selectedContactIds.length === 0 ? 'campaign-error-summary' : null;
  }
  if (state.step === 'message') {
    const idx = state.messageVariants.findIndex((v) => !v.trim());
    return idx >= 0 ? `variant-${idx + 1}` : null;
  }
  return null;
}

function isCreateDirty(state: CreateCampaignState): boolean {
  return Boolean(
    state.name.trim() ||
    state.connectionId ||
    state.csvFile ||
    state.csvPreview ||
    state.phoneColumn ||
    state.selectedContactIds.length > 0 ||
    state.messageVariants.some((v) => v.trim()) ||
    state.messageVariants.length !== 1
  );
}

function FieldErrorRow({ id, message }: { id: string; message: string }) {
  return (
    <p className="field-error" id={id}>
      <Icon name="warning" size={14} aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
}

const RecipientRow = memo(function RecipientRow({ recipient }: { recipient: CampaignRecipientDto }) {
  const statusIcon = recipient.status === 'sent' ? 'check' : recipient.status === 'sending' ? 'timer' : recipient.status === 'failed' ? 'warning' : 'clock';
  return (
    <article className="recipient-item">
      <div className="recipient-avatar" aria-hidden="true">{recipient.chatId.match(/[A-Za-z0-9]/)?.[0].toUpperCase() ?? '?'}</div>
      <div className="recipient-contact">
        <strong>{recipient.chatId}</strong>
        <span>{recipient.phone}</span>
      </div>
      <span className={`recipient-status ${recipient.status}`}>
        <Icon name={statusIcon} size={12} aria-hidden="true" />
        {RECIPIENT_STATUS_LABELS[recipient.status]}
      </span>
      <div className="recipient-meta">
        <span className="tabular-nums">{formatNumber(recipient.attempts)} {recipient.attempts === 1 ? 'tentativa' : 'tentativas'}</span>
        <span>{recipient.sentAt ? `Enviado em ${formatDate(recipient.sentAt)}` : 'Ainda não enviado'}</span>
      </div>
      {(recipient.renderedMessage ?? recipient.chosenVariant) && (
        <p className="recipient-message">{recipient.renderedMessage ?? recipient.chosenVariant}</p>
      )}
      {recipient.lastError && <p className="recipient-error">{recipient.lastError}</p>}
    </article>
  );
});

interface ConnectionStepState { connectionId: string | null; name: string; }
interface SourceStepState {
  sourceType: 'csv' | 'contacts';
  csvFile: File | null;
  csvPreview: { headers: string[]; rows: Record<string, string>[] } | null;
  phoneColumn: string | null;
  selectedContactIds: string[];
  contacts: ContactDto[];
}
interface MessageStepState { messageVariants: string[]; }
interface ReviewStepState { dailyLimit: string; timezone: string; }

function buildCreateState(
  step: CreateStepKey,
  connection: ConnectionStepState,
  source: SourceStepState,
  message: MessageStepState,
  review: ReviewStepState,
  error: string | null,
  busy: boolean,
): CreateCampaignState {
  return {
    step,
    connectionId: connection.connectionId,
    name: connection.name,
    sourceType: source.sourceType,
    dailyLimit: review.dailyLimit,
    timezone: review.timezone,
    messageVariants: message.messageVariants,
    csvFile: source.csvFile,
    csvPreview: source.csvPreview,
    phoneColumn: source.phoneColumn,
    selectedContactIds: source.selectedContactIds,
    contacts: source.contacts,
    error,
    busy,
  };
}

interface CreateCampaignState {
  step: 'connection' | 'source' | 'message' | 'review';
  connectionId: string | null;
  name: string;
  sourceType: 'csv' | 'contacts';
  dailyLimit: string;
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
  editing: { name?: string; dailyLimit?: string; messageVariants?: string[] } | null;
}

function renderInterpolatedPreview(template: string, csvRow?: Record<string, string>, contact?: ContactDto) {
  if (!template.trim()) return '(vazio)';
  const context = csvRow ?? (contact ? {
    nome: contact.name,
    telefone: contact.phone,
    email: contact.email,
    empresa: contact.company?.razao ?? '—',
  } : {});
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let key = 0;
  for (const match of template.matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)) {
    const start = match.index ?? 0;
    if (start > lastIndex) parts.push(template.slice(lastIndex, start));
    const column = match[1]!.trim();
    const value = context[column];
    parts.push(value !== undefined ? <mark key={key++} className="preview-substitution">{value}</mark> : match[0]);
    lastIndex = start + match[0].length;
  }
  if (lastIndex < template.length) parts.push(template.slice(lastIndex));
  return parts.length > 0 ? <>{parts}</> : '(vazio)';
}

/** CAMP-101: nome e offset derivados via Intl — sem lista literal com UTC fixo. */
const TIMEZONE_IDS = ['America/Sao_Paulo', 'America/Manaus', 'America/Belem', 'America/Fortaleza', 'America/Recife', 'America/Noronha', 'America/Campo_Grande', 'America/Cuiaba', 'America/Porto_Velho', 'America/Rio_Branco', 'America/Santarem', 'Atlantic/Noronha', 'UTC'];
function timezoneLabel(timezoneId: string): string {
  try {
    const offsetPart = new Intl.DateTimeFormat('pt-BR', { timeZone: timezoneId, timeZoneName: 'shortOffset' })
      .formatToParts(new Date())
      .find((p) => p.type === 'timeZoneName')?.value;
    const city = timezoneId.split('/').pop()?.replace(/_/g, ' ') ?? timezoneId;
    const pretty = city === 'UTC' ? 'UTC' : city.charAt(0).toUpperCase() + city.slice(1);
    return offsetPart ? `${pretty} (${offsetPart})` : pretty;
  } catch {
    return timezoneId;
  }
}
function timezoneOptions(current: string) {
  const ids = TIMEZONE_IDS.includes(current) ? TIMEZONE_IDS : [...TIMEZONE_IDS, current];
  return ids.map((id) => ({ id, label: timezoneLabel(id) }));
}

const DRAFT_STORAGE_KEY = 'avantcrm:campaign-draft';
interface CampaignDraft {
  step: CreateStepKey;
  connectionId: string | null;
  name: string;
  sourceType: 'csv' | 'contacts';
  dailyLimit: string;
  timezone: string;
  messageVariants: string[];
  phoneColumn: string | null;
  selectedContactIds: string[];
  csvFileName?: string | null;
}
function readCampaignDraft(): CampaignDraft | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CampaignDraft;
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch { return null; }
}
function isDraftDirty(draft: CampaignDraft | null): boolean {
  if (!draft) return false;
  return Boolean(draft.name.trim() || draft.connectionId || draft.phoneColumn || (draft.csvFileName ?? '') || draft.selectedContactIds.length > 0 || draft.messageVariants.some((v) => v.trim()) || draft.messageVariants.length !== 1);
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
      ariaLabel: (campaign: CampaignDto) => `Ver detalhes de ${campaign.name}`,
      icon: 'eye',
      variant: 'ghost',
      onClick: (campaign: CampaignDto) => openDetail(campaign.id),
    },
  ];
  if (canManage) {
    actions.push({
      key: 'pause',
      label: 'Pausar',
      ariaLabel: (campaign: CampaignDto) => `Pausar campanha ${campaign.name}`,
      icon: 'pause',
      variant: 'secondary',
      hidden: (campaign: CampaignDto) => campaign.status !== 'running',
      onClick: (campaign: CampaignDto) => { void handlePause(campaign.id); },
    });
    actions.push({
      key: 'resume',
      label: 'Retomar',
      ariaLabel: (campaign: CampaignDto) => `Retomar campanha ${campaign.name}`,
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
    render: (_, row) => {
      const value = row[h];
      if (!value) return <span aria-label="vazio">—</span>;
      return value;
    },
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
  const [pageError, setPageError] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  // CAMP-185: estado dividido por passo — digitar variante não re-renderiza tabelas.
  const [createStep, setCreateStep] = useState<CreateStepKey>('connection');
  /* Variante B: direção da troca de etapa do wizard (posta em goCreateStep). */
  const [createStepDir, setCreateStepDir] = useState<'next' | 'back'>('next');
  const [connectionStep, setConnectionStep] = useState<ConnectionStepState>({ connectionId: null, name: '' });
  const [sourceStep, setSourceStep] = useState<SourceStepState>({ sourceType: 'csv', csvFile: null, csvPreview: null, phoneColumn: null, selectedContactIds: [], contacts: [] });
  const [messageStep, setMessageStep] = useState<MessageStepState>({ messageVariants: [''] });
  const [reviewStep, setReviewStep] = useState<ReviewStepState>({ dailyLimit: '10', timezone: 'America/Sao_Paulo' });
  const [createError, setCreateError] = useState<string | null>(null);
  const [createBusy, setCreateBusy] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);
  const [variantUndo, setVariantUndo] = useState<{ text: string; index: number; label: string } | null>(null);
  const variantUndoTimer = useRef<number | undefined>(undefined);
  const removeVariantWithUndo = useCallback((idx: number, current: string[]) => {
    const removed = current[idx] ?? '';
    if (!removed.trim()) {
      setMessageStep((prev) => ({ messageVariants: prev.messageVariants.filter((_, i) => i !== idx) }));
      return;
    }
    setMessageStep((prev) => ({ messageVariants: prev.messageVariants.filter((_, i) => i !== idx) }));
    setVariantUndo({ text: removed, index: idx, label: `Variante ${idx + 1}` });
    if (variantUndoTimer.current) window.clearTimeout(variantUndoTimer.current);
    variantUndoTimer.current = window.setTimeout(() => setVariantUndo(null), 5000);
  }, []);
  const restoreVariantUndo = useCallback(() => {
    setVariantUndo((undo) => {
      if (!undo) return null;
      setMessageStep((prev) => {
        const arr = [...prev.messageVariants];
        arr.splice(Math.min(undo.index, arr.length), 0, undo.text);
        return { messageVariants: arr };
      });
      return null;
    });
    if (variantUndoTimer.current) window.clearTimeout(variantUndoTimer.current);
  }, []);
  const firstFieldRef = useRef<HTMLElement | null>(null);
  const createState: CreateCampaignState = useMemo(
    () => buildCreateState(createStep, connectionStep, sourceStep, messageStep, reviewStep, createError, createBusy),
    [createStep, connectionStep, sourceStep, messageStep, reviewStep, createError, createBusy],
  );
  const createStateRef = useRef(createState);
  createStateRef.current = createState;
  // Adaptador compatível: delega ao snapshot mais recente e só atualiza slices alterados
  // (preserva identidade — CSP-185: digitar variante não troca contacts/csvPreview).
  const setCreateState = useCallback<React.Dispatch<React.SetStateAction<CreateCampaignState>>>((action) => {
    const current = createStateRef.current;
    const next = typeof action === 'function' ? (action as (s: CreateCampaignState) => CreateCampaignState)(current) : action;
    if (next.step !== current.step) setCreateStep(next.step);
    if (next.connectionId !== current.connectionId || next.name !== current.name) {
      setConnectionStep((prev) => (prev.connectionId === next.connectionId && prev.name === next.name ? prev : { connectionId: next.connectionId, name: next.name }));
    }
    if (next.sourceType !== current.sourceType || next.csvFile !== current.csvFile || next.csvPreview !== current.csvPreview || next.phoneColumn !== current.phoneColumn || next.selectedContactIds !== current.selectedContactIds || next.contacts !== current.contacts) {
      setSourceStep((prev) => {
        const slice: SourceStepState = { sourceType: next.sourceType, csvFile: next.csvFile, csvPreview: next.csvPreview, phoneColumn: next.phoneColumn, selectedContactIds: next.selectedContactIds, contacts: next.contacts };
        return prev.sourceType === slice.sourceType && prev.csvFile === slice.csvFile && prev.csvPreview === slice.csvPreview && prev.phoneColumn === slice.phoneColumn && prev.selectedContactIds === slice.selectedContactIds && prev.contacts === slice.contacts ? prev : slice;
      });
    }
    if (next.messageVariants !== current.messageVariants) {
      setMessageStep((prev) => (prev.messageVariants === next.messageVariants ? prev : { messageVariants: next.messageVariants }));
    }
    if (next.dailyLimit !== current.dailyLimit || next.timezone !== current.timezone) {
      setReviewStep((prev) => (prev.dailyLimit === next.dailyLimit && prev.timezone === next.timezone ? prev : { dailyLimit: next.dailyLimit, timezone: next.timezone }));
    }
    if (next.error !== current.error) setCreateError(next.error);
    if (next.busy !== current.busy) setCreateBusy(next.busy);
  }, []);
  // CAMP-183: detalhe em useState reativo único tipado.
  const [detailState, setDetailState] = useState<CampaignDetailState>({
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
  const detailStateRef = useRef(detailState);
  detailStateRef.current = detailState;
  const updateDetail = useCallback((patch: Partial<CampaignDetailState> | ((prev: CampaignDetailState) => Partial<CampaignDetailState>)) => {
    setDetailState((prev) => ({ ...prev, ...(typeof patch === 'function' ? patch(prev) : patch) }));
  }, []);
  const [sortColumn, setSortColumn] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc' | null>(null);
  const [confirmDiscardCreate, setConfirmDiscardCreate] = useState(false);
  const [detailSuccess, setDetailSuccess] = useState<string | null>(null);
  const [detailSaveError, setDetailSaveError] = useState<string | null>(null);
  const detailReturnRef = useRef<{ scrollY: number; rowId: string | null } | null>(null);
  const createHistoryPushedRef = useRef(false);

  // CAMP-193: ordenação fica só em estado — ?sort= não é mais escrito nem lido.
  const handleSort = useCallback((column: string, direction: 'asc' | 'desc' | null) => {
    setSortColumn(column);
    setSortDirection(direction);
  }, []);

  // CAMP-192: persiste rascunho (sem File) a cada mudança textual do wizard.
  useEffect(() => {
    if (!createOpen) return;
    try {
      const draft: CampaignDraft = {
        step: createStep,
        connectionId: connectionStep.connectionId,
        name: connectionStep.name,
        sourceType: sourceStep.sourceType,
        dailyLimit: reviewStep.dailyLimit,
        timezone: reviewStep.timezone,
        messageVariants: messageStep.messageVariants,
        phoneColumn: sourceStep.phoneColumn,
        selectedContactIds: sourceStep.selectedContactIds,
        csvFileName: sourceStep.csvFile?.name ?? null,
      };
      sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } catch { /* sessão indisponível: rascunho é best-effort */ }
  }, [createOpen, createStep, connectionStep, sourceStep.csvFile, sourceStep.phoneColumn, sourceStep.selectedContactIds, sourceStep.sourceType, messageStep, reviewStep]);

  // CAMP-195: Back com wizard aberto = descarte confirmado (se sujo) ou fecha limpo.
  const createOpenRef = useRef(createOpen);
  createOpenRef.current = createOpen;
  const confirmDiscardCreateRef = useRef(confirmDiscardCreate);
  confirmDiscardCreateRef.current = confirmDiscardCreate;

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    setAttempt((v) => v + 1);
  }, []);

  const handleConnectionCreated = useCallback((connection: ChannelConnectionDto) => {
    setConnections((prev) => (prev ? [connection, ...prev.filter((c) => c.id !== connection.id)] : [connection]));
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    updateDetail({ loading: true, error: null, campaign: null, recipients: [], page: 1, total: 0 });
    try {
      const [campaign, recipientsPage] = await Promise.all([
        apiRequest<CampaignDto>(`/api/campaigns/${id}`),
        apiRequest<RecipientPage>(`/api/campaigns/${id}/recipients?page=1&pageSize=20`),
      ]);
      updateDetail({ campaign, recipients: recipientsPage.items, total: recipientsPage.total, loading: false });
    } catch (e) {
      updateDetail({ error: errorMessage(e), loading: false });
    }
  }, [updateDetail]);

  useEffect(() => {
    const controller = new AbortController();
    // CAMP-177 (parcial): GET /api/campaigns atual retorna array integral (sem page/total).
    // Contrato necessário p/ LEAD: GET /api/campaigns?page=&pageSize=&sort=&direction= → { items, total, page, pageSize }.
    // Cliente preparado: quando o endpoint paginar, trocar o fetch abaixo pelos params e remover o slice cliente.
    const CAMPAIGNS_PAGINATION_SUPPORTED = false;
    void CAMPAIGNS_PAGINATION_SUPPORTED;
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
      setDetailState({ campaign: null, recipients: [], loading: true, error: null, page: 1, pageSize: 20, total: 0, statusFilter: 'all', editing: null });
    }
  }, [searchParams, loadDetail]);

  const openDetail = useCallback((id: string) => {
    detailReturnRef.current = { scrollY: window.scrollY, rowId: id };
    const next = new URLSearchParams(searchParams);
    next.set('detail', id);
    setSearchParams(next, { replace: false });
  }, [searchParams, setSearchParams]);

  const closeDetail = useCallback(() => {
    const next = new URLSearchParams(searchParams);
    next.delete('detail');
    setSearchParams(next, { replace: true });
    const restore = detailReturnRef.current;
    if (restore) {
      requestAnimationFrame(() => {
        window.scrollTo(0, restore.scrollY);
        const row = restore.rowId ? document.querySelector<HTMLElement>(`[data-row-id="${CSS.escape(restore.rowId)}"]`) : null;
        row?.focus();
      });
    }
  }, [searchParams, setSearchParams]);

  const goCreateStep = useCallback((nextStep: CreateStepKey) => {
    setCreateStepDir(() => {
      const from = createSteps.findIndex((s) => s.key === createStateRef.current.step);
      const to = createSteps.findIndex((s) => s.key === nextStep);
      return to < from ? 'back' : 'next';
    });
    setCreateState((s) => ({ ...s, step: nextStep, error: null }));
    const next = new URLSearchParams(searchParams);
    next.set('step', STEP_URL_VALUES[nextStep]);
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const resetCreateSlices = useCallback(() => {
    setConnectionStep({ connectionId: null, name: '' });
    setSourceStep({ sourceType: 'csv', csvFile: null, csvPreview: null, phoneColumn: null, selectedContactIds: [], contacts: [] });
    setMessageStep({ messageVariants: [''] });
    setReviewStep({ dailyLimit: '10', timezone: 'America/Sao_Paulo' });
    setCreateError(null);
    setCreateBusy(false);
    setVariantUndo(null);
    setDraftRestored(false);
  }, []);

  const handleCreateOpen = useCallback(() => {
    const urlStep = STEP_KEY_BY_URL[searchParams.get('step') ?? ''] ?? null;
    resetCreateSlices();
    const draft = readCampaignDraft();
    if (draft && isDraftDirty(draft)) {
      setCreateStep(draft.step ?? urlStep ?? 'connection');
      setConnectionStep({ connectionId: draft.connectionId, name: draft.name });
      setSourceStep({ sourceType: draft.sourceType, csvFile: null, csvPreview: null, phoneColumn: draft.phoneColumn, selectedContactIds: draft.selectedContactIds, contacts: [] });
      setMessageStep({ messageVariants: draft.messageVariants?.length ? draft.messageVariants : [''] });
      setReviewStep({ dailyLimit: draft.dailyLimit || '10', timezone: draft.timezone || 'America/Sao_Paulo' });
      setDraftRestored(true);
    } else {
      setCreateStep(urlStep ?? 'connection');
    }
    setCreateOpen(true);
    // CAMP-195: wizard entra no histórico — Back fecha/descarte, não sai da página.
    if (!createHistoryPushedRef.current) {
      createHistoryPushedRef.current = true;
      window.history.pushState(null, '', `${window.location.pathname}${window.location.search ? window.location.search : ''}`);
    }
  }, [searchParams, resetCreateSlices]);

  // CAMP-195: popstate com wizard aberto trata como descarte confirmado (se sujo) ou fecha limpo.
  useEffect(() => {
    const onPop = () => {
      if (!createOpenRef.current) return;
      if (isCreateDirty(createStateRef.current) && !confirmDiscardCreateRef.current) {
        setConfirmDiscardCreate(true);
        window.history.pushState(null, '', window.location.href);
        return;
      }
      setConfirmDiscardCreate(false);
      setCreateOpen(false);
      createHistoryPushedRef.current = false;
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const handleCreateClose = useCallback(() => {
    if (isCreateDirty(createState) && !confirmDiscardCreate) {
      setConfirmDiscardCreate(true);
      return;
    }
    setConfirmDiscardCreate(false);
    setCreateOpen(false);
    createHistoryPushedRef.current = false;
    const next = new URLSearchParams(searchParams);
    next.delete('step');
    setSearchParams(next, { replace: true });
  }, [createState, confirmDiscardCreate, searchParams, setSearchParams]);

  const discardCreateAndClose = useCallback(() => {
    setConfirmDiscardCreate(false);
    setCreateOpen(false);
    createHistoryPushedRef.current = false;
    try { sessionStorage.removeItem(DRAFT_STORAGE_KEY); } catch { /* best-effort */ }
    const next = new URLSearchParams(searchParams);
    next.delete('step');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const nextStep = useCallback(() => {
    if (!canProceed(createState.step, createState)) {
      const targetId = firstInvalidFieldId(createState);
      if (targetId) {
        const el = document.getElementById(targetId);
        el?.focus();
      }
      return;
    }
    const targets: Partial<Record<CreateStepKey, CreateStepKey>> = { connection: 'source', source: 'message', message: 'review' };
    const target = targets[createState.step];
    if (target) goCreateStep(target);
  }, [createState, goCreateStep]);

  const prevStep = useCallback(() => {
    const targets: Partial<Record<CreateStepKey, CreateStepKey>> = { source: 'connection', message: 'source', review: 'message' };
    const target = targets[createState.step];
    if (target) goCreateStep(target);
  }, [createState.step, goCreateStep]);

  const handleCsvFileChange = useCallback((file: File | null) => {
    if (file && !(/\.csv$/i.test(file.name) || file.type === 'text/csv' || file.type === 'application/vnd.ms-excel')) {
      const extMatch = /\.([^.]+)$/.exec(file.name);
      const ext = extMatch ? `.${extMatch[1]}` : '';
      setCreateState((s) => ({ ...s, error: `Envie um arquivo .csv — o arquivo selecionado é ${ext || 'inválido'}` }));
      return;
    }
    setCreateState((s) => ({ ...s, csvFile: file, csvPreview: null, phoneColumn: null, error: null }));
  }, []);

  const handleCsvPreview = useCallback(async () => {
    const { csvFile } = createState;
    if (!csvFile) {
      setCreateState((s) => ({ ...s, error: 'Envie um arquivo CSV ou arraste-o para a área acima' }));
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
      // CAMP-178 (parcial): endpoint atual retorna lista integral — sem paginação no servidor.
      // Contrato necessário p/ LEAD: GET /api/contacts?page=&pageSize=&search= → { items, total, page, pageSize }.
      // Cliente preparado: params condicionais abaixo ficam dormentes até o endpoint paginar.
      const CONTACTS_PAGINATION_SUPPORTED = false;
      const contacts = await apiRequest<ContactDto[]>(CONTACTS_PAGINATION_SUPPORTED ? '/api/contacts?page=1&pageSize=100&search=' : '/api/contacts');
      setCreateState((s) => ({ ...s, contacts, busy: false }));
    } catch (e) {
      setCreateState((s) => ({ ...s, error: errorMessage(e), busy: false }));
    }
  }, []);

  const submitCampaign = useCallback(async () => {
    const { connectionId, name, sourceType, dailyLimit, timezone, messageVariants, csvFile, csvPreview, phoneColumn, selectedContactIds } = createState;
    const focusFirstInvalid = (step: CreateStepKey) => {
      const probe: CreateCampaignState = { ...createState, step };
      const targetId = firstInvalidFieldId(probe);
      if (targetId) document.getElementById(targetId)?.focus();
    };
    if (!connectionId || !name.trim()) {
      setCreateState((s) => ({ ...s, step: 'connection', error: 'Preencha nome e selecione conexão' }));
      const next = new URLSearchParams(searchParams);
      next.set('step', STEP_URL_VALUES.connection);
      setSearchParams(next, { replace: true });
      focusFirstInvalid('connection');
      return;
    }
    if (messageVariants.some((v) => !v.trim())) {
      const emptyIdx = messageVariants.findIndex((v) => !v.trim());
      setCreateState((s) => ({ ...s, step: 'message', error: `A variante ${emptyIdx + 1} está vazia — escreva um texto ou remova a variante` }));
      const next = new URLSearchParams(searchParams);
      next.set('step', STEP_URL_VALUES.message);
      setSearchParams(next, { replace: true });
      focusFirstInvalid('message');
      return;
    }
    if (sourceType === 'csv' && (!csvFile || !csvPreview || !phoneColumn)) {
      const msg = !csvFile
        ? 'Envie um arquivo CSV ou arraste-o para a área acima'
        : !csvPreview
          ? 'Falta: visualizar a amostra'
          : 'Escolha a coluna de telefone no CSV';
      setCreateState((s) => ({ ...s, step: 'source', error: msg }));
      const next = new URLSearchParams(searchParams);
      next.set('step', STEP_URL_VALUES.source);
      setSearchParams(next, { replace: true });
      focusFirstInvalid('source');
      return;
    }
    if (sourceType === 'contacts' && selectedContactIds.length === 0) {
      setCreateState((s) => ({ ...s, step: 'source', error: `Selecione pelo menos um contato na tabela abaixo para continuar (${formatNumber(selectedContactIds.length)} selecionados)` }));
      const next = new URLSearchParams(searchParams);
      next.set('step', STEP_URL_VALUES.source);
      setSearchParams(next, { replace: true });
      focusFirstInvalid('source');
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
        formData.append('dailyLimit', String(Math.max(1, Math.min(500, parseInt(dailyLimit) || 10))));
        formData.append('timezone', timezone);
        formData.append('messageVariants', JSON.stringify(messageVariants));
        result = await apiRequest<CreateCampaignResult>('/api/campaigns', { method: 'POST', body: formData });
      } else {
        result = await apiRequest<CreateCampaignResult>('/api/campaigns', {
          method: 'POST',
          body: { connectionId, name, sourceType: 'contacts', contactIds: selectedContactIds, dailyLimit: Math.max(1, Math.min(500, parseInt(dailyLimit) || 10)), timezone, messageVariants },
        });
      }
      setConfirmDiscardCreate(false);
      setCreateOpen(false);
      createHistoryPushedRef.current = false;
      try { sessionStorage.removeItem(DRAFT_STORAGE_KEY); } catch { /* best-effort */ }
      reload();
      const next = new URLSearchParams(searchParams);
      next.delete('step');
      next.set('detail', result.campaign.id);
      setSearchParams(next, { replace: false });
    } catch (e) {
      setCreateState((s) => ({ ...s, error: errorMessage(e), busy: false }));
      const targetId = firstInvalidFieldId(createState);
      if (targetId) document.getElementById(targetId)?.focus();
    }
  }, [createState, reload, searchParams, setSearchParams]);

  const handlePause = useCallback(async (id: string) => {
    try {
      await apiRequest<CampaignDto>(`/api/campaigns/${id}/pause`, { method: 'POST' });
      reload();
      if (detailId === id) {
        await loadDetail(id);
        setDetailSuccess('Campanha pausada.');
      }
    } catch (e) {
      const msg = errorMessage(e);
      if (detailId === id) updateDetail({ error: msg });
      setPageError(msg);
    }
  }, [reload, detailId, loadDetail, updateDetail]);

  const handleResume = useCallback(async (id: string) => {
    try {
      await apiRequest<CampaignDto>(`/api/campaigns/${id}/resume`, { method: 'POST' });
      reload();
      if (detailId === id) {
        await loadDetail(id);
        setDetailSuccess('Campanha retomada.');
      }
    } catch (e) {
      const msg = errorMessage(e);
      if (detailId === id) updateDetail({ error: msg });
      setPageError(msg);
    }
  }, [reload, detailId, loadDetail, updateDetail]);

  const campaignRowActions = useMemo(
    () => campaignRow_actions(canManage, openDetail, handlePause, handleResume),
    [canManage, openDetail, handlePause, handleResume],
  );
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
            <>
              <span className="blocked-badge" title={`Bloqueada até ${formatDate(campaign.blockedUntil)}`}>
                <Icon name="warning" size={14} aria-hidden="true" /> Bloqueada
              </span>
              <span className="blocked-until">até {formatDate(campaign.blockedUntil)}</span>
            </>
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
      render: (_, campaign) => <span className="tabular-nums">{formatNumber(campaign.dailyLimit)}</span>,
    },
    {
      key: 'todaySent',
      header: 'Hoje',
      align: 'numeric',
      render: (_, campaign) => (
        <span className="tabular-nums" style={{ color: campaign.today.sent >= campaign.dailyLimit ? 'var(--danger)' : 'inherit', fontWeight: campaign.today.sent >= campaign.dailyLimit ? 700 : 400 }}>
          {formatNumber(campaign.today.sent)} / {formatNumber(campaign.dailyLimit)}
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

  const handleUpdateCampaign = useCallback(async (id: string, patch: { name?: string; dailyLimit?: string; messageVariants?: string[] }) => {
    setDetailSaveError(null);
    try {
      await apiRequest<CampaignDto>(`/api/campaigns/${id}`, {
        method: 'PATCH',
        body: { ...patch, dailyLimit: patch.dailyLimit == null ? undefined : Math.max(1, Math.min(500, parseInt(patch.dailyLimit) || 10)) },
      });
      updateDetail({ editing: null });
      reload();
      if (detailId === id) await loadDetail(id);
      const savedName = patch.name?.trim() || detailStateRef.current.campaign?.name || '';
      const savedLimit = patch.dailyLimit != null ? Math.max(1, Math.min(500, parseInt(patch.dailyLimit) || 10)) : null;
      setDetailSuccess(savedLimit != null ? `Alterações salvas em ${savedName} — limite de ${formatNumber(savedLimit)} envios/dia.` : `Alterações salvas em ${savedName}.`);
    } catch (e) {
      const msg = errorMessage(e);
      setDetailSaveError(msg);
      updateDetail({ error: msg });
    }
  }, [reload, detailId, loadDetail, updateDetail]);

  const handleLoadMoreRecipients = useCallback(async () => {
    const { campaign, page, pageSize, statusFilter } = detailState;
    if (!campaign) return;
    const nextPageNumber = page + 1;
    updateDetail({ loading: true });
    try {
      const params = new URLSearchParams({ page: String(nextPageNumber), pageSize: String(pageSize) });
      if (statusFilter !== 'all') params.set('status', statusFilter);
      const nextPage = await apiRequest<RecipientPage>(`/api/campaigns/${campaign.id}/recipients?${params}`);
      const merged = [...detailState.recipients, ...nextPage.items];
      updateDetail({ recipients: merged, page: nextPageNumber, total: nextPage.total, loading: false });
      setDetailSuccess(`${formatNumber(merged.length)} de ${formatNumber(nextPage.total)} destinatários carregados.`);
    } catch (e) {
      updateDetail({ error: errorMessage(e), loading: false });
    }
  }, [detailState, updateDetail]);

  const statusCounts = useMemo(() => {
    const counts: Record<CampaignStatus, number> = { running: 0, paused: 0, finished: 0 };
    campaigns?.forEach((c) => counts[c.status]++);
    return counts;
  }, [campaigns]);

  // Count-up do resumo (600ms máx, só montagem/mudança; reduced-motion = direto).
  const animatedTotal = useAnimatedNumber(campaigns?.length ?? 0);

  if (loading && !campaigns) return <LoadingSkeleton variant="table" />;
  if (error && !campaigns) return <ErrorState message={error} onRetry={reload} />;

  return (
    <div className="campaigns-page">
      <section className="campaigns-summary" aria-label="Resumo de campanhas">
        <div>
          <div>
            <strong>{formatNumber(animatedTotal)}</strong>
            <span>{(campaigns?.length ?? 0) === 1 ? '1 campanha' : 'campanhas'}</span>
          </div>
        </div>
        <div className="campaign-status-counts">
          {(['running', 'paused', 'finished'] as CampaignStatus[]).map((status) => (
            <span key={status} className={`status-count ${status}`} title={STATUS_COUNT_TITLES[status]}>
              <span className="status-count-dot" aria-hidden="true" />
              <span className="status-count-label">{STATUS_COUNT_TITLES[status]}: <span className="tabular-nums">{formatNumber(statusCounts[status])}</span></span>
            </span>
          ))}
        </div>
      </section>
      <section className="panel campaigns-panel">
        <div className="panel-header">
          <div>
            {/* Intenção: nomear o painel/lista; a função ("disparos em massa") já está
                no subtítulo da topbar — repetir era ruído (cortado, limpeza 12/12). */}
            <h2>Campanhas</h2>
          </div>
          <div>
            <button className="button button-primary" type="button" onClick={handleCreateOpen} disabled={createOpen || !canManage} aria-disabled={!canManage || undefined}>
              <Icon name="plus" size={14} />Nova campanha
            </button>
            {!canManage && <p className="permission-note">Sem permissão para criar campanhas — é necessário ter permissão para gerenciar campanhas.</p>}
          </div>
        </div>
        {pageError && (
          <div className="inline-error" role="alert">
            <span>{pageError} Tente novamente ou verifique a conexão.</span>
            <span className="inline-error-actions">
              <button type="button" className="button button-primary" onClick={() => { setPageError(null); reload(); }}>
                Tentar novamente
              </button>
              <button type="button" onClick={() => setPageError(null)}>
                Dispensar
              </button>
            </span>
          </div>
        )}
        {!campaigns?.length ? (
          <div className="campaigns-empty-state">
            <EmptyState
              title="Nenhuma campanha ainda"
              description={canManage ? 'Crie sua primeira campanha para disparar mensagens via Baileygate.' : 'Você não tem permissão para criar campanhas. É necessário ter permissão para gerenciar campanhas.'}
              action={canManage ? <button className="button button-secondary" type="button" onClick={handleCreateOpen}><Icon name="plus" size={15} />Criar campanha</button> : <button className="button button-secondary" type="button" disabled aria-disabled="true"><Icon name="plus" size={15} />Criar campanha</button>}
            />
          </div>
        ) : (
          <DataTable<CampaignDto>
            columns={campaignColumns}
            rows={sortedCampaigns}
            getRowId={(c) => c.id}
            caption="Todas as campanhas"
            ariaLabel="Todas as campanhas"
            variant="operational"
            density="comfortable"
            stickyHeader
            stickyFirstColumn
            showColumnVisibility
            rowActions={campaignRowActions}
            onRowAction={(actionKey, campaign) => handleCampaignRowAction(actionKey, campaign, canManage, openDetail, handlePause, handleResume)}
            rowActionLabel="Ações"
            {...(sortColumn !== null ? { sortColumn } : {})}
            sortDirection={sortDirection}
            onSort={handleSort}
          />
        )}
      </section>

      {createOpen && (
        <Sheet
          open={createOpen}
          onClose={handleCreateClose}
          title="Nova campanha"
          testId="create-campaign-drawer"
          width="lg"
          key="create-campaign-sheet"
          initialFocusRef={firstFieldRef}
          footer={
            <>
              {confirmDiscardCreate && (
                <div className="unsaved-confirm" role="alertdialog" aria-label="Descartar alterações?">
                  <p>Descartar alterações? O que você digitou será perdido.</p>
                  <div className="unsaved-confirm-actions">
                    <button type="button" className="button button-secondary" onClick={() => setConfirmDiscardCreate(false)}>
                      Continuar editando
                    </button>
                    <button type="button" className="button button-primary" onClick={discardCreateAndClose}>
                      Descartar alterações
                    </button>
                  </div>
                </div>
              )}
              {!canProceed(createState.step, createState) && missingForStep(createState).length > 0 && (
                <ul className="wizard-missing" aria-live="polite">
                  {missingForStep(createState).map((line) => (
                    <li key={line}>
                      <Icon name="warning" size={14} aria-hidden="true" />
                      <span>{line}{createState.step === 'source' && createState.sourceType === 'contacts' ? ` (${formatNumber(createState.selectedContactIds.length)} selecionados)` : ''}</span>
                    </li>
                  ))}
                </ul>
              )}
              {createState.step !== 'connection' && (
                <button type="button" className="button button-secondary" onClick={prevStep} disabled={createState.busy}>
                  <Icon name="chevron-down" size={14} className="chevron-left" aria-hidden="true" />{STEP_PREV_LABEL[createState.step] ?? 'Voltar'}
                </button>
              )}
              {createState.step !== 'review' ? (
                <button type="button" className="button button-primary" onClick={nextStep} disabled={createState.busy || !canProceed(createState.step, createState)}>
                  {STEP_NEXT_LABEL[createState.step]}<Icon name="chevron-down" size={14} className="chevron-right" aria-hidden="true" />
                </button>
              ) : (
                <button type="button" className="button button-primary" onClick={() => { void submitCampaign(); }} disabled={createState.busy} aria-busy={createState.busy}>
                  {createState.busy ? <><span className="button-spinner" aria-hidden="true" />Criando…</> : <><Icon name="play" size={14} aria-hidden="true" />Criar campanha e iniciar envios</>}
                </button>
              )}
            </>
          }
        >
          <CreateCampaignSheet
            connections={connections ?? []}
            createState={createState}
            setCreateState={setCreateState}
            handleCsvFileChange={handleCsvFileChange}
            handleCsvPreview={handleCsvPreview}
            loadContactsForSelection={loadContactsForSelection}
            canManage={canManage}
            onConnectionCreated={handleConnectionCreated}
            onNavigateStep={(nextStep) => goCreateStep(nextStep)}
            stepDir={createStepDir}
            draftRestored={draftRestored}
            onDismissDraftRestored={() => setDraftRestored(false)}
            variantUndo={variantUndo}
            onRemoveVariant={(idx, current) => removeVariantWithUndo(idx, current)}
            onRestoreVariant={restoreVariantUndo}
            firstFieldRef={firstFieldRef}
          />
        </Sheet>
      )}

      {detailId && (
        <Sheet
          open={true}
          onClose={closeDetail}
          title={detailState.campaign?.name ?? ''}
          testId="campaign-detail-drawer"
          width="lg"
          key={`campaign-detail-sheet-${detailId}`}
          footer={detailState.campaign && canManage ? (
            detailState.editing ? (
              <button
                type="button"
                className="button button-primary"
                onClick={() => {
                  if (!detailState.editing || !detailState.campaign) return;
                  void handleUpdateCampaign(detailState.campaign.id, detailState.editing);
                }}
                disabled={detailState.loading}
                aria-busy={detailState.loading}
              >
                {detailState.loading ? <><span className="button-spinner" aria-hidden="true" />Salvando…</> : <><Icon name="check" size={14} aria-hidden="true" />Salvar alterações</>}
              </button>
            ) : detailState.campaign.status === 'running' ? (
              <button type="button" className="button button-primary" onClick={() => { void handlePause(detailState.campaign!.id); }} disabled={detailState.loading}>
                <Icon name="pause" size={14} />Pausar
              </button>
            ) : detailState.campaign.status === 'paused' ? (
              detailState.campaign.blockedUntil ? (
                <span className="strength-note" role="status">Falta: aguardar o desbloqueio em {formatDate(detailState.campaign.blockedUntil)}</span>
              ) : (
                <button type="button" className="button button-primary" onClick={() => { void handleResume(detailState.campaign!.id); }} disabled={detailState.loading}>
                  <Icon name="play" size={14} aria-hidden="true" />Retomar
                </button>
              )
            ) : null
          ) : null}
        >
          <CampaignDetailSheet
            campaign={detailState.campaign}
            recipients={detailState.recipients}
            loading={detailState.loading}
            error={detailState.error}
            total={detailState.total}
            page={detailState.page}
            pageSize={detailState.pageSize}
            statusFilter={detailState.statusFilter}
            setStatusFilter={(v: RecipientStatus | 'all') => updateDetail({ statusFilter: v, page: 1, recipients: [] })}
            onLoadMore={handleLoadMoreRecipients}
            editing={detailState.editing}
            setEditing={(v) => updateDetail({ editing: v })}
            onDismissError={() => { updateDetail({ error: null }); setDetailSaveError(null); }}
            saveError={detailSaveError}
            successMessage={detailSuccess}
            onDismissSuccess={() => setDetailSuccess(null)}
            connections={connections ?? []}
            canManage={canManage}
          />
        </Sheet>
      )}
    </div>
  );
}

interface CreateCampaignSheetProps {
  connections: ChannelConnectionDto[];
  createState: CreateCampaignState;
  setCreateState: React.Dispatch<React.SetStateAction<CreateCampaignState>>;
  handleCsvFileChange: (file: File | null) => void;
  handleCsvPreview: () => Promise<void>;
  loadContactsForSelection: () => Promise<void>;
  canManage: boolean;
  onConnectionCreated: (connection: ChannelConnectionDto) => void;
  onNavigateStep: (step: CreateStepKey) => void;
  stepDir: 'next' | 'back';
  draftRestored: boolean;
  onDismissDraftRestored: () => void;
  variantUndo: { text: string; index: number; label: string } | null;
  onRemoveVariant: (idx: number, current: string[]) => void;
  onRestoreVariant: () => void;
  firstFieldRef: React.RefObject<HTMLElement | null>;
}

function isStepValidForNavigation(stepKey: CreateStepKey, state: CreateCampaignState): boolean {
  if (stepKey === 'connection') return !!state.connectionId && !!state.name.trim();
  if (stepKey === 'source') {
    if (state.sourceType === 'csv') return !!state.csvFile && !!state.phoneColumn && !!state.csvPreview;
    return state.selectedContactIds.length > 0;
  }
  if (stepKey === 'message') return state.messageVariants.every((v) => v.trim().length > 0);
  return true;
}

function CreateCampaignSheet({
  connections,
  createState,
  setCreateState,
  handleCsvFileChange,
  handleCsvPreview,
  loadContactsForSelection,
  canManage,
  onConnectionCreated,
  onNavigateStep,
  stepDir,
  draftRestored,
  onDismissDraftRestored,
  variantUndo,
  onRemoveVariant,
  onRestoreVariant,
  firstFieldRef,
}: CreateCampaignSheetProps) {
  const [novaConexaoOpen, setNovaConexaoOpen] = useState(false);
  const [contactsTried, setContactsTried] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [clearConfirm, setClearConfirm] = useState(false);
  const csvFileInput = useRef<HTMLInputElement>(null);
  const { step, connectionId, name, sourceType, dailyLimit, timezone, messageVariants, csvFile, csvPreview, phoneColumn, selectedContactIds, contacts, error, busy } = createState;
  const selectedContactSet = useMemo(() => new Set(selectedContactIds), [selectedContactIds]);

  const connection = connections.find((c) => c.id === connectionId);
  const currentStepIndex = createSteps.findIndex((s) => s.key === step);

  const hasConnError = error != null && !connectionId;
  const hasNameError = error != null && !name.trim();
  const hasSourceError = error != null && step === 'source';
  const messageErrorIdx = messageVariants.findIndex((v) => !v.trim());
  const hasMessageError = error != null && step === 'message' && messageErrorIdx >= 0;

  const renderStepIndicator = () => (
    <ol className="step-indicator" aria-label="Progresso da criação da campanha">
      {createSteps.map((s, i) => {
        const isCompleted = i < currentStepIndex;
        const isActive = i === currentStepIndex;
        const label = s.label;
        const canNavigate = isCompleted && isStepValidForNavigation(s.key, createState) && !busy;
        return (
          <li key={s.key} {...(isActive ? { 'aria-current': 'step' as const } : {})} className={`step ${isCompleted ? 'completed' : ''} ${isActive ? 'active' : ''}`}>
            {canNavigate ? (
              <button type="button" className="step-nav-button" onClick={() => onNavigateStep(s.key)} aria-label={`Ir para ${label}`}>
                <span className="step-check"><Icon name="check" size={13} aria-hidden="true" /></span>
                <span className="step-label">{label}</span>
              </button>
            ) : isCompleted ? (
              <>
                <span className="step-check"><Icon name="check" size={13} aria-hidden="true" /></span>
                <span className="step-label">{label}</span>
              </>
            ) : (
              <>
                <span className="step-number" aria-hidden="true">{i + 1}</span>
                <span className="step-label">{label}</span>
              </>
            )}
          </li>
        );
      })}
    </ol>
  );

  const renderConnectionStep = () => (
    <div className="drawer-section">
      <div className="section-heading">
        <div><h3>Conexão</h3></div>
        {canManage && (
          <button type="button" className="button button-quiet" id="nova-conexao-button" onClick={() => setNovaConexaoOpen(true)}>
            <Icon name="plus" size={14} />{connections.length === 0 ? 'Criar primeira conexão' : 'Nova conexão'}
          </button>
        )}
      </div>
      {error && hasConnError && <div className="inline-error" id="campaign-error-summary" role="alert">{error}</div>}
      <div className="field">
        <label className="field-label" htmlFor="campaign-connection">Conexão Baileygate</label>
        <label className="select-field" htmlFor="campaign-connection">
          <span className="sr-only">Conexão</span>
          <select
            id="campaign-connection"
            name="connectionId"
            autoComplete="off"
          required
          ref={(el) => { firstFieldRef.current = el; }}
          aria-invalid={hasConnError || undefined}
          aria-describedby={hasConnError ? 'campaign-connection-error' : undefined}
          value={connectionId ?? ''}
            onChange={(e) => setCreateState((s) => ({ ...s, connectionId: e.target.value || null, error: e.target.value ? null : s.error }))}
            disabled={busy}
          >
            <option value="">Selecione uma conexão</option>
            {connections.map((c) => (
              <option key={c.id} value={c.id}>{c.name} ({c.instance})</option>
            ))}
          </select>
          <Icon name="chevron-down" size={14} aria-hidden="true" />
        </label>
        {hasConnError && <FieldErrorRow id="campaign-connection-error" message="Selecione a conexão" />}
      </div>
      <div className="field">
        <label className="field-label" htmlFor="campaign-name">Nome da campanha</label>
        <input
          id="campaign-name"
          name="name"
          autoComplete="off"
          spellCheck={false}
          maxLength={120}
          required
          aria-invalid={hasNameError || undefined}
          aria-describedby={hasNameError ? 'campaign-name-error' : undefined}
          className="text-input"
          type="text"
          value={name}
          onChange={(e) => setCreateState((s) => ({ ...s, name: e.target.value, error: e.target.value.trim() ? null : s.error }))}
          placeholder="Ex.: Promoção de fim de ano"
          disabled={busy}
        />
        {hasNameError && <FieldErrorRow id="campaign-name-error" message="Informe o nome da campanha" />}
        {name.length >= 100 && (
          <p className="name-counter tabular-nums" aria-live="polite">{formatNumber(name.length)}/120</p>
        )}
      </div>
    </div>
  );

  const renderSourceStep = () => (
    <div className="drawer-section">
      <div className="section-heading"><div><h3>Escolha a origem</h3></div></div>
      {error && <div className="inline-error" id="campaign-error-summary" role="alert">{error}</div>}
      <fieldset className="radio-group" style={{ border: 0, margin: 0, padding: 0 }}>
        <legend className="sr-only">Origem dos destinatários</legend>
        <label className={`radio-option${sourceType === 'csv' ? ' radio-option--selected' : ''}`} htmlFor="source-csv">
          <input
            id="source-csv"
            type="radio"
            name="sourceType"
            value="csv"
            checked={sourceType === 'csv'}
            aria-expanded={sourceType === 'csv'}
            onChange={() => setCreateState((s) => ({ ...s, sourceType: 'csv', csvPreview: null, phoneColumn: null }))}
            disabled={busy}
          />
          <span className="radio-content">
            <Icon name="download" size={16} aria-hidden="true" />
            <div><strong>Arquivo CSV</strong><span>Upload com coluna de telefone e variáveis</span></div>
          </span>
          {sourceType === 'csv' && <Icon name="check" size={13} className="radio-check" aria-hidden="true" />}
        </label>
        <label className={`radio-option${sourceType === 'contacts' ? ' radio-option--selected' : ''}`} htmlFor="source-contacts">
          <input
            id="source-contacts"
            type="radio"
            name="sourceType"
            value="contacts"
            checked={sourceType === 'contacts'}
            aria-expanded={sourceType === 'contacts'}
            onChange={() => { setContactsTried(true); setCreateState((s) => ({ ...s, sourceType: 'contacts' })); void loadContactsForSelection(); }}
            disabled={busy}
          />
          <span className="radio-content">
            <Icon name="contacts" size={16} aria-hidden="true" />
            <div><strong>Contatos existentes</strong><span>Selecione da base respeitando seu escopo</span></div>
          </span>
          {sourceType === 'contacts' && <Icon name="check" size={13} className="radio-check" aria-hidden="true" />}
        </label>
      </fieldset>

      {sourceType === 'csv' && (
        <div className="csv-upload-section">
          <div
            className={`csv-dropzone${dragOver ? ' drag-over' : ''}`}
            id="csv-dropzone"
            tabIndex={0}
            role="button"
            aria-label="Enviar arquivo CSV"
            aria-describedby="csv-dropzone-desc"
            onClick={() => csvFileInput.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                csvFileInput.current?.click();
              }
            }}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const dropped = e.dataTransfer.files?.[0] ?? null;
              if (dropped) handleCsvFileChange(dropped);
            }}
          >
            <label className="sr-only" htmlFor="csv-file">Arquivo CSV</label>
            <Icon name="download" size={20} aria-hidden="true" />
            <strong>Arquivo CSV</strong>
            <p id="csv-dropzone-desc">Envie um CSV com coluna de telefone e variáveis para interpolação (arquivo .csv)</p>
            {csvFile && <p className="strength-note">Arquivo selecionado: <strong>{csvFile.name}</strong></p>}
            <input
              id="csv-file"
              ref={csvFileInput}
              type="file"
              accept=".csv"
              className="sr-only"
              aria-label="Arquivo CSV"
              required={!csvFile}
              aria-invalid={hasSourceError && !csvFile ? true : undefined}
              onChange={(e) => handleCsvFileChange(e.target.files?.[0] ?? null)}
              disabled={busy}
            />
            {hasSourceError && !csvFile && <FieldErrorRow id="csv-file-error" message="Envie um arquivo CSV ou arraste-o para a área acima" />}
          </div>
          {csvFile && (
            <div className="field">
              <label className="field-label" htmlFor="phone-column">Coluna de telefone no CSV</label>
              <label className="select-field" htmlFor="phone-column">
                <span className="sr-only">Coluna de telefone</span>
                <select
                  id="phone-column"
                  name="phoneColumn"
                  autoComplete="off"
                  required
                  aria-invalid={hasSourceError && csvPreview && !phoneColumn ? true : undefined}
                  aria-describedby={hasSourceError && csvPreview && !phoneColumn ? 'phone-column-error' : undefined}
                  value={phoneColumn ?? ''}
                  onChange={(e) => setCreateState((s) => ({ ...s, phoneColumn: e.target.value || null, error: e.target.value ? null : s.error }))}
                  disabled={busy || !csvPreview}
                >
                  <option value="">Selecione a coluna de telefone</option>
                  {csvPreview?.headers.map((h) => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
                <Icon name="chevron-down" size={14} aria-hidden="true" />
              </label>
              {!csvPreview && <p className="field-hint">Falta: visualizar a amostra</p>}
              {hasSourceError && csvPreview && !phoneColumn && <FieldErrorRow id="phone-column-error" message="Escolha a coluna de telefone no CSV" />}
            </div>
          )}
          {csvFile && !csvPreview && (
            <button className="button button-secondary" type="button" onClick={() => { void handleCsvPreview(); }} disabled={busy} aria-busy={busy}>
              {busy ? <><span className="button-spinner" aria-hidden="true" />Visualizando…</> : <><Icon name="eye" size={14} aria-hidden="true" />Visualizar amostra</>}
            </button>
          )}
          {csvPreview && (
            <div className="csv-preview">
              <h4>Amostra (até 5 linhas)</h4>
              <DataTable<CsvPreviewRow>
                className="datatable--preserve-table"
                columns={csvPreviewColumns(csvPreview.headers)}
                rows={csvPreview.rows.slice(0, 5)}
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
        <div className="contacts-selection-section" aria-busy={busy}>
          {contacts.length === 0 && !busy && (
            <>
              <button className="button button-secondary" type="button" onClick={() => { setContactsTried(true); void loadContactsForSelection(); }} disabled={busy} aria-busy={busy}>
                {busy ? <><span className="button-spinner" aria-hidden="true" />Carregando contatos…</> : <><Icon name="refresh" size={14} aria-hidden="true" />Carregar contatos</>}
              </button>
              {contactsTried && !busy && (
                <p className="field-hint" role="status">Nenhum contato encontrado no seu escopo. Cadastre contatos ou peça a um administrador.</p>
              )}
            </>
          )}
          {busy && <div className="skeleton-layout skeleton-table" role="status" aria-label="Carregando…" />}
          {contacts.length > 0 && (
            <>
              <p className={`selection-hint${hasSourceError && selectedContactIds.length === 0 ? ' error' : ''}`} role="status" aria-live="polite">
                {formatNumber(selectedContactIds.length)} de {formatNumber(contacts.length)} selecionados
              </p>
              {clearConfirm ? (
                <div className="unsaved-confirm" role="alertdialog" aria-label="Limpar seleção?">
                  <p>Limpar {formatNumber(selectedContactIds.length)} contatos selecionados?</p>
                  <div className="unsaved-confirm-actions">
                    <button type="button" className="button button-secondary" onClick={() => setClearConfirm(false)}>Cancelar</button>
                    <button type="button" className="button button-primary" onClick={() => { setClearConfirm(false); setCreateState((s) => ({ ...s, selectedContactIds: [] })); }}>Limpar seleção</button>
                  </div>
                </div>
              ) : selectedContactIds.length > 0 ? (
                <button type="button" className="button button-quiet" onClick={() => setClearConfirm(true)} disabled={busy}>
                  Limpar seleção
                </button>
              ) : null}
              <DataTable<ContactDto>
                columns={contactsSelectionColumns}
                rows={contacts}
                getRowId={(c) => c.id}
                caption="Contatos disponíveis"
                ariaLabel="Seleção de contatos para a campanha"
                variant="selector"
                density="compact"
                selectedRowIds={selectedContactSet}
                onSelectionChange={(ids) => setCreateState((s) => ({ ...s, selectedContactIds: Array.from(ids), error: ids.size > 0 ? null : s.error }))}
                showPagination={false}
              />
            </>
          )}
        </div>
      )}

      <div className="field">
        <label className="field-label" htmlFor="daily-limit">Limite diário de envios</label>
        <input
          id="daily-limit"
          name="dailyLimit"
          inputMode="numeric"
          autoComplete="off"
          type="number"
          className="text-input"
          min="1"
          max="500"
          value={dailyLimit}
          onChange={(e) => setCreateState((s) => ({ ...s, dailyLimit: e.target.value }))}
          onBlur={(e) => {
            const v = Math.max(1, Math.min(500, parseInt(e.target.value) || 10));
            setCreateState((s) => ({ ...s, dailyLimit: String(v) }));
          }}
          disabled={busy}
        />
        <span className="field-hint">Máximo de <span className="tabular-nums">{formatNumber(500)}</span> envios por dia por campanha</span>
      </div>
      <div className="field">
        <label className="field-label" htmlFor="timezone">Fuso horário dos envios</label>
        <label className="select-field" htmlFor="timezone">
          <span className="sr-only">Fuso horário</span>
          <select id="timezone" name="timezone" autoComplete="off" value={timezone} onChange={(e) => setCreateState((s) => ({ ...s, timezone: e.target.value }))} disabled={busy}>
            {timezoneOptions(timezone).map((option) => (
              <option key={option.id} value={option.id}>{option.label}</option>
            ))}
          </select>
          <Icon name="chevron-down" size={14} />
        </label>
      </div>
    </div>
  );

  const renderMessageStep = () => (
    <div className="drawer-section step-content">
      <div className="section-heading"><div><h3>Variantes de mensagem</h3><p>Rotação aleatória entre variantes; {'{{coluna}}'} interpola dados da origem.</p></div></div>
      {error && <div className="inline-error" id="campaign-error-summary" role="alert">{error}</div>}
      <div className="variants-list">
        {messageVariants.map((variant, idx) => (
          <div key={idx} className="variant-item">
            <div className="field" style={{ flex: 1 }}>
              <label className="field-label" htmlFor={`variant-${idx + 1}`}>Variante {idx + 1}</label>
              <textarea
                id={`variant-${idx + 1}`}
                name={`messageVariant${idx + 1}`}
                autoComplete="off"
                spellCheck={false}
                required
                aria-invalid={hasMessageError && idx === messageErrorIdx ? true : undefined}
                aria-describedby={hasMessageError && idx === messageErrorIdx ? `variant-${idx + 1}-error` : 'message-interpolation-hint'}
                className="text-input"
                value={variant}
                onChange={(e) => setCreateState((s) => { const arr = [...s.messageVariants]; arr[idx] = e.target.value; return { ...s, messageVariants: arr, error: e.target.value.trim() && s.error?.includes('variante') ? null : s.error }; })}
                rows={3}
                placeholder="Olá {{nome}}, tudo bem?"
                disabled={busy}
              />
              <span className="field-hint" id="message-interpolation-hint">Ex.: “Olá {'{{nome}}'}, tudo bem?”</span>
              {hasMessageError && idx === messageErrorIdx && <FieldErrorRow id={`variant-${idx + 1}-error`} message={`A variante ${idx + 1} está vazia — escreva um texto ou remova a variante`} />}
            </div>
            {messageVariants.length > 1 && (
              <button className="icon-button bordered variant-remove" type="button" onClick={() => onRemoveVariant(idx, messageVariants)} disabled={busy || (messageVariants.length === 2 && !variant.trim() && messageVariants.some((v) => v.trim()))} aria-label={`Remover variante ${idx + 1}`}>
                <Icon name="trash" size={14} aria-hidden="true" />
              </button>
            )}
          </div>
        ))}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button className="button button-quiet variant-add" type="button" onClick={() => setCreateState((s) => ({ ...s, messageVariants: [...s.messageVariants, ''] }))} disabled={busy || messageVariants.length >= 5}>
            <Icon name="plus" size={14} aria-hidden="true" />Adicionar variante
          </button>
          <span className="field-hint tabular-nums">{formatNumber(messageVariants.length)}/5</span>
          {messageVariants.length >= 5 && <span className="field-hint">Limite de 5 variantes atingido</span>}
        </div>
        {messageVariants.length === 1 && !messageVariants[0]?.trim() && <p className="strength-note">Falta: manter ao menos 1 variante com texto</p>}
        {variantUndo && (
          <div className="variant-undo" role="status">
            <span>{variantUndo.label} removida</span>
            <button type="button" onClick={onRestoreVariant} aria-label={`Desfazer remoção da ${variantUndo.label}`}>Desfazer</button>
          </div>
        )}
      </div>
      <div className="message-preview" aria-live="polite" aria-label="Pré-visualização da mensagem">
        <h4>Pré-visualização da interpolação</h4>
        <p className="field-hint">{sourceType === 'csv' && csvPreview?.rows[0] ? 'Exemplo com a primeira linha da amostra.' : 'Exemplo — nenhuma linha de amostra disponível.'}</p>
        {messageVariants.map((variant, idx) => (
          <div key={idx} className="preview-item">
            <code>{renderInterpolatedPreview(variant, csvPreview?.rows[0], contacts[0])}</code>
          </div>
        ))}
      </div>
    </div>
  );

  const renderReviewStep = () => {
    const recipientCount = sourceType === 'csv' ? (csvPreview?.rows.length ?? 0) : selectedContactIds.length;
    const filledVariants = messageVariants.filter((v) => v.trim()).length;
    const limitValue = Math.max(1, Math.min(500, parseInt(dailyLimit) || 10));
    return (
    <div className="drawer-section step-content">
      <div className="section-heading"><div><h3>Revisão</h3></div></div>
      {error && <div className="inline-error" id="campaign-error-summary" role="alert">{error}</div>}
      <dl className="review-summary">
        <div><dt>Nome</dt><dd>{name || '—'}</dd></div>
        <div><dt>Conexão</dt><dd>{connection?.name ? `${connection.name}` : '—'}</dd></div>
        <div><dt>Origem</dt><dd>{sourceType === 'csv' ? `CSV — amostra de ${formatNumber(csvPreview?.rows.length ?? 0)} linhas, envio para o total do arquivo` : `Contatos (${formatNumber(selectedContactIds.length)} selecionados)`}</dd></div>
        <div><dt>Limite diário</dt><dd><span className="tabular-nums">{formatNumber(limitValue)}</span> envios/dia</dd></div>
        <div><dt>Fuso horário</dt><dd>{timezone}</dd></div>
        <div><dt>Variantes</dt><dd><span className="tabular-nums">{formatNumber(filledVariants)}</span> de <span className="tabular-nums">{formatNumber(messageVariants.length)}</span> preenchidas (máximo de <span className="tabular-nums">5</span>)</dd></div>
      </dl>
      <p className="review-consequence">
        Ao iniciar, a campanha envia até <span className="tabular-nums">{formatNumber(Math.min(limitValue, recipientCount))}</span> mensagens hoje para a conexão <strong>{connection?.name ?? '—'}</strong>
        {sourceType === 'csv' ? <> — amostra de <span className="tabular-nums">{formatNumber(csvPreview?.rows.length ?? 0)}</span> linhas; o envio usa o total do arquivo.</> : <> para <span className="tabular-nums">{formatNumber(recipientCount)}</span> destinatários selecionados.</>}
      </p>
    </div>
    );
  };

  return (
    <>
      {draftRestored && (
        <div className="draft-restored-note" role="status">
          <span>Rascunho restaurado — continue de onde parou.</span>{' '}
          <button type="button" className="button-quiet" onClick={onDismissDraftRestored} aria-label="Dispensar aviso de rascunho restaurado">Dispensar</button>
        </div>
      )}
      {renderStepIndicator()}
      {/* Variante B: key por etapa re-anima a troca; direção vem de
          createState.step vs. o índice anterior (180ms ease-out-expo). */}
      <div key={step} className={`sheet-step-enter${stepDir === 'back' ? ' sheet-step-enter--back' : ''}`}>
        {step === 'connection' && renderConnectionStep()}
        {step === 'source' && renderSourceStep()}
        {step === 'message' && renderMessageStep()}
        {step === 'review' && renderReviewStep()}
      </div>
      <NovaConexaoSheet
        open={novaConexaoOpen}
        onClose={() => setNovaConexaoOpen(false)}
        onSuccess={(connection) => {
          onConnectionCreated(connection);
          setCreateState((s) => ({ ...s, connectionId: connection.id, error: null }));
          // Não fecha aqui: o passo 2 (Parear) continua dentro do NovaConexaoSheet;
          // o fechamento vem de onClose dele (Parear depois) ou do sucesso.
        }}
        onConnected={(connection) => {
          onConnectionCreated(connection);
          setCreateState((s) => ({ ...s, connectionId: connection.id, error: null }));
        }}
        triggerId="nova-conexao-button"
      />
    </>
  );
}

interface CampaignDetailSheetProps {
  campaign: CampaignDto | null;
  recipients: CampaignRecipientDto[];
  loading: boolean;
  error: string | null;
  total: number;
  page: number;
  pageSize: number;
  statusFilter: RecipientStatus | 'all';
  setStatusFilter: (v: RecipientStatus | 'all') => void;
  onLoadMore: () => Promise<void>;
  editing: { name?: string; dailyLimit?: string; messageVariants?: string[] } | null;
  setEditing: (v: { name?: string; dailyLimit?: string; messageVariants?: string[] } | null) => void;
  onDismissError: () => void;
  saveError: string | null;
  successMessage: string | null;
  onDismissSuccess: () => void;
  connections: ChannelConnectionDto[];
  canManage: boolean;
}

function CampaignDetailSheet({
  campaign,
  recipients,
  loading,
  error,
  total,
  page,
  pageSize,
  statusFilter,
  setStatusFilter,
  onLoadMore,
  editing,
  setEditing,
  onDismissError,
  saveError,
  successMessage,
  onDismissSuccess,
  connections,
  canManage,
}: CampaignDetailSheetProps) {
  const [confirmDiscardEdit, setConfirmDiscardEdit] = useState(false);
  const [editVariantUndo, setEditVariantUndo] = useState<{ text: string; index: number; label: string } | null>(null);
  const editVariantUndoTimer = useRef<number | undefined>(undefined);
  if (!campaign) return null;

  const removeEditVariant = (idx: number) => {
    if (!editing?.messageVariants) return;
    const removed = editing.messageVariants[idx] ?? '';
    const nextVariants = editing.messageVariants.filter((_, i) => i !== idx);
    setEditing({ ...editing, messageVariants: nextVariants });
    if (removed.trim()) {
      setEditVariantUndo({ text: removed, index: idx, label: `Variante ${idx + 1}` });
      if (editVariantUndoTimer.current) window.clearTimeout(editVariantUndoTimer.current);
      editVariantUndoTimer.current = window.setTimeout(() => setEditVariantUndo(null), 5000);
    }
  };

  const connection = connections.find((c) => c.id === campaign.connectionId);

  const isEditDirty = editing != null && (
    (editing.name ?? '') !== campaign.name ||
    (editing.dailyLimit ?? String(campaign.dailyLimit ?? 10)) !== String(campaign.dailyLimit ?? 10) ||
    JSON.stringify(editing.messageVariants ?? []) !== JSON.stringify(campaign.messageVariants ?? [])
  );

  const handleCancelEdit = () => {
    if (isEditDirty) {
      setConfirmDiscardEdit(true);
      return;
    }
    setEditing(null);
  };

  return (
    <>
      {error && (
        <div className="inline-error" role="alert">
          <span>{error}{saveError ? ' Tente novamente.' : ''}</span>
          <button type="button" className="dismiss-error" onClick={onDismissError}>
            Dispensar
          </button>
        </div>
      )}
      {successMessage && (
        <div className="form-success" role="status">
          <span>{successMessage}</span>
          <button type="button" className="dismiss-error" onClick={onDismissSuccess}>
            Dispensar
          </button>
        </div>
      )}
      {loading && campaign && <div className="skeleton-layout skeleton-table" role="status" />}

      <div className="detail-meta">
        <span className="status-chip">{STATUS_LABELS[campaign.status]} · {connection?.name ?? '—'}</span>
        {campaign.blockedUntil && <span className="blocked-note">Bloqueada até {formatDate(campaign.blockedUntil)}</span>}
      </div>

      <div className="detail-stats">
        <div className={`stat-card${campaign.blockedUntil ? ' blocked' : ''}`}>
          <dt>Total</dt><dd className="tabular-nums">{formatNumber(campaign.stats?.total ?? 0)}</dd>
        </div>
        <div className="stat-card">
          <dt>Enviados</dt><dd className="tabular-nums">{formatNumber(campaign.stats?.sent ?? 0)}</dd>
        </div>
        <div className="stat-card">
          <dt>Falhou</dt><dd className="tabular-nums">{formatNumber(campaign.stats?.failed ?? 0)}</dd>
        </div>
        <div className="stat-card today">
          <dt>Hoje</dt><dd className="tabular-nums">{formatNumber(campaign.today?.sent ?? 0)} / {formatNumber(campaign.today?.limit ?? 0)} <span className={(campaign.today?.remaining ?? 0) <= 0 ? 'exhausted' : ''}>({formatNumber(campaign.today?.remaining ?? 0)} restantes)</span></dd>
          {(campaign.today?.remaining ?? 0) <= 0 && campaign.status === 'running' && <dd className="exhausted-note">Limite de hoje atingido</dd>}
        </div>
      </div>

      {!editing ? (
        <div className="detail-actions">
          {canManage && campaign.status !== 'finished' && (
            <button className="button button-quiet" type="button" onClick={() => setEditing({ name: campaign.name, dailyLimit: String(campaign.dailyLimit ?? 10), messageVariants: campaign.messageVariants })} disabled={loading}>
              <Icon name="edit" size={14} aria-hidden="true" />Editar
            </button>
          )}
        </div>
      ) : (
        <div className="edit-form">
          <div className="field">
            <label htmlFor="edit-name">Nome</label>
            <input id="edit-name" name="name" autoComplete="off" spellCheck={false} maxLength={120} className="text-input" type="text" value={editing.name ?? ''} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="edit-limit">Limite diário</label>
            <input id="edit-limit" name="dailyLimit" inputMode="numeric" autoComplete="off" className="text-input" type="number" min="1" max="500" value={editing.dailyLimit ?? ''} onChange={(e) => setEditing({ ...editing, dailyLimit: e.target.value })} onBlur={(e) => {
              const v = Math.max(1, Math.min(500, parseInt(e.target.value) || 10));
              setEditing({ ...editing, dailyLimit: String(v) });
            }} disabled={loading} />
          </div>
          <div className="field">
            <label>Variantes de mensagem</label>
            <div className="variants-list">
                {(editing.messageVariants ?? []).map((variant, idx) => (
                <div key={idx} className="variant-item">
                  <div className="field" style={{ flex: 1 }}>
                    <label htmlFor={`edit-variant-${idx + 1}`}>Variante {idx + 1}</label>
                    <textarea id={`edit-variant-${idx + 1}`} name={`messageVariant${idx + 1}`} autoComplete="off" spellCheck={false} className="text-input" value={variant} onChange={(e) => setEditing({ ...editing, messageVariants: editing.messageVariants!.map((v, i) => i === idx ? e.target.value : v) })} rows={2} />
                  </div>
                  {(editing.messageVariants ?? []).length > 1 && (
                    <button className="icon-button bordered variant-remove" type="button" onClick={() => removeEditVariant(idx)} aria-label={`Remover variante ${idx + 1}`}>
                      <Icon name="trash" size={14} aria-hidden="true" />
                    </button>
                  )}
                </div>
              ))}
              {editVariantUndo && (
                <div className="variant-undo" role="status">
                  <span>{editVariantUndo.label} removida</span>
                  <button type="button" onClick={() => { const undo = editVariantUndo; setEditVariantUndo(null); if (editVariantUndoTimer.current) window.clearTimeout(editVariantUndoTimer.current); if (!editing?.messageVariants) return; const arr = [...editing.messageVariants]; arr.splice(Math.min(undo.index, arr.length), 0, undo.text); setEditing({ ...editing, messageVariants: arr }); }} aria-label={`Desfazer remoção da ${editVariantUndo.label}`}>Desfazer</button>
                </div>
              )}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button className="button button-quiet variant-add" type="button" onClick={() => setEditing({ ...editing, messageVariants: [...(editing.messageVariants ?? []), ''] })} disabled={(editing.messageVariants ?? []).length >= 5}>
                  <Icon name="plus" size={14} aria-hidden="true" />Adicionar variante
                </button>
                <span className="field-hint tabular-nums">{formatNumber((editing.messageVariants ?? []).length)}/5</span>
                {(editing.messageVariants ?? []).length >= 5 && <span className="field-hint">Limite de 5 variantes atingido</span>}
              </div>
            </div>
          </div>
          {confirmDiscardEdit ? (
            <div className="unsaved-confirm" role="alertdialog" aria-label="Descartar alterações?">
              <p>Descartar alterações? O que você editou será perdido.</p>
              <div className="unsaved-confirm-actions">
                <button type="button" className="button button-secondary" onClick={() => setConfirmDiscardEdit(false)}>Continuar editando</button>
                <button type="button" className="button button-primary" onClick={() => { setConfirmDiscardEdit(false); setEditing(null); }}>Descartar alterações</button>
              </div>
            </div>
          ) : (
            <div className="edit-actions">
              <button className="button button-secondary" type="button" onClick={handleCancelEdit}>Cancelar</button>
            </div>
          )}
        </div>
      )}

      <div className="recipients-section">
        <div className="section-heading">
          <div><h3>Destinatários</h3><p>Exibindo <span className="tabular-nums">{formatNumber(recipients?.length ?? 0)}</span> de <span className="tabular-nums">{formatNumber(total)}</span></p></div>
          <div className="recipient-filters">
            <label className="field-label" htmlFor="recipient-status-filter">Filtrar por status</label>
            <label className="select-field compact-select">
              <span className="sr-only">Filtrar por status</span>
              <select id="recipient-status-filter" name="statusFilter" autoComplete="off" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as RecipientStatus | 'all')} disabled={loading} aria-busy={loading}>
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
          <div className="recipient-list" aria-busy={loading}>{recipients.map((r) => <RecipientRow key={r.id} recipient={r} />)}</div>
        )}
        {page * pageSize < total && campaign.status !== 'finished' && (
          <button className="button button-secondary load-more" type="button" onClick={() => { void onLoadMore(); }} disabled={loading} aria-busy={loading}>
            {loading ? <><span className="button-spinner" aria-hidden="true" />Carregando…</> : <>Carregar mais destinatários (<span className="tabular-nums">{formatNumber(recipients?.length ?? 0)} de {formatNumber(total)} carregados</span>)</>}
          </button>
        )}
      </div>
    </>
  );
}
