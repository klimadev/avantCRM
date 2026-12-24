# Legacy classes in apps/web/src/components/InboxComposer.tsx
(39 undefined tokens, 44 occurrences)

## .inbox-attach  (4x)
  - `.inbox-textarea-wrap .inbox-attach` { border: 0; border-radius: var(--ds-radius-full); background: transparent; color: var(--ds-on-surface-variant); flex: 0 0 auto; outline: none; }
  - `.inbox-attach` { display: inline-flex; align-items: center; gap: 7px; min-height: 44px; min-width: 44px; padding: 6px 10px; border: 1px solid var(--ds-outline-variant); border-radius: var(--ds-radius-full); background: var(--ds-surface-lowest); color: var(--ink-700); font-size: 11px; font-weight: 600; cursor: pointer; outline: none; }
  - `.inbox-attach:focus-visible` { outline: 2px solid var(--ds-primary-container); outline-offset: 2px; border-color: var(--ds-primary-container); }
  - `.inbox-attach:disabled` { opacity: 1; color: var(--ink-700); cursor: not-allowed; }
## .copilot-chip  (2x)
  - `.copilot-chip` { display: inline-flex; align-items: center; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; background: color-mix(in srgb, var(--night-accent) 16%, transparent); color: var(--night-accent-strong); }
## .inbox-attach-thumb  (2x)
  - `.inbox-attach-thumb` { flex: 0 0 auto; width: 36px; height: 36px; border-radius: var(--ds-radius-8); object-fit: cover; background: var(--ds-outline-variant); border: 1px solid var(--ds-outline-variant); margin-right: 8px; }
## .inbox-composer  (1x)
  - `/* ===== Composer ===== */ .inbox-composer` { display: flex; flex-direction: column; gap: 8px; padding: 12px 16px 16px; border-top: 1px solid var(--ds-outline-variant); background: var(--ds-surface); flex: 0 0 auto; position: sticky; bottom: 0; z-index: 4; }
  - `.inbox-composer` { padding: 8px 12px calc(8px + env(safe-area-inset-bottom, 0px)); }
## .inbox-composer-wrap  (1x)
  - `.inbox-composer-wrap` { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8px; }
## .copilot-result-card  (1x)
  - `.copilot-result-card` { animation: none !important; }
  - `.copilot-result-card` { display: flex; flex-direction: column; gap: 8px; padding: 12px; border: 1px solid color-mix(in srgb, var(--ds-primary-container) 35%, var(--ds-outline-variant)); border-radius: 14px; background: color-mix(in srgb, var(--ds-primary-container) 8%, var(--ds-surface-lowest)); animation: copilot-result-in 180ms cubic-bezier(0.23, 1, 0.32, 1) both; }
## .copilot-result-head  (1x)
  - `.copilot-result-head` { display: flex; align-items: center; gap: 7px; font-size: 12.5px; }
  - `.copilot-result-head strong` { flex: 1; min-width: 0; }
  - `.copilot-result-head svg` { color: var(--ds-primary-container); flex: 0 0 auto; }
## .copilot-text  (1x)
  - `.copilot-text` { margin: 0; font-size: 13px; line-height: 1.45; overflow-wrap: anywhere; white-space: pre-wrap; }
## .copilot-analysis  (1x)
  - `.copilot-analysis` { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
## .copilot-next  (1x)
  - `.copilot-next` { margin: 0; flex-basis: 100%; font-size: 12.5px; color: var(--ink-700); }
## .copilot-result-actions  (1x)
  - `.copilot-result-actions` { display: flex; flex-wrap: wrap; gap: 8px; }
## .copilot-error  (1x)
  - `.copilot-error` { display: flex; align-items: center; gap: 8px; margin: 0; padding: 8px 10px; border-radius: 10px; font-size: 12.5px; color: var(--danger-fg, #B3261E); background: var(--danger-bg, #FBE7E6); }
## .inbox-ai-presence  (1x)
  - `.inbox-ai-presence` { transition: none !important; }
  - `/* Copilot: barra de presença da IA (morph do composer) e marca na bolha. */ .inbox-ai-presence` { display: flex; align-items: center; gap: 10px; min-height: 52px; padding: 8px 12px; border: 1px dashed var(--ds-outline-variant); border-radius: var(--ds-radius-full); background: color-mix(in srgb, var(--ds-primary-container) 8%, var(--ds-surface-lowest)); color: var(--ds-on-surface-variant); font-size: 13px; transition: opacity 220ms cubic-bezier(0.23, 1, 0.32, 1), filter 220ms cubic-bezier(0.23 }
## .inbox-ai-presence-icon  (1x)
  - `.inbox-ai-presence-icon` { color: var(--ds-primary-container); display: inline-flex; }
## .inbox-ai-presence-text  (1x)
  - `.inbox-ai-presence-text` { flex: 1; min-width: 0; display: inline-flex; align-items: center; gap: 8px; }
## .inbox-ai-typing  (1x)
  - `.inbox-ai-typing i` { animation: none !important; }
  - `.inbox-ai-typing` { display: inline-flex; gap: 3px; }
  - `.inbox-ai-typing i` { width: 5px; height: 5px; border-radius: 50%; background: var(--ds-primary-container); animation: inbox-ai-typing 900ms ease-in-out infinite; }
  - `.inbox-ai-typing i:nth-child(2)` { animation-delay: 120ms; }
## .inbox-attach-warning  (1x)
  - `.inbox-attach-warning` { display: flex; align-items: center; gap: 8px; padding: 6px 10px; border-radius: var(--ds-radius-8); background: var(--warning-bg, #FEF3E2); border: 1px solid var(--warning-border, #F8D9A8); color: var(--warning-fg, #8A4503); font-size: 11px; outline: none; }
## .inbox-composer-slot  (1x)
  - `.inbox-composer-slot` { min-height: 0; flex: 0 0 auto; }
  - `.inbox-composer-slot:not(:empty)` { min-height: 34px; }
## .inbox-quoted-bar  (1x)
  - `.inbox-quoted-bar` { display: flex; align-items: center; gap: 8px; padding: 6px 10px; border-radius: var(--ds-radius-8); background: rgba(249, 115, 22, 0.14); border: 1px solid rgba(249, 115, 22, 0.38); font-size: 11px; color: var(--ink-700); outline: none; }
  - `.inbox-quoted-bar strong` { font-weight: 800; color: var(--ds-on-surface); }
  - `.inbox-quoted-bar .inbox-remove-citation` { min-height: 36px; min-width: 36px; padding: 8px; margin-left: auto; }
## .inbox-remove-citation  (1x)
  - `.inbox-quoted-bar .inbox-remove-citation` { min-height: 36px; min-width: 36px; padding: 8px; margin-left: auto; }
## .inbox-attach-list  (1x)
  - `.inbox-attach-list` { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; width: 100%; max-width: 100%; }
## .inbox-attach-preview  (1x)
  - `.inbox-attach-preview` { display: flex; align-items: center; gap: 8px; padding: 6px 10px; border-radius: var(--ds-radius-8); background: var(--ds-surface-low); font-size: 11px; color: var(--ink-700); max-width: 100%; position: relative; outline: none; }
  - `.inbox-attach-preview span` { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; flex: 1; }
  - `.inbox-attach-preview` { min-height: 44px; }
## .inbox-attach-size  (1x)
  - `.inbox-attach-size` { flex: 0 0 auto; color: var(--ink-600); font-family: var(--ds-font-mono); font-size: 10px; font-variant-numeric: tabular-nums; white-space: nowrap; }
## .inbox-remove-attachment  (1x)
  (no legacy definition - invent from context)
## .inbox-attach-toast  (1x)
  (no legacy definition - invent from context)
## .inbox-undo  (1x)
  (no legacy definition - invent from context)
## .inbox-composer-row  (1x)
  - `.inbox-composer-row` { display: flex; align-items: flex-end; gap: 8px; }
  - `.inbox-composer-row .inbox-textarea-wrap` { flex: 1; min-width: 0; }
## .inbox-textarea-wrap  (1x)
  - `.inbox-textarea-wrap` { position: relative; display: flex; align-items: flex-end; gap: 2px; border: 1px solid var(--ds-outline-variant); border-radius: var(--ds-radius-full); background: var(--ds-surface-lowest); padding-left: 6px; transition: border-color 150ms ease-out, box-shadow 150ms ease-out; }
  - `.inbox-textarea-wrap:focus-within` { border-color: var(--ds-primary-container); box-shadow: var(--focus-ring); outline: none; }
  - `.inbox-textarea-wrap .inbox-attach` { border: 0; border-radius: var(--ds-radius-full); background: transparent; color: var(--ds-on-surface-variant); flex: 0 0 auto; outline: none; }
  - `.inbox-composer-row .inbox-textarea-wrap` { flex: 1; min-width: 0; }
## .inbox-textarea  (1x)
  - `.inbox-textarea` { flex: 1; min-width: 0; min-height: 44px; max-height: 130px; padding: 9px 10px; color: var(--ds-on-surface); background: transparent; border: 0; border-radius: var(--ds-radius-8); font: inherit; font-size: 14px; line-height: 1.5; resize: none; outline: none; font-family: var(--ds-font-body); }
  - `.inbox-textarea::placeholder` { color: var(--ink-500); }
  - `.inbox-textarea-wrap.is-copilot-busy .inbox-textarea` { font-style: italic; color: var(--ds-on-surface-variant); cursor: progress; }
  - `.inbox-textarea` { font-size: 16px; }
## .inbox-copilot-cancel  (1x)
  - `.inbox-copilot-cancel` { color: var(--ds-on-surface); }
## .copilot-anchor  (1x)
  - `/* Copilot no composer: spark → menu das 3 ações → geração travada com gradiente → cartão acima. */ .copilot-anchor` { position: relative; flex: 0 0 auto; }
## .inbox-copilot-spark  (1x)
  - `.inbox-copilot-spark` { color: var(--ds-primary-container); }
  - `.inbox-copilot-spark:hover` { color: var(--ds-primary-container); filter: brightness(1.15); }
## .copilot-menu  (1x)
  - `.copilot-menu` { animation: none !important; }
  - `.copilot-menu` { position: absolute; right: 0; bottom: calc(100% + 8px); z-index: 20; display: flex; flex-direction: column; min-width: 240px; max-width: min(300px, 80vw); padding: 6px; border: 1px solid var(--ds-outline-variant); border-radius: 14px; background: var(--ds-surface-lowest); box-shadow: 0 8px 24px -6px rgba(17, 19, 21, 0.14), 0 2px 6px rgba(17, 19, 21, 0.06); transform-origin: bottom right; animation }
## .copilot-menu-item  (1x)
  - `.copilot-menu-item` { display: flex; flex-direction: column; align-items: flex-start; gap: 1px; min-height: 44px; padding: 8px 10px; border: 0; border-radius: 10px; background: transparent; color: var(--ds-on-surface); text-align: left; cursor: pointer; }
  - `.copilot-menu-item:hover:not(:disabled)` { background: color-mix(in srgb, var(--ds-primary-container) 12%, transparent); }
  - `.copilot-menu-item:disabled` { opacity: 0.45; cursor: not-allowed; }
## .copilot-menu-label  (1x)
  - `.copilot-menu-label` { font-size: 13px; font-weight: 700; line-height: 1.25; }
## .copilot-menu-hint  (1x)
  - `.copilot-menu-hint` { font-size: 11.5px; color: var(--ds-on-surface-variant); line-height: 1.3; }
## .inbox-send  (1x)
  - `.inbox-send:active:not(:disabled)` { transform: none !important; }
  - `.inbox-send` { min-height: 44px; min-width: 44px; width: 44px; height: 44px; border-radius: var(--ds-radius-full); padding: 0; justify-content: center; border: 0; background: var(--ds-primary-container); color: var(--ds-on-primary-container); font-weight: 700; font-size: 13px; cursor: pointer; outline: none; transition: background var(--ds-motion-state), transform var(--ds-motion-state); }
  - `.inbox-send:hover:not(:disabled)` { background: var(--orange-600, #DC410E); }
  - `.inbox-send:active:not(:disabled)` { transform: scale(0.97); }
## .inbox-char-count  (1x)
  - `.inbox-char-count` { width: auto; text-align: right; font-size: 11px; color: var(--ds-on-surface-variant); white-space: nowrap; font-family: var(--ds-font-mono); font-variant-numeric: tabular-nums; }
## .warn  (1x)
  (no legacy definition - invent from context)