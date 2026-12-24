# Legacy classes in apps/web/src/pages/campaigns/campaignUtils.tsx
(27 undefined tokens, 120 occurrences)

## .btn  (34x)
  - `/* ── Primitivas compartilhadas (linguagem do protótipo claro) ───────────── */ .btn` { display: inline-flex; align-items: center; justify-content: center; gap: 7px; height: 34px; padding: 0 14px; border-radius: var(--r-md); border: 1px solid transparent; font-size: 12px; font-weight: 600; white-space: nowrap; transition: background var(--t-fast) var(--ease-out), border-color var(--t-fast) var(--ease-out), color var(--t-fast) var(--ease-out), transform var(--t-fast) var(--ease-out); }
  - `.btn:active:not(:disabled)` { transform: scale(0.98); }
  - `.btn:focus-visible` { outline: var(--focus-outline); outline-offset: 2px; }
  - `.btn:disabled` { background: var(--bg-subtle); color: var(--ink-500); border-color: var(--border); cursor: not-allowed; }
## .btn-sm  (24x)
  - `.btn-sm` { height: 28px; padding: 0 10px; font-size: 11px; gap: 5px; }
  - `.btn-sm` { min-height: 36px; }
  - `.btn-sm` { padding: 6px 10px; font-size: 12.5px; min-height: 34px; }
## .btn-secondary  (17x)
  - `.btn-secondary` { background: var(--bg-surface); color: var(--ink-950); border-color: var(--border-strong); }
  - `.btn-secondary:hover:not(:disabled)` { background: var(--bg-subtle); }
  - `.btn-secondary` { background: var(--bg-surface); border-color: var(--border-strong); color: var(--ink-950); }
  - `.btn-secondary:hover` { background: var(--bg-subtle); }
## .btn-primary  (8x)
  - `.btn-primary` { background: var(--ink-950); color: #FFFFFF; }
  - `.btn-primary:hover:not(:disabled)` { background: #262A30; }
  - `.btn-primary` { background: var(--ink-950); color: #FFFFFF; font-weight: 700; }
  - `.btn-primary:hover` { background: var(--ink-900); }
## .spinner  (5x)
  - `.spinner` { width: 12px; height: 12px; border: 2px solid currentColor; border-right-color: transparent; border-radius: 50%; animation: spin 650ms linear infinite; flex-shrink: 0; }
  - `.spinner` { display: grid; gap: 16px; min-width: 0; }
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
## .btn-danger-ghost  (2x)
  - `.btn-danger-ghost` { background: transparent; color: var(--danger-fg); }
  - `.btn-danger-ghost:hover:not(:disabled)` { background: var(--danger-bg); }
  - `.btn-danger-ghost` { color: var(--danger-fg); font-weight: 600; }
  - `.btn-danger-ghost:hover` { background: var(--danger-bg); }
## .badge  (2x)
  - `.badge:focus-visible` { outline: var(--focus-outline); outline-offset: 2px; }
  - `.badge` { display: inline-flex; align-items: center; gap: 5px; padding: 2px 8px; border-radius: var(--r-full); font-size: 11px; font-weight: 700; line-height: 1.4; white-space: nowrap; border: 1px solid transparent; }
  - `.badge.is-running` { color: var(--success-fg); background: var(--success-bg); border-color: var(--success-border); }
  - `.badge.is-running .badge-dot` { background: var(--success-dot); }
## .btn-quiet  (2x)
  - `.btn-quiet` { background: transparent; color: var(--ink-700); }
  - `.btn-quiet:hover:not(:disabled)` { background: var(--bg-hover); color: var(--ink-950); }
## .wa-empty  (1x)
  - `.wa-empty` { color: var(--ink-500); }
## .recipient-row  (1x)
  - `.recipient-row` { padding: 14px 16px; border-bottom: 1px solid var(--border-hairline); display: grid; grid-template-columns: minmax(190px, 240px) minmax(0, 1fr) auto; gap: 14px; align-items: start; transition: background var(--t-fast) var(--ease-out); }
  - `.recipient-row:last-child` { border-bottom: 0; }
  - `.recipient-row:hover` { background: var(--bg-canvas); }
  - `.recipient-row.is-review` { background: #FFFCF9; }
## .rec-person  (1x)
  - `.rec-person` { display: flex; gap: 10px; align-items: flex-start; min-width: 0; }
## .rec-avatar  (1x)
  - `.rec-avatar` { width: 30px; height: 30px; border-radius: var(--r-md); background: var(--bg-subtle); color: var(--ink-700); font-size: 11px; font-weight: 700; display: grid; place-items: center; flex-shrink: 0; }
## .rec-info  (1x)
  - `.rec-info` { display: grid; gap: 2px; min-width: 0; }
  - `.rec-info strong` { font-size: 13px; font-weight: 700; color: var(--ink-950); overflow-wrap: anywhere; }
  - `.rec-info .mono` { font-size: 11px; color: var(--ink-500); }
  - `.rec-info .rec-company` { font-size: 11px; color: var(--ink-600); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
## .rec-company  (1x)
  - `.rec-info .rec-company` { font-size: 11px; color: var(--ink-600); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
## .rec-body  (1x)
  - `.rec-body` { display: grid; gap: 6px; min-width: 0; }
## .rec-meta-line  (1x)
  - `.rec-meta-line` { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 11px; color: var(--ink-500); font-variant-numeric: tabular-nums; }
## .rec-replied-in  (1x)
  - `.rec-replied-in` { color: var(--info-fg); font-weight: 600; }
## .rec-editor  (1x)
  - `.rec-editor` { display: grid; gap: 8px; }
## .rec-editor-actions  (1x)
  - `.rec-editor-actions` { display: flex; gap: 8px; flex-wrap: wrap; }
## .rec-msg  (1x)
  - `.rec-msg` { margin: 0; font-size: 12px; line-height: 1.5; color: var(--ink-900); background: var(--bg-input); border: 1px solid var(--border-hairline); border-radius: var(--r-md); padding: 8px 11px; white-space: pre-wrap; overflow-wrap: anywhere; }
## .rec-error  (1x)
  - `.rec-error` { display: grid; gap: 4px; font-size: 11px; color: var(--danger-fg); background: var(--danger-bg); border: 1px solid var(--danger-border); border-radius: var(--r-md); padding: 7px 10px; overflow-wrap: anywhere; }
## .rec-error-head  (1x)
  - `.rec-error-head` { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
## .rec-error-toggle  (1x)
  - `.rec-error-toggle` { border: 0; background: transparent; color: var(--danger-fg); font-size: 11px; font-weight: 700; text-decoration: underline; padding: 0; }
## .rec-error-raw  (1x)
  - `.rec-error-raw` { margin: 4px 0 0; padding: 6px 8px; border-radius: 4px; background: #FFFFFF; border: 1px solid var(--danger-border); font-family: var(--font-mono); font-size: 11px; color: var(--ink-700); white-space: pre-wrap; overflow-wrap: anywhere; }
## .rec-actions  (1x)
  - `.rec-actions` { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }
  - `.rec-actions` { justify-content: flex-start; }