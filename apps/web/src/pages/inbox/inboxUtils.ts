import { useEffect, useState, type CSSProperties } from 'react';
import { apiUrl } from '../../lib/api';
import { fetchMediaCached } from '../../lib/inbox-cache';
import type { ComposerQuotedReply } from '../../components/InboxComposer';

/**
 * Helpers puros do inbox (extraídos do InboxPage na rodada 5): URLs de mídia,
 * avatares, rascunho/outbox em sessionStorage. Sem estado de página aqui —
 * quem chama decide quando ler/escrever.
 */

export const CHAT_LIMIT = 25;
export const MSG_LIMIT = 50;
export const THREAD_RENDER_CAP = 300;
export const SCROLL_TOP_LOAD_PX = 120;
export const SEARCH_DEBOUNCE_MS = 300;
export const CHATS_POLL_MS = 5000;
export const MESSAGES_POLL_MS = 4000;
export const SCROLL_NEAR_BOTTOM_PX = 100;
export const CONNECTIONS_KEY = 'avantcrm.inbox.connectionId';

// Resolve o campo media.path do Baileygate para uma URL tocável pelo navegador.
// Aceita URLs absolutas, caminhos que já apontam para a API (/api/...) e chaves
// brutas do Baileygate (ex: "instancia/arquivo.ogg" ou "/v1/media/<key>"),
// que são proxied por /api/inbox/connections/:id/media.
export function mediaUrl(connectionId: string | undefined, path?: string): string {
  if (!path) return '';
  if (/^(https?:\/\/|data:|blob:)/.test(path)) return path;
  const cleaned = path.replace(/^\/+/, '');
  if (cleaned.startsWith('api/')) return apiUrl(`/${cleaned}`);
  const key = cleaned.replace(/^v1\/media\//, '');
  if (!connectionId) return '#';
  return apiUrl(`/api/inbox/connections/${encodeURIComponent(connectionId)}/media?path=${encodeURIComponent(key)}`);
}

export function initials(name: string): string {
  return name
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export function avatarHue(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return Math.abs(hash) % 360;
}

export function dayLabel(ts: number): string {
  const d = new Date(ts);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Hoje';
  if (d.toDateString() === yesterday.toDateString()) return 'Ontem';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function mediaLabel(kind?: string): string {
  const labels: Record<string, string> = { image: 'Imagem', video: 'Vídeo', audio: 'Áudio', sticker: 'Figurinha', document: 'Documento' };
  return labels[kind ?? 'document'] ?? 'Documento';
}

/** Mídia local (cache do dispositivo): baixa uma vez, guarda no IndexedDB e
 *  troca a URL da rede por blob: — recarregar a conversa não rebaixa do servidor. */
export function useCachedMediaUrl(src: string): string {
  const [url, setUrl] = useState(src);
  useEffect(() => {
    if (!src || src.startsWith('blob:') || src.startsWith('data:')) {
      setUrl(src);
      return;
    }
    let cancelled = false;
    let objectUrl: string | null = null;
    void fetchMediaCached(src)
      .then((local) => {
        if (cancelled) {
          URL.revokeObjectURL(local);
          return;
        }
        objectUrl = local;
        setUrl(local);
      })
      .catch(() => {
        if (!cancelled) setUrl(src);
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src]);
  return url;
}

// INBOX-066/182: estilos de avatar/bubble hoisted em cache por nome+anel —
// objeto estável por cor, sem boxShadow inline novo por render.
const avatarStyleCache = new Map<string, CSSProperties>();
export function avatarStyleFor(name: string, ringColor?: string): CSSProperties {
  const key = `${name}|${ringColor ?? ''}`;
  const cached = avatarStyleCache.get(key);
  if (cached) return cached;
  const style: CSSProperties = {
    backgroundColor: `hsl(${avatarHue(name)}, 65%, 60%)`,
    ...(ringColor ? ({ '--avatar-ring': ringColor } as CSSProperties) : {}),
  };
  avatarStyleCache.set(key, style);
  return style;
}

// INBOX-187: rascunho por conversa em sessionStorage (texto + citação).
// Arquivos não persistem (File não é serializável): anexos ficam em memória por conversa.
const DRAFT_PREFIX = 'avantcrm.inbox.draft.';
export const OUTBOX_PREFIX = 'avantcrm.inbox.outbox.';
export const POLL_MAX_MS = 30000;

export interface StoredDraft {
  text: string;
  quoted: ComposerQuotedReply | null;
  attachmentNames?: string[];
}

export function readStoredDraft(cacheKey: string): StoredDraft | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_PREFIX + cacheKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredDraft;
    return typeof parsed?.text === 'string' ? parsed : null;
  } catch {
    return null;
  }
}

export function writeStoredDraft(cacheKey: string, value: StoredDraft): void {
  try {
    if (!value.text && !value.quoted && !(value.attachmentNames && value.attachmentNames.length > 0)) {
      sessionStorage.removeItem(DRAFT_PREFIX + cacheKey);
      return;
    }
    sessionStorage.setItem(DRAFT_PREFIX + cacheKey, JSON.stringify(value));
  } catch {
    // sessionStorage indisponível (modo privado): rascunho fica só em memória
  }
}

// INBOX-207: metadados do outbox por conversa (sem bytes do arquivo).
export interface StoredOutboxItem {
  tempId: string;
  text: string;
  kind: 'text' | 'media';
  fileName?: string;
  quotedReply: ComposerQuotedReply | null;
  timestamp: number;
  chatId: string;
  connectionId: string;
  chatName: string;
}

export function readStoredOutbox(chatId: string): StoredOutboxItem[] {
  try {
    const raw = sessionStorage.getItem(OUTBOX_PREFIX + chatId);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as StoredOutboxItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export interface OutboxItem {
  tempId: string;
  text: string;
  attachments: File[];
  quotedReply: ComposerQuotedReply | null;
  chatId?: string;
  connectionId?: string;
  chatName?: string;
}
