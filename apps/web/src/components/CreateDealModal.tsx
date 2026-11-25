import { useState } from 'react';
import type { FormEvent } from 'react';
import { dealChannels } from '@avantcrm/contracts';
import type { ContactDto, CreateDealInput, DealDto, FunnelDto } from '@avantcrm/contracts';
import { apiRequest, errorMessage } from '../lib/api';
import { parseCurrencyToCents } from '../lib/format';
import { Icon } from './Icon';
import { Modal } from './Ui';

type DealChannel = NonNullable<CreateDealInput['channel']>;

export function CreateDealModal({ contacts, funnels, onClose, onCreated }: { contacts: ContactDto[]; funnels: FunnelDto[]; onClose: () => void; onCreated: (deal: DealDto) => void }) {
  const availableFunnels = funnels.filter((funnel) => funnel.stages.length > 0);
  const [title, setTitle] = useState('');
  const [value, setValue] = useState('');
  const [contactId, setContactId] = useState(contacts[0]?.id ?? '');
  const [funnelId, setFunnelId] = useState(availableFunnels[0]?.id ?? '');
  const [channel, setChannel] = useState<DealChannel>('Direto');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const selectedFunnelId = availableFunnels.some((funnel) => funnel.id === funnelId) ? funnelId : availableFunnels[0]?.id ?? '';

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const valueCents = parseCurrencyToCents(value);
    if (valueCents === null) { setError('Informe um valor válido maior ou igual a zero.'); return; }
    const input: CreateDealInput = { title: title.trim(), valueCents, contactId, funnelId: selectedFunnelId, channel };
    setSubmitting(true);
    setError(null);
    try {
      const deal = await apiRequest<DealDto>('/api/deals', { method: 'POST', body: input });
      onCreated(deal);
    } catch (reason) {
      setError(errorMessage(reason));
      setSubmitting(false);
    }
  }

  return (
    <Modal title="Novo negócio" onClose={onClose} dismissDisabled={submitting}>
      <form className="create-deal-form" onSubmit={(event) => { void handleSubmit(event); }}>
        <p className="modal-intro">Cadastre um negócio com contato, valor e funil definidos.</p>
        {error && <div className="form-error" role="alert"><Icon name="warning" size={17} /><span>{error}</span></div>}
        <label className="field"><span>Nome do negócio</span><input className="text-input" required minLength={3} maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)} disabled={submitting} placeholder="Ex.: Implantação para matriz" /></label>
        <label className="field"><span>Valor (R$)</span><input className="text-input" required inputMode="decimal" value={value} onChange={(event) => setValue(event.target.value)} disabled={submitting} placeholder="0,00" /></label>
        <label className="field"><span>Contato</span><select className="text-input" required value={contactId} onChange={(event) => setContactId(event.target.value)} disabled={submitting || !contacts.length}>{contacts.map((contact) => <option key={contact.id} value={contact.id}>{contact.name} — {contact.company.razao}</option>)}</select></label>
        <label className="field"><span>Funil</span><select className="text-input" required value={selectedFunnelId} onChange={(event) => setFunnelId(event.target.value)} disabled={submitting || !availableFunnels.length}>{availableFunnels.map((funnel) => <option key={funnel.id} value={funnel.id}>{funnel.name}</option>)}</select></label>
        <label className="field"><span>Canal</span><select className="text-input" required value={channel} onChange={(event) => setChannel(event.target.value as DealChannel)} disabled={submitting}>{dealChannels.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
        {!contacts.length && <p className="field-hint">Cadastre um contato antes de criar um negócio.</p>}
        {!availableFunnels.length && <p className="field-hint">Cadastre uma etapa no funil antes de criar um negócio.</p>}
        <div className="modal-actions"><button className="button button-secondary" type="button" onClick={onClose} disabled={submitting}>Cancelar</button><button className="button button-primary" type="submit" disabled={submitting || !contacts.length || !selectedFunnelId}>{submitting ? <><span className="button-spinner" /> Criando…</> : <><Icon name="plus" size={15} /> Criar negócio</>}</button></div>
      </form>
    </Modal>
  );
}
