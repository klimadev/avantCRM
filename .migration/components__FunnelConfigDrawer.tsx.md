# Legacy classes in apps/web/src/components/FunnelConfigDrawer.tsx
(54 undefined tokens, 233 occurrences)

## .field  (102x)
  - `.field` { display: grid; gap: 5px; color: var(--ink-700); font-size: 11px; font-weight: 600; }
  - `/* Checkbox dentro de .field (grid): sem isto` { justify-self: start; }
  - `o input estica na coluna inteira. */ .field input[type="checkbox"]` { justify-self: start; }
  - `.parear-code-zone .field` { width: 100%; }
## .field-hint  (28x)
  - `.field-hint` { color: var(--ink-500); font-size: 11px; font-weight: 400; line-height: 1.45; }
  - `.field-label/.field-hint/.field-error` { display: grid; gap: 16px; min-width: 0; }
  - `/* Texto <12px sobre superfícies claras usa --ink-700 nas telas de Conexões. */ .conexoes-page .field-hint` { color: var(--ink-700); }
## .button-spinner  (16x)
  - `.button-spinner` { width: 12px; height: 12px; border: 2px solid currentColor; border-right-color: transparent; border-radius: 50%; animation: spin 700ms linear infinite; }
  - `.button-spinner.dark` { border-color: var(--ink-950); border-right-color: transparent; }
  - `.checklist-item .button-spinner` { margin-left: auto; }
  - `.gantt-bar.is-running .button-spinner.dark` { border-color: var(--bg-surface); border-right-color: transparent; }
## .form-error  (15x)
  - `.form-error` { display: flex; align-items: flex-start; gap: 7px; padding: 8px 10px; color: var(--orange-700); background: var(--orange-100); border: 1px solid var(--orange-200); border-radius: 8px; font-size: 11px; }
  - `.team-invites-card > .form-error` { margin: 10px 14px 0; }
## .section-empty  (8x)
  - `.section-empty` { padding: 12px; color: var(--ink-500); background: var(--bg-sidebar); border-radius: 8px; font-size: 10px; line-height: 1.5; }
## .form-success  (4x)
  - `.form-success` { display: flex; align-items: flex-start; gap: 7px; padding: 8px 10px; color: var(--success-fg); background: var(--success-bg); border: 1px solid var(--success-border); border-radius: 8px; font-size: 11px; animation: successIn var(--motion-base) var(--ease-out-expo); }
  - `.form-success` { display: flex; align-items: flex-start; gap: 8px; padding: 12px; color: var(--success); background: var(--success-100); border: 1px solid var(--success-300); border-radius: 10px; font-size: 12px; line-height: 1.5; overflow-wrap: anywhere; }
## .icon-button  (4x)
  - `.icon-button` { display: inline-grid; width: 30px; height: 30px; place-items: center; padding: 0; color: var(--ink-600); background: transparent; border: 0; border-radius: var(--r-md); transition: background var(--motion-fast) var(--ease-out-expo), color var(--motion-fast) var(--ease-out-expo); }
  - `.icon-button.bordered` { border: 1px solid var(--border); background: var(--bg-surface); }
  - `.icon-button.danger:hover:not(:disabled)` { background: var(--danger-bg); color: var(--danger-fg); border-color: var(--danger-border); }
  - `.icon-button:hover:not(:disabled)` { color: var(--ink-950); background: var(--bg-hover); }
## .sheet-step-enter  (3x)
  - `/* Troca de ETAPA dentro da gaveta (variante B): conteúdo novo entra com    slide curto direcional. Avançar = vem da direita; voltar = da esquerda.    180ms ease-out-expo; reduced-motion global zera (ponto único :669). */ .sheet-step-enter` { animation: sheetStepNext var(--sheet-step-enter) var(--ease-out-expo); }
## .funnel-config-heading  (3x)
  - `.funnel-config-heading` { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 16px; }
  - `.funnel-config-heading h3` { margin: 0; color: var(--ink-950); font-size: 13px; font-weight: 750; line-height: 1.4; }
  - `.funnel-config-heading p` { margin: 4px 0 0; color: var(--ink-500); font-size: 11px; line-height: 1.5; overflow-wrap: anywhere; text-wrap: pretty; }
  - `.funnel-guard-requirements .funnel-config-heading` { margin-bottom: 12px; }
## .funnel-config-count  (3x)
  - `.funnel-config .funnel-config-count` { display: grid; min-width: 24px; height: 24px; flex: 0 0 auto; padding: 0 6px; place-items: center; color: var(--ink-600); background: var(--bg-surface); border: 1px solid var(--border); border-radius: 999px; font-size: 10px; font-weight: 700; font-variant-numeric: tabular-nums; }
## .funnel-config-form  (3x)
  - `.funnel-config-form h4` { margin: 0; color: var(--ink-950); font-size: 13px; font-weight: 750; line-height: 1.4; }
  - `.funnel-config-form p` { margin: 4px 0 0; color: var(--ink-500); font-size: 11px; line-height: 1.5; overflow-wrap: anywhere; text-wrap: pretty; }
  - `.funnel-config-form` { display: grid; gap: 12px; }
  - `.funnel-config-form .button` { justify-self: start; max-width: 100%; }
## .funnel-config-dot  (2x)
  - `.funnel-config-dot` { display: block; width: 10px; height: 10px; flex: 0 0 auto; border-radius: 50%; box-shadow: 0 0 0 2px var(--bg-surface); }
## .funnel-config-workbench  (1x)
  - `.sheet-panel:has(> .sheet-body > .funnel-config-workbench)` { width: min(1240px, 100vw); }
## .funnel-config  (1x)
  - `100vw). */ .funnel-config` { --orange-700: var(--orange-600); }
  - `.funnel-config` { display: grid; min-width: 0; gap: 16px; }
  - `.funnel-config *` { min-width: 0; }
  - `.funnel-config .funnel-config-count` { display: grid; min-width: 24px; height: 24px; flex: 0 0 auto; padding: 0 6px; place-items: center; color: var(--ink-600); background: var(--bg-surface); border: 1px solid var(--border); border-radius: 999px; font-size: 10px; font-weight: 700; font-variant-numeric: tabular-nums; }
## .funnel-config-intro  (1x)
  - `.funnel-config-intro` { max-width: 58ch; margin: 0; color: var(--ink-500); font-size: 12px; line-height: 1.6; overflow-wrap: anywhere; text-wrap: pretty; }
## .funnel-config-layout  (1x)
  - `.funnel-config-layout` { display: grid; grid-template-columns: minmax(216px, 0.64fr) minmax(0, 2.36fr); gap: 16px; align-items: start; }
## .funnel-config-funnels  (1x)
  - `.funnel-config-funnels` { padding: 16px; background: var(--bg-subtle); border: 1px solid var(--border); border-radius: 16px; }
  - `.funnel-config-funnels` { padding: 16px; }
## .funnel-config-list  (1x)
  - `.funnel-config-list` { display: grid; gap: 8px; }
  - `.funnel-config-list` { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  - `.funnel-config-list` { grid-template-columns: minmax(0, 1fr); }
## .funnel-config-funnel  (1x)
  - `.funnel-config-funnel` { display: grid; grid-template-columns: 10px minmax(0, 1fr) auto; gap: 10px; align-items: center; width: 100%; min-height: 64px; padding: 12px; color: var(--ink-700); text-align: left; background: var(--bg-surface); border: 1px solid var(--border); border-radius: 12px; transition: background-color 180ms, border-color 180ms, color 180ms; }
  - `.funnel-config-funnel:hover:not(:disabled)` { background: var(--bg-subtle); border-color: var(--border-strong); }
  - `.funnel-config-funnel.selected` { color: var(--ink-950); background: var(--orange-50); border-color: var(--orange-500); }
  - `.funnel-config-funnel strong` { overflow: hidden; color: inherit; font-size: 12px; font-weight: 700; line-height: 1.4; text-overflow: ellipsis; white-space: nowrap; }
## .funnel-config-funnel-copy  (1x)
  - `.funnel-config-funnel-copy` { display: grid; min-width: 0; gap: 4px; }
## .funnel-config-current  (1x)
  - `.funnel-config-current` { display: inline-flex; align-items: center; gap: 4px; color: var(--orange-700); font-size: 10px; font-weight: 700; white-space: nowrap; }
## .funnel-config-create  (1x)
  - `.funnel-config-create` { margin-top: 16px; overflow: hidden; background: var(--bg-surface); border: 1px solid var(--border); border-radius: 12px; }
  - `.funnel-config-create summary` { display: grid; grid-template-columns: 28px minmax(0, 1fr) 16px; gap: 8px; align-items: center; padding: 12px; cursor: pointer; list-style: none; }
  - `.funnel-config-create summary::-webkit-details-marker` { display: none; }
  - `.funnel-config-create summary > span:nth-child(2)` { display: grid; gap: 2px; }
## .funnel-config-create-icon  (1x)
  - `.funnel-config-create-icon` { display: grid; width: 28px; height: 28px; place-items: center; color: var(--orange-600); background: var(--orange-100); border-radius: 8px; }
## .funnel-config-details-icon  (1x)
  - `.funnel-config-details-icon` { color: var(--ink-500); transition: transform 180ms; }
  - `.funnel-config-create[open] .funnel-config-details-icon` { transform: rotate(180deg); }
## .funnel-config-create-form  (1x)
  - `.funnel-config-create-form` { padding: 12px; border-top: 1px solid var(--border); }
## .funnel-config-color-field  (1x)
  (no legacy definition - invent from context)
## .funnel-color-input  (1x)
  - `.funnel-color-input` { width: 56px; height: 36px; padding: 4px; background: var(--bg-surface); border: 1px solid var(--border); border-radius: 8px; cursor: pointer; }
## .funnel-config-default  (1x)
  - `.funnel-config-default` { width: 100%; justify-content: center; margin-top: 8px; }
## .funnel-config-main  (1x)
  - `.funnel-config-main` { display: grid; min-width: 0; gap: 16px; align-content: start; }
## .funnel-config-empty-main  (1x)
  - `/* Drawer de funis vazio (sem funil): área principal compacta/centrada — sem altura morta (12/12). */ .funnel-config-empty-main` { display: grid; justify-items: center; align-content: center; gap: 9px; padding: 24px 20px; text-align: center; }
  - `.funnel-config-empty-main p` { color: var(--ink-500); font-size: 11px; }
## .funnel-config-rename  (1x)
  - `.funnel-config-rename` { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; padding: 16px; background: var(--bg-surface); border: 1px solid var(--border); border-radius: 13px; }
  - `.funnel-config-rename .field` { flex: 1; }
  - `.funnel-config-rename .button` { align-self: flex-end; }
## .funnel-config-rename-field  (1x)
  - `.funnel-config-rename-field` { display: flex; flex: 1; align-items: center; gap: 12px; }
## .funnel-config-stages-layout  (1x)
  - `.funnel-config-stages-layout` { display: grid; grid-template-columns: minmax(250px, 0.88fr) minmax(0, 1.4fr); overflow: hidden; background: var(--bg-surface); border: 1px solid var(--border); border-radius: 16px; }
## .funnel-stage-panel  (1x)
  - `.funnel-stage-panel` { min-width: 0; padding: 20px; }
  - `.funnel-stage-panel` { background: var(--bg-subtle); border-right: 1px solid var(--border); }
  - `.funnel-stage-panel` { border-right: 0; border-bottom: 1px solid var(--border); }
  - `.funnel-stage-panel` { padding: 16px; }
## .funnel-stage-list  (1x)
  - `.funnel-stage-list` { display: grid; gap: 8px; }
## .funnel-stage-row  (1x)
  - `.funnel-stage-row` { display: flex; align-items: center; gap: 4px; padding: 8px; background: var(--bg-surface); border: 1px solid var(--border); border-radius: 12px; transition: background-color 180ms, border-color 180ms; }
  - `.funnel-stage-row.selected` { background: var(--orange-50); border-color: var(--orange-500); }
  - `.funnel-stage-row.selected .funnel-stage-position` { color: var(--night-ink-on-accent); background: var(--orange-700); }
## .funnel-stage-select  (1x)
  - `.funnel-stage-select` { display: grid; grid-template-columns: 28px minmax(0, 1fr) auto; gap: 8px; align-items: center; flex: 1; padding: 4px; color: var(--ink-950); text-align: left; background: transparent; border: 0; border-radius: 8px; }
## .funnel-stage-position  (1x)
  - `.funnel-stage-position` { display: grid; width: 28px; height: 28px; place-items: center; color: var(--ink-600); background: var(--bg-subtle); border-radius: 8px; font-size: 11px; font-weight: 750; font-variant-numeric: tabular-nums; }
  - `.funnel-stage-row.selected .funnel-stage-position` { color: var(--night-ink-on-accent); background: var(--orange-700); }
## .funnel-stage-copy  (1x)
  - `.funnel-stage-copy` { display: grid; min-width: 0; gap: 4px; }
  - `.funnel-stage-copy strong` { overflow: hidden; color: inherit; font-size: 12px; font-weight: 700; line-height: 1.4; text-overflow: ellipsis; white-space: nowrap; }
  - `.funnel-stage-copy small` { color: var(--ink-500); font-size: 10px; line-height: 1.4; }
## .funnel-stage-current  (1x)
  - `.funnel-stage-current` { display: inline-flex; align-items: center; gap: 4px; color: var(--orange-700); font-size: 10px; font-weight: 700; white-space: nowrap; }
## .funnel-stage-actions  (1x)
  - `.funnel-stage-actions` { display: flex; flex: 0 0 auto; gap: 2px; }
  - `.funnel-stage-actions .icon-button` { width: 32px; height: 32px; }
  - `.funnel-stage-actions .icon-button:disabled` { opacity: 0.28; }
  - `.funnel-stage-actions .icon-button` { width: 36px; height: 36px; }
## .icon-up  (1x)
  - `.icon-up` { transform: rotate(180deg); }
## .funnel-stage-create  (1x)
  - `.funnel-stage-create` { margin-top: 16px; padding: 12px; background: rgb(255 255 255 / 70%); border: 1px dashed var(--border-strong); border-radius: 12px; }
## .funnel-guard-panel  (1x)
  - `.funnel-guard-panel` { min-width: 0; padding: 20px; }
  - `.funnel-guard-panel` { padding: 16px; }
## .funnel-guard-heading  (1x)
  - `.funnel-guard-heading` { margin-bottom: 20px; }
  - `.funnel-guard-heading h3` { margin: 0; color: var(--ink-950); font-size: 16px; font-weight: 750; line-height: 1.45; letter-spacing: -0.01em; overflow-wrap: anywhere; text-wrap: balance; }
  - `.funnel-guard-heading h3 span` { color: var(--orange-700); }
  - `.funnel-guard-heading p` { max-width: 62ch; margin: 8px 0 0; color: var(--ink-500); font-size: 12px; line-height: 1.6; overflow-wrap: anywhere; text-wrap: pretty; }
## .funnel-stage-rename  (1x)
  - `.funnel-stage-rename` { display: flex; align-items: flex-end; gap: 8px; padding-bottom: 20px; border-bottom: 1px solid var(--border); }
  - `.funnel-stage-rename .field` { flex: 1; }
  - `.funnel-stage-rename .button` { align-self: flex-end; }
## .funnel-guard-requirements  (1x)
  - `.funnel-guard-requirements h4` { margin: 0; color: var(--ink-950); font-size: 13px; font-weight: 750; line-height: 1.4; }
  - `.funnel-guard-requirements` { margin-top: 20px; }
  - `.funnel-guard-requirements .funnel-config-heading` { margin-bottom: 12px; }
## .funnel-guard-list  (1x)
  - `.funnel-guard-list` { display: grid; gap: 8px; }
## .funnel-guard-item  (1x)
  - `.funnel-guard-item` { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px; background: var(--bg-surface); border: 1px solid var(--border); border-radius: 12px; cursor: pointer; transition: background-color 180ms, border-color 180ms; }
  - `.funnel-guard-item:hover` { border-color: var(--border-strong); }
  - `.funnel-guard-item.selected` { background: var(--orange-50); border-color: var(--orange-500); }
  - `.funnel-guard-item > span` { display: grid; gap: 4px; }
## .funnel-catalog-form  (1x)
  - `.funnel-catalog-form` { margin-top: 20px; padding-top: 20px; border-top: 1px solid var(--border); }
## .funnel-catalog-fields  (1x)
  - `.funnel-catalog-fields` { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px; }
## .funnel-key-input  (1x)
  - `.funnel-key-input` { font-family: "JetBrains Mono", ui-monospace, monospace; font-size: 11px; }
## .funnel-key-preview  (1x)
  - `.funnel-key-preview` { display: block; margin-bottom: 2px; color: var(--ink-700); overflow-wrap: anywhere; }
  - `.funnel-key-preview code` { font-family: "JetBrains Mono", ui-monospace, monospace; font-size: 10px; }
## .funnel-catalog-actions  (1x)
  - `.funnel-catalog-actions` { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; }
  - `.funnel-catalog-actions .button:only-child` { margin-left: auto; }
  - `.funnel-catalog-actions` { flex-direction: column-reverse; }
  - `.funnel-catalog-actions .button` { width: 100%; justify-content: center; margin-left: 0; }