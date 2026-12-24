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
        <div className="flex flex-wrap items-center gap-2 ml-auto">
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
      <div className="grid gap-4">
        {error && (
          <div className="flex items-start gap-2 text-destructive text-xs font-medium border border-destructive/20 bg-destructive/5 px-2 py-1 rounded-md" role="alert">
            <Icon name="warning" size={14} aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-ink-900" htmlFor="ed-name">Nome da campanha</label>
          <input
            id="ed-name"
            ref={nameInputRef}
            className="text-input border border-border rounded-lg px-3 py-2 bg-background"
            maxLength={120}
            value={name}
            onChange={(e) => { setName(e.target.value); clearError(); }}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-ink-900" htmlFor="ed-limit">Limite diário</label>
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
            <span className="text-xs text-muted-foreground">De 1 a 500 envios/dia</span>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-ink-900" htmlFor="ed-reply-agent">IA para respostas</label>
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
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-ink-900" htmlFor="ed-ai-agent">Agente que escreve a mensagem</label>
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
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-ink-900" htmlFor="ed-briefing">Objetivo da mensagem</label>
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
        )         : (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-ink-900">Variantes de mensagem</span>
              <span className="text-xs text-muted-foreground tabular-nums">{messageVariants.length}/5</span>
            </div>
            <div className="grid grid-cols-1 gap-3">
              {messageVariants.map((v, i) => (
                <div key={i} className="border border-border rounded-lg p-3 bg-card">
                  <div className="flex items-start justify-between">
                    <label htmlFor={`ed-var-${i}`} className="text-xs font-medium text-ink-900">Variante {i + 1}</label>
                    {messageVariants.length > 1 && (
                      <button
                        type="button"
                        className="inline-flex items-center justify-center p-1.5 rounded-md border border-transparent text-destructive hover:bg-destructive/50 hover:text-destructive transition-colors"
                        aria-label={`Remover variante ${i + 1}`}
                        onClick={() => removeVariant(i)}
                      >
                        <Icon name="trash" size={13} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  <textarea id={`ed-var-${i}`} className="text-input border border-border rounded-lg px-3 py-2 bg-background" rows={2} value={v} onChange={(e) => {
                      const value = e.target.value;
                      setMessageVariants((prev) => prev.map((x, idx) => (idx === i ? value : x)));
                      clearError();
                    }}
                  />
                </div>
              ))}
            </div>
            {variantUndo && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground" role="status">
                <span>Variante {variantUndo.index + 1} removida.</span>
                <button type="button" className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md border border-transparent bg-transparent text-muted-foreground hover:bg-muted hover:text-primary transition-colors" onClick={restoreVariant}>
                  Desfazer
                </button>
              </div>
            )}
            <div>
              <button type="button" className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md border border-transparent bg-transparent text-muted-foreground hover:bg-muted hover:text-primary transition-colors" disabled={messageVariants.length >= 5} onClick={() => { setMessageVariants((prev) => [...prev, '']); clearError(); }}>
                <Icon name="plus" size={13} aria-hidden="true" />Adicionar variante
              </button>
            </div>
          </div>
        )}
      </div>
    </CampaignSheet>
  );
}
