import type { TaskDto } from '@avantcrm/contracts';
import { Icon } from '../Icon';
import { Button } from '@/components/ui/button';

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
    <Button
      type="button"
      variant={running ? 'destructive' : 'default'}
      size="icon"
      aria-label={`${label}: ${task.title}`}
      title={task.done ? 'Reabra a tarefa para iniciar o cronômetro' : label}
      disabled={disabled || task.done || busy !== null}
      onClick={() => onToggle(task)}
      className="min-w-[26px] min-h-[26px] p-1.5"
    >
      {pending ? (
        <span className="inline-block w-4 h-4 border-2 border-current border-right-transparent rounded-full animate-[spin_700ms_linear_infinite]" aria-hidden="true" />
      ) : (
        <Icon name={running ? 'pause' : 'play'} size={13} />
      )}
      {showLabel && <span className="text-xs">{pending ? 'Salvando…' : running ? 'Pausar' : 'Iniciar'}</span>}
    </Button>
  );
}
