import { memo, useMemo, useState } from 'react';
import type {
  AiAgentDto, CampaignDto, CampaignRecipientDto, ContactDto,
} from '@avantcrm/contracts';
import { DataTable } from '../../components/DataTable';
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
  generating: 'Gerando mensagens',
  awaiting_review: 'Aguardando revisão',
  running: 'Em execução',
  paused: 'Pausada',
  finished: 'Finalizada',
};

export const STATUS_COUNT_TITLES: Record<CampaignStatus, string> = {
  generating: 'Gerando',
  awaiting_review: 'Aguardando revisão',
  running: 'Em execução',
  paused: 'Pausadas',
  finished: 'Finalizadas',
};

export const RECIPIENT_STATUS_LABELS: Record<RecipientStatus, string> = {
  pending: 'Pendente',
  sending: 'Enviando',
  sent: 'Enviado',
  failed: 'Falhou',
  replied: 'Respondeu',
  awaiting_review: 'Aguardando revisão',
  rejected: 'Rejeitado',
  skipped: 'Ignorado',
};

/** Campanha só aparece como bloqueada quando o desbloqueio ainda está no futuro e ela não foi finalizada. */
export function isCampaignBlocked(campaign: Pick<CampaignDto, 'blockedUntil' | 'status'>, now: number = Date.now()): boolean {
  if (!campaign.blockedUntil || campaign.status === 'finished') return false;
  const until = new Date(campaign.blockedUntil).getTime();
  return !Number.isNaN(until) && until > now;
}

export const createSteps = [
  { key: 'connection', label: 'Conexão' },
  { key: 'source', label: 'Origem' },
  { key: 'message', label: 'Mensagem' },
  { key: 'config', label: 'Configuração' },
  { key: 'review', label: 'Revisão' },
] as const;

export type CreateStepKey = (typeof createSteps)[number]['key'];

export const STEP_URL_VALUES: Record<CreateStepKey, string> = {
  connection: 'conexao',
  source: 'origem',
  message: 'mensagem',
  config: 'configuracao',
  review: 'revisao',
};

export const STEP_KEY_BY_URL: Record<string, CreateStepKey> = {
  conexao: 'connection',
  origem: 'source',
  mensagem: 'message',
  configuracao: 'config',
  revisao: 'review',
};

export const STEP_NEXT_LABEL: Record<CreateStepKey, string> = {
  connection: 'Continuar para Origem',
  source: 'Continuar para Mensagem',
  message: 'Continuar para Configuração',
  config: 'Continuar para Revisão',
  review: '',
};

export const STEP_PREV_LABEL: Record<string, string> = {
  source: 'Voltar para Conexão',
  message: 'Voltar para Origem',
  review: 'Voltar para Mensagem',
};

/** Linhas "Falta: …" do passo atual — mesma fonte dos erros de submitCampaign. */
/** Validação do passo Mensagem conforme o modo: template exige variantes; IA exige agente + briefing. */
export function messageStepMissing(state: CreateCampaignState): string[] {
  if (state.sendMode === 'ai') {
    const missing: string[] = [];
    if (!state.aiAgentId) missing.push('Falta: escolher o agente de IA');
    if (!state.aiBriefing?.trim()) missing.push('Falta: descrever o objetivo da mensagem');
    return missing;
  }
  const idx = state.messageVariants.findIndex((v) => !v.trim());
  return idx >= 0 ? [`Falta: escrever o texto da variante ${idx + 1}`] : [];
}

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
  if (state.step === 'message') return messageStepMissing(state);
  if (state.step === 'config') {
    const missing: string[] = [];
    const { windowStartHour, windowEndHour } = state;
    if ((windowStartHour == null) !== (windowEndHour == null)) {
      missing.push('Falta: informe início e fim da janela comercial (ou deixe sem limite).');
      return missing;
    }
    if (windowStartHour != null && (windowEndHour ?? -1) <= windowStartHour) {
      missing.push('Falta: o fim da janela deve ser depois do início.');
    }
    return missing;
  }
  if (state.step === 'review') {
    return [];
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
    if (state.sendMode === 'ai') {
      if (!state.aiAgentId) return 'campaign-ai-agent-message';
      if (!state.aiBriefing?.trim()) return 'campaign-ai-briefing';
      return null;
    }
    const idx = state.messageVariants.findIndex((v) => !v.trim());
    return idx >= 0 ? `variant-${idx + 1}` : null;
  }
  if (state.step === 'review') {
    if ((state.windowStartHour == null) !== (state.windowEndHour == null)) {
      return state.windowStartHour == null ? 'campaign-window-start' : 'campaign-window-end';
    }
    if (state.windowStartHour != null && (state.windowEndHour ?? -1) <= state.windowStartHour) {
      return 'campaign-window-end';
    }
    return null;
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
    !!state.aiAgentId ||
    !!state.replyAiAgentId ||
    state.messageVariants.some((v) => v.trim()) ||
    state.messageVariants.length !== 1 ||
    state.startsAt != null ||
    state.windowStartHour != null ||
    state.windowEndHour != null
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

export interface RecipientRowProps {
  recipient: CampaignRecipientDto;
  isAiCampaign?: boolean;
  canReview?: boolean;
  onGenerate?: ((recipientId: string) => Promise<void>) | undefined;
  onReview?: ((recipientId: string, action: 'approve' | 'reject' | 'edit', message: string | undefined) => Promise<void>) | undefined;
}

export const RecipientRow = memo(function RecipientRow({ recipient, isAiCampaign = false, canReview = false, onGenerate, onReview }: RecipientRowProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const act = async (fn?: () => Promise<void>) => { if (busy) return; setBusy(true); try { await fn?.(); } finally { setBusy(false); } };
  const generatedText = recipient.aiMessage ?? recipient.renderedMessage ?? '';
  const canAct = canReview && recipient.status !== 'sent' && recipient.status !== 'sending' && recipient.status !== 'rejected';
  const statusIcon = recipient.status === 'sent' ? 'check' : recipient.status === 'sending' ? 'timer' : recipient.status === 'failed' ? 'warning' : 'clock';
  return (
    <article className="recipient-item">
      <div className="recipient-avatar" aria-hidden="true">{recipient.chatId.match(/[A-Za-z0-9]/)?.[0].toUpperCase() ?? '?'}</div>
      <div className="recipient-contact">
        {recipient.contactId ? (
          <a href={`/contacts?contato=${recipient.contactId}`} className="contact-link">
            <strong>Ver contato</strong>
          </a>
        ) : (
          <strong>{recipient.context?.nome ?? recipient.context?.name ?? recipient.chatId}</strong>
        )}
        <span>{recipient.phone}</span>
      </div>
      <span className={`recipient-status ${recipient.status}`}>
        <Icon name={statusIcon} size={12} aria-hidden="true" />
        {RECIPIENT_STATUS_LABELS[recipient.status]}
      </span>
      <div className="recipient-meta">
        <span className="tabular-nums">{formatNumber(recipient.attempts)} {recipient.attempts === 1 ? 'tentativa' : 'tentativas'}</span>
        <span>{recipient.sentAt ? `Enviado em ${formatDate(recipient.sentAt)}` : 'Ainda não enviado'}</span>
        {recipient.repliedAt && <span>Respondeu em {formatRepliedIn(recipient.sentAt, recipient.repliedAt)}</span>}
      </div>
      {(recipient.renderedMessage ?? recipient.chosenVariant) && (
        <p className="recipient-message">{recipient.renderedMessage ?? recipient.chosenVariant}</p>
      )}
      {recipient.lastError && <p className="recipient-error">{recipient.lastError}</p>}
      {isAiCampaign && canAct && onGenerate && onReview && (
        <div className="recipient-review">
          {editing ? (
            <>
              <label className="field-label" htmlFor={`review-${recipient.id}`}>Mensagem para {recipient.chatId}</label>
              <textarea id={`review-${recipient.id}`} className="text-input" rows={4} value={draft} onChange={(e) => setDraft(e.target.value)} disabled={busy} />
              <div className="recipient-review-actions">
                <button type="button" className="button button-primary" disabled={busy || !draft.trim()} onClick={() => void act(async () => { await onReview(recipient.id, 'edit', draft.trim()); setEditing(false); })}>Salvar e aprovar</button>
                <button type="button" className="button button-quiet" disabled={busy} onClick={() => setEditing(false)}>Cancelar</button>
              </div>
            </>
          ) : (
            <>
              <p className="recipient-review-hint">{generatedText ? 'Mensagem gerada — revise antes de aprovar.' : 'Nenhuma mensagem gerada ainda.'}</p>
              <div className="recipient-review-actions" role="group" aria-label={`Ações para ${recipient.chatId}`}>
                <button type="button" className="button button-quiet" disabled={busy} aria-busy={busy} onClick={() => void act(() => onGenerate(recipient.id))}>
                  <Icon name="refresh" size={13} aria-hidden="true" />{generatedText ? 'Regenerar' : 'Gerar com IA'}
                </button>
                <button type="button" className="button button-quiet" disabled={busy} onClick={() => { setDraft(generatedText); setEditing(true); }}>Editar</button>
                <button type="button" className="button button-primary" disabled={busy || !generatedText.trim()} onClick={() => void act(() => onReview(recipient.id, 'approve', undefined))}>
                  <Icon name="check" size={13} aria-hidden="true" />Aprovar
                </button>
                <button type="button" className="button button-quiet recipient-reject" disabled={busy} onClick={() => void act(() => onReview(recipient.id, 'reject', undefined))}>
                  <Icon name="close" size={13} aria-hidden="true" />Rejeitar
                </button>
              </div>
            </>
          )}
        </div>
      )}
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
export interface MessageStepState {
  messageVariants: string[];
  sendMode?: 'template' | 'ai';
  reviewMode?: 'required' | 'auto';
  aiBriefing?: string;
}
export interface ReviewStepState {
  dailyLimit: string;
  timezone: string;
  /** Agente que ESCREVE a mensagem (modo IA). */
  aiAgentId?: string | null;
  /** Agente de IA que responde automaticamente (qualquer modo). Nulo = sem respostas automáticas. */
  replyAiAgentId?: string | null;
  startsAt: string | null;
  windowStartHour: number | null;
  windowEndHour: number | null;
  /** Pular números cujo 1º dígito após DDI+DDD for 3 (maioria é fixo, sem WhatsApp). */
  skipLandlines: boolean;
}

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
    startsAt: review.startsAt,
    windowStartHour: review.windowStartHour,
    windowEndHour: review.windowEndHour,
    skipLandlines: review.skipLandlines,
    messageVariants: message.messageVariants,
    sendMode: message.sendMode ?? 'template',
    reviewMode: message.reviewMode ?? 'required',
    aiBriefing: message.aiBriefing ?? '',
    csvFile: source.csvFile,
    csvPreview: source.csvPreview,
    phoneColumn: source.phoneColumn,
    selectedContactIds: source.selectedContactIds,
    contacts: source.contacts,
    error,
    busy,
    aiAgentId: review.aiAgentId ?? null,
    replyAiAgentId: review.replyAiAgentId ?? null,
  };
}

export interface CreateCampaignState {
  step: 'connection' | 'source' | 'message' | 'config' | 'review';
  connectionId: string | null;
  name: string;
  sourceType: 'csv' | 'contacts';
  dailyLimit: string;
  timezone: string;
  messageVariants: string[];
  sendMode?: 'template' | 'ai';
  reviewMode?: 'required' | 'auto';
  aiBriefing?: string;
  startsAt: string | null;
  windowStartHour: number | null;
  windowEndHour: number | null;
  skipLandlines: boolean;
  csvFile: File | null;
  csvPreview: { headers: string[]; rows: Record<string, string>[] } | null;
  phoneColumn: string | null;
  selectedContactIds: string[];
  contacts: ContactDto[];
  error: string | null;
  busy: boolean;
  aiAgentId?: string | null;
  replyAiAgentId?: string | null;
}

export type { AiAgentDto };

export interface CampaignDetailState {
  campaign: CampaignDto | null;
  recipients: CampaignRecipientDto[];
  loading: boolean;
  error: string | null;
  page: number;
  pageSize: number;
  total: number;
  statusFilter: RecipientStatus | 'all';
  editing: { name?: string; dailyLimit?: string; messageVariants?: string[]; aiAgentId?: string | null; replyAiAgentId?: string | null; sendMode?: 'template' | 'ai'; reviewMode?: 'required' | 'auto'; aiBriefing?: string | null; startsAt?: string | null; windowStartHour?: number | null; windowEndHour?: number | null } | null;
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

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Texto legível da linha "Envio" do resumo de revisão. */
export function reviewScheduleText(state: {
  startsAt: string | null;
  windowStartHour: number | null;
  windowEndHour: number | null;
  timezone: string;
}): string {
  const { startsAt, windowStartHour, windowEndHour, timezone } = state;
  const hasWindow = windowStartHour != null && windowEndHour != null;
  const windowText = hasWindow ? `${pad2(windowStartHour)}h–${pad2(windowEndHour)}h` : null;
  if (!startsAt) {
    return windowText ? `Imediato, ${windowText} (${timezone})` : 'Imediato';
  }
  const scheduled = `Agendada para ${formatScheduleDayTime(startsAt)}`;
  if (!windowText) return `${scheduled} · sem limite de horário`;
  return `${scheduled}, ${windowText}`;
}

export function formatScheduleDayTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/** Diferença sentAt → repliedAt formatada de forma humana (s / min / h / dias). */
export function formatRepliedIn(sentAt: string | null, repliedAt: string | null): string | null {
  if (!sentAt || !repliedAt) return null;
  const seconds = Math.max(0, Math.round((new Date(repliedAt).getTime() - new Date(sentAt).getTime()) / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h`;
  return `${Math.round(hours / 24)} dias`;
}

export interface CampaignScheduleBadge {
  key: 'agendada' | 'fora-horario';
  label: string;
}

function currentHourInTimezone(timezone: string, now: number): number {
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: timezone, hour: 'numeric', hour12: false }).formatToParts(new Date(now));
    const hour = parts.find((p) => p.type === 'hour')?.value;
    return hour != null ? parseInt(hour, 10) : new Date(now).getHours();
  } catch {
    return new Date(now).getHours();
  }
}

/** Badge derivada do agendamento/janela da campanha, reutilizando status-badge. */
export function campaignScheduleBadge(campaign: CampaignDto, now: number = Date.now()): CampaignScheduleBadge | null {
  if (campaign.startsAt) {
    const startsAt = new Date(campaign.startsAt).getTime();
    if (!Number.isNaN(startsAt) && startsAt > now) return { key: 'agendada', label: 'Agendada' };
  }
  const { windowStartHour, windowEndHour, timezone } = campaign;
  if (windowStartHour != null && windowEndHour != null) {
    const hour = currentHourInTimezone(timezone, now);
    if (hour < windowStartHour || hour >= windowEndHour) {
      return { key: 'fora-horario', label: 'Fora do horário' };
    }
  }
  return null;
}

export const WINDOW_PRESETS: Array<{ label: string; start: number; end: number }> = [
  { label: 'Comercial (8h–18h)', start: 8, end: 18 },
  { label: '9h–17h', start: 9, end: 17 },
  { label: '8h–20h', start: 8, end: 20 },
];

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
  sendMode?: 'template' | 'ai';
  reviewMode?: 'required' | 'auto';
  aiBriefing?: string;
  aiAgentId?: string | null;
  replyAiAgentId?: string | null;
  startsAt?: string | null;
  windowStartHour?: number | null;
  windowEndHour?: number | null;
  skipLandlines?: boolean;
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
  return Boolean(draft.name.trim() || draft.connectionId || draft.phoneColumn || (draft.csvFileName ?? '') || draft.selectedContactIds.length > 0 || draft.messageVariants.some((v) => v.trim()) || draft.messageVariants.length !== 1 || draft.skipLandlines === true);
}

export function isMessageStepValid(state: CreateCampaignState): boolean {
  return messageStepMissing(state).length === 0;
}

export function canProceed(step: CreateCampaignState['step'], state: CreateCampaignState): boolean {
  if (step === 'connection') return !!state.connectionId && !!state.name.trim();
  if (step === 'source') {
    if (state.sourceType === 'csv') return !!state.csvFile && !!state.phoneColumn && !!state.csvPreview;
    return state.selectedContactIds.length > 0;
  }
  if (step === 'message') return isMessageStepValid(state);
  if (step === 'config') return missingForStep(state).length === 0;
  if (step === 'review') return missingForStep(state).length === 0;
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

// RecipientTable - replaces card-based RecipientRow list with DataTable
export interface RecipientTableProps {
  recipients: CampaignRecipientDto[];
  loading: boolean;
  isAiCampaign: boolean;
  canReview: boolean;
  onGenerate?: (recipientId: string) => Promise<void>;
  onReview?: (recipientId: string, action: 'approve' | 'reject' | 'edit', message?: string) => Promise<void>;
  aiAgents?: AiAgentDto[];
  total: number;
  page: number;
  pageSize: number;
  statusFilter: RecipientStatus | 'all';
  setStatusFilter: (v: RecipientStatus | 'all') => void;
  onLoadMore: () => Promise<void>;
}

function renderStatusBadge(status: RecipientStatus) {
  const labels: Record<RecipientStatus, string> = {
    pending: 'Pendente',
    sending: 'Enviando',
    sent: 'Enviado',
    failed: 'Falhou',
    replied: 'Respondeu',
    awaiting_review: 'Aguardando revisão',
    rejected: 'Rejeitado',
    skipped: 'Ignorado',
  };
  return (
    <span className={`status-badge ${status}`}>{labels[status]}</span>
  );
}

interface RenderActionsProps {
  isAiCampaign: boolean;
  canReview: boolean;
  onGenerate?: (recipientId: string) => Promise<void>;
  onReview?: (recipientId: string, action: 'approve' | 'reject' | 'edit', message?: string) => Promise<void>;
}

function renderActions(recipient: CampaignRecipientDto, props: RenderActionsProps) {
  const { isAiCampaign, canReview, onGenerate, onReview } = props;
  if (!isAiCampaign || !canReview) return null;
  
  const generatedText = recipient.aiMessage ?? recipient.renderedMessage ?? '';
  const canAct = recipient.status !== 'sent' && recipient.status !== 'sending' && recipient.status !== 'rejected';
  
  if (!canAct) return null;
  
  // For awaiting_review status, show approve/reject/edit actions
  if (recipient.status === 'awaiting_review') {
    return (
      <div className="recipient-table-actions" role="group" aria-label={`Ações para ${recipient.chatId}`}>
        <button
          type="button"
          className="button button-quiet"
          title="Editar mensagem"
          onClick={() => onReview?.(recipient.id, 'edit', recipient.aiMessage ?? '')}
        >
          <Icon name="edit" size={14} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="button button-primary"
          title="Aprovar e enviar"
          onClick={() => onReview?.(recipient.id, 'approve')}
        >
          <Icon name="check" size={14} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="button button-quiet recipient-reject"
          title="Rejeitar"
          onClick={() => onReview?.(recipient.id, 'reject')}
        >
          <Icon name="close" size={14} aria-hidden="true" />
        </button>
      </div>
    );
  }
  
  // For pending/failed status in AI campaigns, show generate action
  if ((recipient.status === 'pending' || recipient.status === 'failed') && onGenerate) {
    return (
      <div className="recipient-table-actions" role="group" aria-label={`Ações para ${recipient.chatId}`}>
        <button
          type="button"
          className="button button-quiet"
          title={generatedText ? 'Regenerar com IA' : 'Gerar com IA'}
          onClick={() => onGenerate(recipient.id)}
        >
          <Icon name="spark" size={14} aria-hidden="true" />
        </button>
      </div>
    );
  }
  
  return null;
}

// Expandable error display for WhatsApp errors
function WhatsAppErrorDisplay({ error }: { error: string }) {
  const [expanded, setExpanded] = useState(false);
  const formatted = formatWhatsAppError(error);
  return (
    <div className="whatsapp-error-display">
      <p className="recipient-table-error">{formatted.short}</p>
      {formatted.technical && formatted.technical !== formatted.short && (
        <button
          type="button"
          className="error-expand-toggle"
          onClick={() => setExpanded(!expanded)}
          aria-expanded={expanded}
          aria-controls={`error-detail-${error.slice(0, 20)}`}
        >
          {expanded ? 'Ocultar detalhes' : 'Ver detalhes'}
        </button>
      )}
      {formatted.technical && formatted.technical !== formatted.short && expanded && (
        <pre className="error-technical-detail" id={`error-detail-${error.slice(0, 20)}`}>
          {formatted.technical}
        </pre>
      )}
    </div>
  );
}

export function RecipientTable({
  recipients,
  loading,
  isAiCampaign,
  canReview,
  onGenerate,
  onReview,
  total,
  statusFilter,
  setStatusFilter,
}: RecipientTableProps) {
  const columns = useMemo((): DataTableColumn<CampaignRecipientDto>[] => [
    {
      key: 'contact',
      header: 'Destinatário',
      sticky: true,
      sortable: true,
      render: (_, recipient) => (
        <div className="recipient-table-contact">
          {recipient.contactId ? (
            <a href={`/contacts?contato=${recipient.contactId}`} className="contact-link">
              <strong>{recipient.context?.nome ?? recipient.context?.name ?? recipient.chatId}</strong>
            </a>
          ) : (
            <strong>{recipient.context?.nome ?? recipient.context?.name ?? recipient.chatId}</strong>
          )}
          <span className="recipient-table-phone">{recipient.phone}</span>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      align: 'center',
      render: (_, recipient) => renderStatusBadge(recipient.status),
    },
    {
      key: 'attempts',
      header: 'Tentativas',
      align: 'center',
      render: (_, recipient) => (
        <span className="tabular-nums">{formatNumber(recipient.attempts)} {recipient.attempts === 1 ? 'tentativa' : 'tentativas'}</span>
      ),
    },
    {
      key: 'sentAt',
      header: 'Enviado em',
      align: 'center',
      render: (_, recipient) => recipient.sentAt ? formatDate(recipient.sentAt) : '—',
    },
    {
      key: 'repliedAt',
      header: 'Respondeu',
      align: 'center',
      render: (_, recipient) => recipient.repliedAt ? formatRepliedIn(recipient.sentAt, recipient.repliedAt) : '—',
    },
    {
      key: 'message',
      header: 'Mensagem',
      render: (_, recipient) => (
        <p className="recipient-table-message">
          {recipient.aiMessage ?? recipient.renderedMessage ?? recipient.chosenVariant ?? (isAiCampaign ? '—' : recipient.chosenVariant ?? '—')}
        </p>
      ),
    },
    {
      key: 'error',
      header: 'Erro',
      render: (_, recipient) => recipient.lastError ? (
        <WhatsAppErrorDisplay error={recipient.lastError} />
      ) : null,
    },
    {
      key: 'actions',
      header: 'Ações',
      align: 'center',
      width: isAiCampaign ? 160 : 80,
      render: (_, recipient) => renderActions(recipient, {
        isAiCampaign,
        canReview,
        ...(onGenerate ? { onGenerate } : {}),
        ...(onReview ? { onReview } : {}),
      }),
    },
  ], [isAiCampaign, canReview, onGenerate, onReview]);

  return (
    <div className="recipients-table-section">
      <DataTable<CampaignRecipientDto>
        columns={columns}
        rows={recipients}
        getRowId={(r: CampaignRecipientDto) => r.id}
        caption="Destinatários da campanha"
        ariaLabel="Destinatários da campanha"
        variant="operational"
        density="comfortable"
        stickyHeader
        stickyFirstColumn
        loading={loading}
      />
      <div className="recipient-table-footer">
        <div className="recipient-filters">
          <label className="field-label" htmlFor="recipient-status-filter">Filtrar por status</label>
          <label className="select-field compact-select">
            <span className="sr-only">Filtrar por status</span>
            <select
              id="recipient-status-filter"
              name="statusFilter"
              autoComplete="off"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as RecipientStatus | 'all')}
              disabled={loading}
              aria-busy={loading}
            >
              <option value="all">Todos</option>
              <option value="pending">Pendente</option>
              <option value="awaiting_review">Aguardando revisão</option>
              <option value="sending">Enviando</option>
              <option value="sent">Enviado</option>
              <option value="failed">Falhou</option>
              <option value="skipped">Ignorado</option>
              <option value="rejected">Rejeitado</option>
            </select>
            <Icon name="chevron-down" size={14} />
          </label>
        </div>
        <p className="name-counter">Exibindo <span className="tabular-nums">{formatNumber(recipients?.length ?? 0)}</span> de <span className="tabular-nums">{formatNumber(total)}</span></p>
      </div>
    </div>
  );
}

// Human-readable WhatsApp error formatter
export interface FormattedError {
  short: string;
  technical: string;
}

export function formatWhatsAppError(rawError: string): FormattedError {
  const error = rawError?.trim() ?? '';
  
  // UNREACHABLE_TARGET - terminal failure, no retry
  if (/UNREACHABLE_TARGET/i.test(error)) {
    return {
      short: 'Número não existe no WhatsApp',
      technical: error,
    };
  }
  
  // Rate limiting / 429
  if (/429|rate.?limit|too.?many.?requests/i.test(error)) {
    return {
      short: 'Limite de envios atingido. Tentando novamente automaticamente.',
      technical: error,
    };
  }
  
  // Connection / network errors
  if (/ECONNREFUSED|ENOTFOUND|ETIMEDOUT|timeout|network|connection.?refused/i.test(error)) {
    return {
      short: 'Falha de conexão com o WhatsApp. Tentando novamente.',
      technical: error,
    };
  }
  
  // Authentication / auth errors
  if (/401|403|unauthorized|forbidden|invalid.?token|auth/i.test(error)) {
    return {
      short: 'Erro de autenticação. Verifique a conexão do canal.',
      technical: error,
    };
  }
  
  // Quota / limit errors
  if (/quota|limit.?exceeded|daily.?limit|mensagens.?por.?dia/i.test(error)) {
    return {
      short: 'Limite diário de mensagens atingido.',
      technical: error,
    };
  }
  
  // Media / format errors
  if (/media|format|unsupported|invalid.?message/i.test(error)) {
    return {
      short: 'Formato de mensagem não suportado.',
      technical: error,
    };
  }
  
  // Blocked / spam
  if (/blocked|spam|policy|violation|banned/i.test(error)) {
    return {
      short: 'Número bloqueado ou violação de política do WhatsApp.',
      technical: error,
    };
  }
  
  // Generic 422 errors
  if (/422|unprocessable/i.test(error)) {
    return {
      short: 'Erro ao processar a mensagem.',
      technical: error,
    };
  }
  
  // Generic 5xx errors
  if (/500|502|503|504|server.?error/i.test(error)) {
    return {
      short: 'Erro temporário do WhatsApp. Tentando novamente.',
      technical: error,
    };
  }
  
  // Fallback - return shortened error
  const short = error.length > 80 ? error.slice(0, 77) + '…' : error;
  return {
    short: short || 'Erro desconhecido',
    technical: error !== short ? error : '',
  };
}

