import { useEffect, useMemo, useState } from 'react';
import type { TaskDto } from '@avantcrm/contracts';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/auth-context';
import { Icon } from '../components/Icon';
import { EmptyState, ErrorState, LoadingSkeleton } from '../components/Ui';
import { localDateInputValue } from '../components/tasks/task-utils';
import { apiRequest, errorMessage } from '../lib/api';

/* ── Agenda: calendário mensal REAL de tarefas (/api/tasks?month=) ───────
   Cada dia com tarefas abre a lista do dia em Atividades (/tasks?date=).
   Hoje destacado; atrasadas abertas em rust. Sem mock: mês vazio mostra
   o grid vazio com a contagem honesta. */
function isoDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function AgendaPage() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const requestedMonth = searchParams.get('month') ?? '';
  const now = new Date();
  const initial = /^\d{4}-\d{2}$/.test(requestedMonth) ? requestedMonth : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const [monthKey, setMonthKey] = useState(initial);
  const [tasks, setTasks] = useState<TaskDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const today = localDateInputValue(new Date());

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<TaskDto[]>(`/api/tasks?month=${encodeURIComponent(monthKey)}`, { signal: controller.signal })
      .then((value) => { setTasks(value); setError(null); })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === 'AbortError') return;
        setError(errorMessage(reason));
      });
    return () => controller.abort();
  }, [monthKey, attempt]);

  const [year, mon] = monthKey.split('-').map(Number);
  const first = new Date(year!, mon! - 1, 1);
  const startDow = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(year!, mon!, 0).getDate();
  const title = first.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }).replace(/^./, (c) => c.toUpperCase());

  const byDay = useMemo(() => {
    const map = new Map<string, TaskDto[]>();
    for (const task of tasks ?? []) {
      const list = map.get(task.scheduledDate) ?? [];
      list.push(task);
      map.set(task.scheduledDate, list);
    }
    return map;
  }, [tasks]);

  const openCount = (tasks ?? []).filter((t) => !t.done).length;
  const overdueCount = (tasks ?? []).filter((t) => !t.done && t.scheduledDate < today).length;

  const stepMonth = (delta: number) => {
    const d = new Date(year!, mon! - 1 + delta, 1);
    setMonthKey(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  };

  if (!user) return null;
  if (error && !tasks) return <ErrorState message={error} onRetry={() => setAttempt((v) => v + 1)} />;

  return (
    <div className="agenda-page">
      <header className="pagehead agenda-head">
        <div>
          <h1>Agenda <span className="hcount tabular-nums">· {title}</span></h1>
          <p className="sub">{tasks === null ? 'Carregando o mês…' : `${tasks.length} tarefa${tasks.length === 1 ? '' : 's'} no mês · ${openCount} aberta${openCount === 1 ? '' : 's'}${overdueCount ? ` · ${overdueCount} atrasada${overdueCount === 1 ? '' : 's'}` : ''}. Clique num dia para ver as atividades.`}</p>
        </div>
        <div className="agenda-nav">
          <button type="button" className="mc-nav" aria-label="Mês anterior" onClick={() => stepMonth(-1)}><Icon name="chevron-left" size={16} /></button>
          <button type="button" className="mc-nav" aria-label="Próximo mês" onClick={() => stepMonth(1)}><Icon name="chevron-right" size={16} /></button>
        </div>
      </header>

      {tasks === null ? <LoadingSkeleton variant="table" /> : (
        <section className="agenda-card" aria-label="Calendário do mês">
          <div className="agenda-dow" aria-hidden="true">
            {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((d) => <span key={d}>{d}</span>)}
          </div>
          <div className="agenda-grid">
            {Array.from({ length: startDow }, (_, i) => <span key={`blank-${i}`} className="agenda-cell is-blank" aria-hidden="true" />)}
            {Array.from({ length: daysInMonth }, (_, i) => {
              const day = i + 1;
              const date = new Date(year!, mon! - 1, day);
              const iso = isoDay(date);
              const dayTasks = byDay.get(iso) ?? [];
              const isToday = iso === today;
              const isPast = iso < today;
              const open = dayTasks.filter((t) => !t.done);
              const overdue = isPast && open.length > 0;
              return (
                <Link key={iso} to={`/tasks?date=${iso}`} className={`agenda-cell${isToday ? ' is-today' : ''}${overdue ? ' is-overdue' : ''}`}
                  aria-label={`${day} de ${title}${dayTasks.length ? `, ${dayTasks.length} tarefa${dayTasks.length === 1 ? '' : 's'}` : ''}`}>
                  <span className="agenda-daynum tabular-nums">{day}</span>
                  {dayTasks.length > 0 && (
                    <span className="agenda-dots" aria-hidden="true">
                      {dayTasks.slice(0, 3).map((t) => <span key={t.id} className={`cdot${!t.done && overdue ? ' overdue' : ''}`} />)}
                      {dayTasks.length > 3 && <span className="agenda-more tabular-nums">+{dayTasks.length - 3}</span>}
                    </span>
                  )}
                  {dayTasks.slice(0, 2).map((t) => (
                    <span key={t.id} className={`agenda-chip${t.done ? ' is-done' : ''}`}>{t.title}</span>
                  ))}
                </Link>
              );
            })}
          </div>
          <footer className="agenda-foot">
            <span className="tabular-nums">{tasks.length} tarefa{tasks.length === 1 ? '' : 's'} em {title.toLowerCase()}</span>
            {overdueCount > 0 && <span className="agenda-overdue-note">{overdueCount} atrasada{overdueCount === 1 ? '' : 's'} — retome hoje</span>}
          </footer>
        </section>
      )}
      {tasks !== null && tasks.length === 0 && (
        <EmptyState title="Nenhuma tarefa neste mês" description="Agende a primeira atividade em Atividades para ela aparecer aqui." action={<Link to="/tasks" className="btn btn-primary"><Icon name="task" size={16} />Ir para Atividades</Link>} />
      )}
    </div>
  );
}
