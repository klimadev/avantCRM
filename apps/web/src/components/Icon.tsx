import type { SVGProps } from 'react';

export type IconName =
  | 'analytics' | 'archive' | 'arrow-right' | 'building' | 'calendar'
  | 'check' | 'chevron-down' | 'close' | 'contacts' | 'dashboard'
  | 'deal' | 'eye' | 'eye-off' | 'funnel' | 'logout' | 'mail'
  | 'menu' | 'phone' | 'plus' | 'refresh' | 'search' | 'spark'
  | 'trophy' | 'user' | 'warning' | 'x-circle';

interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'name'> {
  name: IconName;
  size?: number;
  label?: string;
}

export function Icon({ name, size = 18, label, ...props }: IconProps) {
  const accessibility = label
    ? { role: 'img', 'aria-label': label }
    : { 'aria-hidden': true as const };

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
    case 'building':
      return <><path d="M4 21V5l8-3v19M12 8h8v13M2 21h20" /><path d="M7 7h2M7 11h2M7 15h2M15 12h2M15 16h2" /></>;
    case 'calendar':
      return <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M8 3v4M16 3v4M3 10h18M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01" /></>;
    case 'check':
      return <path d="m5 12 4 4L19 6" />;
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
  }
}

export function BrandMark({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" role="img" aria-label="avantCRM">
      <rect width="36" height="36" rx="10" fill="#111315" />
      <path d="M9 23.5 14.2 11h3.2l2.5 6 3.3-6h3.5l-5.8 14h-3.4l-2-5-2.5 5Z" fill="#fff" />
      <path d="M25.5 23.5h2" stroke="#FA541C" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}
