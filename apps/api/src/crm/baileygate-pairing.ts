import { createHash } from 'node:crypto';
import type { PairingCodeDto, PairingQrDto, PairingStatus, PairingStatusDto } from '@avantcrm/contracts';

/**
 * Adaptador único do pareamento Baileygate (contrato real verificado no gate
 * local /var/www/baileygate, dist/http/app.js, e por probe HTTP em 2026-12-13):
 *
 *   GET  /v1/instances/:instance            -> { instance, status: disconnected|connecting|connected,
 *                                                createdAt, userId, qr? }  (qr = string bruta pendente)
 *   GET  /v1/instances/:instance/qr?format=svg&timeout=<ms>
 *                                           -> corpo SVG/PNG/texto; 409 quando já conectado
 *                                              ou quando nenhum QR chega no timeout;
 *                                              404 instância desconhecida/de outro dono
 *   POST /v1/instances/:instance/pairing-code { phone } -> { code }
 *                                              (phone: dígitos com DDI, sem +, espaços ou pontuação)
 *   POST /v1/instances { instance }           -> 201 connecting (provisiona a instância;
 *                                              409 quando o nome já existe no gate — nomes
 *                                              são globais). Sem este POST, GET/QR de uma
 *                                              instância nova respondem 404 para sempre.
 *
 * Divergências/ausências do gate que este adaptador absorve (a UI nunca vê):
 * - O gate NÃO informa validade do QR. O WhatsApp gira o QR a cada ~20s (o frame
 *   SSE `session.qr` do gate diz isso). Este adaptador expõe `version` (hash do
 *   QR bruto) + `rotatedAt` (1ª observação backend desta versão): a UI troca o
 *   QR exibido quando a versão muda e usa rotatedAt como teto de frescor —
 *   nunca um countdown fixo de 60s dessincronizado da rotação real.
 * - SSE do gate (GET /v1/instances/:instance/events) NÃO é usado server-side:
 *   o frame `session.qr` não é filtrado por instância no servidor do gate
 *   (qualquer cliente receberia QR de outra instância) e streams longas por
 *   conexão pesam num host sem RAM. Polling com dedupe (ver CampaignsService)
 *   + troca por `version` entrega a mesma latência (~poll) sem stream aberto.
 * - Erros transitórios (409 sem QR, 5xx, timeout/rede) saem com
 *   `retryable: true` para a UI tentar de novo com backoff; credencial/escopo/
 *   instância continuam erro imediato legível.
 * - O gate NÃO devolve o telefone da instância conectada em nenhum destes
 *   endpoints (só `status`/`lastConnectedAt`). `phone` fica null aqui; o
 *   número exibido na lista continua vindo do sync existente
 *   (CampaignsService.syncPhone). Quando o gate passar a informar, basta ler
 *   `phone|number|...` em normalizeInstance() (mesmo padrão do syncPhone).
 * - "pairing" (código solicitado, aguardando digitação) não tem estado próprio
 *   no gate: é derivado localmente quando um código foi emitido nesta sessão
 *   de pareamento (flag no serviço). O polling leve continua sendo o de status.
 *
 * A api key vive só no servidor: sai do cofre da conexão (apiKeyEncrypted) ou,
 * para conexões antigas, do env BAILEYGATE_DEFAULT_API_KEY — nunca do cliente.
 * Erros viram Pairing*Dto com `message` pt-BR pronta para exibição + próximo
 * passo; nenhum payload/stack do fornecedor atravessa esta fronteira.
 */

/* Teto de frescor por versão observada: o WhatsApp gira o QR a cada ~20s, mas
   a rotação real varia; 25s dá folga sem mentir um countdown de 60s. A troca
   real vem de `version` mudando no próximo pedido — este teto só evita exibir
   QR visivelmente velho como se fosse fresco. */
const QR_FRESH_MS = 25_000;
/* 20s: o socket do gate pode levar alguns segundos para abrir e emitir o
   primeiro QR (revive a sessão e espera). 8s era curto para cold-open real
   (probe HTTP 2026-12-13: 409 em 5s/8s, QR emitido em seguida). O teto do
   gate é 30s; 20s deixa margem sobre a abertura sem segurar a UI. */
const QR_WAIT_MS = 20_000;

/** Hash curto e estável do QR bruto — identidade da versão exibida, sem vazar o payload. */
export function qrVersion(rawQr: string): string {
  return createHash('sha256').update(rawQr.trim()).digest('hex').slice(0, 16);
}

export interface GateInstance {
  status?: unknown;
  qr?: unknown;
  phone?: unknown;
  number?: unknown;
  phoneNumber?: unknown;
}

export type GateResult<T> =
  | { ok: true; value: T }
  | { ok: false; httpStatus: number; upstream?: string };

/** Transporte mínimo do gate — injetável nos testes (fakes nomeados dos endpoints). */
export interface BaileygateTransport {
  getInstance(instance: string): Promise<GateResult<GateInstance>>;
  /** Provisiona a instância no gate (POST /v1/instances): 201 criada, 409 nome em uso. */
  createInstance(instance: string): Promise<GateResult<GateInstance>>;
  /** SVG já renderizado pelo gate (format=svg). */
  getQrSvg(instance: string, timeoutMs: number): Promise<GateResult<string>>;
  requestPairingCode(instance: string, phoneDigits: string): Promise<GateResult<{ code?: unknown }>>;
}

function asPhone(value: unknown): string | null {
  if (typeof value === 'string' && value.trim()) return value.replace(/\D/g, '') || null;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return null;
}

/** Normaliza a resposta de GET /v1/instances/:instance para o contrato interno. */
export function normalizeInstance(data: GateInstance): { status: PairingStatus; qrRaw: string | null; phone: string | null } {
  const phone = asPhone(data.phone) ?? asPhone(data.number) ?? asPhone(data.phoneNumber);
  if (data.status === 'connected') return { status: 'connected', qrRaw: null, phone };
  const qrRaw = typeof data.qr === 'string' && data.qr.trim() ? data.qr : null;
  if (qrRaw) return { status: 'qr', qrRaw, phone };
  if (data.status === 'connecting') return { status: 'qr', qrRaw: null, phone };
  return { status: 'disconnected', qrRaw: null, phone };
}

const MSG = {
  noKey: 'Esta conexão ainda não tem credencial configurada. Edite a conexão ou peça ao responsável do time para configurá-la.',
  notFound: 'Não foi possível preparar esta conexão no WhatsApp agora. Tente de novo em alguns segundos.',
  nameTaken: 'Este nome de instância já está em uso no WhatsApp. Troque o nome da conexão em Conexões e tente parear de novo.',
  creating: 'Preparando sua conexão no WhatsApp. Toque em "Gerar novo QR" em alguns segundos.',
  invalidKey: 'A credencial desta conexão foi recusada. Verifique a conexão em Conexões e tente de novo.',
  unavailable: 'O WhatsApp não respondeu agora. Aguarde alguns segundos e tente de novo.',
  noQrYet: 'O QR ainda não ficou pronto. Toque em "Gerar novo QR" para tentar de novo.',
  alreadyConnected: 'Este número já está conectado.',
  badPhone: 'Confira o número e tente de novo: use DDD e DDI, ex.: 55 11 99999-9999.',
  generic: 'Não foi possível concluir o pareamento agora. Tente de novo.',
} as const;

function unavailableQr(message: string, retryable = false): PairingQrDto {
  return { status: 'error', message, expiresAt: null, phone: null, retryable };
}

function qrReady(qrSvg: string, rawQr: string | null, phone: string | null, now: Date): PairingQrDto {
  return {
    status: 'qr',
    qrSvg,
    version: rawQr ? qrVersion(rawQr) : null,
    rotatedAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + QR_FRESH_MS).toISOString(),
    phone,
  };
}

/**
 * Provisiona a instância quando o gate ainda não a conhece (404 no GET):
 * POST /v1/instances a cria já conectando. 409 = nome global em uso por outro
 * dono/tenant → erro imediato legível (nunca sequestra a instância alheia).
 * Retorna o resultado do GET pós-criação, ou null quando o erro já foi mapeado
 * no DTO `failure`.
 */
async function ensureInstance(
  transport: BaileygateTransport,
  instance: string,
): Promise<{ info: GateResult<GateInstance>; failure?: null } | { info: null; failure: PairingQrDto }> {
  let created: GateResult<GateInstance>;
  try {
    created = await transport.createInstance(instance);
  } catch {
    return { info: null, failure: unavailableQr(MSG.unavailable, true) };
  }
  if (!created.ok) {
    if (created.httpStatus === 409) return { info: null, failure: unavailableQr(MSG.nameTaken) };
    if (created.httpStatus === 401 || created.httpStatus === 403) return { info: null, failure: unavailableQr(MSG.invalidKey) };
    return { info: null, failure: unavailableQr(MSG.unavailable, true) };
  }
  try {
    return { info: await transport.getInstance(instance) };
  } catch {
    return { info: null, failure: unavailableQr(MSG.unavailable, true) };
  }
}

/**
 * Pede o QR atual da instância. Se o gate ainda não tiver um QR emitido,
 * pede `format=svg` (que aguarda até `timeoutMs` e revive a sessão) e só
 * então normaliza. Instância desconhecida (404) é provisionada aqui mesmo —
 * sem o POST /v1/instances ela nunca passaria a existir no gate.
 */
export async function fetchPairingQr(
  transport: BaileygateTransport,
  instance: string,
  opts: { hasKey: boolean; codeIssued: boolean; now?: Date },
): Promise<PairingQrDto> {
  if (!opts.hasKey) return unavailableQr(MSG.noKey);
  const now = opts.now ?? new Date();

  let info: GateResult<GateInstance>;
  try {
    info = await transport.getInstance(instance);
  } catch {
    return unavailableQr(MSG.unavailable, true);
  }
  if (!info.ok && info.httpStatus === 404) {
    const ensured = await ensureInstance(transport, instance);
    if (ensured.failure) return ensured.failure;
    info = ensured.info;
  }
  if (!info.ok) return qrFromGateError(info);
  const base = normalizeInstance(info.value);
  if (base.status === 'connected') return { status: 'connected', phone: base.phone, expiresAt: null };
  if (opts.codeIssued && !base.qrRaw) return { status: 'pairing', phone: base.phone, expiresAt: null };

  if (base.qrRaw) {
    // Já há QR pendente: renderiza via endpoint de QR mesmo assim (é ele que
    // devolve o SVG); se ele disser que acabou, cai para o estado desconectado.
    const svg = await readSvg(transport, instance);
    if (svg.ok) return qrReady(svg.value, base.qrRaw, base.phone, now);
    if (svg.httpStatus === 409) return { status: 'disconnected', message: MSG.noQrYet, retryable: true, phone: base.phone, expiresAt: null };
    return qrFromGateError(svg);
  }

  const svg = await readSvg(transport, instance, QR_WAIT_MS);
  if (svg.ok) return qrReady(svg.value, base.qrRaw, base.phone, now);
  if (svg.httpStatus === 409) {
    // Sem QR no timeout: pode ter conectado no meio — confirma antes de desistir.
    const again = await transport.getInstance(instance).catch(() => null);
    if (again?.ok && normalizeInstance(again.value).status === 'connected') {
      return { status: 'connected', phone: normalizeInstance(again.value).phone, expiresAt: null };
    }
    return { status: 'disconnected', message: MSG.noQrYet, retryable: true, expiresAt: null, phone: base.phone };
  }
  return qrFromGateError(svg);
}

async function readSvg(
  transport: BaileygateTransport,
  instance: string,
  timeoutMs = QR_WAIT_MS,
): Promise<GateResult<string>> {
  try {
    const res = await transport.getQrSvg(instance, timeoutMs);
    if (res.ok && !res.value.trim()) return { ok: false, httpStatus: 409 };
    return res;
  } catch {
    return { ok: false, httpStatus: 502 };
  }
}

function qrFromGateError(res: { httpStatus: number }): PairingQrDto {
  if (res.httpStatus === 404) return unavailableQr(MSG.notFound, true);
  if (res.httpStatus === 401 || res.httpStatus === 403) return unavailableQr(MSG.invalidKey);
  if (res.httpStatus === 409) return { status: 'disconnected', message: MSG.noQrYet, retryable: true, expiresAt: null, phone: null };
  return unavailableQr(MSG.unavailable, true);
}

/**
 * Provisiona a instância no pareamento por código: sem ela o gate responde 404
 * e nenhum código jamais seria emitido. Nome em uso (409) vira o erro legível
 * de sempre; o restante segue para o pedido do código.
 */
async function ensureForCode(
  transport: BaileygateTransport,
  instance: string,
): Promise<PairingQrDto | null> {
  let created: GateResult<GateInstance>;
  try {
    created = await transport.createInstance(instance);
  } catch {
    return unavailableQr(MSG.unavailable, true);
  }
  if (created.ok) return null;
  if (created.httpStatus === 409) return unavailableQr(MSG.nameTaken);
  if (created.httpStatus === 401 || created.httpStatus === 403) return unavailableQr(MSG.invalidKey);
  return unavailableQr(MSG.unavailable, true);
}

/** Polling leve: só o status da instância (sem pedir QR), + telefone quando houver. */
export async function fetchPairingStatus(
  transport: BaileygateTransport,
  instance: string,
  opts: { hasKey: boolean; codeIssued: boolean },
): Promise<PairingStatusDto> {
  if (!opts.hasKey) return { status: 'error', message: MSG.noKey, phone: null };
  let info: GateResult<GateInstance>;
  try {
    info = await transport.getInstance(instance);
  } catch {
    return { status: 'error', message: MSG.unavailable, retryable: true, phone: null };
  }
  if (!info.ok && info.httpStatus === 404) {
    // Polling não provisiona: quem pediu o QR já preparou (ou falhou com a
    // mensagem certa). Aqui só dizemos "preparando" — retryable, sem 404 cru.
    return { status: 'error', message: MSG.creating, retryable: true, phone: null };
  }
  if (!info.ok) {
    if (info.httpStatus === 404) return { status: 'error', message: MSG.notFound, phone: null };
    if (info.httpStatus === 401 || info.httpStatus === 403) return { status: 'error', message: MSG.invalidKey, phone: null };
    return { status: 'error', message: MSG.unavailable, retryable: true, phone: null };
  }
  const n = normalizeInstance(info.value);
  if (n.status === 'qr' && !n.qrRaw && opts.codeIssued) return { status: 'pairing', phone: n.phone };
  return { status: n.status, phone: n.phone };
}

/** Emite um código de pareamento para `phoneInput` (qualquer formato BR). */
export async function fetchPairingCode(
  transport: BaileygateTransport,
  instance: string,
  phoneInput: string,
  opts: { hasKey: boolean; now?: Date },
): Promise<PairingCodeDto> {
  if (!opts.hasKey) return { status: 'error', message: MSG.noKey };
  const digits = phoneInput.replace(/\D/g, '');
  const withDdi = digits.length === 10 || digits.length === 11 ? `55${digits}` : digits;
  if (withDdi.length < 12 || withDdi.length > 15) return { status: 'error', message: MSG.badPhone };
  let res: GateResult<{ code?: unknown }>;
  try {
    res = await transport.requestPairingCode(instance, withDdi);
  } catch {
    return { status: 'error', message: MSG.unavailable };
  }
  if (!res.ok && res.httpStatus === 404) {
    const failure = await ensureForCode(transport, instance);
    if (failure) return { status: 'error', message: failure.message ?? MSG.unavailable, ...(failure.retryable === true ? { retryable: true } : {}) };
    return { status: 'error', message: MSG.creating, retryable: true };
  }
  if (!res.ok) {
    if (res.httpStatus === 404) return { status: 'error', message: MSG.notFound };
    if (res.httpStatus === 401 || res.httpStatus === 403) return { status: 'error', message: MSG.invalidKey };
    if (res.httpStatus === 400) return { status: 'error', message: MSG.badPhone };
    if (res.httpStatus === 409) return { status: 'error', message: MSG.alreadyConnected };
    return { status: 'error', message: MSG.unavailable };
  }
  const code = typeof res.value.code === 'string' ? res.value.code.trim() : '';
  if (!code) return { status: 'error', message: MSG.generic };
  return { status: 'pairing', code, phone: withDdi };
}

/** Agrupa o código para leitura/cópia: "ABCD1234" -> "ABCD-1234" (só alfanumérico, sem duplicar hífen existente). */
export function formatPairingCode(code: string): string {
  const clean = code.replace(/[^A-Z0-9]/gi, '').toUpperCase();
  if (clean.length === 8) return `${clean.slice(0, 4)}-${clean.slice(4)}`;
  return code.trim().toUpperCase();
}
