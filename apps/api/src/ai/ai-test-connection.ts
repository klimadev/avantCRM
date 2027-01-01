import { createHash } from 'node:crypto';

/**
 * Ambiente do chat de teste da IA: conexão sintética por tenant/dono, sem
 * WhatsApp real (sem apiKey — o gate nunca é chamado para ela). As tools do
 * teste agem de verdade sobre o contato de teste criado nesta conexão, o
 * que exige linhas reais para as FKs de `ai_chat_state`/`follow_ups`.
 */
export const AI_TEST_CONNECTION_INSTANCE = 'ai-test';

/** Telefone reservado do contato de teste de um agente: DDD 00 (inexistente no WhatsApp) derivado do agente. */
export function testPhoneForAgent(agentId: string): string {
  const digest = createHash('sha256').update(agentId).digest('hex');
  const suffix = String(Number.parseInt(digest.slice(0, 8), 16) % 100_000_000).padStart(8, '0');
  return `5500${suffix}`;
}

export function testChatIdForAgent(agentId: string): string {
  return `${testPhoneForAgent(agentId)}@s.whatsapp.net`;
}

export function isTestConnectionRow(row: { instance: string } | null | undefined): boolean {
  return row?.instance === AI_TEST_CONNECTION_INSTANCE;
}
