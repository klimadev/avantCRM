import { describe, expect, it } from 'vitest';
import { createInviteSchema, isPlan, planSchema, plans, updatePlatformTenantSchema } from './index.js';

describe('plano canônico', () => {
  it('aceita cada valor do enum e rejeita valores fora dele', () => {
    for (const plan of plans) {
      expect(planSchema.safeParse(plan).success).toBe(true);
      expect(isPlan(plan)).toBe(true);
    }
    for (const invalid of ['90', 'starter', 'ENTERPRISE', '', 'Pro', 'Starter ']) {
      expect(planSchema.safeParse(invalid).success).toBe(false);
      expect(isPlan(invalid)).toBe(false);
    }
    expect(isPlan(null)).toBe(false);
    expect(isPlan(undefined)).toBe(false);
  });

  it('rejeita plano inválido ao criar convite e ao atualizar tenant', () => {
    const inviteInput = {
      kind: 'COMPANY',
      companyName: 'Empresa Teste Ltda',
      document: { type: 'CNPJ', value: '12.345.678/0001-90' },
    };
    expect(createInviteSchema.safeParse({ ...inviteInput, plan: '90' }).success).toBe(false);
    expect(createInviteSchema.safeParse({ ...inviteInput, plan: 'starter' }).success).toBe(false);
    expect(createInviteSchema.safeParse({ ...inviteInput, plan: 'Starter' }).success).toBe(true);
    expect(createInviteSchema.safeParse(inviteInput).success).toBe(true);

    expect(updatePlatformTenantSchema.safeParse({ plan: '90' }).success).toBe(false);
    expect(updatePlatformTenantSchema.safeParse({ plan: 'Enterprise' }).success).toBe(true);
  });
});
