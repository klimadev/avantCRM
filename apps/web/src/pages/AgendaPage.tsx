import { useEffect, useMemo, useState } from 'react';
import type { AgendaItemDto, TaskDto } from '@avantcrm/contracts';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/auth-context';
import { Icon } from '../components/Icon';
import { EmptyState, ErrorState, LoadingSkeleton } from '../components/Ui';
import { localDateInputValue } from '../components/tasks/task-utils';
import { cancelFollowUp } from '../components/ai/aiApi';
import { formatDateTime } from '../lib/format';
import { apiRequest, errorMessage } from '../lib/api';

/* ── Agenda: calendário mensal de tarefas (/api/tasks?month=) + follow-ups
   de IA (/api/agenda?month=, perm ia.use — sem permissão, só tarefas).
   Cada dia abre a lista do dia em Atividades (/tasks?date=). */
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
  const [aiFollowUps, setAiFollowUps] = useState<Array<Extract<AgendaItemDto, { kind: 'follow_up' }>>>([]);
  const [agendaError, setAgendaError] = useState<string | null>(null);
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

  useEffect(() => {
    const controller = new AbortController();
    const canAi = user?.role.permissions.includes('ia.use') ?? false;
    if (!canAi) { setAiFollowUps([]); return; }
    apiRequest<AgendaItemDto[]>(`/api/agenda?month=${encodeURIComponent(monthKey)}`, { signal: controller.signal })
      .then((value) => {
        setAiFollowUps(value.filter((i): i is Extract<AgendaItemDto, { kind: 'follow_up' }> => i.kind === 'follow_up'));
        setAgendaError(null);
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === 'AbortError') return;
        setAgendaError(errorMessage(reason));
      });
    return () => controller.abort();
  }, [monthKey, attempt, user]);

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
  const followUpsByDay = useMemo(() => {
    const map = new Map<string, typeof aiFollowUps>();
    for (const f of aiFollowUps) {
      const day = f.runAt.slice(0, 10);
      const list = map.get(day) ?? [];
      list.push(f);
      map.set(day, list);
    }
    return map;
  }, [aiFollowUps]);
  const pendingFollowUps = aiFollowUps.filter((f) => f.status === 'pending').length;

  async function handleCancelFollowUp(followUp: Extract<AgendaItemDto, { kind: 'follow_up' }>) {
    if (!window.confirm('Cancelar este follow-up agendado?')) return;
    try {
      const updated = await cancelFollowUp(followUp.id);
      setAiFollowUps((prev) => prev.map((f) => (f.id === updated.id ? { ...f, status: updated.status } : f)));
    } catch (reason) {
      setAgendaError(errorMessage(reason));
    }
  }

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
          <p className="sub">{tasks === null ? 'Carregando o mês…' : `${tasks.length} tarefa${tasks.length === 1 ? '' : 's'} no mês · ${openCount} aberta${openCount === 1 ? '' : 's'}${overdueCount ? ` · ${overdueCount} atrasada${overdueCount === 1 ? '' : 's'}` : ''}${pendingFollowUps ? ` · ${pendingFollowUps} follow-up${pendingFollowUps === 1 ? '' : 's'} da IA` : ''}. Clique num dia para ver as atividades.`}</p>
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
                  {(followUpsByDay.get(iso) ?? []).slice(0, 1).map((f) => (
                    <span key={f.id} className="agenda-followup-chip"><Icon name="timer" size={11} aria-hidden="true" />{f.message}</span>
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
      {tasks !== null && tasks.length === 0 && aiFollowUps.length === 0 && (
        <EmptyState title="Nenhuma tarefa neste mês" description="Agende a primeira atividade em Atividades para ela aparecer aqui." action={<Link to="/tasks" className="btn btn-primary"><Icon name="task" size={16} />Ir para Atividades</Link>} />
      )}
      {agendaError && <p className="inline-error" role="alert">{agendaError}</p>}
      {aiFollowUps.length > 0 && (
        <section aria-label="Follow-ups de IA do mês">
          <h2>Follow-ups de IA</h2>
          {aiFollowUps.map((f) => (
            <div key={f.id} className="agenda-followup-detail">
              <Icon name="spark" size={14} aria-hidden="true" />
              <span className="msg">{f.message}</span>
              <span className="meta">{formatDateTime(new Date(f.runAt).getTime())} · {f.status}{f.chatId ? ` · conversa ${f.chatId.split('@')[0]}` : ''}</span>
              <Link to="/inbox" className="button button-secondary button-compact">Abrir no Inbox</Link>
              {f.status === 'pending' && <button type="button" className="button button-secondary button-compact" onClick={() => void handleCancelFollowUp(f)}>Cancelar</button>}
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
