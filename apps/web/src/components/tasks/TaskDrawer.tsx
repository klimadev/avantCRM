import { useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import type { TaskDto, TaskSubtaskDto } from '@avantcrm/contracts';
import { Sheet } from '../Sheet';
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

  return (
    <Sheet open onClose={onClose} title={task.title} subtitle={`Tarefa · ${task.group}`} testId="task-drawer" width="md" initialSnap="full">
      {error && <div className="form-error" role="alert"><Icon name="warning" size={17} /><span>{error}</span></div>}
      <section className="task-detail-status" aria-label="Situação da tarefa">
        <span className={`task-status${task.done ? ' is-done' : task.runningSince ? ' is-running' : ''}`}><i />{task.done ? 'Concluída' : task.runningSince ? 'Em execução' : 'Pendente'}</span>
        <span className={`task-priority priority-${task.priority === 'Média' ? 'media' : task.priority.toLowerCase()}`}>{task.priority}</span>
      </section>

      <section className="drawer-section" aria-labelledby="task-summary-title">
        <div className="section-heading"><h3 id="task-summary-title">Detalhes da tarefa</h3></div>
        <dl className="task-detail-facts">
          <div><dt>Responsável</dt><dd><span className="task-avatar" style={{ backgroundColor: task.assigneeColor }} aria-hidden="true">{task.assigneeInitials}</span>{task.assigneeName}</dd></div>
          <div><dt>Data</dt><dd>{dayFormatter.format(new Date(`${task.scheduledDate}T12:00:00`))}</dd></div>
          <div><dt>Horário</dt><dd>{formatHour(task.startHour)}–{formatHour(task.startHour + task.durationHours)} ({formatDuration(task.durationHours)})</dd></div>
          <div><dt>Grupo</dt><dd>{task.group}</dd></div>
          <div className="task-detail-wide"><dt>Negócio vinculado</dt><dd>{task.dealTitle ?? 'Nenhum negócio vinculado'}</dd></div>
        </dl>
      </section>

      <section className={`task-focus-panel${task.runningSince ? ' is-running' : ''}`} aria-labelledby="task-focus-title">
        <div><span id="task-focus-title">Tempo rastreado</span><strong className="tabular-nums">{formatStopwatch(elapsedSeconds(task, now))}</strong></div>
        {canEdit && <div className="task-focus-actions"><TaskTimerButton task={task} busy={busy} showLabel onToggle={onToggleTimer} /><button className="button button-secondary" type="button" disabled={busy !== null} onClick={() => onToggleDone(task)}><Icon name={task.done ? 'refresh' : 'check'} size={14} />{task.done ? 'Reabrir tarefa' : 'Concluir tarefa'}</button></div>}
      </section>

      <section className="drawer-section" aria-labelledby="task-subtasks-title">
        <div className="section-heading"><div><h3 id="task-subtasks-title">Subtarefas</h3><p>{task.subtasks.filter((subtask) => subtask.done).length} de {task.subtasks.length} concluídas</p></div></div>
        {task.subtasks.length ? <div className="task-subtask-list">{task.subtasks.map((subtask) => (
          <SubtaskRow
            key={`${subtask.id}:${subtask.text}`}
            task={task}
            subtask={subtask}
            busy={busy}
            canEdit={canEdit}
            onToggle={onToggleSubtask}
            onEdit={onEditSubtask}
          />
        ))}</div> : <p className="section-empty">Nenhuma subtarefa cadastrada.</p>}
        {canEdit && <form className="task-add-subtask" onSubmit={(event) => { void addSubtask(event); }}><label><span className="sr-only">Nova subtarefa</span><input className="text-input" value={newSubtask} maxLength={200} disabled={busy !== null || adding} onChange={(event) => setNewSubtask(event.target.value)} placeholder="Adicionar uma subtarefa" /></label><button className="button button-secondary" type="submit" disabled={!newSubtask.trim() || busy !== null || adding}>{adding ? <span className="button-spinner dark" /> : <Icon name="plus" size={14} />}Adicionar</button></form>}
      </section>

      <section className="drawer-section" aria-labelledby="task-notes-title">
        <div className="section-heading"><div><h3 id="task-notes-title">Descrição e notas</h3><p>Registre o contexto e o andamento da atividade.</p></div></div>
        {canEdit ? <div className="task-notes-editor"><label className="field"><span className="sr-only">Descrição e notas da tarefa</span><textarea className="text-input" rows={5} maxLength={2000} value={notes} disabled={busy !== null || savingNotes} onChange={(event) => setNotes(event.target.value)} placeholder="Descreva a tarefa e registre atualizações" /></label><div><span>{notes.length}/2000</span><button className="button button-secondary button-compact" type="button" disabled={notes.trim() === task.notes || busy !== null || savingNotes} onClick={() => { void saveNotes(); }}>{savingNotes ? <span className="button-spinner dark" /> : <Icon name="check" size={14} />}Salvar notas</button></div></div> : <p className="task-readonly-notes">{task.notes || 'Nenhuma descrição registrada.'}</p>}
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
    <div className={`task-subtask-row${subtask.done ? ' is-done' : ''}`}>
      {canEdit ? <label className="task-complete-check"><span className="sr-only">{subtask.done ? 'Desmarcar' : 'Concluir'} subtarefa {subtask.text}</span><input type="checkbox" checked={subtask.done} disabled={busy !== null} onChange={() => onToggle(task, subtask)} /></label> : <Icon name={subtask.done ? 'check' : 'clock'} size={15} />}
      {canEdit ? <input className="task-subtask-input" aria-label={`Texto da subtarefa ${subtask.text}`} value={draft} maxLength={200} disabled={busy !== null} onChange={(event) => setDraft(event.target.value)} onBlur={() => { void saveText(); }} onKeyDown={handleKeyDown} /> : <span>{subtask.text}</span>}
      {busy === `subtask:${task.id}:${subtask.id}` && <span className="button-spinner dark" aria-label="Salvando subtarefa" />}
    </div>
  );
}
