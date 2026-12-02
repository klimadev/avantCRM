import type { FunnelDto } from '@avantcrm/contracts';
import { Icon } from './Icon';
import '../styles/funnel-select.css';

export interface FunnelSelectProps {
  funnels: Array<FunnelDto & { openDeals: number }>;
  value: string;
  onChange: (id: string) => void;
  disabled?: boolean;
}

function optionLabel(funnel: FunnelSelectProps['funnels'][number]) {
  return `${funnel.name} · ${funnel.openDeals} ${funnel.openDeals === 1 ? 'negócio aberto' : 'negócios abertos'}`;
}

export function FunnelSelect({ funnels, value, onChange, disabled = false }: FunnelSelectProps) {
  const selectedFunnel = funnels.find((funnel) => funnel.id === value);

  return (
    <label className="funnel-select">
      <span className="sr-only">Selecionar funil</span>
      <select
        className="funnel-select__control"
        data-testid="funnel-select"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled || funnels.length === 0}
        title={selectedFunnel ? optionLabel(selectedFunnel) : undefined}
      >
        {funnels.map((funnel) => (
          <option key={funnel.id} value={funnel.id}>{optionLabel(funnel)}</option>
        ))}
      </select>
      <span
        className="funnel-select__dot"
        style={{ backgroundColor: selectedFunnel?.dot ?? 'var(--orange-500)' }}
        aria-hidden="true"
      />
      <Icon className="funnel-select__chevron" name="chevron-down" size={14} />
    </label>
  );
}
