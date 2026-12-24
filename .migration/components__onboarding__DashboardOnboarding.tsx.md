# Legacy classes in apps/web/src/components/onboarding/DashboardOnboarding.tsx
(26 undefined tokens, 39 occurrences)

## .shimmer  (9x)
  - `.shimmer` { position: relative; overflow: hidden; background: var(--bg-subtle); }
  - `.shimmer::after` { position: absolute; inset: 0; background: var(--bg-hover); content: ""; opacity: 0; animation: shimmer 1.25s ease-in-out infinite; }
  - `/* Esqueleto de carregamento (reusa .skeleton-layout e .shimmer globais). */ .conexoes-skeleton` { width: 100%; max-width: 360px; }
## .icon-button  (4x)
  - `.icon-button` { display: inline-grid; width: 30px; height: 30px; place-items: center; padding: 0; color: var(--ink-600); background: transparent; border: 0; border-radius: var(--r-md); transition: background var(--motion-fast) var(--ease-out-expo), color var(--motion-fast) var(--ease-out-expo); }
  - `.icon-button.bordered` { border: 1px solid var(--border); background: var(--bg-surface); }
  - `.icon-button.danger:hover:not(:disabled)` { background: var(--danger-bg); color: var(--danger-fg); border-color: var(--danger-border); }
  - `.icon-button:hover:not(:disabled)` { color: var(--ink-950); background: var(--bg-hover); }
## .skeleton-heading  (2x)
  - `.skeleton-heading` { width: 180px; height: 20px; border-radius: 6px; }
## .dashboard-onboarding  (2x)
  - `/* Onboarding do Dashboard — guia dinâmico parcial (intenção: design-spec.md §Onboarding do Dashboard).    Trilho laranja = assinatura do item ativo; uma única ação primária por vez. */ .dashboard-onboarding` { display: grid; gap: 10px; padding: 14px 16px; background: var(--bg-surface); border: 1px solid var(--border); border-radius: var(--radius-panel); box-shadow: var(--shadow-rest); font-size: 12px; }
## .dashboard-onboarding-header  (1x)
  - `.dashboard-onboarding-header` { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
  - `.dashboard-onboarding-header h2` { font-size: 15px; font-weight: 800; letter-spacing: -0.01em; margin: 0; }
## .dashboard-onboarding-count  (1x)
  - `.dashboard-onboarding-count` { color: var(--ink-500); font-size: 11px; line-height: 1.45; margin: 2px 0 0; }
## .dashboard-onboarding-dismiss  (1x)
  - `.dashboard-onboarding-dismiss` { width: 28px; height: 28px; flex: 0 0 auto; border: 1px solid transparent; background: transparent; color: var(--ink-500); }
  - `.dashboard-onboarding-dismiss:hover` { color: var(--ink-950); background: var(--bg-subtle); }
## .dashboard-onboarding-progress  (1x)
  - `.dashboard-onboarding-progress` { height: 4px; overflow: hidden; background: var(--bg-subtle); border-radius: 999px; }
  - `.dashboard-onboarding-progress > span` { display: block; width: 100%; height: 100%; background: var(--orange-500); border-radius: inherit; transform-origin: left center; transition: transform var(--motion-base) var(--ease-out-expo); }
## .dashboard-onboarding-next  (1x)
  - `.dashboard-onboarding-next` { position: relative; display: grid; grid-template-columns: var(--signature-rail-width) minmax(0, 1fr); gap: 12px; padding: 10px 12px 10px 0; }
## .dashboard-onboarding-rail  (1x)
  - `.dashboard-onboarding-rail` { width: var(--signature-rail-width); border-radius: 0 3px 3px 0; background: var(--orange-500); }
## .dashboard-onboarding-next-copy  (1x)
  - `.dashboard-onboarding-next-copy` { display: grid; gap: 6px; min-width: 0; }
  - `.dashboard-onboarding-next-copy h3` { font-size: 14px; font-weight: 800; letter-spacing: -0.01em; margin: 0; }
## .dashboard-onboarding-step-label  (1x)
  - `.dashboard-onboarding-step-label` { display: flex; align-items: center; gap: 7px; color: var(--orange-700); font-size: 10px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; margin: 0; }
## .dashboard-onboarding-step-number  (1x)
  - `.dashboard-onboarding-step-number` { display: inline-grid; width: 20px; height: 20px; place-items: center; border-radius: 999px; background: var(--orange-100); color: var(--orange-700); font-size: 11px; font-weight: 700; }
## .dashboard-onboarding-purpose  (1x)
  - `.dashboard-onboarding-purpose` { color: var(--ink-700); font-size: 12px; line-height: 1.5; margin: 0; max-width: 62ch; }
## .dashboard-onboarding-now  (1x)
  - `.dashboard-onboarding-now` { color: var(--ink-950); font-size: 12px; font-weight: 600; line-height: 1.5; margin: 0; max-width: 62ch; }
## .dashboard-onboarding-actions  (1x)
  - `.dashboard-onboarding-actions` { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 4px; }
## .dashboard-onboarding-list  (1x)
  - `.dashboard-onboarding-list` { display: grid; gap: 4px; margin: 2px 0 0; padding: 0; list-style: none; }
## .dashboard-onboarding-item  (1x)
  - `.dashboard-onboarding-item` { display: grid; grid-template-columns: 18px minmax(0, 1fr) auto; align-items: center; gap: 9px; min-height: 36px; padding: 6px 8px; color: var(--ink-700); background: var(--bg-sidebar); border: 1px solid transparent; border-radius: 8px; font-size: 11px; font-weight: 600; line-height: 1.4; }
  - `.dashboard-onboarding-item.is-done` { color: var(--ink-500); background: var(--success-100); border-color: var(--success-300); }
  - `.dashboard-onboarding-item.is-done .dashboard-onboarding-check` { background: var(--success); border-color: var(--success); }
## .dashboard-onboarding-check  (1x)
  - `.dashboard-onboarding-check` { display: grid; width: 18px; height: 18px; place-items: center; color: var(--night-ink-on-accent); background: var(--orange-500); border: 1px solid var(--orange-500); border-radius: 5px; }
  - `.dashboard-onboarding-item.is-done .dashboard-onboarding-check` { background: var(--success); border-color: var(--success); }
## .dashboard-onboarding-item-label  (1x)
  - `.dashboard-onboarding-item-label` { min-width: 0; }
## .dashboard-onboarding-item-reason  (1x)
  - `.dashboard-onboarding-item-reason` { color: var(--ink-500); font-weight: 500; }
## .dashboard-onboarding-item-action  (1x)
  - `.dashboard-onboarding-item-action` { display: inline-flex; align-items: center; gap: 2px; color: var(--orange-600); font-size: 11px; font-weight: 700; white-space: nowrap; text-decoration: none; }
  - `.dashboard-onboarding-item-action:hover` { text-decoration: underline; }
## .dashboard-onboarding-skeleton  (1x)
  (no legacy definition - invent from context)
## .dashboard-onboarding-skeleton-bar  (1x)
  - `.dashboard-onboarding-skeleton-bar` { height: 4px; border-radius: 999px; }
## .dashboard-onboarding-skeleton-next  (1x)
  - `.dashboard-onboarding-skeleton-next` { height: 92px; border-radius: 8px; }
## .dashboard-onboarding-skeleton-row  (1x)
  - `.dashboard-onboarding-skeleton-row` { height: 36px; border-radius: 8px; }