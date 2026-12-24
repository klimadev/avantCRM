# MISSION
Finish the shadcn/Tailwind migration in /var/www/avantCRM/apps/web. The legacy CSS files are GONE (do not restore them, do not create new CSS files, do not edit src/styles/globals.css). Every `className` token you touch must become a real Tailwind v4 utility (or disappear).

# WHY
A codebase scan found ~837 custom class names used in TSX that no longer resolve to any CSS. Pages render unstyled. Your job: rewrite those className strings in the files assigned to you.

# HOW
1. Read `/var/www/avantCRM/.migration/<file with / replaced by __>.md` for each file you own. It lists every undefined token in that file, plus the ORIGINAL legacy CSS rule bodies (from git) so you know exactly what the style did.
2. Open the TSX file, rewrite each className. Work file by file, top to bottom. Keep JSX structure, handlers, aria-*, keys, conditional logic and Portuguese copy IDENTICAL unless a class change requires a small element swap.
3. Prefer existing primitives in `apps/web/src/components/ui/` (button.tsx, input.tsx, textarea.tsx, select.tsx, label.tsx, badge.tsx, card.tsx, dialog.tsx, sheet.tsx, tabs.tsx, tooltip.tsx, checkbox.tsx, table.tsx, progress.tsx, avatar.tsx, separator.tsx, scroll-area.tsx, dropdown-menu.tsx). Where a native `<button className="btn">` appears, either swap to `<Button variant=... size=...>` or apply the utility set below. Do not build new primitives.
4. Dynamic class names in template literals (`${active ? 'is-active' : ''}`, `status-${s}`, `` `badge ${tone}` ``) MUST also be resolved: convert to conditional Tailwind strings, e.g. `${active ? 'bg-accent text-accent-foreground' : 'hover:bg-hover'}` or a small map object. No undefined class names may remain in any code path.
5. Keep accessible states working: focus-visible rings, disabled styles, aria-invalid styling where the original existed.

# DESIGN TOKENS NOW DEFINED (globals.css @theme) — use these names, they exist
Colors (bg-/text-/border-/ring- prefixes work): primary (#FA541C) primary-foreground orange-50/100/200/300/400/500/600/700/800
background (#FDFCFB) foreground (#111315) sidebar (#F7F4F0) card card-foreground popover popover-foreground
subtle (#F2EFEA) hover (#ECE7E0) input (#FAF9F7) secondary secondary-foreground muted muted-foreground accent (#FFEEE4) accent-foreground (#B83309)
border (#EAE3DA) border-strong (#D7CEC2) hairline (#EFEAE2)
ink-950 #111315 ink-900 #1D2024 ink-800 #23282E ink-700 #374151 ink-600 #4B5563 ink-500 #6B7280 ink-400 #9CA3AF ink-300 #D1D5DB
success success-bg success-border warning warning-bg warning-border danger danger-bg danger-border info info-bg info-border destructive ring
Radius: rounded-sm (6px) rounded-md (8px) rounded-lg (10px) rounded-xl (12px) rounded-2xl (16px) rounded-full
Shadow: shadow-xs shadow-sm shadow-md shadow-lg shadow-xl
Font: font-sans is Plus Jakarta Sans, font-mono is JetBrains Mono. Utility `tabular` = tabular-nums (defined via @utility).
Animations are available (tw-animate-css installed): animate-in animate-out fade-in-0 fade-out-0 zoom-in-95 zoom-out-95 slide-in-from-* data-[state=open]:* etc. `animate-shimmer` and `animate-spin` exist.
Note: `border` defaults to --color-border globally.

# CANONICAL UTILITY RECIPES (legacy -> Tailwind)
- .btn: inline-flex items-center justify-center gap-[7px] h-[34px] px-[14px] rounded-md border border-transparent text-[13px] font-semibold transition-colors disabled:opacity-50 disabled:pointer-events-none active:scale-[0.98]
- .btn-primary: bg-ink-950 text-white hover:bg-[#262A30]
- .btn-secondary: bg-card text-ink-950 border-border-strong hover:bg-subtle
- .btn-ghost / .btn-quiet: bg-transparent text-ink-700 hover:bg-hover
- .btn-danger: bg-danger text-white hover:bg-[#9B1F19]
- .btn-sm: h-7 px-2.5 text-[11px] gap-1.5   (responsive variant min-h-9)
- .field: grid gap-[5px] text-ink-700 text-[11px] font-semibold
- .field-label: text-ink-950 text-xs font-semibold
- .field-hint: text-ink-500 text-[11px] font-normal leading-[1.45]
- .field-row / .field-half: grid grid-cols-1 sm:grid-cols-2 gap-3
- .form-error, .inline-error: flex items-start gap-[7px] px-2.5 py-2 rounded-md border border-orange-200 bg-orange-100 text-orange-700 text-[12.5px]
- .form-success: flex items-start gap-2 px-2.5 py-2 rounded-md border border-success-border bg-success-bg text-success text-[12.5px]
- .plain-note: text-ink-500 text-[13px]
- .state-panel: grid justify-items-center gap-[9px] px-5 py-7 text-center text-ink-500
- .panel / .platform-card / .team-card / .empty-state: rounded-xl border border-border bg-card shadow-xs p-4 (panel); p-5 rounded-2xl for platform-card
- .panel-header / .section-heading: flex items-start justify-between gap-2.5
- .kv (.k/.v): flex justify-between gap-4 py-1 text-[13px]; .k -> text-ink-500 text-[11px]
- .tabular / .mono: tabular / font-mono tabular
- .spinner / .button-spinner: size-3 rounded-full border-2 border-current border-r-transparent animate-spin
- .shimmer: animate-pulse rounded-md bg-subtle
- .choice-card: relative flex items-start gap-2.5 rounded-lg border border-border bg-card px-3.5 py-3 min-h-11 cursor-pointer transition-colors hover:border-border-strong hover:bg-background
- .choice-grid: grid gap-2; .choice-grid.cols-2 -> grid-cols-2
- .section-empty: rounded-md bg-sidebar p-3 text-ink-500 text-[10px] leading-normal
- .icon-btn / .icon-button: inline-grid size-[30px] place-items-center rounded-md text-ink-600 hover:bg-hover
- .state-icon: grid size-[38px] place-items-center rounded-lg bg-orange-100 text-orange-600
These are starting points: read the actual legacy body in the brief and match it.

# MECHANICS
- Use the `edit` tool with literal find/replace hunks; batch several hunks per file per call. Read only the lines you need (`read` with ranges).
- Do not reformat untouched code. Do not rename identifiers. Do not add comments explaining the migration.
- Do not run `pnpm build` or `vite build`. You MAY run `npx tsc --noEmit -p /var/www/avantCRM/apps/web/tsconfig.json` at the end (tsconfig may need `-p tsconfig.app.json`; check which one includes src). Pre-existing unrelated errors elsewhere are fine; your files must be clean.
- ExactOptionalPropertyTypes is on: never pass `undefined` explicitly to optional props; type optional props as `T | undefined`.

# ACCEPTANCE
- `grep -nE '(field|btn|btn-sm|panel|field-hint|field-label|form-error|inline-error|plain-note|state-panel|choice-card|choice-body|section-empty|kv|tabular|shimmer|button-spinner|platform-card|team-card)'` on your files returns nothing inside className strings.
- tsc clean for your files.
- Report: files changed + a count of className tokens replaced + any token you could not resolve and why.