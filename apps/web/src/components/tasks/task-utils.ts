import type { TaskDto } from '@avantcrm/contracts';

export const TASKS_CHANGED_EVENT = 'avantcrm:tasks-changed';

export function localDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function notifyTasksChanged(source: 'page' | 'dock'): void {
  window.dispatchEvent(new CustomEvent(TASKS_CHANGED_EVENT, { detail: source }));
}

export function elapsedSeconds(task: TaskDto, now: number): number {
  if (!task.runningSince) return task.elapsedSeconds;
  const startedAt = Date.parse(task.runningSince);
  if (Number.isNaN(startedAt)) return task.elapsedSeconds;
  return task.elapsedSeconds + Math.max(0, Math.floor((now - startedAt) / 1000));
}

export function formatStopwatch(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return [hours, minutes, seconds % 60].map((value) => String(value).padStart(2, '0')).join(':');
}

export function formatTrackedTime(totalSeconds: number): string {
  const minutes = Math.floor(Math.max(0, totalSeconds) / 60);
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (!hours) return `${remainder}min`;
  return remainder ? `${hours}h ${remainder}min` : `${hours}h`;
}

export function formatHour(hour: number): string {
  const hours = Math.floor(hour);
  const minutes = Math.round((hour - hours) * 60);
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function formatDuration(hours: number): string {
  const wholeHours = Math.floor(hours);
  const minutes = Math.round((hours - wholeHours) * 60);
  if (!wholeHours) return `${minutes}min`;
  return minutes ? `${wholeHours}h ${minutes}min` : `${wholeHours}h`;
}

export function bySchedule(a: TaskDto, b: TaskDto): number {
  return a.startHour - b.startHour || a.title.localeCompare(b.title, 'pt-BR');
}
