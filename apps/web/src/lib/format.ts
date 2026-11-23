const currencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 0,
});

const preciseCurrencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const numberFormatter = new Intl.NumberFormat('pt-BR');

export function formatCurrency(cents: number, precise = false): string {
  return (precise ? preciseCurrencyFormatter : currencyFormatter).format(cents / 100);
}

export function formatNumber(value: number): string {
  return numberFormatter.format(value);
}

export function formatPercent(value: number): string {
  return `${numberFormatter.format(value)}%`;
}

export function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function parseCurrencyToCents(value: string): number | null {
  const normalized = value.trim().replace(/\s/g, '').replace(/^R\$\s*/, '');
  if (!normalized) return null;
  const brazilian = normalized.includes(',');
  const numeric = Number(brazilian
    ? normalized.replace(/\./g, '').replace(',', '.')
    : normalized);
  if (!Number.isFinite(numeric) || numeric < 0) return null;
  return Math.round(numeric * 100);
}
