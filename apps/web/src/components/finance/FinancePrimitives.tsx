import type { CSSProperties, ReactNode } from 'react';
import { Icon, type IconName } from '../Icon';
import { formatBrl } from './data/financeFormat';
import type { FinanceItem } from './data/financeData';

/** Paleta curada dos ícones squircle (índice em FinanceItem.tone). Vars --fin-tone-* em styles/finance.css. */
const TONE_CLASSES = ['tone-orange', 'tone-jade', 'tone-cobalt', 'tone-violet', 'tone-coral', 'tone-amber', 'tone-obsidian'];

function toneStyle(tone: number, opacity = 1): CSSProperties {
  return { '--tone': `var(--fin-${TONE_CLASSES[tone % TONE_CLASSES.length]})`, opacity } as CSSProperties;
}

export function EntryIcon({ item, icon }: { item: Pick<FinanceItem, 'tone' | 'type'>; icon?: IconName }) {
  return (
    <span className="fin-entry-icon" style={toneStyle(item.tone)} aria-hidden="true">
      <Icon name={icon ?? (item.type === 'in' ? 'download' : 'export')} size={16} />
    </span>
  );
}

export function SignedAmount({ item, className = '' }: { item: Pick<FinanceItem, 'type' | 'amountCents'>; className?: string }) {
  return (
    <span className={`fin-amount fin-amount-${item.type} ${className}`.trim()}>
      {formatBrl(item.amountCents, item.type)}
    </span>
  );
}

export function MoneyCell({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <span className={`fin-money ${className}`.trim()}>{children}</span>;
}

export function SectionHeading({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="fin-section-heading">
      <div>
        <h2 className="fin-section-title">{title}</h2>
        {subtitle ? <p className="fin-section-subtitle">{subtitle}</p> : null}
      </div>
      {action}
    </div>
  );
}

/** Botão de baixa com varredura de 460ms e confirmação "No Extrato!". */
export function PayButton({
  active,
  busy,
  label,
  busyLabel = 'No Extrato!',
  onClick,
  variant = 'primary',
  compact,
  ariaLabel,
}: {
  active: boolean;
  busy: boolean;
  label: string;
  busyLabel?: string;
  onClick: () => void;
  variant?: 'primary' | 'quiet' | 'danger';
  compact?: boolean;
  ariaLabel?: string;
}) {
  return (
    <button
      type="button"
      className={`fin-pay-button fin-pay-${variant} ${compact ? 'fin-pay-compact' : ''} ${busy ? 'is-busy' : ''} ${active ? 'is-active' : ''}`.trim()}
      onClick={onClick}
      disabled={busy}
      aria-label={ariaLabel}
      aria-busy={busy}
    >
      <span className="fin-pay-label">{label}</span>
      <span className="fin-pay-busy">
        <Icon name="check" size={14} />
        {busyLabel}
      </span>
    </button>
  );
}
