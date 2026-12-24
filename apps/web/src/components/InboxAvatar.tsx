import { useState, useEffect, type CSSProperties } from 'react';

function initialsOf(name: string): string {
  const clean = name.trim().replace(/^@/, '');
  if (!clean) return '?';
  // Telefone formatado ("+55 21 98720-6215"): iniciais seriam "+2" — usa os
  // dois últimos dígitos do número como marca reconhecível.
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

const SIZES = {
  sm: 'h-7 w-7 text-[10px]',
  md: 'h-9 w-9 text-xs',
  lg: 'h-11 w-11 text-sm',
} as const;

interface InboxAvatarProps {
  name: string;
  avatarUrl?: string | undefined;
  style?: CSSProperties | undefined;
  size?: 'sm' | 'md' | 'lg';
}

/** Avatar de conversa: foto do WhatsApp quando existe, iniciais coloridas como fallback. */
export function InboxAvatar({ name, avatarUrl, style, size = 'md' }: InboxAvatarProps) {
  const [photoError, setPhotoError] = useState(false);
  // Um erro antigo não pode esconder fotos de URLs diferentes: redefine o
  // estado de falha sempre que a origem da imagem muda (sem key artificial na página).
  useEffect(() => {
    setPhotoError(false);
  }, [avatarUrl]);
  const showPhoto = Boolean(avatarUrl) && !photoError;
  return (
    <span
      className={`inline-flex flex-none items-center justify-center overflow-hidden rounded-full font-semibold select-none ${SIZES[size]}`}
      style={{ backgroundColor: `hsl(${hueOf(name)}, 58%, 82%)`, color: `hsl(${hueOf(name)}, 45%, 32%)`, ...style }}
      aria-hidden="true"
    >
      {showPhoto ? (
        <img
          className="h-full w-full object-cover"
          src={avatarUrl}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setPhotoError(true)}
        />
      ) : (
        initialsOf(name)
      )}
    </span>
  );
}
