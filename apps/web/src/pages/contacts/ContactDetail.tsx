"use client";

import { useState } from 'react';
import type { CompanyDto, ContactDto, ContactProfileDto, TouchChannel, UpdateContactInput } from '@avantcrm/contracts';
import { contactOrigins, formatDocument } from '@avantcrm/contracts';
import { Link } from 'react-router-dom';
import { Icon } from '../../components/Icon';
import { apiRequest, errorMessage, fieldErrorsOf } from '../../lib/api';
import { updateContactSchema } from '@avantcrm/contracts';
import { FieldError, validateForm } from '../../components/FieldErrors';
import { digits, docOf, followLabel, lastTouchLabel, moneyCents } from './ContactsList';
import { FollowUpList } from '../../components/ai/FollowUpList';
import { useAuth } from '../../auth/auth-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { cn } from '../../lib/utils';

/* ── Split-view fiel à imagem do protótipo ────────────────────────────────
   Cabeçalho fixo (avatar, nome, cargo, documento) + 5 ações circulares +
   DADOS · EMPRESA · NEGÓCIOS · HISTÓRICO · PRÓXIMO FOLLOW-UP · EDITAR/
   EXCLUIR. Edição inline no mesmo painel (salva via PATCH real). Toque é
   registrado no backend (POST touches) — ÚLTIMO nunca é mock. */
export interface ContactDetailProps {
  contact: ContactDto;
  profile: ContactProfileDto | null;
  profileError: string | null;
  companies: CompanyDto[];
  ownerOptions: { id: string; name: string }[];
  canEdit: boolean;
  canDelete: boolean;
  onClose: () => void;
  onSaved: (contact: ContactDto) => void;
  onDelete: () => void;
  onToast: (message: string) => void;
  onRecordTouch: (contact: ContactDto, channel: TouchChannel) => Promise<void>;
}

function waHref(phone: string): string {
  return `https://wa.me/${digits(phone)}`;
}

export function ContactDetail({
  contact,
  profile,
  profileError,
  companies,
  ownerOptions,
  canEdit,
  canDelete,
  onClose,
  onSaved,
  onDelete,
  onToast,
  onRecordTouch,
}: ContactDetailProps) {
  const { user } = useAuth();
  const canUseAi = user?.role?.dataScope === 'ALL' || user?.role?.dataScope === 'TEAM';
  const [editing, setEditing] = useState(false);
  const [calCursor, setCalCursor] = useState(() => new Date());

  const deals = profile?.deals ?? [];
  const follow = followLabel(contact);

  async function touch(channel: TouchChannel) {
    await onRecordTouch(contact, channel);
    if (channel === 'WhatsApp') window.open(waHref(contact.phone), '_blank', 'noopener,noreferrer');
  }

  const displayInitials = contact.name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join('');

  return (
    <>
      <div className="fixed inset-0 bg-black/40 backdrop-blur-sm" aria-hidden="true" onClick={onClose} />
      <aside className="fixed inset-y-0 right-0 z-50 w-full max-w-2xl bg-background shadow-xl flex flex-col h-full" role="dialog" aria-modal="true" aria-label="Detalhe do contato">
      <div className="flex items-start justify-between p-4 border-b">
        <div className="flex items-center gap-4 min-w-0 flex-1">
          <Avatar className="h-14 w-14 shrink-0">
            <AvatarFallback className="text-lg">{displayInitials}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-lg font-semibold">{contact.name}</h2>
              <span className="text-sm text-muted-foreground">{contact.roleTitle}</span>
            </div>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <span className="font-mono">{docOf(contact)?.formatted ?? '—'}</span>
            </div>
          </div>
        </div>
        {!editing && (
          <div className="flex items-center gap-2 shrink-0">
            <a
              className="p-2 rounded-full bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
              href={waHref(contact.phone)}
              target="_blank"
              rel="noreferrer"
              title="WhatsApp"
              aria-label="WhatsApp"
              onClick={() => touch('WhatsApp')}
            >
              <Icon name="whatsapp" size={18} />
            </a>
            <a
              className="p-2 rounded-full bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
              href={`tel:${digits(contact.phone)}`}
              title="Ligar"
              aria-label="Ligar"
              onClick={() => touch('Ligação')}
            >
              <Icon name="phone" size={18} />
            </a>
            {contact.email ? (
              <a
                className="p-2 rounded-full bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
                href={`mailto:${contact.email}`}
                title="E-mail"
                aria-label="E-mail"
                onClick={() => touch('E-mail')}
              >
                <Icon name="mail" size={18} />
              </a>
            ) : (
              <button
                type="button"
                className="p-2 rounded-full bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
                title="E-mail"
                aria-label="E-mail"
                onClick={() => onToast('Contato sem e-mail cadastrado.')}
              >
                <Icon name="mail" size={18} />
              </button>
            )}
            <button
              type="button"
              className="p-2 rounded-full bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
              title="Nota"
              aria-label="Nota"
              onClick={() => touch('Nota')}
            >
              <Icon name="file" size={18} />
            </button>
            <button
              type="button"
              className="p-2 rounded-full bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
              title="Agendar follow-up"
              aria-label="Agendar follow-up"
              onClick={() => { touch('Tarefa'); onToast('Follow-up agendado a partir da próxima tarefa do negócio.'); }}
            >
              <Icon name="calendar" size={18} />
            </button>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        <div className="space-y-6">
          {profileError && (
            <div className="flex items-center gap-2 p-3 bg-destructive/10 border border-destructive/20 rounded-lg text-destructive" role="alert">
              {profileError}
            </div>
          )}
          {editing ? (
            <EditForm
              contact={contact}
              companies={companies}
              ownerOptions={ownerOptions}
              onCancel={() => setEditing(false)}
              onSaved={(updated) => { setEditing(false); onSaved(updated); onToast(`Alterações salvas para ${updated.name}.`); }}
            />
          ) : (
            <>
              <section className="space-y-3" aria-label="Dados">
                <h4 className="text-sm font-medium text-muted-foreground uppercase tracking-wider">Dados</h4>
                <dl className="space-y-2">
                  <div className="flex justify-between gap-4">
                    <dt className="text-sm text-muted-foreground shrink-0">Telefone</dt>
                    <dd className="text-sm font-mono tabular-nums text-right">{contact.phone || '—'}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-sm text-muted-foreground shrink-0">E-mail</dt>
                    <dd className="text-sm text-right">{contact.email || '—'}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-sm text-muted-foreground shrink-0">Tipo</dt>
                    <dd className="text-sm text-right flex items-center justify-end gap-1">
                      <span className="w-2 h-2 rounded-full bg-primary" aria-hidden="true" />
                      {contact.type}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-sm text-muted-foreground shrink-0">Responsável</dt>
                    <dd className="text-sm text-right">{contact.ownerName?.trim() ? contact.ownerName : 'Sem responsável'}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-sm text-muted-foreground shrink-0">Origem</dt>
                    <dd className="text-sm text-right">{contact.origin || 'Direto'}</dd>
                  </div>
                </dl>
              </section>

              <section className="space-y-3" aria-label="Empresa">
                <h4 className="text-sm font-medium text-muted-foreground uppercase tracking-wider">Empresa</h4>
                {contact.company ? (
                  <>
                    <p className="font-medium">{contact.company.razao}</p>
                    <p className="text-sm text-muted-foreground">
                      {contact.company.segment}
                      {contact.company.documentType && (contact.company.cnpj ?? contact.company.cpf) && (
                        <>
                          {' · '}
                          <span className="font-mono">{formatDocument(contact.company.documentType, (contact.company.cnpj ?? contact.company.cpf)!)}</span>
                        </>
                      )}
                    </p>
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Pessoa física — sem empresa{' '}
                    {canEdit && (
                      <button type="button" className="text-primary hover:underline" onClick={() => setEditing(true)}>Vincular</button>
                    )}
                  </p>
                )}
              </section>

              <section className="space-y-3" aria-label="Negócios">
                <h4 className="text-sm font-medium text-muted-foreground uppercase tracking-wider">Negócios</h4>
                {!profile ? (
                  <p className="text-sm text-muted-foreground">Carregando negócios…</p>
                ) : deals.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Sem negócios abertos.</p>
                ) : (
                  <div className="space-y-2">
                    {deals.map((deal) => (
                      <Link
                        key={deal.id}
                        to={`/funnel?deal=${encodeURIComponent(deal.id)}`}
                        className="flex items-center justify-between p-3 rounded-lg border hover:bg-muted/50 transition-colors"
                      >
                        <div className="flex items-center gap-3">
                          <div>
                            <p className="font-medium">{deal.title}</p>
                          </div>
                          <span className="text-sm font-mono tabular-nums text-muted-foreground">{moneyCents(deal.valueCents)}</span>
                        </div>
                        <span className="flex items-center gap-1 text-sm">
                          <span className="w-2 h-2 rounded-full bg-primary" aria-hidden="true" />
                          {deal.stageName}
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </section>

              <section className="space-y-3" aria-label="Histórico">
                <h4 className="text-sm font-medium text-muted-foreground uppercase tracking-wider">Histórico</h4>
                <History contact={contact} profile={profile} />
              </section>

              <section className="space-y-3" aria-label="Próximo follow-up">
                <h4 className="text-sm font-medium text-muted-foreground uppercase tracking-wider">Próximo follow-up</h4>
                <dl className="space-y-2">
                  <div className="flex justify-between gap-4">
                    <dt className="text-sm text-muted-foreground shrink-0">Retorno</dt>
                    <dd className={cn('text-sm text-right', follow?.overdue && 'text-destructive')}>
                      {follow ? `${follow.main} · ${follow.sub}` : 'Sem follow-up agendado'}
                    </dd>
                  </div>
                </dl>
                <div className="flex items-center gap-2 pt-2">
                  {canEdit && (
                    <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
                      Editar
                    </Button>
                  )}
                  {canDelete && (
                    <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive hover:bg-destructive/10" onClick={onDelete}>
                      Excluir
                    </Button>
                  )}
                </div>
                <MiniCalendar
                  cursor={calCursor}
                  onPrev={() => setCalCursor((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1))}
                  onNext={() => setCalCursor((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1))}
                  picked={contact.nextFollowUp?.date ?? null}
                />
              </section>

              {canUseAi && (
                <section className="space-y-3" aria-label="Follow-ups automáticos">
                  <h4 className="text-sm font-medium text-muted-foreground uppercase tracking-wider">Follow-ups automáticos</h4>
                  <FollowUpList match={(f) => f.contactId === contact.id} compact />
                </section>
              )}
            </>
          )}
        </div>
      </div>
      <button
        type="button"
        className="absolute top-4 right-4 p-2 rounded-full text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
        aria-label="Fechar detalhe"
        onClick={onClose}
      >
        <Icon name="close" size={16} />
      </button>
    </aside>
    </>
  );
}

/** HISTÓRICO: toque real do contato + movimentos reais dos negócios
 *  (dealHistory do profile). Sem eventos → linha honesta, sem inventário. */
function History({ contact, profile }: { contact: ContactDto; profile: ContactProfileDto | null }) {
  const items: { at: string; cls: string; title: string; sub: string }[] = [];
  if (contact.lastTouch) {
    items.push({
      at: contact.lastTouch.at,
      cls: 'h-call',
      title: contact.lastTouch.channel === 'WhatsApp' ? 'Mensagem de WhatsApp enviada'
        : contact.lastTouch.channel === 'Ligação' ? 'Ligação realizada'
        : contact.lastTouch.channel === 'E-mail' ? 'E-mail enviado'
        : contact.lastTouch.channel,
      sub: lastTouchLabel(contact),
    });
  }
  for (const deal of profile?.deals ?? []) {
    for (const event of (deal.history ?? []).slice(0, 3)) {
      items.push({ at: event.at, cls: 'h-deal', title: event.summary, sub: `${deal.title} · ${event.actor}` });
    }
  }
  items.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  if (!items.length) return <p className="text-sm text-muted-foreground text-center py-4">Sem toque registrado ainda.</p>;
  const fmtDate = (iso: string) => {
    const d = new Date(iso);
    const days = Math.max(0, Math.floor((Date.now() - d.getTime()) / 86_400_000));
    const short = d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '');
    return `${short} · há ${days}d`;
  };
  return (
    <div className="space-y-3">
      {items.slice(0, 8).map((item, i) => (
        <div key={`${item.at}-${i}`} className={cn('space-y-1 p-3 rounded-lg border', item.cls === 'h-call' && 'bg-primary/5', item.cls === 'h-deal' && 'bg-muted/30')}>
          <div className="text-sm font-mono tabular-nums text-muted-foreground">{fmtDate(item.at)}</div>
          <div className="font-medium">{item.title}</div>
          {item.sub && <div className="text-sm text-muted-foreground">{item.sub}</div>}
        </div>
      ))}
    </div>
  );
}

/** Mini-calendário do protótipo: dias com follow-up ganham dot; atrasado em
 *  rust. Sem navegação de filtro — é leitura do próximo retorno. */
function MiniCalendar({ cursor, onPrev, onNext, picked }: { cursor: Date; onPrev: () => void; onNext: () => void; picked: string | null }) {
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const first = new Date(year, month, 1);
  const startDow = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const title = first.toLocaleDateString('pt-BR', { month: 'long' }).replace(/^./, (c) => c.toUpperCase()) + ` de ${year}`;
  const todayIso = new Date().toISOString().slice(0, 10);
  const cells: (number | null)[] = [...Array.from({ length: startDow }, () => null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  const isoOfDay = (day: number) => `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return (
    <div className="mt-4">
      <div className="flex items-center justify-between mb-2">
        <span className="font-medium">{title}</span>
        <div className="flex gap-1">
          <Button variant="ghost" size="icon" aria-label="Mês anterior" onClick={onPrev}>
            <Icon name="chevron-left" size={15} />
          </Button>
          <Button variant="ghost" size="icon" aria-label="Próximo mês" onClick={onNext}>
            <Icon name="chevron-right" size={15} />
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1">
        {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((d, i) => (
          <span key={i} className="text-center text-xs text-muted-foreground py-1">{d}</span>
        ))}
        {cells.map((day, i) => {
          if (day === null) return <span key={i} className="py-2" aria-hidden="true" />;
          const iso = isoOfDay(day);
          const isPicked = iso === picked;
          const isToday = iso === todayIso;
          const overdue = isPicked && iso < todayIso;
          return (
            <span
              key={i}
              className={cn(
                'relative flex h-8 w-8 items-center justify-center text-sm rounded-lg transition-colors',
                isToday && 'bg-primary/10 text-primary font-medium',
                isPicked && 'bg-primary text-primary-foreground',
                overdue && 'bg-destructive text-destructive-foreground'
              )}
              aria-label={iso}
            >
              {day}
              {isPicked && (
                <span
                  className={cn(
                    'absolute bottom-1 w-1.5 h-1.5 rounded-full',
                    overdue ? 'bg-destructive-foreground' : 'bg-primary-foreground'
                  )}
                  aria-hidden="true"
                />
              )}
            </span>
          );
        })}
      </div>
    </div>
  );
}

function EditForm({ contact, companies, ownerOptions, onCancel, onSaved }: {
  contact: ContactDto;
  companies: CompanyDto[];
  ownerOptions: { id: string; name: string }[];
  onCancel: () => void;
  onSaved: (contact: ContactDto) => void;
}) {
  const [name, setName] = useState(contact.name);
  const [roleTitle, setRoleTitle] = useState(contact.roleTitle);
  const [email, setEmail] = useState(contact.email);
  const [phone, setPhone] = useState(contact.phone);
  const [type, setType] = useState<ContactDto['type']>(contact.type);
  const [origin, setOrigin] = useState(contact.origin || 'Direto');
  const [ownerId, setOwnerId] = useState(contact.ownerId);
  const [companyPjId, setCompanyPjId] = useState(contact.companyPjId ?? '');
  const [document, setDocument] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const doc = docOf(contact);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const input: UpdateContactInput = {};
    if (name.trim() !== contact.name) input.name = name.trim();
    if (roleTitle.trim() !== contact.roleTitle) input.roleTitle = roleTitle.trim();
    if (email.trim() !== contact.email) input.email = email.trim();
    if (phone.trim() !== contact.phone) input.phone = phone.trim();
    if (type !== contact.type) input.type = type;
    if (origin !== (contact.origin || 'Direto')) input.origin = origin as UpdateContactInput['origin'];
    if (ownerId !== contact.ownerId) input.ownerId = ownerId;
    if (companyPjId !== (contact.companyPjId ?? '')) input.companyPjId = companyPjId === '' || companyPjId === '__none__' ? null : companyPjId;
    const rawDoc = document.trim();
    if (rawDoc) {
      const d = digits(rawDoc);
      input.document = { type: d.length === 14 ? 'CNPJ' : 'CPF', value: rawDoc };
    }
    if (Object.keys(input).length === 0) { onCancel(); return; }
    const check = validateForm(updateContactSchema, input);
    setFieldErrors(check.fieldErrors);
    if (check.message) { setError(check.message); return; }
    setSaving(true);
    setError(null);
    try {
      onSaved(await apiRequest<ContactDto>(`/api/contacts/${encodeURIComponent(contact.id)}`, { method: 'PATCH', body: check.data ?? input }));
    } catch (reason) {
      setFieldErrors(fieldErrorsOf(reason));
      setError(errorMessage(reason));
      setSaving(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={(e) => { void save(e); }}>
      {error && (
        <div className="flex items-center gap-2 p-3 bg-destructive/10 border border-destructive/20 rounded-lg text-destructive" role="alert">
          {error}
        </div>
      )}
      <div className="space-y-1.5">
        <Label className="text-sm font-medium text-muted-foreground">Nome completo</Label>
        <Input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={saving}
          aria-invalid={!!fieldErrors.name}
        />
        <FieldError errors={fieldErrors} field="name" />
      </div>
      <div className="space-y-1.5">
        <Label className="text-sm font-medium text-muted-foreground">Cargo</Label>
        <Input
          required
          value={roleTitle}
          onChange={(e) => setRoleTitle(e.target.value)}
          disabled={saving}
          aria-invalid={!!fieldErrors.roleTitle}
        />
        <FieldError errors={fieldErrors} field="roleTitle" />
      </div>
      <div className="space-y-1.5">
        <Label className="text-sm font-medium text-muted-foreground">E-mail (opcional)</Label>
        <Input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={saving}
          aria-invalid={!!fieldErrors.email}
        />
        <FieldError errors={fieldErrors} field="email" />
      </div>
      <div className="space-y-1.5">
        <Label className="text-sm font-medium text-muted-foreground">Telefone</Label>
        <Input
          required
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          disabled={saving}
          aria-invalid={!!fieldErrors.phone}
        />
        <FieldError errors={fieldErrors} field="phone" />
      </div>
      <div className="space-y-1.5">
        <Label className="text-sm font-medium text-muted-foreground">
          Documento{doc ? ` (${doc.type} atual: ${doc.formatted})` : ''}
        </Label>
        <Input
          inputMode="numeric"
          maxLength={18}
          value={document}
          onChange={(e) => setDocument(e.target.value)}
          disabled={saving}
          placeholder={doc?.formatted ?? 'CPF ou CNPJ (opcional)'}
          aria-invalid={!!(fieldErrors.document || fieldErrors['document.value'])}
          className="tabular-nums"
        />
        <FieldError errors={fieldErrors} field={fieldErrors['document.value'] ? 'document.value' : 'document'} />
      </div>
      <div className="space-y-1.5">
        <Label className="text-sm font-medium text-muted-foreground">Empresa</Label>
        <Select value={companyPjId} onValueChange={(v) => setCompanyPjId(v)} disabled={saving}>
          <SelectTrigger>
            <SelectValue placeholder="Sem empresa vinculada" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__none__">Sem empresa vinculada</SelectItem>
            {companies.map((c) => (
              <SelectItem key={c.id} value={c.id}>{c.razao}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label className="text-sm font-medium text-muted-foreground">Responsável</Label>
        <Select value={ownerId} onValueChange={(v) => setOwnerId(v)} disabled={saving}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ownerOptions.map((o) => (
              <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label className="text-sm font-medium text-muted-foreground">Tipo</Label>
        <Select value={type} onValueChange={(v) => setType(v as ContactDto['type'])} disabled={saving}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="Lead">Lead</SelectItem>
            <SelectItem value="Cliente">Cliente</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label className="text-sm font-medium text-muted-foreground">Origem</Label>
        <Select value={origin} onValueChange={(v) => setOrigin(v)} disabled={saving}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {contactOrigins.map((o) => (
              <SelectItem key={o} value={o}>{o}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex items-center justify-end gap-2 pt-2">
        <Button variant="outline" type="button" onClick={onCancel} disabled={saving}>
          Cancelar
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? 'Salvando…' : 'Salvar alterações'}
        </Button>
      </div>
    </form>
  );
}