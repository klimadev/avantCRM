import { useCallback, useEffect, useState } from 'react';
import type { ContactDto, ContactProfileDto, FunnelDto } from '@avantcrm/contracts';
import { apiRequest, errorMessage } from '../../lib/api';
import { formatCurrency } from '../../lib/format';
import { Icon } from '../Icon';
import { ErrorState } from '../Ui';
import { Sheet } from '../Sheet';

const statusLabels = { OPEN: 'Em andamento', WON: 'Ganho', LOST: 'Perdido', ARCHIVED: 'Arquivado' } as const;

interface ContactProfileDrawerProps {
  contact: ContactDto;
  funnels: FunnelDto[];
  onClose: () => void;
}

export function ContactProfileDrawer({ contact, funnels, onClose }: ContactProfileDrawerProps) {
  const [profile, setProfile] = useState<ContactProfileDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => {
      if (controller.signal.aborted) return;
      setProfile(null);
      setLoading(true);
      setError(null);
    });
    apiRequest<ContactProfileDto>(`/api/contacts/${encodeURIComponent(contact.id)}`, { signal: controller.signal })
      .then(setProfile)
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === 'AbortError') return;
        setError(errorMessage(reason));
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [contact.id, attempt]);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  const stageName = (stageId: string) => {
    for (const funnel of funnels) {
      const stage = funnel.stages.find((item) => item.id === stageId);
      if (stage) return stage.name;
    }
    return 'Etapa não encontrada';
  };

  function formatDocument(type: string | null, cnpj: string | null, cpf: string | null): string {
    if (type === 'CNPJ' && cnpj) {
      const digits = cnpj.replace(/\D/g, '');
      return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12, 14)}`;
    }
    if (type === 'CPF' && cpf) {
      const digits = cpf.replace(/\D/g, '');
      return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9, 11)}`;
    }
    return '';
  }

  return (
    <Sheet open onClose={onClose} title={contact.name} subtitle="Perfil do contato" testId="contact-profile-drawer" width="md">
      {loading && <div className="base-profile-loading" role="status"><span className="button-spinner dark" /><span>Carregando perfil…</span></div>}
      {!loading && error && <ErrorState message={error} onRetry={retry} />}
      {!loading && !error && profile && <>
        <section className="drawer-section base-profile-identity" aria-label="Dados do contato">
          <div className="base-profile-person"><span className="base-avatar base-avatar-large">{initials(profile.contact.name)}</span><div><strong>{profile.contact.name}</strong><span>{profile.contact.roleTitle}</span><span className={`base-badge ${profile.contact.type === 'Cliente' ? 'base-badge-client' : 'base-badge-lead'}`}>{profile.contact.type}</span></div></div>
          <div className="base-profile-links"><a href={`mailto:${profile.contact.email}`}><Icon name="mail" size={14} />{profile.contact.email}</a><a href={`tel:${profile.contact.phone.replace(/\D/g, '')}`}><Icon name="phone" size={14} />{profile.contact.phone}</a></div>
          <span className="base-profile-owner"><Icon name="user" size={14} /> Responsável: {profile.contact.ownerName?.trim() ? profile.contact.ownerName : '—'}</span>
        </section>
        <section className="drawer-section" aria-labelledby="base-profile-company">
          <div className="section-heading"><h3 id="base-profile-company">Empresa</h3><Icon name="building" size={17} /></div>
          {profile.contact.company ? (
            <div className="base-company-card">
              <strong>{profile.contact.company.razao}</strong>
              <span>{profile.contact.company.segment}</span>
              <span className="base-cnpj">
                {formatDocument(profile.contact.company.documentType, profile.contact.company.cnpj, profile.contact.company.cpf)}
              </span>
            </div>
          ) : (
            <p className="section-empty">Contato PF (sem empresa vinculada)</p>
          )}
        </section>
        <section className="drawer-section" aria-labelledby="base-profile-deals">
          <div className="section-heading"><div><h3 id="base-profile-deals">Negócios relacionados</h3><p>{profile.deals.length} {profile.deals.length === 1 ? 'negócio vinculado' : 'negócios vinculados'}</p></div><strong className="base-profile-total">{formatCurrency(profile.totalCents, true)}</strong></div>
          {profile.deals.length ? <ul className="base-profile-deals">{profile.deals.map((deal) => <li key={deal.id}><div className="base-profile-deal-top"><strong>{deal.title}</strong><span className={`base-badge base-status-${deal.status.toLowerCase()}`}>{statusLabels[deal.status]}</span></div><div className="base-profile-deal-meta"><span>{stageName(deal.stageId)}</span><strong>{formatCurrency(deal.valueCents, true)}</strong></div></li>)}</ul> : <p className="section-empty">Nenhum negócio vinculado a este contato.</p>}
        </section>
      </>}
    </Sheet>
  );
}

function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toLocaleUpperCase('pt-BR');
}