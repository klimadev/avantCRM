# Legacy classes in apps/web/src/pages/AgendaPage.tsx
(24 undefined tokens, 82 occurrences)

## .btn  (34x)
  - `/* ── Primitivas compartilhadas (linguagem do protótipo claro) ───────────── */ .btn` { display: inline-flex; align-items: center; justify-content: center; gap: 7px; height: 34px; padding: 0 14px; border-radius: var(--r-md); border: 1px solid transparent; font-size: 12px; font-weight: 600; white-space: nowrap; transition: background var(--t-fast) var(--ease-out), border-color var(--t-fast) var(--ease-out), color var(--t-fast) var(--ease-out), transform var(--t-fast) var(--ease-out); }
  - `.btn:active:not(:disabled)` { transform: scale(0.98); }
  - `.btn:focus-visible` { outline: var(--focus-outline); outline-offset: 2px; }
  - `.btn:disabled` { background: var(--bg-subtle); color: var(--ink-500); border-color: var(--border); cursor: not-allowed; }
## .inline-error  (14x)
  - `.inline-error` { display: flex; align-items: flex-start; gap: 7px; padding: 8px 10px; color: var(--orange-700); background: var(--orange-100); border: 1px solid var(--orange-200); border-radius: 8px; font-size: 11px; }
  - `.inline-error` { align-items: center; justify-content: space-between; }
  - `.inline-error button` { color: inherit; background: none; border: 0; font-size: 10px; font-weight: 700; text-decoration: underline; }
  - `.inline-error` { padding: 10px 12px; margin: 8px 4px; color: var(--danger-fg); background: var(--danger-bg); border: 1px solid var(--danger-border); border-radius: 8px; font-size: 12.5px; display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
## .btn-primary  (8x)
  - `.btn-primary` { background: var(--ink-950); color: #FFFFFF; }
  - `.btn-primary:hover:not(:disabled)` { background: #262A30; }
  - `.btn-primary` { background: var(--ink-950); color: #FFFFFF; font-weight: 700; }
  - `.btn-primary:hover` { background: var(--ink-900); }
## .mc-nav  (4x)
  - `.mc-nav` { width: 36px; height: 36px; border-radius: 8px; display: grid; place-items: center; color: var(--ink-500); background: transparent; border: 0; }
  - `.mc-nav:hover` { background: var(--bg-hover); color: var(--ink-950); }
## .agenda-cell  (2x)
  - `.agenda-cell` { min-height: 96px; padding: 10px; border-right: 1px solid var(--border-hairline); border-bottom: 1px solid var(--border-hairline); display: flex; flex-direction: column; gap: 4px; text-decoration: none; color: var(--ink-700); transition: background 120ms; }
  - `.agenda-cell:nth-child(7n)` { border-right: 0; }
  - `.agenda-cell:hover` { background: var(--bg-hover); }
  - `.agenda-cell.is-blank` { background: transparent; }
## .cdot  (2x)
  - `.mc-day .cdot` { position: absolute; left: 50%; bottom: 5px; transform: translateX(-50%); width: 4px; height: 4px; border-radius: 50%; background: var(--ink-500); }
  - `.mc-day .cdot.overdue` { background: var(--danger-dot); }
  - `.agenda-dots .cdot` { width: 5px; height: 5px; border-radius: 50%; background: var(--ink-500); }
  - `.agenda-dots .cdot.overdue` { background: var(--danger-dot); }
## .agenda-page  (1x)
  - `/* ── Agenda: calendário mensal real (noite-refinada .mini-cal elevado) ─── */ .agenda-page` { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
## .pagehead  (1x)
  - `/* Contatos — fidelidade à imagem do protótipo Noite (noite-refinada.html).    Sem topbar de título: .pagehead 20px/700 + sub 12.5px muted; views com    indicador laranja 2px; grade plana 60px (44px compacta) colunas    ☐/Contato/Etapa/Último/Follow-up/Resp/WA/⋯; split-view 360px (≥1200)    com header fixo e scroll translúcido. Tokens em styles.css :root. */ .contacts-page` { display: flex; flex-direction: column; min-width: 0; min-height: 0; height: 100%; gap: 0; }
  - `.pagehead` { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding: 10px 16px 10px; }
  - `.pagehead h1` { font-size: 20px; font-weight: 700; letter-spacing: -0.02em; color: var(--ink-950); margin: 0; }
  - `.pagehead .hcount` { color: var(--ink-500); font-weight: 500; font-variant-numeric: tabular-nums; }
## .agenda-head  (1x)
  - `.agenda-head` { padding: 8px 4px 0; }
## .agenda-nav  (1x)
  - `.agenda-nav` { display: flex; gap: 4px; }
## .agenda-card  (1x)
  - `.agenda-card` { background: var(--bg-surface); border: 1px solid var(--border); border-radius: 12px; overflow: hidden; }
## .agenda-dow  (1x)
  - `.agenda-dow` { display: grid; grid-template-columns: repeat(7, 1fr); border-bottom: 1px solid var(--border); }
  - `.agenda-dow span` { padding: 10px 12px; font-size: 10.5px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--ink-500); text-align: center; }
## .agenda-grid  (1x)
  - `.agenda-grid` { display: grid; grid-template-columns: repeat(7, 1fr); }
## .is-blank  (1x)
  - `.agenda-cell.is-blank` { background: transparent; }
## .agenda-daynum  (1x)
  - `.agenda-cell.is-today .agenda-daynum` { color: var(--orange-700); font-weight: 700; }
  - `.agenda-daynum` { font-size: 12.5px; font-weight: 600; color: var(--ink-700); }
## .agenda-dots  (1x)
  - `.agenda-dots` { display: flex; align-items: center; gap: 4px; }
  - `.agenda-dots .cdot` { width: 5px; height: 5px; border-radius: 50%; background: var(--ink-500); }
  - `.agenda-dots .cdot.overdue` { background: var(--danger-dot); }
## .agenda-more  (1x)
  - `.agenda-more` { font-size: 10px; color: var(--ink-500); }
## .agenda-chip  (1x)
  - `.agenda-chip` { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; font-weight: 500; color: var(--ink-700); background: var(--bg-subtle); border: 1px solid var(--border-strong); border-radius: 6px; padding: 3px 7px; }
  - `.agenda-chip.is-done` { color: var(--ink-500); text-decoration: line-through; }
  - `.agenda-chip` { display: none; }
## .agenda-followup-chip  (1x)
  - `.agenda-followup-chip` { display: inline-flex; align-items: center; gap: 4px; padding: 3px 7px; border-radius: 6px; font-size: 11px; font-weight: 600; background: color-mix(in srgb, var(--night-accent) 16%, transparent); color: var(--night-accent-strong); border: 1px solid color-mix(in srgb, var(--night-accent) 40%, transparent); }
## .agenda-foot  (1x)
  - `.agenda-foot` { display: flex; align-items: center; gap: 16px; padding: 10px 16px; border-top: 1px solid var(--border); font-size: 12.5px; color: var(--ink-500); }
## .agenda-overdue-note  (1x)
  - `.agenda-overdue-note` { color: var(--danger-fg); font-weight: 600; }
## .agenda-followup-detail  (1x)
  - `.agenda-followup-detail` { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 10px 12px; border: 1px solid var(--night-line); border-radius: 10px; background: var(--bg-subtle); margin-bottom: 8px; }
  - `.agenda-followup-detail .msg` { flex: 1; min-width: 180px; margin: 0; font-size: 13px; }
  - `.agenda-followup-detail .meta` { font-size: 11.5px; color: var(--ink-500); }
## .msg  (1x)
  - `.agenda-followup-detail .msg` { flex: 1; min-width: 180px; margin: 0; font-size: 13px; }
## .meta  (1x)
  - `.agenda-followup-detail .meta` { font-size: 11.5px; color: var(--ink-500); }