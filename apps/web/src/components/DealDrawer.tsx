import type { ChecklistItemDto, DealDto, FunnelDto } from '@avantcrm/contracts';
import { formatCurrency, formatDate } from '../lib/format';
import { Drawer } from './Ui';
import { Icon } from './Icon';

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
  onClose: () => void;
  onMove: (deal: DealDto, targetStageId: string) => Promise<void>;
  onChecklist: (deal: DealDto, key: string, done: boolean) => Promise<void>;
  onOutcome: (deal: DealDto, status: 'WON' | 'LOST' | 'ARCHIVED') => Promise<void>;
}

const outcomeLabels = { OPEN: 'Em andamento', WON: 'Ganho', LOST: 'Perdido', ARCHIVED: 'Arquivado' } as const;

export function DealDrawer({ deal, funnel, busy, guard, mutationError, canArchive, onClose, onMove, onChecklist, onOutcome }: DealDrawerProps) {
  const currentStage = funnel.stages.find((stage) => stage.id === deal.stageId);
  const orderedStages = [...funnel.stages].sort((a, b) => a.position - b.position);
  const activeGuard = guard?.dealId === deal.id ? guard : null;

  return (
    <Drawer title={deal.title} eyebrow={`${deal.id} · ${funnel.name}`} onClose={onClose} testId="deal-drawer">
      <div className="deal-drawer-status"><span className={`status-badge status-${deal.status.toLowerCase()}`}><i />{outcomeLabels[deal.status]}</span><span>{currentStage?.name ?? 'Etapa não encontrada'}</span></div>
      {activeGuard && (
        <div className="guard-error guard-shake" data-testid="guard-error" role="alert" tabIndex={-1}>
          <span className="guard-error-icon"><Icon name="warning" size={20} /></span>
          <div><strong>Avanço bloqueado pelo Stage Guard</strong><p>Conclua os requisitos obrigatrios antes de entrar em <b>{orderedStages.find((stage) => stage.id === activeGuard.targetStageId)?.name ?? 'etapa selecionada'}</b>. O negócio permaneceu em {currentStage?.name ?? 'etapa atual'}.</p>
            {activeGuard.missing.length > 0 ? <ul>{activeGuard.missing.map((item) => <li key={item.key}><Icon name="x-circle" size={14} />{item.label}</li>)}</ul> : <p className="guard-missing-generic">O servidor não detalhou os requisitos ausentes. Revise o checklist antes de tentar novamente.</p>}
          </div>
        </div>
      )}
      {mutationError && <div className="form-error" role="alert"><Icon name="warning" size={17} /><span>{mutationError}</span></div>}
      <section className="drawer-section deal-overview" aria-labelledby="deal-overview-title">
        <div className="section-heading"><h3 id="deal-overview-title">Resumo do negócio</h3><span className={`finance-badge finance-${deal.finStatus.toLowerCase().replace(/\s/g, '-').replace('á', 'a')}`}>{deal.finStatus}</span></div>
        <strong className="drawer-deal-value">{formatCurrency(deal.valueCents, true)}</strong>
        <dl className="deal-facts"><div><dt>Responsável</dt><dd>{deal.ownerName}</dd></div><div><dt>Dias parado</dt><dd>{deal.stalledDays === 0 ? 'Em dia' : `${deal.stalledDays} dias`}</dd></div><div><dt>Etapa atual</dt><dd>{currentStage?.name ?? deal.stageId}</dd></div></dl>
      </section>
      <section className="drawer-section" aria-labelledby="deal-contact-title">
        <div className="section-heading"><h3 id="deal-contact-title">Contato e empresa</h3><span className={`type-badge ${deal.contact.type === 'Cliente' ? 'client' : 'lead'}`}><i />{deal.contact.type}</span></div>
        <div className="drawer-contact"><span className="contact-initials">{deal.contact.name.split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('')}</span><div><strong>{deal.contact.name}</strong><span>{deal.contact.roleTitle}</span></div></div>
        <div className="drawer-company"><Icon name="building" size={16} /><div><strong>{deal.contact.company.razao}</strong><span>{deal.contact.company.segment} · {deal.contact.company.cnpj}</span></div></div>
        <div className="drawer-contact-links"><a href={`mailto:${deal.contact.email}`}><Icon name="mail" size={14} />{deal.contact.email}</a><a href={`tel:${deal.contact.phone.replace(/\D/g, '')}`}><Icon name="phone" size={14} />{deal.contact.phone}</a></div>
      </section>
      <section className="drawer-section" aria-labelledby="deal-checklist-title">
        <div className="section-heading"><div><h3 id="deal-checklist-title">Checklist do negócio</h3><p>Requisitos concluídos ficam registrados no histórico.</p></div><span className="checklist-progress">{deal.checklist.filter((item) => item.done).length}/{deal.checklist.length}</span></div>
        {deal.checklist.length ? <div className="checklist-items">{deal.checklist.map((item) => <label className={`checklist-item${item.done ? ' done' : ''}`} key={item.key}><input type="checkbox" data-testid={`checklist-${item.key}`} checked={item.done} disabled={busy !== null || deal.status !== 'OPEN'} onChange={(event) => { void onChecklist(deal, item.key, event.target.checked); }} /><span className="custom-checkbox"><Icon name="check" size={13} /></span><span>{item.label}</span>{busy === `checklist:${item.key}` && <span className="button-spinner dark" />}</label>)}</div> : <p className="section-empty">Nenhum item de checklist foi cadastrado para este negócio.</p>}
      </section>
      {deal.status === 'OPEN' && <section className="drawer-section" aria-labelledby="deal-move-title">
        <div className="section-heading"><div><h3 id="deal-move-title">Mover no funil</h3><p>Movimentos livres respeitam os requisitos da etapa de entrada.</p></div></div>
        <div className="stage-move-list">{orderedStages.map((stage) => {
          const current = stage.id === deal.stageId;
          const requirements = stage.reqs.map((key) => deal.checklist.find((item) => item.key === key)?.label ?? key);
          return <div className={`stage-move-item${current ? ' current' : ''}`} key={stage.id}><div><strong>{stage.name}{current && <span>Atual</span>}</strong>{requirements.length > 0 && <p>Exige: {requirements.join(', ')}</p>}</div><button type="button" className={current ? 'button button-secondary button-compact' : 'button button-secondary button-compact'} data-testid={`move-to-${stage.id}`} disabled={current || busy !== null} onClick={() => { void onMove(deal, stage.id); }}>{busy === `move:${stage.id}` ? <span className="button-spinner dark" /> : current ? <Icon name="check" size={14} /> : <Icon name="arrow-right" size={14} />}{current ? 'Etapa atual' : 'Mover'}</button></div>;
        })}</div>
      </section>}
      {deal.status === 'OPEN' && <section className="drawer-section outcome-section" aria-labelledby="deal-outcome-title"><div className="section-heading"><div><h3 id="deal-outcome-title">Encerrar negócio</h3><p>O resultado será adicionado ao histórico.</p></div></div><div className="outcome-actions"><button type="button" className="button outcome-won" disabled={busy !== null} onClick={() => { void onOutcome(deal, 'WON'); }}><Icon name="trophy" size={15} />{busy === 'outcome:WON' ? 'Registrando…' : 'Marcar como ganho'}</button><button type="button" className="button button-secondary" disabled={busy !== null} onClick={() => { void onOutcome(deal, 'LOST'); }}><Icon name="x-circle" size={15} />{busy === 'outcome:LOST' ? 'Registrando…' : 'Marcar como perdido'}</button>{canArchive && <button type="button" className="button button-quiet" disabled={busy !== null} onClick={() => { void onOutcome(deal, 'ARCHIVED'); }}><Icon name="archive" size={15} />{busy === 'outcome:ARCHIVED' ? 'Arquivando…' : 'Arquivar'}</button>}</div></section>}
      <section className="drawer-section history-section" aria-labelledby="deal-history-title"><div className="section-heading"><div><h3 id="deal-history-title">Histórico</h3><p>Registro de atividades em ordem cronológica.</p></div><span className="history-count">{deal.history.length}</span></div>{deal.history.length ? <ol className="deal-history" data-testid="deal-history">{[...deal.history].reverse().map((entry) => <li key={entry.id}><span className="history-marker" /><div><div className="history-meta"><strong>{entry.summary}</strong><time dateTime={entry.at}>{formatDate(entry.at)}</time></div><p>{entry.detail}</p><span>{entry.actor} · {entry.actorRole}</span></div></li>)}</ol> : <p className="section-empty">Nenhuma atividade registrada.</p>}</section>
    </Drawer>
  );
}
