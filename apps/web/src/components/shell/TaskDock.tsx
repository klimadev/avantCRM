import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { TaskDto } from '@avantcrm/contracts';
import { apiRequest, errorMessage } from '../../lib/api';
import { elapsedSeconds, localDateInputValue, notifyTasksChanged, TASKS_CHANGED_EVENT } from '../tasks/task-utils';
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
  const progress = Math.min(100, Math.round((seconds / 14_400) * 100));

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
    <div className="relative">
      <div className={`flex items-center gap-1 pt-0.5 pr-1 pb-0.5 pl-2 text-muted-foreground bg-card border border-border rounded-full ${running ? 'text-accent-foreground bg-accent border-accent/50' : ''}`}>
        <button type="button" aria-expanded={open} aria-label={active ? `Cronômetro: ${active.title}` : 'Cronômetro parado'} onClick={() => setOpen((value) => !value)} className="flex items-center gap-[6px] max-w-[250px] p-0 bg-transparent border-0">
          <span className={`w-1.5 h-1.5 rounded-full bg-ink-400 ${running ? 'bg-primary' : ''}`} />
          <strong className="font-mono text-[11px]">{active ? formatHms(seconds) : '00:00:00'}</strong>
          {active && <span className="max-w-[120px] text-[11px] text-ink-700 truncate">{active.title}</span>}
          {active && <Icon name="chevron-down" size={12} />}
        </button>
        {active && <button className="grid place-items-center size-6 p-0 text-foreground bg-card border border-border rounded-full" type="button" aria-label={running ? 'Pausar cronômetro' : 'Iniciar cronômetro'} disabled={busy} onClick={() => { void toggleTimer(); }}><Icon name={running ? 'pause' : 'play'} size={12} /></button>}
      </div>
      {open && <>
        <button className="fixed inset-0 z-40 p-0 bg-transparent border-0 cursor-default" type="button" aria-label="Fechar cronômetro" onClick={() => setOpen(false)} />
        <section className="absolute top-full mt-2 right-0 z-50 w-[min(380px,calc(100vw-24px))] overflow-hidden bg-popover border border-border rounded-xl shadow-lg" aria-label="Cronômetro da tarefa">
          {error && <p className="px-[14px] py-[20px] text-muted-foreground text-[11px] text-center text-accent-foreground" role="alert">{error}</p>}
          {active ? (
            <>
            <header className="flex items-start justify-between gap-3 p-[14px] bg-sidebar border-b border-border"><div className="grid gap-1 min-w-0"><span className="text-accent-foreground text-[11px] font-bold uppercase">Tarefa atual</span><strong className="text-[13px]">{active.title}</strong></div><b className="font-mono text-[14px]">{formatHms(seconds)}</b></header>
            <div className="grid gap-1.5 pt-[10px] px-[14px] pb-0"><div className="flex justify-between text-muted-foreground text-[11px]"><span>Limite diário de 4h</span><span>{progress}%</span></div><div className="h-1 overflow-hidden bg-muted rounded-full"><i className="h-full bg-primary rounded-full" style={{ width: `${progress}%` }} /></div></div>
            <div className="flex gap-1.5 px-[14px] py-[10px]"><button className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-[14px] py-[10px] border-0 rounded-lg text-[11px] font-semibold text-white bg-primary shadow-sm active:scale-95 disabled:text-muted-foreground disabled:bg-muted disabled:cursor-not-allowed" type="button" disabled={busy || active.done} onClick={() => { void toggleTimer(); }}><Icon name={running ? 'pause' : 'play'} size={13} />{running ? 'Pausar' : active.elapsedSeconds ? 'Retomar' : 'Iniciar'}</button><button className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-[14px] py-[10px] rounded-lg text-[11px] font-semibold text-ink-950 bg-card border border-border-strong active:scale-95 disabled:text-muted-foreground disabled:bg-muted disabled:cursor-not-allowed" type="button" disabled={busy || active.done} onClick={() => { void completeActive(); }}><Icon name="check" size={13} />Concluir</button><button className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-[14px] py-[10px] border-0 rounded-lg text-[11px] font-semibold text-ink-700 bg-muted active:scale-95 disabled:text-muted-foreground disabled:bg-muted disabled:cursor-not-allowed" type="button" onClick={() => { void navigate(`/tasks?task=${encodeURIComponent(active.id)}&date=${encodeURIComponent(active.scheduledDate)}`); setOpen(false); }}>Detalhes</button></div>
            {active.subtasks.length > 0 && <div className="grid gap-1.5 max-h-[170px] overflow-y-auto px-[14px] py-[10px] border-t border-border"><span className="text-ink-400 text-[11px] font-bold uppercase">Subtarefas</span>{active.subtasks.map((subtask) => <label key={subtask.id} className="flex items-center gap-2 text-ink-700 text-[11px]"><input type="checkbox" className="accent-primary" checked={subtask.done} disabled={busy} onChange={() => { void toggleSubtask(subtask.id, !subtask.done); }} /><span className={subtask.done ? 'text-ink-400 line-through' : ''}>{subtask.text}</span></label>)}</div>}
            </>
          ) : (
            <p className="px-[14px] py-[20px] text-muted-foreground text-[11px] text-center">Nenhuma tarefa pendente hoje. Agende uma tarefa para iniciar o cronômetro.</p>
          )}
          {tasks.some((task) => !task.done && task.id !== active?.id) && <div className="grid gap-1 pt-[10px] px-[14px] pb-[14px] border-t border-border"><span className="text-ink-400 text-[11px] font-bold uppercase">Trocar tarefa</span>{tasks.filter((task) => !task.done && task.id !== active?.id).slice(0, 4).map((task) => <button type="button" className="flex items-center justify-between gap-2 px-2 py-[7px] text-ink-700 bg-transparent border-0 rounded-md text-[11px] text-left hover:text-accent-foreground hover:bg-orange-50" key={task.id} disabled={busy} onClick={() => { void startTask(task); }}><span className="truncate">{task.title}</span><Icon name="play" size={12} /></button>)}</div>}
        </section>
      </>}
    </div>
  );
}