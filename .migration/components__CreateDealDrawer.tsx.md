# Legacy classes in apps/web/src/components/CreateDealDrawer.tsx
(22 undefined tokens, 193 occurrences)

## .field  (102x)
  - `.field` { display: grid; gap: 5px; color: var(--ink-700); font-size: 11px; font-weight: 600; }
  - `/* Checkbox dentro de .field (grid): sem isto` { justify-self: start; }
  - `o input estica na coluna inteira. */ .field input[type="checkbox"]` { justify-self: start; }
  - `.parear-code-zone .field` { width: 100%; }
## .field-hint  (28x)
  - `.field-hint` { color: var(--ink-500); font-size: 11px; font-weight: 400; line-height: 1.45; }
  - `.field-label/.field-hint/.field-error` { display: grid; gap: 16px; min-width: 0; }
  - `/* Texto <12px sobre superfícies claras usa --ink-700 nas telas de Conexões. */ .conexoes-page .field-hint` { color: var(--ink-700); }
## .form-error  (15x)
  - `.form-error` { display: flex; align-items: flex-start; gap: 7px; padding: 8px 10px; color: var(--orange-700); background: var(--orange-100); border: 1px solid var(--orange-200); border-radius: 8px; font-size: 11px; }
  - `.team-invites-card > .form-error` { margin: 10px 14px 0; }
## .field-half  (10x)
  (no legacy definition - invent from context)
## .field-row  (8x)
  - `.campaign-sheet-root .field-row` { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
## .sheet-step-enter  (3x)
  - `/* Troca de ETAPA dentro da gaveta (variante B): conteúdo novo entra com    slide curto direcional. Avançar = vem da direita; voltar = da esquerda.    180ms ease-out-expo; reduced-motion global zera (ponto único :669). */ .sheet-step-enter` { animation: sheetStepNext var(--sheet-step-enter) var(--ease-out-expo); }
## .create-deal-form  (3x)
  - `.create-deal-form` { display: flex; min-height: calc(100% - 48px); flex-direction: column; gap: 16px; }
## .create-deal-intro  (3x)
  - `.create-deal-intro` { color: var(--ink-700); font-size: 12px; font-weight: 600; line-height: 1.5; }
## .create-deal-fields-grid  (3x)
  - `.create-deal-fields-grid` { display: grid; gap: 12px; }
## .create-deal-mode  (2x)
  - `.create-deal-mode` { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; padding: 4px; background: var(--bg-subtle); border-radius: 10px; }
  - `.create-deal-mode button` { min-height: 32px; padding: 7px 9px; color: var(--ink-700); background: transparent; border: 1px solid transparent; border-radius: 7px; font-size: 10px; font-weight: 700; transition: color 150ms, background 150ms, border-color 150ms; }
  - `.create-deal-mode button:hover:not(:disabled)` { color: var(--ink-950); }
  - `.create-deal-mode button.active` { color: var(--orange-700); background: var(--bg-surface); border-color: var(--orange-200); box-shadow: 0 1px 2px rgba(16, 24, 40, 0.04); }
## .create-deal-search  (2x)
  - `.create-deal-search` { position: relative; display: block; }
  - `.create-deal-search > svg` { position: absolute; top: 50%; left: 11px; z-index: 1; color: var(--ink-500); transform: translateY(-50%); pointer-events: none; }
  - `.create-deal-search .text-input` { padding-left: 34px; }
## .create-deal-choices  (2x)
  - `.create-deal-choices` { display: grid; max-height: 260px; gap: 6px; margin: 0; padding: 0; overflow-y: auto; list-style: none; }
  - `.create-deal-choices li > button` { display: flex; width: 100%; min-height: 52px; align-items: center; justify-content: space-between; gap: 12px; padding: 9px 11px; color: var(--ink-700); text-align: left; background: var(--bg-surface); border: 1px solid var(--border); border-radius: 9px; transition: background 150ms, border-color 150ms; }
  - `.create-deal-choices li > button:hover` { background: var(--bg-sidebar); border-color: var(--border-strong); }
  - `.create-deal-choices li > button.selected` { color: var(--ink-950); background: var(--orange-100); border-color: var(--orange-500); }
## .selected  (2x)
  - `.create-deal-choices li > button.selected` { color: var(--ink-950); background: var(--orange-100); border-color: var(--orange-500); }
  - `.funnel-config-funnel.selected` { color: var(--ink-950); background: var(--orange-50); border-color: var(--orange-500); }
  - `.funnel-stage-row.selected` { background: var(--orange-50); border-color: var(--orange-500); }
  - `.funnel-stage-row.selected .funnel-stage-position` { color: var(--night-ink-on-accent); background: var(--orange-700); }
## .create-deal-empty  (2x)
  - `.create-deal-empty` { padding: 16px 12px; color: var(--ink-500); background: var(--bg-sidebar); border-radius: 9px; font-size: 10px; line-height: 1.5; text-align: center; }
## .create-deal-wizard  (1x)
  - `/* Wizard do novo negócio dentro do <Sheet> lg (contrato único): altura    cheia entre margens e alça mobile vêm do Sheet; aqui só o miolo. */ .create-deal-wizard` { --orange-700: var(--orange-600); min-height: 100%; }
  - `.create-deal-wizard :is(button` { outline: 2px solid var(--orange-700); outline-offset: 2px; }
## .create-deal-stepper  (1x)
  - `.create-deal-stepper` { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px; margin: 0 0 20px; padding: 0; list-style: none; }
  - `.create-deal-stepper li` { position: relative; display: flex; min-width: 0; align-items: center; gap: 7px; padding: 7px 8px; color: var(--ink-500); border-bottom: 2px solid var(--border); font-size: 10px; font-weight: 700; transition: color 180ms, border-color 180ms; }
  - `.create-deal-stepper li.current` { color: var(--orange-700); border-color: var(--orange-500); }
  - `.create-deal-stepper li.complete` { color: var(--ink-950); border-color: var(--ink-950); }
## .create-deal-step-marker  (1x)
  - `.create-deal-step-marker` { display: inline-grid; flex: 0 0 auto; width: 20px; height: 20px; place-items: center; color: var(--ink-700); background: var(--bg-subtle); border: 1px solid var(--border-strong); border-radius: 50%; font-size: 9px; }
  - `.create-deal-stepper li.current .create-deal-step-marker` { color: var(--night-ink-on-accent); background: var(--orange-700); border-color: var(--orange-700); }
  - `.create-deal-stepper li.complete .create-deal-step-marker` { color: var(--bg-surface); background: var(--ink-950); border-color: var(--ink-950); }
## .create-deal-step-fields  (1x)
  - `.create-deal-step-fields` { display: grid; min-width: 0; gap: 14px; margin: 0; padding: 0; border: 0; }
## .none  (1x)
  (no legacy definition - invent from context)
## .create-deal-context  (1x)
  - `.create-deal-context` { display: flex; align-items: center; gap: 9px; padding: 10px 11px; color: var(--orange-700); background: var(--orange-100); border: 1px solid var(--orange-200); border-radius: 9px; }
  - `.create-deal-context > span` { display: grid; gap: 2px; color: var(--ink-700); font-size: 9px; }
  - `.create-deal-context strong` { color: var(--ink-950); font-size: 11px; }
## .create-deal-summary  (1x)
  - `.create-deal-summary` { display: flex; flex-wrap: wrap; gap: 8px 16px; padding: 10px 0; color: var(--ink-700); border-top: 1px solid var(--border); border-bottom: 1px solid var(--border); font-size: 10px; }
  - `.create-deal-summary span` { display: inline-flex; min-width: 0; align-items: center; gap: 6px; }
  - `.create-deal-summary svg` { flex: 0 0 auto; color: var(--ink-500); }
## .create-deal-currency  (1x)
  - `.create-deal-currency` { font-variant-numeric: tabular-nums; }