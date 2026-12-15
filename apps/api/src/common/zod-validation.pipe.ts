import { BadRequestException, type PipeTransform } from '@nestjs/common';
import type { ZodType } from 'zod';
import { friendlyIssueMessage, type ValidationIssueDto } from '@avantcrm/contracts';

/** Validação única front/back: o pipe traduz TODA issue para pt-BR por
 *  campo (`friendlyIssueMessage` de contracts) e devolve `issues[]` +
 *  `fieldErrors` — o cliente nunca vê texto do zod em inglês. */
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}

  transform(value: unknown): T {
    const result = this.schema.safeParse(value);
    if (result.success) return result.data;
    const issues: ValidationIssueDto[] = result.error.issues.map((issue) => ({
      path: issue.path.map(String).join('.'),
      message: friendlyIssueMessage(issue as never),
    }));
    const fieldErrors: Record<string, string> = {};
    for (const issue of issues) {
      const key = issue.path || '_root';
      if (!(key in fieldErrors)) fieldErrors[key] = issue.message;
    }
    throw new BadRequestException({
      statusCode: 400,
      message: issues[0]?.message ?? 'Dados inválidos. Confira os campos.',
      issues,
      fieldErrors,
    });
  }
}
