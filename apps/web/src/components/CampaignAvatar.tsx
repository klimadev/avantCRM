import { useState, useEffect, useCallback } from 'react';

function initialsOf(name: string): string {
  const clean = name.trim().replace(/^@/, '');
  if (!clean) return '?';
  if (/^[+\d(]/.test(clean)) {
    const digits = clean.replace(/\D/g, '');
    return digits.length >= 2 ? digits.slice(-2) : '?';
  }
  return clean
    .split(/\s+/)
    .map((word) => word[0] ?? '')
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

function hueOf(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return Math.abs(hash) % 360;
}

export type CampaignAvatarSize = 'sm' | 'md' | 'lg';

export interface CampaignAvatarProps {
  name: string;
  avatarUrl?: string | undefined;
  connectionId?: string;
  jid?: string;
  phone?: string;
  size?: CampaignAvatarSize;
  className?: string;
}

type CacheStatus = 'pending' | 'loaded' | 'failed';

interface CacheEntry {
  status: CacheStatus;
  promise: Promise<void> | undefined;
}

/** Cache compartilhado de fotos de avatar de campanha, indexado por avatarUrl ou
 *  por connectionId+jid/phone quando não há URL direta. Evita re-buscar a mesma
 *  foto em múltiplas instâncias do componente. */
export const avatarCache = new Map<string, CacheEntry>();

function computeCacheKey(props: {
  avatarUrl: string | undefined;
  connectionId: string | undefined;
  jid: string | undefined;
  phone: string | undefined;
}): string | undefined {

  if (props.avatarUrl) return props.avatarUrl;
  if (props.connectionId && (props.jid || props.phone)) {
    return `${props.connectionId}|${props.jid ?? props.phone}`;
  }
  return undefined;
}

/** Acompanha o estado de carregamento de uma foto no cache compartilhado. */
export function useAvatarCache(key: string | undefined): CacheStatus {
  const [status, setStatus] = useState<CacheStatus>(() => {
    if (!key) return 'loaded';
    return avatarCache.get(key)?.status ?? 'pending';
  });

  const load = useCallback(() => {
    if (!key) return;
    const existing = avatarCache.get(key);
    if (existing?.status === 'loaded') {
      setStatus('loaded');
      return;
    }
    if (existing?.status === 'failed') {
      setStatus('failed');
      return;
    }
    let promise = existing?.promise;
    if (!promise) {
      promise = new Promise<void>((resolve) => {
        const img = new Image();
        img.onload = () => {
          const entry = avatarCache.get(key);
          if (entry) { entry.status = 'loaded'; entry.promise = undefined; }
          setStatus('loaded');
          resolve();
        };
        img.onerror = () => {
          const entry = avatarCache.get(key);
          if (entry) { entry.status = 'failed'; entry.promise = undefined; }
          setStatus('failed');
          resolve();
        };
        img.src = key;
      });
      avatarCache.set(key, { status: 'pending', promise });
    } else {
      promise.then(() => {
        const entry = avatarCache.get(key);
        setStatus(entry?.status ?? 'loaded');
      });
    }
  }, [key]);

  useEffect(() => {
    load();
  }, [key, load]);

  return status;
}

const SIZE_STYLES: Record<CampaignAvatarSize, { width: string; height: string; fontSize: string }> = {
  sm: { width: '24px', height: '24px', fontSize: '10px' },
  md: { width: '30px', height: '30px', fontSize: '11px' },
  lg: { width: '40px', height: '40px', fontSize: '13px' },
};

/** Avatar de campanha: foto do WhatsApp quando existe, iniciais coloridas como fallback. */
export function CampaignAvatar({
  name,
  avatarUrl,
  connectionId,
  jid,
  phone,
  size = 'md',
  className,
}: CampaignAvatarProps) {
  const key = computeCacheKey({ avatarUrl, connectionId, jid, phone });
  const cacheStatus = useAvatarCache(key);
  const [photoError, setPhotoError] = useState(false);
  const initials = initialsOf(name);
  const hue = hueOf(name);
  const s = SIZE_STYLES[size];

  useEffect(() => {
    setPhotoError(false);
  }, [avatarUrl]);

  const showPhoto = Boolean(avatarUrl) && cacheStatus === 'loaded' && !photoError;

  return (
    <span
      className={`campaign-avatar campaign-avatar-${size} ${className ?? ''}`.trim()}
      style={{
        ...s,
        borderRadius: 'var(--r-md)',
        overflow: 'hidden',
        backgroundColor: `hsl(${hue}, 58%, 82%)`,
        color: `hsl(${hue}, 45%, 32%)`,
      }}
      aria-hidden="true"
    >
      {showPhoto && avatarUrl ? (
        <img
          className="campaign-avatar-photo"
          src={avatarUrl}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={() => setPhotoError(false)}
          onError={() => setPhotoError(true)}
        />
      ) : (
        initials
      )}
    </span>
  );
}
