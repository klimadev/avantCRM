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

export function formatPhone(phone: string | null | undefined): string {
  if (!phone) return '—';
  let digits = phone.replace(/\D/g, '');
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) digits = digits.slice(2);
  if (digits.length === 11) return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  if (digits.length === 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return phone;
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
  const normalized = value.trim().replace(/\s/g, '').replace(/^R\$/, '');
  if (!normalized) return null;

  let numericText: string;
  const brazilian = /^((?:\d+|\d{1,3}(?:\.\d{3})+)),(\d{1,2})$/.exec(normalized);
  if (brazilian) {
    const [, integerPart, decimalPart] = brazilian;
    if (integerPart === undefined || decimalPart === undefined) return null;
    numericText = `${integerPart.replace(/\./g, '')}.${decimalPart}`;
  } else if (/^\d{1,3}(?:\.\d{3})+$/.test(normalized)) {
    numericText = normalized.replace(/\./g, '');
  } else if (/^\d+(?:\.\d{1,2})?$/.test(normalized)) {
    numericText = normalized;
  } else {
    return null;
  }

  const cents = Math.round(Number(numericText) * 100);
  return Number.isSafeInteger(cents) && cents >= 0 ? cents : null;
}
