import { useParams } from 'react-router-dom';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  ChecklistItemDto,
  ContactDto,
  ContactCampaignEventDto,
  ContactCampaignRecipientDto,
  ContactEnrichmentDto,
  ContactSignalDto,
  ContactWorkspaceDto,
  CompanyDto,
  ContactProfileDto,
  FunnelDto,
} from '@avantcrm/contracts';
import { Icon } from '../components/Icon';
import { usePageHeader } from '../components/shell/page-header-context';
import { ApiError, apiRequest, errorMessage } from '../lib/api';
import { IconTile, LoadingSkeleton, ErrorState } from '../components/Ui';
import { Sheet } from '../components/Sheet';
import { formatDocument } from '@avantcrm/contracts';
import '../styles/workspace.css';

type Section = 'perfilamento' | 'empresa' | 'atividade' | 'sinais' | 'enriquecimento' | 'notas' | 'detalhes';

const SECTIONS: { key: Section; label: string }[] = [
  { key: 'perfilamento', label: 'Perfilamento' },
  { key: 'empresa', label: 'Empresa' },
  { key: 'atividade', label: 'Atividade' },
  { key: 'sinais', label: 'Sinais' },
  { key: 'enriquecimento', label: 'Enriquecimento' },
  { key: 'notas', label: 'Notas' },
  { key: 'detalhes', label: 'Detalhes' },
];

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0]}${parts[parts.length - 1]![0]}`.toUpperCase();
}

function fmtDate(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function fmtDateTime(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function moneyCents(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
}
function docOf(contact: ContactDto): { type: string; formatted: string } | null {
  if (contact.documentType === 'CNPJ' && contact.cnpj) {
    return { type: 'CNPJ', formatted: formatDocument('CNPJ', contact.cnpj) };
  }
  if (contact.documentType === 'CPF' && contact.cpf) {
    return { type: 'CPF', formatted: formatDocument('CPF', contact.cpf) };
  }
  return null;
}

function phoneDigits(phone: string): string {
  return phone.replace(/\D/g, '');
}
function waHref(phone: string): string {
  const d = phoneDigits(phone);
  return `https://wa.me/${d.startsWith('55') && d.length > 11 ? d : `55${d}`}`;
}

function badgeClass(state: string): string {
  const m: Record<string, string> = {
    available: 'is-sent',
    pending: 'is-pending',
    sending: 'is-sending',
    sent: 'is-sent',
    delivered: 'is-sent',
    viewed: 'is-replied',
    replied: 'is-replied',
    failed: 'is-failed',
    rejected: 'is-rejected',
    skipped: 'is-skipped',
    awaiting_review: 'is-awaiting_review',
    open: 'is-pending',
    won: 'is-sent',
    lost: 'is-failed',
    archived: 'is-skipped',
    unavailable: 'is-failed',
  };
  const mapped = m[state.toLowerCase()];
  return mapped ? `badge ${mapped}` : 'badge';
}

function EmptyWorkspace() {
  return (
    <div className="ws-page ws-empty-page">
      <p className="ws-empty">Lead não encontrado.</p>
    </div>
  );
}

export function LeadWorkspacePage() {
  const { contactId } = useParams<{ contactId: string }>();
  usePageHeader({ title: 'Workspace do lead', subtitle: 'Visão individual de perfil, empresa, atividade e sinais' });

  const [workspace, setWorkspace] = useState<ContactWorkspaceDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<Section>('perfilamento');
  const [moveOpen, setMoveOpen] = useState(false);
  const [moveFunnel, setMoveFunnel] = useState<FunnelDto | null>(null);
  const [moveLoading, setMoveLoading] = useState(false);
  const [moveBusy, setMoveBusy] = useState<string | null>(null);
  const [moveGuard, setMoveGuard] = useState<{ targetStageName: string; missing: ChecklistItemDto[] } | null>(null);
  const [moveError, setMoveError] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!contactId) return;
    setLoading(true);
    setError(null);
    apiRequest<ContactWorkspaceDto>(`/api/contacts/${encodeURIComponent(contactId)}/workspace`)
      .then(setWorkspace)
      .catch((err) => {
        setError(errorMessage(err));
      })
      .finally(() => setLoading(false));
  }, [contactId]);

  useEffect(() => {
    load();
  }, [load]);

  const recordTouch = useCallback((channel: 'WhatsApp' | 'Ligação' | 'E-mail' | 'Nota', summary?: string) => {
    if (!contactId) return;
    void apiRequest<void>(`/api/contacts/${encodeURIComponent(contactId)}/touches`, {
      method: 'POST',
      body: { channel, ...(summary ? { summary } : {}) },
    }).then(() => load()).catch(() => { /* toque best-effort */ });
  }, [contactId, load]);

  const addNote = useCallback(() => {
    const text = window.prompt('Nova nota sobre o lead:')?.trim();
    if (!text) return;
    recordTouch('Nota', text.slice(0, 160));
  }, [recordTouch]);

  /* Etapa do lead (Fase 3): negócio aberto do perfil vira barra sobre o hero;
     o mover reutiliza o MESMO contrato do funil (PATCH .../stage + 422
     STAGE_GUARD com missing) — nenhuma segunda regra de guard nasce aqui. */
  const deals = workspace?.profile.deals ?? [];
  const primaryDeal = deals.find((deal) => deal.status === 'OPEN') ?? deals[0] ?? null;

  const openStageMover = useCallback(async () => {
    if (!primaryDeal) return;
    setMoveOpen(true);
    setMoveGuard(null);
    setMoveError(null);
    if (moveFunnel?.id === primaryDeal.funnelId) return;
    setMoveLoading(true);
    try {
      const funnels = await apiRequest<FunnelDto[]>('/api/funnels');
      setMoveFunnel(funnels.find((funnel) => funnel.id === primaryDeal.funnelId) ?? null);
    } catch {
      setMoveError('Não foi possível carregar as etapas do funil.');
    } finally {
      setMoveLoading(false);
    }
  }, [primaryDeal, moveFunnel]);

  const moveToStage = useCallback(async (targetStageId: string) => {
    if (!primaryDeal || primaryDeal.stageId === targetStageId || primaryDeal.status !== 'OPEN' || moveBusy) return;
    setMoveBusy(targetStageId);
    setMoveGuard(null);
    setMoveError(null);
    try {
      const updated = await apiRequest<typeof primaryDeal>(`/api/deals/${encodeURIComponent(primaryDeal.id)}/stage`, { method: 'PATCH', body: { targetStageId } });
      setWorkspace((prev) => (prev ? { ...prev, profile: { ...prev.profile, deals: prev.profile.deals.map((deal) => (deal.id === updated.id ? updated : deal)) } } : prev));
      setMoveOpen(false);
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 422 && reason.details?.code === 'STAGE_GUARD') {
        setMoveGuard({
          targetStageName: moveFunnel?.stages.find((stage) => stage.id === targetStageId)?.name ?? 'etapa selecionada',
          missing: reason.details.missing ?? [],
        });
      } else {
        setMoveError(errorMessage(reason));
      }
    } finally {
      setMoveBusy(null);
    }
  }, [primaryDeal, moveBusy, moveFunnel]);

  const contact = workspace?.contact;
  const profile = workspace?.profile ?? null;
  const notes = workspace?.notes ?? [];
  const company = contact?.company ?? null;
  const recipients: ContactCampaignRecipientDto[] = workspace?.recipients ?? [];
  const events: ContactCampaignEventDto[] = workspace?.events ?? [];
  const signals: ContactSignalDto[] = workspace?.signals ?? [];
  const enrichment: ContactEnrichmentDto[] = workspace?.enrichment ?? [];
  const associatedContacts: ContactDto[] = workspace?.associatedContacts ?? [];

  // Chronological activity timeline from campaign recipients/events + last touch
  const timeline = useMemo(() => {
    const items: { when: string; title: string; subtitle: string; kind: 'campaign' | 'touch' | 'event'; campaign?: string }[] = [];

    recipients.forEach((r) => {
      if (r.sentAt) items.push({ when: r.sentAt, title: `Mensagem enviada — ${r.campaignName || 'Campanha'}`, subtitle: 'Disparo de campanha', kind: 'campaign', campaign: r.campaignName });
      if (r.deliveredAt) items.push({ when: r.deliveredAt, title: `Mensagem entregue — ${r.campaignName || 'Campanha'}`, subtitle: 'Entregue ao destinatário', kind: 'event', campaign: r.campaignName });
      if (r.viewedAt) items.push({ when: r.viewedAt, title: `Mensagem lida — ${r.campaignName || 'Campanha'}`, subtitle: 'Visualizada pelo contato', kind: 'event', campaign: r.campaignName });
      if (r.repliedAt) items.push({ when: r.repliedAt, title: `Resposta recebida — ${r.campaignName || 'Campanha'}`, subtitle: 'O contato respondeu', kind: 'event', campaign: r.campaignName });
      const lastError = r.lastError;
      if (r.sentAt && lastError) items.push({ when: r.sentAt, title: `Falha no envio — ${r.campaignName || 'Campanha'}`, subtitle: lastError, kind: 'campaign', campaign: r.campaignName });
    });

    events.forEach((e) => {
      items.push({ when: e.occurredAt, title: e.event, subtitle: `Campanha ${e.campaignName || '—'} · ${e.source}`, kind: 'event', campaign: e.campaignName });
    });

    if (contact?.lastTouch) {
      items.push({ when: contact.lastTouch.at, title: `Toque registrado — ${contact.lastTouch.channel}`, subtitle: contact.lastTouch.summary ?? 'Interação registrada', kind: 'touch' });
    }

    return items.sort((a, b) => (b.when > a.when ? 1 : b.when < a.when ? -1 : 0));
  }, [recipients, events, contact]);

  const orderedMoveStages = moveFunnel ? [...moveFunnel.stages].sort((a, b) => a.position - b.position) : [];

  if (loading) return <LoadingSkeleton variant="page" />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!contact) return <EmptyWorkspace />;

  return (
    <div className="workspace-page">
      <header className="ws-profile-header">
        <div className="ws-avatar" aria-label="Avatar do contato">
          <span className="ws-avatar-initials">{initials(contact.name)}</span>
        </div>
        <div className="ws-identity">
          <h1 className="ws-name">{contact.name}{contact.isTest && <span className="contact-test-badge" title="Contato de teste — criado pelo Criar contato de teste no inbox, não é um lead real">TESTE</span>}</h1>
          {contact.isTest && <p className="ws-role">Contato de teste (Criar contato de teste) — serve para validar a IA/workflow; não é um lead real.</p>}
          {contact.roleTitle && <p className="ws-role">{contact.roleTitle}</p>}
          <div className="ws-meta">
            {docOf(contact) && <span className="ws-meta-item">{docOf(contact)!.type} {docOf(contact)!.formatted}</span>}
            {contact.origin && <span className="ws-meta-item">Origem: {contact.origin}</span>}
            {contact.ownerName && <span className="ws-meta-item">Responsável: {contact.ownerName}</span>}
          </div>
        </div>
        <div className="ws-actions">
          {contact.phone ? (
            <>
              {contact.isTest ? (
                <span className="btn btn-ghost" role="note" title="Contato de teste: número reservado, sem WhatsApp real"><Icon name="whatsapp" size={14} /> Sem WhatsApp (teste)</span>
              ) : (
                <a className="btn btn-primary" aria-label="Enviar WhatsApp" href={waHref(contact.phone)} target="_blank" rel="noreferrer" onClick={() => recordTouch('WhatsApp')}><Icon name="whatsapp" size={14} /> WhatsApp</a>
              )}
              <a className="btn btn-ghost" aria-label="Ligar" href={`tel:${phoneDigits(contact.phone)}`} onClick={() => recordTouch('Ligação')}><Icon name="phone" size={14} /> Ligação</a>
            </>
          ) : (
            <button className="btn btn-ghost" type="button" disabled title="Contato sem telefone cadastrado"><Icon name="phone" size={14} /> Sem telefone</button>
          )}
          {contact.email ? (
            <a className="btn btn-ghost" aria-label="E-mail" href={`mailto:${contact.email}`} onClick={() => recordTouch('E-mail')}><Icon name="mail" size={14} /> E-mail</a>
          ) : (
            <button className="btn btn-ghost" type="button" disabled title="Contato sem e-mail cadastrado"><Icon name="mail" size={14} /> Sem e-mail</button>
          )}
          <button className="btn btn-ghost" type="button" aria-label="Nova nota" onClick={addNote}><Icon name="file" size={14} /> Nota</button>
        </div>
      </header>

      {primaryDeal && (
        <div className="ws-stage-bar">
          <IconTile icon="briefcase" tone="orange" size={44} />
          <div className="ws-stage-copy">
            <strong>{primaryDeal.title}</strong>
            <span>Etapa atual: <b>{primaryDeal.stageName}</b>{deals.length > 1 ? ` · +${deals.length - 1} negócio(s) neste lead` : ''}</span>
          </div>
          {primaryDeal.status === 'OPEN' ? (
            <button type="button" className="button button-primary button-pill ws-stage-btn" onClick={() => { void openStageMover(); }}>
              Mover de etapa<Icon name="arrow-right" size={15} />
            </button>
          ) : (
            <span className="ws-stage-closed">Negócio {primaryDeal.status === 'WON' ? 'ganho' : primaryDeal.status === 'LOST' ? 'perdido' : 'arquivado'}</span>
          )}
        </div>
      )}

      {/* Navegação entre seções */}
      <nav className="ws-sections-nav">
        {SECTIONS.map((s) => (
          <button
            key={s.key}
            className={`ws-section-btn ${activeSection === s.key ? 'is-active' : ''}`}
            onClick={() => setActiveSection(s.key)}
            aria-pressed={activeSection === s.key}
          >
            <span className="ws-section-label">{s.label}</span>
            {activeSection === s.key && <span className="ws-section-indicator" />}
          </button>
        ))}
      </nav>

      <main className="ws-content">
        {activeSection === 'perfilamento' && <PerfilamentoSection contact={contact} company={company} />}
        {activeSection === 'empresa' && <EmpresaSection company={company} associatedContacts={associatedContacts} />}
        {activeSection === 'atividade' && <AtividadeSection timeline={timeline} recipients={recipients} />}
        {activeSection === 'sinais' && <SinaisSection signals={signals} />}
        {activeSection === 'enriquecimento' && <EnriquecimentoSection enrichment={enrichment} />}
        {activeSection === 'notas' && <NotasSection notes={notes} onAddNote={addNote} />}
        {activeSection === 'detalhes' && <DetalhesSection contact={contact} company={company} profile={profile} associatedContacts={associatedContacts} />}
      </main>

      <Sheet
        open={moveOpen}
        onClose={() => setMoveOpen(false)}
        title="Mover de etapa"
        subtitle={primaryDeal ? `${primaryDeal.title} · etapa atual: ${primaryDeal.stageName}` : undefined}
        width="sm"
        dismissDisabled={!!moveBusy}
      >
        {moveLoading ? (
          <p role="status">Carregando etapas…</p>
        ) : moveFunnel && primaryDeal ? (
          <div className="stage-move-list">
            {orderedMoveStages.map((stage, index) => {
              const current = stage.id === primaryDeal.stageId;
              const requirements = stage.reqs.map((key) => {
                const item = primaryDeal.checklist.find((checklistItem) => checklistItem.key === key);
                return { key, label: item?.label ?? key, met: Boolean(item?.done) };
              });
              return (
                <div className={`stage-move-item${current ? ' current' : ''}`} key={stage.id}>
                  <span className="stage-move-index" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                  <div className="stage-move-copy">
                    <div className="stage-move-heading"><strong>{stage.name}</strong>{current && <span className="stage-current-badge">Atual</span>}</div>
                    {requirements.length > 0 ? (
                      <ul className="stage-requirements" aria-label={`Requisitos para ${stage.name}`}>
                        {requirements.map((requirement) => <li className={requirement.met ? 'is-met' : ''} key={requirement.key}><Icon name={requirement.met ? 'check' : 'clock'} size={12} /><span>{requirement.label}</span></li>)}
                      </ul>
                    ) : <p className="stage-no-requirements">Entrada livre, sem requisitos.</p>}
                  </div>
                  <button type="button" className="button button-secondary button-compact" data-testid={`lead-move-to-${stage.id}`} disabled={current || !!moveBusy} onClick={() => { void moveToStage(stage.id); }}>
                    {moveBusy === stage.id ? <span className="button-spinner dark" /> : current ? <Icon name="check" size={14} /> : <Icon name="arrow-right" size={14} />}{current ? 'Etapa atual' : 'Mover'}
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="ws-empty">Etapas indisponíveis para este negócio.</p>
        )}
        {moveGuard && (
          <div className="ws-move-guard guard-shake" role="alert">
            <strong>Avanço bloqueado pelo Stage Guard</strong>
            <p>Para entrar em <b>{moveGuard.targetStageName}</b>, faltam: {moveGuard.missing.length ? moveGuard.missing.map((item) => item.label).join(', ') : 'requisitos da etapa'}. O negócio permaneceu em {primaryDeal?.stageName}.</p>
          </div>
        )}
        {moveError && <p className="ws-move-error" role="alert">{moveError}</p>}
      </Sheet>
    </div>
  );
}

/* ── Perfilamento ── */
function PerfilamentoSection({ contact, company }: { contact: ContactDto; company: CompanyDto | null }) {
  return (
    <section className="ws-section">
      <div className="ws-section-head">
        <h2 className="ws-section-title">Perfilamento</h2>
        <p className="ws-section-sub">Identificação e informações profissionais do contato.</p>
      </div>
      <div className="ws-grid ws-grid-2">
        <div className="ws-card">
          <h3 className="ws-card-title">Dados do contato</h3>
          <dl className="ws-dl">
            <dt>Nome</dt><dd>{contact.name}</dd>
            {contact.roleTitle && <><dt>Cargo</dt><dd>{contact.roleTitle}</dd></>}
            {contact.email && <><dt>E-mail</dt><dd>{contact.email}</dd></>}
            {contact.phone && <><dt>Telefone</dt><dd>{contact.phone}</dd></>}
            {contact.origin && <><dt>Origem</dt><dd>{contact.origin}</dd></>}
            {contact.documentType && <><dt>Documento</dt><dd>{formatDocument(contact.documentType, contact.documentType === 'CNPJ' ? contact.cnpj! : contact.cpf!)}</dd></>}
          </dl>
        </div>
        <div className="ws-card">
          <h3 className="ws-card-title">Empresa associada</h3>
          {company ? (
            <dl className="ws-dl">
              <dt>Razão social</dt><dd>{company.razao}</dd>
              {company.segment && <><dt>Segmento</dt><dd>{company.segment}</dd></>}
            </dl>
          ) : (
            <p className="ws-empty">Este contato não possui empresa associada.</p>
          )}
        </div>
      </div>
    </section>
  );
}

/* ── Empresa ── */
function EmpresaSection({ company, associatedContacts }: { company: CompanyDto | null; associatedContacts: ContactDto[] }) {
  return (
    <section className="ws-section">
      <div className="ws-section-head">
        <h2 className="ws-section-title">Empresa</h2>
        <p className="ws-section-sub">Informações empresariais e outros contatos da mesma organização.</p>
      </div>
      {company ? (
        <>
          <div className="ws-card">
            <h3 className="ws-card-title">Dados empresariais</h3>
            <dl className="ws-dl">
              <dt>Nome</dt><dd>{company.razao}</dd>
              <dt>Documento</dt><dd>{formatDocument(company.documentType, company.documentType === 'CNPJ' ? company.cnpj! : company.cpf!)}</dd>
              {company.segment && <><dt>Segmento</dt><dd>{company.segment}</dd></>}
            </dl>
          </div>
          <div className="ws-card">
            <h3 className="ws-card-title">Contatos associados</h3>
            {associatedContacts.length > 0 ? (
              <ul className="ws-list">
                {associatedContacts.map((c) => (
                  <li key={c.id} className="ws-list-item">
                    <span className="ws-list-name">{c.name}</span>
                    {c.roleTitle && <span className="ws-list-sub">{c.roleTitle}</span>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="ws-empty">Não há outros contatos cadastrados nesta empresa.</p>
            )}
          </div>
        </>
      ) : (
        <div className="ws-card">
          <h3 className="ws-card-title">Empresa</h3>
          <p className="ws-empty">Este lead não possui empresa associada. É um contato independente (PF sem PJ vinculado).</p>
        </div>
      )}
    </section>
  );
}

/* ── Atividade ── */
function AtividadeSection({ timeline, recipients }: { timeline: { when: string; title: string; subtitle: string; kind: 'campaign' | 'touch' | 'event'; campaign?: string }[]; recipients: ContactCampaignRecipientDto[] }) {
  return (
    <section className="ws-section">
      <div className="ws-section-head">
        <h2 className="ws-section-title">Atividade</h2>
        <p className="ws-section-sub">Mensagens, campanhas, interações e histórico cronológico do lead.</p>
      </div>
      {timeline.length === 0 ? (
        <div className="ws-card ws-timeline-empty">
          <p className="ws-empty">Sem atividade registrada para este lead.</p>
        </div>
      ) : (
        <div className="ws-card">
          <ul className="ws-timeline">
            {timeline.map((item, i) => (
              <li key={i} className={`ws-timeline-item ws-${item.kind}`}>
                <time className="ws-timeline-time">{fmtDateTime(item.when)}</time>
                <div className="ws-timeline-body">
                  <strong className="ws-timeline-title">{item.title}</strong>
                  <p className="ws-timeline-sub">{item.subtitle}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
)}
{recipients.length > 0 && (
        <div className="ws-card ws-mt">
          <h3 className="ws-card-title">Campanhas do lead</h3>
          <ul className="ws-list">
            {recipients.map((r) => (
              <li key={`${r.campaignId}-${r.status}`} className="ws-list-item">
                <span className="ws-list-name">{r.campaignName || 'Campanha'}</span>
                <span className={badgeClass(r.status)}>{r.status}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function SinaisSection({ signals }: { signals: ContactSignalDto[] }) {
  return (
    <section className="ws-section">
      <div className="ws-section-head">
        <h2 className="ws-section-title">Sinais</h2>
        <p className="ws-section-sub">Sinais comerciais derivados de dados existentes do lead.</p>
      </div>
      {signals.length === 0 ? (
        <div className="ws-card ws-signals-empty">
          <p className="ws-empty">Sem sinais comerciais disponíveis para este lead.</p>
        </div>
      ) : (
        <div className="ws-card">
          <div className="ws-signals-grid">
            {signals.map((s) => (
              <div key={s.key} className={`ws-signal signal-${s.kind}`}>
                <div className="ws-signal-value">{typeof s.value === 'number' && s.key === 'valor_pipeline' ? moneyCents(s.value) : s.value}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

/* ── Enriquecimento ── */
function EnriquecimentoSection({ enrichment }: { enrichment: ContactEnrichmentDto[] }) {
  return (
    <section className="ws-section">
      <div className="ws-section-head">
        <h2 className="ws-section-title">Enriquecimento</h2>
        <p className="ws-section-sub">Dados adicionais existentes, fontes e estado de enriquecimento do lead.</p>
      </div>
      {enrichment.length === 0 ? (
        <div className="ws-card ws-enrichment-empty">
          <p className="ws-empty">Sem dados de enriquecimento disponíveis.</p>
        </div>
      ) : (
        <div className="ws-card">
          <ul className="ws-list">
            {enrichment.map((e) => (
              <li key={`${e.source}-${e.field}`} className="ws-list-item ws-enrichment-item">
                <span className="ws-list-name">{e.field}</span>
                <span className="ws-list-sub">{e.source}</span>
                <span className={badgeClass(e.state)}>{e.state}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/* ── Notas ── */
function NotasSection({ notes, onAddNote }: { notes: ContactWorkspaceDto['notes']; onAddNote: () => void }) {
  return (
    <section className="ws-section">
      <div className="ws-section-head">
        <h2 className="ws-section-title">Notas</h2>
        <p className="ws-section-sub">Anotações registradas pela equipe para este lead.</p>
      </div>
      <div className="ws-card">
        <div className="ws-section-head">
          <button type="button" className="btn btn-primary" onClick={onAddNote}><Icon name="plus" size={14} /> Nova nota</button>
        </div>
        {notes.length > 0 ? (
          <ul className="ws-list">
            {notes.map((note) => (
              <li key={note.id} className="ws-list-item">
                <span className="ws-list-name">{note.text}</span>
                <span className="ws-list-sub">{fmtDateTime(note.at)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="ws-empty">Nenhuma nota registrada para este lead.</p>
        )}
      </div>
    </section>
  );
}

/* ── Detalhes ── */
function DetalhesSection({ contact, company, profile, associatedContacts }: { contact: ContactDto; company: CompanyDto | null; profile: ContactProfileDto | null; associatedContacts: ContactDto[] }) {
  const deals = profile?.deals ?? [];
  return (
    <section className="ws-section">
      <div className="ws-section-head">
        <h2 className="ws-section-title">Detalhes</h2>
        <p className="ws-section-sub">Dados estruturados do lead, relacionamentos e informações complementares.</p>
      </div>
      <div className="ws-grid ws-grid-2">
        <div className="ws-card">
          <h3 className="ws-card-title">Dados do lead</h3>
          <dl className="ws-dl">
            <dt>ID</dt><dd>{contact.id}</dd>
            <dt>Tipo</dt><dd>{contact.type}</dd>
            {contact.origin && <><dt>Origem</dt><dd>{contact.origin}</dd></>}
            {contact.ownerName && <><dt>Responsável</dt><dd>{contact.ownerName}</dd></>}
            {contact.lastTouch && <><dt>Último toque</dt><dd>{contact.lastTouch.channel} · {fmtDate(contact.lastTouch.at)}</dd></>}
            {contact.nextFollowUp && <><dt>Próximo follow-up</dt><dd>{fmtDate(contact.nextFollowUp.date)}</dd></>}
          </dl>
        </div>
        <div className="ws-card">
          <h3 className="ws-card-title">Relacionamentos</h3>
          {company ? (
            <dl className="ws-dl">
              <dt>Empresa</dt><dd>{company.razao}</dd>
              <dt>Contatos na empresa</dt><dd>{associatedContacts.length + 1}</dd>
            </dl>
          ) : (
            <p className="ws-empty">Sem empresa associada.</p>
          )}
        </div>
      </div>
      {deals.length > 0 && (
        <div className="ws-card ws-mt">
          <h3 className="ws-card-title">Valor no pipeline</h3>
          <div className="ws-big-value">{moneyCents(profile!.totalCents)}</div>
          <p className="ws-subtle">{deals.length} negócio(s) vinculado(s)</p>
        </div>
      )}
    </section>
  );
}
