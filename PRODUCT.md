# Product

## Register

product

## Users

Equipes comerciais B2B: donos e administradores que governam o tenant, gerentes que acompanham suas equipes e colaboradores que conduzem os próprios negócios. O trabalho acontece em desktop, durante ciclos frequentes de triagem, atualização de pipeline e decisão comercial.

## Product Purpose

O avantCRM organiza contatos, empresas e contratos em funis comerciais multi-tenant, com isolamento de dados, permissões por cargo e escopos ALL, TEAM e OWN. O produto torna seguro e rastreável avançar negócios no funil, impedindo transições quando os Stage Guards obrigatórios não foram cumpridos. Não inclui IA, automações complexas nem omnichannel.

## Brand Personality

Precisa, direta e confiável. A interface deve transmitir controle operacional e clareza analítica sem transformar o trabalho comercial em uma experiência promocional.

## Anti-references

- Dashboards SaaS genéricos, com gradientes decorativos, glassmorphism ou métricas sem hierarquia.
- Interfaces escuras neon, excesso de cartões arredondados e sombras difusas que descaracterizam a referência. **Exceção datada (2026-12-14, decisão do usuário):** a direção **Noite de Operação** — dark neutro (canvas `#0E0E10`, superfícies em degraus de cinza, hairlines translúcidas, um acento laranja) — está autorizada para o shell e para Contatos. Não é neon: sem glow, glass, gradiente decorativo nem blur; a única sombra forte fica confinada ao rail flutuante. A vedação segue valendo para neon/glass/gradiente decorativo e para as demais páginas até redesenho próprio.
- Ícones de bibliotecas ou fontes de ícones no lugar dos componentes SVG autorais.
- Telas de IA, automações complexas ou omnichannel fora do escopo do produto.

## Design Principles

1. **A referência é a fonte visual.** Preservar a composição, o acento laranja `#FF6A2B` (Noite de Operação, 2026-12-14), a densidade e as proporções de `large-thumbnail*` e `design_system.htm`.
2. **O domínio aparece na interação.** Contatos, empresas e negócios são entidades distintas; escopo e permissões devem ser visíveis e verificáveis.
3. **Toda transição tem consequência.** Stage Guards bloqueiam avanço de forma explicável, com feedback causal e auditoria.
4. **Densidade sem ruído.** Priorizar leitura de pipeline e análise; enfeite nunca compete com a tarefa.
5. **Componentes autorais e duráveis.** SVG puro, módulos coesos e convenções consistentes em vez de dependências visuais descartáveis.

## Accessibility & Inclusion

WCAG 2.2 AA como meta: contraste mínimo de 4.5:1 para texto comum, foco visível, navegação por teclado, nomes acessíveis, alvos adequados e alternativa textual para dados em SVG. Respeitar `prefers-reduced-motion`; cor nunca será o único sinal de estado. Idioma principal pt-BR.
