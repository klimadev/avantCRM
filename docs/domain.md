# Domínio do MVP

Origem: `design_system.htm`. Este documento registra as decisões necessárias para transformar o protótipo em um backend persistente e seguro sem perder suas invariantes.

## Isolamento e identidade

Todo registro operacional pertence a um `tenantId`. O tenant vem da sessão autenticada, nunca de IDs ou filtros enviados pelo cliente. Usuário, cargo, equipe, contato, empresa, funil, etapa, negócio e histórico mantêm integridade referencial no SQLite.

Os cargos preservam os níveis e escopos da referência:

| Cargo | Nível | Escopo |
|---|---:|---|
| Dono | 4 | ALL |
| Administrador | 3 | ALL |
| Gerente | 2 | TEAM |
| Colaborador | 1 | OWN |

`ALL` alcança o tenant inteiro. `OWN` alcança somente registros do próprio usuário. `TEAM` alcança os próprios registros e os de membros da mesma equipe com nível inferior. Permissão de ação e escopo de registro são verificações independentes.

## Entidades comerciais

Empresa PJ, contato e negócio são separados. Um contato é `Lead` ou `Cliente`, pertence a uma empresa e pode ter vários contratos. Negócios usam centavos inteiros para valores, status `OPEN`, `WON`, `LOST` ou `ARCHIVED` e os estados financeiros da referência.

Cada funil contém etapas ordenadas. Uma etapa referencia chaves do catálogo de checklist como requisitos de entrada. Cada negócio possui sua própria instância do checklist; adicionar uma condição à etapa cria itens não concluídos nos negócios existentes.

## Stage Guards e transações

Uma movimentação só é válida dentro do mesmo funil. Para entrar na etapa alvo, todos os requisitos devem existir no checklist do negócio e estar concluídos; item ausente conta como não atendido.

- Bloqueio não altera a etapa e registra `GUARD_BLOCK` com ator, timestamp ISO e requisitos ausentes.
- Sucesso registra `STAGE`, zera `stalledDays` e mantém o histórico append-only.
- Retrocesso é permitido e também respeita os requisitos da etapa alvo.
- `WON` altera o estado financeiro para `FATURADO` e promove o contato de `Lead` para `Cliente` na mesma transação.
- `LOST` e `ARCHIVED` permanecem consultáveis por filtros; arquivar/reabrir exige `vendas.archive`.

## Autenticação e auditoria

Senhas usam Argon2id. Login inválido tem resposta genérica e verificação dummy para reduzir diferença de tempo. Sessões usam token aleatório de 32 bytes; somente seu SHA-256 é persistido. O cookie é `httpOnly`, `SameSite=Strict`, com `Secure` em produção, expiração no servidor e revogação no logout.

Mutações exigem sessão e Origin válida. Eventos de negócio e auditoria usam timestamps ISO e identificam ator e cargo. O histórico não é editável pela API.

## Fora do corte

Regras automáticas do protótipo, console SaaS, billing, omnichannel, IA e automações complexas não fazem parte do MVP. O backend corrige limitações do mock: senha real, tenancy operacional, integridade de etapa e histórico temporal confiável.
