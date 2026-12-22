import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AiAgentDto,
  CampaignDto,
  CampaignRecipientDto,
  ChannelConnectionDto,
  CreateCampaignResult,
  RecipientPage,
} from '@avantcrm/contracts';
import { useAuth } from '../auth/auth-context';
import { Icon } from '../components/Icon';
import { fetchAiAgents, fetchEquipeAgents } from '../components/ai/aiApi';
import { LoadingSkeleton, ErrorState } from '../components/Ui';
import { usePageHeader } from '../components/shell/page-header-context';
import { apiRequest, errorMessage } from '../lib/api';
import '../styles/campaigns.css';
import {
  STATUS_LABELS,
  RecipientRow,
  computeCampaignStats,
  fmtDate,
  fmtDateTime,
  fmtNum,
  isCampaignBlocked,
  isCampaignScheduled,
  todayRemaining,
  todaySent,
  windowLabel,
  type RecipientStatus,
} from './campaigns/campaignUtils';
import { CampaignSheet } from './campaigns/CampaignSheet';
import { CampaignWizardSheet } from './campaigns/CampaignWizardSheet';
import { CampaignEditSheet } from './campaigns/CampaignEditSheet';

type ListFilter = 'all' | CampaignDto['status'] | 'blocked';
type ListSort = 'created_desc' | 'created_asc' | 'name_asc' | 'sent_desc';

interface RecipientMeta {
  page: number;
  pageSize: number;
  total: number;
  loading: boolean;
  error: string | null;
}

const RECIPIENT_PAGE_SIZE = 200;

export function CampaignsPage() {
  const { user } = useAuth();
  const canManage = user?.role?.permissions?.includes('campaigns.manage') ?? false;

  const [campaigns, setCampaigns] = useState<CampaignDto[] | null>(null);
  const [connections, setConnections] = useState<ChannelConnectionDto[]>([]);
  const [aiAgents, setAiAgents] = useState<AiAgentDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const [listFilter, setListFilter] = useState<ListFilter>('all');
  const [listSearch, setListSearch] = useState('');
  const [listConnection, setListConnection] = useState('all');
  const [listSort, setListSort] = useState<ListSort>('created_desc');

  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<CampaignDto | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CampaignDto | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailCampaign, setDetailCampaign] = useState<CampaignDto | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailAttempt, setDetailAttempt] = useState(0);

  const [recipients, setRecipients] = useState<CampaignRecipientDto[]>([]);
  const [recFilter, setRecFilter] = useState<RecipientStatus | 'all'>('all');
  const [recSearch, setRecSearch] = useState('');
  const [recMeta, setRecMeta] = useState<RecipientMeta>({ page: 1, pageSize: RECIPIENT_PAGE_SIZE, total: 0, loading: false, error: null });
  const [recRefresh, setRecRefresh] = useState(0);
  const [recMoreLoading, setRecMoreLoading] = useState(false);

  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [approvingAll, setApprovingAll] = useState(false);
  const [generatingPending, setGeneratingPending] = useState(false);

  const [toasts, setToasts] = useState<Array<{ id: number; message: string }>>([]);
  const toastSeq = useRef(0);
  const toastTimers = useRef<number[]>([]);

  const notify = useCallback((message: string) => {
    const id = ++toastSeq.current;
    setToasts((prev) => [...prev, { id, message }]);
    const timer = window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
    toastTimers.current.push(timer);
  }, []);

  useEffect(() => () => {
    for (const timer of toastTimers.current) window.clearTimeout(timer);
  }, []);

  /* ---------- Carga inicial + agentes de IA ---------- */
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    Promise.all([
      apiRequest<CampaignDto[]>('/api/campaigns', { signal: controller.signal }),
      apiRequest<ChannelConnectionDto[]>('/api/channel-connections', { signal: controller.signal }),
    ])
      .then(([camps, conns]) => {
        if (controller.signal.aborted) return;
        setCampaigns(camps);
        setConnections(conns);
        setLoading(false);
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === 'AbortError') return;
        setError(errorMessage(reason));
        setLoading(false);
      });
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    let cancelled = false;
    const load = user?.role.permissions.includes('ia.manage') ? fetchAiAgents() : fetchEquipeAgents();
    load
      .then((list) => { if (!cancelled) setAiAgents(list.filter((a) => a.enabled)); })
      .catch(() => { if (!cancelled) setAiAgents([]); });
    return () => { cancelled = true; };
  }, [user]);

  const upsertCampaign = useCallback((updated: CampaignDto) => {
    setCampaigns((prev) => {
      const next = prev ? [...prev] : [];
      const idx = next.findIndex((c) => c.id === updated.id);
      if (idx >= 0) next[idx] = updated;
      else next.unshift(updated);
      return next;
    });
  }, []);

  /* ---------- Detalhe inline ---------- */
  const detailReq = useRef(0);
  useEffect(() => {
    if (!selectedId) return;
    const reqId = ++detailReq.current;
    setDetailLoading(true);
    setDetailError(null);
    apiRequest<CampaignDto>(`/api/campaigns/${selectedId}`)
      .then((camp) => {
        if (reqId !== detailReq.current) return;
        setDetailCampaign(camp);
        upsertCampaign(camp);
        setDetailLoading(false);
      })
      .catch((reason: unknown) => {
        if (reqId !== detailReq.current) return;
        setDetailError(errorMessage(reason));
        setDetailLoading(false);
      });
    return () => { detailReq.current++; };
  }, [selectedId, detailAttempt, upsertCampaign]);

  const recReq = useRef(0);
  useEffect(() => {
    if (!selectedId) return;
    const reqId = ++recReq.current;
    setRecMeta((prev) => ({ ...prev, loading: true, error: null }));
    const params = new URLSearchParams({ page: '1', pageSize: String(RECIPIENT_PAGE_SIZE) });
    if (recFilter !== 'all') params.set('status', recFilter);
    apiRequest<RecipientPage>(`/api/campaigns/${selectedId}/recipients?${params}`)
      .then((page) => {
        if (reqId !== recReq.current) return;
        setRecipients(page.items);
        setRecMeta({ page: page.page, pageSize: page.pageSize, total: page.total, loading: false, error: null });
      })
      .catch((reason: unknown) => {
        if (reqId !== recReq.current) return;
        setRecMeta((prev) => ({ ...prev, loading: false, error: errorMessage(reason) }));
      });
    return () => { recReq.current++; };
  }, [selectedId, recFilter, recRefresh]);

  const openDetail = useCallback((id: string, fallback?: CampaignDto) => {
    setSelectedId(id);
    setRecFilter('all');
    setRecSearch('');
    setRecipients([]);
    setRecMeta({ page: 1, pageSize: RECIPIENT_PAGE_SIZE, total: 0, loading: true, error: null });
    setDetailError(null);
    setDetailCampaign(fallback ?? campaigns?.find((c) => c.id === id) ?? null);
  }, [campaigns]);

  const closeDetail = useCallback(() => {
    setSelectedId(null);
    setDetailCampaign(null);
    setDetailError(null);
    setDetailLoading(false);
    setRecipients([]);
    setRecFilter('all');
    setRecSearch('');
  }, []);

  const refreshDetailCampaign = useCallback(async (id: string) => {
    const camp = await apiRequest<CampaignDto>(`/api/campaigns/${id}`);
    setDetailCampaign(camp);
    upsertCampaign(camp);
    return camp;
  }, [upsertCampaign]);

  /* ---------- Ações de campanha ---------- */
  const handlePause = useCallback(async (id: string) => {
    try {
      const updated = await apiRequest<CampaignDto>(`/api/campaigns/${id}/pause`, { method: 'POST' });
      upsertCampaign(updated);
      setDetailCampaign((prev) => (prev && prev.id === id ? updated : prev));
      notify(`Campanha "${updated.name}" pausada.`);
    } catch (e) {
      notify(errorMessage(e));
    }
  }, [upsertCampaign, notify]);

  const handleResume = useCallback(async (id: string) => {
    try {
      const updated = await apiRequest<CampaignDto>(`/api/campaigns/${id}/resume`, { method: 'POST' });
      upsertCampaign(updated);
      setDetailCampaign((prev) => (prev && prev.id === id ? updated : prev));
      notify(`Campanha "${updated.name}" retomada.`);
    } catch (e) {
      notify(errorMessage(e));
    }
  }, [upsertCampaign, notify]);

  const handleSyncReplies = useCallback(async (id: string) => {
    if (syncingId) return;
    setSyncingId(id);
    try {
      const result = await apiRequest<{ synced: number; updated: number }>(`/api/campaigns/${id}/sync-replies`, { method: 'POST' });
      notify(result.updated > 0 ? `${fmtNum(result.updated)} resposta(s) sincronizada(s).` : 'Nenhuma resposta nova encontrada.');
      try {
        await refreshDetailCampaign(id);
      } catch { /* campanha será recarregada ao reabrir o detalhe */ }
      setRecRefresh((v) => v + 1);
    } catch (e) {
      notify(errorMessage(e));
    } finally {
      setSyncingId(null);
    }
  }, [syncingId, notify, refreshDetailCampaign]);

  const handleApproveAll = useCallback(async (id: string) => {
    if (approvingAll) return;
    setApprovingAll(true);
    try {
      const result = await apiRequest<{ approved: number }>(`/api/campaigns/${id}/approve-all`, { method: 'POST' });
      notify(`${fmtNum(result.approved)} mensagem(ns) aprovada(s) e colocada(s) na fila de envio.`);
      try {
        await refreshDetailCampaign(id);
      } catch { /* lista será atualizada no próximo reload */ }
      setRecRefresh((v) => v + 1);
    } catch (e) {
      notify(errorMessage(e));
    } finally {
      setApprovingAll(false);
    }
  }, [approvingAll, notify, refreshDetailCampaign]);

  const handleGeneratePending = useCallback(async (id: string) => {
    if (generatingPending) return;
    setGeneratingPending(true);
    try {
      const result = await apiRequest<{ generated: number; failed: number }>(
        `/api/campaigns/${id}/generate-pending`,
        { method: 'POST', body: { limit: 50 } },
      );
      if (result.generated > 0) {
        notify(`${fmtNum(result.generated)} mensagem(ns) gerada(s) pela IA${result.failed > 0 ? ` · ${fmtNum(result.failed)} falha(s)` : ''}.`);
      } else if (result.failed > 0) {
        notify(`Nenhuma mensagem gerada — ${fmtNum(result.failed)} falha(s).`);
      } else {
        notify('Nenhuma mensagem pendente para gerar.');
      }
      try {
        await refreshDetailCampaign(id);
      } catch { /* não bloqueia o aviso principal */ }
      setRecRefresh((v) => v + 1);
    } catch (e) {
      notify(errorMessage(e));
    } finally {
      setGeneratingPending(false);
    }
  }, [generatingPending, notify, refreshDetailCampaign]);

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
    if (!selectedId) return;
    try {
      const updated = await apiRequest<CampaignRecipientDto>(
        `/api/campaigns/${selectedId}/recipients/${recipientId}/generate`,
        { method: 'POST', body: {} },
      );
      applyRecipientUpdate(updated);
      notify(`Nova versão gerada para ${recipientName(updated)}.`);
      try { await refreshDetailCampaign(selectedId); } catch { /* silencioso */ }
    } catch (e) {
      notify(errorMessage(e));
      throw e;
    }
  }, [selectedId, applyRecipientUpdate, notify, refreshDetailCampaign]);

  const handleReviewRecipient = useCallback(async (
    recipientId: string,
    action: 'approve' | 'reject' | 'edit',
    message?: string,
  ) => {
    if (!selectedId) return;
    try {
      const updated = await apiRequest<CampaignRecipientDto>(
        `/api/campaigns/${selectedId}/recipients/${recipientId}/review`,
        { method: 'PATCH', body: { action, ...(message !== undefined ? { message } : {}) } },
      );
      applyRecipientUpdate(updated);
      const name = recipientName(updated);
      if (action === 'reject') notify(`Mensagem para ${name} rejeitada.`);
      else if (action === 'edit') notify(`Mensagem de ${name} editada e aprovada.`);
      else notify(`Mensagem para ${name} aprovada.`);
      try { await refreshDetailCampaign(selectedId); } catch { /* silencioso */ }
    } catch (e) {
      notify(errorMessage(e));
      throw e;
    }
  }, [selectedId, applyRecipientUpdate, notify, refreshDetailCampaign]);

  const handleLoadMoreRecipients = useCallback(async () => {
    if (!selectedId || recMoreLoading) return;
    setRecMoreLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(recMeta.page + 1),
        pageSize: String(RECIPIENT_PAGE_SIZE),
      });
      if (recFilter !== 'all') params.set('status', recFilter);
      const page = await apiRequest<RecipientPage>(`/api/campaigns/${selectedId}/recipients?${params}`);
      setRecipients((prev) => [...prev, ...page.items]);
      setRecMeta((prev) => ({ ...prev, page: page.page, total: page.total }));
    } catch (e) {
      notify(errorMessage(e));
    } finally {
      setRecMoreLoading(false);
    }
  }, [selectedId, recMoreLoading, recMeta.page, recFilter, notify]);

  const handleCreated = useCallback((result: CreateCampaignResult) => {
    setCreateOpen(false);
    upsertCampaign(result.campaign);
    notify(result.campaign.status === 'awaiting_review'
      ? `Campanha "${result.campaign.name}" criada com mensagens prontas para revisão.`
      : result.campaign.status === 'generating'
        ? `Campanha "${result.campaign.name}" criada — mensagens em geração pela IA.`
        : `Campanha "${result.campaign.name}" criada e iniciada.`);
    openDetail(result.campaign.id, result.campaign);
  }, [upsertCampaign, notify, openDetail]);

  const handleSavedEdit = useCallback((updated: CampaignDto) => {
    setEditTarget(null);
    upsertCampaign(updated);
    setDetailCampaign((prev) => (prev && prev.id === updated.id ? updated : prev));
    notify('Alterações salvas.');
  }, [upsertCampaign, notify]);

  const handleDeleted = useCallback((id: string) => {
    setCampaigns((prev) => (prev ? prev.filter((c) => c.id !== id) : prev));
    if (selectedId === id) closeDetail();
    setDeleteTarget(null);
    notify('Campanha excluída.');
  }, [selectedId, closeDetail, notify]);

  const openWizard = useCallback(() => {
    if (!canManage) return;
    setCreateOpen(true);
  }, [canManage]);

  const headerAction = useMemo(() => (
    <button
      type="button"
      className="btn btn-primary"
      onClick={openWizard}
      disabled={!canManage}
      aria-disabled={!canManage || undefined}
    >
      <Icon name="plus" size={15} aria-hidden="true" /> Nova campanha
    </button>
  ), [openWizard, canManage]);

  usePageHeader({
    subtitle: 'Disparos em massa e revisão de mensagens no WhatsApp',
    action: headerAction,
  });

  /* ---------- Lista: filtros, contadores e KPIs ---------- */
  const campaignsList = useMemo(() => campaigns ?? [], [campaigns]);

  const listStats = useMemo(() => {
    const counts: Record<string, number> = {
      all: campaignsList.length,
      running: 0,
      awaiting_review: 0,
      paused: 0,
      finished: 0,
      blocked: 0,
    };
    let todaySentTotal = 0;
    let todayLimitTotal = 0;
    let deliveredTotal = 0;
    let repliedTotal = 0;
    let reviewQueue = 0;
    for (const c of campaignsList) {
      if (c.status === 'running') counts.running = (counts.running ?? 0) + 1;
      if (c.status === 'awaiting_review') counts.awaiting_review = (counts.awaiting_review ?? 0) + 1;
      if (c.status === 'paused') counts.paused = (counts.paused ?? 0) + 1;
      if (c.status === 'finished') counts.finished = (counts.finished ?? 0) + 1;
      if (isCampaignBlocked(c)) counts.blocked = (counts.blocked ?? 0) + 1;
      if (c.status === 'running' || c.status === 'awaiting_review') {
        todaySentTotal += todaySent(c);
        todayLimitTotal += c.dailyLimit;
      }
      const st = computeCampaignStats(c);
      deliveredTotal += st.delivered;
      repliedTotal += st.replied;
      reviewQueue += st.awaiting_review;
    }
    const replyRate = deliveredTotal > 0 ? Math.round((repliedTotal / deliveredTotal) * 100) : 0;
    return {
      counts,
      todaySentTotal,
      todayLimitTotal,
      deliveredTotal,
      repliedTotal,
      reviewQueue,
      replyRate,
    };
  }, [campaignsList]);

  const rows = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    const filtered = campaignsList.filter((c) => {
      if (listFilter === 'blocked') {
        if (!isCampaignBlocked(c)) return false;
      } else if (listFilter !== 'all' && c.status !== listFilter) {
        return false;
      }
      if (listConnection !== 'all' && c.connectionId !== listConnection) return false;
      if (q) {
        const connName = connections.find((x) => x.id === c.connectionId)?.name ?? '';
        if (!c.name.toLowerCase().includes(q) && !connName.toLowerCase().includes(q)) return false;
      }
      return true;
    });
    return [...filtered].sort((a, b) => {
      switch (listSort) {
        case 'name_asc': return a.name.localeCompare(b.name, 'pt-BR');
        case 'created_asc': return a.createdAt.localeCompare(b.createdAt);
        case 'sent_desc': return todaySent(b) - todaySent(a);
        default: return b.createdAt.localeCompare(a.createdAt);
      }
    });
  }, [campaignsList, listFilter, listSearch, listConnection, listSort, connections]);

  /* ---------- Erros de carga inicial ---------- */
  if (loading && !campaigns) {
    return <div className="campaigns-page"><LoadingSkeleton variant="table" /></div>;
  }
  if (error && !campaigns) {
    return (
      <div className="campaigns-page">
        <ErrorState message={error} onRetry={() => setAttempt((v) => v + 1)} />
      </div>
    );
  }

  /* ---------- Detalhe (inline) ---------- */
  const detailView = selectedId ? (() => {
    const campaign = detailCampaign;
    if (!campaign) {
      return (
        <div className="detail-view">
          <section className="detail-head">
            <div className="detail-head-top">
              <div className="detail-title-col">
                <button type="button" className="back-link" onClick={closeDetail}>
                  <Icon name="chevron-left" size={14} aria-hidden="true" /> Voltar para campanhas
                </button>
                {detailLoading && (
                  <div className="campaigns-inline-status" role="status">
                    <span className="spinner" aria-hidden="true" /> Carregando campanha…
                  </div>
                )}
                {!detailLoading && detailError && (
                  <div className="banner is-danger" role="alert">
                    <div className="banner-text">
                      <Icon name="warning" size={14} aria-hidden="true" />
                      <span>{detailError}</span>
                    </div>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setDetailAttempt((v) => v + 1)}>
                      Tentar novamente
                    </button>
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      );
    }

    const st = computeCampaignStats(campaign);
    const blocked = isCampaignBlocked(campaign);
    const scheduled = isCampaignScheduled(campaign);
    const conn = connections.find((c) => c.id === campaign.connectionId);
    const writer = aiAgents.find((a) => a.id === campaign.aiAgentId);
    const replier = aiAgents.find((a) => a.id === campaign.replyAiAgentId);
    const remaining = todayRemaining(campaign);
    const isSyncing = syncingId === campaign.id;
    const failedSkippedLabel = (
      <>
        {fmtNum(st.failed)} <span className="d-metric-subvalue">/ {fmtNum(st.skipped)}</span>
      </>
    );

    const recTabs: Array<{ key: RecipientStatus | 'all'; label: string; count: number }> = [
      { key: 'all', label: 'Todos', count: st.total },
    ];
    if (campaign.sendMode === 'ai' || st.awaiting_review > 0) {
      recTabs.push({ key: 'awaiting_review', label: 'Revisão', count: st.awaiting_review });
    }
    recTabs.push(
      { key: 'pending', label: 'Pendentes', count: st.pending },
      { key: 'sent', label: 'Enviados', count: st.sent },
      { key: 'replied', label: 'Responderam', count: st.replied },
    );
    if (st.failed > 0) recTabs.push({ key: 'failed', label: 'Falhou', count: st.failed });
    if (st.skipped > 0) recTabs.push({ key: 'skipped', label: 'Ignorados', count: st.skipped });
    if (st.rejected > 0) recTabs.push({ key: 'rejected', label: 'Rejeitados', count: st.rejected });

    const searchQuery = recSearch.trim().toLowerCase();
    const searchDigits = searchQuery.replace(/\D/g, '');
    const filteredRecipients = recipients.filter((r) => {
      if (!searchQuery) return true;
      const name = (r.context?.nome ?? r.context?.name ?? '').toLowerCase();
      const company = (r.context?.empresa ?? r.context?.company ?? '').toLowerCase();
      if (name.includes(searchQuery) || company.includes(searchQuery)) return true;
      if (searchDigits && r.phone.includes(searchDigits)) return true;
      return false;
    });

    return (
      <div className="detail-view">
        <section className="detail-head">
          <div className="detail-head-top">
            <div className="detail-title-col">
              <button type="button" className="back-link" onClick={closeDetail}>
                <Icon name="chevron-left" size={14} aria-hidden="true" /> Voltar para campanhas
              </button>
              <div className="detail-title-row">
                <h2 className="detail-title">{campaign.name}</h2>
                <span className={`badge is-${campaign.status}`}>
                  <span className="badge-dot" aria-hidden="true" />
                  {STATUS_LABELS[campaign.status]}
                </span>
              </div>
              <div className="detail-meta-row">
                <span className="conn-cell">
                  <span className="conn-swatch" style={{ background: conn?.color || '#6B7280' }} aria-hidden="true" />
                  {conn?.name || '—'}
                </span>
                <span>·</span>
                <span>{campaign.sourceType === 'csv' ? 'Origem: CSV' : 'Origem: Contatos'}</span>
                <span>·</span>
                <span>{windowLabel(campaign)}</span>
                {writer && (
                  <span className="tag-mini is-ai">
                    <Icon name="spark" size={11} aria-hidden="true" />
                    Escrita: {writer.name} ({campaign.reviewMode === 'auto' ? 'auto' : 'revisão'})
                  </span>
                )}
                {replier && (
                  <span className="tag-mini is-ai">
                    <Icon name="spark" size={11} aria-hidden="true" />
                    Respostas: {replier.name}
                  </span>
                )}
                {scheduled && (
                  <span className="tag-mini">
                    <Icon name="clock" size={11} aria-hidden="true" />
                    Início {fmtDateTime(campaign.startsAt)}
                  </span>
                )}
              </div>
            </div>

            {canManage && (
              <div className="detail-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={isSyncing}
                  onClick={() => { void handleSyncReplies(campaign.id); }}
                >
                  {isSyncing ? (
                    <><span className="spinner" aria-hidden="true" />Verificando…</>
                  ) : (
                    <><Icon name="refresh" size={14} aria-hidden="true" />Verificar respostas</>
                  )}
                </button>
                {campaign.status !== 'finished' && (
                  <button type="button" className="btn btn-secondary" onClick={() => setEditTarget(campaign)}>
                    <Icon name="edit" size={14} aria-hidden="true" />Editar
                  </button>
                )}
                {campaign.sendMode === 'ai' && campaign.status === 'generating' && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={generatingPending}
                    onClick={() => { void handleGeneratePending(campaign.id); }}
                  >
                    {generatingPending ? (
                      <><span className="spinner" aria-hidden="true" />Gerando…</>
                    ) : (
                      <><Icon name="spark" size={14} aria-hidden="true" />Gerar pendentes</>
                    )}
                  </button>
                )}
                {campaign.status === 'running' && (
                  <button type="button" className="btn btn-primary" onClick={() => { void handlePause(campaign.id); }}>
                    <Icon name="pause" size={14} aria-hidden="true" />Pausar
                  </button>
                )}
                {campaign.status === 'paused' && !blocked && (
                  <button type="button" className="btn btn-primary" onClick={() => { void handleResume(campaign.id); }}>
                    <Icon name="play" size={14} aria-hidden="true" />Retomar
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="detail-metrics">
            <div className="d-metric">
              <span>Total</span>
              <strong>{fmtNum(st.total)}</strong>
            </div>
            <div className="d-metric">
              <span>Enviados</span>
              <strong>{fmtNum(st.delivered)}</strong>
              <small>{fmtNum(st.pending)} pendente{st.pending === 1 ? '' : 's'}</small>
            </div>
            <div className="d-metric">
              <span>Responderam</span>
              <strong>{fmtNum(st.replied)}</strong>
              <small>{fmtNum(st.replyRate)}% de resposta</small>
            </div>
            { (campaign.sendMode === 'ai' || st.awaiting_review > 0) && (
              <div className={`d-metric${st.awaiting_review > 0 ? ' is-highlight' : ''}`}>
                <span>Aguardando revisão</span>
                <strong>{fmtNum(st.awaiting_review)}</strong>
                <small>{campaign.reviewMode === 'required' ? 'obrigatória' : 'opcional'}</small>
              </div>
            )}
            <div className={`d-metric${st.failed > 0 ? ' is-danger' : ''}`}>
              <span>Falhou / Ignorados</span>
              <strong>{failedSkippedLabel}</strong>
            </div>
            <div className="d-metric">
              <span>Hoje</span>
              <strong>{fmtNum(todaySent(campaign))} <span className="d-metric-subvalue">/ {fmtNum(campaign.dailyLimit)}</span></strong>
              <small className={remaining === 0 ? 'd-metric-limit-hit' : undefined}>
                {remaining === 0 ? 'Limite diário atingido' : `${fmtNum(remaining)} restante${remaining === 1 ? '' : 's'}`}
              </small>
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

        {campaign.sendMode === 'ai' && st.awaiting_review > 0 && campaign.status !== 'finished' && (
          <div className="banner" role="status">
            <div className="banner-text">
              <Icon name="spark" size={14} aria-hidden="true" />
              <span>
                <strong>{fmtNum(st.awaiting_review)} mensage{st.awaiting_review === 1 ? 'm' : 'ns'} pronta{st.awaiting_review === 1 ? '' : 's'} para revisão.</strong>{' '}
                Nada é enviado sem sua aprovação — edite, regenere ou aprove cada uma abaixo.
              </span>
            </div>
            {canManage && (
              <button
                type="button"
                className="btn btn-accent btn-sm"
                disabled={approvingAll}
                onClick={() => { void handleApproveAll(campaign.id); }}
              >
                {approvingAll ? (
                  <><span className="spinner" aria-hidden="true" />Aprovando…</>
                ) : (
                  <><Icon name="check" size={13} aria-hidden="true" />Aprovar todas ({fmtNum(st.awaiting_review)})</>
                )}
              </button>
            )}
          </div>
        )}

        {detailError && (
          <div className="banner is-danger" role="alert">
            <div className="banner-text">
              <Icon name="warning" size={14} aria-hidden="true" />
              <span>{detailError}</span>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setDetailAttempt((v) => v + 1)}>
              Tentar novamente
            </button>
          </div>
        )}

        <section className="table-card" aria-label="Destinatários da campanha">
          <div className="recipient-toolbar">
            <div className="tab-strip" role="tablist" aria-label="Filtrar destinatários">
              {recTabs.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={recFilter === t.key}
                  className={`tab-pill${recFilter === t.key ? ' is-active' : ''}`}
                  onClick={() => setRecFilter(t.key)}
                >
                  {t.label} <span className="tab-count">{fmtNum(t.count)}</span>
                </button>
              ))}
            </div>
            <div className="search-box">
              <Icon name="search" size={14} aria-hidden="true" />
              <label className="sr-only" htmlFor="rec-search">Buscar destinatário</label>
              <input
                id="rec-search"
                type="search"
                className="search-input"
                placeholder="Buscar nome, empresa ou telefone…"
                value={recSearch}
                autoComplete="off"
                onChange={(e) => setRecSearch(e.target.value)}
              />
            </div>
          </div>

          {recMeta.error && (
            <div className="banner is-danger detail-banner-inset" role="alert">
              <div className="banner-text">
                <Icon name="warning" size={14} aria-hidden="true" />
                <span>{recMeta.error}</span>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setRecRefresh((v) => v + 1)}>
                Tentar novamente
              </button>
            </div>
          )}

          {recMeta.loading && recipients.length === 0 ? (
            <div className="empty-box" role="status">
              <span className="spinner" aria-hidden="true" />
              <h3>Carregando destinatários…</h3>
            </div>
          ) : filteredRecipients.length === 0 ? (
            <div className="empty-box">
              <h3>Nenhum destinatário neste filtro</h3>
              <p>Troque o status acima ou limpe a busca.</p>
            </div>
          ) : (
            <div className="recipient-list">
              {filteredRecipients.map((r) => (
                <RecipientRow
                  key={r.id}
                  recipient={r}
                  isAiCampaign={campaign.sendMode === 'ai'}
                  canManage={canManage}
                  campaignFinished={campaign.status === 'finished'}
                  onGenerate={handleGenerateRecipient}
                  onReview={handleReviewRecipient}
                />
              ))}
            </div>
          )}

          <div className="table-foot">
            <span className="tabular">
              Exibindo {fmtNum(filteredRecipients.length)} de {fmtNum(recMeta.total)} destinatário{recMeta.total === 1 ? '' : 's'}
            </span>
            <div className="table-foot-right">
              {recMeta.loading && recipients.length > 0 && (
                <span className="campaigns-inline-status" role="status">
                  <span className="spinner" aria-hidden="true" /> Atualizando…
                </span>
              )}
              {recipients.length < recMeta.total && !recMeta.loading && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={recMoreLoading}
                  onClick={() => { void handleLoadMoreRecipients(); }}
                >
                  {recMoreLoading ? 'Carregando…' : 'Carregar mais'}
                </button>
              )}
              <span>Envios usam idempotência determinística para evitar duplicidade.</span>
            </div>
          </div>
        </section>
      </div>
    );
  })() : null;

  const listTabs: Array<{ key: ListFilter; label: string; count: number }> = [
    { key: 'all', label: 'Todas', count: listStats.counts.all ?? 0 },
    { key: 'running', label: 'Em execução', count: listStats.counts.running ?? 0 },
    { key: 'awaiting_review', label: 'Em revisão', count: listStats.counts.awaiting_review ?? 0 },
    { key: 'paused', label: 'Pausadas', count: listStats.counts.paused ?? 0 },
    { key: 'finished', label: 'Finalizadas', count: listStats.counts.finished ?? 0 },
  ];
  if ((listStats.counts.blocked ?? 0) > 0) {
    listTabs.push({ key: 'blocked', label: 'Bloqueadas', count: listStats.counts.blocked ?? 0 });
  }

  const listView = (
    <>
      <section className="kpi-strip" aria-label="Resumo operacional">
        <div className="kpi-cell">
          <span className="kpi-label">Campanhas ativas</span>
          <div className="kpi-value-row">
            <span className="kpi-value">{fmtNum(listStats.counts.running)}</span>
            <span className="kpi-meta">{fmtNum(listStats.counts.paused)} pausada{(listStats.counts.paused ?? 0) === 1 ? '' : 's'}</span>
          </div>
        </div>
        <div className="kpi-cell">
          <span className="kpi-label">Fila de revisão IA</span>
          <div className="kpi-value-row">
            <span className="kpi-value">{fmtNum(listStats.reviewQueue)}</span>
            <span className={`kpi-meta${listStats.reviewQueue > 0 ? ' is-accent' : ''}`}>
              {listStats.reviewQueue > 0 ? 'aguardando aprovação' : 'tudo revisado'}
            </span>
          </div>
        </div>
        <div className="kpi-cell">
          <span className="kpi-label">Envios hoje</span>
          <div className="kpi-value-row">
            <span className="kpi-value">{fmtNum(listStats.todaySentTotal)}</span>
            <span className="kpi-meta">de {fmtNum(listStats.todayLimitTotal)} no limite</span>
          </div>
        </div>
        <div className="kpi-cell">
          <span className="kpi-label">Taxa de resposta</span>
          <div className="kpi-value-row">
            <span className="kpi-value">{fmtNum(listStats.replyRate)}%</span>
            <span className="kpi-meta is-success">
              {fmtNum(listStats.repliedTotal)} de {fmtNum(listStats.deliveredTotal)}
            </span>
          </div>
        </div>
      </section>

      <section className="list-toolbar" aria-label="Filtros de campanhas">
        <div className="tab-strip" role="tablist" aria-label="Filtrar por status">
          {listTabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={listFilter === t.key}
              className={`tab-pill${listFilter === t.key ? ' is-active' : ''}`}
              onClick={() => setListFilter(t.key)}
            >
              {t.label} <span className="tab-count">{fmtNum(t.count)}</span>
            </button>
          ))}
        </div>

        <div className="toolbar-controls">
          <div className="search-box">
            <Icon name="search" size={14} aria-hidden="true" />
            <label className="sr-only" htmlFor="list-search">Buscar campanhas</label>
            <input
              id="list-search"
              type="search"
              className="search-input"
              placeholder="Buscar por nome ou conexão…"
              value={listSearch}
              autoComplete="off"
              onChange={(e) => setListSearch(e.target.value)}
            />
          </div>
          <label className="sr-only" htmlFor="conn-filter">Filtrar por conexão</label>
          <select
            id="conn-filter"
            className="select-compact"
            value={listConnection}
            onChange={(e) => setListConnection(e.target.value)}
          >
            <option value="all">Todas as conexões</option>
            {connections.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <label className="sr-only" htmlFor="sort-select">Ordenar</label>
          <select
            id="sort-select"
            className="select-compact"
            value={listSort}
            onChange={(e) => setListSort(e.target.value as ListSort)}
          >
            <option value="created_desc">Mais recentes</option>
            <option value="created_asc">Mais antigas</option>
            <option value="name_asc">Nome (A–Z)</option>
            <option value="sent_desc">Mais envios hoje</option>
          </select>
        </div>
      </section>

      <section className="table-card" aria-label="Lista de campanhas">
        {rows.length === 0 ? (
          <div className="empty-box">
            <div className="empty-icon">
              <Icon name="send" size={20} aria-hidden="true" />
            </div>
            <h3>{campaignsList.length === 0 ? 'Nenhuma campanha criada' : 'Nenhuma campanha encontrada'}</h3>
            <p>
              {campaignsList.length === 0
                ? 'Crie sua primeira campanha para disparar mensagens personalizadas pelo WhatsApp.'
                : 'Ajuste a busca ou remova os filtros para ver outras campanhas.'}
            </p>
            {campaignsList.length === 0 ? (
              <button
                type="button"
                className="btn btn-primary"
                disabled={!canManage}
                aria-disabled={!canManage || undefined}
                onClick={openWizard}
              >
                <Icon name="plus" size={15} aria-hidden="true" /> Criar campanha
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setListFilter('all');
                  setListSearch('');
                  setListConnection('all');
                }}
              >
                Limpar filtros
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Campanha</th>
                    <th>Status</th>
                    <th>Conexão</th>
                    <th>Hoje</th>
                    <th>Respostas</th>
                    <th>Criada</th>
                    <th className="num">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((c) => {
                    const conn = connections.find((x) => x.id === c.connectionId);
                    const st = computeCampaignStats(c);
                    const blocked = isCampaignBlocked(c);
                    const scheduled = isCampaignScheduled(c);
                    const sentToday = todaySent(c);
                    const pctToday = c.dailyLimit > 0 ? Math.min(100, Math.round((sentToday / c.dailyLimit) * 100)) : 0;
                    const isFull = sentToday >= c.dailyLimit && c.status !== 'finished';
                    return (
                      <tr
                        key={c.id}
                        tabIndex={0}
                        aria-label={`Abrir campanha ${c.name}`}
                        onClick={() => openDetail(c.id)}
                        onKeyDown={(e) => {
                          if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                            e.preventDefault();
                            openDetail(c.id);
                          }
                        }}
                      >
                        <td>
                          <div className="campaign-name-cell">
                            <div className="campaign-name-top">
                              <span className="campaign-title">{c.name}</span>
                            </div>
                            <div className="campaign-sub">
                              <span>{c.sourceType === 'csv' ? 'CSV' : 'Contatos'}</span>
                              <span>·</span>
                              <span>{fmtNum(st.total)} destinatário{st.total === 1 ? '' : 's'}</span>
                              {c.sendMode === 'ai' && (
                                <span className="tag-mini is-ai">
                                  <Icon name="spark" size={11} aria-hidden="true" /> IA
                                </span>
                              )}
                              {scheduled && (
                                <span className="tag-mini">
                                  <Icon name="clock" size={11} aria-hidden="true" /> Agendada {fmtDateTime(c.startsAt)}
                                </span>
                              )}
                              {blocked && (
                                <span className="tag-mini is-blocked">
                                  <Icon name="warning" size={11} aria-hidden="true" /> Bloqueada até {fmtDateTime(c.blockedUntil)}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className={`badge is-${c.status}`}>
                            <span className="badge-dot" aria-hidden="true" />
                            {STATUS_LABELS[c.status]}
                          </span>
                        </td>
                        <td>
                          <span className="conn-cell">
                            <span className="conn-swatch" style={{ background: conn?.color || '#6B7280' }} aria-hidden="true" />
                            {conn?.name || '—'}
                          </span>
                        </td>
                        <td>
                          <div className="prog-wrap">
                            <div className={`prog-top${isFull ? ' is-full' : ''}`}>
                              <strong>{fmtNum(sentToday)} / {fmtNum(c.dailyLimit)}</strong>
                              <span>{pctToday}%</span>
                            </div>
                            <div className="prog-track" aria-hidden="true">
                              <div
                                className={`prog-fill${isFull ? ' is-danger' : c.status === 'running' ? ' is-success' : ''}`}
                                style={{ width: `${pctToday}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td>
                          <div className="prog-wrap prog-wrap-replies">
                            <div className="prog-top">
                              <strong>{fmtNum(st.replied)}</strong>
                              <span>{st.delivered > 0 ? `${st.replyRate}% resp.` : 'sem envios'}</span>
                            </div>
                            <div className="prog-track" aria-hidden="true">
                              <div className="prog-fill is-accent" style={{ width: `${st.replyRate}%` }} />
                            </div>
                          </div>
                        </td>
                        <td className="cell-created tabular">{fmtDate(c.createdAt)}</td>
                        <td className="num" onClick={(e) => e.stopPropagation()}>
                          <div className="row-actions">
                            <button
                              type="button"
                              className="icon-btn"
                              title="Ver detalhes"
                              aria-label={`Ver detalhes de ${c.name}`}
                              onClick={() => openDetail(c.id)}
                            >
                              <Icon name="eye" size={14} aria-hidden="true" />
                            </button>
                            {canManage && c.status === 'running' && (
                              <button
                                type="button"
                                className="icon-btn"
                                title="Pausar campanha"
                                aria-label={`Pausar ${c.name}`}
                                onClick={() => { void handlePause(c.id); }}
                              >
                                <Icon name="pause" size={14} aria-hidden="true" />
                              </button>
                            )}
                            {canManage && c.status === 'paused' && !blocked && (
                              <button
                                type="button"
                                className="icon-btn"
                                title="Retomar campanha"
                                aria-label={`Retomar ${c.name}`}
                                onClick={() => { void handleResume(c.id); }}
                              >
                                <Icon name="play" size={14} aria-hidden="true" />
                              </button>
                            )}
                            {canManage && c.status !== 'running' && (
                              <button
                                type="button"
                                className="icon-btn danger"
                                title="Excluir campanha"
                                aria-label={`Excluir ${c.name}`}
                                onClick={() => setDeleteTarget(c)}
                              >
                                <Icon name="trash" size={14} aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="table-foot">
              <span className="tabular">
                Exibindo {fmtNum(rows.length)} de {fmtNum(campaignsList.length)} campanha{campaignsList.length === 1 ? '' : 's'}
              </span>
              <span>Clique em qualquer linha para revisar mensagens e acompanhar entregas.</span>
            </div>
          </>
        )}
      </section>
    </>
  );

  return (
    <div className="campaigns-page">
      {selectedId ? detailView : listView}

      {createOpen && (
        <CampaignWizardSheet
          connections={connections}
          aiAgents={aiAgents}
          onClose={() => setCreateOpen(false)}
          onCreated={handleCreated}
        />
      )}

      {editTarget && (
        <CampaignEditSheet
          campaign={editTarget}
          aiAgents={aiAgents}
          onClose={() => setEditTarget(null)}
          onSaved={handleSavedEdit}
        />
      )}

      {deleteTarget && (
        <CampaignDeleteSheet
          campaign={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onDeleted={handleDeleted}
        />
      )}

      <div className="toast-stack" aria-live="polite">
        {toasts.map((toast) => (
          <div key={toast.id} className="toast" role="status">
            <span>{toast.message}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

interface CampaignDeleteSheetProps {
  campaign: CampaignDto;
  onClose: () => void;
  onDeleted: (id: string) => void;
}

function CampaignDeleteSheet({ campaign, onClose, onDeleted }: CampaignDeleteSheetProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const st = computeCampaignStats(campaign);

  async function confirmDelete() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await apiRequest(`/api/campaigns/${campaign.id}`, { method: 'DELETE' });
      onDeleted(campaign.id);
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <CampaignSheet
      title="Excluir campanha?"
      subtitle="Esta ação não pode ser desfeita."
      size="sm"
      onClose={onClose}
      dismissDisabled={busy}
      footer={(
        <div className="foot-actions">
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={onClose}>
            Cancelar
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={busy}
            aria-busy={busy}
            onClick={() => { void confirmDelete(); }}
          >
            {busy ? (
              <><span className="spinner" aria-hidden="true" />Excluindo…</>
            ) : (
              <><Icon name="trash" size={14} aria-hidden="true" />Excluir campanha</>
            )}
          </button>
        </div>
      )}
    >
      <div className="campaign-step-pane">
        {error && (
          <div className="banner is-danger" role="alert">
            <div className="banner-text">
              <Icon name="warning" size={14} aria-hidden="true" />
              <span>{error}</span>
            </div>
          </div>
        )}
        <p className="delete-sheet-text">
          Você está prestes a excluir permanentemente a campanha <strong>{campaign.name}</strong> e o histórico de{' '}
          <strong className="tabular">{fmtNum(st.total)}</strong> destinatário{st.total === 1 ? '' : 's'}.
        </p>
      </div>
    </CampaignSheet>
  );
}
