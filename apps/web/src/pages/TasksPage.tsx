import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CreateTaskInput, TaskDto, TaskSubtaskDto } from '@avantcrm/contracts';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/auth-context';
import { Icon } from '../components/Icon';
import type { IconName } from '../components/Icon';
import { EmptyState, ErrorState, LoadingSkeleton } from '../components/Ui';
import { CreateTaskModal } from '../components/tasks/CreateTaskModal';
import { TaskDrawer } from '../components/tasks/TaskDrawer';
import { TasksGantt, TasksList } from '../components/tasks/TasksViews';
import { bySchedule, elapsedSeconds, formatTrackedTime, localDateInputValue, notifyTasksChanged, TASKS_CHANGED_EVENT } from '../components/tasks/task-utils';
import { apiRequest, errorMessage } from '../lib/api';
import '../styles/tasks.css';

function offsetDate(value: string, days: number): string {
  const date = new Date(`${value}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

const selectedDayFormatter = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' });

function isValidCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function TasksPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedDate = searchParams.get('date');
  const requestedTaskId = searchParams.get('task');
  const requestedCreate = searchParams.get('create') === 'true';
  const today = localDateInputValue(new Date());
  const [selectedDate, setSelectedDate] = useState(() => requestedDate && isValidCalendarDate(requestedDate) ? requestedDate : today);
  const [tasks, setTasks] = useState<TaskDto[]>([]);
  const [view, setView] = useState<'gantt' | 'list'>('gantt');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const previousDateRef = useRef(selectedDate);

  const canManage = user?.role.permissions.includes('tarefas.manage') ?? false;
  const canSelf = user?.role.permissions.includes('tarefas.self') ?? false;
  const canCreate = canManage || canSelf;
  const canEditTask = useCallback((task: TaskDto) => canManage || (canSelf && task.assigneeId === user?.id), [canManage, canSelf, user?.id]);

  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => {
      if (!controller.signal.aborted && requestedDate && isValidCalendarDate(requestedDate)) setSelectedDate(requestedDate);
    });
    return () => controller.abort();
  }, [requestedDate]);

  // Deep link da rail (FAB → Nova tarefa): ?create=true abre o modal 1×.
  useEffect(() => {
    if (!requestedCreate) return;
    const controller = new AbortController();
    queueMicrotask(() => {
      if (controller.signal.aborted) return;
      if (canCreate) setCreateOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('create');
      setSearchParams(next, { replace: true });
    });
    return () => controller.abort();
  }, [requestedCreate, canCreate, searchParams, setSearchParams]);

  useEffect(() => {
    const controller = new AbortController();
    if (!requestedTaskId) {
      queueMicrotask(() => {
        if (!controller.signal.aborted) setSelectedTaskId(null);
      });
      return () => controller.abort();
    }
    apiRequest<TaskDto>(`/api/tasks/${encodeURIComponent(requestedTaskId)}`, { signal: controller.signal })
      .then((task) => {
        if (controller.signal.aborted) return;
        if (isValidCalendarDate(task.scheduledDate)) setSelectedDate(task.scheduledDate);
        setSelectedTaskId(task.id);
        setMutationError(null);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted || (reason instanceof DOMException && reason.name === 'AbortError')) return;
        setError(errorMessage(reason));
      });
    return () => controller.abort();
  }, [requestedTaskId, attempt]);

  useEffect(() => {
    const handleTasksChanged = (event: Event) => {
      if ((event as CustomEvent<string>).detail === 'page') return;
      setAttempt((value) => value + 1);
    };
    window.addEventListener(TASKS_CHANGED_EVENT, handleTasksChanged);
    return () => window.removeEventListener(TASKS_CHANGED_EVENT, handleTasksChanged);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const dateChanged = previousDateRef.current !== selectedDate;
    previousDateRef.current = selectedDate;
    queueMicrotask(() => {
      if (controller.signal.aborted) return;
      setLoading(true);
      setError(null);
      setMutationError(null);
      if (dateChanged) setTasks([]);
    });
    Promise.all([
      apiRequest<TaskDto[]>(`/api/tasks?date=${encodeURIComponent(selectedDate)}`, { signal: controller.signal }),
      apiRequest<TaskDto[]>('/api/tasks', { signal: controller.signal }),
    ])
      .then(([dated, undated]) => {
        const merged = new Map(dated.map((task) => [task.id, task]));
        for (const task of undated) {
          if (task.runningSince !== null) merged.set(task.id, task);
        }
        setTasks([...merged.values()].sort(bySchedule));
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === 'AbortError') return;
        setError(errorMessage(reason));
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [selectedDate, attempt]);

  const hasRunningTimer = tasks.some((task) => task.runningSince !== null);
  useEffect(() => {
    if (!hasRunningTimer) return;
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [hasRunningTimer]);

  const selectedTask = tasks.find((task) => task.id === selectedTaskId) ?? null;
  const trackedSeconds = useMemo(() => tasks.reduce((total, task) => total + elapsedSeconds(task, now), 0), [tasks, now]);
  const completed = tasks.filter((task) => task.done).length;
  const running = tasks.filter((task) => task.runningSince !== null).length;
  const inProgress = tasks.length - completed;

  const reload = useCallback(() => setAttempt((value) => value + 1), []);
  const closeDrawer = useCallback(() => { setSelectedTaskId(null); setMutationError(null); }, []);
  const closeCreate = useCallback(() => setCreateOpen(false), []);
  const openTask = useCallback((taskId: string) => { setSelectedTaskId(taskId); setMutationError(null); }, []);

  async function mutateTask(task: TaskDto, key: string, optimistic: TaskDto, path: string, method: 'PATCH' | 'POST', body: unknown): Promise<boolean> {
    const snapshot = task;
    setBusy(key);
    setMutationError(null);
    setTasks((current) => current.map((item) => item.id === task.id ? optimistic : item));
    try {
      const updated = await apiRequest<TaskDto>(path, { method, body });
      setTasks((current) => current.map((item) => item.id === task.id ? updated : item).sort(bySchedule));
      notifyTasksChanged('page');
      return true;
    } catch (reason) {
      setTasks((current) => current.map((item) => item.id === task.id && item === optimistic ? snapshot : item).sort(bySchedule));
      setMutationError(errorMessage(reason));
      return false;
    } finally {
      setNow(Date.now());
      setBusy(null);
    }
  }

  async function toggleTimer(task: TaskDto) {
    if (!canEditTask(task) || task.done || busy !== null) return;
    const starting = task.runningSince === null;
    const timestamp = Date.now();
    const optimistic: TaskDto = {
      ...task,
      elapsedSeconds: starting ? task.elapsedSeconds : elapsedSeconds(task, timestamp),
      runningSince: starting ? new Date(timestamp).toISOString() : null,
    };
    setNow(timestamp);
    await mutateTask(task, `timer:${task.id}`, optimistic, `/api/tasks/${encodeURIComponent(task.id)}/timer`, 'PATCH', { running: starting });
  }

  async function toggleDone(task: TaskDto) {
    if (!canEditTask(task) || busy !== null) return;
    const done = !task.done;
    const timestamp = Date.now();
    const optimistic: TaskDto = {
      ...task,
      done,
      elapsedSeconds: done ? elapsedSeconds(task, timestamp) : task.elapsedSeconds,
      runningSince: done ? null : task.runningSince,
    };
    await mutateTask(task, `done:${task.id}`, optimistic, `/api/tasks/${encodeURIComponent(task.id)}`, 'PATCH', { done });
  }

  async function toggleSubtask(task: TaskDto, subtask: TaskSubtaskDto) {
    if (!canEditTask(task) || busy !== null) return;
    const done = !subtask.done;
    const optimistic = { ...task, subtasks: task.subtasks.map((item) => item.id === subtask.id ? { ...item, done } : item) };
    await mutateTask(task, `subtask:${task.id}:${subtask.id}`, optimistic, `/api/tasks/${encodeURIComponent(task.id)}/subtasks/${encodeURIComponent(subtask.id)}`, 'PATCH', { done });
  }

  async function editSubtask(task: TaskDto, subtask: TaskSubtaskDto, text: string): Promise<boolean> {
    if (!canEditTask(task) || !text || busy !== null) return false;
    const optimistic = { ...task, subtasks: task.subtasks.map((item) => item.id === subtask.id ? { ...item, text } : item) };
    return mutateTask(task, `subtask:${task.id}:${subtask.id}`, optimistic, `/api/tasks/${encodeURIComponent(task.id)}/subtasks/${encodeURIComponent(subtask.id)}`, 'PATCH', { text });
  }

  async function addSubtask(task: TaskDto, text: string): Promise<boolean> {
    if (!canEditTask(task) || !text || busy !== null) return false;
    const optimistic = { ...task, subtasks: [...task.subtasks, { id: `pending-${crypto.randomUUID()}`, text, done: false }] };
    return mutateTask(task, `add-subtask:${task.id}`, optimistic, `/api/tasks/${encodeURIComponent(task.id)}/subtasks`, 'POST', { text });
  }

  async function saveNotes(task: TaskDto, notes: string): Promise<boolean> {
    if (!canEditTask(task) || busy !== null) return false;
    return mutateTask(task, `notes:${task.id}`, { ...task, notes }, `/api/tasks/${encodeURIComponent(task.id)}`, 'PATCH', { notes });
  }

  async function createTask(input: CreateTaskInput) {
    const created = await apiRequest<TaskDto>('/api/tasks', { method: 'POST', body: input });
    if (input.scheduledDate === selectedDate) {
      setTasks((current) => [...current, created].sort(bySchedule));
    } else if (isValidCalendarDate(input.scheduledDate)) {
      setSelectedDate(input.scheduledDate);
    }
    notifyTasksChanged('page');
    setCreateOpen(false);
  }

  if (loading && !tasks.length) return <LoadingSkeleton variant="table" />;
  if (error && !tasks.length) return <ErrorState message={error} onRetry={reload} />;

  return (
    <div className="tasks-page">
      <header className="tasks-page-header">
        <p>Planeje o dia, execute subtarefas e registre o tempo real de cada atividade.</p>
        {canCreate && <button className="button button-primary" type="button" onClick={() => setCreateOpen(true)}><Icon name="plus" size={15} />Nova tarefa</button>}
      </header>

      <div className="tasks-toolbar">
        <div className="tasks-date-controls" role="group" aria-label="Selecionar data das tarefas">
          <div className="tasks-segmented tasks-day-shortcuts">
            <button type="button" aria-pressed={selectedDate === offsetDate(today, -1)} onClick={() => setSelectedDate(offsetDate(today, -1))}>Ontem</button>
            <button type="button" aria-pressed={selectedDate === today} onClick={() => setSelectedDate(today)}>Hoje</button>
            <button type="button" aria-pressed={selectedDate === offsetDate(today, 1)} onClick={() => setSelectedDate(offsetDate(today, 1))}>Amanhã</button>
          </div>
          <label className="tasks-date-picker"><Icon name="calendar" size={15} /><span className="sr-only">Data das tarefas</span><input type="date" value={selectedDate} onChange={(event) => { if (isValidCalendarDate(event.target.value)) setSelectedDate(event.target.value); }} /></label>
        </div>
        <div className="tasks-segmented" role="group" aria-label="Forma de visualização">
          <button type="button" aria-pressed={view === 'gantt'} onClick={() => setView('gantt')}><Icon name="kanban" size={14} />Cronograma</button>
          <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')}><Icon name="list" size={14} />Lista</button>
        </div>
      </div>

      <p className="tasks-selected-day"><Icon name="clock" size={13} />Dia selecionado: {selectedDayFormatter.format(new Date(`${selectedDate}T12:00:00`))}</p>

      <section className="metrics-grid tasks-kpis" aria-label="Resumo das tarefas do dia">
        <TaskMetric label="Tarefas do dia" value={String(tasks.length)} icon="task" detail="Atividades agendadas" />
        <TaskMetric label="Concluídas" value={String(completed)} icon="check" detail={`${tasks.length ? Math.round((completed / tasks.length) * 100) : 0}% do plano concluído`} />
        <TaskMetric label="Em andamento" value={String(inProgress)} icon="play" detail={`${running} ${running === 1 ? 'cronômetro ativo' : 'cronômetros ativos'}`} />
        <TaskMetric label="Tempo rastreado" value={formatTrackedTime(trackedSeconds)} icon="timer" detail="Total registrado no dia" />
      </section>

      {error && <div className="inline-error" role="alert">{error}<button type="button" onClick={reload}>Tentar novamente</button></div>}
      {mutationError && <div className="inline-error" role="alert"><span>{mutationError} A alteração foi desfeita.</span><button type="button" aria-label="Fechar mensagem de erro" onClick={() => setMutationError(null)}><Icon name="close" size={14} /></button></div>}

      {!tasks.length ? <EmptyState title="Nenhuma tarefa neste dia" description="Não há atividades agendadas para a data selecionada no seu escopo." action={<button className="button button-primary" type="button" disabled={!canCreate} title={!canCreate ? 'Seu perfil não tem permissão para criar tarefas.' : undefined} onClick={() => setCreateOpen(true)}><Icon name="plus" size={15} />Agendar tarefa</button>} /> : view === 'gantt' ? (
        <TasksGantt tasks={tasks} now={now} busy={busy} canEdit={canEditTask} onOpen={openTask} onToggleDone={(task) => { void toggleDone(task); }} onToggleTimer={(task) => { void toggleTimer(task); }} />
      ) : (
        <TasksList tasks={tasks} now={now} busy={busy} canEdit={canEditTask} onOpen={openTask} onToggleDone={(task) => { void toggleDone(task); }} onToggleTimer={(task) => { void toggleTimer(task); }} />
      )}

      {selectedTask && <TaskDrawer key={selectedTask.id} task={selectedTask} now={now} busy={busy} canEdit={canEditTask(selectedTask)} error={mutationError} onClose={closeDrawer} onToggleDone={(task) => { void toggleDone(task); }} onToggleTimer={(task) => { void toggleTimer(task); }} onToggleSubtask={(task, subtask) => { void toggleSubtask(task, subtask); }} onEditSubtask={editSubtask} onAddSubtask={addSubtask} onSaveNotes={saveNotes} />}
      {createOpen && user && <CreateTaskModal user={user} canManage={canManage} initialDate={selectedDate} onClose={closeCreate} onCreate={createTask} />}
    </div>
  );
}

function TaskMetric({ label, value, detail, icon }: { label: string; value: string; detail: string; icon: IconName }) {
  return (
    <article className="metric-card">
      <header><span>{label}</span><span className="metric-icon"><Icon name={icon} size={15} /></span></header>
      <strong>{value}</strong>
      <footer><span>{detail}</span></footer>
    </article>
  );
}
