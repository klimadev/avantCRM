# Proposta: CNPJ Opcional + Suporte a CPF (PF) em avantCRM

## Contexto Atual (Descoberta pelos Scouts)

| Camada | Status CNPJ | Status CPF |
|--------|-------------|------------|
| **DB `tenants.cnpj`** | `NOT NULL DEFAULT ''` | Não existe |
| **DB `companies.cnpj`** | `NOT NULL` | Não existe |
| **DB `contacts.company_pj_id`** | FK obrigatório para `companies` | Não existe — contato **sempre** precisa de empresa PJ |
| **DB `invites.cnpj`** | `NULL` (já opcional) | Não existe |
| **Zod `cnpjSchema`** | 14 dígitos obrigatórios | Não existe |
| **`createCompanySchema`** | CNPJ required | Não existe |
| **`createContactSchema`** | Requer `companyPjId` | Não existe |
| **Service `normalizeCompanyCnpj`** | Exige 14 dígitos | Não existe |
| **Frontend forms** | `required`, "Nova empresa PJ" | Não existe |
| **OpenAPI/Swagger** | **Não existe** — contrato é o pacote `@avantcrm/contracts` (Zod + TS) | — |

**CPF não existe em nenhum arquivo** (grep repo-wide = 0 matches). A mudança é **net-new** em validação, schema, serviço, UI e migração.

---

## Duas Entradas que Precisam de Ramificação CPF

1. **`POST /api/companies`** → `BaseService.createCompany` — cadastro de empresa PJ dentro do tenant (requer `vendas.create`)
2. **`POST /api/registration/:token`** → `RegistrationService.registerCompany` — criação de **novo tenant** via convite (público)

---

## Estratégia de Modelagem (Long-term, Manutenível)

### 1. Discriminador de Tipo de Documento

Adicionar coluna `document_type: 'CNPJ' | 'CPF'` em `tenants`, `companies` e `contacts` (ou nova tabela `documents` se quiser normalizar). **Recomendação: coluna direta nas 3 tabelas** — evita JOIN extra, mantém consulta simples, performance previsível.

```sql
-- tenants
ALTER TABLE tenants ADD COLUMN document_type TEXT NOT NULL DEFAULT 'CNPJ' CHECK (document_type IN ('CNPJ','CPF'));
-- cnpj já existe (NOT NULL DEFAULT ''), tornar nullable ou permitir '' quando CPF
ALTER TABLE tenants ALTER COLUMN cnpj DROP NOT NULL;  -- SQLite: precisa recreate table

-- companies
ALTER TABLE companies ADD COLUMN document_type TEXT NOT NULL DEFAULT 'CNPJ' CHECK (document_type IN ('CNPJ','CPF'));
ALTER TABLE companies ADD COLUMN cpf TEXT;  -- 11 dígitos, nullable
ALTER TABLE companies ALTER COLUMN cnpj DROP NOT NULL;

-- contacts — permite contato PF sem empresa
ALTER TABLE contacts ADD COLUMN document_type TEXT CHECK (document_type IN ('CNPJ','CPF'));
ALTER TABLE contacts ADD COLUMN cpf TEXT;  -- nullable
-- company_pj_id continua existindo, fica nullable quando document_type = 'CPF'
```

> **Nota SQLite:** `ALTER COLUMN ... DROP NOT NULL` não suportado diretamente. Estratégia: `CREATE TABLE new_... AS SELECT ...`, drop old, rename. Drizzle migrations geram isso automaticamente se você mudar o schema e rodar `drizzle-kit generate`.

### 2. Unicidade por (tenantId, document_type, número)

`assertUniqueCnpj` hoje compara apenas dígitos normalizados. Com CPF, **CNPJ `12345678000199` ≠ CPF `12345678999`** (mesmo dígitos, tipo diferente). A regra:

```ts
// Chave única composta: (tenantId, document_type, document_number_normalized)
uniqueIndex('companies_doc_unique').on(
  companies.tenantId,
  companies.documentType,
  companies.cnpj,  -- ou cpf normalizado
)
```

No código: `assertUniqueDocument(tenantId, document_type, normalized_number, excludeId?)`.

### 3. Zod Schemas — Contrato Único (`packages/contracts`)

```ts
// Novo: CPF schema com validação dígitos verificadores (Mod 11)
export const cpfSchema = z.string()
  .trim()
  .min(11).max(14)
  .transform(v => v.replace(/\D/g, ''))
  .pipe(z.string().regex(/^\d{11}$/))
  .refine(hasValidCpfCheckDigits, 'CPF inválido');

// Documento unificado para input
export const documentInputSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('CNPJ'), value: cnpjSchema }),
  z.object({ type: z.literal('CPF'), value: cpfSchema }),
]);

// Company DTO
export const CompanyDto = z.object({
  id: z.string(),
  razao: z.string(),
  documentType: z.enum(['CNPJ', 'CPF']),
  cnpj: z.string().nullable(),   // preenchido se CNPJ
  cpf: z.string().nullable(),    // preenchido se CPF
  segment: z.string(),
});

// createCompanySchema aceita documento único
export const createCompanySchema = z.object({
  razao: z.string().trim().min(2).max(160),
  document: documentInputSchema,  // substitui cnpj direto
  segment: z.string().trim().min(2).max(80),
});

// Contact: companyPjId opcional quando CPF
export const createContactSchema = z.object({
  name: z.string().trim().min(2).max(120),
  document: documentInputSchema.optional(),  // CPF do contato PF
  companyPjId: z.string().uuid().optional(), // obrigatório se documento for CNPJ
  // ... outros campos
}).refine(d => d.document?.type === 'CNPJ' ? !!d.companyPjId : true, {
  message: 'companyPjId obrigatório para contato PJ',
  path: ['companyPjId'],
});
```

### 4. Service Layer — Normalizador Unificado

```ts
// apps/api/src/common/document.utils.ts (novo)
export function normalizeDocument(value: string): { type: 'CNPJ'|'CPF'; digits: string } {
  const digits = value.replace(/\D/g, '');
  if (digits.length === 14) return { type: 'CNPJ', digits };
  if (digits.length === 11) return { type: 'CPF', digits };
  throw new BadRequestException('Documento deve ter 11 (CPF) ou 14 (CNPJ) dígitos');
}

export function hasValidCpfCheckDigits(cpf: string): boolean {
  if (/^(\d)\1{10}$/.test(cpf)) return false; // 111.111.111-11 etc
  // Mod 11 padrão CPF
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += parseInt(cpf[i]) * (10 - i);
  let d1 = 11 - (sum % 11); if (d1 >= 10) d1 = 0;
  sum = 0;
  for (let i = 0; i < 10; i++) sum += parseInt(cpf[i]) * (11 - i);
  let d2 = 11 - (sum % 11); if (d2 >= 10) d2 = 0;
  return d1 === parseInt(cpf[9]) && d2 === parseInt(cpf[10]);
}

// base.service.ts — substitui normalizeCompanyCnpj + assertUniqueCnpj
async function assertUniqueDocument(
  db: Database, tenantId: string, type: 'CNPJ'|'CPF', digits: string, excludeId?: string
) {
  const where = and(
    eq(companies.tenantId, tenantId),
    eq(companies.documentType, type),
    type === 'CNPJ' ? eq(companies.cnpj, digits) : eq(companies.cpf, digits),
    excludeId ? ne(companies.id, excludeId) : undefined
  );
  const exists = await db.select({ id: companies.id }).from(companies).where(where).limit(1);
  if (exists.length) throw new ConflictException(`${type} já cadastrado neste tenant`, { code: `${type}_CONFLICT` });
}
```

### 5. Registration Service (Novo Tenant via Convite)

```ts
// registration.service.ts — registerCompany
async registerCompany(invite: InviteEntity, input: AcceptInviteInput) {
  // invite.cnpj / invite.companyName agora opcionais
  const document = input.document ?? (invite.cnpj ? { type: 'CNPJ', value: invite.cnpj } : null);
  
  const tenant = await db.insert(tenants).values({
    name: invite.companyName ?? input.companyName ?? 'Meu Negócio',
    documentType: document?.type ?? 'CPF',  // default CPF se não informou
    cnpj: document?.type === 'CNPJ' ? normalizeCnpj(document.value) : null,
    cpf: document?.type === 'CPF' ? normalizeCpf(document.value) : null,
    // ...
  }).returning();
  
  // seed roles, team, user (Dono) — unchanged
}
```

### 6. Frontend — Formulário Unificado

**`CompanyFormModal.tsx`** → "Nova Empresa / Pessoa"  
- Radio/Select: `Tipo: CNPJ | CPF`  
- Input único: máscara dinâmica (14 vs 11 dígitos), lookup BrasilAPI só para CNPJ  
- Submete `{ razao, document: { type, value }, segment }`

**`CreateDealDrawer.tsx`** step 1 — mesmo componente reaproveitado  
**`ContactProfileDrawer.tsx`** — permite criar contato PF (sem empresa)  
**`InvitesTab.tsx`** — CNPJ opcional no convite de empresa

---

## Arquivos a Alterar (Raio de Impacto)

| Arquivo | Mudança |
|---------|---------|
| `apps/api/src/database/schema.ts` | `document_type`, `cpf` columns, nullable `cnpj`, `company_pj_id` nullable |
| `apps/api/src/database/database.ts` | Migration SQL (Drizzle gera) |
| `packages/contracts/src/index.ts` | `cpfSchema`, `documentInputSchema`, DTOs atualizados, `createCompanySchema`, `createContactSchema`, `acceptInviteSchema` |
| `apps/api/src/base/base.service.ts` | `normalizeCompanyCnpj` → `normalizeDocument`, `assertUniqueCnpj` → `assertUniqueDocument`, `createCompany`, `updateCompany`, `listCompanies` |
| `apps/api/src/base/base.controller.ts` | Validação usa novo schema |
| `apps/api/src/crm/contacts.service.ts` | `createContact` aceita CPF sem `companyPjId` |
| `apps/api/src/crm/contacts.controller.ts` | Schema atualizado |
| `apps/api/src/registration/registration.service.ts` | `registerCompany` usa document opcional |
| `apps/api/src/registration/registration.controller.ts` | Schema atualizado |
| `apps/api/src/platform/platform.service.ts` | `createCompanyInvite` CNPJ opcional |
| `apps/api/src/integrations/cnpj-integration.service.ts` | Inalterado (só CNPJ); opcional: adicionar `cpf-integration.service.ts` se quiser validação Receita Federal PF |
| `apps/web/src/components/base/CompanyFormModal.tsx` | Form unificado CNPJ/CPF |
| `apps/web/src/components/base/ContactProfileDrawer.tsx` | Suporte contato PF |
| `apps/web/src/components/base/CreateDealDrawer.tsx` | Reusa CompanyFormModal |
| `apps/web/src/components/platform/InvitesTab.tsx` | CNPJ opcional |
| `apps/web/src/components/platform/TenantsTab.tsx` | Exibe tipo + número |
| `apps/web/src/pages/BasePage.tsx`, `ContactsPage.tsx`, `DealDrawer.tsx` | Render `documentType` + `cnpj`/`cpf` |
| `apps/api/test/base.company.test.ts` | Testes CNPJ + CPF, unicidade por tipo |
| `apps/api/test/cnpj.integration.test.ts` | Adicionar testes CPF |
| `apps/e2e/funnels.spec.ts`, `modules.spec.ts` | Cenários CPF |

---

## Migração de Dados (Zero Perda)

1. **Backup** do SQLite (`cp avant.db avant.db.backup.$(date +%s)`)
2. **Drizzle migration** — `drizzle-kit generate` cria `ALTER TABLE` / recreate
3. **Seed existing rows**: `UPDATE tenants SET document_type='CNPJ' WHERE cnpj != ''`, `UPDATE companies SET document_type='CNPJ'`
4. **Verificação**: `SELECT COUNT(*) FROM companies WHERE cnpj IS NULL AND cpf IS NULL` deve ser 0
5. **Rollback plan**: migration down + restore backup

---

## Checklist de Aceite (Quality Gates)

- [ ] `pnpm lint && pnpm typecheck && pnpm test && pnpm test:e2e` passam
- [ ] Criação tenant via convite **sem CNPJ** (só CPF) funciona
- [ ] Criação empresa PJ (CNPJ) continua funcionando
- [ ] Criação empresa PF (CPF) dentro do tenant funciona
- [ ] Criação contato PF (sem empresa) funciona
- [ ] Criação contato PJ (com empresa) funciona
- [ ] Unicidade: CNPJ `123` ≠ CPF `123` no mesmo tenant
- [ ] Listagem empresas/contatos mostra tipo + número formatado
- [ ] RBAC inalterado (Dono/ALL, Gerente/TEAM, Vendedor/OWN)
- [ ] Stage Guards inalterados
- [ ] Migração roda em staging sem perda de dados

---

## Próximos Passos

1. **Aprovação desta proposta** — confirmar modelagem (coluna `document_type` vs tabela `documents`)
2. **Gerar migration Drizzle** — `drizzle-kit generate` após mudar `schema.ts`
3. **Implementar em ordem**: contracts → database → services → controllers → frontend → testes
4. **Validar em staging** com snapshot de produção
5. **Deploy** com rollback pronto

---

## Notas de Design

- **Não quebrar contratos existentes**: `CompanyDto.cnpj` continua existindo (nullable), adiciona `cpf` e `documentType`. Consumidores web atuais não quebram.
- **BrasilAPI lookup** só para CNPJ — CPF não tem API pública confiável; validação local (dígitos verificadores) é suficiente.
- **Performance**: índices compostos `(tenantId, documentType, cnpj)` e `(tenantId, documentType, cpf)` mantêm consultas O(log n).
- **OpenAPI**: não existe spec para atualizar — o contrato **é** o pacote `contracts`; versionar com Changesets (já configurado).
- **Escopo**: esta proposta cobre tenant, company, contact. Se futuramente precisar de `suppliers`, `leads`, etc., o mesmo padrão `document_type` + `cnpj`/`cpf` se aplica.

---

**Dúvidas / Decisões Pendentes:**
1. `document_type` em `tenants` — o tenant PF tem `document_type='CPF'` e `cpf` do dono? Ou o tenant sempre PJ e só companies/contacts aceitam PF? (Recomendo: tenant pode ser PF — simplifica onboarding solo founder)
2. `cpf` em `tenants` — coluna dedicada ou reusa `cnpj` nullable? (Recomendo: coluna `cpf` separada, semântica clara)
3. Máscara de exibição: `00.000.000/0000-00` vs `000.000.000-00` — componente `formatDocument(type, value)` compartilhado web/api.

---
*Gerado em 2026-12-08 após investigação completa via 4 scouts paralelos (cnpj, tenant, company/client, openapi).*