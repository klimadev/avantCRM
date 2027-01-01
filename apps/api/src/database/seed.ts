import { permissions } from '@avantcrm/contracts';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { sql } from 'drizzle-orm';
import { hashPassword } from '../auth/password.js';
import { createDatabase, type AppDatabase } from './database.js';
import { ensureRolePresets } from './role-presets.js';
import {
  auditLogs,
  checklistCatalog,
  checklistItems,
  companies,
  contacts,
  dealHistory,
  dealNotes,
  dealProducts,
  deals,
  funnels,
  invites,
  notifications,
  platformInvoices,
  products,
  roles,
  stageRequirements,
  stages,
  taskSubtasks,
  tasks,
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
  {
    id: AVANT,
    name: 'Avant Operação',
    cnpj: '04.128.730/0001-60',
    ownerName: 'Carla Mendes',
    plan: 'Enterprise',
    mrrCents: 489_900,
    status: 'EM DIA',
    trialDays: 0,
    maxUsers: 25,
    maxDeals: 500,
    maxFunnels: 5,
    maxApiCalls: 50_000,
    modules: { financeiro: true, equipe: true, exportCsv: true },
    createdAt: '2026-01-02T09:00:00.000Z',
  },
  {
    id: BETA,
    name: 'Beta Negócios',
    cnpj: '12.447.205/0001-83',
    ownerName: 'Beatriz Lima',
    plan: 'Starter',
    mrrCents: 149_900,
    status: 'TRIAL',
    trialDays: 14,
    maxUsers: 5,
    maxDeals: 50,
    maxFunnels: 2,
    maxApiCalls: 5_000,
    modules: { financeiro: false, equipe: true, exportCsv: true },
    createdAt: '2026-02-02T09:00:00.000Z',
  },
];

const teamRows: (typeof teams.$inferInsert)[] = [
  {
    id: 'team-sul',
    tenantId: AVANT,
    name: 'Comercial Sul',
    desc: 'Vendas e relacionamento comercial na região Sul',
    color: '#FA541C',
    managerId: 'm-rafael',
  },
  {
    id: 'team-exp',
    tenantId: AVANT,
    name: 'Expansão & Carteira',
    desc: 'Expansão de contas e carteiras estratégica',
    color: '#7C3AED',
    managerId: 'm-carla',
  },
  {
    id: 'team-beta',
    tenantId: BETA,
    name: 'Comercial Beta',
    desc: 'Equipe comercial da Beta Negócios',
    color: '#2563EB',
    managerId: 'beta-beatriz',
  },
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
      'campaigns.view',
      'campaigns.manage',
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
    permissions: ['vendas.create', 'tarefas.self', 'vendas.exportCsv', 'campaigns.view'],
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
      'campaigns.view',
      'campaigns.manage',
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
    permissions: ['vendas.create', 'tarefas.self', 'vendas.exportCsv', 'campaigns.view'],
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

const productRows: (typeof products.$inferInsert)[] = [
  { id: 'prod-crm-business', tenantId: AVANT, name: 'Avant CRM Business', priceCents: 249_900, active: true },
  { id: 'prod-implantacao', tenantId: AVANT, name: 'Implantação assistida', priceCents: 185_000, active: true },
  { id: 'prod-suporte-premium', tenantId: AVANT, name: 'Suporte Premium 24h', priceCents: 79_900, active: true },
  { id: 'prod-integracao', tenantId: AVANT, name: 'Pacote de integrações', priceCents: 139_900, active: true },
];

const dealProductRows: (typeof dealProducts.$inferInsert)[] = [
  { id: 'dp-101-1', tenantId: AVANT, dealId: 'd-101', productId: 'prod-crm-business', name: 'Avant CRM Business', priceCents: 249_900 },
  { id: 'dp-101-2', tenantId: AVANT, dealId: 'd-101', productId: 'prod-implantacao', name: 'Implantação assistida', priceCents: 185_000 },
  { id: 'dp-102-1', tenantId: AVANT, dealId: 'd-102', productId: 'prod-crm-business', name: 'Avant CRM Business', priceCents: 249_900 },
  { id: 'dp-102-2', tenantId: AVANT, dealId: 'd-102', productId: 'prod-integracao', name: 'Pacote de integrações', priceCents: 139_900 },
  { id: 'dp-103-1', tenantId: AVANT, dealId: 'd-103', productId: 'prod-crm-business', name: 'Avant CRM Business', priceCents: 249_900 },
  { id: 'dp-103-2', tenantId: AVANT, dealId: 'd-103', productId: 'prod-suporte-premium', name: 'Suporte Premium 24h', priceCents: 79_900 },
];

const dealNoteRows: (typeof dealNotes.$inferInsert)[] = [
  {
    id: 'note-101-1',
    tenantId: AVANT,
    dealId: 'd-101',
    authorId: 'm-lucas',
    author: 'Lucas Ribeiro',
    text: 'Roberto confirmou a abertura da planilha de frota. Enviei o comparativo de SLA solicitado para validação interna.',
    at: '2026-11-22T16:40:12.000Z',
  },
  {
    id: 'note-102-1',
    tenantId: AVANT,
    dealId: 'd-102',
    authorId: 'm-mariana',
    author: 'Mariana Silva',
    text: 'Fernanda atendeu a reunião de diagnóstico. O principal requisito é integração com o ERP regional.',
    at: '2026-08-11T10:15:30.000Z',
  },
  {
    id: 'note-103-1',
    tenantId: AVANT,
    dealId: 'd-103',
    authorId: 'm-rafael',
    author: 'Rafael Costa',
    text: 'Eduardo aprovou a proposta multiunidades. A área financeira validará a condição de pagamento antes do fechamento.',
    at: '2026-04-17T15:20:09.000Z',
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
  // Seed é ferramenta de desenvolvimento/demonstração: nunca roda em produção
  // por acidente (exige autorização explícita para ambientes de demo).
  if (process.env.NODE_ENV === 'production' && process.env.SEED_ALLOW_PRODUCTION !== 'true') {
    throw new Error('Seed de demonstração bloqueado em produção (defina SEED_ALLOW_PRODUCTION=true para autorizar).');
  }
  const passwordHash = await hashPassword(demoPassword());
  const now = new Date();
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
      managerId: null,
      lastLoginAt: new Date(now.getTime() - 4 * 60_000).toISOString(),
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
      managerId: 'm-carla',
      lastLoginAt: new Date(now.getTime() - 8 * 60_000).toISOString(),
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
      managerId: 'm-rafael',
      lastLoginAt: new Date(now.getTime() - 3 * 3_600_000).toISOString(),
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
      managerId: 'm-rafael',
      lastLoginAt: new Date(now.getTime() - 86_400_000).toISOString(),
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
      managerId: 'm-carla',
      lastLoginAt: new Date(now.getTime() - 8 * 86_400_000).toISOString(),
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
      managerId: null,
      lastLoginAt: new Date(now.getTime() - 2 * 86_400_000).toISOString(),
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

  const today = now.toISOString().slice(0, 10);
  const tomorrow = new Date(now.getTime() + 86_400_000).toISOString().slice(0, 10);
  const taskRows: (typeof tasks.$inferInsert)[] = [
    { id: 'task-01', tenantId: AVANT, title: 'Revisar proposta da Alpha Logística', notes: 'Conferir margem e condições do aditivo.', priority: 'Alta', assigneeId: 'm-lucas', dealId: 'd-101', group: 'Em Execução Hoje', scheduledDate: today, startHour: 8, durationMinutes: 60, elapsedSeconds: 1_800, runningSince: null, done: false, createdById: 'm-rafael', createdAt: new Date(now.getTime() - 2 * 3_600_000).toISOString() },
    { id: 'task-02', tenantId: AVANT, title: 'Levantar requisitos de integração', notes: 'Mapear campos do ERP e responsável técnico.', priority: 'Média', assigneeId: 'm-lucas', dealId: 'd-102', group: 'Em Execução Hoje', scheduledDate: today, startHour: 10, durationMinutes: 90, elapsedSeconds: 2_400, runningSince: null, done: false, createdById: 'm-mariana', createdAt: new Date(now.getTime() - 26 * 3_600_000).toISOString() },
    { id: 'task-03', tenantId: AVANT, title: 'Acompanhar homologação multiunidades', notes: '', priority: 'Alta', assigneeId: 'm-rafael', dealId: 'd-103', group: 'Em Execução Hoje', scheduledDate: today, startHour: 9, durationMinutes: 120, elapsedSeconds: 3_600, runningSince: null, done: false, createdById: 'm-carla', createdAt: new Date(now.getTime() - 4 * 3_600_000).toISOString() },
    { id: 'task-04', tenantId: AVANT, title: 'Fechar documentação da NorteFarma', notes: 'Registrar acessos e rotina de suporte.', priority: 'Média', assigneeId: 'm-bruno', dealId: 'd-105', group: 'Em Execução Hoje', scheduledDate: today, startHour: 11, durationMinutes: 60, elapsedSeconds: 900, runningSince: null, done: false, createdById: 'm-carla', createdAt: new Date(now.getTime() - 30 * 3_600_000).toISOString() },
    { id: 'task-05', tenantId: AVANT, title: 'Revisar forecast do time Sul', notes: 'Conferir pipeline e riscos da semana.', priority: 'Alta', assigneeId: 'm-rafael', dealId: null, group: 'Liderança e SLA', scheduledDate: today, startHour: 14, durationMinutes: 45, elapsedSeconds: 0, runningSince: null, done: false, createdById: 'm-carla', createdAt: new Date(now.getTime() - 5 * 3_600_000).toISOString() },
    { id: 'task-06', tenantId: AVANT, title: 'Atualizar política comercial', notes: '', priority: 'Baixa', assigneeId: 'm-carla', dealId: null, group: 'Liderança e SLA', scheduledDate: today, startHour: 16, durationMinutes: 60, elapsedSeconds: 0, runningSince: null, done: false, createdById: 'm-carla', createdAt: new Date(now.getTime() - 6 * 3_600_000).toISOString() },
    { id: 'task-07', tenantId: AVANT, title: 'Enviar resumo executivo para a diretoria', notes: 'Destacar receita, conversão e principais riscos.', priority: 'Alta', assigneeId: 'm-mariana', dealId: null, group: 'Liderança e SLA', scheduledDate: today, startHour: 17, durationMinutes: 60, elapsedSeconds: 1_200, runningSince: null, done: false, createdById: 'm-carla', createdAt: new Date(now.getTime() - 8 * 3_600_000).toISOString() },
    { id: 'task-08', tenantId: AVANT, title: 'Planejar expansão de carteira Aliança', notes: 'Listar oportunidades das unidades inativas.', priority: 'Média', assigneeId: 'm-bruno', dealId: 'd-201', group: 'Backlog da Semana', scheduledDate: today, startHour: 18, durationMinutes: 90, elapsedSeconds: 0, runningSince: null, done: false, createdById: 'm-rafael', createdAt: new Date(now.getTime() - 32 * 3_600_000).toISOString() },
    { id: 'task-09', tenantId: AVANT, title: 'Contato de follow-up Horizonte', notes: '', priority: 'Média', assigneeId: 'm-rafael', dealId: 'd-103', group: 'Em Execução Hoje', scheduledDate: tomorrow, startHour: 8, durationMinutes: 30, elapsedSeconds: 0, runningSince: null, done: false, createdById: 'm-carla', createdAt: new Date(now.getTime() - 3 * 3_600_000).toISOString() },
    { id: 'task-10', tenantId: AVANT, title: 'Demo do módulo de SLA', notes: 'Preparar roteiro para a equipe da Alpha.', priority: 'Baixa', assigneeId: 'm-lucas', dealId: 'd-101', group: 'Em Execução Hoje', scheduledDate: tomorrow, startHour: 9, durationMinutes: 60, elapsedSeconds: 0, runningSince: null, done: false, createdById: 'm-rafael', createdAt: new Date(now.getTime() - 4 * 3_600_000).toISOString() },
    { id: 'task-11', tenantId: AVANT, title: 'Validar dados de faturamento da Beta', notes: 'Conferir a distinção entre receita prevista e faturada.', priority: 'Média', assigneeId: 'm-carla', dealId: null, group: 'Backlog da Semana', scheduledDate: tomorrow, startHour: 11, durationMinutes: 60, elapsedSeconds: 0, runningSince: null, done: false, createdById: 'm-carla', createdAt: new Date(now.getTime() - 7 * 3_600_000).toISOString() },
    { id: 'task-12', tenantId: AVANT, title: 'Renovar assinatura do suporte premium', notes: '', priority: 'Baixa', assigneeId: 'm-bruno', dealId: 'd-105', group: 'Backlog da Semana', scheduledDate: tomorrow, startHour: 13, durationMinutes: 45, elapsedSeconds: 0, runningSince: null, done: false, createdById: 'm-rafael', createdAt: new Date(now.getTime() - 36 * 3_600_000).toISOString() },
    { id: 'task-13', tenantId: AVANT, title: 'Responder questionário de implantação', notes: 'Consolidar respostas do decisor.', priority: 'Alta', assigneeId: 'm-mariana', dealId: 'd-102', group: 'Em Execução Hoje', scheduledDate: tomorrow, startHour: 15, durationMinutes: 60, elapsedSeconds: 0, runningSince: null, done: false, createdById: 'm-rafael', createdAt: new Date(now.getTime() - 9 * 3_600_000).toISOString() },
    { id: 'task-14', tenantId: AVANT, title: 'Auditar acessos da equipe de expansão', notes: '', priority: 'Média', assigneeId: 'm-rafael', dealId: null, group: 'Backlog da Semana', scheduledDate: tomorrow, startHour: 16, durationMinutes: 60, elapsedSeconds: 0, runningSince: null, done: false, createdById: 'm-carla', createdAt: new Date(now.getTime() - 12 * 3_600_000).toISOString() },
  ];
  taskRows[0]!.runningSince = now.toISOString();

  const taskSubtaskRows: (typeof taskSubtasks.$inferInsert)[] = [
    { id: 'subtask-01-1', taskId: 'task-01', text: 'Revisar tabela de preços', done: true, position: 0 },
    { id: 'subtask-01-2', taskId: 'task-01', text: 'Enviar proposta revisada', done: false, position: 1 },
    { id: 'subtask-02-1', taskId: 'task-02', text: 'Listar sistemas envolvidos', done: false, position: 0 },
    { id: 'subtask-02-2', taskId: 'task-02', text: 'Agendar workshop técnico', done: false, position: 1 },
    { id: 'subtask-03-1', taskId: 'task-03', text: 'Validar ambiente de homologação', done: true, position: 0 },
    { id: 'subtask-03-2', taskId: 'task-03', text: 'Registrar pendências das unidades', done: false, position: 1 },
    { id: 'subtask-04-1', taskId: 'task-04', text: 'Coletar acessos do cliente', done: true, position: 0 },
    { id: 'subtask-04-2', taskId: 'task-04', text: 'Enviar manual de operação', done: false, position: 1 },
    { id: 'subtask-07-1', taskId: 'task-07', text: 'Consolidar indicadores do funil', done: false, position: 0 },
    { id: 'subtask-09-1', taskId: 'task-09', text: 'Preparar argumentos comerciais', done: false, position: 0 },
    { id: 'subtask-13-1', taskId: 'task-13', text: 'Revisar respostas abertas', done: false, position: 0 },
    { id: 'subtask-14-1', taskId: 'task-14', text: 'Conferir perfis e permissões', done: false, position: 0 },
  ];

  const inviteRows: (typeof invites.$inferInsert)[] = [
    {
      id: 'invite-internal-demo',
      tenantId: AVANT,
      kind: 'INTERNAL',
      token: 'demo-convite-equipe',
      email: 'novo.colaborador@avant.com.br',
      roleId: 'r-collab',
      teamId: 'team-sul',
      plan: null,
      maxUsers: null,
      maxDeals: null,
      maxFunnels: null,
      trialDays: null,
      companyName: null,
      cnpj: null,
      expiresAt: new Date(now.getTime() + 7 * 86_400_000).toISOString(),
      acceptedAt: null,
      createdById: 'm-carla',
      createdAt: new Date(now.getTime() - 3_600_000).toISOString(),
    },
    {
      id: 'invite-company-demo',
      tenantId: AVANT,
      kind: 'COMPANY',
      token: 'demo-convite-empresa',
      email: 'novo.empresa@exemplo.com.br',
      roleId: 'r-owner',
      teamId: null,
      plan: 'Starter',
      maxUsers: 5,
      maxDeals: 50,
      maxFunnels: 2,
      trialDays: 14,
      companyName: 'Empresa Exemplo Ltda',
      cnpj: '52.908.411/0001-27',
      expiresAt: new Date(now.getTime() + 14 * 86_400_000).toISOString(),
      acceptedAt: null,
      createdById: 'm-carla',
      createdAt: new Date(now.getTime() - 7_200_000).toISOString(),
    },
  ];

  const platformInvoiceRows: (typeof platformInvoices.$inferInsert)[] = [
    { id: 'invoice-avant-01', tenantId: AVANT, amountCents: 489_900, status: 'PAGA', issuedAt: new Date(now.getTime() - 150 * 86_400_000).toISOString(), dueAt: new Date(now.getTime() - 135 * 86_400_000).toISOString(), paidAt: new Date(now.getTime() - 137 * 86_400_000).toISOString() },
    { id: 'invoice-avant-02', tenantId: AVANT, amountCents: 489_900, status: 'PAGA', issuedAt: new Date(now.getTime() - 90 * 86_400_000).toISOString(), dueAt: new Date(now.getTime() - 75 * 86_400_000).toISOString(), paidAt: new Date(now.getTime() - 82 * 86_400_000).toISOString() },
    { id: 'invoice-beta-01', tenantId: BETA, amountCents: 149_900, status: 'PENDENTE', issuedAt: new Date(now.getTime() - 18 * 86_400_000).toISOString(), dueAt: new Date(now.getTime() + 12 * 86_400_000).toISOString(), paidAt: null },
    { id: 'invoice-beta-02', tenantId: BETA, amountCents: 149_900, status: 'ATRASADA', issuedAt: new Date(now.getTime() - 48 * 86_400_000).toISOString(), dueAt: new Date(now.getTime() - 18 * 86_400_000).toISOString(), paidAt: null },
  ];

  const auditLogRows: (typeof auditLogs.$inferInsert)[] = [
    { id: 'audit-01', tenantId: AVANT, actorId: 'm-carla', actorName: 'Carla Mendes', action: 'AUTH_LOGIN', detail: 'Acesso realizado com sucesso pelo painel web.', at: new Date(now.getTime() - 4 * 60_000).toISOString() },
    { id: 'audit-02', tenantId: AVANT, actorId: 'm-lucas', actorName: 'Lucas Ribeiro', action: 'DEAL_CREATED', detail: 'Criou o negócio Contrato Implantação Frota Sul.', at: new Date(now.getTime() - 5 * 86_400_000).toISOString() },
    { id: 'audit-03', tenantId: AVANT, actorId: 'm-mariana', actorName: 'Mariana Silva', action: 'DEAL_STAGE_CHANGED', detail: 'Moveu Contrato Migração CRM Regional de Prospecção para Diagnóstico.', at: new Date(now.getTime() - 4 * 86_400_000).toISOString() },
    { id: 'audit-04', tenantId: AVANT, actorId: 'm-lucas', actorName: 'Lucas Ribeiro', action: 'DEAL_CHECKLIST_COMPLETED', detail: 'Concluiu “Contato decisor validado” em Contrato Implantação Frota Sul.', at: new Date(now.getTime() - 3 * 86_400_000).toISOString() },
    { id: 'audit-05', tenantId: AVANT, actorId: 'm-rafael', actorName: 'Rafael Costa', action: 'DEAL_STAGE_CHANGED', detail: 'Moveu Contrato Multi-Unidades Horizonte de Diagnóstico para Proposta Enviada.', at: new Date(now.getTime() - 2 * 86_400_000).toISOString() },
    { id: 'audit-06', tenantId: AVANT, actorId: 'm-bruno', actorName: 'Bruno Alves', action: 'DEAL_CHECKLIST_COMPLETED', detail: 'Concluiu o checklist de fechamento do Contrato Anual NorteFarma.', at: new Date(now.getTime() - 26 * 3_600_000).toISOString() },
    { id: 'audit-07', tenantId: BETA, actorId: 'beta-beatriz', actorName: 'Beatriz Lima', action: 'AUTH_LOGIN', detail: 'Acesso realizado com sucesso pelo painel web.', at: new Date(now.getTime() - 2 * 86_400_000).toISOString() },
    { id: 'audit-08', tenantId: BETA, actorId: 'beta-beatriz', actorName: 'Beatriz Lima', action: 'DEAL_CREATED', detail: 'Criou o negócio Implantação CRM Beta Serviços.', at: new Date(now.getTime() - 10 * 86_400_000).toISOString() },
  ];

  const notificationRows: (typeof notifications.$inferInsert)[] = [
    { id: 'notification-01', tenantId: AVANT, userId: 'm-carla', type: 'TASK', title: 'Tarefa em andamento', body: 'Lucas iniciou “Revisar proposta da Alpha Logística”.', at: new Date(now.getTime() - 12 * 60_000).toISOString(), readAt: null },
    { id: 'notification-02', tenantId: AVANT, userId: 'm-carla', type: 'DEAL', title: 'Negociação avançada', body: 'Contrato Multi-Unidades Horizonte chegou à etapa Proposta Enviada.', at: new Date(now.getTime() - 2 * 3_600_000).toISOString(), readAt: null },
    { id: 'notification-03', tenantId: AVANT, userId: 'm-carla', type: 'SLA', title: 'Revisão de forecast pendente', body: 'O forecast do time Sul precisa ser revisado até o final do dia.', at: new Date(now.getTime() - 5 * 3_600_000).toISOString(), readAt: null },
    { id: 'notification-04', tenantId: AVANT, userId: 'm-carla', type: 'DEAL', title: 'Contrato concluído', body: 'Bruno concluiu o checklist de fechamento do Contrato Anual NorteFarma.', at: new Date(now.getTime() - 26 * 3_600_000).toISOString(), readAt: new Date(now.getTime() - 20 * 3_600_000).toISOString() },
  ];

  db.transaction((tx) => {
    tx.insert(tenants).values([tenantRows[0]!]).onConflictDoUpdate({
      target: tenants.id,
      set: {
        name: tenantRows[0]!.name,
        cnpj: tenantRows[0]!.cnpj,
        ownerName: tenantRows[0]!.ownerName,
        plan: tenantRows[0]!.plan,
        mrrCents: tenantRows[0]!.mrrCents,
        status: tenantRows[0]!.status,
        trialDays: tenantRows[0]!.trialDays,
        maxUsers: tenantRows[0]!.maxUsers,
        maxDeals: tenantRows[0]!.maxDeals,
        maxFunnels: tenantRows[0]!.maxFunnels,
        maxApiCalls: tenantRows[0]!.maxApiCalls,
        modules: tenantRows[0]!.modules,
      },
    }).run();
    tx.insert(tenants).values([tenantRows[1]!]).onConflictDoUpdate({
      target: tenants.id,
      set: {
        name: tenantRows[1]!.name,
        cnpj: tenantRows[1]!.cnpj,
        ownerName: tenantRows[1]!.ownerName,
        plan: tenantRows[1]!.plan,
        mrrCents: tenantRows[1]!.mrrCents,
        status: tenantRows[1]!.status,
        trialDays: tenantRows[1]!.trialDays,
        maxUsers: tenantRows[1]!.maxUsers,
        maxDeals: tenantRows[1]!.maxDeals,
        maxFunnels: tenantRows[1]!.maxFunnels,
        maxApiCalls: tenantRows[1]!.maxApiCalls,
        modules: tenantRows[1]!.modules,
      },
    }).run();
    tx.insert(teams).values(teamRows).onConflictDoUpdate({
      target: teams.id,
      set: {
        name: sql`excluded.name`,
        desc: sql`excluded.desc`,
        color: sql`excluded.color`,
        managerId: sql`excluded.manager_id`,
      },
    }).run();
    tx.insert(roles).values(roleRows).onConflictDoNothing().run();
    for (const tenantId of [AVANT, BETA]) ensureRolePresets(tx, tenantId);
    tx.insert(users).values(userRows).onConflictDoUpdate({
      target: users.id,
      set: {
        managerId: sql`excluded.manager_id`,
        lastLoginAt: sql`excluded.last_login_at`,
      },
    }).run();
    tx.insert(companies).values(companyRows).onConflictDoNothing().run();
    tx.insert(contacts).values(contactRows).onConflictDoNothing().run();
    tx.insert(funnels).values(funnelRows).onConflictDoNothing().run();
    tx.insert(stages).values(stageRows).onConflictDoNothing().run();
    tx.insert(checklistCatalog).values(catalogRows).onConflictDoNothing().run();
    tx.insert(stageRequirements).values(requirementRows).onConflictDoNothing().run();
    tx.insert(deals).values(dealRows).onConflictDoNothing().run();
    tx.insert(checklistItems).values(checklistRows).onConflictDoNothing().run();
    tx.insert(dealHistory).values(historyRows).onConflictDoNothing().run();
    tx.insert(products).values(productRows).onConflictDoNothing().run();
    tx.insert(dealProducts).values(dealProductRows).onConflictDoNothing().run();
    tx.insert(dealNotes).values(dealNoteRows).onConflictDoNothing().run();
    tx.insert(tasks).values(taskRows.map((task) => ({ ...task, startHour: task.startHour * 60 }))).onConflictDoUpdate({
      target: tasks.id,
      set: {
        title: sql`excluded.title`,
        notes: sql`excluded.notes`,
        priority: sql`excluded.priority`,
        assigneeId: sql`excluded.assignee_id`,
        dealId: sql`excluded.deal_id`,
        group: sql`excluded."group"`,
        scheduledDate: sql`excluded.scheduled_date`,
        startHour: sql`excluded.start_hour`,
        durationMinutes: sql`excluded.duration_minutes`,
        elapsedSeconds: sql`excluded.elapsed_seconds`,
        runningSince: sql`excluded.running_since`,
        done: sql`excluded.done`,
        createdById: sql`excluded.created_by_id`,
        createdAt: sql`excluded.created_at`,
      },
    }).run();
    tx.insert(taskSubtasks).values(taskSubtaskRows).onConflictDoNothing().run();
    tx.insert(invites).values(inviteRows).onConflictDoUpdate({
      target: invites.id,
      set: {
        email: sql`excluded.email`,
        roleId: sql`excluded.role_id`,
        teamId: sql`excluded.team_id`,
        plan: sql`excluded.plan`,
        maxUsers: sql`excluded.max_users`,
        maxDeals: sql`excluded.max_deals`,
        maxFunnels: sql`excluded.max_funnels`,
        trialDays: sql`excluded.trial_days`,
        companyName: sql`excluded.company_name`,
        cnpj: sql`excluded.cnpj`,
        expiresAt: sql`excluded.expires_at`,
        acceptedAt: sql`excluded.accepted_at`,
        createdById: sql`excluded.created_by_id`,
        createdAt: sql`excluded.created_at`,
      },
    }).run();
    tx.insert(platformInvoices).values(platformInvoiceRows).onConflictDoUpdate({
      target: platformInvoices.id,
      set: {
        amountCents: sql`excluded.amount_cents`,
        status: sql`excluded.status`,
        issuedAt: sql`excluded.issued_at`,
        dueAt: sql`excluded.due_at`,
        paidAt: sql`excluded.paid_at`,
      },
    }).run();
    tx.insert(auditLogs).values(auditLogRows).onConflictDoUpdate({
      target: auditLogs.id,
      set: {
        tenantId: sql`excluded.tenant_id`,
        actorId: sql`excluded.actor_id`,
        actorName: sql`excluded.actor_name`,
        action: sql`excluded.action`,
        detail: sql`excluded.detail`,
        at: sql`excluded.at`,
      },
    }).run();
    tx.insert(notifications).values(notificationRows).onConflictDoUpdate({
      target: notifications.id,
      set: {
        tenantId: sql`excluded.tenant_id`,
        userId: sql`excluded.user_id`,
        type: sql`excluded.type`,
        title: sql`excluded.title`,
        body: sql`excluded.body`,
        at: sql`excluded.at`,
        readAt: sql`excluded.read_at`,
      },
    }).run();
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
