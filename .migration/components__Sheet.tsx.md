# Legacy classes in apps/web/src/components/Sheet.tsx
(12 undefined tokens, 16 occurrences)

## .icon-button  (4x)
  - `.icon-button` { display: inline-grid; width: 30px; height: 30px; place-items: center; padding: 0; color: var(--ink-600); background: transparent; border: 0; border-radius: var(--r-md); transition: background var(--motion-fast) var(--ease-out-expo), color var(--motion-fast) var(--ease-out-expo); }
  - `.icon-button.bordered` { border: 1px solid var(--border); background: var(--bg-surface); }
  - `.icon-button.danger:hover:not(:disabled)` { background: var(--danger-bg); color: var(--danger-fg); border-color: var(--danger-border); }
  - `.icon-button:hover:not(:disabled)` { color: var(--ink-950); background: var(--bg-hover); }
## .sheet-footer  (2x)
  - `.sheet-footer` { display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 8px; padding: 12px var(--sheet-pad-inline) calc(12px + env(safe-area-inset-bottom)); border-top: 1px solid var(--border); background: var(--bg-surface); flex-shrink: 0; }
  - `.sheet-footer .button-primary` { flex: 1; min-height: 44px; font-size: 12px; }
  - `.sheet-footer .button-secondary` { min-height: 44px; }
  - `.sheet-footer .conexoes-danger` { min-height: 44px; }
## .sheet-scrim  (1x)
  - `saída --sheet-exit (150ms) ease-out-expo; só      transform/opacity; reduced-motion no bloco global. */ .sheet-scrim` { position: fixed; inset: 0; z-index: var(--z-overlay); padding: 0; margin: 0; background: var(--sheet-scrim); }
## .sheet-panel  (1x)
  - `/* Base sem radius/sombra: a geometria é por plataforma (desktop A/B/C    abaixo sobrescreve). Mobile já define o seu; desktop define o seu. */ .sheet-panel` { position: fixed; z-index: var(--z-sheet); display: flex; flex-direction: column; margin: 0; padding: 0; width: 100%; overflow: hidden; background: var(--bg-surface); color: var(--ink-950); border-left: 1px solid var(--border); }
  - `/* Foco visível sem anel (No Ring Rule): o fundo sutil marca o elemento focado. */ .sheet-panel :focus-visible` { outline: none; background: var(--bg-subtle); }
  - `/* Tab selecionada focada (Geral/Avançado do agente): o fundo de foco acima    colide com o estado selecionado — inset de --border-strong marca a    posição do teclado sem anel e sem mudar o vocabulário. Só no sheet. */ .sheet-panel .team-tab:focus-visible` { color: var(--ink-950); background: var(--bg-subtle); box-shadow: inset 0 0 0 1px var(--border-strong); }
  - `sem anel): só enquanto o input está habilitado. */ .sheet-panel .ai-agent-kb input[type="file"].sr-only:focus-visible ~ div > label` { background: var(--bg-subtle); }
## .sheet-handle  (1x)
  - `decorativa p/    foco (aria-hidden no Sheet.tsx); o header vem ABAIXO dela. */ .sheet-handle` { display: grid; height: 44px; flex-shrink: 0; place-items: center; cursor: grab; touch-action: none; }
  - `.sheet-handle:active` { cursor: grabbing; }
## .sheet-handle-bar  (1x)
  - `.sheet-handle-bar` { width: 48px; height: 6px; border-radius: 999px; background: var(--sheet-handle); }
## .sheet-header  (1x)
  - `.sheet-header` { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: var(--sheet-pad-block) var(--sheet-pad-inline); border-bottom: 1px solid var(--border); flex-shrink: 0; }
  - `.sheet-header` { padding-inline: 14px; }
## .sheet-header-copy  (1x)
  - `.sheet-header-copy` { min-width: 0; display: grid; gap: 2px; }
## .sheet-title  (1x)
  - `.sheet-title` { overflow-wrap: anywhere; color: var(--ink-950); font-size: 18px; font-weight: 700; line-height: 1.3; letter-spacing: -0.01em; text-wrap: balance; }
## .sheet-subtitle  (1x)
  - `.sheet-subtitle` { color: var(--ink-500); font-size: 11px; line-height: 1.45; overflow-wrap: anywhere; }
## .sheet-close  (1x)
  - `.sheet-close` { flex: 0 0 auto; width: 44px; height: 44px; min-width: 44px; min-height: 44px; border-radius: var(--radius-control); }
## .sheet-body  (1x)
  - `.sheet-body` { scrollbar-gutter: stable; }
  - `/* Conteúdo de gaveta (seções e miolo dos detalhes): classes de CONTEÚDO    reutilizadas dentro do <Sheet> (corpo .sheet-body) — não são anatomia.    Anatomia única = .sheet-* (Sheet.tsx); .drawer/.modal/.overlay legados    foram removidos na migração (2026-12-13): Drawer de Ui.tsx tinha 6    consumidores (Deal/CreateDeal/Funnel/Task/ContactProfile/Release) e    Modal` { display: grid; gap: 12px; padding: 16px 0; border-bottom: 1px solid var(--border); }
  - `.sheet-body` { flex: 1; min-height: 0; overflow-y: auto; padding: var(--sheet-pad-block) var(--sheet-pad-inline); overscroll-behavior: contain; }
  - `.sheet-body` { padding-inline: 14px; }