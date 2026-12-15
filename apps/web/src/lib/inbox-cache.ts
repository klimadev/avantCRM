import type { InboxMessageDto } from '@avantcrm/contracts';

/**
 * Cache local do inbox (IndexedDB): últimas mensagens por conversa + mídia
 * baixada no dispositivo. Abrir uma conversa pinta do cache na hora e
 * sincroniza por cima pela API — mesmo truque do WhatsApp Web.
 * Tudo best-effort: sem IndexedDB (privado/indisponível) a página segue igual.
 */
const DB_NAME = 'avantcrm-inbox';
const DB_VERSION = 1;
const MSGS_STORE = 'messages';
const MEDIA_STORE = 'media';
const MAX_MSGS_PER_CHAT = 150;
const MAX_MEDIA_CACHE = 120;

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null);
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(MSGS_STORE)) db.createObjectStore(MSGS_STORE);
        if (!db.objectStoreNames.contains(MEDIA_STORE)) db.createObjectStore(MEDIA_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function tx<T>(store: string, mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  return openDb().then(
    (db) =>
      new Promise<T | undefined>((resolve) => {
        if (!db) return resolve(undefined);
        try {
          const t = db.transaction(store, mode);
          const out = run(t.objectStore(store));
          if (out && 'result' in out) {
            out.onsuccess = () => resolve(out.result as T);
            out.onerror = () => resolve(undefined);
          }
          t.oncomplete = () => {
            if (!(out && 'result' in out)) resolve(undefined);
          };
          t.onerror = () => resolve(undefined);
        } catch {
          resolve(undefined);
        }
      }),
  );
}

export async function getCachedMessages(chatKey: string): Promise<InboxMessageDto[] | null> {
  const value = await tx<InboxMessageDto[]>(MSGS_STORE, 'readonly', (s) => s.get(chatKey));
  return Array.isArray(value) && value.length > 0 ? value : null;
}

export function putCachedMessages(chatKey: string, messages: InboxMessageDto[]): void {
  // Só mensagens do servidor: otimistas (pending/failed/temp-*) não viram cache.
  const server = messages
    .filter((m) => !m.id.startsWith('temp-') && m.status !== 'pending' && m.status !== 'failed')
    .sort((a, b) => a.timestamp - b.timestamp)
    .slice(-MAX_MSGS_PER_CHAT);
  if (server.length === 0) return;
  void tx(MSGS_STORE, 'readwrite', (s) => s.put(server, chatKey));
}

export async function getCachedMedia(url: string): Promise<Blob | null> {
  const value = await tx<Blob>(MEDIA_STORE, 'readonly', (s) => s.get(url));
  return value instanceof Blob ? value : null;
}

const mediaOrder: string[] = [];

export function putCachedMedia(url: string, blob: Blob): void {
  if (!url || blob.size === 0) return;
  void tx(MEDIA_STORE, 'readwrite', (s) => s.put(blob, url)).then(async () => {
    const i = mediaOrder.indexOf(url);
    if (i >= 0) mediaOrder.splice(i, 1);
    mediaOrder.push(url);
    while (mediaOrder.length > MAX_MEDIA_CACHE) {
      const oldest = mediaOrder.shift();
      if (oldest) await tx(MEDIA_STORE, 'readwrite', (s) => s.delete(oldest));
    }
  });
}

/** Baixa a mídia uma vez, guarda no dispositivo e devolve um blob: URL local. */
export async function fetchMediaCached(url: string): Promise<string> {
  const cached = await getCachedMedia(url).catch(() => null);
  if (cached) {
    const hit = mediaOrder.indexOf(url);
    if (hit >= 0) {
      mediaOrder.splice(hit, 1);
      mediaOrder.push(url);
    }
    return URL.createObjectURL(cached);
  }
  const res = await fetch(url, { credentials: 'include' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const blob = await res.blob();
  putCachedMedia(url, blob);
  return URL.createObjectURL(blob);
}
