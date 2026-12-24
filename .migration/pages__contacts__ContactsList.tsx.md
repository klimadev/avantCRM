# Legacy classes in apps/web/src/pages/contacts/ContactsList.tsx
(62 undefined tokens, 164 occurrences)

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
## .icon-btn  (5x)
  - `.icon-btn:focus-visible` { outline: var(--focus-outline); outline-offset: 2px; }
  - `.icon-btn` { width: 30px; height: 30px; padding: 0; border-radius: var(--r-md); border: 1px solid transparent; background: transparent; color: var(--ink-600); display: inline-grid; place-items: center; transition: background var(--t-fast) var(--ease-out), color var(--t-fast) var(--ease-out), border-color var(--t-fast) var(--ease-out); }
  - `.icon-btn:hover:not(:disabled)` { background: var(--bg-hover); color: var(--ink-950); }
  - `.icon-btn.bordered` { border-color: var(--border); background: var(--bg-surface); }
## .c-cell  (4x)
  - `.c-cell` { display: block; min-width: 0; font-size: 13px; color: var(--ink-700); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
## .is-danger  (4x)
  - `.banner.is-danger` { border-color: var(--danger-border); background: var(--danger-bg); color: var(--danger-fg); }
  - `.banner.is-danger .banner-text svg` { color: var(--danger-fg); }
  - `.prog-fill.is-danger` { background: var(--danger-dot); }
  - `.d-metric.is-danger strong` { color: var(--danger-fg); }
## .table-card  (3x)
  - `/* Table card (escopado: contacts.css também usa .table-card) */ .campaigns-page .table-card` { display: block; flex: none; background: var(--bg-surface); border: 1px solid var(--border); border-radius: var(--r-xl); overflow: hidden; min-width: 0; }
  - `.table-card` { flex: 1; min-height: 0; display: flex; flex-direction: column; background: var(--bg-surface); border: 1px solid var(--border); border-radius: 12px; overflow: hidden; margin-top: 0; }
## .row-menu-item  (3x)
  - `.row-menu-item` { display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 9px 10px; border: 0; border-radius: 8px; background: transparent; color: var(--ink-950); font-size: 13px; font-weight: 600; cursor: pointer; text-align: left; }
  - `.row-menu-item:hover` { background: var(--bg-hover); }
  - `.row-menu-item:focus-visible` { outline: none; outline-offset: 2px; }
  - `.row-menu-item.is-danger` { color: var(--danger-fg); }
## .xlabel  (3x)
  - `.xlabel` { font-size: 11px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--orange-700); margin-bottom: 8px; }
## .xrow  (3x)
  - `.xrow` { display: flex; justify-content: space-between; gap: 12px; padding: 3px 0; font-size: 13px; }
  - `.xrow .k` { color: var(--ink-500); }
  - `.xrow .v` { font-weight: 600; color: var(--ink-700); text-align: right; }
  - `.xrow .v.num` { font-variant-numeric: tabular-nums; }
## .spacer  (2x)
  - `.ai-handoff-banner .spacer` { flex: 1; }
  - `.foot .spacer` { flex: 1; }
## .wa  (2x)
  - `.icon-btn.wa` { color: var(--success-dot); }
  - `.icon-btn.wa:hover` { background: var(--success-bg); color: var(--success-fg); }
  - `.act-circle.wa` { color: var(--success-dot); }
  - `.act-circle.wa:hover` { background: var(--success-bg); border-color: var(--success-border); color: var(--success-fg); }
## .rowcheck  (2x)
  - `input.rowcheck` { width: 16px; height: 16px; accent-color: var(--orange-500); cursor: pointer; margin: 0; flex: 0 0 auto; }
  - `input.rowcheck:focus-visible` { outline: none; outline-offset: 2px; }
## .sdot  (2x)
  - `.sdot` { flex: 0 0 auto; width: 6px; height: 6px; border-radius: 50%; background: var(--ink-400); }
  - `.c-follow.is-overdue .sdot` { background: var(--danger-dot); }
## .xnote  (2x)
  - `.xnote` { color: var(--ink-700); font-size: 13px; margin: 0 0 12px; }
  - `.xnote b` { color: var(--ink-950); }
## .contacts-views  (1x)
  - `.contacts-views` { position: relative; display: flex; align-items: center; gap: 2px; padding: 0 4px; border-bottom: 1px solid var(--border); flex: 0 0 auto; overflow: hidden; }
## .view-indicator  (1x)
  - `.view-indicator` { position: absolute; bottom: -1px; left: 4px; height: 2px; width: 60px; border-radius: 2px 2px 0 0; background: var(--orange-500); transform-origin: left center; transition: transform 220ms cubic-bezier(.32,.72,0,1); pointer-events: none; }
  - `.view-indicator` { transition: none !important; }
## .view-btn  (1x)
  - `.view-btn` { position: relative; padding: 10px 12px; font-weight: 500; color: var(--ink-500); background: transparent; border: 0; border-radius: 8px 8px 0 0; font-size: 13px; white-space: nowrap; }
  - `.view-btn:hover` { background: var(--bg-hover); color: var(--ink-950); }
  - `.view-btn.is-active` { color: var(--ink-950); font-weight: 600; }
  - `.view-btn.is-active .view-count` { color: var(--orange-700); font-weight: 600; }
## .view-count  (1x)
  - `.view-count` { font-family: var(--font-mono); font-size: 11.5px; color: var(--ink-500); margin-left: 6px; font-variant-numeric: tabular-nums; }
  - `.view-btn.is-active .view-count` { color: var(--orange-700); font-weight: 600; }
## .toolbar-line  (1x)
  - `contagem embaixo). */ .toolbar-line` { display: flex; align-items: center; gap: 8px; padding: 16px 4px; flex: 0 0 auto; flex-wrap: wrap; }
  - `.toolbar-line .toolbar` { flex: 1 1 auto; min-width: 0; display: flex; align-items: center; gap: 8px; }
## .density-btn  (1x)
  - `.density-btn:focus-visible` { outline: none; outline-offset: 1px; }
  - `.density-btn` { display: inline-flex; align-items: center; justify-content: center; height: 36px; width: 36px; flex: 0 0 auto; padding: 0; border: 1px solid var(--border-strong); border-radius: 8px; background: var(--bg-subtle); color: var(--ink-700); }
  - `.density-btn:hover` { border-color: var(--ink-400); color: var(--ink-950); }
## .result-count  (1x)
  - `.result-count` { margin-left: auto; color: var(--ink-500); font-size: 12.5px; font-variant-numeric: tabular-nums; white-space: nowrap; flex: 0 0 auto; }
## .bulk-count  (1x)
  - `.bulk-count` { color: var(--ink-700); font-size: 12.5px; font-weight: 600; white-space: nowrap; }
## .contacts-split  (1x)
  - `.contacts-split` { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; align-items: stretch; min-height: 0; flex: 1 1 0; padding: 0 16px 12px; }
## .thead  (1x)
  - `.thead` { display: grid; grid-template-columns: 32px minmax(0,1.7fr) minmax(0,1.15fr) minmax(0,.8fr) minmax(0,.9fr) minmax(118px,1.05fr) 36px 34px; align-items: center; gap: 12px; padding: 0 16px; height: 40px; border-bottom: 1px solid var(--border); font-size: 11px; font-weight: 600; letter-spacing: .08em; color: var(--ink-500); text-transform: uppercase; flex: 0 0 auto; overflow: hidden; }
  - `.thead > *` { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  - `.catalog .thead` { grid-template-columns: 2fr 1fr 1fr 1fr 36px; }
  - `.thead .col-wa` { display: none; }
## .col-last  (1x)
  - `.thead .col-last` { display: none; }
## .col-wa  (1x)
  - `.thead .col-wa` { display: none; }
  - `.thead .col-wa` { display: none; }
## .list-wrap  (1x)
  - `.list-wrap` { flex: 1; min-height: 0; overflow-y: auto; overflow-x: hidden; scrollbar-gutter: stable; }
  - `.list-wrap.is-compact .row` { height: 40px; }
  - `.list-wrap.is-compact .c-follow-sub` { display: none; }
  - `.list-wrap.is-compact .c-company` { display: none; }
## .empty  (1x)
  - `.empty` { padding: 48px 24px; text-align: center; color: var(--ink-500); }
  - `.empty .et` { font-size: 15px; font-weight: 600; color: var(--ink-700); margin-bottom: 6px; }
  - `.empty p` { margin: 0 auto; max-width: 52ch; font-size: 13px; line-height: 1.55; }
## .et  (1x)
  - `.empty .et` { font-size: 15px; font-weight: 600; color: var(--ink-700); margin-bottom: 6px; }
## .empty-actions  (1x)
  - `.empty-actions` { margin-top: 16px; display: inline-flex; gap: 8px; flex-wrap: wrap; justify-content: center; }
## .row-wrap  (1x)
  - `.row-wrap` { border-bottom: 1px solid var(--border-hairline); }
## .row  (1x)
  - `.row` { display: grid; grid-template-columns: 32px minmax(0,1.7fr) minmax(0,1.15fr) minmax(0,.8fr) minmax(0,.9fr) minmax(118px,1.05fr) 36px 34px; align-items: center; gap: 12px; padding: 0 16px; height: 52px; cursor: pointer; transition: background 120ms; min-width: 0; }
  - `.row > *` { min-width: 0; }
  - `.row:hover` { background: var(--bg-hover); }
  - `.row.is-expanded` { background: var(--orange-50); }
## .c-name  (1x)
  - `.c-name` { display: flex; align-items: center; gap: 12px; min-width: 0; }
## .c-avatar  (1x)
  - `.c-avatar` { flex: 0 0 auto; width: 34px; height: 34px; border-radius: 50%; background: var(--bg-subtle); border: 1px solid var(--border); color: var(--ink-700); display: grid; place-items: center; font-size: 12px; font-weight: 700; }
  - `.row.is-expanded .c-avatar` { background: var(--orange-500); color: var(--ink-950); border-color: transparent; }
  - `.c-avatar.is-sel` { background: var(--orange-500); color: var(--ink-950); border-color: transparent; }
## .c-ntexts  (1x)
  - `.c-ntexts` { min-width: 0; display: flex; flex-direction: column; justify-content: center; }
## .c-person  (1x)
  - `.c-person` { display: block; font-weight: 600; font-size: 14px; color: var(--ink-950); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
## .c-company  (1x)
  - `.list-wrap.is-compact .c-company` { display: none; }
  - `.c-company` { display: block; font-size: 12px; color: var(--ink-500); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 2px; }
## .c-stage  (1x)
  - `.c-stage` { display: flex; align-items: center; gap: 6px; min-width: 0; overflow: hidden; }
## .stage-sel  (1x)
  - `.stage-sel` { border: 0; background: none; font-weight: 500; font-size: 13px; color: var(--ink-700); padding: 4px 2px; min-width: 0; max-width: 100%; cursor: pointer; border-radius: 6px; overflow: hidden; text-overflow: ellipsis; font-family: inherit; }
  - `.stage-sel:hover` { background: var(--bg-hover); color: var(--ink-950); }
  - `.stage-sel:focus-visible` { outline: none; outline-offset: 2px; }
  - `.stage-sel:disabled` { opacity: .5; cursor: wait; }
## .c-follow  (1x)
  - `.c-follow` { font-weight: 600; color: var(--ink-700); display: flex; align-items: center; gap: 8px; min-width: 0; }
  - `.c-follow.is-overdue` { color: var(--danger-fg); font-weight: 600; }
  - `.c-follow.is-overdue .sdot` { background: var(--danger-dot); }
## .follow-main  (1x)
  - `.follow-main` { display: block; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
## .c-follow-sub  (1x)
  - `.list-wrap.is-compact .c-follow-sub` { display: none; }
  - `.c-follow-sub` { display: block; font-size: 11.5px; font-weight: 400; color: var(--ink-500); margin-top: 2px; }
  - `.c-follow-sub` { display: none; }
## .last-col  (1x)
  - `.last-col` { display: none; }
## .owner-sel  (1x)
  - `.owner-sel` { border: 0; background: none; font-weight: 500; font-size: 13px; color: var(--ink-700); padding: 4px 2px; min-width: 0; max-width: 100%; cursor: pointer; border-radius: 6px; overflow: hidden; text-overflow: ellipsis; font-family: inherit; }
  - `.owner-sel:hover` { background: var(--bg-hover); color: var(--ink-950); }
  - `.owner-sel:focus-visible` { outline: none; outline-offset: 2px; }
  - `.owner-sel:disabled` { opacity: .5; cursor: wait; }
## .c-owner-name  (1x)
  (no legacy definition - invent from context)
## .c-owner-avatar  (1x)
  - `.c-owner-avatar` { display: none; width: 26px; height: 26px; border-radius: 50%; background: var(--bg-subtle); color: var(--ink-700); place-items: center; font-size: 10px; font-weight: 700; justify-self: center; }
  - `.c-owner-avatar` { display: grid; }
  - `.c-owner-avatar` { display: grid; }
## .c-icon-cell  (1x)
  - `.c-icon-cell` { justify-self: center; }
## .wa-col  (1x)
  - `.wa-col` { display: none; }
  - `.wa-col` { display: none; }
## .row-menu-cell  (1x)
  - `.row-menu-cell` { position: relative; display: inline-flex; }
## .row-menu  (1x)
  - `.row-menu` { position: absolute; right: 0; top: calc(100% + 4px); z-index: 40; min-width: 190px; display: flex; flex-direction: column; padding: 6px; border: 1px solid var(--border); border-radius: 10px; background: var(--bg-surface); box-shadow: var(--shadow-pop); }
## .expand  (1x)
  - `não acento decorativo de card */ .expand` { height: auto; overflow: hidden; background: transparent; border-left: 3px solid var(--orange-500); }
## .is-ready  (1x)
  (no legacy definition - invent from context)
## .expand-inner  (1x)
  - `.expand-inner` { padding: 16px; display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 24px; opacity: 0; animation: contactsFade 180ms ease 60ms both; }
  - `.expand-inner` { grid-template-columns: 1fr; gap: 16px; }
## .num  (1x)
  - `.data-table thead th.num` { text-align: right; }
  - `.data-table tbody td.num` { text-align: right; }
  - `.xrow .v.num` { font-variant-numeric: tabular-nums; }
## .x-overdue  (1x)
  - `.x-overdue` { color: var(--danger-fg); font-weight: 700; }
## .xactions  (1x)
  - `.xactions` { display: flex; gap: 8px; flex-wrap: wrap; }
## .row-menu-scrim  (1x)
  - `.row-menu-scrim` { position: fixed; inset: 0; z-index: 30; background: transparent; border: 0; cursor: pointer; }
## .foot  (1x)
  - `.foot` { display: flex; align-items: center; gap: 16px; padding: 10px 16px; border-top: 1px solid var(--border); font-size: 12.5px; color: var(--ink-500); flex: 0 0 auto; background: var(--bg-surface); }
  - `.foot .spacer` { flex: 1; }
  - `.foot button` { padding: 6px 10px; border-radius: 8px; font-weight: 600; color: var(--ink-700); min-height: 36px; display: inline-flex; align-items: center; background: transparent; border: 0; font-size: 12.5px; }
  - `.foot button:hover:not(:disabled)` { background: var(--bg-hover); color: var(--ink-950); }
## .field-control  (1x)
  - `.field-control:focus-visible` { outline: none; outline-offset: 1px; }
  - `.field-control` { height: 36px; border: 1px solid var(--border-strong); border-radius: 8px; background-color: var(--bg-subtle); padding: 0 12px; font-size: 13px; color: var(--ink-950); transition: border-color 120ms, box-shadow 120ms; display: inline-flex; align-items: center; gap: 8px; }
  - `.field-control::placeholder` { color: var(--ink-500); opacity: 1; }
  - `.field-control:hover` { border-color: var(--ink-400); }
## .page-size  (1x)
  - `.foot select.page-size` { height: 32px; width: 64px; }