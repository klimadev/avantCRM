import { useEffect, useRef, useState } from 'react';
import type { AiAgentDto, CampaignDto, UpdateCampaignInput } from '@avantcrm/contracts';
import { Icon } from '../../components/Icon';
import { apiRequest, errorMessage } from '../../lib/api';
import { CampaignSheet } from './CampaignSheet';

interface CampaignEditSheetProps {
  campaign: CampaignDto;
  aiAgents: AiAgentDto[];
  onClose: () => void;
  onSaved: (campaign: CampaignDto) => void;
}

function clampLimit(raw: string): number {
  const parsed = parseInt(raw, 10);
  if (Number.isNaN(parsed)) return 10;
  return Math.max(1, Math.min(500, parsed));
}

export function CampaignEditSheet({
  campaign,
  aiAgents,
  onClose,
  onSaved,
}: CampaignEditSheetProps) {
  const [name, setName] = useState(campaign.name);
  const [dailyLimit, setDailyLimit] = useState(String(campaign.dailyLimit));
  const [replyAiAgentId, setReplyAiAgentId] = useState(campaign.replyAiAgentId ?? '');
  const [aiAgentId, setAiAgentId] = useState(campaign.aiAgentId ?? '');
  const [aiBriefing, setAiBriefing] = useState(campaign.aiBriefing ?? '');
  const [messageVariants, setMessageVariants] = useState<string[]>(
    campaign.messageVariants.length ? [...campaign.messageVariants] : [''],
  );
  const [variantUndo, setVariantUndo] = useState<{ text: string; index: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const undoTimer = useRef<number | undefined>(undefined);

  const isAi = campaign.sendMode === 'ai';

  useEffect(() => {
    nameInputRef.current?.focus();
    return () => {
      if (undoTimer.current) window.clearTimeout(undoTimer.current);
    };
  }, []);

  function clearError() {
    if (error) setError(null);
  }

  function removeVariant(idx: number) {
    const removed = messageVariants[idx] ?? '';
    setMessageVariants((prev) => prev.filter((_, i) => i !== idx));
    setError(null);
    if (removed.trim()) {
      setVariantUndo({ text: removed, index: idx });
      if (undoTimer.current) window.clearTimeout(undoTimer.current);
      undoTimer.current = window.setTimeout(() => setVariantUndo(null), 5000);
    }
  }

  function restoreVariant() {
    if (!variantUndo) return;
    setMessageVariants((prev) => {
      const arr = [...prev];
      arr.splice(Math.min(variantUndo.index, arr.length), 0, variantUndo.text);
      return arr;
    });
    setVariantUndo(null);
    if (undoTimer.current) window.clearTimeout(undoTimer.current);
    setError(null);
  }

  async function handleSave() {
    if (busy) return;
    if (!name.trim()) {
      setError('Informe o nome da campanha.');
      return;
    }
    if (!isAi) {
      const emptyIdx = messageVariants.findIndex((v) => !v.trim());
      if (emptyIdx >= 0) {
        setError(`A variante ${emptyIdx + 1} está vazia — escreva um texto ou remova-a.`);
        return;
      }
    }
    if (isAi && !aiAgentId) {
      setError('Escolha o agente de IA.');
      return;
    }
    if (isAi && !aiBriefing.trim()) {
      setError('Descreva o objetivo da mensagem.');
      return;
    }

    const body: UpdateCampaignInput = {
      name: name.trim(),
      dailyLimit: clampLimit(dailyLimit),
      replyAiAgentId: replyAiAgentId || null,
      ...(isAi
        ? { aiAgentId, aiBriefing: aiBriefing.trim() }
        : { messageVariants: messageVariants.map((v) => v.trim()) }),
    };

    setBusy(true);
    setError(null);
    try {
      const updated = await apiRequest<CampaignDto>(`/api/campaigns/${campaign.id}`, {
        method: 'PATCH',
        body,
      });
      onSaved(updated);
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <CampaignSheet
      title="Editar campanha"
      subtitle={`${campaign.name} · alterações valem para próximos envios.`}
      onClose={onClose}
      dismissDisabled={busy}
      footer={(
        <div className="foot-actions">
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={onClose}>
            Cancelar
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            aria-busy={busy}
            onClick={() => { void handleSave(); }}
          >
            {busy ? (
              <><span className="spinner" aria-hidden="true" />Salvando…</>
            ) : (
              <><Icon name="check" size={14} aria-hidden="true" />Salvar alterações</>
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

        <div className="field">
          <label className="field-label" htmlFor="ed-name">Nome da campanha</label>
          <input
            id="ed-name"
            ref={nameInputRef}
            className="input"
            maxLength={120}
            value={name}
            onChange={(e) => { setName(e.target.value); clearError(); }}
          />
        </div>

        <div className="field-row">
          <div className="field">
            <label className="field-label" htmlFor="ed-limit">Limite diário</label>
            <input
              id="ed-limit"
              className="input tabular"
              type="number"
              inputMode="numeric"
              min={1}
              max={500}
              value={dailyLimit}
              onChange={(e) => { setDailyLimit(e.target.value); clearError(); }}
              onBlur={(e) => setDailyLimit(String(clampLimit(e.target.value)))}
            />
            <span className="field-hint">De 1 a 500 envios/dia</span>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="ed-reply-agent">IA para respostas</label>
            <select
              id="ed-reply-agent"
              className="select"
              value={replyAiAgentId}
              onChange={(e) => { setReplyAiAgentId(e.target.value); clearError(); }}
            >
              <option value="">Nenhum (manual)</option>
              {aiAgents.map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
          </div>
        </div>

        {isAi ? (
          <>
            <div className="field">
              <label className="field-label" htmlFor="ed-ai-agent">Agente que escreve a mensagem</label>
              <select
                id="ed-ai-agent"
                className="select"
                value={aiAgentId}
                onChange={(e) => { setAiAgentId(e.target.value); clearError(); }}
              >
                <option value="">Selecione o agente…</option>
                {aiAgents.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label className="field-label" htmlFor="ed-briefing">Objetivo da mensagem</label>
              <textarea
                id="ed-briefing"
                className="textarea"
                rows={3}
                maxLength={2000}
                value={aiBriefing}
                onChange={(e) => { setAiBriefing(e.target.value); clearError(); }}
              />
            </div>
          </>
        ) : (
          <div className="field">
            <div className="field-head-row">
              <span className="field-label">Variantes de mensagem</span>
              <span className="field-hint tabular">{messageVariants.length}/5</span>
            </div>
            <div className="variant-list">
              {messageVariants.map((v, i) => (
                <div key={i} className="variant-card">
                  <div className="variant-head">
                    <label htmlFor={`ed-var-${i}`}>Variante {i + 1}</label>
                    {messageVariants.length > 1 && (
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
                    id={`ed-var-${i}`}
                    className="textarea"
                    rows={2}
                    value={v}
                    onChange={(e) => {
                      const value = e.target.value;
                      setMessageVariants((prev) => prev.map((x, idx) => (idx === i ? value : x)));
                      clearError();
                    }}
                  />
                </div>
              ))}
            </div>
            {variantUndo && (
              <div className="confirm-strip" role="status">
                <span>Variante {variantUndo.index + 1} removida.</span>
                <button type="button" className="btn btn-secondary btn-sm" onClick={restoreVariant}>
                  Desfazer
                </button>
              </div>
            )}
            <div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={messageVariants.length >= 5}
                onClick={() => { setMessageVariants((prev) => [...prev, '']); clearError(); }}
              >
                <Icon name="plus" size={13} aria-hidden="true" />Adicionar variante
              </button>
            </div>
          </div>
        )}
      </div>
    </CampaignSheet>
  );
}
