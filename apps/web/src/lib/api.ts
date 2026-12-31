import type { ApiErrorDto } from '@avantcrm/contracts';

export class ApiError extends Error {
  readonly status: number;
  readonly details: ApiErrorDto | null;
  /** Erros por campo vindos do pipe (mesma tradução do front). */
  readonly fieldErrors: Record<string, string>;

  constructor(message: string, status: number, details: ApiErrorDto | null = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
    this.fieldErrors = details?.fieldErrors ?? {};
  }
}

/** Extrai erros por campo de um erro de API (400 de validação). */
export function fieldErrorsOf(error: unknown): Record<string, string> {
  return error instanceof ApiError ? error.fieldErrors : {};
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal | undefined;
}

const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers = new Headers({ Accept: 'application/json' });
  const isMultipart = typeof FormData !== 'undefined' && options.body instanceof FormData;
  if (options.body !== undefined && !isMultipart) headers.set('Content-Type', 'application/json');

  const init: RequestInit = {
    method: options.method ?? 'GET',
    credentials: 'include',
    headers,
  };
  if (options.body !== undefined) init.body = isMultipart ? options.body as FormData : JSON.stringify(options.body);
  if (options.signal !== undefined) init.signal = options.signal;

  let response: Response;
  try {
    response = await fetch(`${basePath}${path}`, init);
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiError('Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.', 0);
  }

  if (response.status === 204) return undefined as T;

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const details = isApiError(payload) ? payload : null;
    const message = details?.message || 'Não foi possível concluir a solicitação. Tente novamente.';
    throw new ApiError(message, response.status, details);
  }
  return payload as T;
}

export function apiUrl(path: string): string {
  return `${basePath}${path}`;
}

function isApiError(value: unknown): value is ApiErrorDto {
  return typeof value === 'object' && value !== null && 'message' in value && typeof value.message === 'string';
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Ocorreu um erro inesperado. Tente novamente.';
}
export function toggleSuperAdmin(memberId: string, isSuperAdmin: boolean): Promise<unknown> {
  return apiRequest<unknown>(`/api/platform/users/${encodeURIComponent(memberId)}/super-admin`, {
    method: 'PATCH',
    body: { isSuperAdmin },
  });
}

import type { ContactWorkspaceDto } from '@avantcrm/contracts';

export async function fetchContactWorkspace(id: string): Promise<ContactWorkspaceDto> {
  return apiRequest<ContactWorkspaceDto>(`/api/contacts/${encodeURIComponent(id)}/workspace`);
}