import type { CSSProperties } from 'react';
import type { TaskDto, TaskGroup, TaskPriority } from '@avantcrm/contracts';
import { taskGroups } from '@avantcrm/contracts';
import { Icon } from '../Icon';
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

const priorityClasses: Record<TaskPriority, string> = { Alta: 'alta', Média: 'media', Baixa: 'baixa' };
const groupColors: Record<TaskGroup, string> = {
  'Em Execução Hoje': '#fa541c',
  'Liderança e SLA': '#2563eb',
  'Backlog da Semana': '#7c3aed',
};

function PriorityBadge({ priority }: { priority: TaskPriority }) {
  return <span className={`task-priority priority-${priorityClasses[priority]}`}>{priority}</span>;
}

function Assignee({ task }: { task: TaskDto }) {
  return (
    <span className="task-assignee" title={task.assigneeName}>
      <span className="task-avatar" style={{ backgroundColor: task.assigneeColor }} aria-hidden="true">{task.assigneeInitials}</span>
      <span>{task.assigneeName}</span>
    </span>
  );
}

function DoneButton({ task, busy, onToggleDone }: Pick<TaskViewProps, 'busy' | 'onToggleDone'> & { task: TaskDto }) {
  const pending = busy === `done:${task.id}`;
  return (
    <button
      className="task-done-button"
      type="button"
      aria-label={`${task.done ? 'Reabrir' : 'Concluir'} tarefa: ${task.title}`}
      title={task.done ? 'Reabrir tarefa' : 'Concluir tarefa'}
      disabled={busy !== null}
      onClick={() => onToggleDone(task)}
    >
      {pending ? <span className="button-spinner dark" /> : <Icon name={task.done ? 'refresh' : 'check'} size={13} />}
    </button>
  );
}

export function TasksGantt({ tasks, now, busy, canEdit, onOpen, onToggleDone, onToggleTimer }: TaskViewProps) {
  // Janela do Gantt derivada das próprias tarefas (hora cheia que cobre o menor
  // início e o maior término). Sem tarefas não há grade fixa de horário.
  const starts = tasks.map((task) => task.startHour);
  const ends = tasks.map((task) => task.startHour + Math.max(task.durationHours, 0));
  const rangeStart = starts.length ? Math.floor(Math.min(...starts)) : 0;
  const rangeEnd = ends.length ? Math.max(Math.ceil(Math.max(...ends)), rangeStart + 1) : 0;
  const span = Math.max(1, rangeEnd - rangeStart);
  const hours = Array.from({ length: span }, (_, index) => rangeStart + index);
  const gridStyle = { gridTemplateColumns: `repeat(${span}, minmax(0, 1fr))` };
  return (
    <section className="tasks-gantt" aria-label={tasks.length ? `Cronograma de tarefas das ${formatHour(rangeStart)} às ${formatHour(rangeEnd)}` : 'Cronograma de tarefas'}>
      <div className="gantt-scroll">
        <div className="gantt-inner">
          <div className="gantt-header">
            <div className="gantt-task-heading">Tarefa, responsável e negócio</div>
            <div className="gantt-hours" aria-hidden="true" style={gridStyle}>
              {hours.map((hour) => <span key={hour}>{String(hour).padStart(2, '0')}h</span>)}
              <span className="gantt-last-hour">{String(rangeEnd).padStart(2, '0')}h</span>
            </div>
          </div>
          <div className="gantt-rows">
            {tasks.map((task) => {
              const visibleStart = Math.max(rangeStart, task.startHour);
              const visibleEnd = Math.min(rangeEnd, task.startHour + task.durationHours);
              const outside = visibleEnd <= rangeStart || visibleStart >= rangeEnd;
              const left = Math.max(0, Math.min(100, ((visibleStart - rangeStart) / span) * 100));
              const width = Math.max(0, Math.min(100 - left, ((visibleEnd - visibleStart) / span) * 100));
              const running = task.runningSince !== null;
              const editable = canEdit(task);
              const barStyle = {
                left: `${left}%`,
                width: `${width}%`,
                '--task-group-color': groupColors[task.group],
              } as CSSProperties;
              return (
                <article className={`gantt-row${task.done ? ' is-done' : ''}`} key={task.id}>
                  <div className="gantt-task-info">
                    <div className="gantt-task-title-line">
                      <button className="task-open-title" type="button" onClick={() => onOpen(task.id)}>{task.title}</button>
                      <PriorityBadge priority={task.priority} />
                    </div>
                    <div className="gantt-task-meta"><Assignee task={task} />{task.dealTitle && <span className="task-deal" title={task.dealTitle}><Icon name="briefcase" size={12} />{task.dealTitle}</span>}</div>
                    {editable && !outside && <div className="gantt-task-actions"><TaskTimerButton task={task} busy={busy} onToggle={onToggleTimer} /><DoneButton task={task} busy={busy} onToggleDone={onToggleDone} /></div>}
                  </div>
                  <div className="gantt-track">
                    <div className="gantt-track-grid" aria-hidden="true" style={gridStyle}>{hours.map((hour) => <span key={hour} />)}</div>
                    {outside ? (
                      <button className="gantt-outside" type="button" onClick={() => onOpen(task.id)}>
                        {formatHour(task.startHour)}–{formatHour(task.startHour + task.durationHours)} · fora da grade
                      </button>
                    ) : (
                      <div
                        className={`gantt-bar priority-${priorityClasses[task.priority]}${running ? ' is-running' : ''}${task.done ? ' is-done' : ''}`}
                        style={barStyle}
                        data-running={running || undefined}
                      >
                        <button className="gantt-bar-main" type="button" onClick={() => onOpen(task.id)} aria-label={`Abrir tarefa ${task.title}`}>
                          <span>{formatHour(task.startHour)}–{formatHour(task.startHour + task.durationHours)}</span>
                          <strong className="tabular-nums">{formatStopwatch(elapsedSeconds(task, now))}</strong>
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
      <footer className="gantt-legend"><span><i className="legend-alta" />Alta prioridade</span><span><i className="legend-media" />Média prioridade</span><span><i className="legend-baixa" />Baixa prioridade</span><span><i className="legend-running" />Cronômetro ativo</span></footer>
    </section>
  );
}

export function TasksList({ tasks, now, busy, canEdit, onOpen, onToggleDone, onToggleTimer }: TaskViewProps) {
  return (
    <div className="task-groups">
      {taskGroups.map((group) => {
        const groupTasks = tasks.filter((task) => task.group === group);
        if (!groupTasks.length) return null;
        return (
          <section className="task-group" key={group} aria-labelledby={`task-group-${group.replace(/\s/g, '-')}`}>
            <header className="task-group-header"><div><span className="task-group-dot" style={{ backgroundColor: groupColors[group] }} /><h3 id={`task-group-${group.replace(/\s/g, '-')}`}>{group}</h3></div><span>{groupTasks.length} {groupTasks.length === 1 ? 'tarefa' : 'tarefas'}</span></header>
            <div className="task-group-rows">
              {groupTasks.map((task) => {
                const editable = canEdit(task);
                return (
                  <article className={`task-list-row${task.done ? ' is-done' : ''}${task.runningSince ? ' is-running' : ''}`} key={task.id}>
                    {editable && <label className="task-complete-check"><span className="sr-only">{task.done ? 'Reabrir' : 'Concluir'} {task.title}</span><input type="checkbox" checked={task.done} disabled={busy !== null} onChange={() => onToggleDone(task)} /></label>}
                    <div className="task-list-main">
                      <div className="task-list-title-line"><button className="task-open-title" type="button" onClick={() => onOpen(task.id)}>{task.title}</button><PriorityBadge priority={task.priority} /></div>
                      <div className="task-list-subline"><Assignee task={task} />{task.dealTitle && <span className="task-deal"><Icon name="briefcase" size={12} />{task.dealTitle}</span>}</div>
                    </div>
                    <div className="task-list-schedule"><Icon name="calendar" size={13} /><span>{formatHour(task.startHour)}</span><span>{formatDuration(task.durationHours)}</span></div>
                    <div className="task-list-time"><span>Tempo rastreado</span><strong className="tabular-nums">{formatStopwatch(elapsedSeconds(task, now))}</strong></div>
                    {editable && <div className="task-list-actions"><TaskTimerButton task={task} busy={busy} showLabel onToggle={onToggleTimer} /></div>}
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
