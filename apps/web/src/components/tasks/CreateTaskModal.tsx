"use client";
import { useEffect, useId, useState } from 'react';
import type { FormEvent } from 'react';
import type { CreateTaskInput, DealDto, TaskAssigneeDto, TaskPriority, UserDto } from '@avantcrm/contracts';
import { taskGroups, taskPriorities } from '@avantcrm/contracts';
import { apiRequest, errorMessage } from '../../lib/api';
import { Icon } from '../Icon';
import { Sheet } from '../Sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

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
          <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={submitting}>Cancelar</Button>
          <Button type="submit" form={formId} size="sm" disabled={submitting || metadataLoading}>{submitting ? <><span className="inline-block w-3 h-3 border-2 border-current border-right-transparent rounded-full animate-[spin_700ms_linear_infinite]" aria-hidden="true" />Agendando…</> : <><Icon name="plus" size={15} aria-hidden="true" className="mr-1" />Agendar tarefa</>}</Button>
        </>
      )}
    >
      <form id={formId} className="grid gap-3" onSubmit={(event) => { void handleSubmit(event); }}>
        {metadataLoading && <p className="flex items-center gap-2 text-xs text-muted-foreground" role="status"><span className="inline-block w-3 h-3 border-2 border-current border-right-transparent rounded-full animate-[spin_700ms_linear_infinite]" aria-hidden="true" />Carregando responsáveis e negócios…</p>}
        {metadataError && (
          <div className="flex items-center gap-2 rounded-lg border border-destructive/20 bg-destructive/10 p-2 text-destructive" role="alert">
            <span className="text-xs">{metadataError} Você ainda pode criar uma tarefa sem vínculo.</span>
            <button type="button" onClick={() => setMetadataAttempt((value) => value + 1)} className="ml-auto text-xs font-semibold underline underline-offset-4 hover:text-destructive">Tentar novamente</button>
          </div>
        )}
        {error && (
          <div className="flex items-center gap-2 rounded-lg border border-destructive/20 bg-destructive/10 p-2 text-destructive" role="alert">
            <Icon name="warning" size={17} />
            <span className="text-xs">{error}</span>
          </div>
        )}

        <div className="grid gap-2">
          <Label className="text-xs font-medium text-muted-foreground">O que precisa ser feito?</Label>
          <Input required minLength={3} maxLength={160} value={title} disabled={submitting} onChange={(event) => setTitle(event.target.value)} placeholder="Título da tarefa" />
        </div>
        <div className="grid gap-2">
          <Label className="text-xs font-medium text-muted-foreground">Descrição</Label>
          <Textarea rows={3} maxLength={2000} value={notes} disabled={submitting} onChange={(event) => setNotes(event.target.value)} placeholder="Contexto, objetivo e informações importantes" />
        </div>

        {canManage ? (
          <div className="grid gap-2">
            <Label className="text-xs font-medium text-muted-foreground">Responsável</Label>
            <Select value={assigneeId} disabled={submitting || metadataLoading} onValueChange={setAssigneeId} required>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {assignees.map((member) => (
                  <SelectItem key={member.id} value={member.id}>{member.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : (
          <div className="rounded border border-border bg-background p-2">
            <div className="flex items-center gap-2">
              <span className="inline-grid place-items-center w-4 h-4 rounded-full text-xs font-bold text-white" style={{ backgroundColor: user.color }}>{user.initials}</span>
              <div className="grid gap-0.5">
                <span className="text-[11px] text-muted-foreground">Responsável</span>
                <strong className="text-xs font-semibold text-ink-950">{user.name} (você)</strong>
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-3 gap-2">
          <div className="grid gap-2">
            <Label className="text-xs font-medium text-muted-foreground">Data</Label>
            <Input type="date" required value={scheduledDate} disabled={submitting} onChange={(event) => setScheduledDate(event.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label className="text-xs font-medium text-muted-foreground">Hora de início</Label>
            <Input type="time" step={1800} required value={startTime} disabled={submitting} onChange={(event) => setStartTime(event.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label className="text-xs font-medium text-muted-foreground">Duração (horas)</Label>
            <Input type="number" min={0.5} max={12} step={0.5} required value={duration} disabled={submitting} onChange={(event) => setDuration(event.target.value)} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="grid gap-2">
            <Label className="text-xs font-medium text-muted-foreground">Prioridade</Label>
            <Select value={priority} disabled={submitting} onValueChange={(value) => setPriority(value as TaskPriority)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {taskPriorities.map((item) => (
                  <SelectItem key={item} value={item}>{item}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <Label className="text-xs font-medium text-muted-foreground">Grupo</Label>
            <Select value={group} disabled={submitting} onValueChange={(value) => setGroup(value as CreateTaskInput['group'])}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {taskGroups.map((item) => (
                  <SelectItem key={item} value={item}>{item}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="grid gap-2">
          <Label className="text-xs font-medium text-muted-foreground">Negócio vinculado (opcional)</Label>
          <Select
            value={dealId}
            disabled={submitting || metadataLoading || !deals.length}
            onValueChange={setDealId}
          >
            <SelectTrigger><SelectValue placeholder="Sem negócio vinculado" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__none__">Sem negócio vinculado</SelectItem>
              {deals.map((deal) => (
                <SelectItem key={deal.id} value={deal.id}>{deal.title}</SelectItem>
              ))}
              {!metadataLoading && !deals.length && !metadataError && <span className="px-2 py-1 text-muted-foreground">Nenhum negócio disponível no seu escopo.</span>}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-2">
          <Label className="text-xs font-medium text-muted-foreground">Subtarefas iniciais (opcional)</Label>
          <Textarea rows={3} value={subtasksText} disabled={submitting} onChange={(event) => setSubtasksText(event.target.value)} placeholder="Uma subtarefa por linha" />
          <span className="text-xs text-muted-foreground">Até 20 itens, com 200 caracteres cada.</span>
        </div>
      </form>
    </Sheet>
  );
}
