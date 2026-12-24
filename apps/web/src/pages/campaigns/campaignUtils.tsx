import { memo, useState } from 'react';
import type { CampaignDto, CampaignRecipientDto } from '@avantcrm/contracts';
import { Icon } from '../../components/Icon';

/**
 * Helpers puros e componentes de linha de destinatário do protótipo Campanhas
 * (local://paste-1.md), mapeados para o contrato real de CampaignDto.
 */

type CampaignStatus = CampaignDto['status'];
export type RecipientStatus = CampaignRecipientDto['status'];

export const STATUS_LABELS: Record<CampaignStatus, string> = {
  generating: 'Gerando',
  awaiting_review: 'Aguardando revisão',
  running: 'Em execução',
  paused: 'Pausada',
  finished: 'Finalizada',
};

const RECIPIENT_STATUS_LABELS: Record<RecipientStatus, string> = {
  pending: 'Pendente',
  sending: 'Enviando',
  sent: 'Enviado',
  replied: 'Respondeu',
  failed: 'Falhou',
  awaiting_review: 'Aguardando revisão',
  rejected: 'Rejeitado',
  skipped: 'Ignorado',
};

export interface CampaignComputedStats {
  total: number;
  pending: number;
  sending: number;
  sent: number;
  replied: number;
  failed: number;
  skipped: number;
  rejected: number;
  awaiting_review: number;
  delivered: number;
  replyRate: number;
}

/** Equivalentes reais de computeStats do protótipo, a partir de CampaignDto.stats. */
export function computeCampaignStats(campaign: CampaignDto): CampaignComputedStats {
  const s = campaign.stats;
  const sent = s.sent ?? 0;
  const replied = s.replied ?? 0;
  const delivered = sent + replied;
  return {
    total: s.total ?? 0,
    pending: s.pending ?? 0,
    sending: s.sending ?? 0,
    sent,
    replied,
    failed: s.failed ?? 0,
    skipped: s.skipped ?? 0,
    rejected: s.rejected ?? 0,
    awaiting_review: s.awaitingReview ?? 0,
    delivered,
    replyRate: delivered > 0 ? Math.round((replied / delivered) * 100) : 0,
  };
}

export function todaySent(campaign: CampaignDto): number {
  return campaign.today?.sent ?? 0;
}

export function todayRemaining(campaign: CampaignDto): number {
  if (typeof campaign.today?.remaining === 'number') return Math.max(0, campaign.today.remaining);
  return Math.max(0, campaign.dailyLimit - todaySent(campaign));
}

export function isCampaignBlocked(
  campaign: Pick<CampaignDto, 'blockedUntil' | 'status'>,
  now: number = Date.now(),
): boolean {
  if (!campaign.blockedUntil || campaign.status === 'finished') return false;
  const until = new Date(campaign.blockedUntil).getTime();
  return !Number.isNaN(until) && until > now;
}

export function isCampaignScheduled(
  campaign: Pick<CampaignDto, 'startsAt' | 'status'>,
  now: number = Date.now(),
): boolean {
  if (!campaign.startsAt || campaign.status === 'finished') return false;
  const start = new Date(campaign.startsAt).getTime();
  return !Number.isNaN(start) && start > now;
}

const numberFormatter = new Intl.NumberFormat('pt-BR');

export function fmtNum(n: number | null | undefined): string {
  return numberFormatter.format(n ?? 0);
}

const shortDateFormatter = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
const dateTimeFormatter = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : shortDateFormatter.format(d);
}

export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : dateTimeFormatter.format(d);
}

export function fmtPhone(raw: string | null | undefined): string {
  const d = String(raw ?? '').replace(/\D/g, '');
  if (d.length === 13 && d.startsWith('55')) return `+55 ${d.slice(2, 4)} ${d.slice(4, 9)}-${d.slice(9)}`;
  if (d.length === 12 && d.startsWith('55')) return `+55 ${d.slice(2, 4)} ${d.slice(4, 8)}-${d.slice(8)}`;
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return raw || '—';
}

function fmtDuration(sentAt: string | null, repliedAt: string | null): string | null {
  if (!sentAt || !repliedAt) return null;
  const sec = Math.max(0, Math.round((new Date(repliedAt).getTime() - new Date(sentAt).getTime()) / 1000));
  if (!Number.isFinite(sec)) return null;
  if (sec < 60) return `${sec}s`;
  const min = Math.round(sec / 60);
  if (min < 60) return `${min} min`;
  const hrs = Math.round(min / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.round(hrs / 24)}d`;
}

function initials(name: string): string {
  return String(name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] || '')
    .join('')
    .toUpperCase() || '?';
}

/** Lê um campo do contexto do destinatário tolerando chaves de CSV com
 *  maiúsculas/acentos distintos (contatos usam chaves fixas em minúsculas). */
function contextValue(context: Record<string, string> | undefined, keys: string[]): string {
  if (!context) return '';
  for (const key of keys) {
    const value = context[key]?.trim();
    if (value) return value;
  }
  const byLower = new Map(Object.entries(context).map(([k, v]) => [k.trim().toLowerCase(), v?.trim() ?? '']));
  for (const key of keys) {
    const value = byLower.get(key);
    if (value) return value;
  }
  return '';
}

export function windowLabel(
  campaign: Pick<CampaignDto, 'windowStartHour' | 'windowEndHour'>,
): string {
  const { windowStartHour, windowEndHour } = campaign;
  if (windowStartHour == null || windowEndHour == null) return 'Sem limite de horário';
  return `${String(windowStartHour).padStart(2, '0')}h–${String(windowEndHour).padStart(2, '0')}h`;
}

/** Erro curto amigável para a linha do destinatário (mesmo mapeamento do protótipo). */
function formatShortError(raw: string | null | undefined): string {
  const e = String(raw ?? '');
  if (/UNREACHABLE_TARGET/i.test(e)) return 'Número não existe no WhatsApp';
  if (/429|rate.?limit/i.test(e)) return 'Limite de envios atingido no canal';
  if (/timeout|504|ECONNREFUSED/i.test(e)) return 'Tempo esgotado — envio não reenviado automaticamente';
  if (/401|403/i.test(e)) return 'Erro de autenticação na conexão';
  return e.length > 70 ? `${e.slice(0, 67)}…` : e;
}

export const TIMEZONE_IDS = [
  'America/Sao_Paulo',
  'America/Manaus',
  'America/Belem',
  'America/Fortaleza',
  'America/Recife',
  'America/Cuiaba',
  'America/Porto_Velho',
  'America/Rio_Branco',
  'UTC',
];

export function timezoneLabel(tz: string): string {
  try {
    const offset = new Intl.DateTimeFormat('pt-BR', { timeZone: tz, timeZoneName: 'shortOffset' })
      .formatToParts(new Date())
      .find((p) => p.type === 'timeZoneName')?.value || '';
    const city = tz === 'UTC' ? 'UTC' : tz.split('/').pop()!.replace(/_/g, ' ');
    return offset ? `${city} (${offset})` : city;
  } catch {
    return tz;
  }
}

export const WINDOW_PRESETS: Array<{ label: string; start: number; end: number }> = [
  { label: '08h–18h', start: 8, end: 18 },
  { label: '09h–17h', start: 9, end: 17 },
  { label: '08h–20h', start: 8, end: 20 },
];

/** Interpolação de variáveis com destaque (<mark>) para o preview do WhatsApp. */
export function renderInterpolatedPreview(
  template: string,
  sample: Record<string, string>,
): React.ReactNode {
  if (!template.trim()) return <span className="text-ink-500">(vazio)</span>;
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let key = 0;
  for (const match of template.matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)) {
    const start = match.index ?? 0;
    if (start > lastIndex) parts.push(template.slice(lastIndex, start));
    const name = match[1]!.trim();
    const value = sample[name];
    if (value !== undefined) {
      parts.push(<mark key={`m${key++}`}>{value}</mark>);
    } else {
      parts.push(match[0]);
    }
    lastIndex = start + match[0].length;
  }
  if (lastIndex < template.length) parts.push(template.slice(lastIndex));
  return parts;
}

export interface RecipientRowProps {
  recipient: CampaignRecipientDto;
  isAiCampaign: boolean;
  canManage: boolean;
  campaignFinished: boolean;
  onGenerate: (recipientId: string) => Promise<void>;
  onReview: (recipientId: string, action: 'approve' | 'reject' | 'edit', message?: string) => Promise<void>;
}

export const RecipientRow = memo(function RecipientRow({
  recipient,
  isAiCampaign,
  canManage,
  campaignFinished,
  onGenerate,
  onReview,
}: RecipientRowProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorExpanded, setErrorExpanded] = useState(false);

  const contextName = contextValue(recipient.context, ['nome', 'name']);
  const name = contextName || fmtPhone(recipient.phone);
  const avatarLabel = contextName ? initials(contextName) : (recipient.phone.replace(/\D/g, '').slice(-2) || '?');
  const company = contextValue(recipient.context, ['empresa', 'company']);
  const message = recipient.renderedMessage ?? recipient.chosenVariant ?? recipient.aiMessage ?? '';
  const repliedIn = fmtDuration(recipient.sentAt, recipient.repliedAt);
  const canAct = canManage
    && isAiCampaign
    && !campaignFinished
    && !['sent', 'sending', 'replied', 'rejected'].includes(recipient.status);

  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } catch {
      // erro já reportado pela página (banner/toast); a linha apenas restaura o estado
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit() {
    const text = draft.trim();
    if (!text) {
      return;
    }
    setBusy(true);
    try {
      await onReview(recipient.id, 'edit', text);
      setEditing(false);
    } catch {
      // mantém editor aberto
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className={`recipient-row${recipient.status === 'awaiting_review' ? ' is-review' : ''}`}>
      <div className="flex gap-2.5 items-start min-w-0">
        <div className="grid size-8 rounded-md bg-muted text-ink-700 text-xs font-bold place-items-center shrink-0" aria-hidden="true">{avatarLabel}</div>
        <div className="grid gap-0.5 min-w-0">
          <strong>{name}</strong>
          {contextName && <span className="mono">{fmtPhone(recipient.phone)}</span>}
          {company && <span className="text-xs text-ink-600 truncate" title={company}>{company}</span>}
        </div>
      </div>

      <div className="grid gap-1.5 min-w-0">
        <div className="flex items-center flex-wrap gap-2 text-xs text-ink-500 tabular">
          <span className={`badge is-${recipient.status}`}>{RECIPIENT_STATUS_LABELS[recipient.status]}</span>
          <span>{fmtNum(recipient.attempts)} tentativa{recipient.attempts === 1 ? '' : 's'}</span>
          {recipient.sentAt && <span>· Enviada em {fmtDateTime(recipient.sentAt)}</span>}
          {repliedIn && <span className="text-info font-semibold">· Respondeu em {repliedIn}</span>}
        </div>

        {editing ? (
          <div className="grid gap-2">
            <label className="sr-only" htmlFor={`recEditTa-${recipient.id}`}>
              Editar mensagem para {name}
            </label>
            <textarea id={`recEditTa-${recipient.id}`} className="text-input border border-border rounded-lg px-3 py-2 bg-background" rows={3} value={draft} disabled={busy} onChange={(e) => setDraft(e.target.value)} />
            <div className="flex flex-wrap gap-2">
              <button type="button" className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md border border-transparent bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 disabled:pointer-events-none transition-colors" disabled={busy || !draft.trim()} onClick={() => { void saveEdit(); }}>
                <Icon name="check" size={13} aria-hidden="true" />Salvar e aprovar
              </button>
              <button type="button" className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md border border-transparent bg-transparent text-muted-foreground hover:bg-muted hover:text-primary disabled:opacity-50 disabled:pointer-events-none transition-colors" disabled={busy} onClick={() => setEditing(false)}>
                Cancelar
              </button>
            </div>
          </div>
        ) : message ? (
          <p className="m-0 text-sm leading-[1.5] text-ink-900 bg-input border border-hairline rounded-md p-3 whitespace-pre-wrap [overflow-wrap:anywhere]">{message}</p>
        ) : null}

        {recipient.lastError && (
          <div className="grid gap-1 text-xs text-danger bg-danger-bg border border-danger-border rounded-md p-2 [overflow-wrap:anywhere]">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span><strong>Erro:</strong> {formatShortError(recipient.lastError)}</span>
              <button
                type="button"
                className="text-xs font-bold text-danger underline p-0 bg-transparent border-0"
                aria-expanded={errorExpanded}
                onClick={() => setErrorExpanded((v) => !v)}
              >
                {errorExpanded ? 'Ocultar detalhes' : 'Ver detalhes'}
              </button>
            </div>
            {errorExpanded && <pre className="mt-1 px-2 py-1.5 rounded-sm bg-background border border-danger-border mono text-xs text-ink-700 whitespace-pre-wrap [overflow-wrap:anywhere]">{recipient.lastError}</pre>}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-end gap-1.5">
        {canAct && !editing && (
          <>
            <button type="button" className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md border border-transparent bg-transparent text-muted-foreground hover:bg-muted hover:text-primary disabled:opacity-50 disabled:pointer-events-none transition-colors" title="Gerar nova versão com IA" disabled={busy} onClick={() => { void run(() => onGenerate(recipient.id)); }}>
              {busy ? <span className="inline-block h-3 w-3 border-2 border-current rounded-full border-b-transparent animate-spin" aria-hidden="true" /> : <Icon name="refresh" size={13} aria-hidden="true" />}
              {busy ? 'Gerando…' : 'Regenerar'}
            </button>
            <button type="button" className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md border border-transparent bg-transparent text-muted-foreground hover:bg-muted hover:text-primary disabled:opacity-50 disabled:pointer-events-none transition-colors" disabled={busy} onClick={() => {
                setDraft(message);
                setEditing(true);
              }}
            >
              <Icon name="edit" size={13} aria-hidden="true" />Editar
            </button>
            {recipient.status === 'awaiting_review' && (
              <>
                <button type="button" className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md border border-transparent bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 disabled:pointer-events-none transition-colors" disabled={busy} onClick={() => { void run(() => onReview(recipient.id, 'approve')); }}>
                  <Icon name="check" size={13} aria-hidden="true" />Aprovar
                </button>
                <button type="button" className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md border border-transparent bg-transparent text-destructive hover:bg-destructive hover:text-destructive-foreground disabled:opacity-50 disabled:pointer-events-none transition-colors" disabled={busy} onClick={() => { void run(() => onReview(recipient.id, 'reject')); }}>
                  <Icon name="close" size={13} aria-hidden="true" />Rejeitar
                </button>
              </>
            )}
          </>
        )}
      </div>
    </article>
  );
});
