import { useRef, useState } from 'react';
import type {
  CampaignDto, CampaignRecipientDto, ChannelConnectionDto,
} from '@avantcrm/contracts';
import { Icon } from '../../components/Icon';
import { EmptyState } from '../../components/Ui';
import { formatDate, formatNumber } from '../../lib/format';
import { RecipientRow, STATUS_LABELS, type RecipientStatus } from './campaignUtils';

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
  editing: { name?: string; dailyLimit?: string; messageVariants?: string[] } | null;
  setEditing: (v: { name?: string; dailyLimit?: string; messageVariants?: string[] } | null) => void;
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
