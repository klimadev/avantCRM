"use client";
import { useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import type { TaskDto, TaskSubtaskDto } from '@avantcrm/contracts';
import { Sheet } from '../Sheet';
import { Button } from '@/components/ui/button';
import { Icon } from '../Icon';
import { TaskTimerButton } from './TaskTimerButton';
import { elapsedSeconds, formatDuration, formatHour, formatStopwatch } from './task-utils';

interface TaskDrawerProps {
  task: TaskDto;
  now: number;
  busy: string | null;
  canEdit: boolean;
  error: string | null;
  onClose: () => void;
  onToggleDone: (task: TaskDto) => void;
  onToggleTimer: (task: TaskDto) => void;
  onToggleSubtask: (task: TaskDto, subtask: TaskSubtaskDto) => void;
  onEditSubtask: (task: TaskDto, subtask: TaskSubtaskDto, text: string) => Promise<boolean>;
  onAddSubtask: (task: TaskDto, text: string) => Promise<boolean>;
  onSaveNotes: (task: TaskDto, notes: string) => Promise<boolean>;
}

const dayFormatter = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });

const priorityStyle: Record<TaskDto['priority'], { bg: string; text: string }> = {
  Alta: { bg: 'bg-destructive/10', text: 'text-destructive' },
  Média: { bg: 'bg-warning/10', text: 'text-warning' },
  Baixa: { bg: 'bg-muted', text: 'text-muted-foreground' },
};

export function TaskDrawer({ task, now, busy, canEdit, error, onClose, onToggleDone, onToggleTimer, onToggleSubtask, onEditSubtask, onAddSubtask, onSaveNotes }: TaskDrawerProps) {
  const [notes, setNotes] = useState(task.notes);
  const [newSubtask, setNewSubtask] = useState('');
  const [adding, setAdding] = useState(false);
  const [savingNotes, setSavingNotes] = useState(false);

  async function addSubtask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = newSubtask.trim();
    if (!text || adding) return;
    setAdding(true);
    const saved = await onAddSubtask(task, text);
    if (saved) setNewSubtask('');
    setAdding(false);
  }

  async function saveNotes() {
    if (savingNotes || notes.trim() === task.notes) return;
    setSavingNotes(true);
    await onSaveNotes(task, notes.trim());
    setSavingNotes(false);
  }

  const status = task.done ? 'Concluída' : task.runningSince ? 'Em execução' : 'Pendente';
  const statusStyle = task.done
    ? { bg: 'bg-success/10', text: 'text-success', dot: 'bg-success' }
    : task.runningSince
      ? { bg: 'bg-warning/10', text: 'text-warning', dot: 'bg-warning' }
      : { bg: 'bg-muted', text: 'text-muted-foreground', dot: 'bg-muted-foreground' };

  return (
    <Sheet open onClose={onClose} title={task.title} subtitle={`Tarefa · ${task.group}`} testId="task-drawer" width="md" initialSnap="full">
      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/20 bg-destructive/10 p-2 text-destructive" role="alert">
          <Icon name="warning" size={17} />
          <span className="text-xs">{error}</span>
        </div>
      )}
      <section className="flex items-center justify-between gap-3 px-3 py-2" aria-label="Situação da tarefa">
        <span className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 ${statusStyle.bg} ${statusStyle.text} text-xs font-semibold`}>
          <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: task.done ? '#15803d' : task.runningSince ? '#fa541c' : '#94a3b8' }} aria-hidden="true" />
          {status}
        </span>
        <span className={`inline-flex items-center rounded-full px-2 py-0.5 ${priorityStyle[task.priority].bg} ${priorityStyle[task.priority].text} text-xs font-bold`}>{task.priority}</span>
      </section>

      <section className="border-y border-border px-3 py-2" aria-labelledby="task-summary-title">
        <div className="flex items-center gap-2">
          <h3 id="task-summary-title" className="text-sm font-semibold text-ink-950">Detalhes da tarefa</h3>
        </div>
        <dl className="grid grid-cols-2 gap-3 text-xs">
          <div>
            <dt className="text-muted-foreground font-medium">Responsável</dt>
            <dd className="flex items-center gap-1.5 text-ink-950 font-semibold">
              <span className="inline-grid place-items-center w-4 h-4 rounded-full text-[11px] font-bold text-white" style={{ backgroundColor: task.assigneeColor }}>{task.assigneeInitials}</span>
              {task.assigneeName}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground font-medium">Data</dt>
            <dd className="text-ink-950 font-semibold">{dayFormatter.format(new Date(`${task.scheduledDate}T12:00:00`))}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground font-medium">Horário</dt>
            <dd className="text-ink-950 font-semibold">{formatHour(task.startHour)}–{formatHour(task.startHour + task.durationHours)} ({formatDuration(task.durationHours)})</dd>
          </div>
          <div>
            <dt className="text-muted-foreground font-medium">Grupo</dt>
            <dd className="text-ink-950 font-semibold">{task.group}</dd>
          </div>
          <div className="col-span-2">
            <dt className="text-muted-foreground font-medium">Negócio vinculado</dt>
            <dd className="text-ink-950 font-semibold">{task.dealTitle ?? 'Nenhum negócio vinculado'}</dd>
          </div>
        </dl>
      </section>

      <section className={`border-b border-border px-3 py-2 ${task.runningSince ? 'bg-warning/50' : 'bg-background'}`} aria-labelledby="task-focus-title">
        <div className="flex items-center justify-between gap-2">
          <span id="task-focus-title" className="text-[11px] text-muted-foreground font-medium">Tempo rastreado</span>
          <strong className="text-[20px] font-mono tracking-tighter tabular-nums" style={{ letterSpacing: '-0.04em' }}>{formatStopwatch(elapsedSeconds(task, now))}</strong>
        </div>
        {canEdit && (
          <div className="flex flex-wrap items-center gap-2">
            <TaskTimerButton task={task} busy={busy} showLabel onToggle={onToggleTimer} />
            <Button type="button" variant="outline" size="sm" disabled={busy !== null} onClick={() => onToggleDone(task)}>
              <Icon name={task.done ? 'refresh' : 'check'} size={14} />
              <span>{task.done ? 'Reabrir tarefa' : 'Concluir tarefa'}</span>
            </Button>
          </div>
        )}
      </section>

      <section className="border-b border-border px-3 py-2" aria-labelledby="task-subtasks-title">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 id="task-subtasks-title" className="text-sm font-semibold text-ink-950">Subtarefas</h3>
            <p className="text-xs text-muted-foreground">{task.subtasks.filter((subtask) => subtask.done).length} de {task.subtasks.length} concluídas</p>
          </div>
        </div>
        {task.subtasks.length ? (
          <div className="grid gap-1.5">{task.subtasks.map((subtask) => (
            <SubtaskRow
              key={`${subtask.id}:${subtask.text}`}
              task={task}
              subtask={subtask}
              busy={busy}
              canEdit={canEdit}
              onToggle={onToggleSubtask}
              onEdit={onEditSubtask}
            />
          ))}</div>
        ) : (
          <p className="text-xs text-muted-foreground">Nenhuma subtarefa cadastrada.</p>
        )}
        {canEdit && (
          <form className="grid grid-cols-[1fr_auto] gap-2 mt-2" onSubmit={(event) => { void addSubtask(event); }}>
            <label className="flex items-center gap-2">
              <span className="sr-only">Nova subtarefa</span>
              <input className="flex-1 min-w-0 rounded border border-border bg-background px-2.5 py-1.5 text-xs placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-50" value={newSubtask} maxLength={200} disabled={busy !== null || adding} onChange={(event) => setNewSubtask(event.target.value)} placeholder="Adicionar uma subtarefa" />
            </label>
            <Button type="submit" size="sm" disabled={!newSubtask.trim() || busy !== null || adding}>
              {adding ? <span className="inline-block w-3 h-3 border-2 border-current border-r-transparent rounded-full animate-[spin_700ms_linear_infinite]" aria-hidden="true" /> : <Icon name="plus" size={14} />}<span>Adicionar</span>
            </Button>
          </form>
        )}
      </section>

      <section className="border-b border-border px-3 py-2" aria-labelledby="task-notes-title">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 id="task-notes-title" className="text-sm font-semibold text-ink-950">Descrição e notas</h3>
            <p className="text-xs text-muted-foreground">Registre o contexto e o andamento da atividade.</p>
          </div>
        </div>
        {canEdit ? (
          <div className="grid gap-2">
            <label className="flex flex-col gap-1">
              <span className="sr-only">Descrição e notas da tarefa</span>
              <textarea className="rounded border border-border bg-background px-2.5 py-2 text-xs placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary resize-y disabled:opacity-50" rows={5} maxLength={2000} value={notes} disabled={busy !== null || savingNotes} onChange={(event) => setNotes(event.target.value)} placeholder="Descreva a tarefa e registre atualizações" />
            </label>
            <div className="flex items-center justify-end gap-2">
              <span className="text-[11px] text-muted-foreground">{notes.length}/2000</span>
              <Button type="button" variant="outline" size="sm" disabled={notes.trim() === task.notes || busy !== null || savingNotes} onClick={() => { void saveNotes(); }}>
                {savingNotes ? <span className="inline-block w-3 h-3 border-2 border-current border-r-transparent rounded-full animate-[spin_700ms_linear_infinite]" aria-hidden="true" /> : <Icon name="check" size={14} />}<span>Salvar notas</span>
              </Button>
            </div>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground leading-relaxed whitespace-pre-wrap">{task.notes || 'Nenhuma nota registrada.'}</p>
        )}
      </section>
    </Sheet>
  );
}

function SubtaskRow({ task, subtask, busy, canEdit, onToggle, onEdit }: { task: TaskDto; subtask: TaskSubtaskDto; busy: string | null; canEdit: boolean; onToggle: (task: TaskDto, subtask: TaskSubtaskDto) => void; onEdit: (task: TaskDto, subtask: TaskSubtaskDto, text: string) => Promise<boolean> }) {
  const [draft, setDraft] = useState(subtask.text);

  async function saveText() {
    const text = draft.trim();
    if (!text || text === subtask.text) { setDraft(subtask.text); return; }
    const saved = await onEdit(task, subtask, text);
    if (!saved) setDraft(subtask.text);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); }
  }

  return (
    <div className={`flex items-center gap-2 min-h-[6px] px-2 py-1 rounded border border-border ${subtask.done ? 'bg-muted text-muted-foreground' : 'bg-card text-ink-950'}`}>
      {canEdit ? (
        <label className="flex items-center justify-center">
          <span className="sr-only">{subtask.done ? 'Desmarcar' : 'Concluir'} subtarefa {subtask.text}</span>
          <input type="checkbox" checked={subtask.done} disabled={busy !== null} onChange={() => onToggle(task, subtask)} className="w-3.5 h-3.5 rounded border-border text-primary" />
        </label>
      ) : (
        <Icon name={subtask.done ? 'check' : 'clock'} size={15} />
      )}
      {canEdit ? (
        <input className="flex-1 min-w-0 border-b border-b-transparent focus:border-primary focus:outline-none bg-transparent text-xs px-1 disabled:opacity-50" aria-label={`Texto da subtarefa ${subtask.text}`} value={draft} maxLength={200} disabled={busy !== null} onChange={(event) => setDraft(event.target.value)} onBlur={() => { void saveText(); }} onKeyDown={handleKeyDown} />
      ) : (
        <span className="truncate">{subtask.text}</span>
      )}
      {busy === `subtask:${task.id}:${subtask.id}` && <span className="inline-block w-3 h-3 border-2 border-current border-r-transparent rounded-full animate-[spin_700ms_linear_infinite]" aria-label="Salvando subtarefa" />}
    </div>
  );
}
