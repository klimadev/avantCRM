# Legacy classes in apps/web/src/components/MessageBubble.tsx
(35 undefined tokens, 44 occurrences)

## .avatar  (4x)
  - `/* Avatar global */ .avatar` { display: grid; flex: 0 0 auto; width: 28px; height: 28px; place-items: center; border-radius: var(--r-md); color: #FFFFFF; background: var(--ink-950); font-size: 11px; font-weight: 700; box-shadow: inset 0 0 0 1px rgba(17, 19, 21, 0.06); }
  - `.rail-user .avatar` { width: 28px; height: 28px; font-size: 11px; }
  - `.shell-user-trigger > span:not(.avatar)` { display: none; }
  - `.team-member-cell .avatar` { width: 30px; height: 30px; font-size: 9px; }
## .inbox-bubble-action  (3x)
  - `.inbox-thread .inbox-message:hover .inbox-bubble-action` { opacity: 1; visibility: visible; pointer-events: auto; }
  - `.inbox-thread .inbox-message:focus-within .inbox-bubble-action` { opacity: 1; visibility: visible; pointer-events: auto; }
  - `.inbox-bubble-action` { /* Estado oculto também no botão (não só no container): sem hover/foco no desktop nada aparece nem é clicável. Revelado pelas regras acima. */ opacity: 0; visibility: hidden; pointer-events: none; display: inline-grid; place-items: center; width: 32px; height: 32px; min-width: 32px; min-height: 32px; padding: 0; border: 1px solid var(--ds-outline-variant); border-radius: var(--ds-radius-full); bac }
  - `.inbox-bubble-action:hover:not(:disabled)` { background: var(--ds-surface-container); color: var(--ds-on-surface); }
## .badge-ai  (3x)
  - `agentes na equipe —    só o que não se resolve com classes existentes (button/input/field/chip). */ .badge-ai` { display: inline-flex; align-items: center; gap: 3px; padding: 1px 6px; border-radius: 999px; font-size: 10px; font-weight: 700; letter-spacing: .02em; background: color-mix(in srgb, var(--night-accent) 18%, transparent); color: var(--night-accent-strong); border: 1px solid color-mix(in srgb, var(--night-accent) 45%, transparent); vertical-align: middle; white-space: nowrap; }
  - `.badge-ai.campaign` { background: var(--bg-subtle); color: var(--ink-500); border-color: var(--night-line-2); }
## .inbox-media-zoom  (2x)
  - `.inbox-media-zoom` { position: absolute; inset-inline-end: 8px; inset-block-end: 8px; width: 44px; height: 44px; border-radius: var(--ds-radius-full); background: rgba(17, 19, 21, 0.72); color: #FFFFFF; display: inline-grid; place-items: center; border: 0; cursor: zoom-in; outline: none; }
  - `.inbox-media-zoom:focus-visible` { outline: 2px solid var(--ds-primary-container); outline-offset: 2px; }
## .inbox-media-missing  (2x)
  (no legacy definition - invent from context)
## .inbox-sticker  (1x)
  - `.inbox-sticker` { width: 168px !important; height: 168px !important; max-width: 168px !important; object-fit: contain; border: 0 !important; background: transparent; }
## .inbox-video  (1x)
  - `.inbox-video` { position: relative; background: var(--ds-surface-low); border-radius: var(--ds-radius-12); overflow: hidden; display: flex; flex-direction: column; align-items: center; gap: 6px; }
  - `.inbox-video video` { width: 100%; max-width: 520px; max-height: 340px; border-radius: var(--ds-radius-12); display: block; }
## .inbox-audio  (1x)
  - `.inbox-audio` { display: flex; flex-direction: column; gap: 6px; min-width: 220px; }
  - `.inbox-audio audio` { width: 100%; height: 40px; min-height: 40px; color-scheme: light; }
## .inbox-audio-label  (1x)
  - `.inbox-audio-label` { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: var(--ink-700); }
## .inbox-document  (1x)
  - `.inbox-document` { display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 10px 12px; background: var(--ds-surface-low); border-radius: var(--ds-radius-12); font-size: 11px; color: var(--ink-700); text-decoration: none; outline: none; }
  - `.inbox-document:focus-visible` { outline: 2px solid var(--ds-primary-container); outline-offset: 2px; }
  - `.inbox-document svg` { flex: 0 0 auto; color: var(--ink-500); }
  - `.inbox-document > div` { min-width: 0; }
## .inbox-message  (1x)
  - `.inbox-message` { display: flex; margin: 0; position: relative; }
  - `.inbox-message.incoming` { justify-content: flex-start; }
  - `.inbox-message.outgoing` { justify-content: flex-end; }
  - `.inbox-message.inbox-message--ai` { justify-content: flex-end; }
## .inbox-message-avatar  (1x)
  - `.inbox-message-avatar` { flex: 0 0 auto; margin-right: 8px; }
  - `.inbox-message.outgoing .inbox-message-avatar` { order: 3; margin-right: 0; margin-left: 8px; }
## .inbox-bubble-actions  (1x)
  - `.inbox-bubble-actions` { display: flex; align-items: center; gap: 2px; /* Hover/focus-only: invisíveis por padrão sem ocupar largura (a linha é irmão da bolha, nunca sobrepõe o texto). Touch mantém o bloco (abaixo). */ opacity: 0; visibility: hidden; pointer-events: none; transition: opacity 140ms var(--ease-out-expo), visibility 140ms var(--ease-out-expo); }
  - `.inbox-thread .inbox-message:hover .inbox-bubble-actions` { opacity: 1; visibility: visible; pointer-events: auto; }
  - `.inbox-thread .inbox-message:focus-within .inbox-bubble-actions` { opacity: 1; visibility: visible; pointer-events: auto; }
  - `/* Touch real tem hover:none E pointer:coarse; desktop com toque secundário tem hover:hover e headless hover:none sem coarse — nenhum casa aqui. */   .inbox-bubble-actions` { opacity: 1; visibility: visible; pointer-events: auto; }
## .inbox-message-bubble-wrap  (1x)
  - `.inbox-message-bubble-wrap` { flex: 0 1 auto; min-width: 0; max-width: min(72%, 640px); position: relative; }
## .inbox-bubble  (1x)
  - `.inbox-bubble` { max-width: 100%; padding: 10px 14px; border-radius: var(--ds-radius-12); font-size: 14px; line-height: 1.5; overflow-wrap: anywhere; white-space: pre-wrap; display: flow-root; position: relative; }
  - `.inbox-bubble.incoming` { background: var(--bubble-incoming-bg); color: var(--bubble-incoming-text); border: 1px solid var(--ds-outline-variant); border-bottom-left-radius: 6px; }
  - `.inbox-bubble.outgoing` { background: var(--bubble-out-bg); color: var(--bubble-out-text); border: 1px solid var(--wa-out-border, #C9E7BA); border-bottom-right-radius: 6px; }
  - `.inbox-bubble.ai` { background: var(--ds-surface-high); color: var(--ds-on-surface); border: 1px solid rgba(250, 84, 28, 0.45); border-bottom-right-radius: 6px; }
## .inbox-edit-box  (1x)
  - `.inbox-edit-box` { display: grid; gap: 8px; min-width: min(320px, 72vw); }
## .inbox-edit-input  (1x)
  - `.inbox-edit-input` { width: 100%; min-height: 44px; padding: 8px 10px; border: 1px solid var(--border-strong); border-radius: var(--ds-radius-8); background: var(--ds-surface-lowest); color: var(--ds-on-surface); font: inherit; font-size: 13.5px; line-height: 1.45; resize: vertical; outline: none; }
  - `.inbox-edit-input:focus-visible` { outline: 2px solid var(--ds-primary-container); outline-offset: 2px; }
## .inbox-edit-buttons  (1x)
  - `.inbox-edit-buttons` { display: flex; justify-content: flex-end; gap: 8px; }
## .inbox-media  (1x)
  - `.inbox-media` { margin-top: 8px; border-radius: var(--ds-radius-12); overflow: hidden; background: transparent; }
  - `.inbox-media img` { display: block; width: 100%; max-width: min(520px, 100%); height: auto; max-height: 340px; object-fit: contain; border: 1px solid var(--ds-outline-variant); border-radius: var(--ds-radius-12); }
  - `.inbox-media video` { display: block; width: 100%; max-width: min(520px, 100%); height: auto; max-height: 340px; object-fit: contain; border: 1px solid var(--ds-outline-variant); border-radius: var(--ds-radius-12); }
## .inbox-media-missing-hint  (1x)
  (no legacy definition - invent from context)
## .inbox-message-text  (1x)
  - `.inbox-message-text` { display: inline; margin: 0; }
## .bubble-ai-mark  (1x)
  - `.bubble-ai-mark` { display: inline-flex; align-items: center; color: var(--ds-primary-container); margin-right: 5px; vertical-align: middle; }
## .campaign  (1x)
  - `.badge-ai.campaign` { background: var(--bg-subtle); color: var(--ink-500); border-color: var(--night-line-2); }
## .bubble-origin-badge  (1x)
  - `.bubble-origin-badge` { margin-right: 6px; }
  - `.bubble-origin-badge` { display: inline-flex; align-items: center; gap: 5px; font-size: 10px; font-weight: 700; color: var(--ds-primary); margin-bottom: 4px; }
  - `.bubble-origin-badge .Icon` { color: var(--ds-primary); }
## .inbox-edited-mark  (1x)
  - `.inbox-edited-mark` { color: var(--bubble-meta); font-size: 11px; }
## .inbox-message-meta  (1x)
  - `.inbox-message-meta` { display: inline-flex; align-items: center; gap: 4px; font-size: 11px; color: var(--ds-on-surface-variant); font-family: var(--ds-font-mono); font-variant-numeric: tabular-nums; margin-left: 8px; }
## .inbox-message-time  (1x)
  - `.inbox-message-time` { font-size: 11px; font-weight: 500; color: var(--ds-on-surface-variant); white-space: nowrap; font-variant-numeric: tabular-nums; }
  - `.inbox-bubble.outgoing .inbox-message-time` { color: var(--bubble-out-meta); margin-left: 6px; }
  - `.inbox-bubble.incoming .inbox-message-time` { color: var(--ink-700); margin-right: 6px; }
## .inbox-message-status  (1x)
  - `.inbox-message-status` { display: flex; align-items: center; gap: 4px; font-size: 11px; margin-left: 6px; }
  - `.inbox-message-status .status-pending` { color: var(--ink-500); animation: inbox-pulse 1s ease-in-out infinite; }
  - `.inbox-message-status .status-sent` { color: var(--ink-700); }
  - `.inbox-message-status .status-delivered` { color: var(--ink-700); }
## .status-pending  (1x)
  - `.inbox-message-status .status-pending` { color: var(--ink-500); animation: inbox-pulse 1s ease-in-out infinite; }
  - `.inbox-bubble.incoming .inbox-message-status .status-pending` { color: var(--bubble-meta); }
  - `.inbox-message-status .status-pending` { animation: none !important; }
## .status-sent  (1x)
  - `.inbox-message-status .status-sent` { color: var(--ink-700); }
  - `.inbox-bubble.incoming .inbox-message-status .status-sent` { color: var(--bubble-meta); }
## .status-delivered  (1x)
  - `.inbox-message-status .status-delivered` { color: var(--ink-700); }
  - `.inbox-bubble.incoming .inbox-message-status .status-delivered` { color: var(--bubble-meta); }
## .status-read  (1x)
  - `.inbox-message-status .status-read` { color: var(--bubble-read); }
  - `.inbox-bubble.incoming .inbox-message-status .status-read` { color: var(--bubble-meta); }
## .inbox-message-status-failed  (1x)
  (no legacy definition - invent from context)
## .status-failed  (1x)
  (no legacy definition - invent from context)
## .inbox-retry  (1x)
  - `.inbox-retry` { padding: 10px 12px; min-height: 44px; display: inline-flex; align-items: center; color: var(--ds-primary); background: none; border: 0; font-size: 12px; font-weight: 700; text-decoration: underline; cursor: pointer; outline: none; }
  - `.inbox-retry:focus-visible` { outline: 2px solid var(--ds-primary-container); outline-offset: 2px; }
  - `.inbox-retry:disabled` { opacity: 0.55; cursor: not-allowed; }