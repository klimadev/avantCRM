import { validateWithSchema } from '@avantcrm/contracts';

/** Validação compartilhada front/back: roda o MESMO schema de contracts
 *  antes do submit e devolve campo→mensagem pt-BR. O backend repete com o
 *  pipe (mesma tradução) — divergência impossível por construção.
 *  O tipo do schema vem de contracts (zod mora lá; o web não depende de zod). */
export function validateForm<T>(schema: Parameters<typeof validateWithSchema<T>>[0], value: unknown): { data?: T; fieldErrors: Record<string, string>; message: string | null } {
  const result = validateWithSchema(schema, value);
  if ('data' in result) return { data: result.data, fieldErrors: {}, message: null };
  return { fieldErrors: result.fieldErrors, message: result.message };
}

/** Linha de erro por campo (`.field-error` de styles.css). */
export function FieldError({ errors, field }: { errors: Record<string, string>; field: string }) {
  const message = errors[field];
  if (!message) return null;
  return <span className="field-error" role="alert">{message}</span>;
}
