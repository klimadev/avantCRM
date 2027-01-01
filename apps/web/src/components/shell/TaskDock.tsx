import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { TaskDto } from '@avantcrm/contracts';
import { apiRequest, errorMessage } from '../../lib/api';
import { elapsedSeconds, formatDuration, localDateInputValue, notifyTasksChanged, TASKS_CHANGED_EVENT } from '../tasks/task-utils';
import { Icon } from '../Icon';

function formatHms(seconds: number): string {
  return [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60]
    .map((part) => String(part).padStart(2, '0'))
    .join(':');
}

export function TaskDock() {
  const navigate = useNavigate();
  const today = localDateInputValue(new Date());
  const [tasks, setTasks] = useState<TaskDto[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const active = tasks.find((task) => task.runningSince !== null) ?? tasks.find((task) => !task.done) ?? null;
  const running = active?.runningSince !== null && active !== null;
  const seconds = active ? elapsedSeconds(active, now) : 0;
  // Meta real da tarefa: a duração planejada no cadastro (durationHours).
  const targetSeconds = active ? Math.max(1, Math.round(active.durationHours * 3600)) : 1;
  const progress = active ? Math.min(100, Math.round((seconds / targetSeconds) * 100)) : 0;

  const load = useCallback((clearError = true) => {
    Promise.all([
      apiRequest<TaskDto[]>(`/api/tasks?date=${encodeURIComponent(today)}`),
      apiRequest<TaskDto[]>('/api/tasks'),
    ])
      .then(([dated, undated]) => {
        const merged = new Map(dated.map((task) => [task.id, task]));
        for (const task of undated) {
          if (task.runningSince !== null) merged.set(task.id, task);
        }
        setTasks([...merged.values()]);
        setNow(Date.now());
        if (clearError) setError(null);
      })
      .catch((reason: unknown) => setError(errorMessage(reason)));
  }, [today]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const handleTasksChanged = (event: Event) => {
      if ((event as CustomEvent<string>).detail === 'dock') return;
      load();
    };
    window.addEventListener(TASKS_CHANGED_EVENT, handleTasksChanged);
    return () => window.removeEventListener(TASKS_CHANGED_EVENT, handleTasksChanged);
  }, [load]);
  useEffect(() => {
    if (!running) return;
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [running]);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) { if (event.key === 'Escape') setOpen(false); }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  async function startTask(task: TaskDto) {
    if (busy || task.done) return;
    setBusy(true);
    setError(null);
    let mutated = false;
    try {
      if (active?.runningSince && active.id !== task.id) {
        await apiRequest<TaskDto>(`/api/tasks/${encodeURIComponent(active.id)}/timer`, { method: 'PATCH', body: { running: false } });
        mutated = true;
      }
      await apiRequest<TaskDto>(`/api/tasks/${encodeURIComponent(task.id)}/timer`, { method: 'PATCH', body: { running: true } });
      mutated = true;
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      if (mutated) notifyTasksChanged('dock');
      load(false);
      setBusy(false);
    }
  }

  async function toggleTimer() {
    if (!active || busy) return;
    setBusy(true);
    setError(null);
    try {
      await apiRequest<TaskDto>(`/api/tasks/${encodeURIComponent(active.id)}/timer`, { method: 'PATCH', body: { running: !running } });
      notifyTasksChanged('dock');
      load();
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  async function completeActive() {
    if (!active || busy) return;
    setBusy(true);
    try {
      await apiRequest<TaskDto>(`/api/tasks/${encodeURIComponent(active.id)}`, { method: 'PATCH', body: { done: true } });
      notifyTasksChanged('dock');
      load();
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  async function toggleSubtask(subtaskId: string, done: boolean) {
    if (!active || busy) return;
    setBusy(true);
    try {
      const updated = await apiRequest<TaskDto>(`/api/tasks/${encodeURIComponent(active.id)}/subtasks/${encodeURIComponent(subtaskId)}`, { method: 'PATCH', body: { done } });
      setTasks((current) => current.map((task) => task.id === updated.id ? updated : task));
      notifyTasksChanged('dock');
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="shell-popover-anchor shell-task-dock">
      <div className={`shell-task-trigger${running ? ' is-running' : ''}`}>
        <button type="button" aria-expanded={open} aria-label={active ? `Cronômetro: ${active.title}` : 'Cronômetro parado'} onClick={() => setOpen((value) => !value)}>
          <span className="shell-task-dot" />
          <strong>{active ? formatHms(seconds) : '00:00:00'}</strong>
          {active && <span>{active.title}</span>}
          <Icon name="chevron-down" size={12} />
        </button>
        {active && <button className="shell-task-toggle" type="button" aria-label={running ? 'Pausar cronômetro' : 'Iniciar cronômetro'} disabled={busy} onClick={() => { void toggleTimer(); }}><Icon name={running ? 'pause' : 'play'} size={12} /></button>}
      </div>
      {open && <>
        <button className="shell-popover-scrim" type="button" aria-label="Fechar cronômetro" onClick={() => setOpen(false)} />
        <section className="shell-popover shell-task-popover" aria-label="Cronômetro da tarefa">
          {error && <p className="shell-popover-message shell-error" role="alert">{error}</p>}
          {active ? <>
            <header className="shell-task-current"><div><span>Tarefa atual</span><strong>{active.title}</strong></div><b>{formatHms(seconds)}</b></header>
            <div className="shell-task-progress"><div><span>{`Meta da tarefa · ${formatDuration(active.durationHours)}`}</span><span>{progress}%</span></div><div><i style={{ width: `${progress}%` }} /></div></div>
            <div className="shell-task-actions"><button className="button button-primary button-compact" type="button" disabled={busy || active.done} onClick={() => { void toggleTimer(); }}><Icon name={running ? 'pause' : 'play'} size={13} />{running ? 'Pausar' : active.elapsedSeconds ? 'Retomar' : 'Iniciar'}</button><button className="button button-secondary button-compact" type="button" disabled={busy || active.done} onClick={() => { void completeActive(); }}><Icon name="check" size={13} />Concluir</button><button className="button button-quiet button-compact" type="button" onClick={() => { void navigate(`/tasks?task=${encodeURIComponent(active.id)}&date=${encodeURIComponent(active.scheduledDate)}`); setOpen(false); }}>Detalhes</button></div>
            {active.subtasks.length > 0 && <div className="shell-task-subtasks"><span>Subtarefas</span>{active.subtasks.map((subtask) => <label key={subtask.id}><input type="checkbox" checked={subtask.done} disabled={busy} onChange={() => { void toggleSubtask(subtask.id, !subtask.done); }} /><span className={subtask.done ? 'is-done' : ''}>{subtask.text}</span></label>)}</div>}
          </> : <p className="shell-popover-message">Nenhuma tarefa pendente hoje. Agende uma tarefa para iniciar o cronômetro.</p>}
          {tasks.some((task) => !task.done && task.id !== active?.id) && <div className="shell-task-switcher"><span>Trocar tarefa</span>{tasks.filter((task) => !task.done && task.id !== active?.id).slice(0, 4).map((task) => <button type="button" key={task.id} disabled={busy} onClick={() => { void startTask(task); }}><span>{task.title}</span><Icon name="play" size={12} /></button>)}</div>}
        </section>
      </>}
    </div>
  );
}
