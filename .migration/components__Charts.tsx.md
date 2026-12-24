# Legacy classes in apps/web/src/components/Charts.tsx
(24 undefined tokens, 26 occurrences)

## .month-label  (2x)
  - `.month-label` { fill: var(--ink-500); font-size: 15px; }
  - `.month-label.active` { fill: var(--ink-900); font-weight: 700; }
## .heatmap-grid  (2x)
  - `.heatmap-grid` { display: grid; grid-template-columns: 64px repeat(12, minmax(0, 1fr)); gap: 3px; align-items: center; }
## .gauge-wrap  (1x)
  - `.gauge-wrap` { position: relative; display: grid; flex: 1; place-items: center; min-height: 118px; }
## .gauge  (1x)
  - `.gauge` { width: 100%; max-width: 168px; height: auto; }
## .gauge-arc  (1x)
  - `.gauge-arc` { transition: stroke-dashoffset 700ms var(--ease-out-expo); }
## .gauge-ticks  (1x)
  (no legacy definition - invent from context)
## .gauge-value  (1x)
  - `.gauge-value` { position: absolute; top: 52%; left: 50%; display: grid; justify-items: center; transform: translate(-50%, -50%); }
  - `.gauge-value strong` { font-size: 24px; font-weight: 800; letter-spacing: -0.04em; }
  - `.gauge-value span` { color: var(--ink-500); font-size: 10px; }
  - `.gauge-value strong` { font-size: 22px; }
## .monthly-chart-wrap  (1x)
  - `.monthly-chart-wrap` { position: relative; flex: 1; min-width: 0; min-height: 180px; }
## .chart-selection  (1x)
  - `.chart-selection` { position: absolute; top: 0; right: 4%; z-index: 2; display: flex; max-width: calc(100% - 16px); gap: 12px; padding: 8px 10px; color: var(--ink-950); background: var(--bg-surface); border: 1px solid var(--border-strong); border-radius: 6px; font-size: 10px; box-shadow: var(--shadow-pop); pointer-events: none; transform-origin: top right; transition: opacity 160ms var(--ease-out-expo), transform 160 }
  - `.chart-selection > div` { display: grid; }
  - `.chart-selection strong` { font-size: 11px; }
  - `.chart-selection` { right: 4%; gap: 8px; padding: 6px 8px; font-size: 9px; }
## .monthly-chart-scroll  (1x)
  - `.monthly-chart-scroll` { overflow-x: auto; overflow-y: hidden; scrollbar-width: thin; }
## .monthly-chart  (1x)
  - `.monthly-chart` { display: block; width: 100%; min-width: 520px; height: auto; aspect-ratio: 780 / 252; overflow: visible; }
## .axis-value  (1x)
  - `.axis-value` { fill: var(--ink-500); font-size: 12px; font-family: var(--font-mono); }
## .chart-bar  (1x)
  - `.chart-bar` { cursor: pointer; }
  - `.chart-bar:hover .bar-shape` { filter: brightness(0.97); }
  - `.chart-bar.active .bar-shape` { filter: drop-shadow(0 4px 8px rgba(250, 84, 28, 0.28)); }
## .bar-shape  (1x)
  - `.chart-bar:hover .bar-shape` { filter: brightness(0.97); }
  - `.chart-bar.active .bar-shape` { filter: drop-shadow(0 4px 8px rgba(250, 84, 28, 0.28)); }
## .heatmap  (1x)
  - `.heatmap` { display: grid; flex: 1; align-content: space-between; gap: 6px; }
## .heatmap-months  (1x)
  - `.heatmap-months span` { color: var(--ink-500); font-size: 9px; text-align: center; }
  - `.heatmap-months > span:first-child` { display: none; }
  - `.heatmap-months > span:not(:first-child):empty` { display: none; }
  - `.heatmap-months > span:not(:empty)` { grid-column: span 2; }
## .heatmap-legend  (1x)
  - `.heatmap-legend` { display: flex; align-items: center; gap: 4px; color: var(--ink-500); font-size: 9px; }
  - `.heatmap-legend i` { width: 24px; height: 5px; background: var(--bg-subtle); border: 1px solid var(--border); border-radius: 2px; }
  - `.heatmap-legend i[data-level="1"]` { background: var(--orange-200); border-color: var(--orange-200); }
  - `.heatmap-legend i[data-level="2"]` { background: var(--orange-200); border-color: var(--orange-200); }
## .heatmap-row  (1x)
  - `.heatmap-row > strong` { color: var(--ink-700); font-size: 10px; font-weight: 600; }
  - `.heatmap-row > span` { color: var(--ink-500); font-size: 9px; }
## .heat-cell  (1x)
  - `.heat-cell` { height: 16px; background: var(--bg-subtle); border: 1px solid var(--border); border-radius: 2px; }
  - `.heat-cell[data-level="1"]` { background: var(--orange-200); border-color: var(--orange-200); }
  - `.heat-cell[data-level="2"]` { background: var(--orange-200); border-color: var(--orange-200); }
  - `.heat-cell[data-level="3"]` { background: var(--orange-500); border-color: var(--orange-500); }
## .channels-layout  (1x)
  - `.channels-layout` { display: flex; align-items: center; gap: 16px; }
## .donut-wrap  (1x)
  - `.donut-wrap` { position: relative; flex: 0 0 96px; }
## .donut  (1x)
  - `.donut` { width: 96px; height: 96px; transform: rotate(-90deg); }
## .donut-center  (1x)
  - `.donut-center` { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; }
  - `.donut-center strong` { font-size: 16px; font-weight: 800; }
  - `.donut-center span` { color: var(--ink-500); font-size: 9px; }
## .channel-list  (1x)
  - `.channel-list` { display: grid; min-width: 0; flex: 1; gap: 7px; margin: 0; padding: 0; list-style: none; }
  - `.channel-list li` { display: grid; grid-template-columns: 8px minmax(0, 1fr) auto; align-items: center; gap: 7px; color: var(--ink-700); font-size: 10px; }
  - `.channel-list i` { width: 7px; height: 7px; background: var(--orange-500); border-radius: 2px; }
  - `.channel-list li:nth-child(2) i` { background: var(--orange-200); }