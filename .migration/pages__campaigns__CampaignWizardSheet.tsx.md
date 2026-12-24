# Legacy classes in apps/web/src/pages/campaigns/CampaignWizardSheet.tsx
(69 undefined tokens, 411 occurrences)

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
## .choice-card  (12x)
  - `.choice-card` { position: relative; display: flex; align-items: flex-start; gap: 10px; padding: 12px 13px; background: var(--bg-surface); border: 1px solid var(--border); border-radius: var(--r-lg); cursor: pointer; min-height: 44px; font-weight: 400; transition: border-color var(--t-fast) var(--ease-out), background var(--t-fast) var(--ease-out), box-shadow var(--t-fast) var(--ease-out); }
  - `.choice-card:hover` { border-color: var(--border-strong); background: var(--bg-canvas); }
  - `.choice-card.is-selected` { border-color: var(--orange-500); background: var(--orange-50); box-shadow: 0 0 0 1px var(--orange-500); }
  - `.choice-card input[type="radio"]` { margin-top: 2px; accent-color: var(--orange-500); flex-shrink: 0; }
## .choice-body  (12x)
  - `.choice-body` { display: grid; gap: 2px; min-width: 0; flex: 1; }
  - `.choice-body strong` { font-size: 13px; font-weight: 700; color: var(--ink-950); display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  - `.choice-body span` { font-size: 11px; color: var(--ink-600); line-height: 1.4; }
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
## .choice-grid  (6x)
  - `.choice-grid` { display: grid; gap: 8px; }
  - `.choice-grid.cols-2` { grid-template-columns: repeat(2, minmax(0, 1fr)); }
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
## .mono  (4x)
  - `.mono` { font-family: var(--font-mono); font-variant-numeric: tabular-nums; }
  - `.rec-info .mono` { font-size: 11px; color: var(--ink-500); }
  - `.co-sub .mono` { font-family: var(--font-mono); font-size: 12px; font-weight: 500; color: var(--ink-700); }
  - `.kv .v.mono` { font-family: var(--font-mono); font-size: 13px; font-weight: 500; color: var(--ink-700); }
## .is-danger  (4x)
  - `.banner.is-danger` { border-color: var(--danger-border); background: var(--danger-bg); color: var(--danger-fg); }
  - `.banner.is-danger .banner-text svg` { color: var(--danger-fg); }
  - `.prog-fill.is-danger` { background: var(--danger-dot); }
  - `.d-metric.is-danger strong` { color: var(--danger-fg); }
## .confirm-strip  (4x)
  - `.confirm-strip` { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 12px; border-radius: var(--r-md); background: var(--warning-bg); border: 1px solid var(--warning-border); font-size: 12px; color: var(--warning-fg); font-weight: 600; flex-wrap: wrap; }
## .cols-2  (4x)
  - `.choice-grid.cols-2` { grid-template-columns: repeat(2, minmax(0, 1fr)); }
## .search-box  (3x)
  - `.search-box` { position: relative; display: flex; align-items: center; min-width: 220px; flex: 1; max-width: 300px; }
  - `.search-box svg` { position: absolute; left: 10px; color: var(--ink-500); pointer-events: none; }
  - `.search-box/.search-input` { display: grid; gap: 16px; min-width: 0; }
## .empty-box  (3x)
  - `.empty-box` { padding: 52px 24px; text-align: center; display: grid; justify-items: center; gap: 10px; }
  - `.empty-box h3` { margin: 0; font-size: 15px; font-weight: 700; color: var(--ink-950); }
  - `.empty-box p` { margin: 0; font-size: 12px; color: var(--ink-500); max-width: 40ch; }
  - `.empty-box` { display: grid; gap: 16px; min-width: 0; }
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
## .badge  (2x)
  - `.badge:focus-visible` { outline: var(--focus-outline); outline-offset: 2px; }
  - `.badge` { display: inline-flex; align-items: center; gap: 5px; padding: 2px 8px; border-radius: var(--r-full); font-size: 11px; font-weight: 700; line-height: 1.4; white-space: nowrap; border: 1px solid transparent; }
  - `.badge.is-running` { color: var(--success-fg); background: var(--success-bg); border-color: var(--success-border); }
  - `.badge.is-running .badge-dot` { background: var(--success-dot); }
## .btn-quiet  (2x)
  - `.btn-quiet` { background: transparent; color: var(--ink-700); }
  - `.btn-quiet:hover:not(:disabled)` { background: var(--bg-hover); color: var(--ink-950); }
## .campaign-sheet-empty  (2x)
  - `.campaign-sheet-empty` { padding: 24px 16px; }
## .mini-table-wrap  (2x)
  - `.mini-table-wrap` { overflow-x: auto; border: 1px solid var(--border); border-radius: var(--r-md); }
## .mini-table  (2x)
  - `.mini-table` { width: 100%; border-collapse: collapse; font-size: 12px; }
  - `.mini-table th` { padding: 7px 10px; border-bottom: 1px solid var(--border-hairline); text-align: left; white-space: nowrap; }
  - `.mini-table td` { padding: 7px 10px; border-bottom: 1px solid var(--border-hairline); text-align: left; white-space: nowrap; }
  - `.mini-table th` { font-size: 11px; font-weight: 700; color: var(--ink-500); background: var(--bg-sidebar); }
## .confirm-strip-actions  (2x)
  - `.confirm-strip-actions` { display: flex; gap: 6px; flex-wrap: wrap; }
## .btn-danger  (2x)
  - `.btn-danger` { background: var(--danger-fg); color: #FFFFFF; }
  - `.btn-danger:hover:not(:disabled)` { background: #961F18; }
## .cell-muted  (2x)
  - `.cell-muted` { color: var(--ink-600); }
## .chip-row  (2x)
  - `.chip-row` { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  - `.chip-row` { display: grid; gap: 16px; min-width: 0; }
## .chip-label  (2x)
  - `.chip-label` { font-size: 11px; font-weight: 600; color: var(--ink-500); }
## .var-chip  (2x)
  - `.var-chip` { height: 24px; padding: 0 8px; border: 1px solid var(--border); border-radius: 5px; background: var(--bg-surface); font-family: var(--font-mono); font-size: 11px; color: var(--ink-700); transition: background var(--t-fast) var(--ease-out), border-color var(--t-fast) var(--ease-out), color var(--t-fast) var(--ease-out); }
  - `.var-chip:hover` { background: var(--orange-50); border-color: var(--orange-200); color: var(--orange-700); }
  - `.var-chip` { display: grid; gap: 16px; min-width: 0; }
## .field-hint-warning  (2x)
  - `.campaign-sheet-root .field-hint-warning` { color: var(--warning-fg); }
## .conn-swatch  (1x)
  - `.conn-swatch` { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
## .dropzone  (1x)
  - `.dropzone` { display: grid; justify-items: center; text-align: center; gap: 6px; padding: 26px 16px; border: 1.5px dashed var(--border-strong); border-radius: var(--r-lg); background: var(--bg-input); cursor: pointer; transition: border-color var(--t-fast) var(--ease-out), background var(--t-fast) var(--ease-out); }
  - `.dropzone:hover` { border-style: solid; border-color: var(--orange-500); background: var(--orange-50); }
  - `.dropzone.is-dragover` { border-style: solid; border-color: var(--orange-500); background: var(--orange-50); }
  - `.dropzone strong` { font-size: 13px; color: var(--ink-950); }
## .csv-loaded  (1x)
  - `.csv-loaded` { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 12px; border: 1px solid var(--success-border); background: var(--success-bg); border-radius: var(--r-md); font-size: 12px; color: var(--success-fg); flex-wrap: wrap; }
## .campaigns-inline-status  (1x)
  - `.campaigns-inline-status` { display: inline-flex; align-items: center; gap: 7px; color: var(--ink-600); font-size: 12px; }
## .source-contacts-head  (1x)
  - `.source-contacts-head` { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
## .search-input  (1x)
  - `.search-input` { width: 100%; height: 34px; padding: 0 10px 0 32px; border: 1px solid var(--border); background: var(--bg-surface); border-radius: var(--r-md); font-size: 12px; transition: border-color var(--t-fast) var(--ease-out), box-shadow var(--t-fast) var(--ease-out); }
  - `.search-input:focus` { outline: 0; border-color: var(--orange-500); box-shadow: var(--focus-ring-soft); }
  - `.search-box/.search-input` { display: grid; gap: 16px; min-width: 0; }
## .source-contacts-count  (1x)
  - `.source-contacts-count` { font-size: 12px; font-weight: 600; color: var(--ink-700); }
## .source-contacts-clear  (1x)
  - `.source-contacts-clear` { display: flex; justify-content: flex-end; }
## .is-clickable  (1x)
  - `.mini-table tbody tr.is-clickable` { cursor: pointer; }
  - `.mini-table tbody tr.is-clickable:hover` { background: var(--bg-canvas); }
## .cell-small  (1x)
  - `.cell-small` { font-size: 11px; }
## .wa-preview  (1x)
  - `.wa-preview` { border: 1px solid var(--border); border-radius: var(--r-lg); overflow: hidden; }
## .wa-preview-head  (1x)
  - `.wa-preview-head` { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 12px; background: var(--bg-sidebar); border-bottom: 1px solid var(--border); font-size: 11px; font-weight: 600; color: var(--ink-600); flex-wrap: wrap; }
## .wa-preview-switch  (1x)
  - `.wa-preview-switch` { display: flex; gap: 4px; }
## .wa-v-btn  (1x)
  - `.wa-v-btn` { height: 22px; padding: 0 7px; }
## .wa-preview-body  (1x)
  - `.wa-preview-body` { padding: 14px; background: var(--wa-bg); display: grid; gap: 8px; }
## .wa-bubble  (1x)
  - `.wa-bubble` { max-width: 88%; justify-self: end; background: var(--wa-out); border: 1px solid var(--wa-out-border); border-radius: 10px 10px 3px 10px; padding: 8px 11px 6px; font-size: 12px; line-height: 1.48; color: var(--ink-950); white-space: pre-wrap; overflow-wrap: anywhere; }
  - `.wa-bubble mark` { background: rgba(250, 84, 28, 0.14); color: var(--ink-950); border-radius: 3px; padding: 0 3px; font-weight: 600; }
## .wa-meta  (1x)
  - `.wa-meta` { display: flex; justify-content: flex-end; align-items: center; gap: 4px; margin-top: 3px; font-size: 11px; color: #54656F; font-variant-numeric: tabular-nums; }
## .window-presets  (1x)
  - `.window-presets` { display: flex; gap: 6px; flex-wrap: wrap; }
## .summary-dl  (1x)
  - `.summary-dl` { margin: 0; border: 1px solid var(--border); border-radius: var(--r-lg); overflow: hidden; }
  - `.summary-dl > div` { display: grid; grid-template-columns: 150px minmax(0, 1fr); gap: 12px; padding: 10px 14px; border-bottom: 1px solid var(--border-hairline); font-size: 12px; }
  - `.summary-dl > div:last-child` { border-bottom: 0; }
  - `.summary-dl dt` { color: var(--ink-500); font-weight: 600; }
## .consequence-box  (1x)
  - `.consequence-box` { padding: 12px 14px; border-radius: var(--r-lg); background: var(--bg-sidebar); border: 1px solid var(--border); font-size: 12px; line-height: 1.5; color: var(--ink-900); }
## .foot-missing  (1x)
  - `.foot-missing` { font-size: 11px; font-weight: 600; color: var(--orange-700); display: flex; align-items: center; gap: 5px; flex: 1; min-width: 180px; }
  - `.foot-missing svg` { flex-shrink: 0; }
## .campaign-discard-wrap  (1x)
  - `.campaign-discard-wrap` { padding: 0 20px 10px; }
## .campaign-sheet-stepper  (1x)
  - `.campaign-sheet-stepper` { display: flex; align-items: center; gap: 4px; padding: 10px 20px; border-bottom: 1px solid var(--border-hairline); background: var(--bg-canvas); overflow-x: auto; flex-shrink: 0; }
## .step-btn  (1x)
  - `.step-btn` { position: relative; display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; border: 0; border-radius: var(--r-md); background: transparent; color: var(--ink-500); font-size: 12px; font-weight: 600; white-space: nowrap; }
  - `.step-btn:disabled` { cursor: default; }
  - `.step-btn.is-done` { color: var(--ink-700); cursor: pointer; }
  - `.step-btn.is-done:hover` { background: var(--bg-subtle); color: var(--ink-950); }
## .step-num  (1x)
  - `.step-num` { width: 20px; height: 20px; border-radius: 50%; background: var(--bg-subtle); color: var(--ink-700); font-size: 11px; font-weight: 700; display: grid; place-items: center; font-variant-numeric: tabular-nums; flex-shrink: 0; }
  - `.step-btn.is-active .step-num` { background: var(--orange-500); color: #FFFFFF; }
  - `.step-btn.is-done .step-num` { background: var(--ink-950); color: #FFFFFF; }