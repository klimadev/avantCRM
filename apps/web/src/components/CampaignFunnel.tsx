import { useEffect, useState } from 'react';
import type { CampaignFunnelMetricsDto } from '@avantcrm/contracts';
import { apiRequest } from '../lib/api';
import { Icon } from './Icon';

interface StageMeta {
  key: keyof CampaignFunnelMetricsDto;
  icon: 'send' | 'check' | 'eye' | 'users' | 'spark';
  label: string;
  subtitle: string;
  rateKey: 'deliveryRate' | 'viewRate' | 'responseRate' | null;
}

/** Um estágio do funil mostra apenas o que realmente aconteceu nesse estágio,
   distinguindo sem ambiguidade o que ainda aguarda revisão do que já foi revisado/enviado. */
const STAGES: StageMeta[] = [
  {
    key: 'generationTotal',
    icon: 'spark',
    label: 'Geradas',
    subtitle: 'mensagens geradas pela IA',
    rateKey: null,
  },
  {
    key: 'reviewTotal',
    icon: 'users',
    label: 'Aguardando revisão',
    subtitle: 'aguardando aprovação antes do envio',
    rateKey: null,
  },
  {
    key: 'reviewedTotal',
    icon: 'check',
    label: 'Revisados',
    subtitle: 'aprovadas/revisadas na fila',
    rateKey: null,
  },
  {
    key: 'sentTotal',
    icon: 'send',
    label: 'Enviados',
    subtitle: 'cumulativo (enviado/entregue/visto/respondeu)',
    rateKey: 'deliveryRate',
  },
  {
    key: 'deliveredTotal',
    icon: 'check',
    label: 'Entregues',
    subtitle: 'cumulativo',
    rateKey: 'viewRate',
  },
  {
    key: 'viewedTotal',
    icon: 'eye',
    label: 'Visualizados',
    subtitle: 'cumulativo',
    rateKey: 'responseRate',
  },
  {
    key: 'repliedTotal',
    icon: 'check',
    label: 'Respostas',
    subtitle: 'cumulativo',
    rateKey: null,
  },
];

export function CampaignFunnel({
  campaignId,
  refreshKey = 0,
  showViewedInRecipients = false,
}: {
  campaignId: string;
  refreshKey?: string | number;
  showViewedInRecipients?: boolean;
}) {
  const [data, setData] = useState<CampaignFunnelMetricsDto | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiRequest<CampaignFunnelMetricsDto>(`/api/campaigns/${encodeURIComponent(campaignId)}/funnel`)
      .then((dto) => {
        if (!cancelled) setData(dto);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Erro ao carregar o funil.');
      });
    return () => {
      cancelled = true;
    };
  }, [campaignId, refreshKey]);

  if (error) {
    return (
      <div className="campaign-funnel empty">
        <div className="campaign-funnel-error">{error}</div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="campaign-funnel loading">
        <div className="campaign-funnel-spinner" />
      </div>
    );
  }

  const visibleStages = showViewedInRecipients
    ? STAGES.filter((stage) => stage.key !== 'viewedTotal')
    : STAGES;
  const max = Math.max(...visibleStages.map((s) => data[s.key] ?? 0));
  const empty = max === 0;

  return (
    <div className="campaign-funnel">
      <div className="campaign-funnel-stages">
        {visibleStages.map((stage) => {
          const count = data[stage.key] ?? 0;
          const width = max > 0 ? (count / max) * 100 : 0;
          const rate = stage.rateKey ? data[stage.rateKey] : null;
          const hasRate = stage.rateKey !== null;
          const rateLabel = rate === null ? '—' : `${(rate * 100).toFixed(1)}%`;
          return (
            <div key={stage.key} className="campaign-funnel-stage">
              <div className="campaign-funnel-stage-head">
                <Icon name={stage.icon} size={16} label={stage.label} />
                <span className="campaign-funnel-stage-label">{stage.label}</span>
              </div>
              <div className="campaign-funnel-bar-track">
                <div
                  className={`campaign-funnel-bar-fill ${count === max && max > 0 ? 'is-max' : ''}`}
                  style={{ width: `${width}%` }}
                />
              </div>
              <div className="campaign-funnel-stage-meta">
                <span className="campaign-funnel-count">{count}</span>
                <span className="campaign-funnel-stage-sub">{stage.subtitle}</span>
                {hasRate && <span className="campaign-funnel-rate">{rateLabel}</span>}
              </div>
            </div>
          );
        })}
      </div>
      {empty && (
        <div className="campaign-funnel-empty">
          <p>Sem atividades no funil desta campanha.</p>
        </div>
      )}
    </div>
  );
}
