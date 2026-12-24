# Legacy classes in apps/web/src/App.tsx
(4 undefined tokens, 18 occurrences)

## .shimmer  (9x)
  - `.shimmer` { position: relative; overflow: hidden; background: var(--bg-subtle); }
  - `.shimmer::after` { position: absolute; inset: 0; background: var(--bg-hover); content: ""; opacity: 0; animation: shimmer 1.25s ease-in-out infinite; }
  - `/* Esqueleto de carregamento (reusa .skeleton-layout e .shimmer globais). */ .conexoes-skeleton` { width: 100%; max-width: 360px; }
## .form-success  (4x)
  - `.form-success` { display: flex; align-items: flex-start; gap: 7px; padding: 8px 10px; color: var(--success-fg); background: var(--success-bg); border: 1px solid var(--success-border); border-radius: 8px; font-size: 11px; animation: successIn var(--motion-base) var(--ease-out-expo); }
  - `.form-success` { display: flex; align-items: flex-start; gap: 8px; padding: 12px; color: var(--success); background: var(--success-100); border: 1px solid var(--success-300); border-radius: 10px; font-size: 12px; line-height: 1.5; overflow-wrap: anywhere; }
## .auth-loading  (3x)
  - `/* States */ .auth-loading` { display: grid; min-height: 100dvh; place-content: center; justify-items: center; gap: 12px; color: var(--ink-500); background: var(--bg-surface); font-size: 11px; }
## .loading-line  (2x)
  - `.loading-line` { width: 160px; height: 4px; overflow: hidden; background: var(--bg-subtle); border-radius: 999px; }
  - `.onboarding-loading .loading-line` { margin-top: 6px; }