# Legacy classes in apps/web/src/components/team/MembersPanel.tsx
(19 undefined tokens, 34 occurrences)

## .team-card  (7x)
  - `/* Linhas achatadas dentro do .team-card: hairline entre agentes` { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 14px; border-top: 1px solid var(--night-line); background: var(--bg-surface); }
  - `.team-card` { min-width: 0; max-width: 100%; background: var(--bg-surface); border: 1px solid var(--border); border-radius: 12px; }
## .team-card-header  (5x)
  - `.team-card-header` { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 13px 14px; border-bottom: 1px solid var(--border); }
  - `.team-card-header > div` { min-width: 0; overflow-wrap: anywhere; }
  - `.team-card-header h2` { color: var(--ink-950); font-size: 12px; font-weight: 750; letter-spacing: -0.01em; }
  - `.team-card-header p` { margin-top: 3px; color: var(--ink-500); font-size: 11px; line-height: 1.5; }
## .avatar  (4x)
  - `/* Avatar global */ .avatar` { display: grid; flex: 0 0 auto; width: 28px; height: 28px; place-items: center; border-radius: var(--r-md); color: #FFFFFF; background: var(--ink-950); font-size: 11px; font-weight: 700; box-shadow: inset 0 0 0 1px rgba(17, 19, 21, 0.06); }
  - `.rail-user .avatar` { width: 28px; height: 28px; font-size: 11px; }
  - `.shell-user-trigger > span:not(.avatar)` { display: none; }
  - `.team-member-cell .avatar` { width: 30px; height: 30px; font-size: 9px; }
## .badge-ai  (3x)
  - `agentes na equipe —    só o que não se resolve com classes existentes (button/input/field/chip). */ .badge-ai` { display: inline-flex; align-items: center; gap: 3px; padding: 1px 6px; border-radius: 999px; font-size: 10px; font-weight: 700; letter-spacing: .02em; background: color-mix(in srgb, var(--night-accent) 18%, transparent); color: var(--night-accent-strong); border: 1px solid color-mix(in srgb, var(--night-accent) 45%, transparent); vertical-align: middle; white-space: nowrap; }
  - `.badge-ai.campaign` { background: var(--bg-subtle); color: var(--ink-500); border-color: var(--night-line-2); }
## .team-member-cell  (1x)
  - `.team-member-cell` { display: flex; align-items: center; gap: 8px; min-width: 170px; }
  - `.team-member-cell .avatar` { width: 30px; height: 30px; font-size: 9px; }
  - `.team-member-cell > div` { display: grid; gap: 2px; min-width: 0; }
  - `.team-member-cell strong` { overflow: hidden; color: var(--ink-950); font-size: 10px; font-weight: 700; text-overflow: ellipsis; white-space: nowrap; }
## .team-role-cell  (1x)
  - `.team-role-cell` { display: grid; gap: 2px; min-width: 0; }
  - `.team-role-cell strong` { overflow: hidden; color: var(--ink-950); font-size: 10px; font-weight: 700; text-overflow: ellipsis; white-space: nowrap; }
  - `.team-role-cell span` { color: var(--ink-500); font-size: 11px; }
  - `.team-role-cell` { min-width: 105px; }
## .team-member-status  (1x)
  - `.team-member-status` { display: inline-flex; align-items: center; gap: 5px; padding: 4px 7px; border-radius: 999px; font-size: 8px; font-weight: 700; white-space: nowrap; }
  - `.team-member-status i` { width: 5px; height: 5px; background: currentColor; border-radius: 50%; }
  - `.team-member-status` { color: var(--info); background: var(--warning-100); }
  - `.team-member-status[data-status="Online"]` { color: var(--success); background: var(--success-100); }
## .team-overview  (1x)
  - `.team-overview` { display: grid; gap: 12px; min-width: 0; }
## .team-members-card  (1x)
  - `.team-members-card` { overflow: hidden; }
## .team-count-badge  (1x)
  - `.team-count-badge` { flex: 0 0 auto; max-width: 100%; padding: 4px 7px; color: var(--ink-700); background: var(--bg-subtle); border-radius: 999px; font-size: 9px; font-weight: 700; }
## .team-load-card  (1x)
  - `.team-load-card` { overflow: hidden; }
## .team-load-legend  (1x)
  - `.team-load-legend` { display: flex; align-items: center; gap: 4px; color: var(--ink-400); font-size: 8px; }
  - `.team-load-legend i` { width: 12px; height: 8px; border-radius: 2px; }
  - `.team-load-legend i[data-level="1"]` { background: var(--orange-100); border-color: var(--orange-100); }
  - `.team-load-legend i[data-level="2"]` { background: var(--orange-200); border-color: var(--orange-200); }
## .team-load-empty  (1x)
  - `.team-load-empty` { padding: 24px 14px; color: var(--ink-500); font-size: 10px; text-align: center; }
## .team-load-scroll  (1x)
  - `.team-load-scroll` { overflow-x: auto; padding: 14px; }
## .team-load-grid  (1x)
  - `.team-load-grid` { display: grid; gap: 6px; min-width: 510px; }
## .team-load-weekday  (1x)
  - `.team-load-weekday` { color: var(--ink-400); font-size: 8px; font-weight: 700; text-align: center; text-transform: uppercase; }
## .team-load-row  (1x)
  - `.team-load-row` { display: grid; align-items: center; gap: 6px; }
## .team-load-slot  (1x)
  - `.team-load-slot` { color: var(--ink-500); font-size: 9px; font-variant-numeric: tabular-nums; }
## .team-load-cell  (1x)
  - `.team-load-cell` { display: block; height: 30px; background: var(--bg-subtle); border: 1px solid var(--bg-subtle); border-radius: 7px; }
  - `.team-load-cell[data-level="1"]` { background: var(--orange-100); border-color: var(--orange-100); }
  - `.team-load-cell[data-level="2"]` { background: var(--orange-200); border-color: var(--orange-200); }
  - `.team-load-cell[data-level="3"]` { background: var(--orange-200); border-color: var(--orange-200); }