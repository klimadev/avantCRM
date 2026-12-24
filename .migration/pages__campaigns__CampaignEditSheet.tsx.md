# Legacy classes in apps/web/src/pages/campaigns/CampaignEditSheet.tsx
(25 undefined tokens, 318 occurrences)

## .field  (102x)
  - `.field` { display: grid; gap: 5px; color: var(--ink-700); font-size: 11px; font-weight: 600; }
  - `/* Checkbox dentro de .field (grid): sem isto` { justify-self: start; }
  - `o input estica na coluna inteira. */ .field input[type="checkbox"]` { justify-self: start; }
  - `.parear-code-zone .field` { width: 100%; }
## .btn  (34x)
  - `/* ── Primitivas compartilhadas (linguagem do protótipo claro) ───────────── */ .btn` { display: inline-flex; align-items: center; justify-content: center; gap: 7px; height: 34px; padding: 0 14px; border-radius: var(--r-md); border: 1px solid transparent; font-size: 12px; font-weight: 600; white-space: nowrap; transition: background var(--t-fast) var(--ease-out), border-color var(--t-fast) var(--ease-out), color var(--t-fast) var(--ease-out), transform var(--t-fast) var(--ease-out); }
  - `.btn:active:not(:disabled)` { transform: scale(0.98); }
  - `.btn:focus-visible` { outline: var(--focus-outline); outline-offset: 2px; }
  - `.btn:disabled` { background: var(--bg-subtle); color: var(--ink-500); border-color: var(--border); cursor: not-allowed; }
## .field-hint  (28x)
  - `.field-hint` { color: var(--ink-500); font-size: 11px; font-weight: 400; line-height: 1.45; }
  - `.field-label/.field-hint/.field-error` { display: grid; gap: 16px; min-width: 0; }
  - `/* Texto <12px sobre superfícies claras usa --ink-700 nas telas de Conexões. */ .conexoes-page .field-hint` { color: var(--ink-700); }
## .field-label  (25x)
  - `.field-label` { color: var(--ink-950); font-size: 12px; font-weight: 600; }
  - `.field-label/.field-hint/.field-error` { display: grid; gap: 16px; min-width: 0; }
## .btn-sm  (24x)
  - `.btn-sm` { height: 28px; padding: 0 10px; font-size: 11px; gap: 5px; }
  - `.btn-sm` { min-height: 36px; }
  - `.btn-sm` { padding: 6px 10px; font-size: 12.5px; min-height: 34px; }
## .btn-secondary  (17x)
  - `.btn-secondary` { background: var(--bg-surface); color: var(--ink-950); border-color: var(--border-strong); }
  - `.btn-secondary:hover:not(:disabled)` { background: var(--bg-subtle); }
  - `.btn-secondary` { background: var(--bg-surface); border-color: var(--border-strong); color: var(--ink-950); }
  - `.btn-secondary:hover` { background: var(--bg-subtle); }
## .tabular  (16x)
  - `.tabular` { font-variant-numeric: tabular-nums; }
  - `.tabular` { display: grid; gap: 16px; min-width: 0; }
## .field-row  (8x)
  - `.campaign-sheet-root .field-row` { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
## .btn-primary  (8x)
  - `.btn-primary` { background: var(--ink-950); color: #FFFFFF; }
  - `.btn-primary:hover:not(:disabled)` { background: #262A30; }
  - `.btn-primary` { background: var(--ink-950); color: #FFFFFF; font-weight: 700; }
  - `.btn-primary:hover` { background: var(--ink-900); }
## .select  (8x)
  - `.campaign-sheet-root .select` { width: 100%; min-height: 36px; padding: 7px 11px; background: var(--bg-input); border: 1px solid var(--border); border-radius: var(--r-md); font-size: 13px; color: var(--ink-950); font-weight: 400; transition: border-color var(--t-fast) var(--ease-out), box-shadow var(--t-fast) var(--ease-out), background var(--t-fast) var(--ease-out); }
  - `.campaign-sheet-root .select` { appearance: none; padding-right: 32px; background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%236B7280' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E"); background-repeat: no-repeat; background-position: right 10px center; cursor: pointer; }
  - `.campaign-sheet-root .select:focus` { outline: 0; background-color: var(--bg-surface); border-color: var(--orange-500); box-shadow: var(--focus-ring-soft); }
  - `.campaign-sheet-root .select:disabled` { background: var(--bg-subtle); color: var(--ink-500); }
## .icon-btn  (5x)
  - `.icon-btn:focus-visible` { outline: var(--focus-outline); outline-offset: 2px; }
  - `.icon-btn` { width: 30px; height: 30px; padding: 0; border-radius: var(--r-md); border: 1px solid transparent; background: transparent; color: var(--ink-600); display: inline-grid; place-items: center; transition: background var(--t-fast) var(--ease-out), color var(--t-fast) var(--ease-out), border-color var(--t-fast) var(--ease-out); }
  - `.icon-btn:hover:not(:disabled)` { background: var(--bg-hover); color: var(--ink-950); }
  - `.icon-btn.bordered` { border-color: var(--border); background: var(--bg-surface); }
## .spinner  (5x)
  - `.spinner` { width: 12px; height: 12px; border: 2px solid currentColor; border-right-color: transparent; border-radius: 50%; animation: spin 650ms linear infinite; flex-shrink: 0; }
  - `.spinner` { display: grid; gap: 16px; min-width: 0; }
## .input  (5x)
  - `/* Form controls dentro das gavetas de campanha */ .campaign-sheet-root .input` { width: 100%; min-height: 36px; padding: 7px 11px; background: var(--bg-input); border: 1px solid var(--border); border-radius: var(--r-md); font-size: 13px; color: var(--ink-950); font-weight: 400; transition: border-color var(--t-fast) var(--ease-out), box-shadow var(--t-fast) var(--ease-out), background var(--t-fast) var(--ease-out); }
  - `.campaign-sheet-root .input:focus` { outline: 0; background-color: var(--bg-surface); border-color: var(--orange-500); box-shadow: var(--focus-ring-soft); }
  - `.campaign-sheet-root .input:disabled` { background: var(--bg-subtle); color: var(--ink-500); }
## .textarea  (5x)
  - `.campaign-sheet-root .textarea` { width: 100%; min-height: 36px; padding: 7px 11px; background: var(--bg-input); border: 1px solid var(--border); border-radius: var(--r-md); font-size: 13px; color: var(--ink-950); font-weight: 400; transition: border-color var(--t-fast) var(--ease-out), box-shadow var(--t-fast) var(--ease-out), background var(--t-fast) var(--ease-out); }
  - `.campaign-sheet-root .textarea` { resize: vertical; min-height: 78px; line-height: 1.5; }
  - `.campaign-sheet-root .textarea:focus` { outline: 0; background-color: var(--bg-surface); border-color: var(--orange-500); box-shadow: var(--focus-ring-soft); }
  - `.campaign-sheet-root .textarea:disabled` { background: var(--bg-subtle); color: var(--ink-500); }
## .is-danger  (4x)
  - `.banner.is-danger` { border-color: var(--danger-border); background: var(--danger-bg); color: var(--danger-fg); }
  - `.banner.is-danger .banner-text svg` { color: var(--danger-fg); }
  - `.prog-fill.is-danger` { background: var(--danger-dot); }
  - `.d-metric.is-danger strong` { color: var(--danger-fg); }
## .confirm-strip  (4x)
  - `.confirm-strip` { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 12px; border-radius: var(--r-md); background: var(--warning-bg); border: 1px solid var(--warning-border); font-size: 12px; color: var(--warning-fg); font-weight: 600; flex-wrap: wrap; }
## .banner  (3x)
  - `.banner` { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 16px; border-radius: var(--r-lg); border: 1px solid var(--orange-200); background: var(--orange-50); color: var(--ink-900); font-size: 12px; flex-wrap: wrap; }
  - `.banner.is-danger` { border-color: var(--danger-border); background: var(--danger-bg); color: var(--danger-fg); }
  - `.banner.is-danger .banner-text svg` { color: var(--danger-fg); }
  - `.banner` { display: grid; gap: 16px; min-width: 0; }
## .banner-text  (3x)
  - `.banner-text` { display: flex; align-items: center; gap: 9px; min-width: 0; flex: 1; }
  - `.banner-text svg` { color: var(--orange-600); flex-shrink: 0; }
  - `.banner.is-danger .banner-text svg` { color: var(--danger-fg); }
## .foot-actions  (2x)
  - `.foot-actions` { display: flex; align-items: center; gap: 8px; margin-left: auto; }
## .campaign-step-pane  (2x)
  - `.campaign-step-pane` { display: grid; gap: 16px; animation: campaignStepIn 170ms var(--ease-out); }
## .field-head-row  (2x)
  - `.field-head-row` { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
## .variant-list  (2x)
  - `.variant-list` { display: grid; gap: 8px; }
## .variant-card  (2x)
  - `.variant-card` { border: 1px solid var(--border); border-radius: var(--r-lg); padding: 10px 12px; background: var(--bg-surface); display: grid; gap: 6px; }
## .variant-head  (2x)
  - `.variant-head` { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  - `.variant-head label` { font-size: 11px; font-weight: 700; color: var(--ink-700); }
## .variant-remove  (2x)
  - `.variant-remove` { width: 26px; height: 26px; }