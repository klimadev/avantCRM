import type { SVGProps } from 'react';

export type IconName =
  | 'analytics' | 'archive' | 'arrow-right' | 'base' | 'bell' | 'briefcase'
  | 'box' | 'building' | 'calendar' | 'chart' | 'chat' | 'check' | 'check-check' | 'chevron-down' | 'clients' | 'close'
  | 'clock' | 'contacts' | 'copy' | 'dashboard' | 'deal' | 'download'
  | 'edit' | 'export' | 'external' | 'eye' | 'eye-off' | 'file' | 'filter' | 'finance' | 'flag'
  | 'funnel' | 'gear' | 'grid' | 'home' | 'image' | 'kanban' | 'layers' | 'list' | 'mic'
  | 'lock' | 'logout' | 'mail' | 'menu' | 'more' | 'pause' | 'phone' | 'play' | 'plus' | 'chevron-left' | 'chevron-right' | 'paperclip' | 'star' | 'videocam'
  | 'receipt' | 'refresh' | 'reply' | 'rows' | 'search' | 'send' | 'shield' | 'sliders' | 'spark' | 'target' | 'task' | 'chevrons-left' | 'chevrons-right' | 'whatsapp'
  | 'team' | 'timer' | 'trash' | 'trophy' | 'user' | 'users' | 'warning'
  | 'x-circle';

export type IconVariant = 'line' | 'filled' | 'duotone';

interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'name'> {
  name: IconName;
  size?: number;
  label?: string;
  /** line = traço atual (default, telas densas). filled/duotone = formas
   *  sólidas autorais para tiles e navegação; ícones sem forma sólida caem
   *  para o traço (nunca um preenchimento de contorno aberto). */
  variant?: IconVariant;
}

export function Icon({ name, size = 18, label, variant = 'line', ...props }: IconProps) {
  const accessibility = label
    ? { role: 'img', 'aria-label': label }
    : { 'aria-hidden': true as const };
  const filled = variant !== 'line' ? iconFilledPath(name, variant === 'duotone') : null;

  if (filled) {
    return (
      <svg
        viewBox="0 0 24 24"
        width={size}
        height={size}
        fill="currentColor"
        stroke="none"
        {...accessibility}
        {...props}
      >
        {filled}
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...accessibility}
      {...props}
    >
      {iconPath(name)}
    </svg>
  );
}

/** Formas sólidas (Fase 1) para os ícones que vivem em tiles/navegação.
 *  `duo` = base a 40% e detalhe sólido: dois tons da mesma tinta, sem
 *  depender da cor do fundo. Subconjunto curado — o resto volta ao traço. */
function iconFilledPath(name: IconName, duo: boolean) {
  const base = duo ? 0.4 : 1;
  switch (name) {
    case 'home':
      return <><path opacity={base} d="M12 3 3 10.5V21h6v-6h6v6h6V10.5Z" /><path d="M9.5 14h5v7h-5z" /></>;
    case 'briefcase':
    case 'deal':
      return <><rect opacity={base} x="3" y="7" width="18" height="13" rx="2" /><path d="M8 7V4h8v3h-2V6h-4v1Z" /><rect x="3" y="12" width="18" height="2" /></>;
    case 'users':
    case 'contacts':
      return <><circle opacity={base} cx="9" cy="8" r="3.5" /><path opacity={base} d="M2.5 20v-1a5.5 5.5 0 0 1 11 0v1Z" /><circle cx="17" cy="9" r="3" /><path d="M15.5 14.6a5 5 0 0 1 6 4.4v1h-3v-1a4 4 0 0 0-3-4.4Z" /></>;
    case 'user':
    case 'team':
      return <><circle opacity={base} cx="12" cy="8" r="4" /><path opacity={base} d="M4 21a8 8 0 0 1 16 0Z" /></>;
    case 'chat':
      return <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5c-1.5 0-3-.4-4.2-1.1L3 20l1.2-4.6A8.5 8.5 0 1 1 21 11.5Z" />;
    case 'whatsapp':
      return <><path opacity={base} d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3Z" /><path d="M9 10.5c.5 2 2.5 4 4.5 4.5l1-1.5-2.5-1-1 .5c-.8-.6-1.4-1.2-2-2l.5-1-1-2.5Z" /></>;
    case 'send':
      return <path d="M21.9 2.1 11.5 12.5l-1.7-5.2Zm0 0L14 21.9l-3.9-9.4-8.2-3.3Z" />;
    case 'search':
      return <><path opacity={base} fillRule="evenodd" d="M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Zm0 3a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7Z" /><path d="m14.6 14.6 5.3 5.3-2 2-5.3-5.3Z" /></>;
    case 'bell':
      return <><path opacity={base} d="M18 16v-5a6 6 0 1 0-12 0v5l-2 3h16Z" /><path d="M9.5 20a2.5 2.5 0 0 0 5 0Z" /></>;
    case 'plus':
      return <path d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6Z" />;
    case 'check':
      return <path d="M9.6 16.4 4.7 11.5l-1.6 1.6 6.5 6.5L21 8.2l-1.6-1.6Z" />;
    case 'calendar':
      return <><rect opacity={base} x="3" y="5" width="18" height="16" rx="3" /><path d="M3 8a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v2H3Z" /><rect x="7" y="3" width="2.5" height="5" rx="1.2" /><rect x="14.5" y="3" width="2.5" height="5" rx="1.2" /></>;
    case 'analytics':
    case 'finance':
    case 'chart':
      return <><rect opacity={base} x="5" y="12" width="3.5" height="7" rx="1" /><rect opacity={base} x="10.2" y="6" width="3.5" height="13" rx="1" /><rect opacity={base} x="15.5" y="9" width="3.5" height="10" rx="1" /><path d="M3 20h18v1.6H3Z" /></>;
    case 'dashboard':
    case 'grid':
      return <><rect opacity={base} x="3" y="3" width="8" height="8" rx="2" /><rect opacity={base} x="13" y="3" width="8" height="5" rx="2" /><rect opacity={base} x="13" y="10" width="8" height="11" rx="2" /><rect opacity={base} x="3" y="13" width="8" height="8" rx="2" /></>;
    case 'funnel':
    case 'filter':
      return <path d="M4 5h16l-6.2 7.1V19l-3.6 1.8v-8.7Z" />;
    case 'target':
      return <><path opacity={base} fillRule="evenodd" d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4a5 5 0 1 1 0 10 5 5 0 0 1 0-10Z" /><circle cx="12" cy="12" r="2" /></>;
    case 'spark':
      return <path d="m12 3 1.7 5.6L19.5 10l-5.8 1.4L12 17l-1.7-5.6L4.5 10l5.8-1.4Z" />;
    case 'trophy':
      return <><path opacity={base} d="M8 3h8v6a4 4 0 0 1-8 0Z" /><path d="M8 5H4.5a.5.5 0 0 0-.5.6C4.2 8.4 5.6 10 8 10.2Zm8 0h3.5a.5.5 0 0 1 .5.6c-.2 2.8-1.6 4.4-4 4.6Z" /><rect x="11" y="12.5" width="2" height="4" /><rect x="7" y="18" width="10" height="2.4" rx="1.2" /></>;
    case 'star':
      return <path d="M12 3.4l2.6 5.4 5.9.8-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8L3.5 9.6l5.9-.8Z" />;
    case 'phone':
      return <path d="M7.2 3H4.5A1.5 1.5 0 0 0 3 4.6C3.5 12.5 11.5 20.5 19.4 21a1.5 1.5 0 0 0 1.6-1.5v-2.7l-4-1.4-1.2 2a14.4 14.4 0 0 1-9.2-9.2l2-1.2Z" />;
    case 'mail':
      return <><rect opacity={base} x="3" y="5" width="18" height="14" rx="2.5" /><path d="M12 13.2 4 7.6V7h16v.6Z" /></>;
    case 'task':
      return <><rect opacity={base} x="7" y="6" width="13" height="2.2" rx="1.1" /><rect opacity={base} x="7" y="11" width="13" height="2.2" rx="1.1" /><rect opacity={base} x="7" y="16" width="9" height="2.2" rx="1.1" /><path d="M4.6 7.4 3.4 6.2 2.2 7.4l2.4 2.4L9 5.4l-1.2-1.2Z" /><circle cx="4" cy="12" r="1.3" /><circle cx="4" cy="17" r="1.3" /></>;
    default:
      return null;
  }
}

function iconPath(name: IconName) {
  switch (name) {
    case 'dashboard':
      return <><rect x="3" y="3" width="7" height="7" rx="2" /><rect x="14" y="3" width="7" height="4" rx="2" /><rect x="14" y="11" width="7" height="10" rx="2" /><rect x="3" y="14" width="7" height="7" rx="2" /></>;
    case 'funnel':
      return <><path d="M4 5h16l-6.2 7.1v5.5l-3.6 1.8v-7.3Z" /><path d="M7 8h10" /></>;
    case 'contacts':
      return <><circle cx="9" cy="8" r="3" /><path d="M3.5 19v-1.5A4.5 4.5 0 0 1 8 13h2a4.5 4.5 0 0 1 4.5 4.5V19" /><path d="M15 5.4a3 3 0 0 1 0 5.2M17 13.4a4.5 4.5 0 0 1 3.5 4.4V19" /></>;
    case 'analytics':
      return <><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>;
    case 'archive':
      return <><path d="M4 8v11h16V8M3 4h18v4H3zM9 12h6" /></>;
    case 'arrow-right':
      return <><path d="M5 12h14M14 7l5 5-5 5" /></>;
    case 'chevron-left':
      return <path d="m14.5 5.5-6 6.5 6 6.5" />;
    case 'chevron-right':
      return <path d="m9.5 5.5 6 6.5-6 6.5" />;
    case 'reply':
      return <><path d="M9 14 4 9l5-5" /><path d="M4 9h9a7 7 0 0 1 7 7v3" /></>;
    case 'paperclip':
      return <path d="m20.5 11.5-9.9 9.9a5.3 5.3 0 0 1-7.5-7.5l10.6-10.6a3.5 3.5 0 0 1 5 5l-10.6 10.6a1.8 1.8 0 0 1-2.5-2.5l9.1-9.1" />;
    case 'image':
      return <><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="8.5" cy="9.5" r="1.5" /><path d="m21 15-5-5L5 20" /></>;
    case 'mic':
      return <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3M8 21h8" /></>;
    case 'building':
      return <><path d="M4 21V5l8-3v19M12 8h8v13M2 21h20" /><path d="M7 7h2M7 11h2M7 15h2M15 12h2M15 16h2" /></>;
    case 'calendar':
      return <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M8 3v4M16 3v4M3 10h18M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01" /></>;
    case 'chat':
      return <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5c-1.5 0-3-.4-4.2-1.1L3 20l1.2-4.6A8.5 8.5 0 1 1 21 11.5Z" />;
    case 'check':
      return <path d="m5 12 4 4L19 6" />;
    case 'check-check':
      return <path d="m2.5 13 4 4L14 9M11 15l2 2 6.5-6.5" />;
    case 'chevron-down':
      return <path d="m6 9 6 6 6-6" />;
    case 'close':
      return <path d="m6 6 12 12M18 6 6 18" />;
    case 'deal':
      return <><path d="M4 7h16v13H4zM8 7V4h8v3" /><path d="M4 12h16M10 12v2h4v-2" /></>;
    case 'eye':
      return <><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" /><circle cx="12" cy="12" r="2.5" /></>;
    case 'eye-off':
      return <><path d="m3 3 18 18M10.6 6.1A10 10 0 0 1 12 6c6 0 9.5 6 9.5 6a15 15 0 0 1-2.1 2.8M6.2 6.2C3.8 8 2.5 12 2.5 12s3.5 6 9.5 6a9.7 9.7 0 0 0 4-.8M9.9 9.9a3 3 0 0 0 4.2 4.2" /></>;
    case 'logout':
      return <><path d="M10 4H4v16h6M14 8l4 4-4 4M8 12h10" /></>;
    case 'mail':
      return <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m4 7 8 6 8-6" /></>;
    case 'menu':
      return <path d="M4 7h16M4 12h16M4 17h16" />;
    case 'star':
      return <path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.6 9.6l5.8-.8L12 3.5z" />;
    case 'videocam':
      return <><rect x="2.5" y="6" width="12" height="12" rx="2.5" /><path d="M14.5 10.2 21.5 6v12l-7-4.2" /></>;
    case 'phone':
      return <path d="M7.2 3H4.5A1.5 1.5 0 0 0 3 4.6C3.5 12.5 11.5 20.5 19.4 21a1.5 1.5 0 0 0 1.6-1.5v-2.7l-4-1.4-1.2 2a14.4 14.4 0 0 1-9.2-9.2l2-1.2Z" />;
    case 'plus':
      return <path d="M12 5v14M5 12h14" />;
    case 'refresh':
      return <><path d="M20 7v5h-5M4 17v-5h5" /><path d="M6.1 8a7 7 0 0 1 11.8-1L20 12M4 12l2.1 5a7 7 0 0 0 11.8-1" /></>;
    case 'search':
      return <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></>;
    case 'spark':
      return <><path d="m12 3 1.6 5.4L19 10l-5.4 1.6L12 17l-1.6-5.4L5 10l5.4-1.6Z" /><path d="m19 16 .7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7Z" /></>;
    case 'trophy':
      return <><path d="M8 4h8v5a4 4 0 0 1-8 0ZM10 17h4M12 13v4M7 21h10" /><path d="M8 6H4v2a4 4 0 0 0 4 4M16 6h4v2a4 4 0 0 1-4 4" /></>;
    case 'user':
      return <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>;
    case 'warning':
      return <><path d="M10.2 3.7 2.4 18a2 2 0 0 0 1.8 3h15.6a2 2 0 0 0 1.8-3L13.8 3.7a2 2 0 0 0-3.6 0Z" /><path d="M12 9v4M12 17h.01" /></>;
    case 'x-circle':
      return <><circle cx="12" cy="12" r="9" /><path d="m9 9 6 6M15 9l-6 6" /></>;
    case 'task':
      return <><path d="M4 7h10M4 12h16M4 17h12" /><circle cx="17" cy="7" r="2" /></>;
    case 'finance':
      return <><path d="M4 19h16M7 16V9M12 16V5M17 16v-4" /></>;
    case 'team':
      return <><path d="M17 20v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M21 20v-1a3 3 0 0 0-2.5-2.96M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM19 9a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" /></>;
    case 'base':
      return <><ellipse cx="12" cy="6" rx="8" ry="3" /><path d="M4 6v6c0 1.66 3.58 3 8 3s8-1.34 8-3V6M4 12v6c0 1.66 3.58 3 8 3s8-1.34 8-3v-6" /></>;
    case 'shield':
      return <path d="M12 3l7 4v5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V7l7-4Z" />;
    case 'clients':
      return <><rect x="3" y="4" width="18" height="16" rx="2.5" /><path d="M8 9h8M8 13h5" /></>;
    case 'bell':
      return <><path d="M15 17h5l-1.4-1.4A2 2 0 0 1 18 14.2V11a6 6 0 1 0-12 0v3.2a2 2 0 0 1-.6 1.4L4 17h5m6 0a3 3 0 1 1-6 0" /></>;
    case 'lock':
      return <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>;
    case 'export':
      return <><path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2M12 4v11m0 0-4-4m4 4 4-4" /></>;
    case 'gear':
      return <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6 1.65 1.65 0 0 0 10 3.09V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9c.26.6.85 1 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" /></>;
    case 'clock':
      return <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" /></>;
    case 'timer':
      return <><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.5 1.5M9 2h6M12 2v3" /></>;
    case 'play':
      return <path d="M8 5.5v13l10-6.5Z" />;
    case 'pause':
      return <><rect x="7" y="5" width="3.5" height="14" rx="1" /><rect x="13.5" y="5" width="3.5" height="14" rx="1" /></>;
    case 'list':
      return <><path d="M8 6h12M8 12h12M8 18h12" /><circle cx="4" cy="6" r="1" /><circle cx="4" cy="12" r="1" /><circle cx="4" cy="18" r="1" /></>;
    case 'filter':
      return <path d="M3 5h18l-7 8v6l-4 2v-8Z" />;
    case 'download':
      return <><path d="M12 3v12m0 0-4-4m4 4 4-4" /><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" /></>;
    case 'receipt':
      return <><path d="M6 3h12v18l-2.5-1.5L13 21l-2.5-1.5L8 21l-2-1.5Z" /><path d="M9 8h6M9 12h6" /></>;
    case 'grid':
      return <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>;
    case 'edit':
      return <><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16Z" /><path d="m14 6 4 4" /></>;
    case 'trash':
      return <><path d="M4 7h16M9 7V5h6v2M6 7v13h12V7M10 11v6M14 11v6" /></>;
    case 'copy':
      return <><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V6a2 2 0 0 1 2-2h9" /></>;
    case 'external':
      return <><path d="M14 4h6v6M20 4l-9 9" /><path d="M18 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5" /></>;
    case 'layers':
      return <><path d="M12 3 3 8l9 5 9-5Z" /><path d="m3 13 9 5 9-5" /></>;
    case 'flag':
      return <><path d="M5 21V4" /><path d="M5 5h12l-2 3.5L17 12H5Z" /></>;
    case 'target':
      return <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.2" /></>;
    case 'home':
      return <><path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1Z" /></>;
    case 'briefcase':
      return <><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M9 7V5h6v2M3 12h18" /></>;
    case 'users':
      return <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20v-1.5A4.5 4.5 0 0 1 7 14h4a4.5 4.5 0 0 1 4.5 4.5V20" /><path d="M17 11a3 3 0 1 0-2-5.2M21.5 20v-1.2a4 4 0 0 0-3-3.9" /></>;
    case 'chevrons-left':
      return <><path d="m11 5-7 7 7 7" /><path d="m19 5-7 7 7 7" /></>;
    case 'chevrons-right':
      return <><path d="m13 5 7 7-7 7" /><path d="m5 5 7 7-7 7" /></>;
    case 'whatsapp':
      return <><path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3Z" /><path d="M9 10.5c.5 2 2.5 4 4.5 4.5l1-1.5-2.5-1-1 .5c-.8-.6-1.4-1.2-2-2l.5-1-1-2.5Z" /></>;
    case 'kanban':
      return <><rect x="3" y="4" width="5" height="16" rx="1.5" /><rect x="10" y="4" width="5" height="11" rx="1.5" /><rect x="17" y="4" width="4" height="14" rx="1.5" /></>;
    case 'box':
      return <><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" /><path d="M3.3 7 12 12l8.7-5M12 22V12" /></>;
    case 'chart':
      return <><path d="M12 20V10M18 20V4M6 20v-4" /></>;
    case 'send':
      return <><path d="M22 2 11 13" /><path d="M22 2 15 22l-4-9-9-4Z" /></>;
    case 'sliders':
      return <><path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" /></>;
    case 'file':
      return <><path d="M14 2H6a2 2 0 0 0 2 2v16a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8M8 17h5" /></>;
    case 'more':
      return <><circle cx="5" cy="12" r="1.4" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" /><circle cx="19" cy="12" r="1.4" fill="currentColor" stroke="none" /></>;
    case 'rows':
      return <><path d="M8 6h13M8 12h13M8 18h13" /><circle cx="3.5" cy="6" r="1" fill="currentColor" stroke="none" /><circle cx="3.5" cy="12" r="1" fill="currentColor" stroke="none" /><circle cx="3.5" cy="18" r="1" fill="currentColor" stroke="none" /></>;
  }
}

export function BrandMark({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" role="img" aria-label="avantCRM">
      <rect width="36" height="36" rx="10" fill="var(--ink-950)" stroke="var(--border-strong)" />
      <path d="M9 23.5 14.2 11h3.2l2.5 6 3.3-6h3.5l-5.8 14h-3.4l-2-5-2.5 5Z" fill="#FFFFFF" />
      <path d="M25.5 23.5h2" stroke="var(--orange-500)" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

/** Logo do protótipo Noite (`.dotlogo`): quadrado laranja raio 8 com "a"
 *  tinta — usado na brand da rail. O BrandMark continua nas telas de auth. */
export function DotLogo({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 26 26" role="img" aria-label="avantCRM">
      <rect width="26" height="26" rx="8" fill="var(--orange-500)" />
      <text x="13" y="18" textAnchor="middle" fontSize="13" fontWeight="800" fill="var(--ink-950)" fontFamily="inherit">a</text>
    </svg>
  );
}
