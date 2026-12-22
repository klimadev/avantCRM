import { describe, expect, it } from 'vitest';
import type { ZodIssue } from 'zod';
import {
  createCampaignFromContactsSchema,
  createCampaignFromCsvSchema,
  friendlyIssueMessage,
  updateCampaignSchema,
} from './index.js';

type FriendlyIssue = Parameters<typeof friendlyIssueMessage>[0] & { minimum?: number; maximum?: number };

function csvBase(overrides: Record<string, unknown> = {}) {
  return {
    connectionId: 'conn-1',
    name: 'Campanha CSV',
    sourceType: 'csv' as const,
    phoneColumn: 'Celular',
    messageVariants: '["Olá"]',
    sendMode: 'template',
    ...overrides,
  };
}

function friendlyArg(issue: ZodIssue): { code: string; path: (string | number)[]; message: string } {
  return { code: issue.code, path: issue.path as (string | number)[], message: issue.message };
}

function contactsBase(overrides: Record<string, unknown> = {}) {
  return {
    connectionId: 'conn-1',
    name: 'Campanha Contatos',
    sourceType: 'contacts' as const,
    contactIds: ['c1'],
    messageVariants: ['Olá'],
    sendMode: 'template',
    ...overrides,
  };
}

describe('createCampaignFromCsvSchema (multipart/FormData strings)', () => {
  it('aceita janela preenchida como strings e startsAt vazio → horas numéricas, startsAt null', () => {
    const result = createCampaignFromCsvSchema.safeParse(
      csvBase({ windowStartHour: '8', windowEndHour: '18', startsAt: '' })
    );
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.windowStartHour).toBe(8);
      expect(result.data.windowEndHour).toBe(18);
      expect(result.data.startsAt).toBeNull();
    }
  });

  it('aceita datetime-local sem segundos e normaliza para UTC-Z', () => {
    const result = createCampaignFromCsvSchema.safeParse(csvBase({ startsAt: '2026-12-21T09:00' }));
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.startsAt).toBe('2026-12-21T09:00:00Z');
  });

  it('aceita datetime-local com segundos e normaliza para UTC-Z', () => {
    const result = createCampaignFromCsvSchema.safeParse(csvBase({ startsAt: '2026-12-21T09:00:00' }));
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.startsAt).toBe('2026-12-21T09:00:00Z');
  });

  it('passa strings já com Z inalteradas', () => {
    const result = createCampaignFromCsvSchema.safeParse(csvBase({ startsAt: '2026-12-21T09:00:00Z' }));
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.startsAt).toBe('2026-12-21T09:00:00Z');
  });

  it('janela unilateral ainda é rejeitada com mensagem personalizada (não "Campo é obrigatório.")', () => {
    const result = createCampaignFromCsvSchema.safeParse(csvBase({ windowStartHour: '8', windowEndHour: '' }));
    expect(result.success).toBe(false);
    if (!result.success) {
      const end = result.error.issues.find((i) => i.path.join('.') === 'windowEndHour');
      expect(end).toBeDefined();
      expect(friendlyIssueMessage(friendlyArg(end as ZodIssue))).toBe('Informe início e fim da janela comercial (ou deixe sem limite).');
      expect(friendlyIssueMessage(friendlyArg(result.error.issues[0]!))).not.toBe('Campo é obrigatório.');
    }
  });

  it('hora inválida é rejeitada nomeando o campo', () => {
    const result = createCampaignFromCsvSchema.safeParse(csvBase({ windowStartHour: 'abc' }));
    expect(result.success).toBe(false);
    if (!result.success) {
      const start = result.error.issues.find((i) => i.path.join('.') === 'windowStartHour');
      expect(friendlyIssueMessage(start as never)).toContain('Hora de início da janela');
    }
  });

  it('rejeita mês inválido mesmo após normalização', () => {
    const result = createCampaignFromCsvSchema.safeParse(csvBase({ startsAt: '2026-13-21T09:00:00' }));
    expect(result.success).toBe(false);
  });
});

describe('createCampaignFromContactsSchema', () => {
  it('aceita horas como strings e datetime-local', () => {
    const result = createCampaignFromContactsSchema.safeParse(
      contactsBase({ windowStartHour: '8', windowEndHour: '18', startsAt: '2026-12-21T09:00' })
    );
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.windowStartHour).toBe(8);
      expect(result.data.windowEndHour).toBe(18);
      expect(result.data.startsAt).toBe('2026-12-21T09:00:00Z');
    }
  });
});

describe('updateCampaignSchema', () => {
  it('aceita horas como strings e datetime-local', () => {
    const result = updateCampaignSchema.safeParse({
      windowStartHour: '8',
      windowEndHour: '18',
      startsAt: '2026-12-21T09:00:00',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.windowStartHour).toBe(8);
      expect(result.data.windowEndHour).toBe(18);
      expect(result.data.startsAt).toBe('2026-12-21T09:00:00Z');
    }
  });
});

describe('friendlyIssueMessage labels', () => {
  it('nomeia campos de campanha em vez de "Campo"', () => {
    const cases: Array<[FriendlyIssue, string]> = [
      [{ path: ['windowStartHour'], code: 'invalid_type', message: '' }, 'Hora de início da janela é obrigatório.'],
      [{ path: ['windowEndHour'], code: 'invalid_type', message: '' }, 'Hora de fim da janela é obrigatório.'],
      [{ path: ['startsAt'], code: 'invalid_type', message: '' }, 'Início agendado é obrigatório.'],
      [{ path: ['messageVariants'], code: 'custom', message: 'Escreva ao menos uma variante.' }, 'Mensagem inválido.'],
      [{ path: ['aiAgentId'], code: 'custom', message: 'Escolha o agente de IA.' }, 'Agente de IA inválido.'],
      [{ path: ['replyAiAgentId'], code: 'invalid_type', message: '' }, 'Agente de IA (respostas) é obrigatório.'],
      [{ path: ['aiBriefing'], code: 'custom', message: 'Descreva o objetivo da mensagem.' }, 'Objetivo da mensagem inválido.'],
      [{ path: ['sendMode'], code: 'invalid_type', message: '' }, 'Modo de mensagem é obrigatório.'],
      [{ path: ['reviewMode'], code: 'invalid_type', message: '' }, 'Revisão é obrigatório.'],
      [{ path: ['connectionId'], code: 'invalid_type', message: '' }, 'Conexão é obrigatório.'],
      [{ path: ['timezone'], code: 'too_small', message: '', minimum: 1 }, 'Fuso horário: informe ao menos 1 caractere(s).'],
      [{ path: ['phoneColumn'], code: 'invalid_type', message: '' }, 'Coluna de telefone é obrigatório.'],
      [{ path: ['dailyLimit'], code: 'too_small', message: '', minimum: 1 }, 'Limite diário: informe ao menos 1 caractere(s).'],
      [{ path: ['sourceType'], code: 'invalid_type', message: '' }, 'Origem é obrigatório.'],
    ];
    for (const [issue, expected] of cases) {
      expect(friendlyIssueMessage(issue)).toBe(expected);
    }
  });
});
