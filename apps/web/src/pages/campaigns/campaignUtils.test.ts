import { describe, it, expect } from 'vitest';
import type { CampaignDto } from '@avantcrm/contracts';
import { computeCampaignStats } from './campaignUtils';

function buildStats(overrides: Record<string, number> = {}) {
  return {
    total: 100,
    pending: 10,
    sending: 5,
    sent: 30,
    delivered: 0,
    viewed: 0,
    replied: 5,
    failed: 10,
    awaitingReview: 0,
    rejected: 0,
    skipped: 0,
    ...overrides,
  } as unknown as CampaignDto['stats'];
}

function buildCampaign(stats: Record<string, number>): CampaignDto {
  return {
    id: 'camp-1',
    name: 'Campanha teste',
    status: 'running',
    sourceType: 'csv',
    connectionId: 'conn-1',
    dailyLimit: 50,
    timezone: 'America/Sao_Paulo',
    messageVariants: ['Olá {{nome}}'],
    aiAgentId: null,
    replyAiAgentId: null,
    sendMode: 'template',
    reviewMode: 'required',
    aiBriefing: null,
    blockedUntil: null,
    skipLandlines: false,
    createdAt: '2024-11-01T10:00:00Z',
    updatedAt: '2024-11-01T10:00:00Z',
    startsAt: null,
    windowStartHour: null,
    windowEndHour: null,
    ownerId: 'user-1',
    teamId: 'team-1',
    stats: buildStats(stats),
    today: { attempts: 0, sent: 0, limit: 0, remaining: 0 },
  } as unknown as CampaignDto;
}

describe('computeCampaignStats', () => {
  it('computa buckets cumulativos a partir de stats exclusivos', () => {
    const campaign = buildCampaign({ sent: 2, delivered: 1, viewed: 1, replied: 1, awaitingReview: 3 });
    const st = computeCampaignStats(campaign);
    expect(st.sent).toBe(5); // 2 + 1 + 1 + 1
    expect(st.delivered).toBe(3); // 1 + 1 + 1
    expect(st.viewed).toBe(2); // 1 + 1
    expect(st.replied).toBe(1);
    expect(st.awaiting_review).toBe(3);
  });

  it('replyRate é 0 quando não há enviados', () => {
    const campaign = buildCampaign({ sent: 0, delivered: 0, viewed: 0, replied: 0 });
    expect(computeCampaignStats(campaign).replyRate).toBe(0);
  });
});
