"use client";
import type { FunnelDto } from '@avantcrm/contracts';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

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
    <Select value={value} onValueChange={onChange} disabled={disabled || funnels.length === 0}>
      <SelectTrigger className="w-full max-w-[280px] flex-1 min-w-[200px]">
        <div className="flex items-center gap-2">
          <div
            className="flex h-2 w-2 rounded-full"
            style={{ backgroundColor: selectedFunnel?.dot ?? 'var(--color-primary)' }}
            aria-hidden="true"
          />
          <SelectValue placeholder="Selecionar funil" />
        </div>
      </SelectTrigger>
      <SelectContent className="w-[280px]">
        {funnels.map((funnel) => (
          <SelectItem key={funnel.id} value={funnel.id}>
            <div className="flex items-center gap-2">
              <div
                className="flex h-2 w-2 rounded-full"
                style={{ backgroundColor: funnel.dot }}
                aria-hidden="true"
              />
              <span>{optionLabel(funnel)}</span>
            </div>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}