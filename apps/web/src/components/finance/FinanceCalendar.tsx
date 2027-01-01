import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../Icon';
import { addDaysIso, buildMonthGrid, formatDateShort, monthLabel, pad2, WEEKDAY_HEADERS } from './data/financeFormat';
import { TODAY_ISO } from './data/financeData';
import type { DateRange } from './hooks/useFinanceWorkspace';

interface Preset {
  id: string;
  label: string;
  range: () => Omit<DateRange, 'preset'>;
}

function monthBounds(year: number, monthIndex: number): { start: string; end: string } {
  const lastDay = new Date(year, monthIndex + 1, 0).getDate();
  return {
    start: `${year}-${pad2(monthIndex + 1)}-01`,
    end: `${year}-${pad2(monthIndex + 1)}-${pad2(lastDay)}`,
  };
}

/** Presets derivados da data corrente (nunca de um dezembro/2026 fixo). */
export function buildPresets(now = new Date()): Preset[] {
  const today = TODAY_ISO;
  const year = now.getFullYear();
  const month = now.getMonth();
  const todayShort = now.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '');
  const thisMonth = monthBounds(year, month);
  const monthText = monthLabel(year, month);
  const quarter = Math.floor(month / 3);
  const quarterStart = monthBounds(year, quarter * 3).start;
  const quarterEnd = monthBounds(year, quarter * 3 + 2).end;
  const quarterLabel = `${quarter + 1}º Trimestre ${year}`;
  const yearStart = `${year}-01-01`;
  const yearEnd = `${year}-12-31`;
  return [
    { id: 'today', label: `Hoje · ${todayShort}`, range: () => ({ start: today, end: today, label: `Hoje · ${todayShort}` }) },
    { id: 'last7', label: 'Últimos 7 dias', range: () => ({ start: addDaysIso(today, -6), end: today, label: 'Últimos 7 dias' }) },
    { id: 'thisMonth', label: monthText, range: () => ({ start: thisMonth.start, end: thisMonth.end, label: monthText }) },
    { id: 'quarter', label: `${quarter + 1}º Trimestre`, range: () => ({ start: quarterStart, end: quarterEnd, label: quarterLabel }) },
    { id: 'year', label: String(year), range: () => ({ start: yearStart, end: yearEnd, label: `Ano ${year}` }) },
    { id: 'all', label: 'Tudo', range: () => ({ start: null, end: null, label: 'Todo o período' }) },
  ];
}

interface CalendarDraft {
  start: string | null;
  end: string | null;
}

export function FinanceCalendar({ value, onChange }: { value: DateRange; onChange: (range: DateRange) => void }) {
  const [open, setOpen] = useState(false);
  const [anchorMonth, setAnchorMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const presets = useMemo(() => buildPresets(), []);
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
            {presets.map((preset) => {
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
