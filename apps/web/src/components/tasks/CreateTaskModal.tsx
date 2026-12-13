import { useEffect, useId, useState } from 'react';
import type { FormEvent } from 'react';
import type { CreateTaskInput, DealDto, TaskAssigneeDto, TaskPriority, UserDto } from '@avantcrm/contracts';
import { taskGroups, taskPriorities } from '@avantcrm/contracts';
import { apiRequest, errorMessage } from '../../lib/api';
import { Icon } from '../Icon';
import { Sheet } from '../Sheet';

interface CreateTaskModalProps {
  user: UserDto;
  canManage: boolean;
  initialDate: string;
  onClose: () => void;
  onCreate: (input: CreateTaskInput) => Promise<void>;
}

export function CreateTaskModal({ user, canManage, initialDate, onClose, onCreate }: CreateTaskModalProps) {
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [scheduledDate, setScheduledDate] = useState(initialDate);
  const [startTime, setStartTime] = useState('09:00');
  const [duration, setDuration] = useState('1');
  const [priority, setPriority] = useState<TaskPriority>('Média');
  const [group, setGroup] = useState<CreateTaskInput['group']>('Em Execução Hoje');
  const [assigneeId, setAssigneeId] = useState(user.id);
  const [dealId, setDealId] = useState('');
  const [subtasksText, setSubtasksText] = useState('');
  const [members, setMembers] = useState<TaskAssigneeDto[]>([]);
  const [deals, setDeals] = useState<DealDto[]>([]);
  const [metadataLoading, setMetadataLoading] = useState(true);
  const [metadataError, setMetadataError] = useState<string | null>(null);
  const [metadataAttempt, setMetadataAttempt] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const formId = useId();

  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => {
      if (controller.signal.aborted) return;
      setMetadataLoading(true);
      setMetadataError(null);
    });
    const membersRequest = canManage
      ? apiRequest<TaskAssigneeDto[]>('/api/tasks/assignees', { signal: controller.signal })
      : Promise.resolve([]);
    Promise.all([
      apiRequest<DealDto[]>('/api/deals', { signal: controller.signal }),
      membersRequest,
    ]).then(([dealData, assigneeData]) => {
      setDeals(dealData);
      setMembers(assigneeData);
    }).catch((reason: unknown) => {
      if (reason instanceof DOMException && reason.name === 'AbortError') return;
      setMetadataError(errorMessage(reason));
    }).finally(() => {
      if (!controller.signal.aborted) setMetadataLoading(false);
    });
    return () => controller.abort();
  }, [canManage, metadataAttempt]);

  const assignees = [
    { id: user.id, name: user.name, initials: user.initials, color: user.color },
    ...members.filter((member) => member.id !== user.id),
  ];

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const subtasks = subtasksText.split('\n').map((text) => text.trim()).filter(Boolean).map((text) => ({ text }));
    if (subtasks.length > 20) { setError('Informe no máximo 20 subtarefas iniciais.'); return; }
    if (subtasks.some((subtask) => subtask.text.length > 200)) { setError('Cada subtarefa deve ter no máximo 200 caracteres.'); return; }
    const durationHours = Number(duration);
    if (!Number.isFinite(durationHours) || durationHours < 0.5 || durationHours > 12) { setError('Informe uma duração entre 30 minutos e 12 horas.'); return; }
    const [hours = 0, minutes = 0] = startTime.split(':').map(Number);
    const startHour = hours + minutes / 60;
    if (startHour + durationHours > 24) { setError('A hora de início e a duração devem terminar até meia-noite.'); return; }
    const input: CreateTaskInput = {
      title: title.trim(),
      notes: notes.trim(),
      scheduledDate,
      startHour,
      durationHours,
      priority,
      group,
      assigneeId,
      dealId: dealId || null,
      subtasks,
    };
    setSubmitting(true);
    setError(null);
    try {
      await onCreate(input);
    } catch (reason) {
      setError(errorMessage(reason));
      setSubmitting(false);
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title="Agendar nova tarefa"
      subtitle="Planeje a atividade e acompanhe a execução no cronograma."
      width="lg"
      dismissDisabled={submitting}
      footer={(
        <>
          <button type="button" className="button button-secondary" onClick={onClose} disabled={submitting}>Cancelar</button>
          <button type="submit" form={formId} className="button button-primary" disabled={submitting || metadataLoading}>{submitting ? <><span className="button-spinner" aria-hidden="true" />Agendando…</> : <><Icon name="plus" size={15} aria-hidden="true" />Agendar tarefa</>}</button>
        </>
      )}
    >
      <form id={formId} className="task-create-form" onSubmit={(event) => { void handleSubmit(event); }}>
        {metadataLoading && <p className="task-form-status" role="status"><span className="button-spinner dark" />Carregando responsáveis e negócios…</p>}
        {metadataError && <div className="inline-error" role="alert"><span>{metadataError} Você ainda pode criar uma tarefa sem vínculo.</span><button type="button" onClick={() => setMetadataAttempt((value) => value + 1)}>Tentar novamente</button></div>}
        {error && <div className="form-error" role="alert"><Icon name="warning" size={17} /><span>{error}</span></div>}

        <label className="field"><span>O que precisa ser feito?</span><input className="text-input" required minLength={3} maxLength={160} value={title} disabled={submitting} onChange={(event) => setTitle(event.target.value)} placeholder="Título da tarefa" /></label>
        <label className="field"><span>Descrição</span><textarea className="text-input" rows={3} maxLength={2000} value={notes} disabled={submitting} onChange={(event) => setNotes(event.target.value)} placeholder="Contexto, objetivo e informações importantes" /></label>

        {canManage ? <label className="field"><span>Responsável</span><select className="text-input" required value={assigneeId} disabled={submitting || metadataLoading} onChange={(event) => setAssigneeId(event.target.value)}>{assignees.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select></label> : <div className="task-current-assignee"><span className="task-avatar" style={{ backgroundColor: user.color }} aria-hidden="true">{user.initials}</span><div><span>Responsável</span><strong>{user.name} (você)</strong></div></div>}

        <div className="task-form-grid task-form-grid-three">
          <label className="field"><span>Data</span><input className="text-input" type="date" required value={scheduledDate} disabled={submitting} onChange={(event) => setScheduledDate(event.target.value)} /></label>
          <label className="field"><span>Hora de início</span><input className="text-input" type="time" step={1800} required value={startTime} disabled={submitting} onChange={(event) => setStartTime(event.target.value)} /></label>
          <label className="field"><span>Duração (horas)</span><input className="text-input" type="number" min={0.5} max={12} step={0.5} required value={duration} disabled={submitting} onChange={(event) => setDuration(event.target.value)} /></label>
        </div>
        <div className="task-form-grid">
          <label className="field"><span>Prioridade</span><select className="text-input" value={priority} disabled={submitting} onChange={(event) => setPriority(event.target.value as TaskPriority)}>{taskPriorities.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
          <label className="field"><span>Grupo</span><select className="text-input" value={group} disabled={submitting} onChange={(event) => setGroup(event.target.value as CreateTaskInput['group'])}>{taskGroups.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
        </div>
        <label className="field"><span>Negócio vinculado (opcional)</span><select className="text-input" value={dealId} disabled={submitting || metadataLoading || !deals.length} onChange={(event) => setDealId(event.target.value)}><option value="">Sem negócio vinculado</option>{deals.map((deal) => <option key={deal.id} value={deal.id}>{deal.title}</option>)}</select>{!metadataLoading && !deals.length && !metadataError && <span className="field-hint">Nenhum negócio disponível no seu escopo.</span>}</label>
        <label className="field"><span>Subtarefas iniciais (opcional)</span><textarea className="text-input" rows={3} value={subtasksText} disabled={submitting} onChange={(event) => setSubtasksText(event.target.value)} placeholder={'Uma subtarefa por linha'} /><span className="field-hint">Até 20 itens, com 200 caracteres cada.</span></label>

      </form>
    </Sheet>
  );
}
