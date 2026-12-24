# Legacy classes in apps/web/src/pages/contacts/ContactDetail.tsx
(51 undefined tokens, 275 occurrences)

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
## .btn-sm  (24x)
  - `.btn-sm` { height: 28px; padding: 0 10px; font-size: 11px; gap: 5px; }
  - `.btn-sm` { min-height: 36px; }
  - `.btn-sm` { padding: 6px 10px; font-size: 12.5px; min-height: 34px; }
## .btn-secondary  (17x)
  - `.btn-secondary` { background: var(--bg-surface); color: var(--ink-950); border-color: var(--border-strong); }
  - `.btn-secondary:hover:not(:disabled)` { background: var(--bg-subtle); }
  - `.btn-secondary` { background: var(--bg-surface); border-color: var(--border-strong); color: var(--ink-950); }
  - `.btn-secondary:hover` { background: var(--bg-subtle); }
## .inline-error  (14x)
  - `.inline-error` { display: flex; align-items: flex-start; gap: 7px; padding: 8px 10px; color: var(--orange-700); background: var(--orange-100); border: 1px solid var(--orange-200); border-radius: 8px; font-size: 11px; }
  - `.inline-error` { align-items: center; justify-content: space-between; }
  - `.inline-error button` { color: inherit; background: none; border: 0; font-size: 10px; font-weight: 700; text-decoration: underline; }
  - `.inline-error` { padding: 10px 12px; margin: 8px 4px; color: var(--danger-fg); background: var(--danger-bg); border: 1px solid var(--danger-border); border-radius: 8px; font-size: 12.5px; display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
## .plain-note  (10x)
  - `.ai-agent-kb .plain-note` { margin: 0; }
  - `.plain-note` { color: var(--ink-500); font-size: 13px; }
## .act-circle  (6x)
  - `.act-circle:focus-visible` { outline: none; outline-offset: 1px; }
  - `.act-circle` { width: 40px; height: 40px; border-radius: 50%; border: 1px solid var(--border-strong); background: var(--bg-subtle); display: grid; place-items: center; color: var(--ink-700); transition: background 120ms, border-color 120ms, color 120ms; }
  - `.act-circle:hover` { background: var(--bg-hover); border-color: var(--ink-400); color: var(--ink-950); }
  - `.act-circle.wa` { color: var(--success-dot); }
## .sp-section  (6x)
  - `.sp-section` { margin-top: 24px; padding-top: 20px; border-top: 1px solid var(--border); }
  - `.sp-section.sp-nosep` { border-top: 0; padding-top: 0; margin-top: 12px; }
  - `.sp-section h4` { font-size: 11px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--ink-500); margin: 0 0 12px; }
## .kv  (6x)
  - `.kv` { display: flex; justify-content: space-between; gap: 16px; padding: 4px 0; font-size: 13px; }
  - `.kv .k` { color: var(--ink-500); flex: 0 0 auto; font-size: 11px; padding-top: 2px; }
  - `.kv .v` { font-weight: 500; color: var(--ink-700); text-align: right; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  - `.kv .v.mono` { font-family: var(--font-mono); font-size: 13px; font-weight: 500; color: var(--ink-700); }
## .mc-nav  (4x)
  - `.mc-nav` { width: 36px; height: 36px; border-radius: 8px; display: grid; place-items: center; color: var(--ink-500); background: transparent; border: 0; }
  - `.mc-nav:hover` { background: var(--bg-hover); color: var(--ink-950); }
## .mono  (4x)
  - `.mono` { font-family: var(--font-mono); font-variant-numeric: tabular-nums; }
  - `.rec-info .mono` { font-size: 11px; color: var(--ink-500); }
  - `.co-sub .mono` { font-family: var(--font-mono); font-size: 12px; font-weight: 500; color: var(--ink-700); }
  - `.kv .v.mono` { font-family: var(--font-mono); font-size: 13px; font-weight: 500; color: var(--ink-700); }
## .contacts-form-err  (3x)
  - `.contacts-form-err` { min-height: 20px; display: flex; align-items: center; gap: 8px; color: var(--danger-fg); font-size: 12px; font-weight: 600; }
  - `.contacts-form-err:empty` { visibility: hidden; }
## .cdot  (2x)
  - `.mc-day .cdot` { position: absolute; left: 50%; bottom: 5px; transform: translateX(-50%); width: 4px; height: 4px; border-radius: 50%; background: var(--ink-500); }
  - `.mc-day .cdot.overdue` { background: var(--danger-dot); }
  - `.agenda-dots .cdot` { width: 5px; height: 5px; border-radius: 50%; background: var(--ink-500); }
  - `.agenda-dots .cdot.overdue` { background: var(--danger-dot); }
## .wa  (2x)
  - `.icon-btn.wa` { color: var(--success-dot); }
  - `.icon-btn.wa:hover` { background: var(--success-bg); color: var(--success-fg); }
  - `.act-circle.wa` { color: var(--success-dot); }
  - `.act-circle.wa:hover` { background: var(--success-bg); border-color: var(--success-border); color: var(--success-fg); }
## .type-dot  (2x)
  - `.product-status.is-active .type-dot` { background: var(--success-dot); }
  - `.type-dot` { display: inline-block; width: 6px; height: 6px; border-radius: 50%; background: var(--ink-500); margin-right: 8px; vertical-align: 1px; }
## .sp-edit-actions  (2x)
  - `.sp-edit-actions` { display: flex; gap: 8px; margin-top: 16px; flex-wrap: wrap; }
## .btn-danger-ghost  (2x)
  - `.btn-danger-ghost` { background: transparent; color: var(--danger-fg); }
  - `.btn-danger-ghost:hover:not(:disabled)` { background: var(--danger-bg); }
  - `.btn-danger-ghost` { color: var(--danger-fg); font-weight: 600; }
  - `.btn-danger-ghost:hover` { background: var(--danger-bg); }
## .mc-day  (2x)
  - `.mc-day` { position: relative; height: 36px; border-radius: 8px; font-size: 12.5px; font-variant-numeric: tabular-nums; color: var(--ink-700); display: grid; place-items: center; }
  - `.mc-day.today` { font-weight: 600; color: var(--ink-950); box-shadow: inset 0 0 0 1.5px var(--orange-500); }
  - `.mc-day.picked` { background: var(--orange-50); color: var(--orange-700); box-shadow: inset 0 0 0 1.5px var(--orange-500); }
  - `.mc-day .cdot` { position: absolute; left: 50%; bottom: 5px; transform: translateX(-50%); width: 4px; height: 4px; border-radius: 50%; background: var(--ink-500); }
## .contact-detail  (1x)
  - `/* Split-view */ .contact-detail` { position: relative; flex: 0 0 auto; width: 100%; min-height: 0; display: flex; flex-direction: column; background: var(--bg-surface); border: 1px solid var(--border); border-radius: 12px; overflow: hidden; }
## .sp-fixed  (1x)
  - `.sp-fixed` { flex: 0 0 auto; padding: 20px 20px 0; background: var(--bg-surface); }
## .sp-head  (1x)
  - `.sp-head` { display: flex; align-items: center; gap: 16px; margin-bottom: 16px; }
## .sp-avatar  (1x)
  - `.sp-avatar` { width: 56px; height: 56px; border-radius: 50%; background: var(--orange-50); color: var(--orange-700); display: grid; place-items: center; font-size: 17px; font-weight: 600; flex: 0 0 auto; }
## .sp-headtexts  (1x)
  - `.sp-headtexts` { min-width: 0; }
## .sp-name  (1x)
  - `.sp-name` { font-size: 17px; font-weight: 700; line-height: 1.25; color: var(--ink-950); margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
## .sp-role  (1x)
  - `.sp-role` { font-size: 12.5px; color: var(--ink-500); margin-top: 2px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
## .sp-doc  (1x)
  - `.sp-doc` { font-family: var(--font-mono); font-size: 12px; color: var(--ink-500); margin-top: 4px; font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
## .sp-actions  (1x)
  - `.sp-actions` { display: flex; gap: 8px; margin-bottom: 12px; }
## .sp-scroll  (1x)
  - `.sp-scroll` { overflow-y: auto; min-height: 0; flex: 1; scrollbar-gutter: stable; scrollbar-width: thin; scrollbar-color: var(--border-strong) transparent; }
  - `.sp-scroll::-webkit-scrollbar` { width: 8px; height: 8px; }
  - `.sp-scroll::-webkit-scrollbar-track` { background: transparent; }
  - `.sp-scroll::-webkit-scrollbar-thumb` { background: var(--border-strong); border-radius: 8px; }
## .sp-body  (1x)
  - `.sp-body` { padding: 0 20px 24px; }
## .sp-nosep  (1x)
  - `.sp-section.sp-nosep` { border-top: 0; padding-top: 0; margin-top: 12px; }
## .co-name  (1x)
  - `.co-name` { font-size: 13px; font-weight: 500; color: var(--ink-700); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
## .co-sub  (1x)
  - `.co-sub` { font-size: 12px; color: var(--ink-500); margin-top: 2px; }
  - `.co-sub .mono` { font-family: var(--font-mono); font-size: 12px; font-weight: 500; color: var(--ink-700); }
## .link-btn  (1x)
  - `.link-btn` { color: var(--orange-700); font-size: 12px; font-weight: 600; padding: 8px 6px; border-radius: 6px; min-height: 36px; display: inline-flex; align-items: center; background: transparent; border: 0; }
  - `.link-btn:hover` { background: var(--orange-50); }
## .deal-row  (1x)
  - `.deal-row` { display: block; text-decoration: none; padding: 8px 0; border-bottom: 1px solid var(--border); border-radius: 6px; }
  - `.deal-row:last-child` { border-bottom: 0; }
## .deal-top  (1x)
  - `.deal-top` { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
## .deal-title  (1x)
  - `.deal-title` { font-size: 13px; font-weight: 500; color: var(--ink-700); min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
## .deal-val  (1x)
  - `.deal-val` { font-family: var(--font-mono); font-size: 13px; font-weight: 500; font-variant-numeric: tabular-nums; color: var(--ink-700); flex: 0 0 auto; }
## .deal-stage  (1x)
  - `.deal-stage` { display: block; font-size: 12px; color: var(--ink-500); margin-top: 2px; }
## .sp-close  (1x)
  - `.sp-close` { position: absolute; top: 12px; right: 12px; width: 36px; height: 36px; border-radius: 8px; display: grid; place-items: center; color: var(--ink-500); background: transparent; border: 0; }
  - `.sp-close:hover` { background: var(--bg-hover); color: var(--ink-950); }
## .hist  (1x)
  - `.hist` { display: flex; flex-direction: column; }
## .hist-item  (1x)
  - `.hist-item` { position: relative; padding: 8px 0 8px 14px; border-bottom: 1px solid var(--border); }
  - `.hist-item:last-child` { border-bottom: 0; }
  - `.hist-item::before` { content: ""; position: absolute; left: 0; top: 12px; bottom: 12px; width: 3px; border-radius: 3px; background: var(--ink-400); }
  - `.hist-item.h-deal::before` { background: var(--orange-500); }
## .hist-date  (1x)
  - `.hist-date` { font-size: 11px; color: var(--ink-500); margin-bottom: 2px; }
## .hist-title  (1x)
  - `.hist-title` { font-weight: 600; font-size: 13px; color: var(--ink-700); }
## .hist-sub  (1x)
  - `.hist-sub` { font-size: 12px; color: var(--ink-500); margin-top: 2px; }
## .mini-cal  (1x)
  - `.mini-cal` { border: 1px solid var(--border); border-radius: 12px; padding: 12px; background: var(--bg-subtle); }
  - `/* ── Agenda: calendário mensal real (noite-refinada .mini-cal elevado) ─── */ .agenda-page` { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
## .mc-head  (1x)
  - `.mc-head` { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
## .mc-title  (1x)
  - `.mc-title` { font-weight: 600; font-size: 13px; color: var(--ink-950); }
## .mc-grid  (1x)
  - `.mc-grid` { display: grid; grid-template-columns: repeat(7, 1fr); gap: 2px; text-align: center; }
## .mc-dow  (1x)
  - `.mc-dow` { font-size: 10.5px; font-weight: 600; color: var(--ink-500); padding: 4px 0; text-transform: uppercase; }
## .sp-editform  (1x)
  - `.sp-editform` { display: grid; gap: 12px; }
## .btn-ink  (1x)
  - `.btn-ink` { background: var(--ink-950); color: #FFFFFF; font-weight: 700; }
  - `.btn-ink:hover` { background: var(--ink-900); }