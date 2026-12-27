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
  skipAlreadyMessaged: boolean;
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
    skipAlreadyMessaged: false,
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

  // Si conexões/agentes chegarem depois do wizard abrir (carga assíncrona), completa a seleção inicial.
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

  /* ---------- CSV (upload real → /api/campaigns/csv-preview) ---------- */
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

  /* ---------- Contatos (GET /api/contacts) ---------- */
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

  /* ---------- Variantes / preview ---------- */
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

  /* ---------- Submit ---------- */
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
        formData.append('skipAlreadyMessaged', state.skipAlreadyMessaged ? 'true' : 'false');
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
            skipAlreadyMessaged: state.skipAlreadyMessaged,
          },
        });
      }
      onCreated(result);
    } catch (e) {
      setState((prev) => ({ ...prev, busy: false, error: errorMessage(e) }));
    }
  };

  /* ---------- Step bodies ---------- */
  const connectionStep = (
    <>
      <div className="field">
        <label className="field-label" htmlFor="wz-name">Nome da campanha</label>
        <input
          id="wz-name"
          ref={nameInputRef}
          className="input"
          maxLength={120}
          placeholder="Ex.: Prospecção Q1 — Indústrias Sul"
          value={state.name}
          autoComplete="off"
          onChange={(e) => patch({ name: e.target.value })}
        />
        {state.name.length >= 90
          ? <span className="field-hint tabular">{state.name.length}/120 caracteres</span>
          : <span className="field-hint">Use um nome descritivo para facilitar a análise depois.</span>}
      </div>

      <div className="field">
        <span className="field-label">Conexão de WhatsApp</span>
        {connections.length === 0 ? (
          <div className="empty-box campaign-sheet-empty">
            <h3>Nenhuma conexão cadastrada</h3>
            <p>Conecte um WhatsApp em Conexões para criar campanhas de disparo.</p>
            <Link to="/conexoes" className="btn btn-secondary btn-sm">Ir para Conexões</Link>
          </div>
        ) : (
          <div className="choice-grid" role="radiogroup" aria-label="Conexão de WhatsApp">
            {connections.map((c) => (
              <label key={c.id} className={`choice-card${state.connectionId === c.id ? ' is-selected' : ''}`}>
                <input
                  type="radio"
                  name="wzConn"
                  value={c.id}
                  checked={state.connectionId === c.id}
                  onChange={() => patch({ connectionId: c.id })}
                />
                <div className="choice-body">
                  <strong>
                    <span className="conn-swatch" style={{ background: c.color || '#6B7280' }} aria-hidden="true" />
                    {c.name}
                    <span className={`badge ${c.status === 'connected' ? 'is-running' : 'is-finished'}`} style={{ marginLeft: 'auto' }}>
                      {c.status === 'connected' ? 'Conectado' : 'Desconectado'}
                    </span>
                  </strong>
                  <span className="mono">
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
      <div className="choice-grid cols-2">
        <label className={`choice-card${state.sourceType === 'csv' ? ' is-selected' : ''}`}>
          <input
            type="radio"
            name="wzSource"
            value="csv"
            checked={state.sourceType === 'csv'}
            onChange={() => patch({ sourceType: 'csv' })}
          />
          <div className="choice-body">
            <strong>Arquivo CSV</strong>
            <span>Importe telefone + colunas como variáveis.</span>
          </div>
        </label>
        <label className={`choice-card${state.sourceType === 'contacts' ? ' is-selected' : ''}`}>
          <input
            type="radio"
            name="wzSource"
            value="contacts"
            checked={state.sourceType === 'contacts'}
            onChange={() => {
              patch({ sourceType: 'contacts' });
              if (state.contacts === null) void loadContacts();
            }}
          />
          <div className="choice-body">
            <strong>Contatos do CRM</strong>
            <span>Selecione pessoas já cadastradas no seu escopo.</span>
          </div>
        </label>
      </div>

      {state.sourceType === 'csv' ? (
        <>
          {!state.csvFile ? (
            <>
              <div
                className={`dropzone${dragOver ? ' is-dragover' : ''}`}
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
                {state.csvBusy
                  ? <span className="spinner" aria-hidden="true" />
                  : <Icon name="download" size={20} aria-hidden="true" style={{ transform: 'rotate(180deg)' }} />}
                <strong>{state.csvBusy ? 'Analisando CSV…' : 'Arraste seu arquivo CSV aqui'}</strong>
                <p>ou clique para escolher (.csv com vírgula ou ponto e vírgula, máx. 5 MB)</p>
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
              <div className="csv-loaded">
                <span>
                  <strong>{state.csvFile.name}</strong>
                  {' · '}
                  <span className="tabular">{fmtNum(state.csvRows.length)} linha{state.csvRows.length === 1 ? '' : 's'} na amostra</span>
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => patch({ csvFile: null, csvHeaders: [], csvRows: [], phoneColumn: '' })}
                >
                  Trocar arquivo
                </button>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="wz-phone-column">Coluna de telefone</label>
                <select
                  id="wz-phone-column"
                  className="select"
                  value={state.phoneColumn}
                  onChange={(e) => patch({ phoneColumn: e.target.value })}
                >
                  <option value="">Escolha a coluna…</option>
                  {state.csvHeaders.map((h) => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <span className="field-label">Amostra (até 5 linhas)</span>
                <div className="mini-table-wrap">
                  <table className="mini-table">
                    <thead>
                      <tr>
                        {state.csvHeaders.map((h) => (
                          <th key={h}>{h}{h === state.phoneColumn ? ' (tel)' : ''}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {state.csvRows.slice(0, 5).map((row, i) => (
                        <tr key={i}>
                          {state.csvHeaders.map((h) => (
                            <td key={h}>{row[h] || '—'}</td>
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
            <div className="campaigns-inline-status" role="status">
              <span className="spinner" aria-hidden="true" /> Carregando contatos…
            </div>
          )}
          {state.contactsError && (
            <div className="banner is-danger" role="alert">
              <div className="banner-text">
                <Icon name="warning" size={14} aria-hidden="true" />
                <span>{state.contactsError}</span>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => { void loadContacts(); }}>
                Tentar novamente
              </button>
            </div>
          )}
          {state.contacts !== null && state.contacts.length === 0 && !state.contactsLoading && (
            <div className="empty-box campaign-sheet-empty">
              <h3>Nenhum contato encontrado</h3>
              <p>Cadastre contatos no seu escopo para selecioná-los em campanhas.</p>
            </div>
          )}
          {state.contacts !== null && state.contacts.length > 0 && (
            <>
              <div className="source-contacts-head">
                <div className="search-box" style={{ maxWidth: 'none' }}>
                  <Icon name="search" size={14} aria-hidden="true" />
                  <label className="sr-only" htmlFor="wz-contact-search">Buscar contatos</label>
                  <input
                    id="wz-contact-search"
                    type="search"
                    className="search-input"
                    placeholder="Buscar por nome ou empresa…"
                    value={state.contactSearch}
                    onChange={(e) => patch({ contactSearch: e.target.value })}
                  />
                </div>
                <span className="tabular source-contacts-count">
                  {fmtNum(state.selectedContactIds.length)} de {fmtNum(state.contacts.length)} selecionado{state.selectedContactIds.length === 1 ? '' : 's'}
                </span>
              </div>
              {state.confirmClearContacts ? (
                <div className="confirm-strip" role="alertdialog" aria-label="Limpar seleção?">
                  <span>Limpar {fmtNum(state.selectedContactIds.length)} contato{state.selectedContactIds.length === 1 ? '' : 's'} selecionado{state.selectedContactIds.length === 1 ? '' : 's'}?</span>
                  <div className="confirm-strip-actions">
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => patch({ confirmClearContacts: false })}>Cancelar</button>
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => patch({ selectedContactIds: [], confirmClearContacts: false })}>Limpar</button>
                  </div>
                </div>
              ) : state.selectedContactIds.length > 0 ? (
                <div className="source-contacts-clear">
                  <button type="button" className="btn btn-quiet btn-sm" onClick={() => patch({ confirmClearContacts: true })}>
                    Limpar seleção
                  </button>
                </div>
              ) : null}
              <div className="mini-table-wrap">
                <table className="mini-table">
                  <thead>
                    <tr>
                      <th style={{ width: 36 }}>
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
                      <th>Contato</th>
                      <th>Empresa</th>
                      <th>Telefone</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredContacts.map((c) => {
                      const checked = state.selectedContactIds.includes(c.id);
                      return (
                        <tr key={c.id} className="is-clickable" onClick={() => toggleContact(c.id)}>
                          <td onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              aria-label={`Selecionar ${c.name}`}
                              checked={checked}
                              onChange={() => toggleContact(c.id)}
                            />
                          </td>
                          <td><strong>{c.name}</strong></td>
                          <td className="cell-muted">{c.company?.razao || '—'}</td>
                          <td className="mono cell-muted cell-small">{fmtPhone(c.phone)}</td>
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

  const messageStep = (
    <>
      <div className="choice-grid cols-2">
        <label className={`choice-card${state.sendMode === 'template' ? ' is-selected' : ''}`}>
          <input
            type="radio"
            name="wzSendMode"
            value="template"
            checked={state.sendMode === 'template'}
            onChange={() => patch({ sendMode: 'template' })}
          />
          <div className="choice-body">
            <strong>Escrever variantes</strong>
            <span>Mesmo modelo com <code>{'{{variáveis}}'}</code> interpoladas.</span>
          </div>
        </label>
        <label className={`choice-card${state.sendMode === 'ai' ? ' is-selected' : ''}`}>
          <input
            type="radio"
            name="wzSendMode"
            value="ai"
            checked={state.sendMode === 'ai'}
            onChange={() => patch({ sendMode: 'ai' })}
          />
          <div className="choice-body">
            <strong><Icon name="spark" size={12} aria-hidden="true" /> Escrever com IA</strong>
            <span>Uma mensagem única para cada destinatário.</span>
          </div>
        </label>
      </div>

      {state.sendMode === 'template' ? (
        <>
          <div className="field">
            <div className="field-head-row">
              <span className="field-label">Variantes (rotação automática)</span>
              <span className="field-hint tabular">{state.messageVariants.length}/5</span>
            </div>
            <div className="variant-list">
              {state.messageVariants.map((v, i) => (
                <div key={i} className="variant-card">
                  <div className="variant-head">
                    <label htmlFor={`wz-var-${i}`}>Variante {i + 1}</label>
                    {state.messageVariants.length > 1 && (
                      <button
                        type="button"
                        className="icon-btn danger variant-remove"
                        aria-label={`Remover variante ${i + 1}`}
                        onClick={() => removeVariant(i)}
                      >
                        <Icon name="trash" size={13} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  <textarea
                    id={`wz-var-${i}`}
                    className="textarea"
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
              <div className="confirm-strip" role="status">
                <span>Variante {state.variantUndo.index + 1} removida.</span>
                <button type="button" className="btn btn-secondary btn-sm" onClick={restoreVariant}>Desfazer</button>
              </div>
            )}
            <div className="chip-row">
              <span className="chip-label">Inserir variável:</span>
              {vars.map((vr) => (
                <button key={vr} type="button" className="var-chip" onClick={() => insertVariable(vr)}>
                  {`{{${vr}}}`}
                </button>
              ))}
            </div>
            <div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={state.messageVariants.length >= 5}
                onClick={() => {
                  setState((prev) => {
                    const arr = [...prev.messageVariants, ''];
                    return { ...prev, messageVariants: arr, activePreviewIdx: arr.length - 1, error: null };
                  });
                }}
              >
                <Icon name="plus" size={13} aria-hidden="true" />Adicionar variante
              </button>
            </div>
          </div>

          <div className="wa-preview" aria-label="Pré-visualização no WhatsApp">
            <div className="wa-preview-head">
              <span>Pré-visualização (exemplo: {sample.nome || 'destinatário'})</span>
              {state.messageVariants.length > 1 && (
                <div className="wa-preview-switch">
                  {state.messageVariants.map((_, i) => (
                    <button
                      key={i}
                      type="button"
                      className={`btn btn-sm wa-v-btn${state.activePreviewIdx === i ? ' btn-primary' : ' btn-quiet'}`}
                      onClick={() => patch({ activePreviewIdx: i })}
                    >
                      V{i + 1}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="wa-preview-body">
              <div className="wa-bubble">
                {renderInterpolatedPreview(activeVariant, sample)}
                <div className="wa-meta">14:32 ✓✓</div>
              </div>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="field">
            <label className="field-label" htmlFor="wz-ai-agent">Agente de IA que escreve</label>
            <select
              id="wz-ai-agent"
              className="select"
              value={state.aiAgentId}
              onChange={(e) => patch({ aiAgentId: e.target.value })}
            >
              <option value="">Escolha o agente…</option>
              {aiAgents.map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
            {aiAgents.length === 0 && (
              <span className="field-hint field-hint-warning">Nenhum agente de IA ativo encontrado no seu escopo.</span>
            )}
            {selectedAgent && !selectedAgent.hasKnowledge && (
              <span className="field-hint field-hint-warning">
                Sem base de conhecimento anexada — adicione em Equipe &amp; IA para respostas mais precisas.
              </span>
            )}
          </div>
          <div className="field">
            <label className="field-label" htmlFor="wz-briefing">Objetivo da mensagem</label>
            <textarea
              id="wz-briefing"
              className="textarea"
              rows={3}
              maxLength={2000}
              placeholder="Ex.: apresentar nossa solução mencionando a empresa do lead e propor conversa de 15 minutos."
              value={state.aiBriefing}
              onChange={(e) => patch({ aiBriefing: e.target.value })}
            />
            <span className="field-hint tabular">
              {fmtNum(state.aiBriefing.length)}/2.000
              {selectedAgent?.instructions ? ' · o agente também usa as instruções dele.' : ''}
            </span>
            <div className="chip-row">
              <span className="chip-label">Variáveis:</span>
              {vars.map((vr) => (
                <button key={vr} type="button" className="var-chip" onClick={() => insertVariable(vr)}>
                  {`{{${vr}}}`}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <span className="field-label">Antes de enviar</span>
            <div className="choice-grid">
              <label className={`choice-card${state.reviewMode === 'required' ? ' is-selected' : ''}`}>
                <input
                  type="radio"
                  name="wzReviewMode"
                  value="required"
                  checked={state.reviewMode === 'required'}
                  onChange={() => patch({ reviewMode: 'required' })}
                />
                <div className="choice-body">
                  <strong>Revisar cada mensagem (recomendado)</strong>
                  <span>Nada é enviado sem você aprovar individualmente.</span>
                </div>
              </label>
              <label className={`choice-card${state.reviewMode === 'auto' ? ' is-selected' : ''}`}>
                <input
                  type="radio"
                  name="wzReviewMode"
                  value="auto"
                  checked={state.reviewMode === 'auto'}
                  onChange={() => patch({ reviewMode: 'auto' })}
                />
                <div className="choice-body">
                  <strong>Enviar automaticamente</strong>
                  <span>A IA gera e dispara respeitando o limite diário.</span>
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
      <div className="field-row">
        <div className="field">
          <label className="field-label" htmlFor="wz-daily-limit">Limite diário</label>
          <input
            id="wz-daily-limit"
            className="input tabular"
            type="number"
            inputMode="numeric"
            min={1}
            max={500}
            value={state.dailyLimit}
            onChange={(e) => patch({ dailyLimit: e.target.value })}
            onBlur={(e) => patch({ dailyLimit: String(clampDailyLimit(e.target.value)) })}
          />
          <span className="field-hint">Máximo de 500 envios/dia por campanha.</span>
        </div>
        <div className="field">
          <label className="field-label" htmlFor="wz-timezone">Fuso horário</label>
          <select
            id="wz-timezone"
            className="select"
            value={state.timezone}
            onChange={(e) => patch({ timezone: e.target.value })}
          >
            {TIMEZONE_IDS.map((tz) => (
              <option key={tz} value={tz}>{timezoneLabel(tz)}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="field">
        <span className="field-label">Início dos envios</span>
        <div className="choice-grid cols-2">
          <label className={`choice-card${state.startsAtMode === 'now' ? ' is-selected' : ''}`}>
            <input
              type="radio"
              name="wzStart"
              value="now"
              checked={state.startsAtMode === 'now'}
              onChange={() => patch({ startsAtMode: 'now' })}
            />
            <div className="choice-body">
              <strong>Imediato</strong>
              <span>Começa assim que for criada.</span>
            </div>
          </label>
          <label className={`choice-card${state.startsAtMode === 'later' ? ' is-selected' : ''}`}>
            <input
              type="radio"
              name="wzStart"
              value="later"
              checked={state.startsAtMode === 'later'}
              onChange={() => patch({ startsAtMode: 'later' })}
            />
            <div className="choice-body">
              <strong>Agendar</strong>
              <span>Definir data e hora de início.</span>
            </div>
          </label>
        </div>
        {state.startsAtMode === 'later' && (
          <>
            <label className="sr-only" htmlFor="wz-starts-at">Data e hora de início</label>
            <input
              id="wz-starts-at"
              className="input tabular"
              type="datetime-local"
              value={state.startsAtLocal}
              onChange={(e) => patch({ startsAtLocal: e.target.value })}
            />
          </>
        )}
      </div>

      <div className="field">
        <span className="field-label">Janela comercial diária</span>
        <div className="choice-grid cols-2">
          <label className={`choice-card${state.windowMode === 'none' ? ' is-selected' : ''}`}>
            <input
              type="radio"
              name="wzWindow"
              value="none"
              checked={state.windowMode === 'none'}
              onChange={() => patch({ windowMode: 'none' })}
            />
            <div className="choice-body">
              <strong>Sem limite</strong>
              <span>Envia em qualquer horário.</span>
            </div>
          </label>
          <label className={`choice-card${state.windowMode === 'window' ? ' is-selected' : ''}`}>
            <input
              type="radio"
              name="wzWindow"
              value="window"
              checked={state.windowMode === 'window'}
              onChange={() => patch({ windowMode: 'window' })}
            />
            <div className="choice-body">
              <strong>Restringir horário</strong>
              <span>Recomendado para evitar bloqueios.</span>
            </div>
          </label>
        </div>
        {state.windowMode === 'window' && (
          <>
            <div className="window-presets">
              {WINDOW_PRESETS.map((preset) => {
                const active = state.windowStartHour === preset.start && state.windowEndHour === preset.end;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    className={`btn btn-sm ${active ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => patch({ windowStartHour: preset.start, windowEndHour: preset.end })}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
            <div className="field-row">
              <select
                className="select tabular"
                aria-label="Hora de início"
                value={state.windowStartHour}
                onChange={(e) => patch({ windowStartHour: Number(e.target.value) })}
              >
                {HOURS.map((h) => (
                  <option key={h} value={h}>{String(h).padStart(2, '0')}h</option>
                ))}
              </select>
              <select
                className="select tabular"
                aria-label="Hora de fim"
                value={state.windowEndHour}
                onChange={(e) => patch({ windowEndHour: Number(e.target.value) })}
              >
                {HOURS.map((h) => (
                  <option key={h} value={h}>{String(h).padStart(2, '0')}h</option>
                ))}
              </select>
            </div>
          </>
        )}
      </div>

      <label className={`choice-card${state.skipLandlines ? ' is-selected' : ''}`}>
        <input
          type="checkbox"
          checked={state.skipLandlines}
          onChange={(e) => patch({ skipLandlines: e.target.checked })}
        />
        <div className="choice-body">
          <strong>Pular números fixos</strong>
          <span>Ignora telefones cujo primeiro dígito após o DDD é 3 (menor taxa de erro).</span>
        </div>
      </label>

      <label className={`choice-card${state.skipAlreadyMessaged ? ' is-selected' : ''}`}>
        <input
          type="checkbox"
          checked={state.skipAlreadyMessaged}
          onChange={(e) => patch({ skipAlreadyMessaged: e.target.checked })}
        />
        <div className="choice-body">
          <strong>Ignorar contatos que já receberam mensagem</strong>
          <span>Não envia para números que já possuem histórico de mensagens na Caixa de Entrada.</span>
        </div>
      </label>

      <div className="field">
        <label className="field-label" htmlFor="wz-reply-agent">Agente de IA para respostas (opcional)</label>
        <select
          id="wz-reply-agent"
          className="select"
          value={state.replyAiAgentId}
          onChange={(e) => patch({ replyAiAgentId: e.target.value })}
        >
          <option value="">Nenhum — respostas manuais na Caixa de Entrada</option>
          {aiAgents.map((a) => (
            <option key={a.id} value={a.id}>{a.name}</option>
          ))}
        </select>
        <span className="field-hint">Quando um lead responder à campanha, este agente assume automaticamente.</span>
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
      <dl className="summary-dl">
        <div><dt>Nome</dt><dd><strong>{state.name.trim() || '—'}</strong></dd></div>
        <div><dt>Conexão</dt><dd>{connection?.name ?? '—'}</dd></div>
        <div>
          <dt>Público</dt>
          <dd className="tabular">
            {state.sourceType === 'csv'
              ? `CSV (${state.csvFile?.name ?? '—'}) — amostra de ${fmtNum(state.csvRows.length)} linha${state.csvRows.length === 1 ? '' : 's'}`
              : `${fmtNum(selectedCount)} contato${selectedCount === 1 ? '' : 's'} do CRM`}
          </dd>
        </div>
        <div>
          <dt>Mensagem</dt>
          <dd>
            {state.sendMode === 'ai'
              ? `Escrita com IA (${writerName}) · ${state.reviewMode === 'required' ? 'revisão obrigatória' : 'envio automático'}`
              : `${fmtNum(state.messageVariants.length)} variante${state.messageVariants.length === 1 ? '' : 's'} escrita${state.messageVariants.length === 1 ? '' : 's'}`}
          </dd>
        </div>
        <div><dt>Respostas</dt><dd>{replierName}</dd></div>
        <div>
          <dt>Limite / janela</dt>
          <dd className="tabular">{fmtNum(limitPreview)} envios/dia · {winText} ({state.timezone})</dd>
        </div>
        <div><dt>Início</dt><dd>{startsAtIso ? fmtDateTime(startsAtIso) : 'Imediato'}</dd></div>
        <div><dt>Telefones fixos</dt><dd>{state.skipLandlines ? 'Ignorar (iniciados em 3 após DDD)' : 'Incluir todos'}</dd></div>
        <div><dt>Já contatados</dt><dd>{state.skipAlreadyMessaged ? 'Ignorar quem já possui mensagens' : 'Incluir todos'}</dd></div>
      </dl>

      <div className="consequence-box">
        {state.sendMode === 'ai' && state.reviewMode === 'required'
          ? (
            state.sourceType === 'csv'
              ? <>A campanha será criada em <strong>revisão obrigatória</strong>: as mensagens são geradas para os destinatários do CSV e <strong>nada é enviado sem sua aprovação</strong>.</>
              : <>A campanha será criada em <strong>revisão obrigatória</strong>: as mensagens são geradas para os <strong className="tabular">{fmtNum(selectedCount)}</strong> destinatário{selectedCount === 1 ? '' : 's'} e <strong>nada é enviado sem sua aprovação</strong>.</>
          )
          : (
            state.sourceType === 'csv'
              ? <>Ao criar, até <strong className="tabular">{fmtNum(limitPreview)}</strong> mensagens serão disparadas hoje pela conexão <strong>{connection?.name ?? '—'}</strong>, conforme o limite diário configurado.</>
              : <>Ao criar, até <strong className="tabular">{fmtNum(Math.min(limitPreview, selectedCount))}</strong> mensage{Math.min(limitPreview, selectedCount) === 1 ? 'm' : 'ns'} será{Math.min(limitPreview, selectedCount) === 1 ? '' : 'ão'} disparada{Math.min(limitPreview, selectedCount) === 1 ? '' : 's'} hoje pela conexão <strong>{connection?.name ?? '—'}</strong>.</>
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
      <div className="foot-missing" aria-live="polite">
        {missing.length > 0 && (
          <>
            <Icon name="warning" size={13} aria-hidden="true" />
            <span>Falta: {missing.join('; ')}</span>
          </>
        )}
      </div>
      <div className="foot-actions">
        {prevStep ? (
          <button
            type="button"
            className="btn btn-secondary"
            disabled={state.busy}
            onClick={goPrev}
          >
            Voltar
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-secondary"
            disabled={state.busy}
            onClick={requestClose}
          >
            Cancelar
          </button>
        )}
        {isLast ? (
          <button
            type="button"
            className="btn btn-primary"
            disabled={state.busy}
            aria-busy={state.busy}
            onClick={() => { void handleSubmit(); }}
          >
            {state.busy ? (
              <><span className="spinner" aria-hidden="true" />Criando…</>
            ) : (
              <>
                <Icon name={state.sendMode === 'ai' ? 'spark' : 'play'} size={14} aria-hidden="true" />
                {state.sendMode === 'ai' ? 'Criar e gerar mensagens' : 'Criar e iniciar envios'}
              </>
            )}
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-primary"
            disabled={!canContinue}
            onClick={goNext}
          >
            Continuar
          </button>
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
        <div className="campaign-discard-wrap">
          <div className="confirm-strip" role="alertdialog" aria-label="Descartar rascunho?">
            <span>Descartar alterações desta nova campanha?</span>
            <div className="confirm-strip-actions">
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => patch({ confirmDiscard: false })}>
                Continuar editando
              </button>
              <button type="button" className="btn btn-danger btn-sm" onClick={onClose}>
                Descartar
              </button>
            </div>
          </div>
        </div>
      ) : undefined}
      footer={footer}
    >
      <nav className="campaign-sheet-stepper" aria-label="Etapas da criação">
        {STEPS.map((step, i) => {
          const isDone = i < currentIndex;
          const isActive = i === currentIndex;
          return (
            <button
              key={step.key}
              type="button"
              className={`step-btn${isDone ? ' is-done' : ''}${isActive ? ' is-active' : ''}`}
              disabled={!isDone}
              aria-current={isActive ? 'step' : undefined}
              onClick={() => goToStep(step.key)}
            >
              <span className="step-num">
                {isDone ? <Icon name="check" size={11} aria-hidden="true" /> : i + 1}
              </span>
              {step.label}
            </button>
          );
        })}
      </nav>

      <div className="campaign-step-pane">
        {state.error && (
          <div className="banner is-danger" role="alert">
            <div className="banner-text">
              <Icon name="warning" size={14} aria-hidden="true" />
              <span>{state.error}</span>
            </div>
          </div>
        )}
        {stepBody}
      </div>
    </CampaignSheet>
  );
}
