import type { TaskDto } from '@avantcrm/contracts';
import { Icon } from '../Icon';

interface TaskTimerButtonProps {
  task: TaskDto;
  busy: string | null;
  disabled?: boolean;
  showLabel?: boolean;
  onToggle: (task: TaskDto) => void;
}

export function TaskTimerButton({ task, busy, disabled = false, showLabel = false, onToggle }: TaskTimerButtonProps) {
  const running = task.runningSince !== null;
  const pending = busy === `timer:${task.id}`;
  const label = running ? 'Pausar cronômetro' : 'Iniciar cronômetro';

  return (
    <button
      className={`task-timer-button${running ? ' is-running' : ''}`}
      type="button"
      aria-label={`${label}: ${task.title}`}
      title={task.done ? 'Reabra a tarefa para iniciar o cronômetro' : label}
      disabled={disabled || task.done || busy !== null}
      onClick={() => onToggle(task)}
    >
      {pending ? <span className="button-spinner dark" /> : <Icon name={running ? 'pause' : 'play'} size={13} />}
      {showLabel && <span>{pending ? 'Salvando…' : running ? 'Pausar' : 'Iniciar'}</span>}
    </button>
  );
}
