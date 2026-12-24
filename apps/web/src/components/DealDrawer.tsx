"use client";

import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { ChecklistItemDto, DealDto, FunnelDto, ProductDto } from '@avantcrm/contracts';
import { apiRequest, errorMessage } from '../lib/api';
import { formatCurrency, formatDate } from '../lib/format';
import { Sheet } from './Sheet';
import { Icon } from './Icon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Progress } from '@/components/ui/progress';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { cn } from '../lib/utils';

function formatCompanyDocument(company: { documentType: string | null; cnpj: string | null; cpf: string | null; segment?: string }): string {
  if (company.documentType === 'CNPJ' && company.cnpj) {
    const clean = company.cnpj.replace(/\D/g, '');
    return clean.length === 14
      ? `${clean.slice(0, 2)}.${clean.slice(2, 5)}.${clean.slice(5, 8)}/${clean.slice(8, 12)}-${clean.slice(12, 14)}`
      : company.cnpj;
  }
  if (company.documentType === 'CPF' && company.cpf) {
    const clean = company.cpf.replace(/\D/g, '');
    return clean.length === 11
      ? `${clean.slice(0, 3)}.${clean.slice(3, 6)}.${clean.slice(6, 9)}-${clean.slice(9, 11)}`
      : company.cpf;
  }
  return '';
}

export interface GuardFailure {
  dealId: string;
  targetStageId: string | null;
  missing: ChecklistItemDto[];
  nonce: number;
}

interface DealDrawerProps {
  deal: DealDto;
  funnel: FunnelDto;
  busy: string | null;
  guard: GuardFailure | null;
  mutationError: string | null;
  canArchive: boolean;
  canAddDetails: boolean;
  onClose: () => void;
  onUpdated: (deal: DealDto) => void;
  onMutationStart: (key: string) => boolean;
  onMutationEnd: () => void;
  onMove: (deal: DealDto, targetStageId: string) => Promise<void>;
  onChecklist: (deal: DealDto, key: string, done: boolean) => Promise<void>;
  onOutcome: (deal: DealDto, status: 'WON' | 'LOST' | 'ARCHIVED') => Promise<void>;
}

const outcomeLabels = { OPEN: 'Em andamento', WON: 'Ganho', LOST: 'Perdido', ARCHIVED: 'Arquivado' } as const;

const statusColors: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  open: 'default',
  won: 'default',
  lost: 'destructive',
  archived: 'secondary',
};

export function DealDrawer({
  deal,
  funnel,
  busy,
  guard,
  mutationError,
  canArchive,
  canAddDetails,
  onClose,
  onUpdated,
  onMutationStart,
  onMutationEnd,
  onMove,
  onChecklist,
  onOutcome,
}: DealDrawerProps) {
  const currentStage = funnel.stages.find((stage) => stage.id === deal.stageId);
  const completedChecklist = deal.checklist.filter((item) => item.done).length;
  const orderedStages = [...funnel.stages].sort((a, b) => a.position - b.position);
  const activeGuard = guard?.dealId === deal.id ? guard : null;
  const [noteText, setNoteText] = useState('');
  const [productCatalog, setProductCatalog] = useState<ProductDto[]>([]);
  const [productId, setProductId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [catalogLoading, setCatalogLoading] = useState(canAddDetails);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogAttempt, setCatalogAttempt] = useState(0);
  const [detailBusy, setDetailBusy] = useState<'note' | 'product' | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailSuccess, setDetailSuccess] = useState<string | null>(null);
  const guardRef = useRef<HTMLDivElement>(null);
  const mutationBusy = busy !== null || detailBusy !== null;

  useEffect(() => {
    if (activeGuard) {
      guardRef.current?.focus();
    }
  }, [activeGuard]);

  useEffect(() => {
    if (!canAddDetails) return;
    setCatalogLoading(true);
    setCatalogError(null);
    apiRequest<ProductDto[]>('/api/products')
      .then(setProductCatalog)
      .catch((reason) => setCatalogError(errorMessage(reason)))
      .finally(() => setCatalogLoading(false));
  }, [canAddDetails, catalogAttempt]);

  async function addNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!noteText.trim() || mutationBusy || !onMutationStart('detail:note')) return;
    setDetailBusy('note');
    setDetailError(null);
    setDetailSuccess(null);
    try {
      const updated = await apiRequest<DealDto>(`/api/deals/${encodeURIComponent(deal.id)}/notes`, {
        method: 'POST',
        body: { text: noteText.trim() },
      });
      onUpdated(updated);
      setNoteText('');
      setDetailSuccess('Nota adicionada ao negócio.');
    } catch (reason) {
      setDetailError(errorMessage(reason));
    } finally {
      setDetailBusy(null);
      onMutationEnd();
    }
  }

  async function addProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsedQuantity = Number(quantity);
    if (!productId || !Number.isInteger(parsedQuantity) || parsedQuantity < 1 || mutationBusy || !onMutationStart('detail:product')) return;
    setDetailBusy('product');
    setDetailError(null);
    setDetailSuccess(null);
    try {
      const updated = await apiRequest<DealDto>(`/api/deals/${encodeURIComponent(deal.id)}/products`, {
        method: 'POST',
        body: { productId, quantity: parsedQuantity },
      });
      onUpdated(updated);
      setQuantity('1');
      setDetailSuccess('Produto adicionado ao negócio.');
    } catch (reason) {
      setDetailError(errorMessage(reason));
    } finally {
      setDetailBusy(null);
      onMutationEnd();
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={deal.title}
      subtitle={`${deal.id} · ${funnel.name}`}
      testId="deal-drawer"
      width="md"
      dismissDisabled={mutationBusy}
    >
      <div className="flex items-center gap-2">
        <Badge variant={statusColors[deal.status.toLowerCase()] ?? 'outline'}>
          <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
            <span className="animate-ping absolute inset-0 h-full w-full rounded-full bg-current opacity-75" />
            <span className="relative flex h-full w-full rounded-full bg-current" />
          </span>
          {outcomeLabels[deal.status]}
        </Badge>
        <span>{currentStage?.name ?? 'Etapa não encontrada'}</span>
      </div>

      {activeGuard && (
        <div
          className="flex items-start gap-3 p-4 bg-destructive/10 border border-destructive/20 rounded-lg"
          data-testid="guard-error"
          role="alert"
          tabIndex={-1}
          ref={guardRef}
        >
          <Icon name="warning" size={20} className="text-destructive shrink-0" />
          <div className="flex-1">
            <strong>Avanço bloqueado pelo Stage Guard</strong>
            <p className="mt-1">
              Conclua os requisitos obrigatórios antes de entrar em{' '}
              <b>
                {orderedStages.find((stage) => stage.id === activeGuard.targetStageId)?.name ?? 'etapa selecionada'}
              </b>
              . O negócio permaneceu em {currentStage?.name ?? 'etapa atual'}.
            </p>
            {activeGuard.missing.length > 0 ? (
              <ul className="mt-2 space-y-1">
                {activeGuard.missing.map((item) => (
                  <li key={item.key} className="flex items-center gap-2">
                    <Icon name="x-circle" size={14} className="text-destructive" />
                    {item.label}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">
                O servidor não detalhou os requisitos ausentes. Revise o checklist antes de tentar novamente.
              </p>
            )}
          </div>
        </div>
      )}

      {mutationError && (
        <div className="flex items-center gap-2 p-3 bg-destructive/10 border border-destructive/20 rounded-lg text-destructive" role="alert">
          <Icon name="warning" size={17} />
          <span>{mutationError}</span>
        </div>
      )}

      {detailError && (
        <div className="flex items-center gap-2 p-3 bg-destructive/10 border border-destructive/20 rounded-lg text-destructive" role="alert">
          <Icon name="warning" size={17} />
          <span>{detailError}</span>
        </div>
      )}

      {detailSuccess && (
        <div className="flex items-center gap-2 p-3 bg-success/10 border border-success/20 rounded-lg text-success" role="status">
          <Icon name="check" size={17} />
          <span>{detailSuccess}</span>
        </div>
      )}

      <section className="space-y-4" aria-labelledby="deal-overview-title">
        <div className="flex items-center justify-between">
          <h3 id="deal-overview-title" className="text-lg font-medium">Resumo do negócio</h3>
          <Badge variant="outline">{deal.finStatus}</Badge>
        </div>
        <strong className="text-2xl font-bold">{formatCurrency(deal.valueCents, true)}</strong>
        <dl className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <dt className="text-muted-foreground">Responsável</dt>
            <dd>{deal.ownerName}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Dias parado</dt>
            <dd>{deal.stalledDays === 0 ? 'Em dia' : `${deal.stalledDays} dias`}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Etapa atual</dt>
            <dd>{currentStage?.name ?? deal.stageId}</dd>
          </div>
        </dl>
      </section>

      <section className="space-y-4" aria-labelledby="deal-contact-title">
        <div className="flex items-center justify-between">
          <h3 id="deal-contact-title" className="text-lg font-medium">Contato e empresa</h3>
          <Badge variant={deal.contact.type === 'Cliente' ? 'default' : 'secondary'}>
            {deal.contact.type}
          </Badge>
        </div>
        <div className="flex items-center gap-3">
          <Avatar className="h-12 w-12">
            <AvatarFallback>
              {deal.contact.name
                .split(/\s+/)
                .slice(0, 2)
                .map((part) => part.charAt(0))
                .join('')}
            </AvatarFallback>
          </Avatar>
          <div>
            <strong className="block">{deal.contact.name}</strong>
            <span className="text-sm text-muted-foreground">{deal.contact.roleTitle}</span>
          </div>
        </div>
        {deal.contact.company ? (
          <div className="flex items-center gap-3 mt-3">
            <Icon name="building" size={16} className="text-muted-foreground" />
            <div>
              <strong className="block">{deal.contact.company.razao}</strong>
              <span className="text-sm text-muted-foreground">
                {deal.contact.company.segment} · {formatCompanyDocument(deal.contact.company)}
              </span>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-3 mt-3">
            <Icon name="building" size={16} className="text-muted-foreground" />
            <div>
              <strong className="block">Contato PF (sem empresa vinculada)</strong>
            </div>
          </div>
        )}
        <div className="flex gap-4 mt-3 text-sm">
          <a href={`mailto:${deal.contact.email}`} className="flex items-center gap-1 text-muted-foreground hover:text-foreground transition-colors">
            <Icon name="mail" size={14} />
            {deal.contact.email}
          </a>
          <a href={`tel:${deal.contact.phone.replace(/\D/g, '')}`} className="flex items-center gap-1 text-muted-foreground hover:text-foreground transition-colors">
            <Icon name="phone" size={14} />
            {deal.contact.phone}
          </a>
        </div>
        {deal.contactId && (
          <Link
            to={`/contacts?contato=${encodeURIComponent(deal.contactId)}`}
            className="mt-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            Ver perfil do contato
            <Icon name="external" size={13} />
          </Link>
        )}
      </section>

      <section className="space-y-4" aria-labelledby="deal-products-title">
        <div className="flex items-center justify-between">
          <div>
            <h3 id="deal-products-title" className="text-lg font-medium">Produtos e serviços</h3>
            <p className="text-sm text-muted-foreground">Itens vinculados a este negócio.</p>
          </div>
          <span className="text-sm text-muted-foreground">{deal.products.length}</span>
        </div>
        {deal.products.length ? (
          <ul className="space-y-3">
            {deal.products.map((product) => (
              <li key={product.id} className="flex items-center justify-between p-3 border rounded-lg bg-muted/30">
                <div className="flex flex-col">
                  <strong>{product.name}</strong>
                  <span className="text-sm text-muted-foreground">
                    {product.quantity} {product.quantity === 1 ? 'unidade' : 'unidades'} × {formatCurrency(product.priceCents, true)}
                  </span>
                </div>
                <div className="flex flex-col items-end">
                  <strong>{formatCurrency(product.priceCents * product.quantity, true)}</strong>
                  <span className="text-xs text-muted-foreground">Subtotal</span>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-center text-muted-foreground py-4">Nenhum produto ou serviço vinculado.</p>
        )}
        {canAddDetails && (
          <>
            {catalogLoading && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
                <span className="animate-spin h-4 w-4 border-2 border-primary border-t-transparent rounded-full" aria-hidden="true" />
                Carregando catálogo de produtos…
              </div>
            )}
            {catalogError && (
              <div className="flex items-center justify-between p-3 bg-destructive/10 border border-destructive/20 rounded-lg text-destructive" role="alert">
                <span>{catalogError}</span>
                <Button variant="ghost" size="sm" onClick={() => setCatalogAttempt((current) => current + 1)}>
                  Tentar novamente
                </Button>
              </div>
            )}
            {!catalogLoading && !catalogError && !productCatalog.length && (
              <p className="text-center text-muted-foreground py-4">Nenhum produto ativo disponível no catálogo.</p>
            )}
            {productCatalog.length > 0 && (
              <form className="space-y-3" onSubmit={(event) => { void addProduct(event); }}>
                <div className="space-y-1.5">
                  <Label className="text-sm font-medium text-muted-foreground">Produto ou serviço</Label>
                  <Select value={productId} onValueChange={(v) => setProductId(v)} disabled={mutationBusy}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione um produto" />
                    </SelectTrigger>
                    <SelectContent>
                      {productCatalog.map((product) => (
                        <SelectItem key={product.id} value={product.id}>
                          {product.name} — {formatCurrency(product.priceCents, true)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-sm font-medium text-muted-foreground">Quantidade</Label>
                  <Input
                    type="number"
                    min={1}
                    step={1}
                    value={quantity}
                    onChange={(event) => setQuantity(event.target.value)}
                    disabled={mutationBusy}
                    required
                  />
                </div>
                <Button variant="outline" size="sm" type="submit" disabled={mutationBusy}>
                  <Icon name="plus" size={14} className="mr-1" />
                  {detailBusy === 'product' ? 'Adicionando…' : 'Adicionar'}
                </Button>
              </form>
            )}
          </>
        )}
      </section>

      <section className="space-y-4" aria-labelledby="deal-notes-title">
        <div className="flex items-center justify-between">
          <div>
            <h3 id="deal-notes-title" className="text-lg font-medium">Notas do negócio</h3>
            <p className="text-sm text-muted-foreground">Contexto comercial registrado pela equipe.</p>
          </div>
          <span className="text-sm text-muted-foreground">{deal.notes.length}</span>
        </div>
        {deal.notes.length ? (
          <ol className="space-y-4">
            {[...deal.notes].reverse().map((note) => (
              <li key={note.id} className="space-y-1">
                <div className="flex items-center gap-2 text-sm">
                  <strong>{note.author}</strong>
                  <time dateTime={note.at} className="text-muted-foreground">{formatDate(note.at)}</time>
                </div>
                <p>{note.text}</p>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-center text-muted-foreground py-4">Nenhuma nota registrada neste negócio.</p>
        )}
        {canAddDetails && (
          <form className="space-y-3 mt-4" onSubmit={(event) => { void addNote(event); }}>
            <div className="space-y-1.5">
              <Label className="text-sm font-medium text-muted-foreground">Nova nota</Label>
              <Textarea
                required
                maxLength={2000}
                value={noteText}
                onChange={(event) => setNoteText(event.target.value)}
                disabled={mutationBusy}
                placeholder="Registre um alinhamento, decisão ou próximo passo"
                rows={3}
              />
            </div>
            <Button variant="outline" size="sm" type="submit" disabled={mutationBusy || !noteText.trim()}>
              <Icon name="plus" size={14} className="mr-1" />
              {detailBusy === 'note' ? 'Adicionando…' : 'Adicionar nota'}
            </Button>
          </form>
        )}
      </section>

      <section className="space-y-4" aria-labelledby="deal-checklist-title">
        <div className="flex items-center justify-between">
          <div>
            <h3 id="deal-checklist-title" className="text-lg font-medium">Checklist do negócio</h3>
            <p className="text-sm text-muted-foreground">Requisitos concluídos ficam registrados no histórico.</p>
          </div>
          <span className="text-sm text-muted-foreground">{completedChecklist}/{deal.checklist.length}</span>
        </div>
        {deal.checklist.length > 0 && (
          <Progress
            value={(completedChecklist / deal.checklist.length) * 100}
            max={deal.checklist.length}
            className="h-2"
            aria-label="Progresso do checklist"
          />
        )}
        {deal.checklist.length ? (
          <div className="space-y-2">
            {deal.checklist.map((item) => (
              <label
                key={item.key}
                className={cn(
                  'flex items-center gap-2 p-2 rounded-lg transition-colors',
                  item.done ? 'bg-muted/50' : 'hover:bg-muted/50'
                )}
              >
                <Checkbox
                  data-testid={`checklist-${item.key}`}
                  checked={item.done}
                  disabled={mutationBusy || deal.status !== 'OPEN'}
                  onCheckedChange={(checked: boolean) => { void onChecklist(deal, item.key, checked); }}
                />
                <span className="flex-1">{item.label}</span>
                {busy === `checklist:${item.key}` && <span className="animate-spin h-4 w-4 border-2 border-primary border-t-transparent rounded-full" aria-hidden="true" />}
              </label>
            ))}
          </div>
        ) : (
          <p className="text-center text-muted-foreground py-4">Nenhum item de checklist foi cadastrado para este negócio.</p>
        )}
      </section>

      {deal.status === 'OPEN' && (
        <section className="space-y-4" aria-labelledby="deal-move-title">
          <div className="flex items-center justify-between">
            <div>
              <h3 id="deal-move-title" className="text-lg font-medium">Mover no funil</h3>
              <p className="text-sm text-muted-foreground">Movimentos livres respeitam os requisitos da etapa de entrada.</p>
            </div>
          </div>
          <div className="space-y-3">
            {orderedStages.map((stage, index) => {
              const current = stage.id === deal.stageId;
              const requirements = stage.reqs.map((key) => {
                const item = deal.checklist.find((checklistItem) => checklistItem.key === key);
                return { key, label: item?.label ?? key, met: item?.done ?? false };
              });
              return (
                <div
                  key={stage.id}
                  className={cn(
                    'flex items-center gap-3 p-3 rounded-lg border transition-colors',
                    current ? 'bg-primary/5 border-primary' : 'border-border hover:bg-muted/50'
                  )}
                >
                  <span className="w-8 text-sm text-muted-foreground text-center" aria-hidden="true">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <div className="flex-1 space-y-2">
                    <div className="flex items-center gap-2">
                      <strong>{stage.name}</strong>
                      {current && <Badge variant="secondary" className="text-xs">Atual</Badge>}
                    </div>
                    {requirements.length > 0 ? (
                      <ul className="space-y-1" aria-label={`Requisitos para ${stage.name}`}>
                        {requirements.map((requirement) => (
                          <li
                            key={requirement.key}
                            className={cn(
                              'flex items-center gap-1.5 text-sm',
                              requirement.met ? 'text-success' : 'text-muted-foreground'
                            )}
                          >
                            <Icon name={requirement.met ? 'check' : 'clock'} size={12} />
                            <span>{requirement.label}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-sm text-muted-foreground">Entrada livre, sem requisitos.</p>
                    )}
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    type="button"
                    data-testid={`move-to-${stage.id}`}
                    disabled={current || mutationBusy}
                    onClick={() => { void onMove(deal, stage.id); }}
                  >
                    {busy === `move:${stage.id}` ? (
                      <span className="animate-spin h-4 w-4 border-2 border-current border-t-transparent rounded-full" aria-hidden="true" />
                    ) : current ? (
                      <Icon name="check" size={14} />
                    ) : (
                      <Icon name="arrow-right" size={14} />
                    )}
                    {current ? 'Etapa atual' : 'Mover'}
                  </Button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {deal.status === 'OPEN' && (
        <section className="space-y-4" aria-labelledby="deal-outcome-title">
          <div className="flex items-center justify-between">
            <div>
              <h3 id="deal-outcome-title" className="text-lg font-medium">Encerrar negócio</h3>
              <p className="text-sm text-muted-foreground">O resultado será adicionado ao histórico.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              disabled={mutationBusy}
              onClick={() => { void onOutcome(deal, 'WON'); }}
            >
              <Icon name="trophy" size={15} className="mr-1" />
              {busy === 'outcome:WON' ? 'Registrando…' : 'Marcar como ganho'}
            </Button>
            <Button
              variant="outline"
              type="button"
              disabled={mutationBusy}
              onClick={() => { void onOutcome(deal, 'LOST'); }}
            >
              <Icon name="x-circle" size={15} className="mr-1" />
              {busy === 'outcome:LOST' ? 'Registrando…' : 'Marcar como perdido'}
            </Button>
            {canArchive && (
              <Button
                variant="ghost"
                type="button"
                disabled={mutationBusy}
                onClick={() => { void onOutcome(deal, 'ARCHIVED'); }}
              >
                <Icon name="archive" size={15} className="mr-1" />
                {busy === 'outcome:ARCHIVED' ? 'Registrando…' : 'Arquivar'}
              </Button>
            )}
          </div>
        </section>
      )}

      <section className="space-y-4" aria-labelledby="deal-history-title">
        <div className="flex items-center justify-between">
          <div>
            <h3 id="deal-history-title" className="text-lg font-medium">Histórico</h3>
            <p className="text-sm text-muted-foreground">Registro de atividades em ordem cronológica.</p>
          </div>
          <span className="text-sm text-muted-foreground">{deal.history.length}</span>
        </div>
        {deal.history.length ? (
          <ol className="space-y-4" data-testid="deal-history">
            {[...deal.history].reverse().map((entry) => (
              <li key={entry.id} className="relative pl-4 border-l border-primary/20">
                <span className="absolute left-0 top-0 bottom-0 w-1 bg-primary rounded-r" aria-hidden="true" />
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <strong>{entry.summary}</strong>
                    <time dateTime={entry.at} className="text-sm text-muted-foreground">{formatDate(entry.at)}</time>
                  </div>
                  <p>{entry.detail}</p>
                  <span className="text-sm text-muted-foreground">{entry.actor} · {entry.actorRole}</span>
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-center text-muted-foreground py-4">Nenhum registro no histórico.</p>
        )}
      </section>
    </Sheet>
  );
}