# Legacy classes in apps/web/src/pages/campaigns/CampaignSheet.tsx
(10 undefined tokens, 14 occurrences)

## .icon-btn  (5x)
  - `.icon-btn:focus-visible` { outline: var(--focus-outline); outline-offset: 2px; }
  - `.icon-btn` { width: 30px; height: 30px; padding: 0; border-radius: var(--r-md); border: 1px solid transparent; background: transparent; color: var(--ink-600); display: inline-grid; place-items: center; transition: background var(--t-fast) var(--ease-out), color var(--t-fast) var(--ease-out), border-color var(--t-fast) var(--ease-out); }
  - `.icon-btn:hover:not(:disabled)` { background: var(--bg-hover); color: var(--ink-950); }
  - `.icon-btn.bordered` { border-color: var(--border); background: var(--bg-surface); }
## .campaign-sheet-root  (1x)
  - `/* Sheets específicos de campanhas (isolados do Sheet global) */ .campaign-sheet-root` { position: fixed; inset: 0; z-index: 70; display: flex; justify-content: flex-end; }
  - `/* Form controls dentro das gavetas de campanha */ .campaign-sheet-root .input` { width: 100%; min-height: 36px; padding: 7px 11px; background: var(--bg-input); border: 1px solid var(--border); border-radius: var(--r-md); font-size: 13px; color: var(--ink-950); font-weight: 400; transition: border-color var(--t-fast) var(--ease-out), box-shadow var(--t-fast) var(--ease-out), background var(--t-fast) var(--ease-out); }
  - `.campaign-sheet-root .textarea` { width: 100%; min-height: 36px; padding: 7px 11px; background: var(--bg-input); border: 1px solid var(--border); border-radius: var(--r-md); font-size: 13px; color: var(--ink-950); font-weight: 400; transition: border-color var(--t-fast) var(--ease-out), box-shadow var(--t-fast) var(--ease-out), background var(--t-fast) var(--ease-out); }
  - `.campaign-sheet-root .select` { width: 100%; min-height: 36px; padding: 7px 11px; background: var(--bg-input); border: 1px solid var(--border); border-radius: var(--r-md); font-size: 13px; color: var(--ink-950); font-weight: 400; transition: border-color var(--t-fast) var(--ease-out), box-shadow var(--t-fast) var(--ease-out), background var(--t-fast) var(--ease-out); }
## .campaign-sheet-scrim  (1x)
  - `.campaign-sheet-scrim` { position: absolute; inset: 0; border: 0; padding: 0; background: var(--sheet-scrim); animation: campaignFadeIn var(--t-fast) var(--ease-out); cursor: pointer; }
## .campaign-sheet-panel  (1x)
  - `.campaign-sheet-panel` { position: relative; z-index: 1; width: min(var(--sheet-lg), 100vw); height: 100dvh; background: var(--bg-surface); border-left: 1px solid var(--border); border-radius: 16px 0 0 16px; box-shadow: var(--shadow-sheet); display: flex; flex-direction: column; animation: campaignSheetIn var(--t-base) var(--ease-out); }
  - `.campaign-sheet-panel.is-sm` { width: min(var(--sheet-sm), 100vw); }
  - `.campaign-sheet-panel` { width: 100dvw; height: 92dvh; border-left: 0; border-radius: 16px 16px 0 0; animation: campaignSheetUp var(--t-base) var(--ease-out); }
  - `.campaign-sheet-panel.is-sm` { width: 100dvw; height: 92dvh; border-left: 0; border-radius: 16px 16px 0 0; animation: campaignSheetUp var(--t-base) var(--ease-out); }
## .campaign-sheet-handle  (1x)
  - `.campaign-sheet-handle` { display: none; width: 44px; height: 5px; border-radius: var(--r-full); background: var(--border-strong); margin: 10px auto 2px; flex-shrink: 0; }
  - `.campaign-sheet-handle` { display: block; }
## .campaign-sheet-head  (1x)
  - `.campaign-sheet-head` { padding: 16px 20px; border-bottom: 1px solid var(--border); display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-shrink: 0; }
## .campaign-sheet-title  (1x)
  - `.campaign-sheet-title` { margin: 0; font-size: 17px; font-weight: 800; letter-spacing: -0.015em; }
## .campaign-sheet-sub  (1x)
  - `.campaign-sheet-sub` { margin: 2px 0 0; font-size: 12px; color: var(--ink-500); overflow-wrap: anywhere; }
## .campaign-sheet-body  (1x)
  - `.campaign-sheet-body` { flex: 1; min-height: 0; overflow-y: auto; padding: 20px; display: grid; align-content: start; gap: 16px; overscroll-behavior: contain; }
## .campaign-sheet-foot  (1x)
  - `.campaign-sheet-foot` { padding: 12px 20px calc(12px + env(safe-area-inset-bottom)); border-top: 1px solid var(--border); background: var(--bg-surface); display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-shrink: 0; flex-wrap: wrap; }
  - `.campaign-sheet-foot .btn` { min-height: 40px; }