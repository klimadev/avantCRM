import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type {
  AiAgentDto, CampaignDto, CampaignRecipientDto,
  ChannelConnectionDto,
  CreateCampaignResult,
  RecipientPage,
  ContactDto,
} from '@avantcrm/contracts';
import { useAuth } from '../auth/auth-context';
import { Icon } from '../components/Icon';
import { fetchAiAgents, fetchEquipeAgents } from '../components/ai/aiApi';
import { Sheet } from '../components/Sheet';
import { EmptyState, ErrorState, LoadingSkeleton } from '../components/Ui';
import { NovaConexaoSheet } from '../components/NovaConexaoSheet';
import { apiRequest, errorMessage } from '../lib/api';
import { formatDate, formatNumber } from '../lib/format';
import { useAnimatedNumber } from '../lib/useAnimatedNumber';
import { DataTable } from '../components/DataTable';
import type { DataTableColumn } from '../components/DataTable';
import '../styles/campaigns.css';
import type { CampaignStatus, RecipientStatus, CreateStepKey, ConnectionStepState, SourceStepState, MessageStepState, ReviewStepState, CreateCampaignState, CampaignDetailState, CampaignDraft, CsvPreviewRow } from './campaigns/campaignUtils';
import { STATUS_LABELS, STATUS_COUNT_TITLES, createSteps, STEP_URL_VALUES, STEP_KEY_BY_URL, STEP_NEXT_LABEL, STEP_PREV_LABEL, missingForStep, firstInvalidFieldId, isCreateDirty, isMessageStepValid, FieldErrorRow, buildCreateState, renderInterpolatedPreview, timezoneOptions, DRAFT_STORAGE_KEY, readCampaignDraft, isDraftDirty, canProceed, campaignRow_actions, handleCampaignRowAction, csvPreviewColumns, contactsSelectionColumns, campaignScheduleBadge, reviewScheduleText, pad2, WINDOW_PRESETS, isCampaignBlocked } from './campaigns/campaignUtils';

import { CampaignDetailSheet } from './campaigns/CampaignDetailSheet';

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
  const [messageStep, setMessageStep] = useState<MessageStepState>({ messageVariants: [''], sendMode: 'template', reviewMode: 'required', aiBriefing: '' });
  const [reviewStep, setReviewStep] = useState<ReviewStepState>({ dailyLimit: '10', timezone: 'America/Sao_Paulo', aiAgentId: null, replyAiAgentId: null, startsAt: null, windowStartHour: null, windowEndHour: null, skipLandlines: false });
  const [aiAgents, setAiAgents] = useState<AiAgentDto[]>([]);
  useEffect(() => {
    let cancelled = false;
    const load = user?.role.permissions.includes('ia.manage') ? fetchAiAgents() : fetchEquipeAgents();
    load.then((list) => { if (!cancelled) setAiAgents(list.filter((a) => a.enabled)); }).catch(() => { if (!cancelled) setAiAgents([]); });
    return () => { cancelled = true; };
  }, [user]);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createBusy, setCreateBusy] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);
  const [variantUndo, setVariantUndo] = useState<{ text: string; index: number; label: string } | null>(null);
  const variantUndoTimer = useRef<number | undefined>(undefined);
  const removeVariantWithUndo = useCallback((idx: number, current: string[]) => {
    const removed = current[idx] ?? '';
    if (!removed.trim()) {
      setMessageStep((prev) => ({ ...prev, messageVariants: prev.messageVariants.filter((_, i) => i !== idx) }));
      return;
    }
    setMessageStep((prev) => ({ ...prev, messageVariants: prev.messageVariants.filter((_, i) => i !== idx) }));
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
        return { ...prev, messageVariants: arr };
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
    const next = typeof action === 'function' ? action(current) : action;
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
    if (next.messageVariants !== current.messageVariants || next.sendMode !== current.sendMode || next.reviewMode !== current.reviewMode || next.aiBriefing !== current.aiBriefing) {
      setMessageStep((prev) => (prev.messageVariants === next.messageVariants && prev.sendMode === (next.sendMode ?? 'template') && prev.reviewMode === (next.reviewMode ?? 'required') && prev.aiBriefing === (next.aiBriefing ?? '') ? prev : { messageVariants: next.messageVariants, sendMode: next.sendMode ?? 'template', reviewMode: next.reviewMode ?? 'required', aiBriefing: next.aiBriefing ?? '' }));
    }
    if (next.dailyLimit !== current.dailyLimit || next.timezone !== current.timezone || next.aiAgentId !== current.aiAgentId || next.replyAiAgentId !== current.replyAiAgentId || next.startsAt !== current.startsAt || next.windowStartHour !== current.windowStartHour || next.windowEndHour !== current.windowEndHour || next.skipLandlines !== current.skipLandlines) {
      setReviewStep((prev) => (prev.dailyLimit === next.dailyLimit && prev.timezone === next.timezone && prev.aiAgentId === (next.aiAgentId ?? null) && prev.replyAiAgentId === (next.replyAiAgentId ?? null) && prev.startsAt === next.startsAt && prev.windowStartHour === next.windowStartHour && prev.windowEndHour === next.windowEndHour && prev.skipLandlines === next.skipLandlines ? prev : { dailyLimit: next.dailyLimit, timezone: next.timezone, aiAgentId: next.aiAgentId ?? null, replyAiAgentId: next.replyAiAgentId ?? null, startsAt: next.startsAt, windowStartHour: next.windowStartHour, windowEndHour: next.windowEndHour, skipLandlines: next.skipLandlines }));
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
  const setEditing = (v: CampaignDetailState['editing']) => updateDetail({ editing: v });
  const [sortColumn, setSortColumn] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc' | null>(null);
  const [confirmDiscardCreate, setConfirmDiscardCreate] = useState(false);
  const [detailSuccess, setDetailSuccess] = useState<{ id: string; message: string } | null>(null);
  const [detailSaveError, setDetailSaveError] = useState<string | null>(null);
  const detailSaveErrorScoped = detailSaveError ? { id: detailId, message: detailSaveError } : null;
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
        sendMode: messageStep.sendMode ?? 'template',
        reviewMode: messageStep.reviewMode ?? 'required',
        aiBriefing: messageStep.aiBriefing ?? '',
        aiAgentId: reviewStep.aiAgentId ?? null,
        replyAiAgentId: reviewStep.replyAiAgentId ?? null,
        skipLandlines: reviewStep.skipLandlines,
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

  const loadDetailReqId = useRef(0);
  const loadDetail = useCallback(async (id: string) => {
    const reqId = ++loadDetailReqId.current;
    updateDetail({ loading: true, error: null, campaign: null, recipients: [], page: 1, total: 0 });
    try {
      const [campaign, recipientsPage] = await Promise.all([
        apiRequest<CampaignDto>(`/api/campaigns/${id}`),
        apiRequest<RecipientPage>(`/api/campaigns/${id}/recipients?page=1&pageSize=20`),
      ]);
      if (loadDetailReqId.current !== reqId) return; // outra carga na frente — descarta este resultado
      updateDetail({ campaign, recipients: recipientsPage.items, total: recipientsPage.total, loading: false });
    } catch (e) {
      if (loadDetailReqId.current !== reqId) return;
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
      setDetailSuccess(null);
      setDetailSaveError(null);
      void loadDetail(id);
    } else {
      setDetailId(null);
      setDetailSuccess(null);
      setDetailSaveError(null);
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
    setMessageStep({ messageVariants: [''], sendMode: 'template', reviewMode: 'required', aiBriefing: '' });
    setReviewStep({ dailyLimit: '10', timezone: 'America/Sao_Paulo', aiAgentId: null, replyAiAgentId: null, startsAt: null, windowStartHour: null, windowEndHour: null, skipLandlines: false });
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
      setMessageStep({ messageVariants: draft.messageVariants?.length ? draft.messageVariants : [''], sendMode: draft.sendMode ?? 'template', reviewMode: draft.reviewMode ?? 'required', aiBriefing: draft.aiBriefing ?? '' });
      setReviewStep({ dailyLimit: draft.dailyLimit || '10', timezone: draft.timezone || 'America/Sao_Paulo', aiAgentId: draft.aiAgentId ?? null, replyAiAgentId: draft.replyAiAgentId ?? null, startsAt: draft.startsAt ?? null, windowStartHour: draft.windowStartHour ?? null, windowEndHour: draft.windowEndHour ?? null, skipLandlines: draft.skipLandlines ?? false });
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
    // Auto-parse on valid file drop
    if (file) {
      setCreateState((s) => ({ ...s, busy: true }));
      const formData = new FormData();
      formData.append('file', file);
      apiRequest<{ headers: string[]; rows: Record<string, string>[] }>(
        '/api/campaigns/csv-preview',
        { method: 'POST', body: formData }
      ).then((preview) => {
        setCreateState((s) => ({ ...s, csvPreview: preview, busy: false }));
      }).catch((e) => {
        setCreateState((s) => ({ ...s, error: errorMessage(e), busy: false }));
      });
    }
  }, []);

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
    const { connectionId, name, sourceType, dailyLimit, timezone, messageVariants, csvFile, csvPreview, phoneColumn, selectedContactIds, aiAgentId, replyAiAgentId, sendMode, reviewMode, aiBriefing, startsAt, windowStartHour, windowEndHour, skipLandlines } = createState;
    const isAi = sendMode === 'ai';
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
    if (isAi) {
      const selectedAgent = aiAgents.find((a) => a.id === aiAgentId);
      const agentHasInstructions = selectedAgent?.instructions?.trim();
      if (!aiAgentId) {
        setCreateState((s) => ({ ...s, step: 'message', error: 'Escolha o agente de IA' }));
        const next = new URLSearchParams(searchParams);
        next.set('step', STEP_URL_VALUES.message);
        setSearchParams(next, { replace: true });
        focusFirstInvalid('message');
        return;
      }
      if (!agentHasInstructions && !aiBriefing?.trim()) {
        setCreateState((s) => ({ ...s, step: 'message', error: 'Descreva o objetivo da mensagem ou escolha um agente com instruções pré-definidas' }));
        const next = new URLSearchParams(searchParams);
        next.set('step', STEP_URL_VALUES.message);
        setSearchParams(next, { replace: true });
        focusFirstInvalid('message');
        return;
      }
    } else if (messageVariants.some((v) => !v.trim())) {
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
        formData.append('startsAt', startsAt ?? '');
        formData.append('windowStartHour', windowStartHour != null ? String(windowStartHour) : '');
        formData.append('windowEndHour', windowEndHour != null ? String(windowEndHour) : '');
        formData.append('skipLandlines', skipLandlines ? 'true' : 'false');
        formData.append('messageVariants', JSON.stringify(isAi ? [] : messageVariants));
        formData.append('sendMode', sendMode ?? 'template');
        formData.append('reviewMode', reviewMode ?? 'required');
        if (aiBriefing) formData.append('aiBriefing', aiBriefing);
        if (aiAgentId) formData.append('aiAgentId', aiAgentId);
        if (replyAiAgentId) formData.append('replyAiAgentId', replyAiAgentId);
        result = await apiRequest<CreateCampaignResult>('/api/campaigns', { method: 'POST', body: formData });
      } else {
        result = await apiRequest<CreateCampaignResult>('/api/campaigns', {
          method: 'POST',
          body: { connectionId, name, sourceType: 'contacts', contactIds: selectedContactIds, dailyLimit: Math.max(1, Math.min(500, parseInt(dailyLimit) || 10)), timezone, startsAt: startsAt ?? undefined, windowStartHour: windowStartHour ?? undefined, windowEndHour: windowEndHour ?? undefined, skipLandlines, messageVariants: isAi ? [] : messageVariants, aiAgentId: aiAgentId ?? undefined, replyAiAgentId: replyAiAgentId ?? undefined, sendMode: sendMode ?? 'template', reviewMode: reviewMode ?? 'required', aiBriefing: aiBriefing?.trim() ? aiBriefing.trim() : undefined },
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
        setDetailSuccess({ id, message: 'Campanha pausada.' });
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
        setDetailSuccess({ id, message: 'Campanha retomada.' });
      }
    } catch (e) {
      const msg = errorMessage(e);
      if (detailId === id) updateDetail({ error: msg });
      setPageError(msg);
    }
  }, [reload, detailId, loadDetail, updateDetail]);

  const handleSyncReplies = useCallback(async (id: string) => {
    try {
      const result = await apiRequest<{ synced: number; updated: number }>(`/api/campaigns/${id}/sync-replies`, { method: 'POST' });
      if (detailId === id) {
        await loadDetail(id);
        setDetailSuccess({ id, message: result.updated > 0 ? `${result.updated} resposta(s) sincronizada(s).` : 'Nenhuma resposta nova encontrada.' });
      }
    } catch (e) {
      const msg = errorMessage(e);
      if (detailId === id) updateDetail({ error: msg });
      setPageError(msg);
    }
  }, [detailId, loadDetail, updateDetail]);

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
      render: (_, campaign) => {
        const scheduleBadge = campaignScheduleBadge(campaign);
        return (
          <div className="campaign-name-cell">
            <strong>{campaign.name}</strong>
            {isCampaignBlocked(campaign) && campaign.blockedUntil && (
              <>
                <span className="blocked-badge" title={`Bloqueada até ${formatDate(campaign.blockedUntil)}`}>
                  <Icon name="warning" size={14} aria-hidden="true" /> Bloqueada
                </span>
                <span className="blocked-until">até {formatDate(campaign.blockedUntil)}</span>
              </>
            )}
            {scheduleBadge && (
              <span className={`status-badge ${scheduleBadge.key}`} title={scheduleBadge.key === 'agendada' ? 'Envio ainda não iniciado' : 'Fora da janela comercial de envio'}>
                <Icon name="clock" size={11} aria-hidden="true" />{scheduleBadge.label}
              </span>
            )}
          </div>
        );
      },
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

  const handleGenerateRecipient = useCallback(async (recipientId: string) => {
    const campaign = detailStateRef.current.campaign;
    if (!campaign) return;
    try {
      const updated = await apiRequest<CampaignRecipientDto>(`/api/campaigns/${campaign.id}/recipients/${recipientId}/generate`, { method: 'POST', body: {} });
      updateDetail({ recipients: detailStateRef.current.recipients.map((r) => r.id === recipientId ? updated : r) });
      setDetailSuccess({ id: campaign.id, message: 'Mensagem gerada com IA.' });
    } catch (e) { setDetailSaveError(errorMessage(e)); updateDetail({ error: errorMessage(e) }); }
  }, [updateDetail]);

  const handleReviewRecipient = useCallback(async (recipientId: string, action: 'approve' | 'reject' | 'edit', message?: string) => {
    const campaign = detailStateRef.current.campaign;
    if (!campaign) return;
    try {
      const updated = await apiRequest<CampaignRecipientDto>(`/api/campaigns/${campaign.id}/recipients/${recipientId}/review`, { method: 'PATCH', body: { action, ...(message ? { message } : {}) } });
      updateDetail({ recipients: detailStateRef.current.recipients.map((r) => r.id === recipientId ? updated : r) });
      setDetailSuccess({ id: campaign.id, message: action === 'reject' ? 'Mensagem rejeitada.' : 'Mensagem aprovada para envio.' });
    } catch (e) { setDetailSaveError(errorMessage(e)); updateDetail({ error: errorMessage(e) }); }
  }, [updateDetail]);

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
      setDetailSuccess({ id: campaign.id, message: `${formatNumber(merged.length)} de ${formatNumber(nextPage.total)} destinatários carregados.` });
    } catch (e) {
      updateDetail({ error: errorMessage(e), loading: false });
    }
  }, [detailState, updateDetail]);

  const statusCounts = useMemo(() => {
    const counts: Record<CampaignStatus, number> = { generating: 0, awaiting_review: 0, running: 0, paused: 0, finished: 0 };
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
        <div className="campaigns-summary-main">
          <div className="campaigns-summary-count">
            <span className="summary-icon" aria-hidden="true"><Icon name="send" size={18} /></span>
            <div>
              <strong>{formatNumber(animatedTotal)}</strong>
              <span>{(campaigns?.length ?? 0) === 1 ? '1 campanha' : 'campanhas'}</span>
            </div>
          </div>
        </div>
        <div className="campaign-status-counts">
          {(['running', 'paused', 'finished'] as CampaignStatus[]).map((status) => (
            <span key={status} className={`status-count ${status}`} title={STATUS_COUNT_TITLES[status]}>
              <span className="status-count-dot" aria-hidden="true" />
              <span className="status-count-label">{STATUS_COUNT_TITLES[status]}</span>
              <span className="status-count-value tabular-nums">{formatNumber(statusCounts[status])}</span>
            </span>
          ))}
        </div>
      </section>

      {detailId && detailState.campaign ? (
        // Full-width detail view (replaces list when detail is open)
        <section className="panel campaigns-panel campaigns-detail-view">
          <div className="detail-view-header">
            <button
              type="button"
              className="button button-quiet"
              onClick={closeDetail}
              aria-label="Voltar à lista de campanhas"
            >
              <Icon name="chevron-down" size={16} className="chevron-left" aria-hidden="true" />Voltar
            </button>
            <h2>{detailState.campaign.name}</h2>
            {detailState.campaign && canManage && !detailState.editing && (
              <div className="detail-view-actions">
                <>
                  <button
                    type="button"
                    className="button button-quiet"
                    onClick={() => { void handleSyncReplies(detailState.campaign!.id); }}
                    disabled={detailState.loading}
                    aria-busy={detailState.loading}
                  >
                    <Icon name="refresh" size={14} aria-hidden="true" />Verificar respostas
                  </button>
                  {detailState.campaign.status === 'running' && (
                    <button
                      type="button"
                      className="button button-primary"
                      onClick={() => { void handlePause(detailState.campaign!.id); }}
                      disabled={detailState.loading}
                    >
                      <Icon name="pause" size={14} />Pausar
                    </button>
                  )}
                  {detailState.campaign.status === 'paused' && !isCampaignBlocked(detailState.campaign) && (
                    <button
                      type="button"
                      className="button button-primary"
                      onClick={() => { void handleResume(detailState.campaign!.id); }}
                      disabled={detailState.loading}
                    >
                      <Icon name="play" size={14} aria-hidden="true" />Retomar
                    </button>
                  )}
                  {detailState.campaign.status === 'paused' && isCampaignBlocked(detailState.campaign) && (
                    <span className="strength-note" role="status">Falta: aguardar o desbloqueio em {formatDate(detailState.campaign.blockedUntil!)}</span>
                  )}
                  {(detailState.campaign.status === 'generating' || detailState.campaign.status === 'awaiting_review' || detailState.campaign.status === 'finished') && (
                    <button
                      type="button"
                      className="button button-quiet"
                      onClick={() => setEditing({ name: detailState.campaign!.name, dailyLimit: String(detailState.campaign!.dailyLimit ?? 10), messageVariants: detailState.campaign!.messageVariants, aiAgentId: detailState.campaign!.aiAgentId ?? null, replyAiAgentId: detailState.campaign!.replyAiAgentId ?? null, sendMode: detailState.campaign!.sendMode ?? 'template', reviewMode: detailState.campaign!.reviewMode ?? 'required', aiBriefing: detailState.campaign!.aiBriefing ?? null })}
                      disabled={detailState.loading}
                    >
                      <Icon name="edit" size={14} aria-hidden="true" />Editar
                    </button>
                  )}
                </>
              </div>
            )}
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
            saveError={detailSaveErrorScoped?.id === detailId ? detailSaveErrorScoped.message : null}
            successMessage={detailSuccess?.id === detailId ? detailSuccess.message : null}
            onDismissSuccess={() => setDetailSuccess(null)}
            connections={connections ?? []}
            canManage={canManage}
            aiAgents={aiAgents}
            onGenerateRecipient={handleGenerateRecipient}
            onReviewRecipient={handleReviewRecipient}
          />
        </section>
      ) : (
        // List view
        <section className="panel campaigns-panel">
          <div className="panel-header">
            <div>
              <h2>Campanhas</h2>
            </div>
            {!!campaigns?.length && (
              <div>
                <button className="button button-primary" type="button" onClick={handleCreateOpen} disabled={createOpen || !canManage} aria-disabled={!canManage || undefined}>
                  <Icon name="plus" size={14} />Nova campanha
                </button>
                {!canManage && <p className="permission-note">Sem permissão para criar campanhas — é necessário ter permissão para gerenciar campanhas.</p>}
              </div>
            )}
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
                action={canManage ? <button className="button button-primary" type="button" onClick={handleCreateOpen}><Icon name="plus" size={15} />Criar campanha</button> : <button className="button button-secondary" type="button" disabled aria-disabled="true"><Icon name="plus" size={15} />Criar campanha</button>}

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
      )}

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
                  {createState.busy ? <><span className="button-spinner" aria-hidden="true" />Criando…</> : <><Icon name="play" size={14} aria-hidden="true" />{createState.sendMode === 'ai' ? 'Criar e gerar mensagens' : 'Criar e iniciar envios'}</>}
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
            aiAgents={aiAgents}
            goCreateStep={goCreateStep}
            submitCampaign={submitCampaign}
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
  aiAgents: AiAgentDto[];
  goCreateStep: (step: CreateStepKey) => void;
  submitCampaign: () => Promise<void>;
}

function isStepValidForNavigation(stepKey: CreateStepKey, state: CreateCampaignState): boolean {
  if (stepKey === 'connection') return !!state.connectionId && !!state.name.trim();
  if (stepKey === 'source') {
    if (state.sourceType === 'csv') return !!state.csvFile && !!state.phoneColumn && !!state.csvPreview;
    return state.selectedContactIds.length > 0;
  }
  if (stepKey === 'message') return isMessageStepValid(state);
  return true;
}

function CreateCampaignSheet({
  connections,
  createState,
  setCreateState,
  handleCsvFileChange,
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
  aiAgents,
  goCreateStep,
  submitCampaign,
}: CreateCampaignSheetProps) {
  const [novaConexaoOpen, setNovaConexaoOpen] = useState(false);
  const [contactsTried, setContactsTried] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [clearConfirm, setClearConfirm] = useState(false);
  const csvFileInput = useRef<HTMLInputElement>(null);
  const { step, connectionId, name, sourceType, dailyLimit, timezone, messageVariants, csvFile, csvPreview, phoneColumn, selectedContactIds, contacts, error, busy, aiAgentId, replyAiAgentId, sendMode, reviewMode, aiBriefing, startsAt, windowStartHour, windowEndHour, skipLandlines } = createState;
  const isAiMode = sendMode === 'ai';
  const windowPreset = WINDOW_PRESETS.find((p) => p.start === windowStartHour && p.end === windowEndHour);
  const HOURS = Array.from({ length: 24 }, (_, h) => h);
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
              {!csvPreview && !busy && <p className="field-hint">Processando arquivo…</p>}
              {csvFile && !csvPreview && busy && <p className="field-hint"><span className="button-spinner" aria-hidden="true" style={{marginRight:6}}/>Analisando CSV…</p>}
              {hasSourceError && csvPreview && !phoneColumn && <FieldErrorRow id="phone-column-error" message="Escolha a coluna de telefone no CSV" />}
            </div>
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

  // AI Variable Chips - clickable chips to insert {{variable}} into briefing
  function AIVariableChips({
    sourceType,
    csvHeaders,
    contacts,
    onInsertVariable,
    disabled,
  }: {
    sourceType: 'csv' | 'contacts';
    csvHeaders: string[];
    contacts: ContactDto[];
    onInsertVariable: (variable: string) => void;
    disabled: boolean;
  }) {
    const [showAll, setShowAll] = useState(false);
    
    // Determine available variables
    const variables = useMemo(() => {
      if (sourceType === 'csv') {
        return csvHeaders;
      }
      // Contact fields available
      return ['nome', 'telefone', 'email', 'cargo', 'empresa', 'documento', 'origem', 'tags'];
    }, [sourceType, csvHeaders, contacts]);
    
    // Filter to show only first 6 by default
    const displayVariables = showAll ? variables : variables.slice(0, 6);
    const hasMore = variables.length > 6;
    
    if (variables.length === 0) return null;
    
    return (
      <div className="ai-variable-chips">
        <span className="ai-chips-label">Variáveis disponíveis:</span>
        <div className="ai-chips-list">
          {displayVariables.map((variable) => (
            <button
              key={variable}
              type="button"
              className="ai-chip"
              onClick={() => onInsertVariable(variable)}
              disabled={disabled}
              aria-label={`Inserir {{${variable}}}`}
            >
              {'{{' + variable + '}}'}
            </button>
          ))}
          {hasMore && (
            <button
              type="button"
              className="ai-chip ai-chip-more"
              onClick={() => setShowAll(!showAll)}
              disabled={disabled}
              aria-label={showAll ? 'Mostrar menos variáveis' : 'Mostrar mais variáveis'}
            >
              {showAll ? 'Mostrar menos' : `+${variables.length - 6} mais`}
            </button>
          )}
        </div>
      </div>
    );
  }

  const renderMessageStep = () => (
    <div className="drawer-section step-content">
      <div className="section-heading"><div><h3>Mensagem</h3><p>{isAiMode ? 'A IA escreve uma mensagem diferente para cada destinatário, usando todas as colunas do CSV ou todos os dados do contato.' : 'Escreva as variantes ou deixe a IA escrever por destinatário.'}</p></div></div>
      {error && <div className="inline-error" id="campaign-error-summary" role="alert">{error}</div>}
      <fieldset className="ai-mode-fieldset">
        <legend className="field-label">Como a mensagem será escrita?</legend>
        <div className="radio-group" role="radiogroup" aria-label="Modo de escrita da mensagem">
          <label className={`radio-option${!isAiMode ? ' radio-option--selected' : ''}`}>
            <input type="radio" name="sendMode" value="template" checked={!isAiMode} onChange={() => setCreateState((s) => ({ ...s, sendMode: 'template', error: null }))} disabled={busy} />
            <span className="radio-content"><div><strong>Escrever variantes</strong><span>Mesmo texto para todos, com {'{{coluna}}'} interpolado por destinatário.</span></div></span>
          </label>
          <label className={`radio-option${isAiMode ? ' radio-option--selected' : ''}`}>
            <input type="radio" name="sendMode" value="ai" checked={isAiMode} onChange={() => setCreateState((s) => ({ ...s, sendMode: 'ai', error: null }))} disabled={busy} />
            <span className="radio-content"><div><strong><Icon name="spark" size={12} aria-hidden="true" /> Escrever com IA</strong><span>Uma mensagem única por destinatário, gerada do objetivo + contexto completo dele.</span></div></span>
          </label>
        </div>
      </fieldset>
      {isAiMode ? (
        <div className="ai-config">
          {(() => {
            const selectedAgent = aiAgents.find((a) => a.id === aiAgentId);
            const agentHasInstructions = selectedAgent?.instructions?.trim();
            return (
              <div>
                <div className="field">
                  <label className="field-label" htmlFor="campaign-ai-agent-message">Agente de IA que escreve a mensagem</label>
                  <select id="campaign-ai-agent-message" className="text-input campaign-ai-select" value={aiAgentId ?? ''} onChange={(e) => setCreateState((s) => ({ ...s, aiAgentId: e.target.value || null, error: null }))} disabled={busy}>
                    <option value="">Escolha o agente…</option>
                    {aiAgents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                  <span className="field-hint">Só usado quando o modo é IA. Pode ser diferente do agente que responde aos leads.</span>
                  {aiAgents.length === 0 && <span className="field-hint" role="note">Nenhum agente disponível — crie um em Equipe › Agentes de IA.</span>}
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="campaign-ai-briefing">Objetivo da mensagem</label>
                  <textarea id="campaign-ai-briefing" name="aiBriefing" autoComplete="off" spellCheck={false} className="text-input" value={aiBriefing ?? ''} onChange={(e) => setCreateState((s) => ({ ...s, aiBriefing: e.target.value, error: null }))} rows={3} placeholder="Ex.: apresentar a proposta, mencionar a empresa/cargo da linha e convidar para uma conversa de 15 min." disabled={busy} />
                  <span className="field-hint">{formatNumber((aiBriefing ?? '').length)}/2000 — a IA combina isto com todo o contexto do destinatário. {agentHasInstructions && <span className="text-success">Opcional — o agente já tem instruções.</span>}</span>
                </div>
                <AIVariableChips 
                  sourceType={sourceType}
                  csvHeaders={csvPreview?.headers ?? []}
                  contacts={contacts}
                  onInsertVariable={(variable) => setCreateState((s) => ({ ...s, aiBriefing: (s.aiBriefing ?? '') + ' {{' + variable + '}}', error: null }))}
                  disabled={busy}
                />
                <fieldset className="ai-mode-fieldset">
                  <legend className="field-label">Antes de enviar</legend>
                  <div className="radio-group" role="radiogroup" aria-label="Revisão das mensagens geradas">
                    <label className={`radio-option${(reviewMode ?? 'required') === 'required' ? ' radio-option--selected' : ''}`}>
                      <input type="radio" name="reviewMode" value="required" checked={(reviewMode ?? 'required') === 'required'} onChange={() => setCreateState((s) => ({ ...s, reviewMode: 'required', error: null }))} disabled={busy} />
                      <span className="radio-content"><div><strong>Revisar cada mensagem (recomendado)</strong><span>Nada é enviado sem você aprovar — pode editar, rejeitar ou regenerar por destinatário.</span></div></span>
                    </label>
                    <label className={`radio-option${reviewMode === 'auto' ? ' radio-option--selected' : ''}`}>
                      <input type="radio" name="reviewMode" value="auto" checked={reviewMode === 'auto'} onChange={() => setCreateState((s) => ({ ...s, reviewMode: 'auto', error: null }))} disabled={busy} />
                      <span className="radio-content"><div><strong>Enviar automaticamente</strong><span>A IA gera e envia no limite diário da campanha, sem revisão.</span></div></span>
                    </label>
                  </div>
                </fieldset>
                <p className="strength-note">Contexto usado por destinatário: {sourceType === 'csv' ? 'todas as colunas da linha do CSV' : 'todos os dados do contato (nome, cargo, empresa, documentos e origem)'}.</p>
              </div>
            );
          })()}
        </div>
      ) : (
      <>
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
      </>
      )}
    </div>
  );

  const renderConfigStep = () => {
    const filledVariants = messageVariants.filter((v) => v.trim()).length;
    const limitValue = Math.max(1, Math.min(500, parseInt(dailyLimit) || 10));
    return (
    <div className="drawer-section step-content">
      <div className="section-heading"><div><h3>Configuração</h3></div></div>
      {error && <div className="inline-error" id="campaign-error-summary" role="alert">{error}</div>}
      <dl className="review-summary">
        <div><dt>Nome</dt><dd>{name || '—'}</dd></div>
        <div><dt>Conexão</dt><dd>{connection?.name ? `${connection.name}` : '—'}</dd></div>
        <div><dt>Origem</dt><dd>{sourceType === 'csv' ? `CSV — amostra de ${formatNumber(csvPreview?.rows.length ?? 0)} linhas, envio para o total do arquivo` : `Contatos (${formatNumber(selectedContactIds.length)} selecionados)`}</dd></div>
        <div><dt>Limite diário</dt><dd><span className="tabular-nums">{formatNumber(limitValue)}</span> envios/dia</dd></div>
        <div><dt>Fuso horário</dt><dd>{timezone}</dd></div>
        <div><dt>Envio</dt><dd>{reviewScheduleText({ startsAt, windowStartHour, windowEndHour, timezone })}</dd></div>
        <div><dt>Modo de mensagem</dt><dd>{isAiMode ? `IA — ${aiAgents.find((a) => a.id === aiAgentId)?.name ?? 'sem agente'}` : 'Variantes escritas'}</dd></div>
        <div><dt>Revisão</dt><dd>{isAiMode ? (reviewMode === 'auto' ? 'Envio automático sem revisão' : 'Você aprova cada mensagem antes do envio') : '—'}</dd></div>
        <div><dt>Números</dt><dd>{skipLandlines ? 'Pular números de fixo (começam com 3 após DDD)' : 'Todos os números enviados'}</dd></div>
        {isAiMode ? <div><dt>Objetivo</dt><dd>{aiBriefing?.trim() || '—'}</dd></div> : <div><dt>Variantes</dt><dd><span className="tabular-nums">{formatNumber(filledVariants)}</span> de <span className="tabular-nums">{formatNumber(messageVariants.length)}</span> preenchidas (máximo de <span className="tabular-nums">5</span>)</dd></div>}
        <div><dt>Agente de IA (respostas automáticas)</dt><dd>{replyAiAgentId ? aiAgents.find((a) => a.id === replyAiAgentId)?.name : 'Nenhum — respostas manuais'}</dd></div>
      </dl>
      <div className="field">
        <label className="field-label" htmlFor="campaign-schedule-start">Início do envio</label>
        <div className="radio-group" role="radiogroup" aria-label="Início do envio">
          <label className={`radio-option${startsAt == null ? ' radio-option--selected' : ''}`}>
            <input type="radio" name="schedule-start-mode" value="now" checked={startsAt == null} onChange={() => setCreateState((s) => ({ ...s, startsAt: null }))} disabled={busy} />
            <span className="radio-content"><div><strong>Agora (imediato)</strong><span>Envia assim que a campanha for iniciada.</span></div></span>
          </label>
          <label className={`radio-option${startsAt != null ? ' radio-option--selected' : ''}`}>
            <input type="radio" name="schedule-start-mode" value="scheduled" checked={startsAt != null} onChange={() => setCreateState((s) => ({ ...s, startsAt: s.startsAt || '' }))} disabled={busy} />
            <span className="radio-content"><div><strong>Agendar</strong><span>Escolher data e hora do início do envio</span></div></span>
            <input id="campaign-schedule-start" name="startsAt" type="datetime-local" value={startsAt ?? ''} onChange={(e) => setCreateState((s) => ({ ...s, startsAt: e.target.value || null }))} disabled={busy || startsAt == null} className="text-input" />
          </label>
        </div>
      </div>
      <div className="field">
        <label className="field-label" htmlFor="campaign-window-mode">Horário comercial</label>
        <div className="radio-group" role="radiogroup" aria-label="Horário comercial">
          <label className={`radio-option${windowStartHour == null ? ' radio-option--selected' : ''}`}>
            <input type="radio" name="window-mode" value="none" checked={windowStartHour == null} onChange={() => setCreateState((s) => ({ ...s, windowStartHour: null, windowEndHour: null }))} disabled={busy} />
            <span className="radio-content"><div><strong>Sem limite</strong><span>Envia a qualquer hora do dia.</span></div></span>
          </label>
          <label className={`radio-option${windowStartHour != null ? ' radio-option--selected' : ''}`}>
            <input type="radio" name="window-mode" value="window" checked={windowStartHour != null} onChange={() => setCreateState((s) => ({ ...s, windowStartHour: s.windowStartHour ?? 8, windowEndHour: s.windowEndHour ?? 18 }))} disabled={busy} />
            <span className="radio-content"><div><strong>Janela</strong><span>Só envia dentro do horário definido.</span></div></span>
          </label>
        </div>
        {windowStartHour != null && (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <label className="select-field" style={{ flex: '0 0 170px', minWidth: 0 }}>
              <span className="sr-only">Preset de horário</span>
              <select
                id="campaign-window-preset"
                value={windowPreset ? windowPreset.label : 'Personalizado'}
                onChange={(e) => {
                  const p = WINDOW_PRESETS.find((x) => x.label === e.target.value);
                  if (p) setCreateState((s) => ({ ...s, windowStartHour: p.start, windowEndHour: p.end }));
                }}
                disabled={busy}
              >
                <option value="Comercial (8h–18h)">Comercial (8h–18h)</option>
                <option value="9h–17h">9h–17h</option>
                <option value="8h–20h">8h–20h</option>
                <option value="Personalizado">Personalizado</option>
              </select>
            </label>
            <label className="select-field" style={{ flex: '0 0 110px', minWidth: 0 }}>
              <span className="sr-only">Hora de início</span>
              <select id="campaign-window-start" value={String(windowStartHour ?? '')} onChange={(e) => setCreateState((s) => ({ ...s, windowStartHour: e.target.value ? parseInt(e.target.value, 10) : null }))} disabled={busy}>
                <option value="">—</option>
                {HOURS.map((h) => <option key={h} value={String(h)}>{pad2(h)}h</option>)}
              </select>
              <Icon name="chevron-down" size={14} />
            </label>
            <span style={{ color: 'var(--ink-500)', fontSize: 11, lineHeight: 1 }}>–</span>
            <label className="select-field" style={{ flex: '0 0 110px', minWidth: 0 }}>
              <span className="sr-only">Hora de fim</span>
              <select id="campaign-window-end" value={String(windowEndHour ?? '')} onChange={(e) => setCreateState((s) => ({ ...s, windowEndHour: e.target.value ? parseInt(e.target.value, 10) : null }))} disabled={busy}>
                <option value="">—</option>
                {HOURS.map((h) => <option key={h} value={String(h)}>{pad2(h)}h</option>)}
              </select>
              <Icon name="chevron-down" size={14} />
            </label>
            <span className="field-hint">Janela de {pad2(windowStartHour ?? 0)}h às {pad2(windowEndHour ?? 0)}h (início inclusivo, fim exclusivo)</span>
          </div>
        )}
      </div>
      <div className="field">
        <label className={`radio-option${skipLandlines ? ' radio-option--selected' : ''}`} htmlFor="campaign-skip-landlines">
          <input id="campaign-skip-landlines" type="checkbox" checked={skipLandlines} onChange={(e) => setCreateState((s) => ({ ...s, skipLandlines: e.target.checked }))} disabled={busy} />
          <span className="radio-content"><div><strong>Pular números que não são celulares</strong><span>Pula números cujo 1º dígito após DDI+DDD for 3 (maioria é fixo, sem WhatsApp). Toggle — 3 não garante ausência de WhatsApp, só aumenta a chance.</span></div></span>
        </label>
      </div>
      <div className="field">
        <label className="field-label" htmlFor="campaign-ai-agent-resposta">Agente de IA (respostas automáticas)</label>
        <select id="campaign-ai-agent-resposta" className="text-input campaign-ai-select" value={replyAiAgentId ?? ''} onChange={(e) => setCreateState((s) => ({ ...s, replyAiAgentId: e.target.value || null }))} disabled={busy}>
          <option value="">Nenhum — respostas manuais</option>
          {aiAgents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
        <span className="field-hint">Opcional: responde aos leads que respondem à campanha. Pode ser diferente do agente que escreve a mensagem. Vazio = nenhum agente automático.</span>
        {replyAiAgentId && aiAgents.find((a) => a.id === replyAiAgentId && !a.hasKnowledge) && (
          <span className="field-hint" role="note">Sem base de conhecimento — recomendado enviar em Equipe › Agentes de IA antes de iniciar.</span>
        )}
        </div>
    </div>
    );
  };

  const renderReviewStep = () => {
    const { sourceType, csvPreview, selectedContactIds, messageVariants, dailyLimit, aiAgentId, reviewMode, skipLandlines, timezone, name, startsAt, windowStartHour, windowEndHour, aiBriefing, replyAiAgentId } = createState;
    const recipientCount = sourceType === 'csv' ? (csvPreview?.rows.length ?? 0) : selectedContactIds.length;
    const filledVariants = messageVariants.filter((v: string) => v.trim()).length;
    const limitValue = Math.max(1, Math.min(500, parseInt(dailyLimit) || 10));
    const ctaLabel = isAiMode ? 'Criar e gerar mensagens' : 'Criar e iniciar envios';
    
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
        <div><dt>Envio</dt><dd>{reviewScheduleText({ startsAt, windowStartHour, windowEndHour, timezone })}</dd></div>
        <div><dt>Modo de mensagem</dt><dd>{isAiMode ? `IA — ${aiAgents.find((a) => a.id === aiAgentId)?.name ?? 'sem agente'}` : 'Variantes escritas'}</dd></div>
        <div><dt>Revisão</dt><dd>{isAiMode ? (reviewMode === 'auto' ? 'Envio automático sem revisão' : 'Você aprova cada mensagem antes do envio') : '—'}</dd></div>
        <div><dt>Números</dt><dd>{skipLandlines ? 'Pular números de fixo (começam com 3 após DDD)' : 'Todos os números enviados'}</dd></div>
        {isAiMode ? <div><dt>Objetivo</dt><dd>{aiBriefing?.trim() || '—'}</dd></div> : <div><dt>Variantes</dt><dd><span className="tabular-nums">{formatNumber(filledVariants)}</span> de <span className="tabular-nums">{formatNumber(messageVariants.length)}</span> preenchidas (máximo de <span className="tabular-nums">5</span>)</dd></div>}
        <div><dt>Agente de IA (respostas automáticas)</dt><dd>{replyAiAgentId ? aiAgents.find((a) => a.id === replyAiAgentId)?.name : 'Nenhum — respostas manuais'}</dd></div>
      </dl>
      <p className="review-consequence">
        {isAiMode && reviewMode !== 'auto'
          ? <>A campanha é criada em pausa de revisão: gere as mensagens e aprove uma a uma — <strong>nada é enviado sem aprovação</strong> (limite de {formatNumber(limitValue)} envios/dia para a conexão <strong>{connection?.name ?? '—'}</strong>)..</>
          : <>Ao iniciar, a campanha envia até <span className="tabular-nums">{formatNumber(Math.min(limitValue, recipientCount))}</span> mensagens hoje para a conexão <strong>{connection?.name ?? '—'}</strong>
        {sourceType === 'csv' ? <> — amostra de <span className="tabular-nums">{formatNumber(csvPreview?.rows.length ?? 0)}</span> linhas; o envio usa o total do arquivo.</> : <> para <span className="tabular-nums">{formatNumber(recipientCount)}</span> destinatários selecionados.</>}</>}
      </p>
      <div className="step-actions">
        <button type="button" className="button button-quiet" onClick={() => goCreateStep('config')}>
          <Icon name="chevron-left" size={14} aria-hidden="true" />Voltar
        </button>
        <button type="button" className="button button-primary" onClick={submitCampaign} disabled={busy || !canProceed('review', createState)}>
          {busy ? (
            <>
              <span className="spinner" aria-hidden="true"></span>
              {isAiMode ? 'Gerando mensagens…' : 'Iniciando envios…'}
            </>
          ) : (
            <>
              <Icon name={isAiMode ? 'spark' : 'send'} size={14} aria-hidden="true" />
              {ctaLabel}
            </>
          )}
        </button>
      </div>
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
        {step === 'config' && renderConfigStep()}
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
