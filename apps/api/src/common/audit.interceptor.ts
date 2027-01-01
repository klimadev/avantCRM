import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor } from '@nestjs/common';
import { type Observable, tap } from 'rxjs';
import type { AuthenticatedRequest } from '../auth/current-user.js';
import { AuditService } from './audit.service.js';

const mutationActions: Record<string, string> = {
  'BaseController.createCompany': 'COMPANY_CREATED',
  'BaseController.createProduct': 'PRODUCT_CREATED',
  'BaseController.updateProduct': 'PRODUCT_UPDATED',
  'ChecklistCatalogController.create': 'CHECKLIST_CATALOG_KEY_CREATED',
  'ContactsController.create': 'CONTACT_CREATED',
  'DealsController.create': 'DEAL_CREATED',
  'DealsController.move': 'DEAL_STAGE_CHANGED',
  'DealsController.updateChecklist': 'DEAL_CHECKLIST_UPDATED',
  'DealsController.addNote': 'DEAL_NOTE_ADDED',
  'DealsController.addProduct': 'DEAL_PRODUCT_ADDED',
  'DealsController.outcome': 'DEAL_OUTCOME_RECORDED',
  'EquipeController.createTeam': 'TEAM_CREATED',
  'EquipeController.updateMember': 'TEAM_MEMBER_UPDATED',
  'EquipeController.createRole': 'TEAM_ROLE_CREATED',
  'EquipeController.updateRole': 'TEAM_ROLE_UPDATED',
  'EquipeController.createInvite': 'TEAM_INVITE_CREATED',
  'EquipeController.deleteInvite': 'TEAM_INVITE_DELETED',
  'FinanceController.create': 'FINANCE_ENTRY_CREATED',
  'FinanceController.action': 'FINANCE_ENTRY_UPDATED',
  'FunnelsController.create': 'FUNNEL_CREATED',
  'FunnelsController.update': 'FUNNEL_UPDATED',
  'FunnelsController.createStage': 'STAGE_CREATED',
  'PlatformController.createInvite': 'PLATFORM_INVITE_CREATED',
  'StagesController.update': 'STAGE_UPDATED',
  'TasksController.create': 'TASK_CREATED',
  'TasksController.update': 'TASK_UPDATED',
  'TasksController.remove': 'TASK_DELETED',
  'TasksController.timer': 'TASK_TIMER_UPDATED',
  'TasksController.updateSubtask': 'TASK_SUBTASK_UPDATED',
  'TasksController.addSubtask': 'TASK_SUBTASK_CREATED',
};

function toSnakeUpper(value: string): string {
  return value
    .replace(/Controller$/, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toUpperCase();
}

function deriveAction(controllerName: string, handlerName: string): string | null {
  const controller = toSnakeUpper(controllerName);
  const handler = toSnakeUpper(handlerName);
  if (!controller || !handler) return null;
  return `${controller}_${handler}`;
}

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(private readonly audit: AuditService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!['POST', 'PATCH', 'PUT', 'DELETE'].includes(request.method)) {
      return next.handle();
    }
    const key = `${context.getClass().name}.${context.getHandler().name}`;
    // Mutações sem entrada explícita também são auditadas: action derivada
    // deterministicamente do controller+método (ex.: CAMPAIGNS_CREATE_CAMPAIGN).
    const action = mutationActions[key] ?? deriveAction(context.getClass().name, context.getHandler().name);
    if (!action) {
      return next.handle();
    }

    return next.handle().pipe(tap(() => {
      const actor = request.user;
      if (!actor) return;
      const impersonation = actor.impersonatedTenantId
        ? ` Identidade original: ${actor.name} (${actor.id}), tenant ${actor.homeTenantId}; impersonação do tenant ${actor.impersonatedTenantId}.`
        : '';
      this.audit.record({
        tenantId: actor.tenantId,
        actorId: actor.id,
        actorName: actor.name,
        action,
        detail: `Operação ${action} concluída com sucesso.${impersonation}`,
      });
    }));
  }
}
