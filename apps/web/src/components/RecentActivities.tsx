import { useEffect, useMemo, useState } from 'react';
import type {
  CampaignDto,
  CampaignEventDto,
  CampaignRecipientDto,
} from '@avantcrm/contracts';
import { apiRequest, errorMessage } from '../lib/api';
import { CampaignAvatar } from './CampaignAvatar';
import type { IconName } from './Icon';
import { Icon } from './Icon';
import { formatDateTime } from '../lib/format';

export interface RecentActivitiesProps {
  campaignId: string;
  limit?: number;
  refreshKey?: string | number;
}
const EVENT_LABELS: Record<CampaignEventDto['event'], string> = {
  generated: 'Gerada',
  sent: 'Enviada',
  delivered: 'Entregue',
  viewed: 'Vista',
  replied: 'Resposta',
  failed: 'Falha',
  skipped: 'Ignorada',
  reviewed: 'Revisada',
  rejected: 'Rejeitada',
};

const EVENT_ICONS: Record<CampaignEventDto['event'], IconName> = {
  generated: 'spark',
  sent: 'send',
  delivered: 'check-check',
  viewed: 'eye',
  replied: 'reply',
  failed: 'x-circle',
  skipped: 'flag',
  reviewed: 'check',
  rejected: 'x-circle',
};

const EVENT_BADGE: Record<CampaignEventDto['event'], string> = {
  generated: 'badge is-sent',
  sent: 'badge is-sent',
  delivered: 'badge is-sent',
  viewed: 'badge is-replied',
  replied: 'badge is-replied',
  failed: 'badge is-failed',
  skipped: 'badge is-skipped',
  reviewed: 'badge is-awaiting_review',
  rejected: 'badge is-rejected',
};

export function RecentActivities({ campaignId, limit = 20, refreshKey }: RecentActivitiesProps) {
  const [events, setEvents] = useState<CampaignEventDto[]>([]);
  const [campaign, setCampaign] = useState<CampaignDto | null>(null);
  const [recipients, setRecipients] = useState<Map<string, { name: string; company: string }>>(
    new Map(),
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    const base = `/api/campaigns/${encodeURIComponent(campaignId)}`;
    Promise.all([
      apiRequest<CampaignEventDto[]>(`${base}/events?limit=${limit}`),
      apiRequest<CampaignDto>(base),
      apiRequest<{ items: CampaignRecipientDto[] }>(`${base}/recipients?pageSize=200`),
    ])
      .then(([evs, camp, recPage]) => {
        if (cancelled) return;
        const byRecipient = new Map<string, { name: string; company: string }>();
        for (const r of recPage.items) {
          byRecipient.set(r.id, {
            name: r.context.nome ?? r.phone,
            company: r.context.empresa ?? '',
          });
        }
        setEvents(evs);
        setCampaign(camp);
        setRecipients(byRecipient);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(errorMessage(err));
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [campaignId, limit, refreshKey]);

  // Deduplica eventos consecutivos do mesmo tipo por destinatário.
  const deduped = useMemo(() => {
    const result: CampaignEventDto[] = [];
    const lastEventByRecipient = new Map<string, CampaignEventDto['event']>();
    for (const ev of events) {
      if (ev.recipientId) {
        const last = lastEventByRecipient.get(ev.recipientId);
        if (last === ev.event) continue;
        lastEventByRecipient.set(ev.recipientId, ev.event);
      }
      result.push(ev);
    }
    return result;
  }, [events]);

  if (loading) {
    return (
      <section className="recent-activities" role="status" aria-label="Carregando atividades recentes">
        <span className="spinner" aria-hidden="true" />
      </section>
    );
  }

  if (error) {
    return (
      <section className="recent-activities empty-box" role="status" aria-label="Erro ao carregar atividades">
        <div className="empty-icon" aria-hidden="true">
          <Icon name="warning" size={24} />
        </div>
        <h3 className="recent-activities-empty-title">Não foi possível carregar as atividades</h3>
        <p className="recent-activities-empty-desc">{error}</p>
      </section>
    );
  }

  if (deduped.length === 0) {
    return (
      <section className="recent-activities empty-box" role="status" aria-label="Sem atividades recentes">
        <div className="empty-icon" aria-hidden="true">
          <Icon name="mail" size={24} />
        </div>
        <h3 className="recent-activities-empty-title">Sem atividades recentes</h3>
        <p className="recent-activities-empty-desc">Não há eventos de envio para esta campanha.</p>
      </section>
    );
  }

  return (
    <section className="recent-activities">
      <div className="recent-activities-list">
        {deduped.map((ev) => {
          const info = recipients.get(ev.recipientId ?? '');
          const leadName = info?.name ?? '—';
          const company = info?.company;
          const label = EVENT_LABELS[ev.event];
          const badgeClass = EVENT_BADGE[ev.event];
          const iconName = EVENT_ICONS[ev.event];

          return (
            <div key={ev.id} className="recent-activity-row">
              <CampaignAvatar name={leadName} size="sm" className="recent-activity-avatar" />
              <div className="recent-activity-body">
                <div className="recent-activity-line1">
                  <span className="recent-activity-event">
                    <Icon name={iconName} size={12} aria-hidden="true" />
                    {label}
                  </span>
                  <span className="recent-activity-separator" aria-hidden="true">
                    ·
                  </span>
                  <span className="recent-activity-lead">{leadName}</span>
                </div>
                <div className="recent-activity-line2">
                  {campaign?.name}
                  {company ? ` · ${company}` : ''}
                </div>
              </div>
              <span className="recent-activity-time">{formatDateTime(new Date(ev.occurredAt).getTime())}</span>
              <span className={badgeClass}>{label}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
