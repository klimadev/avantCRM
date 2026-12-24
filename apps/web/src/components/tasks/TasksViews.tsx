import type { TaskDto, TaskGroup, TaskPriority } from '@avantcrm/contracts';
import { taskGroups } from '@avantcrm/contracts';
import { Icon } from '../Icon';
import { Button } from '@/components/ui/button';
import { TaskTimerButton } from './TaskTimerButton';
import { elapsedSeconds, formatDuration, formatHour, formatStopwatch } from './task-utils';

interface TaskViewProps {
  tasks: TaskDto[];
  now: number;
  busy: string | null;
  canEdit: (task: TaskDto) => boolean;
  onOpen: (taskId: string) => void;
  onToggleDone: (task: TaskDto) => void;
  onToggleTimer: (task: TaskDto) => void;
}

const groupColors: Record<TaskGroup, string> = {
  'Em Execução Hoje': '#fa541c',
  'Liderança e SLA': '#2563eb',
  'Backlog da Semana': '#7c3aed',
};

const priorityStyle: Record<TaskPriority, { bg: string; text: string }> = {
  Alta: { bg: 'bg-destructive/10', text: 'text-destructive' },
  Média: { bg: 'bg-warning/10', text: 'text-warning' },
  Baixa: { bg: 'bg-muted', text: 'text-muted-foreground' },
};

function PriorityBadge({ priority }: { priority: TaskPriority }) {
  const style = priorityStyle[priority];
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 ${style.bg} ${style.text} text-xs font-bold`}>{priority}</span>
  );
}

function Assignee({ task }: { task: TaskDto }) {
  return (
    <span className="flex items-center gap-1.5 text-xs text-muted-foreground" title={task.assigneeName} style={{ color: 'inherit' }}>
      <span className="inline-grid place-items-center w-4 h-4 rounded-full text-[11px] font-bold text-white" style={{ backgroundColor: task.assigneeColor }}>
        {task.assigneeInitials}
      </span>
      <span className="truncate">{task.assigneeName}</span>
    </span>
  );
}

function DealLink({ task }: { task: TaskDto }) {
  if (!task.dealTitle) return null;
  return (
      <span className="flex items-center gap-1 min-w-0 text-xs text-primary" title={task.dealTitle}>
      <Icon name="briefcase" size={11} />
      <span className="truncate">{task.dealTitle}</span>
    </span>
  );
}

function DoneButton({ task, busy, onToggleDone }: Pick<TaskViewProps, 'busy' | 'onToggleDone'> & { task: TaskDto }) {
  const pending = busy === `done:${task.id}`;
  return (
    <Button type="button" variant="outline" size="sm" aria-label={`${task.done ? 'Reabrir' : 'Concluir'} tarefa: ${task.title}`} title={task.done ? 'Reabrir tarefa' : 'Concluir tarefa'} disabled={busy !== null} onClick={() => onToggleDone(task)}>
      {pending ? (
        <span className="inline-block w-3 h-3 border-2 border-current border-right-transparent rounded-full animate-[spin_700ms_linear_infinite]" aria-hidden="true" />
      ) : (
        <Icon name={task.done ? 'refresh' : 'check'} size={13} />
      )}
    </Button>
  );
}

export function TasksGantt({ tasks, now, busy, canEdit, onOpen, onToggleDone, onToggleTimer }: TaskViewProps) {
  return (
    <section className="border border-border rounded-lg overflow-hidden" aria-label="Cronograma de tarefas das 08h às 20h">
      <div className="overflow-x-auto">
        <div className="min-w-[850px]">
          <div className="grid grid-cols-[minmax(255px,32%)_minmax(0,68%)] bg-sidebar border-b border-border text-xs font-bold text-muted-foreground">
              <div className="px-3 py-2 flex items-center gap-2 border-r border-border text-muted-foreground">Tarefa, responsável e negócio</div>
              <div className="relative px-3 py-2 grid grid-cols-12 gap-0" aria-hidden="true">
              {Array.from({ length: 12 }, (_, index) => (
                <span key={index} className="pl-1 border-l border-border text-muted-foreground tabular-nums">
                  {String(index + 8).padStart(2, '0')}h
                </span>
              ))}
              <span className="absolute right-1 top-1/2 -translate-y-1/2 p-0 border-0 text-muted-foreground tabular-nums">20h</span>
            </div>
          </div>
          <div className="gantt-rows">
            {tasks.map((task) => {
              const visibleStart = Math.max(8, task.startHour);
              const visibleEnd = Math.min(20, task.startHour + task.durationHours);
              const outside = visibleEnd <= 8 || visibleStart >= 20;
              const left = Math.max(0, Math.min(100, ((visibleStart - 8) / 12) * 100));
              const width = Math.max(0, Math.min(100 - left, ((visibleEnd - visibleStart) / 12) * 100));
              const running = task.runningSince !== null;
              const editable = canEdit(task);
              const barStyle = {
                left: `${left}%`,
                width: `${width}%`,
                '--task-group-color': groupColors[task.group],
              };
  return (
    <article className={['relative border-b border-border min-h-[66px] hover:bg-muted', task.done ? 'is-done' : ''].join(' ')} key={task.id}>
                  <div className="grid grid-cols-[1fr_auto] items-center gap-2 min-w-0 px-3 py-2 border-r border-border">
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <button
                        className="flex items-center gap-1 min-w-0 truncate p-0 border-0 bg-transparent text-xs font-bold text-left text-ink-950 hover:underline hover:underline-offset-2 hover:text-primary transition-colors [.is-done_&]:text-muted-foreground [.is-done_&]:line-through"
                        type="button"
                        onClick={() => onOpen(task.id)}
                      >
                        {task.title}
                      </button>
                      <PriorityBadge priority={task.priority} />
                    </div>
                    <div className="flex items-center justify-between min-w-0 gap-2">
                      <Assignee task={task} />
                      <DealLink task={task} />
                    </div>
                    {editable && !outside && (
                      <div className="flex items-center gap-1"><TaskTimerButton task={task} busy={busy} onToggle={onToggleTimer} /><DoneButton task={task} busy={busy} onToggleDone={onToggleDone} /></div>
                    )}
                  </div>
                  <div className="relative min-h-[66px]">
                    <div className="absolute inset-0 grid grid-cols-12 gap-0" aria-hidden="true">
                      {Array.from({ length: 12 }, (_, index) => <span key={index} className="border-l border-muted" />)}
                    </div>
                    {outside ? (
                      <button
                        type="button"
                        className="absolute top-1/2 left-2 -translate-y-1/2 px-2 py-1 border border-dashed rounded border-border bg-muted text-xs text-muted-foreground"
                        onClick={() => onOpen(task.id)}
                      >
                        {formatHour(task.startHour)}–{formatHour(task.startHour + task.durationHours)} · fora da grade
                      </button>
                    ) : (
                      <div
                        className="absolute top-1/2 -translate-y-1/2 z-1 flex items-center justify-between min-w-[30px] h-[43px] overflow-hidden rounded-lg border border-border overflow-hidden"
                        style={{ ...barStyle, borderLeft: `3px solid ${groupColors[task.group]}` }}
                        data-running={running || undefined}
                      >
                        <button
                          className="flex-1 min-w-0 grid gap-1 h-full p-[5px_3px_5px_7px] text-left border-0 bg-transparent text-inherit"
                          type="button"
                          onClick={() => onOpen(task.id)}
                          aria-label={`Abrir tarefa ${task.title}`}
                        >
                          <span className="overflow-hidden text-[11px] font-mono text-muted-foreground truncate">{formatHour(task.startHour)}–{formatHour(task.startHour + task.durationHours)}</span>
                          <strong className="overflow-hidden text-[11px] font-mono truncate tabular-nums">{formatStopwatch(elapsedSeconds(task, now))}</strong>
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </div>
      <footer className="flex flex-wrap gap-3 px-3 py-2 text-xs text-muted-foreground bg-muted border-t border-border">
        <span className="flex items-center gap-1"><span className="w-2 h-1.5 rounded bg-destructive/10 border border-destructive" aria-hidden="true" />Alta prioridade</span>
        <span className="flex items-center gap-1"><span className="w-2 h-1.5 rounded bg-warning/10 border border-warning" aria-hidden="true" />Média prioridade</span>
        <span className="flex items-center gap-1"><span className="w-2 h-1.5 rounded bg-muted border border-border" aria-hidden="true" />Baixa prioridade</span>
        <span className="flex items-center gap-1"><span className="w-2 h-1.5 rounded bg-ink-950 border border-primary" aria-hidden="true" />Cronômetro ativo</span>
      </footer>
    </section>
  );
}

export function TasksList({ tasks, now, busy, canEdit, onOpen, onToggleDone, onToggleTimer }: TaskViewProps) {
  return (
    <div className="grid gap-3">
      {taskGroups.map((group) => {
        const groupTasks = tasks.filter((task) => task.group === group);
        if (!groupTasks.length) return null;
        return (
            <section className="overflow-hidden rounded-lg border border-border bg-card" key={group} aria-labelledby={`task-group-${group.replace(/\s/g, '-')}`}>
              <header className="flex items-center justify-between gap-2 px-3 py-2 border-b border-border bg-sidebar text-xs font-bold text-muted-foreground">
              <div className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: groupColors[group] }} aria-hidden="true" />
                <h3 id={`task-group-${group.replace(/\s/g, '-')}`} className="text-xs font-bold text-ink-950">{group}</h3>
              </div>
              <span className="text-muted-foreground">{groupTasks.length} {groupTasks.length === 1 ? 'tarefa' : 'tarefas'}</span>
            </header>
            <div className="grid">
              {groupTasks.map((task) => {
                const editable = canEdit(task);
                return (
                  <article
                    className={['grid grid-cols-[auto_minmax(180px,1fr)_auto_auto_auto] items-center gap-3 px-3 py-2.5 border-b border-border min-w-0 hover:bg-muted', task.done ? 'is-done' : '', task.runningSince ? 'is-running bg-warning/10 [box-shadow:inset_2px_0_var(--color-primary)]' : ''].join(' ')}
                    key={task.id}
                  >
                    {editable && (
                      <label className="flex items-center justify-center">
                        <span className="sr-only">{task.done ? 'Reabrir' : 'Concluir'} {task.title}</span>
                        <input type="checkbox" checked={task.done} disabled={busy !== null} onChange={() => onToggleDone(task)} className="w-3.5 h-3.5 rounded border-border text-primary" />
                      </label>
                    )}
                    <div className="grid min-w-0 gap-1">
                      <div className="flex items-center justify-between gap-2 min-w-0">
                        <button
                          className="flex items-center gap-1 min-w-0 truncate p-0 border-0 bg-transparent text-xs font-bold text-left text-ink-950 hover:underline hover:underline-offset-2 hover:text-primary transition-colors [.is-done_&]:text-muted-foreground [.is-done_&]:line-through"
                          type="button"
                          onClick={() => onOpen(task.id)}
                        >
                          {task.title}
                        </button>
                        <PriorityBadge priority={task.priority} />
                      </div>
                      <div className="flex items-center justify-between min-w-0 gap-2">
                        <Assignee task={task} />
                        <DealLink task={task} />
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground whitespace-nowrap">
                      <Icon name="calendar" size={12} />
                      <span>{formatHour(task.startHour)}</span>
                      <span>{formatDuration(task.durationHours)}</span>
                    </div>
                    <div className="grid gap-0.5 text-right">
                      <span className="text-[11px] text-muted-foreground">Tempo rastreado</span>
                      <strong className="text-[11px] font-mono tabular-nums">{formatStopwatch(elapsedSeconds(task, now))}</strong>
                    </div>
                    {editable && (
                      <div className="justify-self-end"><TaskTimerButton task={task} busy={busy} showLabel onToggle={onToggleTimer} /></div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
