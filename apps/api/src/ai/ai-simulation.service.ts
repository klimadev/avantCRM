import { BadGatewayException, BadRequestException, Injectable } from '@nestjs/common';
import type { AiSimulationInput, AiSimulationResultDto, UserDto } from '@avantcrm/contracts';
import { requirePermission } from '../common/authorization.js';
import { AiAgentsService } from './ai-agents.service.js';
import { AiRunnerService } from './ai-runner.service.js';

const UNAVAILABLE = 'IA indisponível no momento. Verifique a configuração do provedor no servidor e tente de novo.';

/**
 * Teste da IA de atendimento no inbox: o operador faz papel de cliente numa
 * conversa de teste (conexão sintética `ai-test`) e a IA responde no chat,
 * sem enviar nada ao WhatsApp real. As tools executam de verdade sobre o
 * contato de teste (origem 'Teste'): ele aparece em Contatos, nos Negócios
 * e a conversa teste na lista do inbox. Quem tem ia.manage pode testar
 * agente do tenant; ia.use só testa os próprios agentes (mesma regra de
 * visibilidade da tela de conversa).
 */
@Injectable()
export class AiSimulationService {
  constructor(
    private readonly agents: AiAgentsService,
    private readonly runner: AiRunnerService,
  ) {}

  async simulate(actor: UserDto, input: AiSimulationInput): Promise<AiSimulationResultDto> {
    requirePermission(actor, 'ia.use');
    const agent = this.agents.getEnabledAgent(input.agentId, actor.tenantId);
    const canManage = actor.role.permissions.includes('ia.manage');
    if (!agent || (agent.ownerId !== actor.id && !canManage)) {
      throw new BadRequestException({ statusCode: 400, message: 'Agente de IA inválido para este usuário' });
    }
    const owner = this.agents.userDtoById(agent.ownerId);
    let outcome: Awaited<ReturnType<AiRunnerService['simulate']>>;
    try {
      outcome = await this.runner.simulate({ agent, owner, messages: input.messages, testContactId: input.testContactId ?? null });
    } catch {
      throw new BadGatewayException({ statusCode: 502, message: UNAVAILABLE });
    }
    if (!outcome) throw new BadGatewayException({ statusCode: 502, message: UNAVAILABLE });
    return {
      agentId: agent.id,
      agentName: agent.name,
      replies: outcome.replies,
      actions: outcome.actions,
      handoffReason: outcome.handoffReason,
      testContact: outcome.testContact,
      inspector: outcome.inspector,
    };
  }
}
