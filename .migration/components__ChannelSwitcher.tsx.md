# Legacy classes in apps/web/src/components/ChannelSwitcher.tsx
(6 undefined tokens, 9 occurrences)

## .inbox-chip  (2x)
  - `.inbox-chip` { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; padding: 4px 10px; border-radius: var(--ds-radius-full); border: 1px solid var(--ds-outline-variant); background: var(--ds-surface-container); color: var(--ds-on-surface-variant); font-family: var(--ds-font-body); font-size: 12px; font-weight: 600; cursor: pointer; outline: none; transition: background var(--ds-motion-state), bo }
  - `.inbox-chip:hover` { color: var(--ds-on-surface); border-color: var(--ds-outline); }
  - `.inbox-chip:focus-visible` { outline: 2px solid var(--ds-primary-container); outline-offset: 2px; }
  - `.inbox-chip.is-active` { background: var(--ds-primary-container); color: var(--ds-on-primary-container); border-color: var(--ds-primary-container); }
## .inbox-badge  (2x)
  - `.inbox-badge` { display: inline-flex; align-items: center; justify-content: center; min-width: 18px; height: 18px; padding: 0 5px; border-radius: var(--ds-radius-full); background: var(--ds-primary-container); color: var(--ds-on-primary-container); font-family: var(--ds-font-mono); font-size: 10px; font-weight: 800; font-variant-numeric: tabular-nums; flex: 0 0 auto; }
  - `.inbox-chip.is-active .inbox-badge` { background: var(--ds-on-primary-container); color: var(--ds-primary-container); }
## .inbox-chip-dot  (2x)
  - `.inbox-chip-dot` { width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0; }
## .inbox-channel-switcher  (1x)
  - `/* ChannelSwitcher compacto dentro do header da lista (nome·telefone + badge    de não lidas na mesma pílula; sem utilities Tailwind — a view não as usa). */ .inbox-channel-switcher` { display: flex; flex-wrap: wrap; gap: 6px; flex: 0 0 auto; }
## .inbox-chip-all  (1x)
  (no legacy definition - invent from context)
## .inbox-chip-label  (1x)
  - `.inbox-chip-label` { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }