import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../Icon';
import { buildMonthGrid, formatDateShort, WEEKDAY_HEADERS } from './data/financeFormat';
import { TODAY_ISO } from './data/financeData';
import type { DateRange } from './hooks/useFinanceWorkspace';

const PRESETS: { id: string; label: string; range: () => Omit<DateRange, 'preset'>; hint?: string }[] = [
  { id: 'today', label: 'Hoje · 31 Dez', range: () => ({ start: TODAY_ISO, end: TODAY_ISO, label: 'Hoje · 31 Dez' }) },
  { id: 'last7', label: 'Últimos 7 dias', range: () => ({ start: '2026-12-25', end: TODAY_ISO, label: 'Últimos 7 dias' }) },
  { id: 'thisMonth', label: 'Dezembro 2026', range: () => ({ start: '2026-12-01', end: '2026-12-31', label: 'Dezembro 2026' }) },
  { id: 'q4', label: '4º Trimestre', range: () => ({ start: '2026-10-01', end: '2026-12-31', label: '4º Trimestre 2026' }) },
  { id: 'year2026', label: '2026', range: () => ({ start: '2026-01-01', end: '2026-12-31', label: 'Ano 2026' }) },
  { id: 'all', label: 'Tudo', range: () => ({ start: null, end: null, label: 'Todo o período' }) },
];

interface CalendarDraft {
  start: string | null;
  end: string | null;
}

export function FinanceCalendar({ value, onChange }: { value: DateRange; onChange: (range: DateRange) => void }) {
  const [open, setOpen] = useState(false);
  const [anchorMonth, setAnchorMonth] = useState(() => ({ year: 2026, month: 11 }));
  const [draft, setDraft] = useState<CalendarDraft>({ start: value.start, end: value.end });
  const containerRef = useRef<HTMLDivElement | null>(null);

  const months = useMemo(
    () => [buildMonthGrid(anchorMonth.year, anchorMonth.month), buildMonthGrid(anchorMonth.month === 11 ? anchorMonth.year + 1 : anchorMonth.year, (anchorMonth.month + 1) % 12)],
    [anchorMonth],
  );

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const shiftMonths = (delta: number) => {
    setAnchorMonth((prev) => {
      const index = prev.year * 12 + prev.month + delta;
      return { year: Math.floor(index / 12), month: ((index % 12) + 12) % 12 };
    });
  };

  const commit = (next: CalendarDraft) => {
    const start = next.start && next.end ? (next.start <= next.end ? next.start : next.end) : (next.start ?? next.end);
    const end = next.start && next.end ? (next.start <= next.end ? next.end : next.start) : (next.start ?? next.end);
    onChange({
      start,
      end,
      label: start && end ? (start === end ? formatDateShort(start) : `${formatDateShort(start)} – ${formatDateShort(end)}`) : 'Todo o período',
      preset: 'custom',
    });
    setOpen(false);
  };

  const selectDay = (iso: string) => {
    if (!draft.start || (draft.start && draft.end)) {
      setDraft({ start: iso, end: null });
      return;
    }
    setDraft({ start: draft.start, end: iso });
  };

  return (
    <div className="fin-calendar" ref={containerRef}>
      <button
        type="button"
        className={`fin-calendar-trigger ${open ? 'is-open' : ''}`}
        onClick={() => {
          setDraft({ start: value.start, end: value.end });
          setOpen((prev) => !prev);
        }}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <Icon name="calendar" size={15} />
        <span>{value.label}</span>
        <Icon name="chevron-down" size={14} className="fin-calendar-caret" />
      </button>

      {open ? (
        <div className="fin-calendar-popover" role="dialog" aria-label="Selecionar período">
          <div className="fin-calendar-presets">
            <span className="fin-calendar-presets-title">Período</span>
            {PRESETS.map((preset) => {
              const candidate = preset.range();
              const active = value.preset === preset.id || (value.start === candidate.start && value.end === candidate.end && value.label === candidate.label);
              return (
                <button
                  key={preset.id}
                  type="button"
                  className={`fin-calendar-preset ${active ? 'is-active' : ''}`}
                  onClick={() => {
                    const { start, end, label } = candidate;
                    setDraft({ start, end });
                    onChange({ start, end, label, preset: preset.id });
                    setOpen(false);
                  }}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="fin-calendar-main">
            <div className="fin-calendar-nav">
              <button type="button" className="icon-button icon-button-bordered" onClick={() => shiftMonths(-1)} aria-label="Mês anterior">
                <Icon name="chevron-left" size={15} />
              </button>
              <span className="fin-calendar-range-hint">
                {draft.start ? formatDateShort(draft.start) : 'Início'}
                {' → '}
                {draft.end ? formatDateShort(draft.end) : draft.start ? 'Fim' : 'Fim'}
              </span>
              <button type="button" className="icon-button icon-button-bordered" onClick={() => shiftMonths(1)} aria-label="Próximo mês">
                <Icon name="chevron-right" size={15} />
              </button>
            </div>

            <div className="fin-calendar-months">
              {months.map(({ cells, label }) => (
                <div className="fin-calendar-month" key={label}>
                  <span className="fin-calendar-month-label">{label}</span>
                  <div className="fin-calendar-weekdays" aria-hidden="true">
                    {WEEKDAY_HEADERS.map((day, index) => (
                      <span key={`${label}-${index}`}>{day}</span>
                    ))}
                  </div>
                  <div className="fin-calendar-grid">
                    {cells.map((cell, index) => {
                      if (!cell) return <span key={`empty-${label}-${index}`} className="fin-calendar-empty" />;
                      const isStart = cell.iso === draft.start;
                      const isEnd = cell.iso === draft.end;
                      const isInRange = Boolean(draft.start && draft.end && cell.iso > draft.start && cell.iso < draft.end);
                      const isToday = cell.iso === TODAY_ISO;
                      return (
                        <button
                          key={cell.iso}
                          type="button"
                          className={`fin-calendar-day ${isStart ? 'is-start' : ''} ${isEnd ? 'is-end' : ''} ${isInRange ? 'is-in-range' : ''} ${isToday ? 'is-today' : ''}`.trim()}
                          onClick={() => selectDay(cell.iso)}
                        >
                          {cell.day}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="fin-calendar-footer">
              <span className="fin-calendar-footer-hint">
                {draft.start && !draft.end ? 'Escolha a data final…' : draft.start && draft.end ? `${draft.start} → ${draft.end}` : 'Escolha o início; o período selecionado será descartado ao escolher a data final.'}
              </span>
              <div className="fin-calendar-footer-actions">
                <button type="button" className="button button-quiet" onClick={() => { setDraft({ start: TODAY_ISO, end: null }); }}>
                  Hoje
                </button>
                <button type="button" className="button button-quiet" onClick={() => setOpen(false)}>
                  Cancelar
                </button>
                <button
                  type="button"
                  className="button button-primary button-compact"
                  disabled={!draft.start}
                  onClick={() => commit(draft)}
                >
                  Concluir
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
