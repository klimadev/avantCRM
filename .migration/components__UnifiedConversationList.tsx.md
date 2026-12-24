# Legacy classes in apps/web/src/components/UnifiedConversationList.tsx
(22 undefined tokens, 57 occurrences)

## .button-spinner  (16x)
  - `.button-spinner` { width: 12px; height: 12px; border: 2px solid currentColor; border-right-color: transparent; border-radius: 50%; animation: spin 700ms linear infinite; }
  - `.button-spinner.dark` { border-color: var(--ink-950); border-right-color: transparent; }
  - `.checklist-item .button-spinner` { margin-left: auto; }
  - `.gantt-bar.is-running .button-spinner.dark` { border-color: var(--bg-surface); border-right-color: transparent; }
## .state-panel  (8x)
  - `.state-panel` { display: grid; justify-items: center; gap: 9px; padding: 28px 20px; color: var(--ink-500); text-align: center; }
  - `.state-panel h2` { color: var(--ink-950); font-size: 15px; font-weight: 800; letter-spacing: -0.01em; text-wrap: balance; }
  - `.state-panel p` { max-width: 52ch; font-size: 11px; line-height: 1.55; text-wrap: pretty; }
  - `/* ===== Estados vazios ===== */ .state-panel` { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; color: var(--ds-on-surface-variant); font-size: 12px; text-align: center; }
## .state-icon  (6x)
  - `.state-icon` { display: grid; width: 38px; height: 38px; place-items: center; color: var(--orange-600); background: var(--orange-100); border-radius: 10px; }
## .inbox-empty  (5x)
  - `.inbox-empty` { border: 1px solid var(--ds-outline-variant); border-radius: var(--ds-radius-16); background: var(--ds-surface-low); padding: 32px 24px; max-width: 420px; }
  - `.inbox-empty strong` { color: var(--ds-on-surface); font-size: 14px; font-weight: 800; }
## .empty-state  (5x)
  - `.empty-state` { background: var(--bg-surface); border: 1px solid var(--border-strong); border-radius: var(--radius-panel); box-shadow: var(--shadow-rest); }
## .inbox-chat-ai-dot-only  (1x)
  - `/* Ponto de estado minimalista sobre o avatar (texto fica em aria-label/title). */ .inbox-chat-ai-dot-only` { position: absolute; right: -2px; bottom: -2px; width: 8px; height: 8px; border-radius: 50%; background: var(--ds-on-surface-variant); box-shadow: 0 0 0 2px var(--ds-surface); display: block; }
  - `.inbox-chat-ai-dot-only.is-processing` { background: var(--ds-primary-container); animation: inbox-ai-pulse 1.1s ease-out infinite; }
  - `.inbox-chat-ai-dot-only.is-handoff` { background: var(--warning-dot, #C26707); }
  - `.inbox-chat-ai-dot-only.is-processing` { animation: none !important; }
## .inbox-chat  (1x)
  - `.inbox-chat` { display: flex; align-items: center; gap: 10px; min-height: 64px; padding: 8px 12px; border-radius: var(--ds-radius-12); cursor: pointer; border: 1px solid transparent; text-align: left; width: 100%; transition: background var(--ds-motion-state); outline: none; }
  - `.inbox-chat:focus-visible` { outline: 2px solid var(--ds-primary-container); outline-offset: -2px; background: var(--ds-surface-high); }
  - `.inbox-chat.active` { background: var(--ds-surface-high); border-color: var(--ds-primary-container); }
## .inbox-chat-avatar  (1x)
  - `.inbox-chat-avatar` { flex: 0 0 auto; position: relative; }
## .inbox-chat-conn-dot  (1x)
  - `.inbox-chat-conn-dot` { position: absolute; bottom: -1px; right: -1px; width: 14px; height: 14px; border-radius: 50%; display: grid; place-items: center; box-shadow: 0 0 0 2px var(--ds-surface); }
  - `.inbox-chat-conn-dot svg` { width: 8px; height: 8px; fill: white; }
## .inbox-chat-body  (1x)
  - `.inbox-chat-body` { min-width: 0; flex: 1; display: grid; gap: 2px; }
## .inbox-chat-name  (1x)
  - `.inbox-chat-name` { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; font-weight: 700; color: var(--ds-on-surface); font-family: var(--ds-font-body); }
## .inbox-chat-meta  (1x)
  - `.inbox-chat-meta` { display: flex; align-items: center; gap: 6px; min-width: 0; }
## .inbox-chat-phone  (1x)
  - `.inbox-chat-phone` { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: var(--ds-font-mono); font-size: 11px; color: var(--ds-on-surface-variant); font-variant-numeric: tabular-nums; }
## .inbox-chat-preview  (1x)
  - `.inbox-chat-preview` { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; color: var(--ds-on-surface-variant); min-width: 0; flex: 1; }
  - `.inbox-chat-preview.outgoing` { color: var(--ds-primary); }
## .inbox-chat-time  (1x)
  - `.inbox-chat-time` { flex: 0 0 auto; font-size: 11px; color: var(--ds-on-surface-variant); white-space: nowrap; flex-shrink: 0; font-family: var(--ds-font-mono); font-variant-numeric: tabular-nums; }
## .inbox-chat-unread  (1x)
  - `.inbox-chat-unread` { display: flex; align-items: center; justify-content: center; min-width: 20px; height: 20px; padding: 0 5px; border-radius: var(--ds-radius-full); background: var(--ds-primary-container); color: var(--ds-on-primary-container); font-family: var(--ds-font-mono); font-size: 10px; font-weight: 800; flex-shrink: 0; }
## .inbox-chat-favbtn  (1x)
  - `.inbox-chat-favbtn` { flex: 0 0 auto; display: inline-grid; place-items: center; width: 36px; height: 36px; border-radius: var(--ds-radius-full); color: var(--ink-500); cursor: pointer; outline: none; }
  - `.inbox-chat-favbtn.is-on` { color: var(--ds-primary-container); }
## .inbox-chats-panel  (1x)
  - `.inbox-chats-panel` { flex: 1; min-height: 0; display: flex; flex-direction: column; overflow: hidden; }
## .inbox-chats  (1x)
  - `.inbox-chats` { flex: 1; overflow-y: auto; overflow-x: hidden; display: flex; flex-direction: column; }
## .inbox-chats-virtual  (1x)
  (no legacy definition - invent from context)
## .inbox-scroll-sentinel  (1x)
  - `.inbox-scroll-sentinel` { height: 1px; flex: 0 0 1px; pointer-events: none; }
## .inbox-load-more  (1x)
  - `.inbox-load-more` { flex: 0 0 auto; text-align: center; padding: 10px 12px; color: var(--ds-on-surface-variant); font-size: 11.5px; font-weight: 600; }