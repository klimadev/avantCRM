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

/* Rótulo legível do escopo: nunca exibir o código ALL/TEAM/OWN ao usuário. */
export function formatDataScope(scope: string): string {
  return scope === 'ALL' ? 'Todos os dados' : scope === 'TEAM' ? 'Sua equipe' : 'Seus registros';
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

const timeFormatter = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });

export function formatTime(timestamp: number): string {
  return timeFormatter.format(new Date(timestamp));
}

const dateTimeFormatter = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export function formatDateTime(timestamp: number): string {
  return dateTimeFormatter.format(new Date(timestamp));
}

const kbFormatter = new Intl.NumberFormat('pt-BR', { style: 'unit', unit: 'kilobyte', maximumFractionDigits: 1 });
const mbFormatter = new Intl.NumberFormat('pt-BR', { style: 'unit', unit: 'megabyte', maximumFractionDigits: 1 });

export function formatFileSize(bytes?: number): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return kbFormatter.format(bytes / 1024);
  return mbFormatter.format(bytes / (1024 * 1024));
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
