# Legacy classes in apps/web/src/components/DataTable/DataTable.tsx
(44 undefined tokens, 56 occurrences)

## .datatable-skeleton-row  (5x)
  - `.datatable-skeleton-row` { display: grid; grid-template-columns: 60px 1fr 1fr 1fr 96px; gap: 12px; align-items: center; padding: 12px 14px; border-bottom: 1px solid var(--border); }
## .datatable-th  (3x)
  - `.datatable--comfortable .datatable-th` { padding: 10px 14px; }
  - `.datatable--compact .datatable-th` { padding: 6px 10px; }
  - `.datatable-th` { text-align: left; font-size: 11px; font-weight: 700; letter-spacing: -0.01em; color: var(--ink-500); border-bottom: 1px solid var(--border); white-space: nowrap; }
## .datatable-td  (3x)
  - `.datatable--comfortable .datatable-td` { padding: 10px 14px; }
  - `.datatable--compact .datatable-td` { padding: 6px 10px; }
  - `/* Cells */ .datatable-td` { font-size: 13px; color: var(--ink-700); border-bottom: 1px solid var(--border); vertical-align: middle; }
  - `.datatable-td` { display: flex; align-items: center; padding: 6px 0; border: 0; font-size: 13px; }
## .datatable-scroll  (2x)
  - `.datatable-scroll` { overflow: auto; position: relative; border: 1px solid var(--border); border-radius: 12px; background: var(--bg-surface); }
## .datatable-checkbox-indicator  (2x)
  - `.datatable-checkbox-indicator` { display: inline-flex; align-items: center; justify-content: center; width: 18px; height: 18px; border: 1.5px solid var(--border); border-radius: 4px; background: var(--bg-input); transition: border-color var(--motion-fast) var(--ease-out-expo), background var(--motion-fast) var(--ease-out-expo); }
  - `.datatable-select-all:hover .datatable-checkbox-indicator` { border-color: var(--orange-500); }
  - `.datatable-row-select:hover .datatable-checkbox-indicator` { border-color: var(--orange-500); }
  - `.datatable-select-all input:checked + .datatable-checkbox-indicator` { border-color: var(--orange-500); background: var(--orange-500); }
## .datatable-th-label  (2x)
  - `.datatable-th-label` { display: inline; }
## .datatable-page-btn  (2x)
  - `.datatable-page-btn` { display: inline-flex; align-items: center; justify-content: center; width: 30px; height: 30px; border: 1px solid var(--border); border-radius: 8px; background: var(--bg-input); font-size: 12px; cursor: pointer; transition: border-color var(--motion-fast) var(--ease-out-expo), background var(--motion-fast) var(--ease-out-expo); }
  - `.datatable-page-btn:hover:not(:disabled)` { border-color: var(--orange-500); background: var(--orange-50); }
  - `.datatable-page-btn:disabled` { opacity: 0.5; cursor: not-allowed; }
## .datatable-loading  (1x)
  - `/* Loading skeleton */ .datatable-loading` { display: grid; gap: 8px; padding: 16px; }
## .datatable-empty  (1x)
  - `/* Empty state */ .datatable-empty` { display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 48px 24px; text-align: center; color: var(--ink-500); }
## .datatable-empty-icon  (1x)
  - `.datatable-empty-icon` { width: 48px; height: 48px; color: var(--ink-300); margin-bottom: 10px; }
## .datatable-empty-text  (1x)
  - `.datatable-empty-text` { font-size: 13px; font-weight: 600; color: var(--ink-700); }
## .datatable-th--select  (1x)
  - `.datatable-th--select` { width: 44px; text-align: center; }
## .datatable-select-all  (1x)
  - `.datatable-select-all` { display: inline-flex; align-items: center; justify-content: center; cursor: pointer; }
  - `.datatable-select-all:hover .datatable-checkbox-indicator` { border-color: var(--orange-500); }
  - `.datatable-select-all input:checked + .datatable-checkbox-indicator` { border-color: var(--orange-500); background: var(--orange-500); }
  - `.datatable-select-all input:checked + .datatable-checkbox-indicator::before` { content: '✓'; color: #fff; font-size: 11px; font-weight: 800; line-height: 1; }
## .datatable-sort-button  (1x)
  - `.datatable-sort-button` { display: inline-flex; align-items: center; gap: 6px; background: none; border: none; font: inherit; color: inherit; padding: 0; cursor: pointer; }
## .datatable-sort-label  (1x)
  - `.datatable-sort-label` { display: inline; }
## .datatable-sort-icon  (1x)
  - `.datatable-sort-icon` { color: var(--ink-400); }
  - `.datatable-th--sorted-asc .datatable-sort-icon` { color: var(--orange-600); }
  - `.datatable-th--sorted-desc .datatable-sort-icon` { color: var(--orange-600); }
## .datatable-th--actions  (1x)
  - `.datatable-th--actions` { width: 72px; }
## .datatable-td--select  (1x)
  - `.datatable-td--select` { width: 44px; text-align: center; }
  - `.datatable-td--select` { display: none; }
## .datatable-row-select  (1x)
  - `.datatable-row-select` { display: inline-flex; align-items: center; justify-content: center; cursor: pointer; }
  - `.datatable-row-select:hover .datatable-checkbox-indicator` { border-color: var(--orange-500); }
  - `.datatable-row-select input:checked + .datatable-checkbox-indicator` { border-color: var(--orange-500); background: var(--orange-500); }
  - `.datatable-row-select input:checked + .datatable-checkbox-indicator::before` { content: '✓'; color: #fff; font-size: 11px; font-weight: 800; line-height: 1; }
## .datatable-td--actions  (1x)
  - `.datatable-td--actions` { text-align: right; white-space: nowrap; }
  - `.datatable-td--actions` { width: 72px; }
  - `.datatable-td--actions` { justify-content: flex-end; gap: 6px; padding-top: 8px; border-top: 1px solid var(--border); margin-top: 4px; padding-left: 36%; }
  - `.datatable-td--actions .datatable-actions` { justify-content: flex-end; width: 100%; }
## .datatable-actions  (1x)
  - `.datatable-actions` { display: flex; gap: 6px; justify-content: flex-end; }
  - `.datatable-td--actions .datatable-actions` { justify-content: flex-end; width: 100%; }
## .datatable-action-button  (1x)
  - `.datatable-action-button` { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 30px; padding: 0 10px; border: 1px solid var(--border); border-radius: 8px; background: var(--bg-input); font-size: 11px; font-weight: 700; color: var(--ink-700); cursor: pointer; transition: border-color var(--motion-fast) var(--ease-out-expo), background var(--motion-fast) var(--ease-out-expo), color var(--moti }
  - `.datatable-action-button:hover:not(.datatable-action-button--disabled)` { border-color: var(--orange-500); background: var(--orange-50); color: var(--orange-800); }
  - `.datatable-action-button:active:not(.datatable-action-button--disabled)` { transform: scale(0.97); }
## .datatable-action-label  (1x)
  - `.datatable-action-label` { display: none; }
## .datatable-column-visibility  (1x)
  - `/* Column visibility */ .datatable-column-visibility` { display: none; }
## .datatable-col-vis-trigger  (1x)
  - `/* handled inline in wrapper when enabled */ .datatable-col-vis-trigger` { display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--bg-input); font-size: 11px; font-weight: 700; color: var(--ink-700); cursor: pointer; transition: border-color var(--motion-fast) var(--ease-out-expo), background var(--motion-fast) var(--ease-out-expo); }
  - `.datatable-col-vis-trigger:hover` { border-color: var(--orange-500); background: var(--orange-50); }
## .datatable-col-vis-trigger-label  (1x)
  - `.datatable-col-vis-trigger-label` { white-space: nowrap; }
## .datatable-col-vis-panel  (1x)
  - `.datatable-col-vis-panel` { position: absolute; top: calc(100% + 6px); right: 0; width: 220px; padding: 10px; border: 1px solid var(--border); border-radius: 10px; background: var(--bg-surface); box-shadow: var(--shadow-lg); z-index: 200; display: grid; gap: 8px; }
## .datatable-col-vis-item  (1x)
  - `.datatable-col-vis-item` { display: flex; align-items: center; gap: 8px; font-size: 12px; color: var(--ink-700); cursor: pointer; }
  - `.datatable-col-vis-item:hover` { background: var(--bg-subtle); border-radius: 6px; }
  - `.datatable-col-vis-item input[type="checkbox"]` { width: 16px; height: 16px; accent-color: var(--orange-500); }
## .datatable-col-vis-label  (1x)
  (no legacy definition - invent from context)
## .datatable-pagination  (1x)
  - `/* Pagination */ .datatable-pagination` { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 11px; color: var(--ink-500); }
## .datatable-page-info  (1x)
  - `.datatable-page-info` { font-weight: 600; color: var(--ink-700); }
## .datatable-page-size  (1x)
  - `.datatable-page-size` { display: flex; align-items: center; gap: 6px; font-size: 11px; color: var(--ink-500); }
## .datatable-page-size-label  (1x)
  - `.datatable-page-size-label` { font-weight: 600; color: var(--ink-700); }
## .datatable-page-size-select  (1x)
  - `.datatable-page-size-select` { height: 30px; padding: 0 8px; border: 1px solid var(--border); border-radius: 8px; background: var(--bg-input); font-size: 11px; color: var(--ink-700); cursor: pointer; }
## .datatable-selection-bar  (1x)
  - `/* Selection bar */ .datatable-selection-bar` { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 14px; border: 1px solid var(--border); border-radius: 10px; background: var(--bg-surface); font-size: 11px; font-weight: 700; color: var(--ink-700); }
## .datatable-selection-count  (1x)
  - `.datatable-selection-count` { color: var(--ink-950); }
## .datatable-selection-clear  (1x)
  - `.datatable-selection-clear` { background: none; border: none; font: inherit; color: var(--orange-600); font-weight: 700; font-size: 11px; cursor: pointer; padding: 4px 8px; border-radius: 6px; }
  - `.datatable-selection-clear:hover` { background: var(--orange-50); }
## .datatable-caption  (1x)
  - `.datatable caption.datatable-caption` { padding: 10px 14px; caption-side: top; text-align: left; font-size: 11px; font-weight: 700; letter-spacing: -0.01em; color: var(--ink-500); background: var(--bg-subtle); border-bottom: 1px solid var(--border); }
## .datatable-col-select  (1x)
  - `/* Selection column */ .datatable-col-select` { width: 44px; }
  - `.datatable-col-select` { display: none; }
## .datatable-col  (1x)
  (no legacy definition - invent from context)
## .datatable-col-actions  (1x)
  - `/* Actions column */ .datatable-col-actions` { width: 72px; }
## .datatable-head  (1x)
  - `/* Header */ .datatable-head` { border-bottom: 1px solid var(--border); }
## .datatable-header-row  (1x)
  - `.datatable-header-row` { height: var(--row-height); }
## .datatable-body  (1x)
  (no legacy definition - invent from context)