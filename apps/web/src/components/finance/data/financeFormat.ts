/* Formatação compartilhada pelas views financeiras (workspace, recorrências,
   parcelamentos, extrato, gaveta). Valores são sempre centavos (int). */

const MONTHS_SHORT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const MONTHS_LONG = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const WEEKDAYS_SHORT = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

export const MONTH_NAMES_LONG = MONTHS_LONG;
export const WEEKDAY_HEADERS = WEEKDAYS_SHORT;

function parseIso(iso: string): [number, number, number] {
  const [y, m, d] = iso.split('-').map(Number);
  return [y ?? 1970, m ?? 1, d ?? 1];
}

export function absCents(cents: number): number {
  return Math.abs(cents);
}

/** "1.234,56" a partir de centavos — aritmética inteira, sem float. */
export function formatDecimal(cents: number): string {
  const abs = Math.abs(Math.trunc(cents));
  const intPart = Math.floor(abs / 100).toLocaleString('pt-BR');
  return `${intPart},${String(abs % 100).padStart(2, '0')}`;
}

/** Converte o texto digitado (reais, vírgula ou ponto) em centavos; null se inválido. */
export function parseAmountToCents(raw: string): number | null {
  const compact = raw.trim().replace(/\s/g, '');
  // "1.234,56": ponto é milhar quando há vírgula; senão, ponto é o decimal.
  const normalized = compact.includes(',') ? compact.replace(/\./g, '').replace(',', '.') : compact;
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  const value = Number(normalized);
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.round(value * 100);
}

/** "R$ 1.234,56" — sinal opcional para entradas/saídas. */
export function formatBrl(cents: number, signedWith?: 'in' | 'out'): string {
  const sign = signedWith ? (signedWith === 'in' ? '+ ' : '− ') : cents < 0 ? '− ' : '';
  return `${sign}R$ ${formatDecimal(cents)}`;
}

export function formatCompactBrl(cents: number): string {
  const reais = absCents(cents) / 100;
  if (reais >= 1_000_000) return `R$ ${(reais / 1_000_000).toFixed(2).replace('.', ',')}M`;
  if (reais >= 1000) return `R$ ${(reais / 1000).toFixed(1).replace('.', ',')}k`;
  return formatBrl(cents);
}

/** "Hoje · 31 Dez" para TODAY_ISO; "31 Dez" no ano corrente; "31 Dez 2027" fora dele. */
export function formatDateCompact(iso: string, todayIso: string): string {
  if (iso === todayIso) {
    const [, m, d] = parseIso(iso);
    return `Hoje · ${String(d).padStart(2, '0')} ${MONTHS_SHORT[(m || 1) - 1]}`;
  }
  const [y, m, d] = parseIso(iso);
  const [todayY] = parseIso(todayIso);
  return `${String(d).padStart(2, '0')} ${MONTHS_SHORT[(m || 1) - 1]} ${y === todayY ? '' : y}`.trim();
}

export function formatDateShort(iso: string): string {
  const [y, m, d] = parseIso(iso);
  return `${String(d).padStart(2, '0')} ${MONTHS_SHORT[(m || 1) - 1]} ${y}`;
}

export function addDaysIso(iso: string, days: number): string {
  const [y, m, d] = parseIso(iso);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export function monthLabel(year: number, month: number): string {
  return `${MONTH_NAMES_LONG[month]} ${year}`;
}

export interface MonthGridCell {
  iso: string;
  day: number;
}

/** Grade do mês (domingo → sábado) para o calendário duplo da gaveta/extrato. */
export function buildMonthGrid(year: number, month: number): { cells: (MonthGridCell | null)[]; label: string } {
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (MonthGridCell | null)[] = Array.from({ length: firstWeekday }, () => null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push({ iso: `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`, day });
  }
  return { cells, label: monthLabel(year, month) };
}

export function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function installmentLabel(current: number, total: number): string {
  return `${pad2(current)}/${pad2(total)}`;
}

export function searchBlob(...parts: (string | number | undefined)[]): string {
  return parts.filter(Boolean).join(' ').toLowerCase();
}
