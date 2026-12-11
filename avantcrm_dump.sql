PRAGMA foreign_keys=OFF;
BEGIN TRANSACTION;
CREATE TABLE tenants (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL
, cnpj TEXT NOT NULL DEFAULT '', owner_name TEXT NOT NULL DEFAULT '', plan TEXT NOT NULL DEFAULT 'Enterprise', mrr_cents INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'EM DIA', trial_days INTEGER NOT NULL DEFAULT 0, trial_ends_at TEXT, max_users INTEGER NOT NULL DEFAULT 25, max_deals INTEGER NOT NULL DEFAULT 500, max_funnels INTEGER NOT NULL DEFAULT 5, max_api_calls INTEGER NOT NULL DEFAULT 50000, modules TEXT NOT NULL DEFAULT '{"financeiro":true,"equipe":true,"exportCsv":true}', document_type TEXT NOT NULL DEFAULT 'CNPJ', cpf TEXT);
INSERT INTO tenants VALUES('tenant-fd268514829f6e87','Avant','2026-11-30T03:22:27.791Z','','Marcelo','Enterprise',0,'EM DIA',0,NULL,25,500,5,50000,'{"financeiro":true,"equipe":true,"exportCsv":true}','CNPJ',NULL);
INSERT INTO tenants VALUES('tenant-avant','Avant Operação','2026-01-02T09:00:00.000Z','04.128.730/0001-60','Carla Mendes','Enterprise',489900,'EM DIA',0,NULL,25,500,5,50000,'{"financeiro":true,"equipe":true,"exportCsv":true}','CNPJ',NULL);
INSERT INTO tenants VALUES('tenant-beta','Beta Negócios','2026-02-02T09:00:00.000Z','12.447.205/0001-83','Beatriz Lima','Starter',149900,'TRIAL',14,NULL,5,50,2,5000,'{"financeiro":false,"equipe":true,"exportCsv":true}','CNPJ',NULL);
INSERT INTO tenants VALUES('tenant-limawebvision','Lima Web Vision','2026-12-07T17:20:50.000Z','','Lima Web Vision','Enterprise',0,'EM DIA',0,NULL,25,500,5,50000,'{"financeiro": true, "equipe": true, "exportCsv": true}','CNPJ',NULL);
INSERT INTO tenants VALUES('tenant-9e3e57e9a43f3b9a','OLJ CESTAS','2026-12-08T14:14:40.751Z','51359655000191','OLJ CESTAS / CESTAO','90',0,'TRIAL',30,'2027-01-07T14:14:40.751Z',5,1,5,50000,'{"financeiro":true,"equipe":true,"exportCsv":true}','CNPJ',NULL);
CREATE TABLE teams (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  name TEXT NOT NULL
, desc TEXT NOT NULL DEFAULT '', color TEXT NOT NULL DEFAULT '#FA541C', manager_id TEXT);
INSERT INTO teams VALUES('team-2ec55fd513ebd03d','tenant-fd268514829f6e87','Geral','Equipe principal','#FA541C','user-924f7b93b3ae0418');
INSERT INTO teams VALUES('team-sul','tenant-avant','Comercial Sul','Vendas e relacionamento comercial na região Sul','#FA541C','m-rafael');
INSERT INTO teams VALUES('team-exp','tenant-avant','Expansão & Carteira','Expansão de contas e carteiras estratégica','#7C3AED','m-carla');
INSERT INTO teams VALUES('team-beta','tenant-beta','Comercial Beta','Equipe comercial da Beta Negócios','#2563EB','beta-beatriz');
INSERT INTO teams VALUES('team-limawebvision-geral','tenant-limawebvision','Geral','','#FA541C','user-36eee0b380ff858c');
INSERT INTO teams VALUES('team-1bb46ec2a3276817','tenant-9e3e57e9a43f3b9a','Geral','Equipe principal','#FA541C','user-b8c2e3f3f29f1115');
CREATE TABLE roles (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  name TEXT NOT NULL,
  level INTEGER NOT NULL CHECK(level BETWEEN 1 AND 4),
  data_scope TEXT NOT NULL CHECK(data_scope IN ('ALL', 'TEAM', 'OWN')),
  permissions TEXT NOT NULL
);
INSERT INTO roles VALUES('role-14c1e2aa0d41f28d','tenant-fd268514829f6e87','Dono',4,'ALL','["vendas.create","vendas.archive","vendas.funnels","vendas.exportCsv","tarefas.self","tarefas.manage","financeiro.view","equipe.view","equipe.manage","tenant.billing","tenant.roles","campaigns.view","campaigns.manage"]');
INSERT INTO roles VALUES('r-owner','tenant-avant','Dono (OWNER)',4,'ALL','["vendas.create","vendas.archive","vendas.funnels","vendas.exportCsv","tarefas.self","tarefas.manage","financeiro.view","equipe.view","equipe.manage","tenant.billing","tenant.roles","campaigns.view","campaigns.manage"]');
INSERT INTO roles VALUES('r-admin','tenant-avant','Administrador',3,'ALL','["vendas.create","vendas.archive","vendas.funnels","vendas.exportCsv","tarefas.self","tarefas.manage","financeiro.view","equipe.view","equipe.manage","tenant.roles"]');
INSERT INTO roles VALUES('r-manager','tenant-avant','Gerente de Equipe',2,'TEAM','["vendas.create","vendas.archive","vendas.funnels","vendas.exportCsv","tarefas.self","tarefas.manage","financeiro.view","equipe.view","equipe.manage"]');
INSERT INTO roles VALUES('r-collab','tenant-avant','Colaborador',1,'OWN','["vendas.create","tarefas.self","vendas.exportCsv"]');
INSERT INTO roles VALUES('beta-r-owner','tenant-beta','Dono (OWNER)',4,'ALL','["vendas.create","vendas.archive","vendas.funnels","vendas.exportCsv","tarefas.self","tarefas.manage","financeiro.view","equipe.view","equipe.manage","tenant.billing","tenant.roles","campaigns.view","campaigns.manage"]');
INSERT INTO roles VALUES('beta-r-admin','tenant-beta','Administrador',3,'ALL','["vendas.create","vendas.archive","vendas.funnels","vendas.exportCsv","tarefas.self","tarefas.manage","financeiro.view","equipe.view","equipe.manage","tenant.roles"]');
INSERT INTO roles VALUES('beta-r-manager','tenant-beta','Gerente de Equipe',2,'TEAM','["vendas.create","vendas.archive","vendas.funnels","vendas.exportCsv","tarefas.self","tarefas.manage","financeiro.view","equipe.view","equipe.manage"]');
INSERT INTO roles VALUES('beta-r-collab','tenant-beta','Colaborador',1,'OWN','["vendas.create","tarefas.self","vendas.exportCsv"]');
INSERT INTO roles VALUES('role-544302ac217674fb','tenant-avant','Dono',4,'ALL','["vendas.create","vendas.archive","vendas.funnels","vendas.exportCsv","tarefas.self","tarefas.manage","financeiro.view","equipe.view","equipe.manage","tenant.billing","tenant.roles","campaigns.view","campaigns.manage"]');
INSERT INTO roles VALUES('role-a24239d4da206137','tenant-avant','Gerente Comercial',2,'TEAM','["vendas.create","vendas.archive","vendas.funnels","tarefas.self","tarefas.manage","financeiro.view","equipe.view","equipe.manage"]');
INSERT INTO roles VALUES('role-b72f968d5066cdeb','tenant-avant','Vendedor / SDR',1,'OWN','["vendas.create","tarefas.self"]');
INSERT INTO roles VALUES('role-7b6342ee3036a251','tenant-beta','Dono',4,'ALL','["vendas.create","vendas.archive","vendas.funnels","vendas.exportCsv","tarefas.self","tarefas.manage","financeiro.view","equipe.view","equipe.manage","tenant.billing","tenant.roles","campaigns.view","campaigns.manage"]');
INSERT INTO roles VALUES('role-a7c70df4be7649f4','tenant-beta','Gerente Comercial',2,'TEAM','["vendas.create","vendas.archive","vendas.funnels","tarefas.self","tarefas.manage","financeiro.view","equipe.view","equipe.manage"]');
INSERT INTO roles VALUES('role-09cf72226ffc176c','tenant-beta','Vendedor / SDR',1,'OWN','["vendas.create","tarefas.self"]');
INSERT INTO roles VALUES('role-limawebvision-dono','tenant-limawebvision','Dono',4,'ALL','["vendas.create", "vendas.archive", "vendas.funnels", "vendas.exportCsv", "funnels.create", "funnels.archive", "tarefas.self", "tarefas.manage", "financeiro.view", "equipe.view", "equipe.manage", "tenant.billing", "tenant.roles", "campaigns.view", "campaigns.manage"]');
INSERT INTO roles VALUES('role-5f152e1ab07eff84','tenant-9e3e57e9a43f3b9a','Dono',4,'ALL','["vendas.create","vendas.archive","vendas.funnels","vendas.exportCsv","campaigns.view","campaigns.manage","tarefas.self","tarefas.manage","financeiro.view","equipe.view","equipe.manage","tenant.billing","tenant.roles"]');
INSERT INTO roles VALUES('role-727cabf90baf8301','tenant-9e3e57e9a43f3b9a','Gerente Comercial',2,'TEAM','["vendas.create","vendas.archive","vendas.funnels","campaigns.view","campaigns.manage","tarefas.self","tarefas.manage","financeiro.view","equipe.view","equipe.manage"]');
INSERT INTO roles VALUES('role-5c2c9e3e86048d2c','tenant-9e3e57e9a43f3b9a','Vendedor / SDR',1,'OWN','["vendas.create","tarefas.self","campaigns.view"]');
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  team_id TEXT NOT NULL REFERENCES teams(id),
  role_id TEXT NOT NULL REFERENCES roles(id),
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  initials TEXT NOT NULL,
  color TEXT NOT NULL,
  is_super_admin INTEGER NOT NULL DEFAULT 0,
  password_hash TEXT NOT NULL
, manager_id TEXT, last_login_at TEXT, last_seen_at TEXT);
INSERT INTO users VALUES('user-924f7b93b3ae0418','tenant-fd268514829f6e87','team-2ec55fd513ebd03d','role-14c1e2aa0d41f28d','m.junior20213@gmail.com','Marcelo','M','#16181B',1,'$argon2id$v=19$m=19456,t=2,p=1$aP8kQT5w5vdXmyPLMLM/ug$wy4DZYLGcm0Hana22HLL2dc+rEuTVtJzfI+npukRy0E',NULL,'2026-12-09T19:05:18.547Z','2026-12-09T19:56:07.369Z');
INSERT INTO users VALUES('user-36eee0b380ff858c','tenant-limawebvision','team-limawebvision-geral','role-limawebvision-dono','limawebvision@gmail.com','Lima Web Vision','LWV','#16181B',1,'$argon2id$v=19$m=19456,t=2,p=1$1nkewFkwTjgSpIMDk5DtPw$ZT0uh0ENF6ocTtfwXJ+qbZJ4g8B6Cr2XX2OaYUQ/H8w',NULL,'2026-12-10T20:50:29.790Z','2026-12-10T20:50:29.966Z');
INSERT INTO users VALUES('m-carla','tenant-avant','team-sul','r-owner','carla@avant.com.br','Carla Mendes','CM','#16181B',1,'$argon2id$v=19$m=19456,t=2,p=1$rBHAxDovEJ7ep4o82EsSFg$43GbpcDWEBySNRU/QQ9ZBov43vRJNV97K96OUy8FUuU',NULL,'2026-12-07T13:57:32.075Z','2026-12-07T15:38:45.200Z');
INSERT INTO users VALUES('m-rafael','tenant-avant','team-sul','r-manager','rafael@avant.com.br','Rafael Costa','RC','#FA541C',0,'$argon2id$v=19$m=19456,t=2,p=1$rBHAxDovEJ7ep4o82EsSFg$43GbpcDWEBySNRU/QQ9ZBov43vRJNV97K96OUy8FUuU','m-carla','2026-12-03T16:38:56.695Z',NULL);
INSERT INTO users VALUES('m-lucas','tenant-avant','team-sul','r-collab','lucas@avant.com.br','Lucas Ribeiro','LR','#2563EB',0,'$argon2id$v=19$m=19456,t=2,p=1$rBHAxDovEJ7ep4o82EsSFg$43GbpcDWEBySNRU/QQ9ZBov43vRJNV97K96OUy8FUuU','m-rafael','2026-12-03T13:46:56.695Z',NULL);
INSERT INTO users VALUES('m-mariana','tenant-avant','team-sul','r-collab','mariana@avant.com.br','Mariana Silva','MS','#059669',0,'$argon2id$v=19$m=19456,t=2,p=1$rBHAxDovEJ7ep4o82EsSFg$43GbpcDWEBySNRU/QQ9ZBov43vRJNV97K96OUy8FUuU','m-rafael','2026-12-02T16:46:56.695Z',NULL);
INSERT INTO users VALUES('m-bruno','tenant-avant','team-exp','r-collab','bruno@avant.com.br','Bruno Alves','BA','#7C3AED',0,'$argon2id$v=19$m=19456,t=2,p=1$rBHAxDovEJ7ep4o82EsSFg$43GbpcDWEBySNRU/QQ9ZBov43vRJNV97K96OUy8FUuU','m-carla','2026-11-25T16:46:56.695Z',NULL);
INSERT INTO users VALUES('beta-beatriz','tenant-beta','team-beta','beta-r-owner','beatriz@beta.com.br','Beatriz Lima','BL','#0F766E',0,'$argon2id$v=19$m=19456,t=2,p=1$rBHAxDovEJ7ep4o82EsSFg$43GbpcDWEBySNRU/QQ9ZBov43vRJNV97K96OUy8FUuU',NULL,'2026-12-01T16:46:56.695Z',NULL);
INSERT INTO users VALUES('user-b8c2e3f3f29f1115','tenant-9e3e57e9a43f3b9a','team-1bb46ec2a3276817','role-5f152e1ab07eff84','oljcestabasica@gmail.com','OLJ CESTAS / CESTAO','OC','#16181B',0,'$argon2id$v=19$m=19456,t=2,p=1$Jgsa/QlSjlOKpMqqnC35XA$Es2nsFUDbVckS4gNt4M8jaxMk6UAaRMZooDKXW+IuMA',NULL,'2026-12-08T14:14:54.843Z','2026-12-08T14:32:10.788Z');
CREATE TABLE funnels (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  name TEXT NOT NULL,
  dot TEXT NOT NULL
);
INSERT INTO funnels VALUES('fun-80b7881c046cc002','tenant-fd268514829f6e87','teste','#fa541c');
INSERT INTO funnels VALUES('fun-d86784f50153287b','tenant-fd268514829f6e87','fdhdfhdh','#fa541c');
INSERT INTO funnels VALUES('fun-e57e79356f858ff7','tenant-fd268514829f6e87','Entrada de Clientes','#fa541c');
INSERT INTO funnels VALUES('fun-d5baee44751196ae','tenant-fd268514829f6e87','Oportunidades','#fa541c');
INSERT INTO funnels VALUES('fun-b50e3a2a6fa987b7','tenant-fd268514829f6e87','Funil padrão','#FA541C');
INSERT INTO funnels VALUES('f-regiao','tenant-avant','Comercial Região','#7C3AED');
INSERT INTO funnels VALUES('f-expansao','tenant-avant','Expansão & Carteira','#EC4899');
INSERT INTO funnels VALUES('beta-f-comercial','tenant-beta','Comercial Beta','#2563EB');
INSERT INTO funnels VALUES('fun-bc8c6f4d656a8784','tenant-9e3e57e9a43f3b9a','VENDAS','#fa541c');
CREATE TABLE stages (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  funnel_id TEXT NOT NULL REFERENCES funnels(id),
  name TEXT NOT NULL,
  position INTEGER NOT NULL
);
INSERT INTO stages VALUES('stg-97fca26718feddce','tenant-fd268514829f6e87','fun-80b7881c046cc002','em analise',1);
INSERT INTO stages VALUES('stg-562dc46f74d994e6','tenant-fd268514829f6e87','fun-e57e79356f858ff7','Assinatura de Contrato',0);
INSERT INTO stages VALUES('stg-e1004b046812b6ec','tenant-fd268514829f6e87','fun-80b7881c046cc002','teste',0);
INSERT INTO stages VALUES('stg-8513b779e49a1ed3','tenant-fd268514829f6e87','fun-80b7881c046cc002','Primeiro Contato',2);
INSERT INTO stages VALUES('stg-be25a1800d94593f','tenant-fd268514829f6e87','fun-d5baee44751196ae','Primeiro Contato',0);
INSERT INTO stages VALUES('stg-dfa9543c281b5b41','tenant-fd268514829f6e87','fun-d5baee44751196ae','Follow UP',1);
INSERT INTO stages VALUES('stg-f609f4eac5638b08','tenant-fd268514829f6e87','fun-d5baee44751196ae','Ganho',2);
INSERT INTO stages VALUES('stg-11aefd034bd7045c','tenant-fd268514829f6e87','fun-d5baee44751196ae','Perdido',3);
INSERT INTO stages VALUES('stg-d7e5165fd62ebb76','tenant-fd268514829f6e87','fun-b50e3a2a6fa987b7','Prospecção',0);
INSERT INTO stages VALUES('stg-42440f9894e1289f','tenant-fd268514829f6e87','fun-b50e3a2a6fa987b7','Diagnóstico',1);
INSERT INTO stages VALUES('stg-9cf2262c3b6f23d8','tenant-fd268514829f6e87','fun-b50e3a2a6fa987b7','Proposta Enviada',2);
INSERT INTO stages VALUES('stg-b79898dd0df4a1a3','tenant-fd268514829f6e87','fun-b50e3a2a6fa987b7','Fechamento',3);
INSERT INTO stages VALUES('stg-ef60473a058c1cfd','tenant-fd268514829f6e87','fun-e57e79356f858ff7','Call de Onboarding',1);
INSERT INTO stages VALUES('stg-a95639fb1a1ebdeb','tenant-fd268514829f6e87','fun-e57e79356f858ff7','Call de diagnóstico',2);
INSERT INTO stages VALUES('stg-97859baa35e2a887','tenant-fd268514829f6e87','fun-e57e79356f858ff7','Plano de Ação',3);
INSERT INTO stages VALUES('st-1','tenant-avant','f-regiao','Prospecção',0);
INSERT INTO stages VALUES('st-2','tenant-avant','f-regiao','Diagnóstico',1);
INSERT INTO stages VALUES('st-3','tenant-avant','f-regiao','Proposta Enviada',2);
INSERT INTO stages VALUES('st-4','tenant-avant','f-regiao','Fechamento',3);
INSERT INTO stages VALUES('ex-1','tenant-avant','f-expansao','Mapeamento',0);
INSERT INTO stages VALUES('ex-2','tenant-avant','f-expansao','Negociação',1);
INSERT INTO stages VALUES('ex-3','tenant-avant','f-expansao','Contrato',2);
INSERT INTO stages VALUES('beta-st-1','tenant-beta','beta-f-comercial','Prospecção',0);
INSERT INTO stages VALUES('beta-st-2','tenant-beta','beta-f-comercial','Diagnóstico',1);
INSERT INTO stages VALUES('beta-st-3','tenant-beta','beta-f-comercial','Proposta Enviada',2);
INSERT INTO stages VALUES('beta-st-4','tenant-beta','beta-f-comercial','Fechamento',3);
INSERT INTO stages VALUES('stg-3859bbc5fe13e3d9','tenant-9e3e57e9a43f3b9a','fun-bc8c6f4d656a8784','PRIMEIRO CONTATO',0);
INSERT INTO stages VALUES('stg-673edd34748a1ff8','tenant-9e3e57e9a43f3b9a','fun-bc8c6f4d656a8784','CONVERSANDO',1);
INSERT INTO stages VALUES('stg-03bb185798386399','tenant-9e3e57e9a43f3b9a','fun-bc8c6f4d656a8784','EM NEGOCIAÇÃO',2);
INSERT INTO stages VALUES('stg-2ab0d91963c633da','tenant-9e3e57e9a43f3b9a','fun-bc8c6f4d656a8784','VENDA PERDIDA',4);
INSERT INTO stages VALUES('stg-3b42e3a076d87b9f','tenant-9e3e57e9a43f3b9a','fun-bc8c6f4d656a8784','VENDA GANHA',5);
INSERT INTO stages VALUES('stg-652aeba4d07ad3dd','tenant-9e3e57e9a43f3b9a','fun-bc8c6f4d656a8784','PROPOSTA ENVIADA',3);
CREATE TABLE stage_requirements (
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  stage_id TEXT NOT NULL REFERENCES stages(id),
  key TEXT NOT NULL,
  label TEXT NOT NULL,
  position INTEGER NOT NULL,
  PRIMARY KEY(stage_id, key)
);
INSERT INTO stage_requirements VALUES('tenant-avant','st-2','contato_validado','Contato decisor validado',0);
INSERT INTO stage_requirements VALUES('tenant-avant','st-3','contato_validado','Contato decisor validado',0);
INSERT INTO stage_requirements VALUES('tenant-avant','st-3','proposta_enviada','Proposta comercial enviada',1);
INSERT INTO stage_requirements VALUES('tenant-avant','st-4','contato_validado','Contato decisor validado',0);
INSERT INTO stage_requirements VALUES('tenant-avant','st-4','proposta_enviada','Proposta comercial enviada',1);
INSERT INTO stage_requirements VALUES('tenant-avant','st-4','analise_credito','Análise de crédito aprovada',2);
INSERT INTO stage_requirements VALUES('tenant-avant','ex-2','contato_validado','Contato decisor validado',0);
INSERT INTO stage_requirements VALUES('tenant-avant','ex-3','proposta_enviada','Proposta comercial enviada',0);
INSERT INTO stage_requirements VALUES('tenant-beta','beta-st-2','contato_validado','Contato decisor validado',0);
INSERT INTO stage_requirements VALUES('tenant-beta','beta-st-3','contato_validado','Contato decisor validado',0);
INSERT INTO stage_requirements VALUES('tenant-beta','beta-st-3','proposta_enviada','Proposta comercial enviada',1);
INSERT INTO stage_requirements VALUES('tenant-beta','beta-st-4','contato_validado','Contato decisor validado',0);
INSERT INTO stage_requirements VALUES('tenant-beta','beta-st-4','proposta_enviada','Proposta comercial enviada',1);
INSERT INTO stage_requirements VALUES('tenant-beta','beta-st-4','analise_credito','Análise de crédito aprovada',2);
CREATE TABLE checklist_catalog (
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  key TEXT NOT NULL,
  label TEXT NOT NULL,
  position INTEGER NOT NULL,
  PRIMARY KEY(tenant_id, key)
);
INSERT INTO checklist_catalog VALUES('tenant-avant','contato_validado','Contato decisor validado',0);
INSERT INTO checklist_catalog VALUES('tenant-avant','cnpj_ativo','CNPJ & cadastro fiscal conferidos',1);
INSERT INTO checklist_catalog VALUES('tenant-avant','proposta_enviada','Proposta comercial enviada',2);
INSERT INTO checklist_catalog VALUES('tenant-avant','analise_credito','Análise de crédito aprovada',3);
INSERT INTO checklist_catalog VALUES('tenant-beta','contato_validado','Contato decisor validado',0);
INSERT INTO checklist_catalog VALUES('tenant-beta','cnpj_ativo','CNPJ & cadastro fiscal conferidos',1);
INSERT INTO checklist_catalog VALUES('tenant-beta','proposta_enviada','Proposta comercial enviada',2);
INSERT INTO checklist_catalog VALUES('tenant-beta','analise_credito','Análise de crédito aprovada',3);
INSERT INTO checklist_catalog VALUES('tenant-fd268514829f6e87','pegar_dados_para_contrato','Pegar dados para Contrato',0);
CREATE TABLE deals (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  funnel_id TEXT NOT NULL REFERENCES funnels(id),
  stage_id TEXT NOT NULL REFERENCES stages(id),
  contact_id TEXT NOT NULL REFERENCES contacts(id),
  owner_id TEXT NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  value_cents INTEGER NOT NULL CHECK(value_cents >= 0),
  stalled_days INTEGER NOT NULL DEFAULT 0 CHECK(stalled_days >= 0),
  fin_status TEXT NOT NULL CHECK(fin_status IN ('NOVO', 'MORNO', 'EM ANÁLISE', 'QUENTE', 'FATURADO')),
  status TEXT NOT NULL CHECK(status IN ('OPEN', 'WON', 'LOST', 'ARCHIVED')),
  channel TEXT NOT NULL DEFAULT 'Direto',
  created_at TEXT NOT NULL,
  closed_at TEXT
);
INSERT INTO deals VALUES('d-5d744125-ab82-4d1a-adba-f3e98d760d52','tenant-fd268514829f6e87','fun-80b7881c046cc002','stg-8513b779e49a1ed3','contact-be242e8c4e6533b0','user-36eee0b380ff858c','wdhwiudhwd',232323200,0,'NOVO','OPEN','Direto','2026-11-30T18:57:13.561Z',NULL);
INSERT INTO deals VALUES('d-8216f184-be89-4cf2-a3f7-8d9c9097d326','tenant-fd268514829f6e87','fun-d5baee44751196ae','stg-be25a1800d94593f','contact-be242e8c4e6533b0','user-36eee0b380ff858c','teste123',999999,0,'NOVO','ARCHIVED','Direto','2026-12-02T21:16:13.298Z','2026-12-03T02:06:21.369Z');
INSERT INTO deals VALUES('d-9cc05bae-3ba1-4b37-a460-a983cd84db17','tenant-fd268514829f6e87','fun-d5baee44751196ae','stg-be25a1800d94593f','contact-8f888c9817ba00cd','user-924f7b93b3ae0418','dsvdsv',39202,0,'NOVO','ARCHIVED','Indicação','2026-12-03T02:05:00.359Z','2026-12-03T02:06:16.933Z');
INSERT INTO deals VALUES('d-ab381018-9c4c-4ad0-9859-e8f01f2b72e1','tenant-fd268514829f6e87','fun-e57e79356f858ff7','stg-562dc46f74d994e6','contact-a31d1496fa69f9a5','user-924f7b93b3ae0418','Implementação de Gestão',250000,0,'FATURADO','WON','Indicação','2026-12-03T02:25:43.125Z','2026-12-03T02:27:19.887Z');
INSERT INTO deals VALUES('d-101','tenant-avant','f-regiao','st-1','c-1','m-lucas','Contrato Implantação Frota Sul',4800000,4,'QUENTE','OPEN','Indicação','2026-11-18T09:02:10.000Z',NULL);
INSERT INTO deals VALUES('d-102','tenant-avant','f-regiao','st-2','c-2','m-mariana','Contrato Migração CRM Regional',2950000,1,'EM ANÁLISE','OPEN','Orgânico','2026-08-10T14:00:00.000Z',NULL);
INSERT INTO deals VALUES('d-103','tenant-avant','f-regiao','st-3','c-3','m-rafael','Contrato Multi-Unidades Horizonte',8400000,5,'QUENTE','OPEN','Outbound','2026-04-15T10:00:00.000Z',NULL);
INSERT INTO deals VALUES('d-104','tenant-avant','f-regiao','st-2','c-4','m-lucas','Expansão Unidade Curitiba',3600000,0,'NOVO','OPEN','Indicação','2026-09-23T09:05:11.000Z',NULL);
INSERT INTO deals VALUES('d-105','tenant-avant','f-regiao','st-4','c-5','m-bruno','Contrato Anual NorteFarma',6200000,2,'FATURADO','WON','Parceiro','2026-10-05T11:30:00.000Z','2026-11-22T17:45:00.000Z');
INSERT INTO deals VALUES('d-201','tenant-avant','f-expansao','ex-2','c-6','m-rafael','Aditivo +15 Licenças Aliança',4100000,3,'QUENTE','OPEN','Direto','2026-06-19T09:40:00.000Z',NULL);
INSERT INTO deals VALUES('d-202','tenant-avant','f-regiao','st-4','c-6','m-rafael','Implantação Base Aliança (2025)',5400000,0,'FATURADO','WON','Evento','2026-01-08T10:15:00.000Z','2026-02-12T16:20:00.000Z');
INSERT INTO deals VALUES('d-106','tenant-avant','f-regiao','st-1','c-3','m-rafael','Projeto Piloto Horizonte',1900000,8,'MORNO','ARCHIVED','Orgânico','2026-03-02T13:30:00.000Z','2026-03-14T18:10:00.000Z');
INSERT INTO deals VALUES('d-beta-1','tenant-beta','beta-f-comercial','beta-st-1','beta-c-1','beta-beatriz','Implantação CRM Beta Serviços',2750000,2,'NOVO','OPEN','Direto','2026-07-08T10:00:00.000Z',NULL);
INSERT INTO deals VALUES('d-3e8c22b9-0a04-481b-8535-256649fe1e30','tenant-fd268514829f6e87','fun-e57e79356f858ff7','stg-562dc46f74d994e6','contact-5be4daeb79e35b92','user-924f7b93b3ae0418','dgsdgsd',7888,0,'FATURADO','WON','Direto','2026-12-07T13:57:31.814Z','2026-12-07T13:58:17.371Z');
INSERT INTO deals VALUES('d-43fdcf8e-1fe3-4f3e-9647-7ffcc4a09133','tenant-fd268514829f6e87','fun-e57e79356f858ff7','stg-562dc46f74d994e6','contact-308b4b0baf315a8e','user-924f7b93b3ae0418','dsgs',56,0,'FATURADO','WON','Direto','2026-12-07T14:00:49.683Z','2026-12-07T14:01:26.512Z');
INSERT INTO deals VALUES('d-3e218b6b-9bb0-4a81-9022-86e9eb2074ff','tenant-9e3e57e9a43f3b9a','fun-bc8c6f4d656a8784','stg-3859bbc5fe13e3d9','contact-a6fd4f6410db7c47','user-b8c2e3f3f29f1115','teste',3000,0,'NOVO','LOST','Direto','2026-12-08T14:30:38.492Z','2026-12-08T14:31:35.109Z');
CREATE TABLE checklist_items (
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  deal_id TEXT NOT NULL REFERENCES deals(id),
  key TEXT NOT NULL,
  label TEXT NOT NULL,
  done INTEGER NOT NULL,
  position INTEGER NOT NULL,
  PRIMARY KEY(deal_id, key)
);
INSERT INTO checklist_items VALUES('tenant-avant','d-101','contato_validado','Contato decisor validado',1,0);
INSERT INTO checklist_items VALUES('tenant-avant','d-101','cnpj_ativo','CNPJ & cadastro fiscal conferidos',1,1);
INSERT INTO checklist_items VALUES('tenant-avant','d-101','proposta_enviada','Proposta comercial enviada',0,2);
INSERT INTO checklist_items VALUES('tenant-avant','d-101','analise_credito','Análise de crédito aprovada',0,3);
INSERT INTO checklist_items VALUES('tenant-avant','d-102','contato_validado','Contato decisor validado',1,0);
INSERT INTO checklist_items VALUES('tenant-avant','d-102','cnpj_ativo','CNPJ & cadastro fiscal conferidos',0,1);
INSERT INTO checklist_items VALUES('tenant-avant','d-102','proposta_enviada','Proposta comercial enviada',0,2);
INSERT INTO checklist_items VALUES('tenant-avant','d-102','analise_credito','Análise de crédito aprovada',0,3);
INSERT INTO checklist_items VALUES('tenant-avant','d-103','contato_validado','Contato decisor validado',1,0);
INSERT INTO checklist_items VALUES('tenant-avant','d-103','cnpj_ativo','CNPJ & cadastro fiscal conferidos',1,1);
INSERT INTO checklist_items VALUES('tenant-avant','d-103','proposta_enviada','Proposta comercial enviada',1,2);
INSERT INTO checklist_items VALUES('tenant-avant','d-103','analise_credito','Análise de crédito aprovada',0,3);
INSERT INTO checklist_items VALUES('tenant-avant','d-104','contato_validado','Contato decisor validado',1,0);
INSERT INTO checklist_items VALUES('tenant-avant','d-104','cnpj_ativo','CNPJ & cadastro fiscal conferidos',0,1);
INSERT INTO checklist_items VALUES('tenant-avant','d-104','proposta_enviada','Proposta comercial enviada',0,2);
INSERT INTO checklist_items VALUES('tenant-avant','d-104','analise_credito','Análise de crédito aprovada',0,3);
INSERT INTO checklist_items VALUES('tenant-avant','d-105','contato_validado','Contato decisor validado',1,0);
INSERT INTO checklist_items VALUES('tenant-avant','d-105','cnpj_ativo','CNPJ & cadastro fiscal conferidos',1,1);
INSERT INTO checklist_items VALUES('tenant-avant','d-105','proposta_enviada','Proposta comercial enviada',1,2);
INSERT INTO checklist_items VALUES('tenant-avant','d-105','analise_credito','Análise de crédito aprovada',1,3);
INSERT INTO checklist_items VALUES('tenant-avant','d-201','contato_validado','Contato decisor validado',1,0);
INSERT INTO checklist_items VALUES('tenant-avant','d-201','cnpj_ativo','CNPJ & cadastro fiscal conferidos',1,1);
INSERT INTO checklist_items VALUES('tenant-avant','d-201','proposta_enviada','Proposta comercial enviada',0,2);
INSERT INTO checklist_items VALUES('tenant-avant','d-201','analise_credito','Análise de crédito aprovada',1,3);
INSERT INTO checklist_items VALUES('tenant-avant','d-202','contato_validado','Contato decisor validado',1,0);
INSERT INTO checklist_items VALUES('tenant-avant','d-202','cnpj_ativo','CNPJ & cadastro fiscal conferidos',1,1);
INSERT INTO checklist_items VALUES('tenant-avant','d-202','proposta_enviada','Proposta comercial enviada',1,2);
INSERT INTO checklist_items VALUES('tenant-avant','d-202','analise_credito','Análise de crédito aprovada',1,3);
INSERT INTO checklist_items VALUES('tenant-avant','d-106','contato_validado','Contato decisor validado',0,0);
INSERT INTO checklist_items VALUES('tenant-avant','d-106','cnpj_ativo','CNPJ & cadastro fiscal conferidos',0,1);
INSERT INTO checklist_items VALUES('tenant-avant','d-106','proposta_enviada','Proposta comercial enviada',0,2);
INSERT INTO checklist_items VALUES('tenant-avant','d-106','analise_credito','Análise de crédito aprovada',0,3);
INSERT INTO checklist_items VALUES('tenant-beta','d-beta-1','contato_validado','Contato decisor validado',1,0);
INSERT INTO checklist_items VALUES('tenant-beta','d-beta-1','cnpj_ativo','CNPJ & cadastro fiscal conferidos',0,1);
INSERT INTO checklist_items VALUES('tenant-beta','d-beta-1','proposta_enviada','Proposta comercial enviada',0,2);
INSERT INTO checklist_items VALUES('tenant-beta','d-beta-1','analise_credito','Análise de crédito aprovada',0,3);
INSERT INTO checklist_items VALUES('tenant-fd268514829f6e87','d-5d744125-ab82-4d1a-adba-f3e98d760d52','pegar_dados_para_contrato','Pegar dados para Contrato',0,0);
CREATE TABLE deal_history (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  deal_id TEXT NOT NULL REFERENCES deals(id),
  at TEXT NOT NULL,
  actor_id TEXT NOT NULL REFERENCES users(id),
  actor TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('CREATE', 'STAGE', 'CHECKLIST', 'NOTE', 'FINANCE', 'VALUE', 'PRODUCT', 'EDIT', 'GUARD_BLOCK', 'OUTCOME')),
  summary TEXT NOT NULL,
  detail TEXT NOT NULL
);
INSERT INTO deal_history VALUES('h-0133e2b0-7b4a-4c33-929d-19bd6d867d3f','tenant-fd268514829f6e87','d-5d744125-ab82-4d1a-adba-f3e98d760d52','2026-11-30T18:57:13.561Z','user-36eee0b380ff858c','Lima Web Vision','Dono','CREATE','Criou o negócio (contrato)','Etapa em analise');
INSERT INTO deal_history VALUES('h-45ca0b75-8abf-4781-8565-0ffb9b66fefe','tenant-fd268514829f6e87','d-5d744125-ab82-4d1a-adba-f3e98d760d52','2026-12-01T23:14:47.647Z','user-36eee0b380ff858c','Lima Web Vision','Dono','STAGE','Moveu etapa do funil','em analise → teste');
INSERT INTO deal_history VALUES('h-629abf06-89cb-40b2-88a1-0681e9b2d1a0','tenant-fd268514829f6e87','d-5d744125-ab82-4d1a-adba-f3e98d760d52','2026-12-01T23:14:49.773Z','user-36eee0b380ff858c','Lima Web Vision','Dono','STAGE','Moveu etapa do funil','teste → em analise');
INSERT INTO deal_history VALUES('h-7dee4df9-2af3-45d0-a275-e92e14a76627','tenant-fd268514829f6e87','d-5d744125-ab82-4d1a-adba-f3e98d760d52','2026-12-01T23:15:02.810Z','user-36eee0b380ff858c','Lima Web Vision','Dono','STAGE','Moveu etapa do funil','em analise → teste');
INSERT INTO deal_history VALUES('h-a513d1b1-bcea-4d04-bec8-e06271dd14a3','tenant-fd268514829f6e87','d-5d744125-ab82-4d1a-adba-f3e98d760d52','2026-12-02T02:33:30.795Z','user-924f7b93b3ae0418','Marcelo','Dono','STAGE','Moveu etapa do funil','teste → Primeiro Contato');
INSERT INTO deal_history VALUES('h-253e45ab-d179-4252-ae38-76baac4fa28c','tenant-fd268514829f6e87','d-8216f184-be89-4cf2-a3f7-8d9c9097d326','2026-12-02T21:16:13.298Z','user-36eee0b380ff858c','Lima Web Vision','Dono','CREATE','Criou o negócio (contrato)','Etapa Primeiro Contato');
INSERT INTO deal_history VALUES('h-9a419e2c-3c47-4836-a8b1-654d91a87058','tenant-fd268514829f6e87','d-9cc05bae-3ba1-4b37-a460-a983cd84db17','2026-12-03T02:05:00.359Z','user-924f7b93b3ae0418','Marcelo','Dono','CREATE','Criou o negócio (contrato)','Etapa Primeiro Contato');
INSERT INTO deal_history VALUES('h-12a54f6f-7b01-4f95-81e0-49f0e816be8f','tenant-fd268514829f6e87','d-9cc05bae-3ba1-4b37-a460-a983cd84db17','2026-12-03T02:06:16.933Z','user-924f7b93b3ae0418','Marcelo','Dono','OUTCOME','Contrato Arquivado','Negócio arquivado');
INSERT INTO deal_history VALUES('h-e5f19bea-2219-4c17-8d58-e9cb63574474','tenant-fd268514829f6e87','d-8216f184-be89-4cf2-a3f7-8d9c9097d326','2026-12-03T02:06:21.369Z','user-924f7b93b3ae0418','Marcelo','Dono','OUTCOME','Contrato Arquivado','Negócio arquivado');
INSERT INTO deal_history VALUES('h-5e025dbd-263a-407d-9700-b29d1e228764','tenant-fd268514829f6e87','d-ab381018-9c4c-4ad0-9859-e8f01f2b72e1','2026-12-03T02:25:43.125Z','user-924f7b93b3ae0418','Marcelo','Dono','CREATE','Criou o negócio (contrato)','Etapa Assinatura de Contrato');
INSERT INTO deal_history VALUES('h-ac837124-6409-4cc4-a0b8-1dd5848a2e34','tenant-fd268514829f6e87','d-ab381018-9c4c-4ad0-9859-e8f01f2b72e1','2026-12-03T02:27:19.887Z','user-924f7b93b3ae0418','Marcelo','Dono','OUTCOME','Contrato Ganho','Rayane Alexandre permanece como Cliente');
INSERT INTO deal_history VALUES('h-1','tenant-avant','d-101','2026-11-18T09:02:10.000Z','m-rafael','Rafael Costa','Gerente de Equipe','CREATE','Criou o negócio (contrato)','Iniciado em Prospecção para Roberto Prado (R$ 48.000)');
INSERT INTO deal_history VALUES('h-2','tenant-avant','d-101','2026-11-22T11:15:04.000Z','m-lucas','Lucas Ribeiro','Colaborador','CHECKLIST','Concluiu item de checklist','"Contato decisor validado" marcado como concluído');
INSERT INTO deal_history VALUES('h-3','tenant-avant','d-101','2026-11-22T16:40:12.000Z','m-lucas','Lucas Ribeiro','Colaborador','NOTE','Adicionou nota comercial','"Decisor pediu comparativo de SLA até sexta-feira."');
INSERT INTO deal_history VALUES('h-201','tenant-avant','d-102','2026-08-10T14:00:00.000Z','m-mariana','Mariana Silva','Colaborador','CREATE','Criou o negócio (contrato)','Iniciado em Prospecção (R$ 29.500)');
INSERT INTO deal_history VALUES('h-202','tenant-avant','d-102','2026-08-11T10:15:30.000Z','m-mariana','Mariana Silva','Colaborador','STAGE','Moveu etapa do funil','Prospecção → Diagnóstico');
INSERT INTO deal_history VALUES('h-301','tenant-avant','d-103','2026-04-15T10:00:00.000Z','m-rafael','Rafael Costa','Gerente de Equipe','CREATE','Criou o negócio (contrato)','Valor inicial R$ 84.000');
INSERT INTO deal_history VALUES('h-302','tenant-avant','d-103','2026-04-17T15:20:09.000Z','m-rafael','Rafael Costa','Gerente de Equipe','STAGE','Moveu etapa do funil','Diagnóstico → Proposta Enviada');
INSERT INTO deal_history VALUES('h-401','tenant-avant','d-104','2026-09-23T09:05:11.000Z','m-lucas','Lucas Ribeiro','Colaborador','CREATE','Criou o negócio (contrato)','Etapa Diagnóstico · R$ 36.000');
INSERT INTO deal_history VALUES('h-502','tenant-avant','d-105','2026-11-22T17:45:00.000Z','m-bruno','Bruno Alves','Colaborador','OUTCOME','Contrato Ganho','Patrícia Gomes consolidada como Cliente');
INSERT INTO deal_history VALUES('h-701','tenant-avant','d-201','2026-06-19T09:40:00.000Z','m-rafael','Rafael Costa','Gerente de Equipe','STAGE','Moveu etapa do funil','Mapeamento → Negociação');
INSERT INTO deal_history VALUES('h-801','tenant-avant','d-202','2026-02-12T16:20:00.000Z','m-rafael','Rafael Costa','Gerente de Equipe','OUTCOME','Contrato Ganho','Juliana Vaz promovida para Cliente');
INSERT INTO deal_history VALUES('h-601','tenant-avant','d-106','2026-03-14T18:10:00.000Z','m-rafael','Rafael Costa','Gerente de Equipe','OUTCOME','Arquivou contrato','Status OPEN → ARCHIVED');
INSERT INTO deal_history VALUES('beta-h-1','tenant-beta','d-beta-1','2026-07-08T10:00:00.000Z','beta-beatriz','Beatriz Lima','Dono (OWNER)','CREATE','Criou o negócio (contrato)','Iniciado em Prospecção para Camila Nogueira (R$ 27.500)');
INSERT INTO deal_history VALUES('h-654a643b-067d-447c-95a1-10a6818f92e3','tenant-fd268514829f6e87','d-3e8c22b9-0a04-481b-8535-256649fe1e30','2026-12-07T13:57:31.814Z','user-924f7b93b3ae0418','Marcelo','Dono','CREATE','Criou o negócio (contrato)','Etapa Assinatura de Contrato');
INSERT INTO deal_history VALUES('h-45a62eef-c4c7-439f-af06-9f623a3b5466','tenant-fd268514829f6e87','d-3e8c22b9-0a04-481b-8535-256649fe1e30','2026-12-07T13:58:17.371Z','user-924f7b93b3ae0418','Marcelo','Dono','OUTCOME','Contrato Ganho','adaafa permanece como Cliente');
INSERT INTO deal_history VALUES('h-465e5c18-56a5-4dcd-9e4e-48bcb495df73','tenant-fd268514829f6e87','d-43fdcf8e-1fe3-4f3e-9647-7ffcc4a09133','2026-12-07T14:00:49.683Z','user-924f7b93b3ae0418','Marcelo','Dono','CREATE','Criou o negócio (contrato)','Etapa Assinatura de Contrato');
INSERT INTO deal_history VALUES('h-6a7e4be4-4d3c-4a2b-9f3e-0ee23459b175','tenant-fd268514829f6e87','d-43fdcf8e-1fe3-4f3e-9647-7ffcc4a09133','2026-12-07T14:01:26.512Z','user-924f7b93b3ae0418','Marcelo','Dono','OUTCOME','Contrato Ganho','vxss promovido(a) para Cliente');
INSERT INTO deal_history VALUES('h-31748bc3-0346-4b57-aba9-fe97357cd3c4','tenant-9e3e57e9a43f3b9a','d-3e218b6b-9bb0-4a81-9022-86e9eb2074ff','2026-12-08T14:30:38.492Z','user-b8c2e3f3f29f1115','OLJ CESTAS / CESTAO','Dono','CREATE','Criou o negócio (contrato)','Etapa PRIMEIRO CONTATO');
INSERT INTO deal_history VALUES('h-5a43dcc8-14de-4a37-8bca-a4a15fff7f11','tenant-9e3e57e9a43f3b9a','d-3e218b6b-9bb0-4a81-9022-86e9eb2074ff','2026-12-08T14:31:03.511Z','user-b8c2e3f3f29f1115','OLJ CESTAS / CESTAO','Dono','STAGE','Moveu etapa do funil','PRIMEIRO CONTATO → CONVERSANDO');
INSERT INTO deal_history VALUES('h-18cc99ea-f20f-4fc0-b05f-fa95fcb93354','tenant-9e3e57e9a43f3b9a','d-3e218b6b-9bb0-4a81-9022-86e9eb2074ff','2026-12-08T14:31:06.413Z','user-b8c2e3f3f29f1115','OLJ CESTAS / CESTAO','Dono','STAGE','Moveu etapa do funil','CONVERSANDO → PRIMEIRO CONTATO');
INSERT INTO deal_history VALUES('h-176ade22-46bd-4e6c-b1af-38374925a3d1','tenant-9e3e57e9a43f3b9a','d-3e218b6b-9bb0-4a81-9022-86e9eb2074ff','2026-12-08T14:31:35.109Z','user-b8c2e3f3f29f1115','OLJ CESTAS / CESTAO','Dono','OUTCOME','Contrato Perdido','Negócio marcado como perdido');
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL
, impersonate_tenant_id TEXT);
INSERT INTO sessions VALUES('2953bac1fe7a2f721681516409b5f8845720d2bca792a8904d02e53cecca97d1','tenant-avant','m-carla',1796662764373,'2026-12-07T04:59:24.373Z',NULL);
INSERT INTO sessions VALUES('ac323ebe7c8568deb017d930bc07b98575efe6b8d40d9971496d2cc7b0aef170','tenant-avant','m-carla',1796662811419,'2026-12-07T05:00:11.419Z',NULL);
INSERT INTO sessions VALUES('85dc781f3ce19dc682ef0384e3408fbab1a68ed7a89c5f59af2c9c6d26ebaea8','tenant-avant','m-carla',1796662836843,'2026-12-07T05:00:36.843Z',NULL);
INSERT INTO sessions VALUES('0b07790fef964a2fb74ca3591c6587ff352fcc04fee31184a7f703113601054f','tenant-avant','m-carla',1796663106954,'2026-12-07T05:05:06.954Z',NULL);
INSERT INTO sessions VALUES('c69b85c2bbba9e96410366792d8bc7a8f0fbaef87a248ac2a2f4e4a47932045d','tenant-avant','m-carla',1796663176927,'2026-12-07T05:06:16.927Z',NULL);
INSERT INTO sessions VALUES('f82e7f94d756fdd19433f1cae6497dc525ccf425db1e97d0b3ed774e60f6431d','tenant-avant','m-carla',1796663504178,'2026-12-07T05:11:44.178Z',NULL);
INSERT INTO sessions VALUES('3e5f6d5455d7e1317615ba72b8b7353d0637cb4c025792bee61e93c6e5d6816e','tenant-avant','m-carla',1796663641767,'2026-12-07T05:14:01.767Z',NULL);
INSERT INTO sessions VALUES('b8c5ee6145a9c715c5d4df335ef506afd1b7be2b99a267c95023a4e1a766165f','tenant-avant','m-carla',1796663776700,'2026-12-07T05:16:16.700Z',NULL);
INSERT INTO sessions VALUES('bef962a222e879481b6e408697d22c73891cfde6cc033e686a89814b34f5d66a','tenant-avant','m-carla',1796663891897,'2026-12-07T05:18:11.897Z',NULL);
INSERT INTO sessions VALUES('7c7fea7aadf04f8db364812e03e8319edc91abd8fac345d5669c698a0d5b9957','tenant-avant','m-carla',1796664098121,'2026-12-07T05:21:38.121Z',NULL);
INSERT INTO sessions VALUES('aedac3183be5ac88072c6a1579ef66a92a2005b7a5084f4066412ef54b373c83','tenant-avant','m-carla',1796664274179,'2026-12-07T05:24:34.179Z',NULL);
INSERT INTO sessions VALUES('621df668dbc62be1b65ecdf15f0d7b1d6b67259a0370c3f7b5523ca6c4481470','tenant-avant','m-carla',1796664481912,'2026-12-07T05:28:01.912Z',NULL);
INSERT INTO sessions VALUES('f2ade6a7dfe529326468cc9de8627f2f0c1b651f7197e6debc914a7a0225ef5a','tenant-avant','m-carla',1796664695108,'2026-12-07T05:31:35.108Z',NULL);
INSERT INTO sessions VALUES('1dbbdce4c3ba0700203f6a9731cf0e8c142d0dd85a4292a8652d9942c15c73bc','tenant-avant','m-carla',1796665764688,'2026-12-07T05:49:24.688Z',NULL);
INSERT INTO sessions VALUES('4091825ddb445ce9c214c09f5f40d38a186116c01c1bebaa02a3cd3fc29375bf','tenant-avant','m-carla',1796666003109,'2026-12-07T05:53:23.109Z',NULL);
INSERT INTO sessions VALUES('e1f3923eb7afc3bbfca9babf609176c2be9fe1300640d23725c78b6af2e3b6dc','tenant-avant','m-carla',1796666652305,'2026-12-07T06:04:12.305Z',NULL);
INSERT INTO sessions VALUES('7374ceedfe9f5a654eb822028a94afe308dbe1adc4fb32d963c391c7bfd880e4','tenant-avant','m-carla',1796695052075,'2026-12-07T13:57:32.075Z',NULL);
INSERT INTO sessions VALUES('b3bc9985fc2ce91d55b5e87e92196dd44334b42f3549b1c17579ca459eedf005','tenant-fd268514829f6e87','user-924f7b93b3ae0418',1796695768633,'2026-12-07T14:09:28.633Z',NULL);
INSERT INTO sessions VALUES('2417bf633036f8cb0f603d05898e3ba20c4ec2e450ce067f34600a03450b2315','tenant-limawebvision','user-36eee0b380ff858c',1796710476971,'2026-12-07T18:14:36.971Z',NULL);
INSERT INTO sessions VALUES('f2f662ea81f0ef424dd2216881818bc5690fd8acd83b50ecea797ecfa757ecb3','tenant-fd268514829f6e87','user-924f7b93b3ae0418',1796716641710,'2026-12-07T19:57:21.710Z',NULL);
INSERT INTO sessions VALUES('662d5fd2d6548ba8851b713fbf0540ac968406c18dda62b9bc1887e6f430a150','tenant-fd268514829f6e87','user-924f7b93b3ae0418',1796782072291,'2026-12-08T14:07:52.291Z',NULL);
INSERT INTO sessions VALUES('d500401e7a70d9db88038f330b240a205c543346cc1280e5d094c27f5fe8d756','tenant-fd268514829f6e87','user-924f7b93b3ae0418',1796782371576,'2026-12-08T14:12:51.576Z',NULL);
INSERT INTO sessions VALUES('ab4890c893ccc3fd5a70643c76154d020a8627c664b0f8876e4beaa5c37dfd50','tenant-9e3e57e9a43f3b9a','user-b8c2e3f3f29f1115',1796782494843,'2026-12-08T14:14:54.843Z',NULL);
INSERT INTO sessions VALUES('61c9404bcd17b174e83905f0c07fbde43e08791f2b5955845606622189cf09a3','tenant-limawebvision','user-36eee0b380ff858c',1796790294142,'2026-12-08T16:24:54.142Z',NULL);
INSERT INTO sessions VALUES('009a15f6eea00fee5afee1b108a3e0d1c67d0a982b193c1bf03b37a0118526c7','tenant-fd268514829f6e87','user-924f7b93b3ae0418',1796886318547,'2026-12-09T19:05:18.547Z',NULL);
INSERT INTO sessions VALUES('e89656ea88b5452181426cd43aadfad63cf8955353c4375f5d41e1a3f2d3a7a3','tenant-limawebvision','user-36eee0b380ff858c',1796971221793,'2026-12-10T18:40:21.793Z',NULL);
INSERT INTO sessions VALUES('1fe5c764e2a761b6748b051e8c5b9ef9ce01687cc32f1b03e156e7e24c042d1d','tenant-limawebvision','user-36eee0b380ff858c',1796971254994,'2026-12-10T18:40:54.994Z',NULL);
INSERT INTO sessions VALUES('40fc7bc165108fe41c1a0484692313d7a5a95791510fe63881137297f73c772a','tenant-limawebvision','user-36eee0b380ff858c',1796973802420,'2026-12-10T19:23:22.420Z',NULL);
INSERT INTO sessions VALUES('779796237ea5c7b977e49728138c2601beaa902a9aad9de7af2723476081ac53','tenant-limawebvision','user-36eee0b380ff858c',1796973815948,'2026-12-10T19:23:35.948Z',NULL);
INSERT INTO sessions VALUES('a6ea4bcd0d31aebdb5a1f04492e40e26115244ffae27271d196f1651bb0be5d8','tenant-limawebvision','user-36eee0b380ff858c',1796978664501,'2026-12-10T20:44:24.501Z',NULL);
INSERT INTO sessions VALUES('58b1809779fd66c35fc62d6c7fff7223fff4e9b3d7ad732c5dec49e1a87cfd28','tenant-limawebvision','user-36eee0b380ff858c',1796979029790,'2026-12-10T20:50:29.790Z',NULL);
CREATE TABLE products (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  name TEXT NOT NULL,
  price_cents INTEGER NOT NULL CHECK(price_cents >= 0),
  active INTEGER NOT NULL DEFAULT 1
);
INSERT INTO products VALUES('prod-crm-business','tenant-avant','Avant CRM Business',249900,1);
INSERT INTO products VALUES('prod-implantacao','tenant-avant','Implantação assistida',185000,1);
INSERT INTO products VALUES('prod-suporte-premium','tenant-avant','Suporte Premium 24h',79900,1);
INSERT INTO products VALUES('prod-integracao','tenant-avant','Pacote de integrações',139900,1);
CREATE TABLE deal_products (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  deal_id TEXT NOT NULL REFERENCES deals(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  name TEXT NOT NULL,
  price_cents INTEGER NOT NULL CHECK(price_cents >= 0),
  quantity INTEGER NOT NULL DEFAULT 1 CHECK(quantity >= 1)
);
INSERT INTO deal_products VALUES('dp-101-1','tenant-avant','d-101','prod-crm-business','Avant CRM Business',249900,1);
INSERT INTO deal_products VALUES('dp-101-2','tenant-avant','d-101','prod-implantacao','Implantação assistida',185000,1);
INSERT INTO deal_products VALUES('dp-102-1','tenant-avant','d-102','prod-crm-business','Avant CRM Business',249900,1);
INSERT INTO deal_products VALUES('dp-102-2','tenant-avant','d-102','prod-integracao','Pacote de integrações',139900,1);
INSERT INTO deal_products VALUES('dp-103-1','tenant-avant','d-103','prod-crm-business','Avant CRM Business',249900,1);
INSERT INTO deal_products VALUES('dp-103-2','tenant-avant','d-103','prod-suporte-premium','Suporte Premium 24h',79900,1);
CREATE TABLE deal_notes (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  deal_id TEXT NOT NULL REFERENCES deals(id),
  author_id TEXT NOT NULL REFERENCES users(id),
  author TEXT NOT NULL,
  text TEXT NOT NULL,
  at TEXT NOT NULL
);
INSERT INTO deal_notes VALUES('note-101-1','tenant-avant','d-101','m-lucas','Lucas Ribeiro','Roberto confirmou a abertura da planilha de frota. Enviei o comparativo de SLA solicitado para validação interna.','2026-11-22T16:40:12.000Z');
INSERT INTO deal_notes VALUES('note-102-1','tenant-avant','d-102','m-mariana','Mariana Silva','Fernanda atendeu a reunião de diagnóstico. O principal requisito é integração com o ERP regional.','2026-08-11T10:15:30.000Z');
INSERT INTO deal_notes VALUES('note-103-1','tenant-avant','d-103','m-rafael','Rafael Costa','Eduardo aprovou a proposta multiunidades. A área financeira validará a condição de pagamento antes do fechamento.','2026-04-17T15:20:09.000Z');
CREATE TABLE tasks (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  title TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  priority TEXT NOT NULL CHECK(priority IN ('Alta','Média','Baixa')),
  assignee_id TEXT NOT NULL REFERENCES users(id),
  deal_id TEXT REFERENCES deals(id),
  "group" TEXT NOT NULL CHECK("group" IN ('Em Execução Hoje','Liderança e SLA','Backlog da Semana')),
  scheduled_date TEXT NOT NULL,
  start_hour INTEGER NOT NULL,
  duration_minutes INTEGER NOT NULL CHECK(duration_minutes > 0),
  elapsed_seconds INTEGER NOT NULL DEFAULT 0,
  running_since TEXT,
  done INTEGER NOT NULL DEFAULT 0,
  created_by_id TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL
);
INSERT INTO tasks VALUES('task-01','tenant-avant','Revisar proposta da Alpha Logística','Conferir margem e condições do aditivo.','Alta','m-lucas','d-101','Em Execução Hoje','2026-12-03',480,60,1800,'2026-12-03T16:46:56.695Z',0,'m-rafael','2026-12-03T14:46:56.695Z');
INSERT INTO tasks VALUES('task-02','tenant-avant','Levantar requisitos de integração','Mapear campos do ERP e responsável técnico.','Média','m-lucas','d-102','Em Execução Hoje','2026-12-03',600,90,2400,NULL,0,'m-mariana','2026-12-02T14:46:56.695Z');
INSERT INTO tasks VALUES('task-03','tenant-avant','Acompanhar homologação multiunidades','','Alta','m-rafael','d-103','Em Execução Hoje','2026-12-03',540,120,3600,NULL,0,'m-carla','2026-12-03T12:46:56.695Z');
INSERT INTO tasks VALUES('task-04','tenant-avant','Fechar documentação da NorteFarma','Registrar acessos e rotina de suporte.','Média','m-bruno','d-105','Em Execução Hoje','2026-12-03',660,60,900,NULL,0,'m-carla','2026-12-02T10:46:56.695Z');
INSERT INTO tasks VALUES('task-05','tenant-avant','Revisar forecast do time Sul','Conferir pipeline e riscos da semana.','Alta','m-rafael',NULL,'Liderança e SLA','2026-12-03',840,45,0,NULL,0,'m-carla','2026-12-03T11:46:56.695Z');
INSERT INTO tasks VALUES('task-06','tenant-avant','Atualizar política comercial','','Baixa','m-carla',NULL,'Liderança e SLA','2026-12-03',960,60,0,NULL,0,'m-carla','2026-12-03T10:46:56.695Z');
INSERT INTO tasks VALUES('task-07','tenant-avant','Enviar resumo executivo para a diretoria','Destacar receita, conversão e principais riscos.','Alta','m-mariana',NULL,'Liderança e SLA','2026-12-03',1020,60,1200,NULL,0,'m-carla','2026-12-03T08:46:56.695Z');
INSERT INTO tasks VALUES('task-08','tenant-avant','Planejar expansão de carteira Aliança','Listar oportunidades das unidades inativas.','Média','m-bruno','d-201','Backlog da Semana','2026-12-03',1080,90,0,NULL,0,'m-rafael','2026-12-02T08:46:56.695Z');
INSERT INTO tasks VALUES('task-09','tenant-avant','Contato de follow-up Horizonte','','Média','m-rafael','d-103','Em Execução Hoje','2026-12-04',480,30,0,NULL,0,'m-carla','2026-12-03T13:46:56.695Z');
INSERT INTO tasks VALUES('task-10','tenant-avant','Demo do módulo de SLA','Preparar roteiro para a equipe da Alpha.','Baixa','m-lucas','d-101','Em Execução Hoje','2026-12-04',540,60,0,NULL,0,'m-rafael','2026-12-03T12:46:56.695Z');
INSERT INTO tasks VALUES('task-11','tenant-avant','Validar dados de faturamento da Beta','Conferir a distinção entre receita prevista e faturada.','Média','m-carla',NULL,'Backlog da Semana','2026-12-04',660,60,0,NULL,0,'m-carla','2026-12-03T09:46:56.695Z');
INSERT INTO tasks VALUES('task-12','tenant-avant','Renovar assinatura do suporte premium','','Baixa','m-bruno','d-105','Backlog da Semana','2026-12-04',780,45,0,NULL,0,'m-rafael','2026-12-02T04:46:56.695Z');
INSERT INTO tasks VALUES('task-13','tenant-avant','Responder questionário de implantação','Consolidar respostas do decisor.','Alta','m-mariana','d-102','Em Execução Hoje','2026-12-04',900,60,0,NULL,0,'m-rafael','2026-12-03T07:46:56.695Z');
INSERT INTO tasks VALUES('task-14','tenant-avant','Auditar acessos da equipe de expansão','','Média','m-rafael',NULL,'Backlog da Semana','2026-12-04',960,60,0,NULL,0,'m-carla','2026-12-03T04:46:56.695Z');
CREATE TABLE task_subtasks (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES tasks(id),
  text TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  position INTEGER NOT NULL DEFAULT 0
);
INSERT INTO task_subtasks VALUES('subtask-01-1','task-01','Revisar tabela de preços',1,0);
INSERT INTO task_subtasks VALUES('subtask-01-2','task-01','Enviar proposta revisada',0,1);
INSERT INTO task_subtasks VALUES('subtask-02-1','task-02','Listar sistemas envolvidos',0,0);
INSERT INTO task_subtasks VALUES('subtask-02-2','task-02','Agendar workshop técnico',0,1);
INSERT INTO task_subtasks VALUES('subtask-03-1','task-03','Validar ambiente de homologação',1,0);
INSERT INTO task_subtasks VALUES('subtask-03-2','task-03','Registrar pendências das unidades',0,1);
INSERT INTO task_subtasks VALUES('subtask-04-1','task-04','Coletar acessos do cliente',1,0);
INSERT INTO task_subtasks VALUES('subtask-04-2','task-04','Enviar manual de operação',0,1);
INSERT INTO task_subtasks VALUES('subtask-07-1','task-07','Consolidar indicadores do funil',0,0);
INSERT INTO task_subtasks VALUES('subtask-09-1','task-09','Preparar argumentos comerciais',0,0);
INSERT INTO task_subtasks VALUES('subtask-13-1','task-13','Revisar respostas abertas',0,0);
INSERT INTO task_subtasks VALUES('subtask-14-1','task-14','Conferir perfis e permissões',0,0);
CREATE TABLE invites (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  kind TEXT NOT NULL CHECK(kind IN ('INTERNAL','COMPANY')),
  token TEXT NOT NULL,
  email TEXT NOT NULL,
  role_id TEXT,
  team_id TEXT,
  plan TEXT,
  max_users INTEGER,
  max_deals INTEGER,
  max_funnels INTEGER,
  trial_days INTEGER,
  company_name TEXT,
  cnpj TEXT,
  expires_at TEXT NOT NULL,
  accepted_at TEXT,
  created_by_id TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL
, document_type TEXT, cpf TEXT);
INSERT INTO invites VALUES('invite-internal-demo','tenant-avant','INTERNAL','demo-convite-equipe','novo.colaborador@avant.com.br','r-collab','team-sul',NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-12-10T16:46:56.695Z',NULL,'m-carla','2026-12-03T15:46:56.695Z',NULL,NULL);
INSERT INTO invites VALUES('invite-company-demo','tenant-avant','COMPANY','demo-convite-empresa','novo.empresa@exemplo.com.br','r-owner',NULL,'Starter',5,50,2,14,'Empresa Exemplo Ltda','52.908.411/0001-27','2026-12-17T16:46:56.695Z',NULL,'m-carla','2026-12-03T14:46:56.695Z',NULL,NULL);
INSERT INTO invites VALUES('inv-1615e34918e93fc8','tenant-9e3e57e9a43f3b9a','COMPANY','vwpVOdczV3eL8TntsJX6X96hBBES0j06','oljcestabasica@gmail.com',NULL,NULL,'90',5,1,5,30,'OLJ CESTAS','51359655000191','2026-12-15T14:13:56.299Z','2026-12-08T14:14:40.751Z','user-924f7b93b3ae0418','2026-12-08T14:13:56.299Z',NULL,NULL);
CREATE TABLE platform_invoices (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  amount_cents INTEGER NOT NULL CHECK(amount_cents >= 0),
  status TEXT NOT NULL CHECK(status IN ('PAGA','PENDENTE','ATRASADA')),
  issued_at TEXT NOT NULL,
  due_at TEXT NOT NULL,
  paid_at TEXT
);
INSERT INTO platform_invoices VALUES('invoice-avant-01','tenant-avant',489900,'PAGA','2026-07-06T16:46:56.695Z','2026-07-21T16:46:56.695Z','2026-07-19T16:46:56.695Z');
INSERT INTO platform_invoices VALUES('invoice-avant-02','tenant-avant',489900,'PAGA','2026-09-04T16:46:56.695Z','2026-09-19T16:46:56.695Z','2026-09-12T16:46:56.695Z');
INSERT INTO platform_invoices VALUES('invoice-beta-01','tenant-beta',149900,'PENDENTE','2026-11-15T16:46:56.695Z','2026-12-15T16:46:56.695Z',NULL);
INSERT INTO platform_invoices VALUES('invoice-beta-02','tenant-beta',149900,'ATRASADA','2026-10-16T16:46:56.695Z','2026-11-15T16:46:56.695Z',NULL);
CREATE TABLE audit_logs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT,
  actor_id TEXT,
  actor_name TEXT NOT NULL,
  action TEXT NOT NULL,
  detail TEXT NOT NULL,
  at TEXT NOT NULL
);
INSERT INTO audit_logs VALUES('aud-854a2bbcfafecc03','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','SETUP_COMPLETED','Primeiro superadmin criado via setup de primeiro acesso.','2026-11-30T03:22:27.811Z');
INSERT INTO audit_logs VALUES('aud-1b4f396c07e62356','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-11-30T12:52:14.238Z');
INSERT INTO audit_logs VALUES('aud-7989bc9c6a1cb794','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','PLATFORM_IMPERSONATION_STARTED','Impersonação iniciada no tenant tenant-fd268514829f6e87.','2026-11-30T12:53:24.496Z');
INSERT INTO audit_logs VALUES('aud-3fbfa14dafbdc192','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','PLATFORM_IMPERSONATION_STOPPED','Impersonação encerrada.','2026-11-30T18:37:32.398Z');
INSERT INTO audit_logs VALUES('aud-da7befcbc3685fc1','tenant-fd268514829f6e87','user-36eee0b380ff858c','Lima Web Vision','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-11-30T18:54:33.737Z');
INSERT INTO audit_logs VALUES('aud-8c7b43685820756e','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','FUNNEL_CREATED','Operação FUNNEL_CREATED concluída com sucesso.','2026-11-30T18:54:34.306Z');
INSERT INTO audit_logs VALUES('aud-1983925cd514be35','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','FUNNEL_UPDATED','Operação FUNNEL_UPDATED concluída com sucesso.','2026-11-30T18:54:41.795Z');
INSERT INTO audit_logs VALUES('aud-4e0fcb7a91627038','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','FUNNEL_CREATED','Operação FUNNEL_CREATED concluída com sucesso.','2026-11-30T18:55:00.126Z');
INSERT INTO audit_logs VALUES('aud-860cea3d242426fb','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','FUNNEL_CREATED','Operação FUNNEL_CREATED concluída com sucesso.','2026-11-30T18:55:02.970Z');
INSERT INTO audit_logs VALUES('aud-ea134e766a3e1296','tenant-fd268514829f6e87','user-36eee0b380ff858c','Lima Web Vision','STAGE_CREATED','Operação STAGE_CREATED concluída com sucesso.','2026-11-30T18:55:10.715Z');
INSERT INTO audit_logs VALUES('aud-744175b03b9f9b21','tenant-fd268514829f6e87','user-36eee0b380ff858c','Lima Web Vision','COMPANY_CREATED','Operação COMPANY_CREATED concluída com sucesso.','2026-11-30T18:56:23.590Z');
INSERT INTO audit_logs VALUES('aud-72a53ea420651d86','tenant-fd268514829f6e87','user-36eee0b380ff858c','Lima Web Vision','CONTACT_CREATED','Operação CONTACT_CREATED concluída com sucesso.','2026-11-30T18:56:58.761Z');
INSERT INTO audit_logs VALUES('aud-e04883c3abe099a2','tenant-fd268514829f6e87','user-36eee0b380ff858c','Lima Web Vision','DEAL_CREATED','Operação DEAL_CREATED concluída com sucesso.','2026-11-30T18:57:13.568Z');
INSERT INTO audit_logs VALUES('aud-087566852c74a168','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-11-30T19:03:36.687Z');
INSERT INTO audit_logs VALUES('aud-cc11165ba6169880','tenant-fd268514829f6e87','user-36eee0b380ff858c','Lima Web Vision','STAGE_CREATED','Operação STAGE_CREATED concluída com sucesso.','2026-11-30T19:37:11.218Z');
INSERT INTO audit_logs VALUES('aud-44d8abdcc3f68acd','tenant-fd268514829f6e87','user-36eee0b380ff858c','Lima Web Vision','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-01T23:09:38.127Z');
INSERT INTO audit_logs VALUES('aud-e55f2d8230349fc1','tenant-fd268514829f6e87','user-36eee0b380ff858c','Lima Web Vision','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-01T23:13:20.058Z');
INSERT INTO audit_logs VALUES('aud-43b45475260ed2c7','tenant-fd268514829f6e87','user-36eee0b380ff858c','Lima Web Vision','STAGE_CREATED','Operação STAGE_CREATED concluída com sucesso.','2026-12-01T23:14:38.772Z');
INSERT INTO audit_logs VALUES('aud-fdd8bcfdff6c1573','tenant-fd268514829f6e87','user-36eee0b380ff858c','Lima Web Vision','DEAL_STAGE_CHANGED','Operação DEAL_STAGE_CHANGED concluída com sucesso.','2026-12-01T23:14:47.655Z');
INSERT INTO audit_logs VALUES('aud-9c99274684abce66','tenant-fd268514829f6e87','user-36eee0b380ff858c','Lima Web Vision','DEAL_STAGE_CHANGED','Operação DEAL_STAGE_CHANGED concluída com sucesso.','2026-12-01T23:14:49.775Z');
INSERT INTO audit_logs VALUES('aud-fd72e7240809300d','tenant-fd268514829f6e87','user-36eee0b380ff858c','Lima Web Vision','DEAL_STAGE_CHANGED','Operação DEAL_STAGE_CHANGED concluída com sucesso.','2026-12-01T23:15:02.814Z');
INSERT INTO audit_logs VALUES('aud-4b782260745a436c','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-02T02:18:21.149Z');
INSERT INTO audit_logs VALUES('aud-b6c37acdd791df78','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','STAGE_CREATED','Operação STAGE_CREATED concluída com sucesso.','2026-12-02T02:20:23.057Z');
INSERT INTO audit_logs VALUES('aud-3288cf84969eaf59','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','STAGE_UPDATED','Operação STAGE_UPDATED concluída com sucesso.','2026-12-02T02:20:25.293Z');
INSERT INTO audit_logs VALUES('aud-e509b6fbc299c081','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','FUNNEL_CREATED','Operação FUNNEL_CREATED concluída com sucesso.','2026-12-02T02:20:56.095Z');
INSERT INTO audit_logs VALUES('aud-91b9c6a97b40e9f7','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','STAGE_CREATED','Operação STAGE_CREATED concluída com sucesso.','2026-12-02T02:21:07.281Z');
INSERT INTO audit_logs VALUES('aud-fd66d8de986a43b4','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','STAGE_CREATED','Operação STAGE_CREATED concluída com sucesso.','2026-12-02T02:21:16.227Z');
INSERT INTO audit_logs VALUES('aud-7638c4d161757917','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','STAGE_CREATED','Operação STAGE_CREATED concluída com sucesso.','2026-12-02T02:21:23.269Z');
INSERT INTO audit_logs VALUES('aud-50ed039b82b104b3','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','STAGE_CREATED','Operação STAGE_CREATED concluída com sucesso.','2026-12-02T02:21:26.261Z');
INSERT INTO audit_logs VALUES('aud-ef2eb26e181aebb7','tenant-fd268514829f6e87','user-36eee0b380ff858c','Lima Web Vision','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-02T02:28:03.202Z');
INSERT INTO audit_logs VALUES('aud-a4a7531c40c541dd','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','PLATFORM_IMPERSONATION_STARTED','Impersonação iniciada no tenant tenant-fd268514829f6e87.','2026-12-02T02:28:47.986Z');
INSERT INTO audit_logs VALUES('aud-a11910d8f4ebfb51','tenant-fd268514829f6e87','user-36eee0b380ff858c','Lima Web Vision','PLATFORM_IMPERSONATION_STARTED','Impersonação iniciada no tenant tenant-fd268514829f6e87.','2026-12-02T02:29:54.287Z');
INSERT INTO audit_logs VALUES('aud-a7b833e3de4638f9','tenant-fd268514829f6e87','user-36eee0b380ff858c','Lima Web Vision','PLATFORM_IMPERSONATION_STOPPED','Impersonação encerrada.','2026-12-02T02:30:03.995Z');
INSERT INTO audit_logs VALUES('aud-39f4d98ffc562003','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','PLATFORM_IMPERSONATION_STOPPED','Impersonação encerrada.','2026-12-02T02:31:01.807Z');
INSERT INTO audit_logs VALUES('aud-0e4750c362bece85','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','STAGE_UPDATED','Operação STAGE_UPDATED concluída com sucesso.','2026-12-02T02:32:31.170Z');
INSERT INTO audit_logs VALUES('aud-fc2a9484945ef315','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','STAGE_UPDATED','Operação STAGE_UPDATED concluída com sucesso.','2026-12-02T02:32:37.204Z');
INSERT INTO audit_logs VALUES('aud-7a82a27b81fdb24b','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','STAGE_UPDATED','Operação STAGE_UPDATED concluída com sucesso.','2026-12-02T02:32:42.884Z');
INSERT INTO audit_logs VALUES('aud-6bf25b32762243e2','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','STAGE_UPDATED','Operação STAGE_UPDATED concluída com sucesso.','2026-12-02T02:32:45.835Z');
INSERT INTO audit_logs VALUES('aud-8bda9e8d6337f70c','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','FUNNEL_CREATED','Operação FUNNEL_CREATED concluída com sucesso.','2026-12-02T02:32:52.303Z');
INSERT INTO audit_logs VALUES('aud-4a673712dfb6679c','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','STAGE_CREATED','Operação STAGE_CREATED concluída com sucesso.','2026-12-02T02:32:52.348Z');
INSERT INTO audit_logs VALUES('aud-f23b52be46ee3849','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','STAGE_CREATED','Operação STAGE_CREATED concluída com sucesso.','2026-12-02T02:32:52.395Z');
INSERT INTO audit_logs VALUES('aud-f62f76aab9cec428','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','STAGE_CREATED','Operação STAGE_CREATED concluída com sucesso.','2026-12-02T02:32:52.439Z');
INSERT INTO audit_logs VALUES('aud-eb38ba24e6a1415d','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','STAGE_CREATED','Operação STAGE_CREATED concluída com sucesso.','2026-12-02T02:32:52.485Z');
INSERT INTO audit_logs VALUES('aud-d0e0c940bc2cc506','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','DEAL_STAGE_CHANGED','Operação DEAL_STAGE_CHANGED concluída com sucesso.','2026-12-02T02:33:30.800Z');
INSERT INTO audit_logs VALUES('aud-b94747ac10bb9ba7','tenant-fd268514829f6e87','user-36eee0b380ff858c','Lima Web Vision','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-02T02:48:28.802Z');
INSERT INTO audit_logs VALUES('aud-e13a1e87eeb5d1f9','tenant-fd268514829f6e87','user-36eee0b380ff858c','Lima Web Vision','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-02T21:15:22.270Z');
INSERT INTO audit_logs VALUES('aud-359e8fcb15e5e868','tenant-fd268514829f6e87','user-36eee0b380ff858c','Lima Web Vision','DEAL_CREATED','Operação DEAL_CREATED concluída com sucesso.','2026-12-02T21:16:13.307Z');
INSERT INTO audit_logs VALUES('aud-87e03104db1f9d44','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-03T02:00:00.258Z');
INSERT INTO audit_logs VALUES('aud-073d586812dc593d','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','COMPANY_CREATED','Operação COMPANY_CREATED concluída com sucesso.','2026-12-03T02:04:26.216Z');
INSERT INTO audit_logs VALUES('aud-7bd4e81af493d876','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','CONTACT_CREATED','Operação CONTACT_CREATED concluída com sucesso.','2026-12-03T02:04:47.699Z');
INSERT INTO audit_logs VALUES('aud-1e229039770b7cd2','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','DEAL_CREATED','Operação DEAL_CREATED concluída com sucesso.','2026-12-03T02:05:00.368Z');
INSERT INTO audit_logs VALUES('aud-565e7a2810346c8b','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','DEAL_OUTCOME_RECORDED','Operação DEAL_OUTCOME_RECORDED concluída com sucesso.','2026-12-03T02:06:16.944Z');
INSERT INTO audit_logs VALUES('aud-e3a42db2623b805e','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','DEAL_OUTCOME_RECORDED','Operação DEAL_OUTCOME_RECORDED concluída com sucesso.','2026-12-03T02:06:21.372Z');
INSERT INTO audit_logs VALUES('aud-c31ba94bd9b98701','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','FUNNEL_UPDATED','Operação FUNNEL_UPDATED concluída com sucesso.','2026-12-03T02:07:29.669Z');
INSERT INTO audit_logs VALUES('aud-28a4fbf09383d973','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','STAGE_UPDATED','Operação STAGE_UPDATED concluída com sucesso.','2026-12-03T02:07:58.862Z');
INSERT INTO audit_logs VALUES('aud-16b678fe8fe2aa0f','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','STAGE_UPDATED','Operação STAGE_UPDATED concluída com sucesso.','2026-12-03T02:08:26.116Z');
INSERT INTO audit_logs VALUES('aud-e5bce95086c52ba7','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','STAGE_UPDATED','Operação STAGE_UPDATED concluída com sucesso.','2026-12-03T02:08:28.688Z');
INSERT INTO audit_logs VALUES('aud-e1888efa47b7c38b','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','STAGE_CREATED','Operação STAGE_CREATED concluída com sucesso.','2026-12-03T02:08:49.671Z');
INSERT INTO audit_logs VALUES('aud-68012485ce42a8a8','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','STAGE_CREATED','Operação STAGE_CREATED concluída com sucesso.','2026-12-03T02:08:57.647Z');
INSERT INTO audit_logs VALUES('aud-a55a76dd9a1a0995','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','STAGE_CREATED','Operação STAGE_CREATED concluída com sucesso.','2026-12-03T02:09:20.480Z');
INSERT INTO audit_logs VALUES('aud-3cb0c0da7e14ee39','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','FUNNEL_UPDATED','Operação FUNNEL_UPDATED concluída com sucesso.','2026-12-03T02:09:30.290Z');
INSERT INTO audit_logs VALUES('aud-d1c134f2688a3c3e','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','COMPANY_CREATED','Operação COMPANY_CREATED concluída com sucesso.','2026-12-03T02:14:07.164Z');
INSERT INTO audit_logs VALUES('aud-f25c249f9b920add','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','CONTACT_CREATED','Operação CONTACT_CREATED concluída com sucesso.','2026-12-03T02:24:58.541Z');
INSERT INTO audit_logs VALUES('aud-c9f1fd912d261019','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','DEAL_CREATED','Operação DEAL_CREATED concluída com sucesso.','2026-12-03T02:25:43.132Z');
INSERT INTO audit_logs VALUES('aud-2f929db54f19fa85','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','DEAL_OUTCOME_RECORDED','Operação DEAL_OUTCOME_RECORDED concluída com sucesso.','2026-12-03T02:27:19.893Z');
INSERT INTO audit_logs VALUES('aud-d6a507ce546088ca','tenant-fd268514829f6e87','user-36eee0b380ff858c','Lima Web Vision','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-03T14:43:21.003Z');
INSERT INTO audit_logs VALUES('audit-01','tenant-avant','m-carla','Carla Mendes','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-03T16:42:56.695Z');
INSERT INTO audit_logs VALUES('audit-02','tenant-avant','m-lucas','Lucas Ribeiro','DEAL_CREATED','Criou o negócio Contrato Implantação Frota Sul.','2026-11-28T16:46:56.695Z');
INSERT INTO audit_logs VALUES('audit-03','tenant-avant','m-mariana','Mariana Silva','DEAL_STAGE_CHANGED','Moveu Contrato Migração CRM Regional de Prospecção para Diagnóstico.','2026-11-29T16:46:56.695Z');
INSERT INTO audit_logs VALUES('audit-04','tenant-avant','m-lucas','Lucas Ribeiro','DEAL_CHECKLIST_COMPLETED','Concluiu “Contato decisor validado” em Contrato Implantação Frota Sul.','2026-11-30T16:46:56.695Z');
INSERT INTO audit_logs VALUES('audit-05','tenant-avant','m-rafael','Rafael Costa','DEAL_STAGE_CHANGED','Moveu Contrato Multi-Unidades Horizonte de Diagnóstico para Proposta Enviada.','2026-12-01T16:46:56.695Z');
INSERT INTO audit_logs VALUES('audit-06','tenant-avant','m-bruno','Bruno Alves','DEAL_CHECKLIST_COMPLETED','Concluiu o checklist de fechamento do Contrato Anual NorteFarma.','2026-12-02T14:46:56.695Z');
INSERT INTO audit_logs VALUES('audit-07','tenant-beta','beta-beatriz','Beatriz Lima','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-01T16:46:56.695Z');
INSERT INTO audit_logs VALUES('audit-08','tenant-beta','beta-beatriz','Beatriz Lima','DEAL_CREATED','Criou o negócio Implantação CRM Beta Serviços.','2026-11-23T16:46:56.695Z');
INSERT INTO audit_logs VALUES('aud-0971920bbb2dd9bb','tenant-fd268514829f6e87','user-36eee0b380ff858c','Lima Web Vision','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-03T22:34:20.604Z');
INSERT INTO audit_logs VALUES('aud-bb734d51f8787911','tenant-fd268514829f6e87','user-36eee0b380ff858c','Lima Web Vision','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-04T15:27:35.510Z');
INSERT INTO audit_logs VALUES('aud-b267100bc87424ec','tenant-fd268514829f6e87','user-36eee0b380ff858c','Lima Web Vision','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-04T15:31:25.748Z');
INSERT INTO audit_logs VALUES('aud-d258842a08fbef5b','tenant-fd268514829f6e87','user-36eee0b380ff858c','Lima Web Vision','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-04T15:32:23.232Z');
INSERT INTO audit_logs VALUES('aud-4f1480880a0e7e54','tenant-fd268514829f6e87','user-36eee0b380ff858c','Lima Web Vision','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-04T16:29:20.110Z');
INSERT INTO audit_logs VALUES('aud-9357df87cf492452','tenant-fd268514829f6e87','user-36eee0b380ff858c','Lima Web Vision','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-06T15:01:15.920Z');
INSERT INTO audit_logs VALUES('aud-7f8c98c141725901','tenant-avant','m-carla','Carla Mendes','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-07T04:59:24.400Z');
INSERT INTO audit_logs VALUES('aud-06444cad7e9c2412','tenant-avant','m-carla','Carla Mendes','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-07T05:00:11.422Z');
INSERT INTO audit_logs VALUES('aud-3d5e0723a49a872c','tenant-avant','m-carla','Carla Mendes','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-07T05:00:36.851Z');
INSERT INTO audit_logs VALUES('aud-0d3bee6961726719','tenant-avant','m-carla','Carla Mendes','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-07T05:05:06.964Z');
INSERT INTO audit_logs VALUES('aud-0a9581fb88303f84','tenant-avant','m-carla','Carla Mendes','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-07T05:06:16.929Z');
INSERT INTO audit_logs VALUES('aud-e35d71daba265c71','tenant-avant','m-carla','Carla Mendes','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-07T05:11:44.216Z');
INSERT INTO audit_logs VALUES('aud-f6487f325c730f9b','tenant-avant','m-carla','Carla Mendes','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-07T05:14:01.769Z');
INSERT INTO audit_logs VALUES('aud-0af45e74f6f50b8d','tenant-avant','m-carla','Carla Mendes','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-07T05:16:16.702Z');
INSERT INTO audit_logs VALUES('aud-a80baace1a284141','tenant-avant','m-carla','Carla Mendes','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-07T05:18:11.917Z');
INSERT INTO audit_logs VALUES('aud-4d0d6825a8a5315e','tenant-avant','m-carla','Carla Mendes','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-07T05:21:38.138Z');
INSERT INTO audit_logs VALUES('aud-921eb010f71d01b8','tenant-avant','m-carla','Carla Mendes','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-07T05:24:34.182Z');
INSERT INTO audit_logs VALUES('aud-5e227825c85e719f','tenant-avant','m-carla','Carla Mendes','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-07T05:28:01.916Z');
INSERT INTO audit_logs VALUES('aud-82b3f4093e952f03','tenant-avant','m-carla','Carla Mendes','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-07T05:31:35.118Z');
INSERT INTO audit_logs VALUES('aud-3e683e4bd40e83b1','tenant-avant','m-carla','Carla Mendes','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-07T05:49:24.702Z');
INSERT INTO audit_logs VALUES('aud-0839f3e52cdca2f2','tenant-avant','m-carla','Carla Mendes','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-07T05:53:23.141Z');
INSERT INTO audit_logs VALUES('aud-6a81dd0537409b40','tenant-avant','m-carla','Carla Mendes','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-07T06:04:12.339Z');
INSERT INTO audit_logs VALUES('aud-e3629d88dc834e18','tenant-fd268514829f6e87','user-36eee0b380ff858c','Lima Web Vision','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-07T13:54:22.116Z');
INSERT INTO audit_logs VALUES('aud-52a036dc674493be','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-07T13:56:05.655Z');
INSERT INTO audit_logs VALUES('aud-97d2db03b4d3c239','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','CONTACT_CREATED','Operação CONTACT_CREATED concluída com sucesso.','2026-12-07T13:57:25.415Z');
INSERT INTO audit_logs VALUES('aud-fa2be0443e310208','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','DEAL_CREATED','Operação DEAL_CREATED concluída com sucesso.','2026-12-07T13:57:31.867Z');
INSERT INTO audit_logs VALUES('aud-503a8fb069629076','tenant-avant','m-carla','Carla Mendes','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-07T13:57:32.193Z');
INSERT INTO audit_logs VALUES('aud-a0e0962d2f739729','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','DEAL_OUTCOME_RECORDED','Operação DEAL_OUTCOME_RECORDED concluída com sucesso.','2026-12-07T13:58:17.377Z');
INSERT INTO audit_logs VALUES('aud-040d3fc9b72e46e0','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','COMPANY_CREATED','Operação COMPANY_CREATED concluída com sucesso.','2026-12-07T14:00:32.183Z');
INSERT INTO audit_logs VALUES('aud-96fbbc3c34198a81','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','CONTACT_CREATED','Operação CONTACT_CREATED concluída com sucesso.','2026-12-07T14:00:38.450Z');
INSERT INTO audit_logs VALUES('aud-84d13f992b95b2aa','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','DEAL_CREATED','Operação DEAL_CREATED concluída com sucesso.','2026-12-07T14:00:49.752Z');
INSERT INTO audit_logs VALUES('aud-f9e223d23310001a','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','DEAL_OUTCOME_RECORDED','Operação DEAL_OUTCOME_RECORDED concluída com sucesso.','2026-12-07T14:01:26.520Z');
INSERT INTO audit_logs VALUES('aud-7a699454a75ad92e','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','CHECKLIST_CATALOG_KEY_CREATED','Operação CHECKLIST_CATALOG_KEY_CREATED concluída com sucesso.','2026-12-07T14:03:40.164Z');
INSERT INTO audit_logs VALUES('aud-93022bef2311fdda','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','STAGE_UPDATED','Operação STAGE_UPDATED concluída com sucesso.','2026-12-07T14:03:42.095Z');
INSERT INTO audit_logs VALUES('aud-a0cee81685ee7b52','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','STAGE_UPDATED','Operação STAGE_UPDATED concluída com sucesso.','2026-12-07T14:03:42.980Z');
INSERT INTO audit_logs VALUES('aud-ee65d3ce08f7bf70','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','STAGE_UPDATED','Operação STAGE_UPDATED concluída com sucesso.','2026-12-07T14:03:44.557Z');
INSERT INTO audit_logs VALUES('aud-35861ffbdd1ff70c','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','STAGE_UPDATED','Operação STAGE_UPDATED concluída com sucesso.','2026-12-07T14:03:45.838Z');
INSERT INTO audit_logs VALUES('aud-6b23baf50c1aa030','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-07T14:09:28.645Z');
INSERT INTO audit_logs VALUES('aud-a29372c76c037a87','tenant-limawebvision','user-36eee0b380ff858c','Lima Web Vision','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-07T18:14:36.987Z');
INSERT INTO audit_logs VALUES('aud-620690bab500876f','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-07T19:57:21.744Z');
INSERT INTO audit_logs VALUES('aud-77d1f4ed728ffa05','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-08T14:07:52.308Z');
INSERT INTO audit_logs VALUES('aud-05e6c8ddcff6e61c','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-08T14:12:51.579Z');
INSERT INTO audit_logs VALUES('aud-e7aff491900c9318','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','PLATFORM_INVITE_CREATED','Operação PLATFORM_INVITE_CREATED concluída com sucesso.','2026-12-08T14:13:56.305Z');
INSERT INTO audit_logs VALUES('aud-ef6ce0cdac297461','tenant-9e3e57e9a43f3b9a','user-b8c2e3f3f29f1115','OLJ CESTAS / CESTAO','REGISTRATION_COMPLETED','Tenant OLJ CESTAS criado a partir do convite inv-1615e34918e93fc8.','2026-12-08T14:14:40.751Z');
INSERT INTO audit_logs VALUES('aud-bada09d83f2bf246','tenant-9e3e57e9a43f3b9a','user-b8c2e3f3f29f1115','OLJ CESTAS / CESTAO','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-08T14:14:54.848Z');
INSERT INTO audit_logs VALUES('aud-a516ab1c1f957c82','tenant-9e3e57e9a43f3b9a','user-b8c2e3f3f29f1115','OLJ CESTAS / CESTAO','FUNNEL_CREATED','Operação FUNNEL_CREATED concluída com sucesso.','2026-12-08T14:18:41.363Z');
INSERT INTO audit_logs VALUES('aud-24812edb5c76d67f','tenant-9e3e57e9a43f3b9a','user-b8c2e3f3f29f1115','OLJ CESTAS / CESTAO','COMPANY_CREATED','Operação COMPANY_CREATED concluída com sucesso.','2026-12-08T14:20:17.868Z');
INSERT INTO audit_logs VALUES('aud-0bc97077dd6f144e','tenant-9e3e57e9a43f3b9a','user-b8c2e3f3f29f1115','OLJ CESTAS / CESTAO','CONTACT_CREATED','Operação CONTACT_CREATED concluída com sucesso.','2026-12-08T14:20:28.761Z');
INSERT INTO audit_logs VALUES('aud-6a068a100c4fcbd2','tenant-9e3e57e9a43f3b9a','user-b8c2e3f3f29f1115','OLJ CESTAS / CESTAO','STAGE_CREATED','Operação STAGE_CREATED concluída com sucesso.','2026-12-08T14:20:54.171Z');
INSERT INTO audit_logs VALUES('aud-1ea363c6b46b459e','tenant-9e3e57e9a43f3b9a','user-b8c2e3f3f29f1115','OLJ CESTAS / CESTAO','STAGE_UPDATED','Operação STAGE_UPDATED concluída com sucesso.','2026-12-08T14:21:07.601Z');
INSERT INTO audit_logs VALUES('aud-3bb493db5b8d3b6c','tenant-9e3e57e9a43f3b9a','user-b8c2e3f3f29f1115','OLJ CESTAS / CESTAO','STAGE_CREATED','Operação STAGE_CREATED concluída com sucesso.','2026-12-08T14:23:31.322Z');
INSERT INTO audit_logs VALUES('aud-267942959c7f6054','tenant-9e3e57e9a43f3b9a','user-b8c2e3f3f29f1115','OLJ CESTAS / CESTAO','STAGE_CREATED','Operação STAGE_CREATED concluída com sucesso.','2026-12-08T14:23:41.241Z');
INSERT INTO audit_logs VALUES('aud-c54a5edb4b154793','tenant-9e3e57e9a43f3b9a','user-b8c2e3f3f29f1115','OLJ CESTAS / CESTAO','STAGE_CREATED','Operação STAGE_CREATED concluída com sucesso.','2026-12-08T14:23:54.482Z');
INSERT INTO audit_logs VALUES('aud-928511d82c71271f','tenant-9e3e57e9a43f3b9a','user-b8c2e3f3f29f1115','OLJ CESTAS / CESTAO','STAGE_CREATED','Operação STAGE_CREATED concluída com sucesso.','2026-12-08T14:23:59.201Z');
INSERT INTO audit_logs VALUES('aud-3524b60bf603b777','tenant-9e3e57e9a43f3b9a','user-b8c2e3f3f29f1115','OLJ CESTAS / CESTAO','STAGE_CREATED','Operação STAGE_CREATED concluída com sucesso.','2026-12-08T14:24:15.915Z');
INSERT INTO audit_logs VALUES('aud-a978fee67c043cf0','tenant-9e3e57e9a43f3b9a','user-b8c2e3f3f29f1115','OLJ CESTAS / CESTAO','STAGE_UPDATED','Operação STAGE_UPDATED concluída com sucesso.','2026-12-08T14:24:17.171Z');
INSERT INTO audit_logs VALUES('aud-7ce3afbfa78805cb','tenant-9e3e57e9a43f3b9a','user-b8c2e3f3f29f1115','OLJ CESTAS / CESTAO','STAGE_UPDATED','Operação STAGE_UPDATED concluída com sucesso.','2026-12-08T14:24:18.166Z');
INSERT INTO audit_logs VALUES('aud-da8ca4462e44e75a','tenant-9e3e57e9a43f3b9a','user-b8c2e3f3f29f1115','OLJ CESTAS / CESTAO','FUNNEL_UPDATED','Operação FUNNEL_UPDATED concluída com sucesso.','2026-12-08T14:24:22.860Z');
INSERT INTO audit_logs VALUES('aud-39f97fd88ccf594b','tenant-9e3e57e9a43f3b9a','user-b8c2e3f3f29f1115','OLJ CESTAS / CESTAO','DEAL_CREATED','Operação DEAL_CREATED concluída com sucesso.','2026-12-08T14:30:38.505Z');
INSERT INTO audit_logs VALUES('aud-5128b88c12ab9ab1','tenant-9e3e57e9a43f3b9a','user-b8c2e3f3f29f1115','OLJ CESTAS / CESTAO','DEAL_STAGE_CHANGED','Operação DEAL_STAGE_CHANGED concluída com sucesso.','2026-12-08T14:31:03.522Z');
INSERT INTO audit_logs VALUES('aud-9b7684bb98522d9b','tenant-9e3e57e9a43f3b9a','user-b8c2e3f3f29f1115','OLJ CESTAS / CESTAO','DEAL_STAGE_CHANGED','Operação DEAL_STAGE_CHANGED concluída com sucesso.','2026-12-08T14:31:06.421Z');
INSERT INTO audit_logs VALUES('aud-2b67ac6550681484','tenant-9e3e57e9a43f3b9a','user-b8c2e3f3f29f1115','OLJ CESTAS / CESTAO','DEAL_OUTCOME_RECORDED','Operação DEAL_OUTCOME_RECORDED concluída com sucesso.','2026-12-08T14:31:35.113Z');
INSERT INTO audit_logs VALUES('aud-67b8ddb9c7dcc87c','tenant-limawebvision','user-36eee0b380ff858c','Lima Web Vision','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-08T16:24:54.154Z');
INSERT INTO audit_logs VALUES('aud-4e21ff1f539ceafc','tenant-fd268514829f6e87','user-924f7b93b3ae0418','Marcelo','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-09T19:05:18.556Z');
INSERT INTO audit_logs VALUES('aud-65f8af2801c1d6e4','tenant-limawebvision','user-36eee0b380ff858c','Lima Web Vision','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-10T18:40:21.807Z');
INSERT INTO audit_logs VALUES('aud-68502dfb0af600f6','tenant-limawebvision','user-36eee0b380ff858c','Lima Web Vision','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-10T18:40:54.996Z');
INSERT INTO audit_logs VALUES('aud-3933d105fce19c8b','tenant-limawebvision','user-36eee0b380ff858c','Lima Web Vision','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-10T19:23:22.424Z');
INSERT INTO audit_logs VALUES('aud-5fe578e656c51c68','tenant-limawebvision','user-36eee0b380ff858c','Lima Web Vision','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-10T19:23:35.951Z');
INSERT INTO audit_logs VALUES('aud-062a68583d9b23ba','tenant-limawebvision','user-36eee0b380ff858c','Lima Web Vision','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-10T20:44:24.512Z');
INSERT INTO audit_logs VALUES('aud-48e38d71ecbeac3a','tenant-limawebvision','user-36eee0b380ff858c','Lima Web Vision','AUTH_LOGIN','Acesso realizado com sucesso pelo painel web.','2026-12-10T20:50:29.814Z');
CREATE TABLE notifications (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  user_id TEXT REFERENCES users(id),
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  at TEXT NOT NULL,
  read_at TEXT
);
INSERT INTO notifications VALUES('notification-01','tenant-avant','m-carla','TASK','Tarefa em andamento','Lucas iniciou “Revisar proposta da Alpha Logística”.','2026-12-03T16:34:56.695Z',NULL);
INSERT INTO notifications VALUES('notification-02','tenant-avant','m-carla','DEAL','Negociação avançada','Contrato Multi-Unidades Horizonte chegou à etapa Proposta Enviada.','2026-12-03T14:46:56.695Z',NULL);
INSERT INTO notifications VALUES('notification-03','tenant-avant','m-carla','SLA','Revisão de forecast pendente','O forecast do time Sul precisa ser revisado até o final do dia.','2026-12-03T11:46:56.695Z',NULL);
INSERT INTO notifications VALUES('notification-04','tenant-avant','m-carla','DEAL','Contrato concluído','Bruno concluiu o checklist de fechamento do Contrato Anual NorteFarma.','2026-12-02T14:46:56.695Z','2026-12-02T20:46:56.695Z');
INSERT INTO notifications VALUES('ntf-520ab176ec476a06','tenant-9e3e57e9a43f3b9a','user-b8c2e3f3f29f1115','REGISTRATION','Conta ativada','Bem-vindo ao OLJ CESTAS. Sua conta está pronta para uso.','2026-12-08T14:14:40.751Z','2026-12-08T14:30:12.676Z');
CREATE TABLE tenant_usage (
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  day TEXT NOT NULL,
  api_calls INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(tenant_id, day)
);
INSERT INTO tenant_usage VALUES('tenant-fd268514829f6e87','2026-11-30',416);
INSERT INTO tenant_usage VALUES('tenant-fd268514829f6e87','2026-12-01',160);
INSERT INTO tenant_usage VALUES('tenant-fd268514829f6e87','2026-12-02',674);
INSERT INTO tenant_usage VALUES('tenant-fd268514829f6e87','2026-12-03',373);
INSERT INTO tenant_usage VALUES('tenant-fd268514829f6e87','2026-12-04',94);
INSERT INTO tenant_usage VALUES('tenant-fd268514829f6e87','2026-12-06',15);
INSERT INTO tenant_usage VALUES('tenant-avant','2026-12-07',430);
INSERT INTO tenant_usage VALUES('tenant-fd268514829f6e87','2026-12-07',449);
INSERT INTO tenant_usage VALUES('tenant-limawebvision','2026-12-07',93);
INSERT INTO tenant_usage VALUES('tenant-fd268514829f6e87','2026-12-08',73);
INSERT INTO tenant_usage VALUES('tenant-9e3e57e9a43f3b9a','2026-12-08',389);
INSERT INTO tenant_usage VALUES('tenant-limawebvision','2026-12-08',88);
INSERT INTO tenant_usage VALUES('tenant-fd268514829f6e87','2026-12-09',23);
INSERT INTO tenant_usage VALUES('tenant-limawebvision','2026-12-10',16);
CREATE TABLE release_reads (
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  version TEXT NOT NULL,
  read_at TEXT NOT NULL,
  PRIMARY KEY(tenant_id, user_id, version)
);
INSERT INTO release_reads VALUES('tenant-fd268514829f6e87','user-36eee0b380ff858c','0.1.0','2026-12-03T22:35:02.780Z');
INSERT INTO release_reads VALUES('tenant-fd268514829f6e87','user-36eee0b380ff858c','0.2.0','2026-12-06T15:01:27.338Z');
INSERT INTO release_reads VALUES('tenant-avant','m-carla','0.2.0','2026-12-07T05:21:39.234Z');
INSERT INTO release_reads VALUES('tenant-fd268514829f6e87','user-924f7b93b3ae0418','0.2.0','2026-12-07T13:56:06.726Z');
INSERT INTO release_reads VALUES('tenant-fd268514829f6e87','user-924f7b93b3ae0418','0.1.0','2026-12-07T13:56:17.861Z');
INSERT INTO release_reads VALUES('tenant-limawebvision','user-36eee0b380ff858c','0.2.0','2026-12-07T18:14:40.787Z');
INSERT INTO release_reads VALUES('tenant-limawebvision','user-36eee0b380ff858c','0.1.0','2026-12-07T18:17:51.817Z');
INSERT INTO release_reads VALUES('tenant-9e3e57e9a43f3b9a','user-b8c2e3f3f29f1115','0.2.0','2026-12-08T14:14:58.256Z');
INSERT INTO release_reads VALUES('tenant-9e3e57e9a43f3b9a','user-b8c2e3f3f29f1115','0.1.0','2026-12-08T14:15:32.329Z');
CREATE TABLE channel_connections (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  name TEXT NOT NULL,
  instance TEXT NOT NULL,
  base_url TEXT NOT NULL,
  api_key_encrypted TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('connected', 'disconnected', 'error')) DEFAULT 'disconnected',
  created_at TEXT NOT NULL
);
INSERT INTO channel_connections VALUES('conn-9347e0db428a5a27','tenant-fd268514829f6e87','Baileygate','baileygate','http://127.0.0.1:3000','9StzYD3W2kqS1maqjRPDLH81JM4rpscEJ2pLjqUpQArYUyjNvgF5GAI=','connected','2026-12-04T15:36:07.995Z');
INSERT INTO channel_connections VALUES('conn-5b62d20485a6fec99d09c3e3','tenant-limawebvision','Baileygate','baileygate','http://127.0.0.1:3000','Udhjk1QFph+W5qFAeOGMwx8mQrhq2Lh/Ic17OaQ0Xa7stuDlELhDkXY=','connected','2026-12-04T15:36:07.995Z');
CREATE TABLE campaigns (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  connection_id TEXT NOT NULL REFERENCES channel_connections(id),
  name TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('running', 'paused', 'finished')) DEFAULT 'running',
  source_type TEXT NOT NULL CHECK(source_type IN ('csv', 'contacts')),
  daily_limit INTEGER NOT NULL DEFAULT 10,
  timezone TEXT NOT NULL DEFAULT 'America/Sao_Paulo',
  message_variants TEXT NOT NULL,
  blocked_until TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
, team_id TEXT, owner_id TEXT);
INSERT INTO campaigns VALUES('camp-2ddc3a0ab96008d6','tenant-fd268514829f6e87','conn-9347e0db428a5a27','E2E Real 555199309404','finished','csv',1,'America/Sao_Paulo','["Olá {{nome}}, esta é uma mensagem de teste do avantCRM."]',NULL,'2026-12-04T15:37:10.200Z','2026-12-04T15:37:24.509Z','team-2ec55fd513ebd03d','user-924f7b93b3ae0418');
CREATE TABLE campaign_recipients (
  id TEXT PRIMARY KEY,
  campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  contact_id TEXT REFERENCES contacts(id),
  phone TEXT NOT NULL,
  chat_id TEXT NOT NULL,
  context TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('pending', 'sending', 'sent', 'failed')) DEFAULT 'pending',
  attempts INTEGER NOT NULL DEFAULT 0,
  chosen_variant TEXT,
  rendered_message TEXT,
  provider_message_id TEXT,
  sent_at TEXT,
  last_error TEXT
);
INSERT INTO campaign_recipients VALUES('rcp-a1a26897aa0b3540','camp-2ddc3a0ab96008d6',NULL,'555199309404','555199309404@s.whatsapp.net','{"nome":"Teste E2E"}','sent',1,'Olá {{nome}}, esta é uma mensagem de teste do avantCRM.','Olá Teste E2E, esta é uma mensagem de teste do avantCRM.','baileygate:3EB0680C23E8FB5D6E8409','2026-12-04T15:37:24.506Z',NULL);
CREATE TABLE campaign_daily_usage (
  campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  sent INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(campaign_id, day)
);
INSERT INTO campaign_daily_usage VALUES('camp-2ddc3a0ab96008d6','2026-12-04',1,1);
CREATE TABLE IF NOT EXISTS "contacts" (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES tenants(id),
        company_pj_id TEXT REFERENCES companies(id),
        owner_id TEXT NOT NULL REFERENCES users(id),
        name TEXT NOT NULL,
        role_title TEXT NOT NULL,
        email TEXT NOT NULL,
        phone TEXT NOT NULL,
        type TEXT NOT NULL CHECK(type IN ('Lead', 'Cliente')),
        document_type TEXT,
        cnpj TEXT,
        cpf TEXT
      );
INSERT INTO contacts VALUES('contact-be242e8c4e6533b0','tenant-fd268514829f6e87','company-5b1119be02cb2fb9','user-36eee0b380ff858c','uhwdiuwhd','ihdw87dhw','whudhwiudhwiu@gmail.com','iw9827391273','Lead',NULL,NULL,NULL);
INSERT INTO contacts VALUES('contact-8f888c9817ba00cd','tenant-fd268514829f6e87','company-99095ec1fb59c2a7','user-924f7b93b3ae0418','wgwdgg','gwegwgw','wegwegw@gmail.com','wegwegwegw','Cliente',NULL,NULL,NULL);
INSERT INTO contacts VALUES('contact-a31d1496fa69f9a5','tenant-fd268514829f6e87','company-ef412752507c4e98','user-924f7b93b3ae0418','Rayane Alexandre','Dona','rayanealexandre06011991@gmail.com','82996106791','Cliente',NULL,NULL,NULL);
INSERT INTO contacts VALUES('c-1','tenant-avant','pj-1','m-lucas','Roberto Prado','Dir. Operações','roberto@alphalog.com.br','(41) 99812-4410','Lead',NULL,NULL,NULL);
INSERT INTO contacts VALUES('c-2','tenant-avant','pj-2','m-mariana','Fernanda Dias','Head de TI','fernanda@vertice.com.br','(11) 98421-9003','Lead',NULL,NULL,NULL);
INSERT INTO contacts VALUES('c-3','tenant-avant','pj-3','m-rafael','Eduardo Lima','VP Comercial','eduardo@horizonte.com.br','(31) 99102-3311','Lead',NULL,NULL,NULL);
INSERT INTO contacts VALUES('c-4','tenant-avant','pj-4','m-lucas','Sérgio Teixeira','Ger. Industrial','sergio@araucaria.ind.br','(41) 99200-1182','Lead',NULL,NULL,NULL);
INSERT INTO contacts VALUES('c-5','tenant-avant','pj-5','m-bruno','Patrícia Gomes','CFO','patricia@nortefarma.com.br','(91) 98114-5520','Cliente',NULL,NULL,NULL);
INSERT INTO contacts VALUES('c-6','tenant-avant','pj-6','m-rafael','Juliana Vaz','Diretora Executiva','juliana@alianca.eng.br','(11) 99301-7744','Cliente',NULL,NULL,NULL);
INSERT INTO contacts VALUES('beta-c-1','tenant-beta','beta-pj-1','beta-beatriz','Camila Nogueira','Diretora Comercial','camila@betaservicos.com.br','(51) 99820-4412','Lead',NULL,NULL,NULL);
INSERT INTO contacts VALUES('contact-5be4daeb79e35b92','tenant-fd268514829f6e87','company-99095ec1fb59c2a7','user-924f7b93b3ae0418','adaafa','afafas','asfasf@gmail.com','8299132733891','Cliente',NULL,NULL,NULL);
INSERT INTO contacts VALUES('contact-308b4b0baf315a8e','tenant-fd268514829f6e87','company-d18d7117275c9bb6','user-924f7b93b3ae0418','vxss','xbs','m.junior20213@gmail.com','82996111718','Cliente',NULL,NULL,NULL);
INSERT INTO contacts VALUES('contact-a6fd4f6410db7c47','tenant-9e3e57e9a43f3b9a','company-6ae1bbfbcb25f9e5','user-b8c2e3f3f29f1115','MARCELO DA SILVA SANTOS JUNIOR','CEO','m.junior20213@gmail.com','82996111718','Lead',NULL,NULL,NULL);
CREATE TABLE IF NOT EXISTS "companies" (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES tenants(id),
        razao TEXT NOT NULL,
        document_type TEXT NOT NULL DEFAULT 'CNPJ',
        cnpj TEXT,
        cpf TEXT,
        segment TEXT NOT NULL
      );
INSERT INTO companies VALUES('company-5b1119be02cb2fb9','tenant-fd268514829f6e87','teste','CNPJ','987398739128739127',NULL,'aaaaaaa');
INSERT INTO companies VALUES('company-99095ec1fb59c2a7','tenant-fd268514829f6e87','Teste','CNPJ','2293293201-0--',NULL,'cvdvsdv');
INSERT INTO companies VALUES('company-ef412752507c4e98','tenant-fd268514829f6e87','Bem Viver','CNPJ','65515770000185',NULL,'Distribuidora de Biscoitos');
INSERT INTO companies VALUES('pj-1','tenant-avant','Alpha Logística Ltda','CNPJ','14.220.910/0001-42',NULL,'Logística');
INSERT INTO companies VALUES('pj-2','tenant-avant','Vértice Distribuidora S.A.','CNPJ','19.004.772/0001-05',NULL,'Distribuição');
INSERT INTO companies VALUES('pj-3','tenant-avant','Grupo Horizonte Varejo S.A.','CNPJ','08.912.330/0001-19',NULL,'Varejo');
INSERT INTO companies VALUES('pj-4','tenant-avant','Metalúrgica Araucária Ltda','CNPJ','21.339.100/0001-74',NULL,'Indústria');
INSERT INTO companies VALUES('pj-5','tenant-avant','NorteFarma Distribuição Ltda','CNPJ','29.401.112/0001-88',NULL,'Farmacêutico');
INSERT INTO companies VALUES('pj-6','tenant-avant','Construtora Aliança S.A.','CNPJ','05.774.221/0001-10',NULL,'Construção');
INSERT INTO companies VALUES('beta-pj-1','tenant-beta','Beta Serviços Ltda','CNPJ','42.118.730/0001-60',NULL,'Serviços');
INSERT INTO companies VALUES('company-d18d7117275c9bb6','tenant-fd268514829f6e87','jafnasjkn','CNPJ','02098098000109',NULL,'sdjvnsd');
INSERT INTO companies VALUES('company-6ae1bbfbcb25f9e5','tenant-9e3e57e9a43f3b9a','TESTE','CNPJ','45591908000155',NULL,'TESTE');
CREATE UNIQUE INDEX users_email_unique ON users(email);
CREATE INDEX users_tenant_team_idx ON users(tenant_id, team_id);
CREATE INDEX deals_tenant_owner_idx ON deals(tenant_id, owner_id);
CREATE INDEX deals_tenant_stage_idx ON deals(tenant_id, stage_id);
CREATE INDEX checklist_tenant_deal_idx ON checklist_items(tenant_id, deal_id);
CREATE INDEX history_tenant_deal_idx ON deal_history(tenant_id, deal_id);
CREATE INDEX sessions_user_idx ON sessions(user_id);
CREATE TRIGGER deal_history_no_update
BEFORE UPDATE ON deal_history BEGIN SELECT RAISE(ABORT, 'deal history is append-only'); END;
CREATE TRIGGER deal_history_no_delete
BEFORE DELETE ON deal_history BEGIN SELECT RAISE(ABORT, 'deal history is append-only'); END;
CREATE INDEX products_tenant_idx ON products(tenant_id);
CREATE INDEX deal_products_deal_idx ON deal_products(deal_id);
CREATE INDEX deal_notes_deal_idx ON deal_notes(deal_id);
CREATE INDEX tasks_tenant_assignee_idx ON tasks(tenant_id, assignee_id);
CREATE INDEX tasks_tenant_date_idx ON tasks(tenant_id, scheduled_date);
CREATE INDEX task_subtasks_task_idx ON task_subtasks(task_id);
CREATE UNIQUE INDEX invites_token_unique ON invites(token);
CREATE INDEX invites_tenant_idx ON invites(tenant_id);
CREATE INDEX platform_invoices_tenant_idx ON platform_invoices(tenant_id);
CREATE INDEX audit_logs_at_idx ON audit_logs(at);
CREATE INDEX notifications_tenant_idx ON notifications(tenant_id);
CREATE INDEX release_reads_tenant_user_idx ON release_reads(tenant_id, user_id);
CREATE INDEX release_reads_version_idx ON release_reads(version);
CREATE INDEX channel_connections_tenant_idx ON channel_connections(tenant_id);
CREATE INDEX campaigns_tenant_idx ON campaigns(tenant_id);
CREATE INDEX campaigns_connection_idx ON campaigns(connection_id);
CREATE INDEX campaigns_status_idx ON campaigns(status);
CREATE INDEX campaign_recipients_campaign_idx ON campaign_recipients(campaign_id);
CREATE INDEX campaign_recipients_status_idx ON campaign_recipients(status);
CREATE INDEX campaign_recipients_phone_idx ON campaign_recipients(phone);
CREATE UNIQUE INDEX campaign_recipients_campaign_phone_unique ON campaign_recipients(campaign_id, phone);
CREATE INDEX campaigns_owner_idx ON campaigns(owner_id);
CREATE INDEX campaigns_team_idx ON campaigns(team_id);
CREATE INDEX contacts_tenant_owner_idx ON contacts(tenant_id, owner_id);
CREATE UNIQUE INDEX companies_tenant_document_unique ON companies(tenant_id, document_type, cnpj, cpf);
COMMIT;
