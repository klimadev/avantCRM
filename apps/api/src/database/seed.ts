import { permissions } from '@avantcrm/contracts';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { hashPassword } from '../auth/password.js';
import { createDatabase, type AppDatabase } from './database.js';
import {
  checklistCatalog,
  checklistItems,
  companies,
  contacts,
  dealHistory,
  deals,
  funnels,
  roles,
  stageRequirements,
  stages,
  teams,
  tenants,
  users,
} from './schema.js';

const AVANT = 'tenant-avant';
const BETA = 'tenant-beta';

const catalog = [
  { key: 'contato_validado', label: 'Contato decisor validado' },
  { key: 'cnpj_ativo', label: 'CNPJ & cadastro fiscal conferidos' },
  { key: 'proposta_enviada', label: 'Proposta comercial enviada' },
  { key: 'analise_credito', label: 'Análise de crédito aprovada' },
] as const;

const tenantRows: (typeof tenants.$inferInsert)[] = [
  { id: AVANT, name: 'Avant Operação', createdAt: '2026-01-02T09:00:00.000Z' },
  { id: BETA, name: 'Beta Negócios', createdAt: '2026-02-02T09:00:00.000Z' },
];

const teamRows: (typeof teams.$inferInsert)[] = [
  { id: 'team-sul', tenantId: AVANT, name: 'Comercial Sul' },
  { id: 'team-exp', tenantId: AVANT, name: 'Expansão & Carteira' },
  { id: 'team-beta', tenantId: BETA, name: 'Comercial Beta' },
];

const roleRows: (typeof roles.$inferInsert)[] = [
  {
    id: 'r-owner',
    tenantId: AVANT,
    name: 'Dono (OWNER)',
    level: 4,
    dataScope: 'ALL',
    permissions: [...permissions],
  },
  {
    id: 'r-admin',
    tenantId: AVANT,
    name: 'Administrador',
    level: 3,
    dataScope: 'ALL',
    permissions: permissions.filter((permission) => permission !== 'tenant.billing'),
  },
  {
    id: 'r-manager',
    tenantId: AVANT,
    name: 'Gerente de Equipe',
    level: 2,
    dataScope: 'TEAM',
    permissions: [
      'vendas.create',
      'vendas.archive',
      'vendas.funnels',
      'vendas.exportCsv',
      'tarefas.self',
      'tarefas.manage',
      'financeiro.view',
      'equipe.view',
      'equipe.manage',
    ],
  },
  {
    id: 'r-collab',
    tenantId: AVANT,
    name: 'Colaborador',
    level: 1,
    dataScope: 'OWN',
    permissions: ['vendas.create', 'tarefas.self', 'vendas.exportCsv'],
  },
  {
    id: 'beta-r-owner',
    tenantId: BETA,
    name: 'Dono (OWNER)',
    level: 4,
    dataScope: 'ALL',
    permissions: [...permissions],
  },
  {
    id: 'beta-r-admin',
    tenantId: BETA,
    name: 'Administrador',
    level: 3,
    dataScope: 'ALL',
    permissions: permissions.filter((permission) => permission !== 'tenant.billing'),
  },
  {
    id: 'beta-r-manager',
    tenantId: BETA,
    name: 'Gerente de Equipe',
    level: 2,
    dataScope: 'TEAM',
    permissions: [
      'vendas.create',
      'vendas.archive',
      'vendas.funnels',
      'vendas.exportCsv',
      'tarefas.self',
      'tarefas.manage',
      'financeiro.view',
      'equipe.view',
      'equipe.manage',
    ],
  },
  {
    id: 'beta-r-collab',
    tenantId: BETA,
    name: 'Colaborador',
    level: 1,
    dataScope: 'OWN',
    permissions: ['vendas.create', 'tarefas.self', 'vendas.exportCsv'],
  },
];

const companyRows: (typeof companies.$inferInsert)[] = [
  { id: 'pj-1', tenantId: AVANT, razao: 'Alpha Logística Ltda', cnpj: '14.220.910/0001-42', segment: 'Logística' },
  { id: 'pj-2', tenantId: AVANT, razao: 'Vértice Distribuidora S.A.', cnpj: '19.004.772/0001-05', segment: 'Distribuição' },
  { id: 'pj-3', tenantId: AVANT, razao: 'Grupo Horizonte Varejo S.A.', cnpj: '08.912.330/0001-19', segment: 'Varejo' },
  { id: 'pj-4', tenantId: AVANT, razao: 'Metalúrgica Araucária Ltda', cnpj: '21.339.100/0001-74', segment: 'Indústria' },
  { id: 'pj-5', tenantId: AVANT, razao: 'NorteFarma Distribuição Ltda', cnpj: '29.401.112/0001-88', segment: 'Farmacêutico' },
  { id: 'pj-6', tenantId: AVANT, razao: 'Construtora Aliança S.A.', cnpj: '05.774.221/0001-10', segment: 'Construção' },
  { id: 'beta-pj-1', tenantId: BETA, razao: 'Beta Serviços Ltda', cnpj: '42.118.730/0001-60', segment: 'Serviços' },
];

const contactRows: (typeof contacts.$inferInsert)[] = [
  {
    id: 'c-1',
    tenantId: AVANT,
    companyPjId: 'pj-1',
    ownerId: 'm-lucas',
    name: 'Roberto Prado',
    roleTitle: 'Dir. Operações',
    email: 'roberto@alphalog.com.br',
    phone: '(41) 99812-4410',
    type: 'Lead',
  },
  {
    id: 'c-2',
    tenantId: AVANT,
    companyPjId: 'pj-2',
    ownerId: 'm-mariana',
    name: 'Fernanda Dias',
    roleTitle: 'Head de TI',
    email: 'fernanda@vertice.com.br',
    phone: '(11) 98421-9003',
    type: 'Lead',
  },
  {
    id: 'c-3',
    tenantId: AVANT,
    companyPjId: 'pj-3',
    ownerId: 'm-rafael',
    name: 'Eduardo Lima',
    roleTitle: 'VP Comercial',
    email: 'eduardo@horizonte.com.br',
    phone: '(31) 99102-3311',
    type: 'Lead',
  },
  {
    id: 'c-4',
    tenantId: AVANT,
    companyPjId: 'pj-4',
    ownerId: 'm-lucas',
    name: 'Sérgio Teixeira',
    roleTitle: 'Ger. Industrial',
    email: 'sergio@araucaria.ind.br',
    phone: '(41) 99200-1182',
    type: 'Lead',
  },
  {
    id: 'c-5',
    tenantId: AVANT,
    companyPjId: 'pj-5',
    ownerId: 'm-bruno',
    name: 'Patrícia Gomes',
    roleTitle: 'CFO',
    email: 'patricia@nortefarma.com.br',
    phone: '(91) 98114-5520',
    type: 'Cliente',
  },
  {
    id: 'c-6',
    tenantId: AVANT,
    companyPjId: 'pj-6',
    ownerId: 'm-rafael',
    name: 'Juliana Vaz',
    roleTitle: 'Diretora Executiva',
    email: 'juliana@alianca.eng.br',
    phone: '(11) 99301-7744',
    type: 'Cliente',
  },
  {
    id: 'beta-c-1',
    tenantId: BETA,
    companyPjId: 'beta-pj-1',
    ownerId: 'beta-beatriz',
    name: 'Camila Nogueira',
    roleTitle: 'Diretora Comercial',
    email: 'camila@betaservicos.com.br',
    phone: '(51) 99820-4412',
    type: 'Lead',
  },
];

const funnelRows: (typeof funnels.$inferInsert)[] = [
  { id: 'f-regiao', tenantId: AVANT, name: 'Comercial Região', dot: '#7C3AED' },
  { id: 'f-expansao', tenantId: AVANT, name: 'Expansão & Carteira', dot: '#EC4899' },
  { id: 'beta-f-comercial', tenantId: BETA, name: 'Comercial Beta', dot: '#2563EB' },
];

const stageRows: (typeof stages.$inferInsert)[] = [
  { id: 'st-1', tenantId: AVANT, funnelId: 'f-regiao', name: 'Prospecção', position: 0 },
  { id: 'st-2', tenantId: AVANT, funnelId: 'f-regiao', name: 'Diagnóstico', position: 1 },
  { id: 'st-3', tenantId: AVANT, funnelId: 'f-regiao', name: 'Proposta Enviada', position: 2 },
  { id: 'st-4', tenantId: AVANT, funnelId: 'f-regiao', name: 'Fechamento', position: 3 },
  { id: 'ex-1', tenantId: AVANT, funnelId: 'f-expansao', name: 'Mapeamento', position: 0 },
  { id: 'ex-2', tenantId: AVANT, funnelId: 'f-expansao', name: 'Negociação', position: 1 },
  { id: 'ex-3', tenantId: AVANT, funnelId: 'f-expansao', name: 'Contrato', position: 2 },
  { id: 'beta-st-1', tenantId: BETA, funnelId: 'beta-f-comercial', name: 'Prospecção', position: 0 },
  { id: 'beta-st-2', tenantId: BETA, funnelId: 'beta-f-comercial', name: 'Diagnóstico', position: 1 },
  { id: 'beta-st-3', tenantId: BETA, funnelId: 'beta-f-comercial', name: 'Proposta Enviada', position: 2 },
  { id: 'beta-st-4', tenantId: BETA, funnelId: 'beta-f-comercial', name: 'Fechamento', position: 3 },
];

const requirementRows: (typeof stageRequirements.$inferInsert)[] = [
  { tenantId: AVANT, stageId: 'st-2', key: 'contato_validado', label: catalog[0].label, position: 0 },
  { tenantId: AVANT, stageId: 'st-3', key: 'contato_validado', label: catalog[0].label, position: 0 },
  { tenantId: AVANT, stageId: 'st-3', key: 'proposta_enviada', label: catalog[2].label, position: 1 },
  { tenantId: AVANT, stageId: 'st-4', key: 'contato_validado', label: catalog[0].label, position: 0 },
  { tenantId: AVANT, stageId: 'st-4', key: 'proposta_enviada', label: catalog[2].label, position: 1 },
  { tenantId: AVANT, stageId: 'st-4', key: 'analise_credito', label: catalog[3].label, position: 2 },
  { tenantId: AVANT, stageId: 'ex-2', key: 'contato_validado', label: catalog[0].label, position: 0 },
  { tenantId: AVANT, stageId: 'ex-3', key: 'proposta_enviada', label: catalog[2].label, position: 0 },
  { tenantId: BETA, stageId: 'beta-st-2', key: 'contato_validado', label: catalog[0].label, position: 0 },
  { tenantId: BETA, stageId: 'beta-st-3', key: 'contato_validado', label: catalog[0].label, position: 0 },
  { tenantId: BETA, stageId: 'beta-st-3', key: 'proposta_enviada', label: catalog[2].label, position: 1 },
  { tenantId: BETA, stageId: 'beta-st-4', key: 'contato_validado', label: catalog[0].label, position: 0 },
  { tenantId: BETA, stageId: 'beta-st-4', key: 'proposta_enviada', label: catalog[2].label, position: 1 },
  { tenantId: BETA, stageId: 'beta-st-4', key: 'analise_credito', label: catalog[3].label, position: 2 },
];

const dealRows: (typeof deals.$inferInsert)[] = [
  {
    id: 'd-101',
    tenantId: AVANT,
    funnelId: 'f-regiao',
    stageId: 'st-1',
    contactId: 'c-1',
    ownerId: 'm-lucas',
    title: 'Contrato Implantação Frota Sul',
    valueCents: 4_800_000,
    stalledDays: 4,
    finStatus: 'QUENTE',
    status: 'OPEN',
    channel: 'Indicação',
    createdAt: '2026-11-18T09:02:10.000Z',
    closedAt: null,
  },
  {
    id: 'd-102',
    tenantId: AVANT,
    funnelId: 'f-regiao',
    stageId: 'st-2',
    contactId: 'c-2',
    ownerId: 'm-mariana',
    title: 'Contrato Migração CRM Regional',
    valueCents: 2_950_000,
    stalledDays: 1,
    finStatus: 'EM ANÁLISE',
    status: 'OPEN',
    channel: 'Orgânico',
    createdAt: '2026-08-10T14:00:00.000Z',
    closedAt: null,
  },
  {
    id: 'd-103',
    tenantId: AVANT,
    funnelId: 'f-regiao',
    stageId: 'st-3',
    contactId: 'c-3',
    ownerId: 'm-rafael',
    title: 'Contrato Multi-Unidades Horizonte',
    valueCents: 8_400_000,
    stalledDays: 5,
    finStatus: 'QUENTE',
    status: 'OPEN',
    channel: 'Outbound',
    createdAt: '2026-04-15T10:00:00.000Z',
    closedAt: null,
  },
  {
    id: 'd-104',
    tenantId: AVANT,
    funnelId: 'f-regiao',
    stageId: 'st-2',
    contactId: 'c-4',
    ownerId: 'm-lucas',
    title: 'Expansão Unidade Curitiba',
    valueCents: 3_600_000,
    stalledDays: 0,
    finStatus: 'NOVO',
    status: 'OPEN',
    channel: 'Indicação',
    createdAt: '2026-09-23T09:05:11.000Z',
    closedAt: null,
  },
  {
    id: 'd-105',
    tenantId: AVANT,
    funnelId: 'f-regiao',
    stageId: 'st-4',
    contactId: 'c-5',
    ownerId: 'm-bruno',
    title: 'Contrato Anual NorteFarma',
    valueCents: 6_200_000,
    stalledDays: 2,
    finStatus: 'FATURADO',
    status: 'WON',
    channel: 'Parceiro',
    createdAt: '2026-10-05T11:30:00.000Z',
    closedAt: '2026-11-22T17:45:00.000Z',
  },
  {
    id: 'd-201',
    tenantId: AVANT,
    funnelId: 'f-expansao',
    stageId: 'ex-2',
    contactId: 'c-6',
    ownerId: 'm-rafael',
    title: 'Aditivo +15 Licenças Aliança',
    valueCents: 4_100_000,
    stalledDays: 3,
    finStatus: 'QUENTE',
    status: 'OPEN',
    channel: 'Direto',
    createdAt: '2026-06-19T09:40:00.000Z',
    closedAt: null,
  },
  {
    id: 'd-202',
    tenantId: AVANT,
    funnelId: 'f-regiao',
    stageId: 'st-4',
    contactId: 'c-6',
    ownerId: 'm-rafael',
    title: 'Implantação Base Aliança (2025)',
    valueCents: 5_400_000,
    stalledDays: 0,
    finStatus: 'FATURADO',
    status: 'WON',
    channel: 'Evento',
    createdAt: '2026-01-08T10:15:00.000Z',
    closedAt: '2026-02-12T16:20:00.000Z',
  },
  {
    id: 'd-106',
    tenantId: AVANT,
    funnelId: 'f-regiao',
    stageId: 'st-1',
    contactId: 'c-3',
    ownerId: 'm-rafael',
    title: 'Projeto Piloto Horizonte',
    valueCents: 1_900_000,
    stalledDays: 8,
    finStatus: 'MORNO',
    status: 'ARCHIVED',
    channel: 'Orgânico',
    createdAt: '2026-03-02T13:30:00.000Z',
    closedAt: '2026-03-14T18:10:00.000Z',
  },
  {
    id: 'd-beta-1',
    tenantId: BETA,
    funnelId: 'beta-f-comercial',
    stageId: 'beta-st-1',
    contactId: 'beta-c-1',
    ownerId: 'beta-beatriz',
    title: 'Implantação CRM Beta Serviços',
    valueCents: 2_750_000,
    stalledDays: 2,
    finStatus: 'NOVO',
    status: 'OPEN',
    channel: 'Direto',
    createdAt: '2026-07-08T10:00:00.000Z',
    closedAt: null,
  },
];

const historyRows: (typeof dealHistory.$inferInsert)[] = [
  {
    id: 'h-1',
    tenantId: AVANT,
    dealId: 'd-101',
    at: '2026-11-18T09:02:10.000Z',
    actorId: 'm-rafael',
    actor: 'Rafael Costa',
    actorRole: 'Gerente de Equipe',
    type: 'CREATE',
    summary: 'Criou o negócio (contrato)',
    detail: 'Iniciado em Prospecção para Roberto Prado (R$ 48.000)',
  },
  {
    id: 'h-2',
    tenantId: AVANT,
    dealId: 'd-101',
    at: '2026-11-22T11:15:04.000Z',
    actorId: 'm-lucas',
    actor: 'Lucas Ribeiro',
    actorRole: 'Colaborador',
    type: 'CHECKLIST',
    summary: 'Concluiu item de checklist',
    detail: '"Contato decisor validado" marcado como concluído',
  },
  {
    id: 'h-3',
    tenantId: AVANT,
    dealId: 'd-101',
    at: '2026-11-22T16:40:12.000Z',
    actorId: 'm-lucas',
    actor: 'Lucas Ribeiro',
    actorRole: 'Colaborador',
    type: 'NOTE',
    summary: 'Adicionou nota comercial',
    detail: '"Decisor pediu comparativo de SLA até sexta-feira."',
  },
  {
    id: 'h-201',
    tenantId: AVANT,
    dealId: 'd-102',
    at: '2026-08-10T14:00:00.000Z',
    actorId: 'm-mariana',
    actor: 'Mariana Silva',
    actorRole: 'Colaborador',
    type: 'CREATE',
    summary: 'Criou o negócio (contrato)',
    detail: 'Iniciado em Prospecção (R$ 29.500)',
  },
  {
    id: 'h-202',
    tenantId: AVANT,
    dealId: 'd-102',
    at: '2026-08-11T10:15:30.000Z',
    actorId: 'm-mariana',
    actor: 'Mariana Silva',
    actorRole: 'Colaborador',
    type: 'STAGE',
    summary: 'Moveu etapa do funil',
    detail: 'Prospecção → Diagnóstico',
  },
  {
    id: 'h-301',
    tenantId: AVANT,
    dealId: 'd-103',
    at: '2026-04-15T10:00:00.000Z',
    actorId: 'm-rafael',
    actor: 'Rafael Costa',
    actorRole: 'Gerente de Equipe',
    type: 'CREATE',
    summary: 'Criou o negócio (contrato)',
    detail: 'Valor inicial R$ 84.000',
  },
  {
    id: 'h-302',
    tenantId: AVANT,
    dealId: 'd-103',
    at: '2026-04-17T15:20:09.000Z',
    actorId: 'm-rafael',
    actor: 'Rafael Costa',
    actorRole: 'Gerente de Equipe',
    type: 'STAGE',
    summary: 'Moveu etapa do funil',
    detail: 'Diagnóstico → Proposta Enviada',
  },
  {
    id: 'h-401',
    tenantId: AVANT,
    dealId: 'd-104',
    at: '2026-09-23T09:05:11.000Z',
    actorId: 'm-lucas',
    actor: 'Lucas Ribeiro',
    actorRole: 'Colaborador',
    type: 'CREATE',
    summary: 'Criou o negócio (contrato)',
    detail: 'Etapa Diagnóstico · R$ 36.000',
  },
  {
    id: 'h-502',
    tenantId: AVANT,
    dealId: 'd-105',
    at: '2026-11-22T17:45:00.000Z',
    actorId: 'm-bruno',
    actor: 'Bruno Alves',
    actorRole: 'Colaborador',
    type: 'OUTCOME',
    summary: 'Contrato Ganho',
    detail: 'Patrícia Gomes consolidada como Cliente',
  },
  {
    id: 'h-701',
    tenantId: AVANT,
    dealId: 'd-201',
    at: '2026-06-19T09:40:00.000Z',
    actorId: 'm-rafael',
    actor: 'Rafael Costa',
    actorRole: 'Gerente de Equipe',
    type: 'STAGE',
    summary: 'Moveu etapa do funil',
    detail: 'Mapeamento → Negociação',
  },
  {
    id: 'h-801',
    tenantId: AVANT,
    dealId: 'd-202',
    at: '2026-02-12T16:20:00.000Z',
    actorId: 'm-rafael',
    actor: 'Rafael Costa',
    actorRole: 'Gerente de Equipe',
    type: 'OUTCOME',
    summary: 'Contrato Ganho',
    detail: 'Juliana Vaz promovida para Cliente',
  },
  {
    id: 'h-601',
    tenantId: AVANT,
    dealId: 'd-106',
    at: '2026-03-14T18:10:00.000Z',
    actorId: 'm-rafael',
    actor: 'Rafael Costa',
    actorRole: 'Gerente de Equipe',
    type: 'OUTCOME',
    summary: 'Arquivou contrato',
    detail: 'Status OPEN → ARCHIVED',
  },
  {
    id: 'beta-h-1',
    tenantId: BETA,
    dealId: 'd-beta-1',
    at: '2026-07-08T10:00:00.000Z',
    actorId: 'beta-beatriz',
    actor: 'Beatriz Lima',
    actorRole: 'Dono (OWNER)',
    type: 'CREATE',
    summary: 'Criou o negócio (contrato)',
    detail: 'Iniciado em Prospecção para Camila Nogueira (R$ 27.500)',
  },
];

function buildChecklist(
  tenantId: string,
  dealId: string,
  completed: readonly string[],
): (typeof checklistItems.$inferInsert)[] {
  return catalog.map((item, position) => ({
    tenantId,
    dealId,
    key: item.key,
    label: item.label,
    done: completed.includes(item.key),
    position,
  }));
}

function demoPassword(): string {
  const configured = process.env.SEED_DEMO_PASSWORD;
  if (configured) return configured;
  const environment = process.env.NODE_ENV ?? 'development';
  if (environment === 'development' || environment === 'test') return 'avant2026';
  throw new Error('SEED_DEMO_PASSWORD é obrigatório fora de development/test.');
}

export async function seedDatabase(db: AppDatabase): Promise<void> {
  const passwordHash = await hashPassword(demoPassword());
  const userRows: (typeof users.$inferInsert)[] = [
    {
      id: 'm-carla',
      tenantId: AVANT,
      teamId: 'team-sul',
      roleId: 'r-owner',
      email: 'carla@avant.com.br',
      name: 'Carla Mendes',
      initials: 'CM',
      color: '#16181B',
      isSuperAdmin: true,
      passwordHash,
    },
    {
      id: 'm-rafael',
      tenantId: AVANT,
      teamId: 'team-sul',
      roleId: 'r-manager',
      email: 'rafael@avant.com.br',
      name: 'Rafael Costa',
      initials: 'RC',
      color: '#FA541C',
      isSuperAdmin: false,
      passwordHash,
    },
    {
      id: 'm-lucas',
      tenantId: AVANT,
      teamId: 'team-sul',
      roleId: 'r-collab',
      email: 'lucas@avant.com.br',
      name: 'Lucas Ribeiro',
      initials: 'LR',
      color: '#2563EB',
      isSuperAdmin: false,
      passwordHash,
    },
    {
      id: 'm-mariana',
      tenantId: AVANT,
      teamId: 'team-sul',
      roleId: 'r-collab',
      email: 'mariana@avant.com.br',
      name: 'Mariana Silva',
      initials: 'MS',
      color: '#059669',
      isSuperAdmin: false,
      passwordHash,
    },
    {
      id: 'm-bruno',
      tenantId: AVANT,
      teamId: 'team-exp',
      roleId: 'r-collab',
      email: 'bruno@avant.com.br',
      name: 'Bruno Alves',
      initials: 'BA',
      color: '#7C3AED',
      isSuperAdmin: false,
      passwordHash,
    },
    {
      id: 'beta-beatriz',
      tenantId: BETA,
      teamId: 'team-beta',
      roleId: 'beta-r-owner',
      email: 'beatriz@beta.com.br',
      name: 'Beatriz Lima',
      initials: 'BL',
      color: '#0F766E',
      isSuperAdmin: false,
      passwordHash,
    },
  ];

  const catalogRows = [AVANT, BETA].flatMap((tenantId) =>
    catalog.map((item, position) => ({ tenantId, ...item, position })),
  );
  const checklistRows = [
    ...buildChecklist(AVANT, 'd-101', ['contato_validado', 'cnpj_ativo']),
    ...buildChecklist(AVANT, 'd-102', ['contato_validado']),
    ...buildChecklist(AVANT, 'd-103', ['contato_validado', 'cnpj_ativo', 'proposta_enviada']),
    ...buildChecklist(AVANT, 'd-104', ['contato_validado']),
    ...buildChecklist(AVANT, 'd-105', catalog.map((item) => item.key)),
    ...buildChecklist(AVANT, 'd-201', ['contato_validado', 'cnpj_ativo', 'analise_credito']),
    ...buildChecklist(AVANT, 'd-202', catalog.map((item) => item.key)),
    ...buildChecklist(AVANT, 'd-106', []),
    ...buildChecklist(BETA, 'd-beta-1', ['contato_validado']),
  ];

  db.transaction((tx) => {
    tx.insert(tenants).values(tenantRows).onConflictDoNothing().run();
    tx.insert(teams).values(teamRows).onConflictDoNothing().run();
    tx.insert(roles).values(roleRows).onConflictDoNothing().run();
    tx.insert(users).values(userRows).onConflictDoNothing().run();
    tx.insert(companies).values(companyRows).onConflictDoNothing().run();
    tx.insert(contacts).values(contactRows).onConflictDoNothing().run();
    tx.insert(funnels).values(funnelRows).onConflictDoNothing().run();
    tx.insert(stages).values(stageRows).onConflictDoNothing().run();
    tx.insert(checklistCatalog).values(catalogRows).onConflictDoNothing().run();
    tx.insert(stageRequirements).values(requirementRows).onConflictDoNothing().run();
    tx.insert(deals).values(dealRows).onConflictDoNothing().run();
    tx.insert(checklistItems).values(checklistRows).onConflictDoNothing().run();
    tx.insert(dealHistory).values(historyRows).onConflictDoNothing().run();
  });
}

async function run(): Promise<void> {
  const db = createDatabase();
  try {
    await seedDatabase(db);
  } finally {
    db.$client.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await run();
}
