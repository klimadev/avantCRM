"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AiAgentDto,
  CampaignDto,
  CampaignRecipientDto,
  ChannelConnectionDto,
  ContactDto,
  CreateCampaignResult,
  RecipientPage,
} from '@avantcrm/contracts';
import { useAuth } from '../auth/auth-context';
import { Icon } from '../components/Icon';
import { LoadingSkeleton, ErrorState } from '../components/Ui';
import { usePageHeader } from '../components/shell/page-header-context';
import { apiRequest, errorMessage } from '../lib/api';
import { fetchAiAgents, fetchEquipeAgents } from '../components/ai/aiApi';
import {
  STATUS_LABELS,
  computeCampaignStats,
  fmtDateTime,
  fmtNum,
  isCampaignBlocked,
  isCampaignScheduled,
  todayRemaining,
  todaySent,
  windowLabel,
  type RecipientStatus,
} from './campaigns/campaignUtils';
import { CampaignSheet } from '../components/campaigns/campaign-sheet';
import { CampaignWizardSheet } from './campaigns/CampaignWizardSheet';
import { CampaignTable, type Campaign as TableCampaign } from '../components/campaigns/campaign-table';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import {
  AlertTriangle,
  CheckCircle,
  ChevronLeft,
  Clock,
  Edit,
  Loader2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';

type ListFilter = 'all' | CampaignDto['status'] | 'blocked';

interface RecipientMeta extends RecipientPage {
  loading: boolean;
  error: string | null;
}

function mapCampaignStatus(status: CampaignDto['status']): TableCampaign['status'] {
  switch (status) {
    case 'running': return 'sending';
    case 'paused': return 'paused';
    case 'finished': return 'completed';
    case 'generating': return 'draft';
    case 'awaiting_review': return 'scheduled';
    default: return 'draft';
  }
}

function toSheetContact(contact: ContactDto) {
  return {
    id: contact.id,
    name: contact.name,
    phone: contact.phone,
    email: contact.email,
    variables: {},
    status: 'valid' as const,
    avatar: undefined,
  };
}

function DetailStatusBadge({ status }: { status: CampaignDto['status'] }) {
  const variants: Record<CampaignDto['status'], { variant: 'default' | 'secondary' | 'outline' | 'success' | 'warning' | 'destructive'; label: string }> = {
    generating: { variant: 'outline', label: STATUS_LABELS.generating ?? 'Gerando' },
    awaiting_review: { variant: 'secondary', label: STATUS_LABELS.awaiting_review ?? 'Em revisão' },
    running: { variant: 'default', label: STATUS_LABELS.running ?? 'Em execução' },
    paused: { variant: 'warning', label: STATUS_LABELS.paused ?? 'Pausada' },
    finished: { variant: 'outline', label: STATUS_LABELS.finished ?? 'Finalizada' },
  };
  const cfg = variants[status];
  return (
    <Badge variant={cfg.variant} className="gap-1.5">
      <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ backgroundColor: 'currentColor' }} aria-hidden="true" />
      {cfg.label}
    </Badge>
  );
}

function ConnectionSwatch({ connection }: { connection: ChannelConnectionDto | undefined }) {
  return (
    <span className="flex items-center gap-1.5 text-xs">
      <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: connection?.color }} aria-hidden="true" />
      {connection?.name ?? '—'}
    </span>
  );
}

function RecipientStatusBadge({ status }: { status: RecipientStatus }) {
  const variants: Record<RecipientStatus, { variant: 'default' | 'secondary' | 'outline' | 'success' | 'warning' | 'destructive'; label: string }> = {
    pending: { variant: 'outline', label: 'Pendente' },
    sending: { variant: 'secondary', label: 'Enviando' },
    sent: { variant: 'success', label: 'Enviado' },


    replied: { variant: 'default', label: 'Respondeu' },
    failed: { variant: 'destructive', label: 'Falhou' },
    rejected: { variant: 'destructive', label: 'Rejeitado' },
    skipped: { variant: 'outline', label: 'Ignorado' },
    awaiting_review: { variant: 'secondary', label: 'Aguardando revisão' },
  };
  return <Badge variant={variants[status].variant}>{variants[status].label}</Badge>;
}

interface CampaignDeleteDialogProps {
  campaign: CampaignDto;
  onClose: () => void;
  onDeleted: (id: string) => void;
}

function CampaignDeleteDialog({ campaign, onClose, onDeleted }: CampaignDeleteDialogProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const st = computeCampaignStats(campaign);

  async function handleDelete() {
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
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Excluir campanha?</DialogTitle>
          <DialogDescription>
            Esta ação não pode ser desfeita. Os {fmtNum(st.total)} destinatário{st.total === 1 ? '' : 's'} de{" "}
            <strong>{campaign.name}</strong> serão removidos.
          </DialogDescription>
        </DialogHeader>
        {error && (
          <div className="mb-4 p-3 rounded-lg border border-destructive/50 bg-destructive/10 text-destructive flex items-center gap-2 text-sm">
            <AlertTriangle className="h-4 w-4" />
            <span>{error}</span>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button variant="destructive" onClick={handleDelete} disabled={busy} aria-busy={busy}>
            {busy ? <><Loader2 className="mr-2 h-3 w-3 animate-spin" /> Excluindo…</> : <><Trash2 className="mr-2 h-4 w-4" /> Excluir campanha</>}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface CampaignRecipientItemProps {
  recipient: CampaignRecipientDto;
  isAiCampaign: boolean;
  canManage: boolean;
  campaignFinished: boolean;
  onGenerate: (recipientId: string) => void;
  onReview: (recipientId: string, action: 'approve' | 'reject' | 'edit', message?: string) => void;
}

function CampaignRecipientItem({
  recipient,
  isAiCampaign,
  canManage,
  campaignFinished,
  onGenerate,
  onReview,
}: CampaignRecipientItemProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(recipient.aiMessage ?? recipient.renderedMessage ?? '');
  const [busy, setBusy] = useState(false);

  const contextName = recipient.context?.nome ?? recipient.context?.name ?? recipient.phone;
  const contextCompany = recipient.context?.empresa ?? recipient.context?.company;

  async function handleReview(action: 'approve' | 'reject' | 'edit') {
    if (busy) return;
    setBusy(true);
    try {
      await onReview(recipient.id, action, action === 'edit' ? draft : undefined);
      if (action === 'edit') setEditing(false);
    } catch {
      // mantém editor aberto para o usuário tentar novamente
    } finally {
      setBusy(false);
      if (action !== 'edit') setEditing(false);
    }
  }

  return (
    <article key={recipient.id} className="grid gap-3 p-3 border-b border-muted/50 hover:bg-muted/40 sm:grid-cols-[2fr_1fr_auto_auto] items-start">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-medium truncate">{contextName}</span>
          {recipient.status === 'awaiting_review' && (
              <Badge variant="secondary" className="ml-1">Revisão</Badge>
          )}
        </div>
        {contextCompany && (
          <p className="text-xs text-muted-foreground truncate">{contextCompany}</p>
        )}
        <p className="text-xs text-muted-foreground tabular-nums font-mono">{recipient.phone}</p>
        {!editing && (recipient.aiMessage || recipient.renderedMessage) ? (
          <p className="text-sm text-ink-900 mt-1 whitespace-pre-wrap">
            {recipient.aiMessage ?? recipient.renderedMessage ?? ''}
          </p>
        ) : null}
        {editing && (
          <div className="mt-2 w-full">
            <form onSubmit={(e) => { e.preventDefault(); void handleReview('edit'); }} className="flex flex-col gap-2">
              <Label htmlFor={`edit-msg-${recipient.id}`} className="sr-only">Editar mensagem para {recipient.context?.nome ?? recipient.context?.name ?? recipient.phone}</Label>
              <textarea
                id={`edit-msg-${recipient.id}`}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                className="w-full min-h-[90px] text-sm p-2 rounded-md border border-input bg-background shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                disabled={busy}
              />
              <div className="flex items-center gap-2 justify-end">
                <Button size="sm" variant="outline" type="button" onClick={() => { setDraft(recipient.aiMessage ?? recipient.renderedMessage ?? ''); setEditing(false); }} disabled={busy}>
                  <X className="mr-1 h-3 w-3" /> Cancelar
                </Button>
                <Button size="sm" type="submit" disabled={busy || !draft.trim()}>
                  {busy ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <CheckCircle className="mr-1 h-3 w-3" />} Salvar e aprovar
                </Button>
              </div>
            </form>
          </div>
        )}
      </div>
      <RecipientStatusBadge status={recipient.status} />
      <div className="text-right hidden sm:block">
        {recipient.sentAt && (
          <p className="text-xs text-muted-foreground tabular-nums font-mono">
            {fmtDateTime(recipient.sentAt)}
          </p>
        )}
      </div>
      <div className="flex items-center gap-1 flex-wrap justify-end">
        {isAiCampaign && canManage && !campaignFinished && recipient.status === 'pending' && (
          <Button size="sm" onClick={() => { void onGenerate(recipient.id); }} disabled={busy} aria-busy={busy}>
            {busy ? <Loader2 className="mr-2 h-3 w-3 animate-spin" /> : <Icon name="spark" className="mr-2 h-3 w-3" />}
            Regenerar
          </Button>
        )}
        {recipient.reviewStatus === 'awaiting' && canManage && !campaignFinished && !editing && (
          <>
            <Button size="sm" variant="outline" onClick={() => { setDraft(recipient.aiMessage ?? recipient.renderedMessage ?? ''); setEditing(true); }} disabled={busy}>
              <Edit className="mr-1 h-3 w-3" /> Editar
            </Button>
            <Button size="sm" onClick={() => { void handleReview('approve'); }} disabled={busy} className="text-xs">
              Aprovar
            </Button>
            <Button size="sm" variant="destructive" onClick={() => { void handleReview('reject'); }} disabled={busy} className="text-xs">
              Rejeitar
            </Button>
          </>
        )}
      </div>
    </article>
  );
}

export function CampaignsPage() {
  const { user } = useAuth();
  const canManage = user?.role?.permissions?.includes('campaigns.manage') ?? false;

  const [campaigns, setCampaigns] = useState<CampaignDto[] | null>(null);
  const [connections, setConnections] = useState<ChannelConnectionDto[]>([]);
  const [contacts, setContacts] = useState<ContactDto[]>([]);
  const [aiAgents, setAiAgents] = useState<AiAgentDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const [listFilter, setListFilter] = useState<ListFilter>('all');
  const [listSearch, setListSearch] = useState('');
  const [listConnection, setListConnection] = useState('all');
  const [sortBy, setSortBy] = useState<string | undefined>('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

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
  const [recMeta, setRecMeta] = useState<RecipientMeta>({ page: 1, pageSize: 200, total: 0, items: [], loading: false, error: null });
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

  /* ---------- Carga inicial ---------- */
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    Promise.all([
      apiRequest<CampaignDto[]>('/api/campaigns', { signal: controller.signal }),
      apiRequest<ChannelConnectionDto[]>('/api/channel-connections', { signal: controller.signal }),
      apiRequest<ContactDto[]>('/api/contacts', { signal: controller.signal }),
    ])
      .then(([camps, conns, conts]) => {
        if (controller.signal.aborted) return;
        setCampaigns(camps);
        setConnections(conns);
        setContacts(conts);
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
    const params = new URLSearchParams({ page: '1', pageSize: String(200) });
    if (recFilter !== 'all') params.set('status', recFilter);
    apiRequest<RecipientPage>(`/api/campaigns/${selectedId}/recipients?${params}`)
      .then((page) => {
        if (reqId !== recReq.current) return;
        setRecipients(page.items);
        setRecMeta({ page: page.page, pageSize: page.pageSize, total: page.total, items: page.items, loading: false, error: null });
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
    setRecMeta({ page: 1, pageSize: 200, total: 0, items: [], loading: true, error: null });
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
      try { await refreshDetailCampaign(id); } catch { /* campanha será recarregada ao reabrir o detalhe */ }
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
      try { await refreshDetailCampaign(id); } catch { /* lista será atualizada no próximo reload */ }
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
      try { await refreshDetailCampaign(id); } catch { /* não bloqueia o aviso principal */ }
      setRecRefresh((v) => v + 1);
    } catch (e) {
      notify(errorMessage(e));
    } finally {
      setGeneratingPending(false);
    }
  }, [generatingPending, notify, refreshDetailCampaign]);

  const applyRecipientUpdate = useCallback((updated: CampaignRecipientDto) => {
    if (recFilter !== 'all' && updated.status !== recFilter) {
      setRecipients((prev) => prev.filter((r) => r.id !== updated.id));
      setRecMeta((prev) => ({ ...prev, total: Math.max(0, prev.total - 1) }));
    } else {
      setRecipients((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    }
  }, [recFilter]);

  const recipientName = (r: CampaignRecipientDto) => r.context?.nome ?? r.context?.name ?? r.phone;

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
        pageSize: String(200),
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

  /* ---------- Criar / editar / excluir ---------- */
  const handleCreated = useCallback((result: CreateCampaignResult) => {
    setCreateOpen(false);
    upsertCampaign(result.campaign);
    notify(result.campaign.status === 'awaiting_review'
      ? `Campanha "${result.campaign.name}" criada — mensagens prontas para revisão.`
      : `Campanha "${result.campaign.name}" criada e iniciada.`);
    openDetail(result.campaign.id, result.campaign);
  }, [upsertCampaign, notify, openDetail]);

  const handleEditSaved = useCallback(async (id: string, name: string, startsAt: string | undefined, dailyLimit?: number, messageVariants?: string[], replyAiAgentId?: string | null) => {
    const body: Record<string, unknown> = { name, dailyLimit, messageVariants, replyAiAgentId };
    if (startsAt != null) body.startsAt = startsAt;
    const updated = await apiRequest<CampaignDto>(`/api/campaigns/${id}`, { method: 'PATCH', body });
    upsertCampaign(updated);
    setEditTarget(null);
    setDetailCampaign((prev) => (prev && prev.id === id ? updated : prev));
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
    <Button
      type="button"
      onClick={openWizard}
      disabled={!canManage}
      aria-disabled={!canManage || undefined}
    >
      <Plus size={15} aria-hidden="true" /> Nova campanha
    </Button>
  ), [openWizard, canManage]);

  usePageHeader({
    subtitle: 'Disparos em massa e revisão de mensagens no WhatsApp.',
    action: headerAction,
  });

  /* ---------- Listagem: contadores, filtros e métricas ---------- */
  const campaignsList = useMemo(() => campaigns ?? [], [campaigns]);

  const counts = useMemo(() => {
    const c: Record<ListFilter, number> = { all: campaignsList.length, running: 0, awaiting_review: 0, paused: 0, finished: 0, blocked: 0, generating: 0 };
    for (const camp of campaignsList) {
      if (camp.status === 'running') c.running++;
      if (camp.status === 'awaiting_review') c.awaiting_review++;
      if (camp.status === 'paused') c.paused++;
      if (camp.status === 'finished') c.finished++;
      if (isCampaignBlocked(camp)) c.blocked++;
    }
    return c;
  }, [campaignsList]);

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

  const filtered = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    return campaignsList.filter((c) => {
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
  }, [campaignsList, listFilter, listSearch, listConnection, connections]);

  const tableCampaigns = useMemo(() => filtered.map((c) => {
    const st = computeCampaignStats(c);
    const connName = connections.find((x) => x.id === c.connectionId)?.name ?? '';
    return {
      id: c.id,
      name: c.name,
      status: mapCampaignStatus(c.status),
      connectionName: connName,
      channel: 'whatsapp' as const,
      ...(c.blockedUntil ? { blockedUntil: c.blockedUntil } : {}),
      todaySent: todaySent(c),
      dailyLimit: c.dailyLimit,
      recipientsCount: st.total,
      sentCount: st.sent,
      deliveredCount: st.sent,
      readCount: st.replied,
      repliedCount: st.replied,
      failedCount: st.failed,
      createdAt: c.createdAt,
      ...(c.startsAt ? { scheduledAt: c.startsAt } : {}),
    };
  }), [filtered, connections]);

  const handleTableAction = useCallback((action: string, campaign: TableCampaign) => {
    const dto = campaigns?.find((c) => c.id === campaign.id);
    switch (action) {
      case 'view':
        return openDetail(campaign.id);
      case 'edit':
        if (!canManage || !dto) return;
        return setEditTarget(dto);
      case 'pause':
        return void handlePause(campaign.id);
      case 'resume':
        return void handleResume(campaign.id);
      case 'delete':
        if (!dto) return;
        return setDeleteTarget(dto);
      case 'duplicate':
        return notify('Duplicar campanha não disponível nesta visualização.');
      case 'schedule':
        return notify('Agendamento de campanha não disponível nesta visualização.');
      case 'send':
        return notify('Envio imediato não disponível nesta visualização.');
      case 'report':
        return notify('Download de relatório não disponível nesta visualização.');
      default:
        return notify(`Ação "${action}" não disponível nesta visualização.`);
    }
  }, [campaigns, canManage, openDetail, handlePause, handleResume, notify]);

  /* ---------- Estados de carga ---------- */
  if (loading && !campaigns) {
    return (
      <div className="flex flex-col gap-4 p-4">
        <LoadingSkeleton variant="table" />
      </div>
    );
  }
  if (error && !campaigns) {
    return (
      <div className="flex flex-col gap-4 p-4">
        <ErrorState message={error} onRetry={() => setAttempt((v) => v + 1)} />
      </div>
    );
  }

  /* ---------- Detalhe (inline) ---------- */
  const detailView = selectedId ? (() => {
    const campaign = detailCampaign;
    if (!campaign) {
      return (
        <div className="flex flex-col gap-4 p-4">
          <div className="bg-card border border-muted/20 rounded-xl p-5 flex items-start justify-between gap-4">
            <div className="flex-1 min-w-0">
              <button type="button" className="flex items-center gap-1 text-sm font-medium text-ink-600 hover:text-ink-950" onClick={closeDetail}>
                <ChevronLeft size={14} aria-hidden="true" /> Voltar para campanhas
              </button>
              {detailLoading && (
                <div className="mt-2 flex items-center gap-1 text-xs text-muted-foreground" role="status">
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" /> Carregando campanha…
                </div>
              )}
              {!detailLoading && detailError && (
                <div className="mt-2 p-3 rounded-lg border border-destructive/50 bg-destructive/10 text-destructive flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4" />
                  <span>{detailError}</span>
                  <Button variant="outline" size="sm" onClick={() => setDetailAttempt((v) => v + 1)}>
                    Tentar novamente
                  </Button>
                </div>
              )}
            </div>
          </div>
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
      <div className="flex flex-col gap-4 p-4">
        <div className="bg-card border border-muted/20 rounded-xl p-5 flex items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
            <button type="button" className="flex items-center gap-1 text-sm font-medium text-ink-600 hover:text-ink-950" onClick={closeDetail}>
              <ChevronLeft size={14} aria-hidden="true" /> Voltar para campanhas
            </button>
            <div className="flex items-center gap-2 mt-1">
              <h2 className="text-xl font-semibold text-ink-950">{campaign.name}</h2>
              <DetailStatusBadge status={campaign.status} />
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground mt-1">
              <ConnectionSwatch connection={conn} />
              <span className="hidden sm:inline">·</span>
              <span>{campaign.sourceType === 'csv' ? 'Origem: CSV' : 'Origem: Contatos'}</span>
              <span className="hidden sm:inline">·</span>
              <span>{windowLabel(campaign)}</span>
              {writer && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-muted text-xs border border-muted/50">
                  <Icon name="spark" className="h-3 w-3" /> Escrita: {writer.name} ({campaign.reviewMode === 'auto' ? 'auto' : 'revisão'})
                </span>
              )}
              {replier && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-muted text-xs border border-muted/50">
                  <Icon name="spark" className="h-3 w-3" /> Respostas: {replier.name}
                </span>
              )}
              {scheduled && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-muted text-xs border border-muted/50">
                  <Clock className="h-3 w-3" /> Início {fmtDateTime(campaign.startsAt)}
                </span>
              )}
            </div>
          </div>

          {canManage && (
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" disabled={isSyncing} onClick={() => { void handleSyncReplies(campaign.id); }}>
                {isSyncing ? (
                  <><Loader2 className="mr-2 h-3 w-3 animate-spin" />Verificando…</>
                ) : (
                  <><RefreshCw className="mr-1 h-3 w-3" />Verificar respostas</>
                )}
              </Button>
              {campaign.status !== 'finished' && (
                <Button size="sm" onClick={() => setEditTarget(campaign)}>
                  <Edit className="mr-1 h-3 w-3" /> Editar
                </Button>
              )}
              {campaign.sendMode === 'ai' && campaign.status === 'generating' && (
                <Button size="sm" disabled={generatingPending} onClick={() => { void handleGeneratePending(campaign.id); }}>
                  {generatingPending ? (
                    <><Loader2 className="mr-2 h-3 w-3 animate-spin" />Gerando…</>
                  ) : (
                    <><Icon name="spark" className="mr-1 h-3 w-3" />Gerar pendentes</>
                  )}
                </Button>
              )}
              {campaign.status === 'running' && (
                <Button size="sm" aria-label={`Pausar ${campaign.name}`} onClick={() => { void handlePause(campaign.id); }}>
                  <Pause className="mr-1 h-3 w-3" /> Pausar
                </Button>
              )}
              {campaign.status === 'paused' && !blocked && (
                <Button size="sm" onClick={() => { void handleResume(campaign.id); }}>
                  <Play className="mr-1 h-3 w-3" /> Retomar
                </Button>
              )}
              <Button size="sm" variant="destructive" aria-label={`Excluir ${campaign.name}`} onClick={() => { setDeleteTarget(campaign); }}>
                <Trash2 className="mr-1 h-3 w-3" /> Excluir
              </Button>
            </div>
          )}
        </div>

        <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-2 p-3 rounded-lg bg-muted/50">
            <span className="text-xs font-medium text-muted-foreground">Total</span>
            <strong className="text-2xl font-bold tabular-nums">{fmtNum(st.total)}</strong>
          </div>
          <div className="flex flex-col gap-2 p-3 rounded-lg bg-muted/50">
            <span className="text-xs font-medium text-muted-foreground">Enviados</span>
            <strong className="text-2xl font-bold tabular-nums">{fmtNum(st.sent)}</strong>
            <small className="text-xs text-muted-foreground">{fmtNum(st.pending)} pendente{st.pending === 1 ? '' : 's'}</small>
          </div>
          <div className="flex flex-col gap-2 p-3 rounded-lg bg-muted/50">
            <span className="text-xs font-medium text-muted-foreground">Responderam</span>
            <strong className="text-2xl font-bold tabular-nums">{fmtNum(st.replied)}</strong>
            <small className="text-xs text-muted-foreground">{st.delivered > 0 ? `${Math.round((st.replied / st.delivered) * 100)}% de resposta` : 'sem envios'}</small>
          </div>
          {(campaign.sendMode === 'ai' || st.awaiting_review > 0) && (
            <div className={`flex flex-col gap-2 p-3 rounded-lg ${st.awaiting_review > 0 ? 'border border-orange-500/50 bg-orange-50' : 'bg-muted/50'}`}>
              <span className="text-xs font-medium text-muted-foreground">Aguardando revisão</span>
              <strong className="text-2xl font-bold tabular-nums">{fmtNum(st.awaiting_review)}</strong>
              <small className="text-xs text-muted-foreground">{campaign.reviewMode === 'required' ? 'obrigatória' : 'opcional'}</small>
            </div>
          )}
          <div className={`flex flex-col gap-2 p-3 rounded-lg ${st.failed > 0 ? 'border border-destructive/50 bg-destructive/10' : 'bg-muted/50'}`}>
            <span className="text-xs font-medium text-muted-foreground">Falhou / Ignorados</span>
            <strong className="text-2xl font-bold tabular-nums">{fmtNum(st.failed)} <span className="text-xs text-muted-foreground ml-1">/ {fmtNum(st.skipped)}</span></strong>
          </div>
          <div className="flex flex-col gap-2 p-3 rounded-lg bg-muted/50">
            <span className="text-xs font-medium text-muted-foreground">Hoje</span>
            <strong className="text-2xl font-bold tabular-nums">{fmtNum(todaySent(campaign))} <span className="text-xs text-muted-foreground ml-1">/ {fmtNum(campaign.dailyLimit)}</span></strong>
            <small className={remaining === 0 ? 'text-destructive' : 'text-muted-foreground'}>
              {remaining === 0 ? 'Limite diário atingido' : `${fmtNum(remaining)} restante${remaining === 1 ? '' : 's'}`}
            </small>
          </div>
        </div>

        {blocked && (
          <div className="p-3 rounded-lg border border-destructive/50 bg-destructive/10 text-destructive flex items-center gap-2" role="alert">
            <AlertTriangle className="h-4 w-4" />
            <span>
              <strong>Campanha temporariamente bloqueada pelo canal.</strong> A retomada estará disponível após{' '}
              <span className="font-mono tabular-nums">{fmtDateTime(campaign.blockedUntil)}</span>.
            </span>
          </div>
        )}

        {campaign.sendMode === 'ai' && st.awaiting_review > 0 && campaign.status !== 'finished' && (
          <div className="p-3 rounded-lg border border-orange-500/50 bg-orange-50 flex items-start gap-3" role="status">
            <Icon name="spark" className="h-4 w-4 mt-0.5" />
            <div>
              <span className="font-semibold">
                {fmtNum(st.awaiting_review)} mensage{st.awaiting_review === 1 ? 'm' : 'ns'} pronta{st.awaiting_review === 1 ? '' : 's'} para revisão.
              </span>{' '}
              Nada é enviado sem sua aprovação — edite, regenere ou aprove cada uma abaixo.
            </div>
            {canManage && (
              <Button size="sm" disabled={approvingAll} onClick={() => { void handleApproveAll(campaign.id); }} className="mt-3">
                {approvingAll ? (
                  <><Loader2 className="mr-2 h-3 w-3 animate-spin" />Aprovando…</>
                ) : (
                  <><CheckCircle className="mr-1 h-3 w-3" />Aprovar todas ({fmtNum(st.awaiting_review)})</>
                )}
              </Button>
            )}
          </div>
        )}

        {detailError && (
          <div className="p-3 rounded-lg border border-destructive/50 bg-destructive/10 text-destructive flex items-start gap-3" role="alert">
            <AlertTriangle className="h-4 w-4" />
            <div>
              <span>{detailError}</span>
              <button type="button" className="mt-1 text-sm" onClick={() => setDetailAttempt((v) => v + 1)}>
                Tentar novamente
              </button>
            </div>
          </div>
        )}

        <section className="overflow-hidden rounded-lg border border-muted/20 bg-card" aria-label="Destinatários da campanha">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 border-b border-muted/20">
            <div className="flex flex-nowrap gap-1 bg-muted p-1 rounded-md overflow-x-auto max-w-full" role="tablist" aria-label="Filtrar destinatários">
              {recTabs.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={recFilter === t.key}
                  className={`rounded-md border px-3 py-1.5 text-sm font-medium transition ${recFilter === t.key ? 'bg-primary text-primary-foreground border-primary' : 'bg-muted text-muted-foreground hover:bg-muted/50'}`}
                  onClick={() => setRecFilter(t.key)}
                >
                  {t.label} <span className="ml-1 text-xs font-bold text-ink-500 tabular">{fmtNum(t.count)}</span>
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-auto sm:min-w-[240px] max-w-full">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <label className="sr-only" htmlFor="rec-search">Buscar destinatário</label>
              <Input
                id="rec-search"
                type="search"
                className="pl-9 text-sm w-full"
                placeholder="Buscar nome, empresa ou telefone…"
                value={recSearch}
                autoComplete="off"
                onChange={(e) => setRecSearch(e.target.value)}
              />
            </div>
          </div>

          {recMeta.error && (
            <div className="p-3 border-b border-muted/20">
              <div className="p-3 rounded-lg border border-destructive/50 bg-destructive/10 text-destructive flex items-center gap-2" role="alert">
                <AlertTriangle className="h-4 w-4" />
                <span>{recMeta.error}</span>
                <button type="button" className="ml-auto text-sm" onClick={() => setRecRefresh((v) => v + 1)}>
                  Tentar novamente
                </button>
              </div>
            </div>
          )}

          {recMeta.loading && recipients.length === 0 ? (
            <div className="p-8 flex flex-col items-center gap-2" role="status">
              <Loader2 className="h-5 w-5 animate-spin" />
              <h3 className="text-sm font-medium">Carregando destinatários…</h3>
            </div>
          ) : filteredRecipients.length === 0 ? (
            <div className="p-8 text-center">
              <h3 className="text-sm font-medium">Nenhum destinatário neste filtro</h3>
              <p className="text-xs text-muted-foreground">Troque o status acima ou limpe a busca.</p>
            </div>
          ) : (
            <div className="grid divide-y divide-muted/20">
              {filteredRecipients.map((r) => (
                <CampaignRecipientItem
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

          <div className="flex items-center justify-between gap-3 px-4 py-3 border-t border-muted/20 text-xs text-ink-500 bg-background">
            <span className="font-mono tabular-nums">
              Exibindo {fmtNum(filteredRecipients.length)} de {fmtNum(recMeta.total)} destinatário{recMeta.total === 1 ? '' : 's'}
            </span>
            <div className="flex items-center gap-3">
              {recMeta.loading && recipients.length > 0 && (
                <span className="text-xs text-muted-foreground flex items-center gap-1" role="status">
                  <Loader2 className="h-3 w-3 animate-spin" /> Atualizando…
                </span>
              )}
              {recipients.length < recMeta.total && !recMeta.loading && (
                <Button type="button" size="sm" disabled={recMoreLoading} onClick={() => { void handleLoadMoreRecipients(); }}>
                  {recMoreLoading ? 'Carregando…' : 'Carregar mais'}
                </Button>
              )}
              <span className="text-muted-foreground">Envios usam idempotência determinística para evitar duplicidade.</span>
            </div>
          </div>
        </section>
      </div>
    );
  })() : null;

  /* ---------- Listagem ---------- */
  const listTabs: Array<{ key: ListFilter; label: string; count: number }> = [
    { key: 'all', label: 'Todas', count: counts.all },
    { key: 'running', label: 'Em execução', count: counts.running },
    { key: 'awaiting_review', label: 'Em revisão', count: counts.awaiting_review },
    { key: 'paused', label: 'Pausadas', count: counts.paused },
    { key: 'finished', label: 'Finalizadas', count: counts.finished },
  ];
  if (counts.blocked > 0) {
    listTabs.push({ key: 'blocked', label: 'Bloqueadas', count: counts.blocked });
  }

  const emptyMessage = campaignsList.length === 0 ? 'Nenhuma campanha criada' : 'Nenhuma campanha encontrada';

  const listView = (
    <>
      <section className="grid grid-cols-4 border border-muted/20 bg-card rounded-lg overflow-hidden" aria-label="Resumo operacional">
        <div className="p-4 border-r border-muted/20 min-w-0">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Campanhas ativas</p>
          <div className="flex items-baseline gap-2 mt-1">
            <p className="font-bold tabular-nums text-2xl">{fmtNum(listStats.counts.running)}</p>
            <p className="text-sm text-muted-foreground">{fmtNum(listStats.counts.paused)} pausada{listStats.counts.paused === 1 ? '' : 's'}</p>
          </div>
        </div>
        <div className="p-4 border-r border-muted/20 min-w-0">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Fila de revisão IA</p>
          <div className="flex items-baseline gap-2 mt-1">
            <p className="font-bold tabular-nums text-2xl">{fmtNum(listStats.reviewQueue)}</p>
            <p className={`text-sm ${listStats.reviewQueue > 0 ? 'text-orange-600' : 'text-muted-foreground'}`}>
              {listStats.reviewQueue > 0 ? 'aguardando aprovação' : 'tudo revisado'}
            </p>
          </div>
        </div>
        <div className="p-4 border-r border-muted/20 min-w-0">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Envios hoje</p>
          <div className="flex items-baseline gap-2 mt-1">
            <p className="font-bold tabular-nums text-2xl">{fmtNum(listStats.todaySentTotal)}</p>
            <p className="text-sm text-muted-foreground">de {fmtNum(listStats.todayLimitTotal)} no limite</p>
          </div>
        </div>
        <div className="p-4 min-w-0">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Taxa de resposta</p>
          <div className="flex items-baseline gap-2 mt-1">
            <p className="font-bold tabular-nums text-2xl">{fmtNum(listStats.replyRate)}%</p>
            <p className="text-sm text-green-600">{fmtNum(listStats.repliedTotal)} de {fmtNum(listStats.deliveredTotal)}</p>
          </div>
        </div>
      </section>

      <section className="flex flex-wrap items-center justify-between gap-3" aria-label="Filtros de campanhas">
        <div className="flex flex-nowrap gap-1 bg-muted p-1 rounded-md overflow-x-auto max-w-full" role="tablist" aria-label="Filtrar por status">
          {listTabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={listFilter === t.key}
              className={`rounded-md border px-3 py-1.5 text-sm font-medium transition ${listFilter === t.key ? 'bg-primary text-primary-foreground border-primary' : 'bg-muted text-muted-foreground hover:bg-muted/50'}`}
              onClick={() => setListFilter(t.key)}
            >
              {t.label} <span className="ml-1 text-xs font-bold text-ink-500 tabular">{fmtNum(t.count)}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[240px] w-full sm:max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" aria-hidden="true" />
            <label className="sr-only" htmlFor="list-search">Buscar campanhas</label>
            <Input
              id="list-search"
              type="search"
              className="pl-9 text-sm w-full"
              placeholder="Buscar por nome ou conexão…"
              value={listSearch}
              autoComplete="off"
              onChange={(e) => setListSearch(e.target.value)}
            />
          </div>
          <div className="flex items-center gap-2">
            <label className="sr-only" htmlFor="conn-filter">Filtrar por conexão</label>
            <Select
              value={listConnection}
              onValueChange={setListConnection}>
              <SelectTrigger className="text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas as conexões</SelectItem>
                {connections.map((c) => (
                  <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <label className="sr-only" htmlFor="sort-select">Ordenar</label>
            <Select
              value={`${sortBy ?? 'createdAt'}|${sortOrder}`}
              onValueChange={(value) => {
                const [key, order] = value.split('|') as [string, 'asc' | 'desc'];
                setSortBy(key);
                setSortOrder(order);
              }}
            >
              <SelectTrigger className="text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="createdAt|desc">Mais recentes</SelectItem>
                <SelectItem value="createdAt|asc">Mais antigas</SelectItem>
                <SelectItem value="name|asc">Nome (A–Z)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-lg border border-muted/20 bg-card" aria-label="Lista de campanhas">
        {filtered.length === 0 ? (
          <div className="p-8 text-center">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-muted mb-3">
              <Send size={20} aria-hidden="true" />
            </div>
            <h3 className="text-sm font-medium">
              {campaignsList.length === 0 ? 'Nenhuma campanha criada' : 'Nenhuma campanha encontrada'}
            </h3>
            <p className="text-xs text-muted-foreground mt-1">
              {campaignsList.length === 0
                ? 'Crie sua primeira campanha para disparar mensagens personalizadas pelo WhatsApp.'
                : 'Ajuste a busca ou remova os filtros para ver outras campanhas.'}
            </p>
            {campaignsList.length === 0 ? (
              <Button type="button" disabled={!canManage} aria-disabled={!canManage || undefined} onClick={openWizard}>
                <Plus size={15} aria-hidden="true" /> Criar campanha
              </Button>
            ) : (
              <Button type="button" onClick={() => {
                setListFilter('all');
                setListSearch('');
                setListConnection('all');
              }}>
                Limpar filtros
              </Button>
            )}
          </div>
        ) : (
          <>
            <CampaignTable
              campaigns={tableCampaigns}
              loading={loading}
              sortBy={sortBy}
              sortOrder={sortOrder}
              onSort={(key, order) => {
                setSortBy(key);
                setSortOrder(order);
              }}
              onAction={handleTableAction}
              canManage={canManage}
              selectedKeys={new Set<string>()}
              onSelectionChange={undefined}
              pagination={undefined}
              emptyMessage={emptyMessage}
            />
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-t border-muted/20 text-xs text-ink-500 bg-background">
              <span className="font-mono tabular-nums">
                Exibindo {fmtNum(filtered.length)} de {fmtNum(campaignsList.length)} campanha{campaignsList.length === 1 ? '' : 's'}
              </span>
              <span className="text-muted-foreground">Clique em uma campanha para revisar mensagens e acompanhar entregas.</span>
            </div>
          </>
        )}
      </section>
    </>
  );

  return (
    <div className="flex flex-col gap-4 p-4">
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
        <CampaignSheet
          open={!!editTarget}
          onOpenChange={(open) => open || setEditTarget(null)}
          mode="edit"
          initialData={{
            name: editTarget.name,
            channel: 'whatsapp',
            templateId: 'default',
            templateName: 'Padrão',
            templateContent: editTarget.messageVariants[0] ?? '',
            scheduledAt: editTarget.startsAt ?? undefined,
            recipients: [],
            tags: [],
            dailyLimit: editTarget.dailyLimit,
            messageVariants: editTarget.messageVariants,
            replyAiAgentId: editTarget.replyAiAgentId ?? null,
          }}
          onSubmit={async (data) => { await handleEditSaved(editTarget.id, data.name, data.scheduledAt, data.dailyLimit, data.messageVariants, data.replyAiAgentId); }}
          onCancel={() => setEditTarget(null)}
          loading={false}
          className=""
          templates={[]}
          contacts={contacts.map(toSheetContact)}
        />
      )}

      {deleteTarget && (
        <CampaignDeleteDialog
          campaign={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onDeleted={handleDeleted}
        />
      )}

      <div className="flex flex-col gap-1.5 pointer-events-none fixed bottom-4 right-4 z-50" aria-live="polite">
        {toasts.map((toast) => (
          <div key={toast.id} className="pointer-events-auto p-3 rounded-lg border border-muted/20 bg-background text-sm shadow-lg" role="status">
            {toast.message}
          </div>
        ))}
      </div>
    </div>
  );
}
