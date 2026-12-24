# Legacy classes in apps/web/src/components/Ui.tsx
(15 undefined tokens, 36 occurrences)

## .shimmer  (9x)
  - `.shimmer` { position: relative; overflow: hidden; background: var(--bg-subtle); }
  - `.shimmer::after` { position: absolute; inset: 0; background: var(--bg-hover); content: ""; opacity: 0; animation: shimmer 1.25s ease-in-out infinite; }
  - `/* Esqueleto de carregamento (reusa .skeleton-layout e .shimmer globais). */ .conexoes-skeleton` { width: 100%; max-width: 360px; }
## .state-panel  (8x)
  - `.state-panel` { display: grid; justify-items: center; gap: 9px; padding: 28px 20px; color: var(--ink-500); text-align: center; }
  - `.state-panel h2` { color: var(--ink-950); font-size: 15px; font-weight: 800; letter-spacing: -0.01em; text-wrap: balance; }
  - `.state-panel p` { max-width: 52ch; font-size: 11px; line-height: 1.55; text-wrap: pretty; }
  - `/* ===== Estados vazios ===== */ .state-panel` { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; color: var(--ds-on-surface-variant); font-size: 12px; text-align: center; }
## .state-icon  (6x)
  - `.state-icon` { display: grid; width: 38px; height: 38px; place-items: center; color: var(--orange-600); background: var(--orange-100); border-radius: 10px; }
## .skeleton-heading  (2x)
  - `.skeleton-heading` { width: 180px; height: 20px; border-radius: 6px; }
## .skeleton-layout  (1x)
  - `.skeleton-layout` { display: grid; gap: 10px; }
  - `/* Esqueleto de carregamento (reusa .skeleton-layout e .shimmer globais). */ .conexoes-skeleton` { width: 100%; max-width: 360px; }
## .skeleton-metrics  (1x)
  - `.skeleton-metrics` { display: grid; grid-template-columns: repeat(4, 1fr); gap: 9px; }
  - `.skeleton-metrics` { grid-template-columns: repeat(2, 1fr); }
## .skeleton-metric  (1x)
  - `.skeleton-metric` { height: 72px; border-radius: 9px; }
## .skeleton-panels  (1x)
  - `.skeleton-panels` { display: grid; grid-template-columns: repeat(3, 1fr); gap: 9px; }
  - `.skeleton-board .skeleton-panels` { grid-template-columns: repeat(4, 1fr); }
  - `.skeleton-table .skeleton-panels` { grid-template-columns: repeat(2, 1fr); }
  - `.skeleton-panels` { grid-template-columns: 1fr; }
## .skeleton-panel  (1x)
  - `.skeleton-panel` { height: 140px; border-radius: 9px; }
## .error-state  (1x)
  (no legacy definition - invent from context)
## .empty-eyebrow  (1x)
  - `.empty-eyebrow` { display: inline-flex; align-items: center; gap: 6px; padding: 3px 9px; color: var(--orange-700); background: var(--orange-100); border: 1px solid var(--orange-200); border-radius: 999px; font-size: 9px !important; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; }
## .empty-steps  (1x)
  - `.empty-steps` { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 6px; margin: 2px 0 4px; padding: 0; list-style: none; }
  - `.empty-steps li` { display: inline-flex; align-items: center; gap: 6px; color: var(--ink-700); font-size: 11px; font-weight: 600; }
## .empty-step-index  (1x)
  - `.empty-step-index` { display: grid; width: 20px; height: 20px; place-items: center; color: var(--orange-700); background: var(--orange-100); border: 1px solid var(--orange-200); border-radius: 999px; font-size: 10px; font-weight: 800; }
## .empty-step-arrow  (1x)
  - `.empty-step-arrow` { color: var(--ink-400); font-size: 11px; }
## .tooltip  (1x)
  - `/* Tooltip */ .tooltip` { position: absolute; z-index: 60; max-width: 200px; padding: 5px 9px; border-radius: 7px; background: var(--bg-subtle); color: var(--ink-950); font-size: 10px; font-weight: 700; line-height: 1.4; white-space: nowrap; text-align: center; pointer-events: none; box-shadow: var(--shadow-floating); border: 1px solid var(--border-strong); }