import { useRef, useState } from 'react';
import type {
  AiAgentDto, CampaignDto, CampaignRecipientDto, ChannelConnectionDto,
} from '@avantcrm/contracts';
import { Icon } from '../../components/Icon';
import { EmptyState } from '../../components/Ui';
import { formatDate, formatDateTime, formatNumber } from '../../lib/format';
import { RecipientTable, STATUS_LABELS, type RecipientStatus, campaignScheduleBadge, isCampaignBlocked } from './campaignUtils';

/**
 * Detalhe da campanha (extraído de CampaignsPage na rodada 17): stats,
 * edição (nome/limite/variantes com desfazer + confirmação de descarte) e
 * lista paginada de destinatários. Componente puro de props — o estado de
 * dados (campaign/recipients/editing) vive na página.
 */

export interface CampaignDetailSheetProps {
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
  editing: { name?: string; dailyLimit?: string; messageVariants?: string[]; aiAgentId?: string | null; replyAiAgentId?: string | null; sendMode?: 'template' | 'ai'; reviewMode?: 'required' | 'auto'; aiBriefing?: string | null } | null;
  setEditing: (v: { name?: string; dailyLimit?: string; messageVariants?: string[]; aiAgentId?: string | null; replyAiAgentId?: string | null; sendMode?: 'template' | 'ai'; reviewMode?: 'required' | 'auto'; aiBriefing?: string | null } | null) => void;
  onGenerateRecipient?: (recipientId: string) => Promise<void>;
  onReviewRecipient?: (recipientId: string, action: 'approve' | 'reject' | 'edit', message: string | undefined) => Promise<void>;
  aiAgents?: AiAgentDto[];
  onDismissError: () => void;
  saveError: string | null;
  successMessage: string | null;
  onDismissSuccess: () => void;
  connections: ChannelConnectionDto[];
  canManage: boolean;
}

export function CampaignDetailSheet({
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
  aiAgents = [],
  onGenerateRecipient,
  onReviewRecipient,
}: CampaignDetailSheetProps) {
  const [confirmDiscardEdit, setConfirmDiscardEdit] = useState(false);
  const [editVariantUndo, setEditVariantUndo] = useState<{ text: string; index: number; label: string } | null>(null);
  const editVariantUndoTimer = useRef<number | undefined>(undefined);
  if (!campaign) return null;
  const nowMs = new Date().getTime();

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
  const scheduleBadge = campaignScheduleBadge(campaign);

  const isEditDirty = editing != null && (
    (editing.name ?? '') !== campaign.name ||
    (editing.dailyLimit ?? String(campaign.dailyLimit ?? 10)) !== String(campaign.dailyLimit ?? 10) ||
    JSON.stringify(editing.messageVariants ?? []) !== JSON.stringify(campaign.messageVariants ?? []) ||
    (editing.aiAgentId ?? null) !== (campaign.aiAgentId ?? null) ||
    (editing.replyAiAgentId ?? null) !== (campaign.replyAiAgentId ?? null) ||
    (editing.sendMode ?? 'template') !== (campaign.sendMode ?? 'template') ||
    (editing.reviewMode ?? 'required') !== (campaign.reviewMode ?? 'required') ||
    (editing.aiBriefing ?? null) !== (campaign.aiBriefing ?? null)
  );
  const isAiCampaign = campaign.sendMode === 'ai';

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
        {campaign.aiAgentId && <span className="badge-ai"><Icon name="spark" size={11} aria-hidden="true" />{aiAgents.find((a) => a.id === campaign.aiAgentId)?.name ?? 'IA'}{isAiCampaign ? ` · escrita com IA · ${campaign.reviewMode === 'auto' ? 'auto-envio' : 'revisão obrigatória'}` : ''}</span>}
        {campaign.replyAiAgentId && <span className="badge-ai"><Icon name="spark" size={11} aria-hidden="true" />{aiAgents.find((a) => a.id === campaign.replyAiAgentId)?.name ?? 'IA'} · respostas automáticas</span>}
        {isCampaignBlocked(campaign) && campaign.blockedUntil && <span className="blocked-note">Bloqueada até {formatDate(campaign.blockedUntil)}</span>}
        {scheduleBadge && (
          <span className={`status-badge ${scheduleBadge.key}`} title={scheduleBadge.key === 'agendada' ? 'Envio ainda não iniciado' : 'Fora da janela comercial de envio'}>
            <Icon name="clock" size={11} aria-hidden="true" />{scheduleBadge.label}
          </span>
        )}
        {campaign.startsAt && new Date(campaign.startsAt).getTime() > nowMs && (
          <span className="next-send">Próximo envio {formatDateTime(new Date(campaign.startsAt).getTime())}</span>
        )}
      </div>

      <div className="detail-stats">
        <div className={`stat-card${isCampaignBlocked(campaign) ? ' blocked' : ''}`}>
          <dt>Total</dt><dd className="tabular-nums">{formatNumber(campaign.stats?.total ?? 0)}</dd>
        </div>
        <div className="stat-card">
          <dt>Enviados</dt><dd className="tabular-nums">{formatNumber(campaign.stats?.sent ?? 0)}</dd>
        </div>
        <div className="stat-card">
          <dt>Falhou</dt><dd className="tabular-nums">{formatNumber(campaign.stats?.failed ?? 0)}</dd>
        </div>
        {(campaign.stats?.skipped ?? 0) > 0 && (
          <div className="stat-card">
            <dt>Ignorados</dt><dd className="tabular-nums">{formatNumber(campaign.stats?.skipped ?? 0)}</dd>
          </div>
        )}
        <div className="stat-card">
          <dt>Respondeu</dt><dd className="tabular-nums">{formatNumber(campaign.stats?.replied ?? 0)}</dd>
        </div>
        {isAiCampaign && (
          <div className="stat-card">
            <dt>Aguardando revisão</dt><dd className="tabular-nums">{formatNumber(campaign.stats?.awaitingReview ?? recipients.filter((r) => r.status === 'awaiting_review').length)}</dd>
          </div>
        )}
        <div className="stat-card today">
          <dt>Hoje</dt><dd className="tabular-nums">{formatNumber(campaign.today?.sent ?? 0)} / {formatNumber(campaign.today?.limit ?? 0)} <span className={(campaign.today?.remaining ?? 0) <= 0 ? 'exhausted' : ''}>({formatNumber(campaign.today?.remaining ?? 0)} restantes)</span></dd>
          {(campaign.today?.remaining ?? 0) <= 0 && campaign.status === 'running' && <dd className="exhausted-note">Limite de hoje atingido</dd>}
        </div>
      </div>

      {!editing ? (
        <div className="detail-actions">
          {canManage && campaign.status !== 'finished' && (
            <button className="button button-quiet" type="button" onClick={() => setEditing({ name: campaign.name, dailyLimit: String(campaign.dailyLimit ?? 10), messageVariants: campaign.messageVariants, aiAgentId: campaign.aiAgentId ?? null, replyAiAgentId: campaign.replyAiAgentId ?? null, sendMode: campaign.sendMode ?? 'template', reviewMode: campaign.reviewMode ?? 'required', aiBriefing: campaign.aiBriefing ?? null })} disabled={loading}>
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
            <label className="field-label" htmlFor="edit-send-mode">Modo de mensagem</label>
            <select id="edit-send-mode" className="text-input" value={editing.sendMode ?? 'template'} onChange={(e) => setEditing({ ...editing, sendMode: e.target.value as 'template' | 'ai' })} disabled={loading}>
              <option value="template">Variantes escritas</option>
              <option value="ai">Escrever com IA (por destinatário)</option>
            </select>
          </div>
          {(editing.sendMode ?? campaign.sendMode) === 'ai' && (
            <>
              <div className="field">
                <label className="field-label" htmlFor="edit-ai-briefing">Objetivo da mensagem</label>
                <textarea id="edit-ai-briefing" className="text-input" rows={3} value={editing.aiBriefing ?? ''} onChange={(e) => setEditing({ ...editing, aiBriefing: e.target.value })} disabled={loading} placeholder="Ex.: apresentar a proposta mencionando empresa/cargo da linha." />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="edit-review-mode">Antes de enviar</label>
                <select id="edit-review-mode" className="text-input" value={editing.reviewMode ?? 'required'} onChange={(e) => setEditing({ ...editing, reviewMode: e.target.value as 'required' | 'auto' })} disabled={loading}>
                  <option value="required">Revisar cada mensagem (recomendado)</option>
                  <option value="auto">Enviar automaticamente</option>
                </select>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="edit-ai-agent-message">Agente de IA que escreve a mensagem</label>
                <select id="edit-ai-agent-message" className="text-input campaign-ai-select" value={editing.aiAgentId ?? ''} onChange={(e) => setEditing({ ...editing, aiAgentId: e.target.value || null })} disabled={loading}>
                  <option value="">Escolha o agente…</option>
                  {aiAgents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </div>
            </>
          )}
          <div className="field">
            <label className="field-label" htmlFor="edit-ai-agent-resposta">Agente de IA (respostas automáticas)</label>
            <select id="edit-ai-agent-resposta" className="text-input campaign-ai-select" value={editing.replyAiAgentId ?? ''} onChange={(e) => setEditing({ ...editing, replyAiAgentId: e.target.value || null })} disabled={loading}>
              <option value="">Nenhum — respostas manuais</option>
              {aiAgents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            <span className="field-hint">Opcional: responde aos leads que respondem à campanha. Vazio = nenhum agente automático.</span>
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

      {isAiCampaign && campaign.status !== 'finished' && (
        <div className="ai-review-banner" role="status">
          {campaign.status === 'generating' && (
            <p><Icon name="spark" size={14} aria-hidden="true" /> Gerando mensagens com IA… Aguarde.</p>
          )}
          {campaign.status === 'awaiting_review' && (
            <p>Revisão obrigatória: as mensagens foram geradas. Aprove uma a uma — nada é enviado sem aprovação.</p>
          )}
          {campaign.reviewMode === 'auto' && campaign.status === 'running' && (
            <p>Envio automático: a IA gera uma mensagem por destinatário e envia no limite diário.</p>
          )}
          {campaign.reviewMode === 'required' && campaign.status === 'running' && (
            <p>Revisão obrigatória: as mensagens geradas aguardam aprovação antes do envio.</p>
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
        </div>
        {(recipients?.length ?? 0) === 0 && !loading && (
          <EmptyState title="Nenhum destinatário" description="Esta campanha ainda não possui destinatários processados." action={null} />
        )}
        {(recipients?.length ?? 0) > 0 && (
          <RecipientTable
            recipients={recipients}
            loading={loading}
            isAiCampaign={isAiCampaign}
            canReview={canManage && campaign.status !== 'finished'}
            {...(onGenerateRecipient ? { onGenerate: onGenerateRecipient } : {})}
            {...(onReviewRecipient ? { onReview: onReviewRecipient } : {})}
            aiAgents={aiAgents}
            total={total}
            page={page}
            pageSize={pageSize}
            statusFilter={statusFilter}
            setStatusFilter={setStatusFilter}
            onLoadMore={onLoadMore}
          />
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
