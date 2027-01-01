import { useState } from 'react';
import type { TaskDto } from '@avantcrm/contracts';
import type { CompanyDto, ContactDto, ContactProfileDto, TouchChannel, UpdateContactInput } from '@avantcrm/contracts';
import { contactOrigins, formatDocument } from '@avantcrm/contracts';
import { Link, useNavigate } from 'react-router-dom';
import { Icon } from '../../components/Icon';
import { apiRequest, errorMessage, fieldErrorsOf } from '../../lib/api';
import { updateContactSchema } from '@avantcrm/contracts';
import { FieldError, validateForm } from '../../components/FieldErrors';
import { digits, docOf, followLabel, initials, lastTouchLabel, moneyCents } from './ContactsList';
import { FollowUpList } from '../../components/ai/FollowUpList';
import { useAuth } from '../../auth/auth-context';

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
  const d = digits(phone);
  return `https://wa.me/${d.startsWith('55') && d.length > 11 ? d : `55${d}`}`;
}

export function ContactDetail({ contact, profile, profileError, companies, ownerOptions, canEdit, canDelete, onClose, onSaved, onDelete, onToast, onRecordTouch }: ContactDetailProps) {
  const { user } = useAuth();
  const canUseAi = user?.role.permissions.includes('ia.use') ?? false;
  const [editing, setEditing] = useState(false);
  const [scheduling, setScheduling] = useState(false);
  const [calCursor, setCalCursor] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const doc = docOf(contact);
  const follow = followLabel(contact);
  const deals = profile?.deals ?? [];

  const touch = (channel: TouchChannel) => { void onRecordTouch(contact, channel); };
  const navigate = useNavigate();
  const goWorkspace = () => navigate(`/leads/${encodeURIComponent(contact.id)}`);

  async function addNote() {
    const text = window.prompt('Nova nota sobre o contato:')?.trim();
    if (!text) return;
    try {
      await apiRequest<void>(`/api/contacts/${encodeURIComponent(contact.id)}/touches`, {
        method: 'POST',
        body: { channel: 'Nota', summary: text.slice(0, 160) },
      });
      onToast('Nota registrada.');
    } catch (reason) {
      onToast(errorMessage(reason));
    }
  }

  async function scheduleFollowUp() {
    const openDeal = deals.find((deal) => deal.status === 'OPEN') ?? deals[0];
    if (!openDeal) { onToast('Vincule um negócio ao contato para agendar um follow-up.'); return; }
    if (!user) return;
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const defaultDate = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
    const scheduledDate = window.prompt('Data do follow-up (AAAA-MM-DD):', defaultDate)?.trim();
    if (!scheduledDate) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(scheduledDate)) { onToast('Data inválida. Use AAAA-MM-DD.'); return; }
    setScheduling(true);
    try {
      await apiRequest<TaskDto>('/api/tasks', {
        method: 'POST',
        body: {
          title: `Follow-up · ${contact.name}`.slice(0, 160),
          assigneeId: user.id,
          dealId: openDeal.id,
          scheduledDate,
          startHour: 9,
          durationHours: 0.5,
          group: 'Em Execução Hoje',
          priority: 'Média',
          notes: '',
          subtasks: [],
        },
      });
      onToast(`Follow-up agendado para ${scheduledDate}.`);
    } catch (reason) {
      onToast(errorMessage(reason));
    } finally {
      setScheduling(false);
    }
  }

  return (
    <aside className="contact-detail" aria-label={`Detalhe de ${contact.name}`}>
      <div className="sp-fixed">
        <div className="sp-head">
          <span className="sp-avatar" aria-hidden="true">{initials(contact.name)}</span>
          <div className="sp-headtexts">
            <h3 className="sp-name">{editing ? 'Editar contato' : contact.name}{contact.isTest && !editing && <span className="contact-test-badge" title="Contato de teste — criado pelo Criar contato de teste no inbox, não é um lead real">TESTE</span>}</h3>
            <p className="sp-role">{editing ? contact.name : (contact.roleTitle || contact.type)}</p>
            {doc && <p className="sp-doc tabular-nums">{doc.type} {doc.formatted}</p>}
          </div>
        </div>
        {!editing && (
          <div className="sp-actions">
            {contact.isTest ? (
              <span className="act-circle" role="note" aria-label="Contato de teste — sem WhatsApp real" title="Contato de teste: número reservado, sem WhatsApp real"><Icon name="whatsapp" size={18} /></span>
            ) : (
              <a className="act-circle wa" href={waHref(contact.phone)} target="_blank" rel="noreferrer" title="WhatsApp" aria-label="WhatsApp" onClick={() => touch('WhatsApp')}><Icon name="whatsapp" size={18} /></a>
            )}
            <a className="act-circle" href={`tel:${digits(contact.phone)}`} title="Ligar" aria-label="Ligar" onClick={() => touch('Ligação')}><Icon name="phone" size={18} /></a>
            {contact.email ? (
              <a className="act-circle" href={`mailto:${contact.email}`} title="E-mail" aria-label="E-mail" onClick={() => touch('E-mail')}><Icon name="mail" size={18} /></a>
            ) : (
              <button type="button" className="act-circle" title="E-mail" aria-label="E-mail" onClick={() => onToast('Contato sem e-mail cadastrado.')}><Icon name="mail" size={18} /></button>
            )}
            <button type="button" className="act-circle" title="Nota" aria-label="Nota" onClick={() => { void addNote(); }}><Icon name="file" size={18} /></button>
            <button type="button" className="act-circle" title="Agendar follow-up" aria-label="Agendar follow-up" disabled={scheduling}
              onClick={() => { void scheduleFollowUp(); }}><Icon name="calendar" size={18} /></button>
            <button type="button" className="act-circle" title="Ver workspace" aria-label="Ver workspace do lead" onClick={goWorkspace}><Icon name="analytics" size={18} /></button>
          </div>
        )}
      </div>

      <div className="sp-scroll">
        <div className="sp-body">
          {profileError && <div className="inline-error" role="alert">{profileError}</div>}
          {contact.isTest && !editing && (
            <p className="inline-error" role="note" style={{ background: 'var(--orange-50)', borderColor: 'var(--border)', color: 'inherit' }}>
              Contato de <strong>teste</strong> — criado pelo “Criar contato de teste” no inbox. Serve para validar a IA/workflow; não é um lead real.
            </p>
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
              <section className="sp-section sp-nosep" aria-label="Dados">
                <h4>Dados</h4>
                <div className="kv"><span className="k">Telefone</span><span className="v tabular-nums">{contact.phone || '—'}</span></div>
                <div className="kv"><span className="k">E-mail</span><span className="v">{contact.email || '—'}</span></div>
                <div className="kv"><span className="k">Tipo</span><span className="v"><span className="type-dot" aria-hidden="true" />{contact.type}</span></div>
                <div className="kv"><span className="k">Responsável</span><span className="v">{contact.ownerName?.trim() ? contact.ownerName : 'Sem responsável'}</span></div>
                <div className="kv"><span className="k">Origem</span><span className="v">{contact.origin || 'Direto'}{contact.isTest ? ' — de teste' : ''}</span></div>
              </section>

              <section className="sp-section" aria-label="Empresa">
                <h4>Empresa</h4>
                {contact.company ? (
                  <>
                    <p className="co-name">{contact.company.razao}</p>
                    <p className="co-sub">
                      {contact.company.segment}
                      {contact.company.documentType && (contact.company.cnpj ?? contact.company.cpf) && (
                        <> · <span className="mono">{formatDocument(contact.company.documentType, (contact.company.cnpj ?? contact.company.cpf)!)}</span></>
                      )}
                    </p>
                  </>
                ) : (
                  <p className="plain-note">Pessoa física — sem empresa{' '}
                    {canEdit && (
                      <button type="button" className="link-btn" onClick={() => setEditing(true)}>Vincular</button>
                    )}
                  </p>
                )}
              </section>

              <section className="sp-section" aria-label="Negócios">
                <h4>Negócios</h4>
                {!profile ? <p className="plain-note">Carregando negócios…</p>
                  : deals.length === 0 ? <p className="plain-note">Sem negócios abertos.</p>
                  : (
                    <div>
                      {deals.map((deal) => (
                        <Link key={deal.id} to={`/funnel?deal=${encodeURIComponent(deal.id)}`} className="deal-row">
                          <span className="deal-top">
                            <span className="deal-title">{deal.title}</span>
                            <span className="deal-val tabular-nums">{moneyCents(deal.valueCents)}</span>
                          </span>
                          <span className="deal-stage"><span className="type-dot" aria-hidden="true" />{deal.stageName}</span>
                        </Link>
                      ))}
                    </div>
                  )}
              </section>

              <section className="sp-section" aria-label="Histórico">
                <h4>Histórico</h4>
                <History contact={contact} profile={profile} />
              </section>

              <section className="sp-section" aria-label="Próximo follow-up">
                <h4>Próximo follow-up</h4>
                <div className="kv">
                  <span className="k">Retorno</span>
                  <span className={`v${follow?.overdue ? ' ret-overdue' : ''}`}>
                    {follow ? `${follow.main} · ${follow.sub}` : 'Sem follow-up agendado'}
                  </span>
                </div>
                <div className="sp-edit-actions">
                  {canEdit && <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditing(true)}>Editar</button>}
                  {canDelete && (
                    <button type="button" className="btn btn-danger-ghost btn-sm" onClick={onDelete}>Excluir</button>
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
                <section className="sp-section" aria-label="Follow-ups automáticos">
                  <h4>Follow-ups automáticos</h4>
                  <FollowUpList match={(f) => f.contactId === contact.id} compact />
                </section>
              )}
            </>
          )}
        </div>
      </div>
      <button type="button" className="sp-close" aria-label="Fechar detalhe" onClick={onClose}><Icon name="close" size={16} /></button>
    </aside>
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
  if (!items.length) return <p className="plain-note">Sem toque registrado ainda.</p>;
  const fmtDate = (iso: string) => {
    const d = new Date(iso);
    const days = Math.max(0, Math.floor((Date.now() - d.getTime()) / 86_400_000));
    const short = d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '');
    return `${short} · há ${days}d`;
  };
  return (
    <div className="hist">
      {items.slice(0, 8).map((item, i) => (
        <div key={`${item.at}-${i}`} className={`hist-item ${item.cls}`}>
          <div className="hist-date tabular-nums">{fmtDate(item.at)}</div>
          <div className="hist-title">{item.title}</div>
          {item.sub && <div className="hist-sub">{item.sub}</div>}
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
    <div className="mini-cal" style={{ marginTop: 16 }}>
      <div className="mc-head">
        <span className="mc-title">{title}</span>
        <span>
          <button type="button" className="mc-nav" aria-label="Mês anterior" onClick={onPrev}><Icon name="chevron-left" size={15} /></button>
          <button type="button" className="mc-nav" aria-label="Próximo mês" onClick={onNext}><Icon name="chevron-right" size={15} /></button>
        </span>
      </div>
      <div className="mc-grid">
        {['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map((d, i) => <span key={i} className="mc-dow">{d}</span>)}
        {cells.map((day, i) => {
          if (day === null) return <span key={i} className="mc-day" aria-hidden="true" />;
          const iso = isoOfDay(day);
          const isPicked = iso === picked;
          const isToday = iso === todayIso;
          const overdue = isPicked && iso < todayIso;
          return (
            <span key={i} className={`mc-day${isToday ? ' today' : ''}${isPicked ? ' picked' : ''}`} aria-label={iso}>
              {day}
              {isPicked && <span className={`cdot${overdue ? ' overdue' : ''}`} aria-hidden="true" />}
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
    if (companyPjId !== (contact.companyPjId ?? '')) input.companyPjId = companyPjId === '' ? null : companyPjId;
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
    <form className="sp-editform" onSubmit={(e) => { void save(e); }}>
      {error && <div className="contacts-form-err" role="alert">{error}</div>}
      <label className="field"><span>Nome completo</span><input className="text-input" required value={name} onChange={(e) => setName(e.target.value)} disabled={saving} aria-invalid={!!fieldErrors.name} /><FieldError errors={fieldErrors} field="name" /></label>
      <label className="field"><span>Cargo</span><input className="text-input" required value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} disabled={saving} aria-invalid={!!fieldErrors.roleTitle} /><FieldError errors={fieldErrors} field="roleTitle" /></label>
      <label className="field"><span>E-mail (opcional)</span><input className="text-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} disabled={saving} aria-invalid={!!fieldErrors.email} /><FieldError errors={fieldErrors} field="email" /></label>
      <label className="field"><span>Telefone</span><input className="text-input" required type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} disabled={saving} aria-invalid={!!fieldErrors.phone} /><FieldError errors={fieldErrors} field="phone" /></label>
      <label className="field"><span>Documento{doc ? ` (${doc.type} atual: ${doc.formatted})` : ''}</span>
        <input className="text-input tabular-nums" inputMode="numeric" maxLength={18} value={document} onChange={(e) => setDocument(e.target.value)} disabled={saving} placeholder={doc?.formatted ?? 'CPF ou CNPJ (opcional)'} aria-invalid={!!(fieldErrors.document || fieldErrors['document.value'])} /><FieldError errors={fieldErrors} field={fieldErrors['document.value'] ? 'document.value' : 'document'} /></label>
      <label className="field"><span>Empresa</span>
        <select className="text-input" value={companyPjId} onChange={(e) => setCompanyPjId(e.target.value)} disabled={saving}>
          <option value="">Sem empresa vinculada</option>
          {companies.map((c) => <option key={c.id} value={c.id}>{c.razao}</option>)}
        </select></label>
      <label className="field"><span>Responsável</span>
        <select className="text-input" value={ownerId} onChange={(e) => setOwnerId(e.target.value)} disabled={saving}>
          {ownerOptions.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select></label>
      <label className="field"><span>Tipo</span>
        <select className="text-input" value={type} onChange={(e) => setType(e.target.value as ContactDto['type'])} disabled={saving}>
          <option value="Lead">Lead</option><option value="Cliente">Cliente</option>
        </select></label>
      <label className="field"><span>Origem</span>
        <select className="text-input" value={origin} onChange={(e) => setOrigin(e.target.value)} disabled={saving}>
          {contactOrigins.map((o) => <option key={o} value={o}>{o}</option>)}
        </select></label>
      <div className="sp-edit-actions">
        <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={saving}>Cancelar</button>
        <button type="submit" className="btn btn-ink" disabled={saving}>{saving ? 'Salvando…' : 'Salvar alterações'}</button>
      </div>
    </form>
  );
}
