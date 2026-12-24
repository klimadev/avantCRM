# Legacy classes in apps/web/src/components/team/AiAgentModal.tsx
(13 undefined tokens, 210 occurrences)

## .field  (102x)
  - `.field` { display: grid; gap: 5px; color: var(--ink-700); font-size: 11px; font-weight: 600; }
  - `/* Checkbox dentro de .field (grid): sem isto` { justify-self: start; }
  - `o input estica na coluna inteira. */ .field input[type="checkbox"]` { justify-self: start; }
  - `.parear-code-zone .field` { width: 100%; }
## .field-hint  (28x)
  - `.field-hint` { color: var(--ink-500); font-size: 11px; font-weight: 400; line-height: 1.45; }
  - `.field-label/.field-hint/.field-error` { display: grid; gap: 16px; min-width: 0; }
  - `/* Texto <12px sobre superfícies claras usa --ink-700 nas telas de Conexões. */ .conexoes-page .field-hint` { color: var(--ink-700); }
## .field-label  (25x)
  - `.field-label` { color: var(--ink-950); font-size: 12px; font-weight: 600; }
  - `.field-label/.field-hint/.field-error` { display: grid; gap: 16px; min-width: 0; }
## .button-spinner  (16x)
  - `.button-spinner` { width: 12px; height: 12px; border: 2px solid currentColor; border-right-color: transparent; border-radius: 50%; animation: spin 700ms linear infinite; }
  - `.button-spinner.dark` { border-color: var(--ink-950); border-right-color: transparent; }
  - `.checklist-item .button-spinner` { margin-left: auto; }
  - `.gantt-bar.is-running .button-spinner.dark` { border-color: var(--bg-surface); border-right-color: transparent; }
## .inline-error  (14x)
  - `.inline-error` { display: flex; align-items: flex-start; gap: 7px; padding: 8px 10px; color: var(--orange-700); background: var(--orange-100); border: 1px solid var(--orange-200); border-radius: 8px; font-size: 11px; }
  - `.inline-error` { align-items: center; justify-content: space-between; }
  - `.inline-error button` { color: inherit; background: none; border: 0; font-size: 10px; font-weight: 700; text-decoration: underline; }
  - `.inline-error` { padding: 10px 12px; margin: 8px 4px; color: var(--danger-fg); background: var(--danger-bg); border: 1px solid var(--danger-border); border-radius: 8px; font-size: 12.5px; display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
## .plain-note  (10x)
  - `.ai-agent-kb .plain-note` { margin: 0; }
  - `.plain-note` { color: var(--ink-500); font-size: 13px; }
## .team-modal-form  (5x)
  - `.team-modal-form` { display: grid; gap: 12px; }
## .form-success  (4x)
  - `.form-success` { display: flex; align-items: flex-start; gap: 7px; padding: 8px 10px; color: var(--success-fg); background: var(--success-bg); border: 1px solid var(--success-border); border-radius: 8px; font-size: 11px; animation: successIn var(--motion-base) var(--ease-out-expo); }
  - `.form-success` { display: flex; align-items: flex-start; gap: 8px; padding: 12px; color: var(--success); background: var(--success-100); border: 1px solid var(--success-300); border-radius: 10px; font-size: 12px; line-height: 1.5; overflow-wrap: anywhere; }
## .team-scope-option  (2x)
  - `.team-scope-option` { display: flex; align-items: flex-start; gap: 7px; padding: 9px; background: var(--bg-surface); border: 1px solid var(--border); border-radius: 8px; cursor: pointer; }
  - `.team-scope-option:has(input:checked)` { background: var(--orange-100); border-color: var(--orange-200); }
  - `.team-scope-option input` { flex: 0 0 auto; margin: 2px 0 0; accent-color: var(--orange-500); }
  - `.team-scope-option span` { display: grid; gap: 2px; }
## .team-tabs  (1x)
  - `.team-tabs` { display: inline-flex; flex-wrap: wrap; gap: 3px; min-width: 0; max-width: 100%; padding: 3px; background: var(--bg-subtle); border-radius: 9px; }
  - `.team-tabs` { width: 100%; flex-wrap: wrap; }
## .team-tab  (1x)
  - `/* Tab selecionada focada (Geral/Avançado do agente): o fundo de foco acima    colide com o estado selecionado — inset de --border-strong marca a    posição do teclado sem anel e sem mudar o vocabulário. Só no sheet. */ .sheet-panel .team-tab:focus-visible` { color: var(--ink-950); background: var(--bg-subtle); box-shadow: inset 0 0 0 1px var(--border-strong); }
  - `/* Alvo de toque 44px só dentro do sheet (pointer coarse); abas de página    mantêm os 28px sistêmicos do .team-tab. */ @media (pointer: coarse)` { .sheet-panel .team-tab { min-height: 44px; }
  - `.team-tab` { display: inline-flex; flex: 0 0 auto; align-items: center; gap: 5px; min-height: 28px; padding: 6px 10px; color: var(--ink-500); background: transparent; border: 0; border-radius: 7px; font-size: 10px; font-weight: 600; white-space: nowrap; transition: color 140ms var(--ease-snappy), background 140ms var(--ease-snappy); }
  - `.team-tab:hover` { color: var(--ink-950); }
## .select-field  (1x)
  - `.select-field` { position: relative; display: flex; align-items: center; color: var(--ink-500); }
  - `.select-field select` { min-height: 44px; padding: 10px 26px 10px 9px; color: var(--ink-700); background: var(--bg-surface); border: 1px solid var(--border-strong); border-radius: 8px; font-size: 11px; appearance: none; }
  - `.select-field select:focus` { outline: none; background: var(--bg-surface); border-color: var(--orange-500); box-shadow: var(--focus-ring-soft); }
  - `.select-field svg` { position: absolute; right: 8px; pointer-events: none; }
## .ai-agent-kb  (1x)
  - `.ai-agent-kb` { display: flex; flex-direction: column; gap: 8px; padding: 12px; border: 1px dashed var(--night-line-2); border-radius: 10px; }
  - `sem anel): só enquanto o input está habilitado. */ .sheet-panel .ai-agent-kb input[type="file"].sr-only:focus-visible ~ div > label` { background: var(--bg-subtle); }
  - `.ai-agent-kb .plain-note` { margin: 0; }