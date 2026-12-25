import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type {
  AiAgentDto,
  ChannelConnectionDto,
  ContactDto,
  CreateCampaignResult,
} from '@avantcrm/contracts';
import { Icon } from '../../components/Icon';
import { apiRequest, errorMessage } from '../../lib/api';
import { CampaignSheet } from './CampaignSheet';
import {
  TIMEZONE_IDS,
  WINDOW_PRESETS,
  fmtDateTime,
  fmtNum,
  fmtPhone,
  renderInterpolatedPreview,
  timezoneLabel,
} from './campaignUtils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '../../lib/utils';

type WizardStepKey = 'connection' | 'source' | 'message' | 'config' | 'review';
type SourceType = 'csv' | 'contacts';
type SendMode = 'template' | 'ai';
type ReviewMode = 'required' | 'auto';

const STEPS: Array<{ key: WizardStepKey; label: string }> = [
  { key: 'connection', label: 'Conexão' },
  { key: 'source', label: 'Público' },
  { key: 'message', label: 'Mensagem' },
  { key: 'config', label: 'Agenda & Ritmo' },
  { key: 'review', label: 'Revisão' },
];

const HOURS = Array.from({ length: 24 }, (_, h) => h);

interface WizardState {
  step: WizardStepKey;
  name: string;
  connectionId: string;
  sourceType: SourceType;
  csvFile: File | null;
  csvHeaders: string[];
  csvRows: Array<Record<string, string>>;
  phoneColumn: string;
  csvBusy: boolean;
  selectedContactIds: string[];
  contacts: ContactDto[] | null;
  contactsLoading: boolean;
  contactsError: string | null;
  contactSearch: string;
  confirmClearContacts: boolean;
  sendMode: SendMode;
  messageVariants: string[];
  activePreviewIdx: number;
  aiAgentId: string;
  aiBriefing: string;
  reviewMode: ReviewMode;
  dailyLimit: string;
  timezone: string;
  startsAtMode: 'now' | 'later';
  startsAtLocal: string;
  windowMode: 'none' | 'window';
  windowStartHour: number;
  windowEndHour: number;
  skipLandlines: boolean;
  replyAiAgentId: string;
  confirmDiscard: boolean;
  variantUndo: { text: string; index: number } | null;
  error: string | null;
  busy: boolean;
}

function defaultScheduleLocal(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(9, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function initialWizard(connections: ChannelConnectionDto[], aiAgents: AiAgentDto[]): WizardState {
  const firstConn = connections.find((c) => c.status === 'connected') ?? connections[0];
  const firstAgent = aiAgents[0];
  return {
    step: 'connection',
    name: '',
    connectionId: firstConn?.id ?? '',
    sourceType: 'csv',
    csvFile: null,
    csvHeaders: [],
    csvRows: [],
    phoneColumn: '',
    csvBusy: false,
    selectedContactIds: [],
    contacts: null,
    contactsLoading: false,
    contactsError: null,
    contactSearch: '',
    confirmClearContacts: false,
    sendMode: 'template',
    messageVariants: ['Olá {{nome}}, tudo bem? Vi a atuação da {{empresa}} e gostaria de trocar uma ideia rápida.'],
    activePreviewIdx: 0,
    aiAgentId: firstAgent?.id ?? '',
    aiBriefing: '',
    reviewMode: 'required',
    dailyLimit: '20',
    timezone: 'America/Sao_Paulo',
    startsAtMode: 'now',
    startsAtLocal: defaultScheduleLocal(),
    windowMode: 'window',
    windowStartHour: 8,
    windowEndHour: 18,
    skipLandlines: true,
    replyAiAgentId: '',
    confirmDiscard: false,
    variantUndo: null,
    error: null,
    busy: false,
  };
}

function clampDailyLimit(raw: string): number {
  const parsed = parseInt(raw, 10);
  if (Number.isNaN(parsed)) return 20;
  return Math.max(1, Math.min(500, parsed));
}

function missingForStep(s: WizardState): string[] {
  const missing: string[] = [];
  if (s.step === 'connection') {
    if (!s.name.trim()) missing.push('informar o nome da campanha');
    if (!s.connectionId) missing.push('selecionar uma conexão');
  } else if (s.step === 'source') {
    if (s.sourceType === 'csv') {
      if (!s.csvFile) missing.push('enviar um arquivo CSV');
      else if (!s.csvRows.length) missing.push('enviar um CSV com ao menos 1 linha de dados');
      else if (!s.phoneColumn) missing.push('escolher a coluna de telefone');
    } else if (s.selectedContactIds.length === 0) {
      missing.push('selecionar pelo menos 1 contato');
    }
  } else if (s.step === 'message') {
    if (s.sendMode === 'ai') {
      if (!s.aiAgentId) missing.push('escolher o agente de IA');
      if (!s.aiBriefing.trim()) missing.push('descrever o objetivo da mensagem');
    } else {
      const idx = s.messageVariants.findIndex((v) => !v.trim());
      if (idx >= 0) missing.push(`escrever o texto da variante ${idx + 1}`);
    }
  } else if (s.step === 'config') {
    if (!s.csvBusy) {
      const limit = parseInt(s.dailyLimit, 10);
      if (!Number.isFinite(limit) || limit < 1 || limit > 500) missing.push('informar limite diário entre 1 e 500');
    }
    if (s.startsAtMode === 'later') {
      const parsed = new Date(s.startsAtLocal);
      if (!s.startsAtLocal || Number.isNaN(parsed.getTime())) missing.push('informar data e hora de início');
    }
    if (s.windowMode === 'window' && s.windowEndHour <= s.windowStartHour) {
      missing.push('o fim da janela deve ser depois do início');
    }
  }
  return missing;
}

interface CampaignWizardSheetProps {
  connections: ChannelConnectionDto[];
  aiAgents: AiAgentDto[];
  onClose: () => void;
  onCreated: (result: CreateCampaignResult) => void;
}

export function CampaignWizardSheet({
  connections,
  aiAgents,
  onClose,
  onCreated,
}: CampaignWizardSheetProps) {
  const [state, setState] = useState<WizardState>(() => initialWizard(connections, aiAgents));
  const [regenerateLoading, setRegenerateLoading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const variantUndoTimer = useRef<number | undefined>(undefined);

  const patch = useCallback((partial: Partial<WizardState>) => {
    setState((prev) => ({
      ...prev,
      ...partial,
      error: 'error' in partial ? (partial.error ?? null) : null,
    }));
  }, []);

  useEffect(() => {
    setState((prev) => {
      const needsConn = !prev.connectionId && connections.length > 0;
      const needsAgent = !prev.aiAgentId && aiAgents.length > 0;
      if (!needsConn && !needsAgent) return prev;
      const conn = connections.find((c) => c.status === 'connected') ?? connections[0];
      return {
        ...prev,
        connectionId: needsConn ? conn?.id ?? '' : prev.connectionId,
        aiAgentId: needsAgent ? aiAgents[0]?.id ?? '' : prev.aiAgentId,
      };
    });
  }, [connections, aiAgents]);

  useEffect(() => {
    nameInputRef.current?.focus();
    return () => {
      if (variantUndoTimer.current) window.clearTimeout(variantUndoTimer.current);
    };
  }, []);

  const currentIndex = STEPS.findIndex((s) => s.key === state.step);
  const missing = useMemo(() => missingForStep(state), [state]);
  const canContinue = missing.length === 0 && !state.busy && !state.csvBusy && !state.contactsLoading;

  const isDirty = Boolean(
    state.name.trim()
    || state.csvFile
    || state.selectedContactIds.length > 0
    || state.aiBriefing.trim(),
  );

  const requestClose = useCallback(() => {
    if (state.busy) return;
    if (isDirty && !state.confirmDiscard) {
      patch({ confirmDiscard: true });
      return;
    }
    onClose();
  }, [state.busy, state.confirmDiscard, isDirty, patch, onClose]);

  const goToStep = (key: WizardStepKey) => {
    patch({ step: key, error: null });
  };

  const goPrev = () => {
    const prev = STEPS[currentIndex - 1];
    if (prev) goToStep(prev.key);
  };

  const goNext = () => {
    if (missing.length > 0) return;
    const next = STEPS[currentIndex + 1];
    if (next) goToStep(next.key);
  };

  const handleCsvFile = async (file: File) => {
    if (!/\.csv$/i.test(file.name) && file.type !== 'text/csv') {
      patch({ error: 'Envie um arquivo com extensão .csv.' });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      patch({ error: 'Arquivo muito grande (máx. 5 MB).' });
      return;
    }
    setState((prev) => ({
      ...prev,
      csvBusy: true,
      error: null,
      csvFile: null,
      csvHeaders: [],
      csvRows: [],
      phoneColumn: '',
    }));
    try {
      const formData = new FormData();
      formData.append('file', file);
      const preview = await apiRequest<{ headers: string[]; rows: Array<Record<string, string>> }>(
        '/api/campaigns/csv-preview',
        { method: 'POST', body: formData },
      );
      const guessed = preview.headers.find((h) => /tel|phone|cel|whats|fone/i.test(h))
        ?? preview.headers[0]
        ?? '';
      setState((prev) => ({
        ...prev,
        csvBusy: false,
        csvFile: file,
        csvHeaders: preview.headers,
        csvRows: preview.rows,
        phoneColumn: guessed,
        error: null,
      }));
    } catch (e) {
      setState((prev) => ({ ...prev, csvBusy: false, error: errorMessage(e) }));
    }
  };

  const loadContacts = useCallback(async () => {
    setState((prev) => ({ ...prev, contactsLoading: true, contactsError: null, error: null }));
    try {
      const list = await apiRequest<ContactDto[]>('/api/contacts');
      setState((prev) => ({ ...prev, contacts: list, contactsLoading: false }));
    } catch (e) {
      setState((prev) => ({ ...prev, contactsLoading: false, contactsError: errorMessage(e) }));
    }
  }, []);

  const filteredContacts = useMemo(() => {
    const list = state.contacts ?? [];
    const q = state.contactSearch.trim().toLowerCase();
    if (!q) return list;
    const digits = q.replace(/\D/g, '');
    return list.filter((c) => (
      c.name.toLowerCase().includes(q)
      || (c.company?.razao ?? '').toLowerCase().includes(q)
      || (digits ? c.phone.replace(/\D/g, '').includes(digits) : false)
    ));
  }, [state.contacts, state.contactSearch]);

  const toggleContact = (id: string) => {
    setState((prev) => {
      const has = prev.selectedContactIds.includes(id);
      return {
        ...prev,
        selectedContactIds: has
          ? prev.selectedContactIds.filter((x) => x !== id)
          : [...prev.selectedContactIds, id],
        error: null,
      };
    });
  };

  const vars = useMemo(() => {
    if (state.sourceType === 'csv' && state.csvHeaders.length > 0) {
      return state.csvHeaders.filter((h) => h !== state.phoneColumn);
    }
    return ['nome', 'empresa', 'cargo', 'email', 'origem'];
  }, [state.sourceType, state.csvHeaders, state.phoneColumn]);

  const sample = useMemo<Record<string, string>>(() => {
    if (state.sourceType === 'csv') return state.csvRows[0] ?? {};
    const contacts = state.contacts ?? [];
    const first = contacts.find((c) => c.id === state.selectedContactIds[0]);
    if (first) {
      return {
        nome: first.name,
        empresa: first.company?.razao ?? '',
        cargo: first.roleTitle,
        email: first.email,
        origem: first.origin,
        telefone: first.phone,
      };
    }
    return {};
  }, [state.sourceType, state.csvRows, state.contacts, state.selectedContactIds]);

  const removeVariant = (idx: number) => {
    const removed = state.messageVariants[idx] ?? '';
    const nextVariants = state.messageVariants.filter((_, i) => i !== idx);
    const nextActive = Math.min(state.activePreviewIdx, Math.max(0, nextVariants.length - 1));
    setState((prev) => ({
      ...prev,
      messageVariants: nextVariants,
      activePreviewIdx: nextActive,
      variantUndo: removed.trim() ? { text: removed, index: idx } : prev.variantUndo,
      error: null,
    }));
    if (removed.trim()) {
      if (variantUndoTimer.current) window.clearTimeout(variantUndoTimer.current);
      variantUndoTimer.current = window.setTimeout(() => {
        setState((prev) => ({ ...prev, variantUndo: null }));
      }, 5000);
    }
  };

  const restoreVariant = () => {
    setState((prev) => {
      if (!prev.variantUndo) return prev;
      const arr = [...prev.messageVariants];
      arr.splice(Math.min(prev.variantUndo.index, arr.length), 0, prev.variantUndo.text);
      return { ...prev, messageVariants: arr, variantUndo: null, error: null };
    });
    if (variantUndoTimer.current) window.clearTimeout(variantUndoTimer.current);
  };

  const insertVariable = (variable: string) => {
    if (state.sendMode === 'ai') {
      setState((prev) => ({ ...prev, aiBriefing: `${prev.aiBriefing} {{${variable}}}`, error: null }));
      return;
    }
    setState((prev) => {
      const idx = Math.min(prev.activePreviewIdx, Math.max(0, prev.messageVariants.length - 1));
      const arr = [...prev.messageVariants];
      arr[idx] = `${arr[idx] ?? ''} {{${variable}}}`;
      return { ...prev, messageVariants: arr, error: null };
    });
  };

  const handleSubmit = async () => {
    if (state.busy) return;
    for (const step of STEPS) {
      if (step.key === 'review') break;
      const m = missingForStep({ ...state, step: step.key });
      if (m.length > 0) {
        setState((prev) => ({
          ...prev,
          step: step.key,
          error: `Falta: ${m.join('; ')}`,
        }));
        return;
      }
    }

    const dailyLimit = clampDailyLimit(state.dailyLimit);
    const isAi = state.sendMode === 'ai';
    const variants = isAi ? [] : state.messageVariants.map((v) => v.trim());
    const aiBriefing = isAi ? state.aiBriefing.trim() : null;
    const startsAt = state.startsAtMode === 'later' && state.startsAtLocal
      ? new Date(state.startsAtLocal).toISOString()
      : null;
    const windowStartHour = state.windowMode === 'window' ? state.windowStartHour : null;
    const windowEndHour = state.windowMode === 'window' ? state.windowEndHour : null;

    setState((prev) => ({ ...prev, busy: true, error: null }));
    try {
      let result: CreateCampaignResult;
      if (state.sourceType === 'csv') {
        const formData = new FormData();
        formData.append('file', state.csvFile!);
        formData.append('connectionId', state.connectionId);
        formData.append('name', state.name.trim());
        formData.append('sourceType', 'csv');
        formData.append('phoneColumn', state.phoneColumn);
        formData.append('dailyLimit', String(dailyLimit));
        formData.append('timezone', state.timezone);
        formData.append('startsAt', startsAt ?? '');
        formData.append('windowStartHour', windowStartHour != null ? String(windowStartHour) : '');
        formData.append('windowEndHour', windowEndHour != null ? String(windowEndHour) : '');
        formData.append('skipLandlines', state.skipLandlines ? 'true' : 'false');
        formData.append('messageVariants', JSON.stringify(variants));
        formData.append('sendMode', state.sendMode);
        formData.append('reviewMode', state.reviewMode);
        if (aiBriefing) formData.append('aiBriefing', aiBriefing);
        if (isAi && state.aiAgentId) formData.append('aiAgentId', state.aiAgentId);
        if (state.replyAiAgentId) formData.append('replyAiAgentId', state.replyAiAgentId);
        result = await apiRequest<CreateCampaignResult>('/api/campaigns', { method: 'POST', body: formData });
      } else {
        result = await apiRequest<CreateCampaignResult>('/api/campaigns', {
          method: 'POST',
          body: {
            connectionId: state.connectionId,
            name: state.name.trim(),
            sourceType: 'contacts',
            contactIds: state.selectedContactIds,
            dailyLimit,
            timezone: state.timezone,
            ...(isAi ? {} : { messageVariants: variants }),
            aiAgentId: isAi ? state.aiAgentId : null,
            replyAiAgentId: state.replyAiAgentId || null,
            sendMode: state.sendMode,
            reviewMode: state.reviewMode,
            aiBriefing,
            startsAt,
            windowStartHour,
            windowEndHour,
            skipLandlines: state.skipLandlines,
          },
        });
      }
      onCreated(result);
    } catch (e) {
      setState((prev) => ({ ...prev, busy: false, error: errorMessage(e) }));
    }
  };

  const connectionStep = (
    <>
      <div className="space-y-1.5">
        <Label htmlFor="wz-name" className="text-sm font-medium text-muted-foreground">Nome da campanha</Label>
        <Input
          id="wz-name"
          ref={nameInputRef}
          maxLength={120}
          placeholder="Ex.: Prospecção Q1 — Indústrias Sul"
          value={state.name}
          autoComplete="off"
          onChange={(e) => patch({ name: e.target.value })}
        />
        {state.name.length >= 90
          ? <p className="text-sm text-muted-foreground tabular-nums">{state.name.length}/120 caracteres</p>
          : <p className="text-sm text-muted-foreground">Use um nome descritivo para facilitar a análise depois.</p>}
      </div>

      <div className="space-y-1.5">
        <span className="text-sm font-medium text-muted-foreground">Conexão de WhatsApp</span>
        {connections.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-4 p-8 text-center border border-dashed rounded-lg bg-muted/30">
            <h3 className="font-medium">Nenhuma conexão cadastrada</h3>
            <p className="text-sm text-muted-foreground">Conecte um WhatsApp em Conexões para criar campanhas de disparo.</p>
            <Link to="/conexoes">
              <Button variant="outline" size="sm">Ir para Conexões</Button>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Conexão de WhatsApp">
            {connections.map((c) => (
              <label
                key={c.id}
                className={cn(
                  'relative flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition-colors',
                  state.connectionId === c.id
                    ? 'border-primary bg-primary/5 ring-2 ring-primary ring-offset-2'
                    : 'border-border hover:bg-muted/50'
                )}
              >
                <input
                  type="radio"
                  name="wzConn"
                  value={c.id}
                  checked={state.connectionId === c.id}
                  onChange={() => patch({ connectionId: c.id })}
                  className="sr-only"
                />
                <div className="flex flex-col gap-1 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-3 h-3 rounded-full"
                      style={{ background: c.color || '#6B7280' }}
                      aria-hidden="true"
                    />
                    <strong>{c.name}</strong>
                    <Badge
                      variant={c.status === 'connected' ? 'default' : 'secondary'}
                      className="ml-auto"
                    >
                      {c.status === 'connected' ? 'Conectado' : 'Desconectado'}
                    </Badge>
                  </div>
                  <span className="text-sm text-muted-foreground font-mono">
                    {c.instance}{c.phone ? ` · ${fmtPhone(c.phone)}` : ' · sem número sincronizado'}
                  </span>
                </div>
              </label>
            ))}
          </div>
        )}
      </div>
    </>
  );

  const sourceStep = (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label
          className={cn(
            'relative flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors',
            state.sourceType === 'csv'
              ? 'border-primary bg-primary/5 ring-2 ring-primary ring-offset-2'
              : 'border-border hover:bg-muted/50'
          )}
        >
          <input
            type="radio"
            name="wzSource"
            value="csv"
            checked={state.sourceType === 'csv'}
            onChange={() => patch({ sourceType: 'csv' })}
            className="sr-only"
          />
          <div className="flex flex-col gap-1">
            <strong>Arquivo CSV</strong>
            <span className="text-sm text-muted-foreground">Importe telefone + colunas como variáveis.</span>
          </div>
        </label>
        <label
          className={cn(
            'relative flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors',
            state.sourceType === 'contacts'
              ? 'border-primary bg-primary/5 ring-2 ring-primary ring-offset-2'
              : 'border-border hover:bg-muted/50'
          )}
        >
          <input
            type="radio"
            name="wzSource"
            value="contacts"
            checked={state.sourceType === 'contacts'}
            onChange={() => {
              patch({ sourceType: 'contacts' });
              if (state.contacts === null) void loadContacts();
            }}
            className="sr-only"
          />
          <div className="flex flex-col gap-1">
            <strong>Contatos do CRM</strong>
            <span className="text-sm text-muted-foreground">Selecione pessoas já cadastradas no seu escopo.</span>
          </div>
        </label>
      </div>

      {state.sourceType === 'csv' ? (
        <>
          {!state.csvFile ? (
            <>
              <div
                className={cn(
                  'relative flex flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed p-8 text-center transition-colors',
                  dragOver ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50'
                )}
                tabIndex={0}
                role="button"
                aria-label="Enviar arquivo CSV"
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  const f = e.dataTransfer.files?.[0];
                  if (f) void handleCsvFile(f);
                }}
              >
                {state.csvBusy ? (
                  <>
                    <span className="animate-spin h-6 w-6 border-2 border-primary border-t-transparent rounded-full" aria-hidden="true" />
                    <strong>Analisando CSV…</strong>
                  </>
                ) : (
                  <>
                    <Icon name="download" size={20} aria-hidden="true" className="rotate-180" />
                    <strong>Arraste seu arquivo CSV aqui</strong>
                    <p className="text-sm text-muted-foreground">ou clique para escolher (.csv com vírgula ou ponto e vírgula, máx. 5 MB)</p>
                  </>
                )}
                <label className="sr-only" htmlFor="wz-csv-input">Arquivo CSV</label>
                <input
                  id="wz-csv-input"
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  className="sr-only"
                  disabled={state.csvBusy}
                  onChange={(e) => {
                    const f = e.target.files?.[0] ?? null;
                    e.target.value = '';
                    if (f) void handleCsvFile(f);
                  }}
                />
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-4 p-4 bg-muted/50 rounded-lg">
                <div className="flex items-center gap-2">
                  <strong>{state.csvFile.name}</strong>
                  <span className="text-muted-foreground">·</span>
                  <span className="text-sm text-muted-foreground tabular-nums">
                    {fmtNum(state.csvRows.length)} linha{state.csvRows.length === 1 ? '' : 's'} na amostra
                  </span>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => patch({ csvFile: null, csvHeaders: [], csvRows: [], phoneColumn: '' })}
                >
                  Trocar arquivo
                </Button>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="wz-phone-column" className="text-sm font-medium text-muted-foreground">Coluna de telefone</Label>
                <select
                  id="wz-phone-column"
                  value={state.phoneColumn}
                  onChange={(e) => patch({ phoneColumn: e.target.value })}
                  className="flex h-9 w-[120px] items-center rounded-md border border-input bg-background px-3 py-1 text-sm ring-offset-background file:border-0 file:px-0 file:font-medium file:bg-transparent file:text-sm file:fg:text-muted-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <option value="">Escolha a coluna…</option>
                  {state.csvHeaders.map((h) => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <span className="text-sm font-medium text-muted-foreground">Amostra (até 5 linhas)</span>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b">
                        {state.csvHeaders.map((h) => (
                          <th key={h} className="text-left p-2 font-medium">{h}{h === state.phoneColumn ? ' (tel)' : ''}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {state.csvRows.slice(0, 5).map((row, i) => (
                        <tr key={i} className="border-b last:border-0">
                          {state.csvHeaders.map((h) => (
                            <td key={h} className="p-2 text-muted-foreground">{row[h] || '—'}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </>
      ) : (
        <>
          {state.contactsLoading && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
              <span className="animate-spin h-4 w-4 border-2 border-primary border-t-transparent rounded-full" aria-hidden="true" />
              Carregando contatos…
            </div>
          )}
          {state.contactsError && (
            <div className="flex items-center justify-between gap-4 p-4 bg-destructive/10 border border-destructive/20 rounded-lg text-destructive" role="alert">
              <div className="flex items-center gap-2">
                <Icon name="warning" size={14} aria-hidden="true" />
                <span>{state.contactsError}</span>
              </div>
              <Button variant="outline" size="sm" onClick={() => { void loadContacts(); }}>
                Tentar novamente
              </Button>
            </div>
          )}
          {state.contacts !== null && state.contacts.length === 0 && !state.contactsLoading && (
            <div className="flex flex-col items-center justify-center gap-4 p-8 text-center border border-dashed rounded-lg bg-muted/30">
              <h3 className="font-medium">Nenhum contato encontrado</h3>
              <p className="text-sm text-muted-foreground">Cadastre contatos no seu escopo para selecioná-los em campanhas.</p>
            </div>
          )}
          {state.contacts !== null && state.contacts.length > 0 && (
            <>
              <div className="flex items-center justify-between">
                <div className="relative flex-1" style={{ maxWidth: 'none' }}>
                  <Icon name="search" size={14} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <label className="sr-only" htmlFor="wz-contact-search">Buscar contatos</label>
                  <Input
                    id="wz-contact-search"
                    type="search"
                    placeholder="Buscar por nome ou empresa…"
                    value={state.contactSearch}
                    onChange={(e) => patch({ contactSearch: e.target.value })}
                    className="pl-9"
                  />
                </div>
                <span className="text-sm text-muted-foreground tabular-nums">
                  {fmtNum(state.selectedContactIds.length)} de {fmtNum(state.contacts.length)} selecionado{state.selectedContactIds.length === 1 ? '' : 's'}
                </span>
              </div>
              {state.confirmClearContacts ? (
                <div className="bg-amber-50 border-amber-200 flex items-center justify-between gap-4 p-4 rounded-lg" role="alertdialog" aria-label="Limpar seleção?">
                  <div className="flex-1">
                    Limpar {fmtNum(state.selectedContactIds.length)} contato{state.selectedContactIds.length === 1 ? '' : 's'} selecionado{state.selectedContactIds.length === 1 ? '' : 's'}?
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => patch({ confirmClearContacts: false })}>Cancelar</Button>
                    <Button variant="destructive" size="sm" onClick={() => patch({ selectedContactIds: [], confirmClearContacts: false })}>Limpar</Button>
                  </div>
                </div>
              ) : state.selectedContactIds.length > 0 ? (
                <div className="flex justify-end">
                  <Button variant="ghost" size="sm" onClick={() => patch({ confirmClearContacts: true })}>
                    Limpar seleção
                  </Button>
                </div>
              ) : null}
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="w-9 p-2 text-center">
                        <input
                          type="checkbox"
                          aria-label="Selecionar todos"
                          checked={filteredContacts.length > 0 && filteredContacts.every((c) => state.selectedContactIds.includes(c.id))}
                          onChange={(e) => {
                            const ids = filteredContacts.map((c) => c.id);
                            setState((prev) => {
                              const next = e.target.checked
                                ? Array.from(new Set([...prev.selectedContactIds, ...ids]))
                                : prev.selectedContactIds.filter((id) => !ids.includes(id));
                              return { ...prev, selectedContactIds: next, error: null };
                            });
                          }}
                        />
                      </th>
                      <th className="text-left p-2 font-medium">Contato</th>
                      <th className="text-left p-2 font-medium">Empresa</th>
                      <th className="text-left p-2 font-medium">Telefone</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredContacts.map((c) => {
                      const checked = state.selectedContactIds.includes(c.id);
                      return (
                        <tr
                          key={c.id}
                          className="cursor-pointer hover:bg-muted/50 transition-colors"
                          onClick={() => toggleContact(c.id)}
                        >
                          <td className="p-2 text-center" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              aria-label={`Selecionar ${c.name}`}
                              checked={checked}
                              onChange={() => toggleContact(c.id)}
                            />
                          </td>
                          <td className="p-2"><strong>{c.name}</strong></td>
                          <td className="p-2 text-muted-foreground">{c.company?.razao || '—'}</td>
                          <td className="p-2 text-muted-foreground text-xs font-mono">{fmtPhone(c.phone)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </>
  );

  const activeVariant = state.messageVariants[state.activePreviewIdx] ?? state.messageVariants[0] ?? '';
  const selectedAgent = aiAgents.find((a) => a.id === state.aiAgentId);

    const handleRegenerateAll = async () => {
    if (regenerateLoading) return;
    setRegenerateLoading(true);
    try {
      const res = await apiRequest<{ variants: string[] }>('/campaigns/ai/generate-variants', {
        method: 'POST',
        body: {
          aiAgentId: state.aiAgentId,
          prompt: 'Crie variantes de mensagens para prospecção comercial eficiente.',
          count: 3,
        },
      });
      if (res.variants && res.variants.length > 0) {
        patch({ messageVariants: res.variants });
      }
    } catch (err: unknown) {
      void err;
    } finally {
      setRegenerateLoading(false);
    }
  };

  const messageStep = (
    <>
      <div className="flex items-center justify-between mb-3">
        <span className="text-sm font-medium text-muted-foreground">Mensagens da campanha</span>
        {state.sendMode === 'ai' && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRegenerateAll}
            disabled={regenerateLoading}
          >
            <Icon name='spark' size={14} className={regenerateLoading ? 'animate-spin mr-1' : 'mr-1'} />
            Regerar para todos
          </Button>
        )}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label
          className={cn(
            'relative flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors',
            state.sendMode === 'template'
              ? 'border-primary bg-primary/5 ring-2 ring-primary ring-offset-2'
              : 'border-border hover:bg-muted/50'
          )}
        >
          <input
            type="radio"
            name="wzSendMode"
            value="template"
            checked={state.sendMode === 'template'}
            onChange={() => patch({ sendMode: 'template' })}
            className="sr-only"
          />
          <div className="flex flex-col gap-1">
            <strong>Escrever variantes</strong>
            <span className="text-sm text-muted-foreground">Mesmo modelo com <code className="bg-muted px-1 rounded">{'{{variáveis}}'}</code> interpoladas.</span>
          </div>
        </label>
        <label
          className={cn(
            'relative flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors',
            state.sendMode === 'ai'
              ? 'border-primary bg-primary/5 ring-2 ring-primary ring-offset-2'
              : 'border-border hover:bg-muted/50'
          )}
        >
          <input
            type="radio"
            name="wzSendMode"
            value="ai"
            checked={state.sendMode === 'ai'}
            onChange={() => patch({ sendMode: 'ai' })}
            className="sr-only"
          />
          <div className="flex flex-col gap-1">
            <strong className="flex items-center gap-1"><Icon name="spark" size={12} aria-hidden="true" /> Escrever com IA</strong>
            <span className="text-sm text-muted-foreground">Uma mensagem única para cada destinatário.</span>
          </div>
        </label>
      </div>

      {state.sendMode === 'template' ? (
        <>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label className="text-sm font-medium text-muted-foreground">Variantes (rotação automática)</Label>
              <span className="text-sm text-muted-foreground tabular-nums">{state.messageVariants.length}/5</span>
            </div>
            <div className="space-y-3">
              {state.messageVariants.map((v, i) => (
                <div key={i} className="border rounded-lg p-3">
                  <div className="flex items-center justify-between mb-2">
                    <Label htmlFor={`wz-var-${i}`} className="text-sm font-medium">Variante {i + 1}</Label>
                    {state.messageVariants.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="text-destructive hover:text-destructive hover:bg-destructive/10"
                        aria-label={`Remover variante ${i + 1}`}
                        onClick={() => removeVariant(i)}
                      >
                        <Icon name="trash" size={13} aria-hidden="true" />
                      </Button>
                    )}
                  </div>
                  <Textarea
                    id={`wz-var-${i}`}
                    rows={2}
                    placeholder="Olá {{nome}}, tudo bem?"
                    value={v}
                    onFocus={() => { if (state.activePreviewIdx !== i) patch({ activePreviewIdx: i }); }}
                    onChange={(e) => {
                      setState((prev) => {
                        const arr = [...prev.messageVariants];
                        arr[i] = e.target.value;
                        return { ...prev, messageVariants: arr, error: null };
                      });
                    }}
                  />
                </div>
              ))}
            </div>
            {state.variantUndo && (
              <div className="flex items-center justify-between p-3 bg-amber-50 border border-amber-200 rounded-lg" role="status">
                <span>Variante {state.variantUndo.index + 1} removida.</span>
                <Button variant="outline" size="sm" onClick={restoreVariant}>Desfazer</Button>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-muted-foreground">Inserir variável:</span>
              {vars.map((vr) => (
                <Button key={vr} type="button" variant="outline" size="sm" onClick={() => insertVariable(vr)}>
                  {`{{${vr}}}`}
                </Button>
              ))}
            </div>
            <div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={state.messageVariants.length >= 5}
                onClick={() => {
                  setState((prev) => {
                    const arr = [...prev.messageVariants, ''];
                    return { ...prev, messageVariants: arr, activePreviewIdx: arr.length - 1, error: null };
                  });
                }}
              >
                <Icon name="plus" size={13} aria-hidden="true" className="mr-1" />Adicionar variante
              </Button>
            </div>
          </div>

          <div className="border rounded-lg overflow-hidden" aria-label="Pré-visualização no WhatsApp">
            <div className="flex items-center justify-between p-3 border-b">
              <span>Pré-visualização (exemplo: {sample.nome || 'destinatário'})</span>
              {state.messageVariants.length > 1 && (
                <div className="flex gap-1">
                  {state.messageVariants.map((_, i) => (
                    <Button
                      key={i}
                      type="button"
                      size="sm"
                      variant={state.activePreviewIdx === i ? 'default' : 'ghost'}
                      onClick={() => patch({ activePreviewIdx: i })}
                    >
                      V{i + 1}
                    </Button>
                  ))}
                </div>
              )}
            </div>
            <div className="p-3 bg-muted/30">
              <div className="max-w-[80%] rounded-2xl p-3 bg-primary text-primary-foreground">
                {renderInterpolatedPreview(activeVariant, sample)}
                <div className="text-xs text-primary-foreground/70 text-right mt-1">14:32 ✓✓</div>
              </div>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="space-y-1.5">
            <Label htmlFor="wz-ai-agent" className="text-sm font-medium text-muted-foreground">Agente de IA que escreve</Label>
            <Select value={state.aiAgentId} onValueChange={(v) => patch({ aiAgentId: v })} >
              <SelectTrigger>
                <SelectValue placeholder="Escolha o agente…" />
              </SelectTrigger>
              <SelectContent>
                {aiAgents.map((a) => (
                  <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {aiAgents.length === 0 && (
              <p className="text-sm text-amber-600">Nenhum agente de IA ativo encontrado no seu escopo.</p>
            )}
            {selectedAgent && !selectedAgent.hasKnowledge && (
              <p className="text-sm text-amber-600">
                Sem base de conhecimento anexada — adicione em Equipe &amp; IA para respostas mais precisas.
              </p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="wz-briefing" className="text-sm font-medium text-muted-foreground">Objetivo da mensagem</Label>
            <Textarea
              id="wz-briefing"
              rows={3}
              maxLength={2000}
              placeholder="Ex.: apresentar nossa solução mencionando a empresa do lead e propor conversa de 15 minutos."
              value={state.aiBriefing}
              onChange={(e) => patch({ aiBriefing: e.target.value })}
            />
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground tabular-nums">
                {fmtNum(state.aiBriefing.length)}/2.000
                {selectedAgent?.instructions ? ' · o agente também usa as instruções dele.' : ''}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-muted-foreground">Variáveis:</span>
              {vars.map((vr) => (
                <Button key={vr} type="button" variant="outline" size="sm" onClick={() => insertVariable(vr)}>
                  {`{{${vr}}}`}
                </Button>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <span className="text-sm font-medium text-muted-foreground">Antes de enviar</span>
            <div className="grid grid-cols-1 gap-3">
              <label
                className={cn(
                  'relative flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors',
                  state.reviewMode === 'required'
                    ? 'border-primary bg-primary/5 ring-2 ring-primary ring-offset-2'
                    : 'border-border hover:bg-muted/50'
                )}
              >
                <input
                  type="radio"
                  name="wzReviewMode"
                  value="required"
                  checked={state.reviewMode === 'required'}
                  onChange={() => patch({ reviewMode: 'required' })}
                  className="sr-only"
                />
                <div className="flex flex-col gap-1">
                  <strong>Revisar cada mensagem (recomendado)</strong>
                  <span className="text-sm text-muted-foreground">Nada é enviado sem você aprovar individualmente.</span>
                </div>
              </label>
              <label
                className={cn(
                  'relative flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors',
                  state.reviewMode === 'auto'
                    ? 'border-primary bg-primary/5 ring-2 ring-primary ring-offset-2'
                    : 'border-border hover:bg-muted/50'
                )}
              >
                <input
                  type="radio"
                  name="wzReviewMode"
                  value="auto"
                  checked={state.reviewMode === 'auto'}
                  onChange={() => patch({ reviewMode: 'auto' })}
                  className="sr-only"
                />
                <div className="flex flex-col gap-1">
                  <strong>Enviar automaticamente</strong>
                  <span className="text-sm text-muted-foreground">A IA gera e dispara respeitando o limite diário.</span>
                </div>
              </label>
            </div>
          </div>
        </>
      )}
    </>
  );

  const configStep = (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="wz-daily-limit" className="text-sm font-medium text-muted-foreground">Limite diário</Label>
          <Input
            id="wz-daily-limit"
            type="number"
            inputMode="numeric"
            min={1}
            max={500}
            value={state.dailyLimit}
            onChange={(e) => patch({ dailyLimit: e.target.value })}
            onBlur={(e) => patch({ dailyLimit: String(clampDailyLimit(e.target.value)) })}
            className="tabular-nums"
          />
          <p className="text-sm text-muted-foreground">Máximo de 500 envios/dia por campanha.</p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="wz-timezone" className="text-sm font-medium text-muted-foreground">Fuso horário</Label>
          <Select value={state.timezone} onValueChange={(v) => patch({ timezone: v })} >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TIMEZONE_IDS.map((tz) => (
                <SelectItem key={tz} value={tz}>{timezoneLabel(tz)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="space-y-1.5">
        <span className="text-sm font-medium text-muted-foreground">Início dos envios</span>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label
            className={cn(
              'relative flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors',
              state.startsAtMode === 'now'
                ? 'border-primary bg-primary/5 ring-2 ring-primary ring-offset-2'
                : 'border-border hover:bg-muted/50'
            )}
          >
            <input
              type="radio"
              name="wzStart"
              value="now"
              checked={state.startsAtMode === 'now'}
              onChange={() => patch({ startsAtMode: 'now' })}
              className="sr-only"
            />
            <div className="flex flex-col gap-1">
              <strong>Imediato</strong>
              <span className="text-sm text-muted-foreground">Começa assim que for criada.</span>
            </div>
          </label>
          <label
            className={cn(
              'relative flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors',
              state.startsAtMode === 'later'
                ? 'border-primary bg-primary/5 ring-2 ring-primary ring-offset-2'
                : 'border-border hover:bg-muted/50'
            )}
          >
            <input
              type="radio"
              name="wzStart"
              value="later"
              checked={state.startsAtMode === 'later'}
              onChange={() => patch({ startsAtMode: 'later' })}
              className="sr-only"
            />
            <div className="flex flex-col gap-1">
              <strong>Agendar</strong>
              <span className="text-sm text-muted-foreground">Definir data e hora de início.</span>
            </div>
          </label>
        </div>
        {state.startsAtMode === 'later' && (
          <>
            <label className="sr-only" htmlFor="wz-starts-at">Data e hora de início</label>
            <Input
              id="wz-starts-at"
              type="datetime-local"
              value={state.startsAtLocal}
              onChange={(e) => patch({ startsAtLocal: e.target.value })}
              className="tabular-nums"
            />
          </>
        )}
      </div>

      <div className="space-y-1.5">
        <span className="text-sm font-medium text-muted-foreground">Janela comercial diária</span>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label
            className={cn(
              'relative flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors',
              state.windowMode === 'none'
                ? 'border-primary bg-primary/5 ring-2 ring-primary ring-offset-2'
                : 'border-border hover:bg-muted/50'
            )}
          >
            <input
              type="radio"
              name="wzWindow"
              value="none"
              checked={state.windowMode === 'none'}
              onChange={() => patch({ windowMode: 'none' })}
              className="sr-only"
            />
            <div className="flex flex-col gap-1">
              <strong>Sem limite</strong>
              <span className="text-sm text-muted-foreground">Envia em qualquer horário.</span>
            </div>
          </label>
          <label
            className={cn(
              'relative flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors',
              state.windowMode === 'window'
                ? 'border-primary bg-primary/5 ring-2 ring-primary ring-offset-2'
                : 'border-border hover:bg-muted/50'
            )}
          >
            <input
              type="radio"
              name="wzWindow"
              value="window"
              checked={state.windowMode === 'window'}
              onChange={() => patch({ windowMode: 'window' })}
              className="sr-only"
            />
            <div className="flex flex-col gap-1">
              <strong>Restringir horário</strong>
              <span className="text-sm text-muted-foreground">Recomendado para evitar bloqueios.</span>
            </div>
          </label>
        </div>
        {state.windowMode === 'window' && (
          <>
            <div className="flex flex-wrap gap-2">
              {WINDOW_PRESETS.map((preset) => {
                const active = state.windowStartHour === preset.start && state.windowEndHour === preset.end;
                return (
                  <Button
                    key={preset.label}
                    type="button"
                    size="sm"
                    variant={active ? 'default' : 'outline'}
                    onClick={() => patch({ windowStartHour: preset.start, windowEndHour: preset.end })}
                  >
                    {preset.label}
                  </Button>
                );
              })}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Select
                value={String(state.windowStartHour)}
                onValueChange={(v) => patch({ windowStartHour: Number(v) })}
              >
                <SelectTrigger aria-label="Hora de início">
                  <SelectValue placeholder="Início" />
                </SelectTrigger>
                <SelectContent>
                  {HOURS.map((h) => (
                    <SelectItem key={h} value={String(h)}>{String(h).padStart(2, '0')}h</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={String(state.windowEndHour)}
                onValueChange={(v) => patch({ windowEndHour: Number(v) })}
              >
                <SelectTrigger aria-label="Hora de fim">
                  <SelectValue placeholder="Fim" />
                </SelectTrigger>
                <SelectContent>
                  {HOURS.map((h) => (
                    <SelectItem key={h} value={String(h)}>{String(h).padStart(2, '0')}h</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </>
        )}
      </div>

      <label
        className={cn(
          'relative flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors',
          state.skipLandlines
            ? 'border-primary bg-primary/5 ring-2 ring-primary ring-offset-2'
            : 'border-border hover:bg-muted/50'
        )}
      >
        <Checkbox
          checked={state.skipLandlines}
          onCheckedChange={(checked: boolean) => patch({ skipLandlines: checked })}
          className="sr-only"
        />
        <div className="flex flex-col gap-1">
          <strong>Pular números fixos</strong>
          <span className="text-sm text-muted-foreground">Ignora telefones cujo primeiro dígito após o DDD é 3 (menor taxa de erro).</span>
        </div>
      </label>

      <div className="space-y-1.5">
        <Label htmlFor="wz-reply-agent" className="text-sm font-medium text-muted-foreground">Agente de IA para respostas (opcional)</Label>
        <Select value={state.replyAiAgentId} onValueChange={(v) => patch({ replyAiAgentId: v })} >
          <SelectTrigger>
            <SelectValue placeholder="Nenhum — respostas manuais na Caixa de Entrada" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="">Nenhum — respostas manuais na Caixa de Entrada</SelectItem>
            {aiAgents.map((a) => (
              <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-sm text-muted-foreground">Quando um lead responder à campanha, este agente assume automaticamente.</p>
      </div>
    </>
  );

  const connection = connections.find((c) => c.id === state.connectionId);
  const limitPreview = clampDailyLimit(state.dailyLimit);
  const winText = state.windowMode === 'window'
    ? `${String(state.windowStartHour).padStart(2, '0')}h–${String(state.windowEndHour).padStart(2, '0')}h`
    : 'Sem limite de horário';
  const writerName = aiAgents.find((a) => a.id === state.aiAgentId)?.name ?? '—';
  const replierName = state.replyAiAgentId
    ? aiAgents.find((a) => a.id === state.replyAiAgentId)?.name ?? '—'
    : 'Manual';
  const selectedCount = state.selectedContactIds.length;
  const startsAtDate = state.startsAtMode === 'later' && state.startsAtLocal
    ? new Date(state.startsAtLocal)
    : null;
  const startsAtIso = startsAtDate && !Number.isNaN(startsAtDate.getTime())
    ? startsAtDate.toISOString()
    : null;

  const reviewStep = (
    <>
      <dl className="grid gap-4 text-sm">
        <div><dt className="text-muted-foreground">Nome</dt><dd><strong>{state.name.trim() || '—'}</strong></dd></div>
        <div><dt className="text-muted-foreground">Conexão</dt><dd>{connection?.name ?? '—'}</dd></div>
        <div>
          <dt className="text-muted-foreground">Público</dt>
          <dd className="tabular-nums">
            {state.sourceType === 'csv'
              ? `CSV (${state.csvFile?.name ?? '—'}) — amostra de ${fmtNum(state.csvRows.length)} linha${state.csvRows.length === 1 ? '' : 's'}`
              : `${fmtNum(selectedCount)} contato${selectedCount === 1 ? '' : 's'} do CRM`}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Mensagem</dt>
          <dd>
            {state.sendMode === 'ai'
              ? `Escrita com IA (${writerName}) · ${state.reviewMode === 'required' ? 'revisão obrigatória' : 'envio automático'}`
              : `${fmtNum(state.messageVariants.length)} variante${state.messageVariants.length === 1 ? '' : 's'} escrita${state.messageVariants.length === 1 ? '' : 's'}`}
          </dd>
        </div>
        <div><dt className="text-muted-foreground">Respostas</dt><dd>{replierName}</dd></div>
        <div>
          <dt className="text-muted-foreground">Limite / janela</dt>
          <dd className="tabular-nums">{fmtNum(limitPreview)} envios/dia · {winText} ({state.timezone})</dd>
        </div>
        <div><dt className="text-muted-foreground">Início</dt><dd>{startsAtIso ? fmtDateTime(startsAtIso) : 'Imediato'}</dd></div>
        <div><dt className="text-muted-foreground">Telefones fixos</dt><dd>{state.skipLandlines ? 'Ignorar (iniciados em 3 após DDD)' : 'Incluir todos'}</dd></div>
      </dl>

      <div className="p-4 rounded-lg bg-muted/50 border">
        {state.sendMode === 'ai' && state.reviewMode === 'required'
          ? (
            state.sourceType === 'csv'
              ? (
                <>
                  A campanha será criada em <strong>revisão obrigatória</strong>: as mensagens são geradas para os destinatários do CSV e <strong>nada é enviado sem sua aprovação</strong>.
                </>
              )
              : (
                <>
                  A campanha será criada em <strong>revisão obrigatória</strong>: as mensagens são geradas para os <strong className="tabular-nums">{fmtNum(selectedCount)}</strong> destinatário{selectedCount === 1 ? '' : 's'} e <strong>nada é enviado sem sua aprovação</strong>.
                </>
              )
          )
          : (
            state.sourceType === 'csv'
              ? (
                <>
                  Ao criar, até <strong className="tabular-nums">{fmtNum(limitPreview)}</strong> mensagens serão disparadas hoje pela conexão <strong>{connection?.name ?? '—'}</strong>, conforme o limite diário configurado.
                </>
              )
              : (
                <>
                  Ao criar, até <strong className="tabular-nums">{fmtNum(Math.min(limitPreview, selectedCount))}</strong> mensage{Math.min(limitPreview, selectedCount) === 1 ? 'm' : 'ns'} será{Math.min(limitPreview, selectedCount) === 1 ? '' : 'ão'} disparada{Math.min(limitPreview, selectedCount) === 1 ? '' : 's'} hoje pela conexão <strong>{connection?.name ?? '—'}</strong>.
                </>
              )
          )}
      </div>
    </>
  );

  const stepBody = state.step === 'connection'
    ? connectionStep
    : state.step === 'source'
      ? sourceStep
      : state.step === 'message'
        ? messageStep
        : state.step === 'config'
          ? configStep
          : reviewStep;

  const isLast = state.step === 'review';
  const prevStep = STEPS[currentIndex - 1];

  const footer = (
    <>
      <div className="flex items-center gap-2 text-sm text-destructive" aria-live="polite">
        {missing.length > 0 && (
          <>
            <Icon name="warning" size={13} aria-hidden="true" />
            <span>Falta: {missing.join('; ')}</span>
          </>
        )}
      </div>
      <div className="flex justify-end gap-2">
        {prevStep ? (
          <Button
            type="button"
            variant="outline"
            disabled={state.busy}
            onClick={goPrev}
          >
            Voltar
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            disabled={state.busy}
            onClick={requestClose}
          >
            Cancelar
          </Button>
        )}
        {isLast ? (
          <Button
            type="button"
            disabled={state.busy}
            aria-busy={state.busy}
            onClick={() => { void handleSubmit(); }}
          >
            {state.busy ? (
              <>
                <span className="animate-spin h-4 w-4 border-2 border-current border-t-transparent rounded-full mr-2" aria-hidden="true" />
                Criando…
              </>
            ) : (
              <>
                <Icon name={state.sendMode === 'ai' ? 'spark' : 'play'} size={14} aria-hidden="true" className="mr-1" />
                {state.sendMode === 'ai' ? 'Criar e gerar mensagens' : 'Criar e iniciar envios'}
              </>
            )}
          </Button>
        ) : (
          <Button
            type="button"
            disabled={!canContinue}
            onClick={goNext}
          >
            Continuar
          </Button>
        )}
      </div>
    </>
  );

  return (
    <CampaignSheet
      title="Nova campanha"
      subtitle="Configure o canal, público, mensagem e ritmo de envio."
      onClose={requestClose}
      dismissDisabled={state.busy}
      beforeFooter={state.confirmDiscard ? (
        <div className="p-4">
          <div className="bg-amber-50 border-amber-200 p-4 rounded-lg" role="alertdialog" aria-label="Descartar rascunho?">
            <div className="flex items-center justify-between">
              <span>Descartar alterações desta nova campanha?</span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => patch({ confirmDiscard: false })}>
                  Continuar editando
                </Button>
                <Button variant="destructive" size="sm" onClick={onClose}>
                  Descartar
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : undefined}
      footer={footer}
    >
      <nav className="flex gap-1 overflow-x-auto pb-2" aria-label="Etapas da criação">
        {STEPS.map((step, i) => {
          const isDone = i < currentIndex;
          const isActive = i === currentIndex;
          return (
            <Button
              key={step.key}
              type="button"
              variant="ghost"
              className={cn(
                'flex items-center gap-2 px-3 py-2 rounded-lg text-sm whitespace-nowrap transition-colors',
                isDone ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300' : '',
                isActive ? 'bg-primary text-primary-foreground' : ''
              )}
              disabled={!isDone}
              aria-current={isActive ? 'step' : undefined}
              onClick={() => goToStep(step.key)}
            >
              <span className="flex items-center justify-center w-5 h-5 rounded-full text-xs">
                {isDone ? <Icon name="check" size={11} aria-hidden="true" /> : i + 1}
              </span>
              {step.label}
            </Button>
          );
        })}
      </nav>

      <div className="pt-4">
        {state.error && (
          <div className="mb-4 flex items-center gap-2 p-4 bg-destructive/10 border border-destructive/20 rounded-lg text-destructive" role="alert">
            <Icon name="warning" size={14} aria-hidden="true" />
            <span>{state.error}</span>
          </div>
        )}
        {stepBody}
      </div>
    </CampaignSheet>
  );
}