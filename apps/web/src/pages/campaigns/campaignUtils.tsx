import { memo } from 'react';
import type {
  CampaignDto, CampaignRecipientDto, ContactDto,
} from '@avantcrm/contracts';
import type { DataTableColumn, DataTableRowAction } from '../../components/DataTable';
import { Icon } from '../../components/Icon';
import { formatDate, formatNumber } from '../../lib/format';

/**
 * Constantes/helpers puros de Campanhas (extraídos de CampaignsPage na rodada 16):
 * labels de status, navegação das etapas de criação, validações de passo,
 * preview interpolado, timezones, rascunho em sessão e colunas/ações de tabela.
 * Sem estado de página aqui — quem chama decide quando usar.
 */

export type CampaignStatus = CampaignDto['status'];
export type RecipientStatus = CampaignRecipientDto['status'];

export const STATUS_LABELS: Record<CampaignStatus, string> = {
  running: 'Em execução',
  paused: 'Pausada',
  finished: 'Finalizada',
};

export const STATUS_COUNT_TITLES: Record<CampaignStatus, string> = {
  running: 'Em execução',
  paused: 'Pausadas',
  finished: 'Finalizadas',
};

export const RECIPIENT_STATUS_LABELS: Record<RecipientStatus, string> = {
  pending: 'Pendente',
  sending: 'Enviando',
  sent: 'Enviado',
  failed: 'Falhou',
};

export const createSteps = [
  { key: 'connection', label: 'Conexão' },
  { key: 'source', label: 'Origem' },
  { key: 'message', label: 'Mensagem' },
  { key: 'review', label: 'Revisão' },
] as const;

export type CreateStepKey = (typeof createSteps)[number]['key'];

export const STEP_URL_VALUES: Record<CreateStepKey, string> = {
  connection: 'conexao',
  source: 'origem',
  message: 'mensagem',
  review: 'revisao',
};

export const STEP_KEY_BY_URL: Record<string, CreateStepKey> = {
  conexao: 'connection',
  origem: 'source',
  mensagem: 'message',
  revisao: 'review',
};

export const STEP_NEXT_LABEL: Record<CreateStepKey, string> = {
  connection: 'Continuar para Origem',
  source: 'Continuar para Mensagem',
  message: 'Continuar para Revisão',
  review: '',
};

export const STEP_PREV_LABEL: Record<string, string> = {
  source: 'Voltar para Conexão',
  message: 'Voltar para Origem',
  review: 'Voltar para Mensagem',
};

/** Linhas "Falta: …" do passo atual — mesma fonte dos erros de submitCampaign. */
export function missingForStep(state: CreateCampaignState): string[] {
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

export function firstInvalidFieldId(state: CreateCampaignState): string | null {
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

export function isCreateDirty(state: CreateCampaignState): boolean {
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

export function FieldErrorRow({ id, message }: { id: string; message: string }) {
  return (
    <p className="field-error" id={id}>
      <Icon name="warning" size={14} aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
}

export const RecipientRow = memo(function RecipientRow({ recipient }: { recipient: CampaignRecipientDto }) {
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

export interface ConnectionStepState { connectionId: string | null; name: string; }
export interface SourceStepState {
  sourceType: 'csv' | 'contacts';
  csvFile: File | null;
  csvPreview: { headers: string[]; rows: Record<string, string>[] } | null;
  phoneColumn: string | null;
  selectedContactIds: string[];
  contacts: ContactDto[];
}
export interface MessageStepState { messageVariants: string[]; }
export interface ReviewStepState { dailyLimit: string; timezone: string; }

export function buildCreateState(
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

export interface CreateCampaignState {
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

export interface CampaignDetailState {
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

export function renderInterpolatedPreview(template: string, csvRow?: Record<string, string>, contact?: ContactDto) {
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
export const TIMEZONE_IDS = ['America/Sao_Paulo', 'America/Manaus', 'America/Belem', 'America/Fortaleza', 'America/Recife', 'America/Noronha', 'America/Campo_Grande', 'America/Cuiaba', 'America/Porto_Velho', 'America/Rio_Branco', 'America/Santarem', 'Atlantic/Noronha', 'UTC'];
export function timezoneLabel(timezoneId: string): string {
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
export function timezoneOptions(current: string) {
  const ids = TIMEZONE_IDS.includes(current) ? TIMEZONE_IDS : [...TIMEZONE_IDS, current];
  return ids.map((id) => ({ id, label: timezoneLabel(id) }));
}

export const DRAFT_STORAGE_KEY = 'avantcrm:campaign-draft';
export interface CampaignDraft {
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
export function readCampaignDraft(): CampaignDraft | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CampaignDraft;
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch { return null; }
}
export function isDraftDirty(draft: CampaignDraft | null): boolean {
  if (!draft) return false;
  return Boolean(draft.name.trim() || draft.connectionId || draft.phoneColumn || (draft.csvFileName ?? '') || draft.selectedContactIds.length > 0 || draft.messageVariants.some((v) => v.trim()) || draft.messageVariants.length !== 1);
}

export function canProceed(step: CreateCampaignState['step'], state: CreateCampaignState): boolean {
  if (step === 'connection') return !!state.connectionId && !!state.name.trim();
  if (step === 'source') {
    if (state.sourceType === 'csv') return !!state.csvFile && !!state.phoneColumn && !!state.csvPreview;
    return state.selectedContactIds.length > 0;
  }
  if (step === 'message') return state.messageVariants.every((v) => v.trim().length > 0);
  return true;
}

export const campaignRow_actions = (canManage: boolean, openDetail: (id: string) => void, handlePause: (id: string) => Promise<void>, handleResume: (id: string) => Promise<void>): DataTableRowAction<CampaignDto>[] => {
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

export const handleCampaignRowAction = (actionKey: string, campaign: CampaignDto, canManage: boolean, openDetail: (id: string) => void, handlePause: (id: string) => Promise<void>, handleResume: (id: string) => Promise<void>) => {
  const actions = campaignRow_actions(canManage, openDetail, handlePause, handleResume);
  const action = actions.find(a => a.key === actionKey);
  if (action?.onClick) action.onClick(campaign);
};

export type CsvPreviewRow = Record<string, string>;

export const csvPreviewColumns = (headers: string[]): DataTableColumn<CsvPreviewRow>[] =>
  headers.map((h) => ({
    key: h,
    header: h,
    render: (_, row) => {
      const value = row[h];
      if (!value) return <span aria-label="vazio">—</span>;
      return value;
    },
  }));

export const contactsSelectionColumns: DataTableColumn<ContactDto>[] = [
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

