/* Modelo e dados do protótipo "Meu Financeiro" (local://paste-1.md).
   Tudo em centavos (int) para evitar erro de ponto flutuante; a formatação
   fica centralizada em financeFormat.ts. */

export type EntryType = 'in' | 'out';
export type FinanceView = 'workspace' | 'recurrences' | 'installments';
export type RailLens = 'urgent' | 'recurrences' | 'installments';
export type ChartRange = '6m' | '12m';
export type EntryModality = 'realized' | 'scheduled' | 'recurring' | 'installment';
export type Frequency = 'Semanal' | 'Mensal' | 'Anual' | 'Personalizada';
export type DirectionFilter = 'all' | EntryType;
export type OriginFilter = 'all' | 'Assinatura' | 'Parcela' | 'À vista' | 'Antecipação' | 'PIX Automático';
export type SortOrder = 'date_desc' | 'amount_desc' | 'amount_asc';

export interface FinanceItem {
  id: string;
  title: string;
  entity: string;
  category: string;
  /** Índice em ICON_TONES (paleta curada dos ícones squircle). */
  tone: number;
  type: EntryType;
  amountCents: number;
  date: string;
  notes: string;
}

export interface StatementItem extends FinanceItem {
  origin: string;
}

export interface Recurrence extends FinanceItem {
  frequency: Frequency;
  active: boolean;
  cycleCount: number;
}

export interface InstallmentPlan extends FinanceItem {
  current: number;
  total: number;
  status: 'open' | 'paid';
}

export type ScheduledItem = FinanceItem;

export interface FinanceDataset {
  statement: StatementItem[];
  recurrences: Recurrence[];
  installments: InstallmentPlan[];
  scheduled: ScheduledItem[];
}

export const TODAY_ISO = '2026-12-31';
export const ROW_HEIGHT = 68;
export const BASE_BALANCE_CENTS = 41_250_000;
export const FALLBACK_BALANCE_CENTS = 12_845_050;

export const FREQUENCIES: Frequency[] = ['Semanal', 'Mensal', 'Anual', 'Personalizada'];
export const FREQUENCY_DAYS: Record<Frequency, number> = { Semanal: 7, Mensal: 30, Anual: 365, Personalizada: 45 };

const TONES = 7;
const ENTITIES = ['Grupo Alfa Ltda', 'Vértice Engenharia', 'Amazon Web Services', 'TechSul Distribuidora', 'Nexus Logística', 'Construtora Horizonte', 'Atlas Mobilidade', 'Estúdio Nuvem', 'Solaris Energia', 'Mercado Pago', 'Stripe Brasil', 'Figma Inc.'];
export const FINANCE_CATEGORIES = ['Receita Recorrente', 'Serviços', 'Infraestrutura', 'Comissões', 'Software', 'Hardware', 'Pessoal', 'Marketing'] as const;
const CATEGORIES: string[] = [...FINANCE_CATEGORIES];
const TITLES_IN = ['Assinatura Enterprise', 'Parcela Implantação CRM', 'Consultoria Growth B2B', 'Setup API Fiscal', 'Licença Anual Workspace', 'Mensalidade Plano Pro', 'Fatura SaaS Corporativo'];
const TITLES_OUT = ['AWS Cloud & Postgres', 'Comissão Squad Comercial', 'Licença Design & IA', 'Folha & Pró-labore', 'Tráfego Pago Performance', 'Infraestrutura Kubernetes', 'Aquisição Hardware'];
const ORIGINS = ['À vista', 'Assinatura', 'Parcela', 'PIX Automático'];

const STATEMENT_SEED = 99_996;
const RECURRENCE_SEED_START = 5;
const RECURRENCE_SEED_END = 120;
const INSTALLMENT_SEED_START = 3;
const INSTALLMENT_SEED_END = 60;

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** Centavos a partir de reais com 2 casas — arredonda uma única vez. */
function toCents(reais: number): number {
  return Math.round(reais * 100);
}

function isoFromEpoch(epochMs: number): string {
  return new Date(epochMs).toISOString().slice(0, 10);
}

/** Constrói o dataset determinístico de 100k+ lançamentos do protótipo. */
export function buildFinanceDataset(): FinanceDataset {
  const statement: StatementItem[] = [
    { id: 'stmt-top-1', title: 'Fechamento Consulting Sprint #19', entity: 'Atlas Logística', category: 'Serviços', tone: 1, origin: 'À vista', type: 'in', amountCents: toCents(5220), date: '2026-12-31', notes: 'TED compensada hoje.' },
    { id: 'stmt-top-2', title: 'Parcela 03/12 · Implantação CRM', entity: 'Vértice Engenharia', category: 'Serviços', tone: 0, origin: 'Parcela 03/12', type: 'in', amountCents: toCents(1250), date: '2026-12-30', notes: 'Terceira parcela compensada.' },
    { id: 'stmt-top-3', title: 'Licença Anual Figma Organization', entity: 'Figma Inc.', category: 'Software', tone: 4, origin: 'Assinatura', type: 'out', amountCents: toCents(1420), date: '2026-12-30', notes: 'Cartão corporativo 8821.' },
    { id: 'stmt-top-4', title: 'Setup Integração ERP + API Fiscal', entity: 'Construtora Horizonte', category: 'Serviços', tone: 2, origin: 'À vista', type: 'in', amountCents: toCents(2500), date: '2026-12-28', notes: 'Recebido via PIX · NF #4081.' },
  ];

  const startEpoch = Date.UTC(2026, 11, 31);
  const dayMs = 86_400_000;
  for (let i = 0; i < STATEMENT_SEED; i += 1) {
    const iso = isoFromEpoch(startEpoch - Math.floor(i / 137) * dayMs);
    const isIn = i % 5 !== 0 && i % 7 !== 0;
    const entity = ENTITIES[i % ENTITIES.length]!;
    const category = CATEGORIES[i % CATEGORIES.length]!;
    const title = `${(isIn ? TITLES_IN : TITLES_OUT)[i % (isIn ? TITLES_IN.length : TITLES_OUT.length)]!} #${100_000 - i}`;
    statement.push({
      id: `tx-${100_000 - i}`,
      title,
      entity,
      category,
      tone: i % TONES,
      origin: ORIGINS[i % ORIGINS.length]!,
      type: isIn ? 'in' : 'out',
      amountCents: ((i * 173) % 8500 + 180) * 100 + (i % 99),
      date: iso,
      notes: '',
    });
  }

  const recurrences: Recurrence[] = [
    { id: 'rec-1', title: 'Assinatura Enterprise · Grupo Alfa', entity: 'Grupo Alfa Ltda', category: 'Receita Recorrente', tone: 0, frequency: 'Mensal', type: 'in', amountCents: toCents(4800), date: '2026-12-31', active: true, cycleCount: 14, notes: 'Renovação automática dia 31.' },
    { id: 'rec-2', title: 'AWS Cloud & Cluster PostgreSQL', entity: 'Amazon Web Services', category: 'Infraestrutura', tone: 6, frequency: 'Mensal', type: 'out', amountCents: toCents(890.5), date: '2026-12-31', active: true, cycleCount: 22, notes: 'Cartão corporativo 8821.' },
    { id: 'rec-3', title: 'Licença Anual Workspace + IA', entity: 'TechSul Distribuidora', category: 'Receita Recorrente', tone: 3, frequency: 'Anual', type: 'in', amountCents: toCents(9600), date: '2027-01-05', active: true, cycleCount: 2, notes: 'Contrato anual.' },
    { id: 'rec-4', title: 'Folha & Pró-labore Sócios', entity: 'Folha Interna', category: 'Pessoal', tone: 4, frequency: 'Mensal', type: 'out', amountCents: toCents(6400), date: '2027-01-15', active: true, cycleCount: 18, notes: 'PIX programado dia 15.' },
  ];
  for (let i = RECURRENCE_SEED_START; i <= RECURRENCE_SEED_END; i += 1) {
    const isIn = i % 3 !== 0;
    recurrences.push({
      id: `rec-${i}`,
      title: `${isIn ? 'Assinatura SaaS' : 'Fornecedor Recorrente'} · Conta #${i}`,
      entity: ENTITIES[i % ENTITIES.length]!,
      category: isIn ? 'Receita Recorrente' : 'Infraestrutura',
      tone: i % TONES,
      frequency: FREQUENCIES[i % 3]!,
      type: isIn ? 'in' : 'out',
      amountCents: ((i * 211) % 4200 + 290) * 100,
      date: `2027-01-${pad(((i * 3) % 28) + 1)}`,
      active: i % 11 !== 0,
      cycleCount: (i % 24) + 1,
      notes: '',
    });
  }

  const installments: InstallmentPlan[] = [
    { id: 'inst-1', title: 'Implantação CRM + Squad', entity: 'Vértice Engenharia', category: 'Serviços', tone: 0, type: 'in', amountCents: toCents(1250), date: '2026-12-31', current: 4, total: 12, status: 'open', notes: 'Parcelas 01 a 03 compensadas.' },
    { id: 'inst-2', title: 'Aquisição MacBooks Studio', entity: 'Apple Brasil', category: 'Hardware', tone: 2, type: 'out', amountCents: toCents(1100), date: '2027-01-07', current: 7, total: 10, status: 'open', notes: 'Parcelamento corporativo 10x.' },
  ];
  const totals = [6, 10, 12, 18];
  for (let i = INSTALLMENT_SEED_START; i <= INSTALLMENT_SEED_END; i += 1) {
    const isIn = i % 2 === 0;
    const total = totals[i % totals.length]!;
    installments.push({
      id: `inst-${i}`,
      title: `${isIn ? 'Projeto Implantação' : 'Equipamento / Licença'} #${i}`,
      entity: ENTITIES[i % ENTITIES.length]!,
      category: isIn ? 'Serviços' : 'Hardware',
      tone: i % TONES,
      type: isIn ? 'in' : 'out',
      amountCents: ((i * 157) % 2400 + 350) * 100,
      date: `2027-01-${pad(((i * 5) % 28) + 1)}`,
      current: (i % (total - 1)) + 1,
      total,
      status: 'open',
      notes: '',
    });
  }

  return {
    statement,
    recurrences,
    installments,
    scheduled: [
      { id: 'sch-1', title: 'Comissão Fechamento Deal #842', entity: 'Squad Comercial A', category: 'Comissões', tone: 5, type: 'out', amountCents: toCents(1450), date: '2027-01-02', notes: 'Repasse de 12% previsto.' },
      { id: 'sch-2', title: 'Entrega Projeto Migração BI', entity: 'Grupo Solaris', category: 'Serviços', tone: 1, type: 'in', amountCents: toCents(6500), date: '2027-01-06', notes: 'Aguardando aceite final.' },
    ],
  };
}

export const CHART_SERIES: Record<ChartRange, { label: string; incCents: number; expCents: number }[]> = {
  '6m': [
    { label: 'Jul', incCents: 41_200_000, expCents: 26_100_000 },
    { label: 'Ago', incCents: 44_800_000, expCents: 28_900_000 },
    { label: 'Set', incCents: 43_100_000, expCents: 30_400_000 },
    { label: 'Out', incCents: 49_600_000, expCents: 27_400_000 },
    { label: 'Nov', incCents: 47_800_000, expCents: 31_200_000 },
    { label: 'Dez', incCents: 53_400_000, expCents: 29_500_000 },
  ],
  '12m': [
    { label: 'Jan', incCents: 31_000_000, expCents: 21_400_000 },
    { label: 'Mar', incCents: 35_800_000, expCents: 23_200_000 },
    { label: 'Mai', incCents: 39_500_000, expCents: 25_800_000 },
    { label: 'Jul', incCents: 41_200_000, expCents: 26_100_000 },
    { label: 'Set', incCents: 43_100_000, expCents: 30_400_000 },
    { label: 'Nov', incCents: 47_800_000, expCents: 31_200_000 },
    { label: 'Dez', incCents: 53_400_000, expCents: 29_500_000 },
  ],
};
