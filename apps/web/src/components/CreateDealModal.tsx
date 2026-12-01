import { useState } from 'react';
import type { FormEvent } from 'react';
import type { CompanyDto, ContactDto, CreateCompanyInput, CreateContactInput, CreateDealInput, DealDto, FunnelDto } from '@avantcrm/contracts';
import { dealChannels } from '@avantcrm/contracts';
import { apiRequest, errorMessage } from '../lib/api';
import { parseCurrencyToCents } from '../lib/format';
import { Icon } from './Icon';
import { Modal } from './Ui';

type Step = 'company' | 'contact' | 'deal';
type DealChannel = NonNullable<CreateDealInput['channel']>;
const CREATE_NEW = '__create__';

interface CreateDealModalProps {
  companies: CompanyDto[];
  contacts: ContactDto[];
  funnels: FunnelDto[];
  onClose: () => void;
  onCreated: (deal: DealDto) => void;
  onCompanyCreated?: (company: CompanyDto) => void;
  onContactCreated?: (contact: ContactDto) => void;
  onFunnelCreated?: (funnel: FunnelDto) => void;
}

export function CreateDealModal({
  companies,
  contacts,
  funnels,
  onClose,
  onCreated,
  onCompanyCreated,
  onContactCreated,
  onFunnelCreated,
}: CreateDealModalProps) {
  const [companyList, setCompanyList] = useState(companies);
  const [contactList, setContactList] = useState(contacts);
  const [funnelList, setFunnelList] = useState(funnels);
  const availableFunnels = funnelList.filter((funnel) => funnel.stages.length > 0);
  const [step, setStep] = useState<Step>(companyList.length === 0 ? 'company' : contactList.length === 0 ? 'contact' : 'deal');
  const [companyId, setCompanyId] = useState(companyList[0]?.id ?? '');
  const [contactId, setContactId] = useState(contactList[0]?.id ?? '');
  const [companyMode, setCompanyMode] = useState<'existing' | 'create'>(companyList.length ? 'existing' : 'create');
  const [contactMode, setContactMode] = useState<'existing' | 'create'>(contactList.length ? 'existing' : 'create');
  const [funnelId, setFunnelId] = useState(availableFunnels[0]?.id ?? '');
  const [channel, setChannel] = useState<DealChannel>('Direto');
  const [value, setValue] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const selectedFunnelId = availableFunnels.some((funnel) => funnel.id === funnelId) ? funnelId : availableFunnels[0]?.id ?? '';

  const stepTitles = { company: 'Nova empresa', contact: 'Novo contato', deal: 'Novo negócio' };

  function formText(data: FormData, key: string): string {
    const value = data.get(key);
    return typeof value === 'string' ? value : '';
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (step === 'company') {
      if (companyMode === 'create') {
        const data = new FormData(event.currentTarget);
        const input: CreateCompanyInput = { razao: formText(data, 'razao').trim(), cnpj: formText(data, 'cnpj').trim(), segment: formText(data, 'segment').trim() };
        setSubmitting(true);
        try {
          const company = await apiRequest<CompanyDto>('/api/companies', { method: 'POST', body: input });
          setCompanyList((current) => [...current, company]);
          setCompanyId(company.id);
          setCompanyMode('existing');
          onCompanyCreated?.(company);
          setStep('contact');
        } catch (reason) {
          setError(errorMessage(reason));
        } finally {
          setSubmitting(false);
        }
        return;
      }
      if (!companyId || companyId === CREATE_NEW) { setError('Selecione uma empresa.'); return; }
      setStep('contact');
      return;
    }

    if (step === 'contact') {
      if (contactMode === 'create') {
        const data = new FormData(event.currentTarget);
        const input: CreateContactInput = {
          name: formText(data, 'name').trim(),
          roleTitle: formText(data, 'roleTitle').trim(),
          email: formText(data, 'email').trim(),
          phone: formText(data, 'phone').trim(),
          type: (formText(data, 'type') as CreateContactInput['type']) ?? 'Lead',
          companyPjId: formText(data, 'companyPjId'),
        };
        setSubmitting(true);
        try {
          const contact = await apiRequest<ContactDto>('/api/contacts', { method: 'POST', body: input });
          setContactList((current) => [...current, contact]);
          setContactId(contact.id);
          setContactMode('existing');
          onContactCreated?.(contact);
          setStep('deal');
        } catch (reason) {
          setError(errorMessage(reason));
        } finally {
          setSubmitting(false);
        }
        return;
      }
      if (!contactId || contactId === CREATE_NEW) { setError('Selecione um contato.'); return; }
      setStep('deal');
      return;
    }

    const data = new FormData(event.currentTarget);
    const valueCents = parseCurrencyToCents(formText(data, 'value'));
    if (valueCents === null) { setError('Informe um valor válido maior ou igual a zero.'); return; }
    const input: CreateDealInput = {
      title: formText(data, 'title').trim(),
      valueCents,
      contactId: contactId,
      funnelId: formText(data, 'funnelId') || selectedFunnelId,
      channel: (formText(data, 'channel') || 'Direto') as DealChannel,
    };
    if (!input.title) { setError('Informe o nome do negócio.'); return; }
    if (!availableFunnels.length || !input.funnelId) { setError('Selecione um funil com etapas.'); return; }
    setSubmitting(true);
    try {
      const deal = await apiRequest<DealDto>('/api/deals', { method: 'POST', body: input });
      onCreated(deal);
    } catch (reason) {
      setError(errorMessage(reason));
      setSubmitting(false);
    }
  }

  async function createDefaultFunnel() {
    setError(null);
    let created: FunnelDto;
    try {
      created = await apiRequest<FunnelDto>('/api/funnels', { method: 'POST', body: { name: 'Funil padrão', dot: '#FA541C' } });
    } catch (reason) {
      setError(errorMessage(reason));
      return;
    }
    const stages = ['Prospecção', 'Diagnóstico', 'Proposta Enviada', 'Fechamento'];
    try {
      for (let index = 0; index < stages.length; index++) {
        await apiRequest(`/api/funnels/${encodeURIComponent(created.id)}/stages`, { method: 'POST', body: { name: stages[index], position: index, reqs: [] } });
      }
    } catch (reason) {
      setError(errorMessage(reason));
      return;
    }
    setFunnelList((current) => [...current, created]);
    setFunnelId(created.id);
    onFunnelCreated?.(created);
  }

  const goBack = () => setStep(step === 'deal' ? 'contact' : 'company');

  return (
    <Modal title={stepTitles[step]} onClose={onClose} dismissDisabled={submitting}>
      <form className="create-deal-form" onSubmit={(event) => { void handleSubmit(event); }}>
        {error && <div className="form-error" role="alert"><Icon name="warning" size={17} /><span>{error}</span></div>}
        {step === 'company' && (
          <>
            <p className="modal-intro">Cadastre a empresa do negócio.</p>
            {companyList.length > 0 ? (
              <>
                <label className="field"><span>Empresa</span><select className="text-input" required value={companyId} onChange={(event) => { setCompanyId(event.target.value); setCompanyMode(event.target.value === CREATE_NEW ? 'create' : 'existing'); }} disabled={submitting}>{companyList.map((company) => <option key={company.id} value={company.id}>{company.razao}</option>)}<option value={CREATE_NEW}>Criar nova empresa…</option></select></label>
                {companyMode === 'create' && (
                  <>
                    <p className="field-hint">Preencha os dados fiscais da nova empresa.</p>
                    <label className="field"><span>Razão social</span><input className="text-input" name="razao" required minLength={2} maxLength={160} /></label>
                    <label className="field"><span>CNPJ</span><input className="text-input" name="cnpj" required minLength={11} maxLength={18} inputMode="numeric" placeholder="00.000.000/0000-00" /></label>
                    <label className="field"><span>Segmento</span><input className="text-input" name="segment" required minLength={2} maxLength={80} /></label>
                  </>
                )}
              </>
            ) : (
              <>
                <p className="field-hint">Não há empresas cadastradas. Cadastre a primeira empresa para continuar.</p>
                <label className="field"><span>Razão social</span><input className="text-input" name="razao" required minLength={2} maxLength={160} /></label>
                <label className="field"><span>CNPJ</span><input className="text-input" name="cnpj" required minLength={11} maxLength={18} inputMode="numeric" placeholder="00.000.000/0000-00" /></label>
                <label className="field"><span>Segmento</span><input className="text-input" name="segment" required minLength={2} maxLength={80} /></label>
              </>
            )}
          </>
        )}
        {step === 'contact' && (
          <>
            <p className="modal-intro">Cadastre o contato do negócio.</p>
            {contactList.length > 0 && (
              <>
                <label className="field"><span>Contato existente</span><select className="text-input" required value={contactId} onChange={(event) => { setContactId(event.target.value); setContactMode(event.target.value === CREATE_NEW ? 'create' : 'existing'); }} disabled={submitting}>{contactList.map((contact) => <option key={contact.id} value={contact.id}>{contact.name} — {contact.company.razao}</option>)}<option value={CREATE_NEW}>Criar novo contato…</option></select></label>
              </>
            )}
            {contactList.length === 0 && <p className="field-hint">Não há contatos cadastrados. Cadastre o primeiro contato.</p>}
            {contactMode === 'create' && (
              <>
                <p className="field-hint">Preencha os dados do novo contato.</p>
                <label className="field"><span>Empresa</span><select className="text-input" name="companyPjId" required defaultValue={companyId || (companyList[0]?.id ?? '')} disabled={submitting}>{companyList.map((company) => <option key={company.id} value={company.id}>{company.razao}</option>)}</select></label>
                <label className="field"><span>Nome</span><input className="text-input" name="name" required minLength={2} maxLength={160} /></label>
                <label className="field"><span>Cargo</span><input className="text-input" name="roleTitle" required minLength={2} maxLength={120} /></label>
                <label className="field"><span>E-mail</span><input className="text-input" name="email" type="email" required maxLength={254} /></label>
                <label className="field"><span>Telefone</span><input className="text-input" name="phone" required minLength={8} maxLength={32} /></label>
                <label className="field"><span>Tipo</span><select className="text-input" name="type" required><option value="Lead">Lead</option><option value="Cliente">Cliente</option></select></label>
              </>
            )}
          </>
        )}
        {step === 'deal' && (
          <>
            <p className="modal-intro">Cadastre o negócio com contato, valor e funil definidos.</p>
            <label className="field"><span>Empresa</span><select className="text-input" required value={companyId} disabled>{companyList.map((company) => <option key={company.id} value={company.id}>{company.razao}</option>)}</select></label>
            <label className="field"><span>Contato</span><select className="text-input" required value={contactId} disabled>{contactList.map((contact) => <option key={contact.id} value={contact.id}>{contact.name} — {contact.company.razao}</option>)}</select></label>
            <label className="field"><span>Funil</span>{availableFunnels.length ? (
              <select className="text-input" required value={selectedFunnelId} onChange={(event) => setFunnelId(event.target.value)} disabled={submitting}>{availableFunnels.map((funnel) => <option key={funnel.id} value={funnel.id}>{funnel.name}</option>)}</select>
            ) : (
              <button className="button button-primary" type="button" onClick={() => { void createDefaultFunnel(); }} disabled={submitting}>Criar funil padrão</button>
            )}</label>
            {!availableFunnels.length && <p className="field-hint">Não há funis com etapas. Crie um funil padrão para continuar.</p>}
            <label className="field"><span>Nome do negócio</span><input className="text-input" name="title" required minLength={3} maxLength={160} placeholder="Ex.: Implantação para matriz" /></label>
            <label className="field"><span>Valor (R$)</span><input className="text-input" name="value" required inputMode="decimal" value={value} onChange={(event) => setValue(event.target.value)} disabled={submitting} placeholder="0,00" /></label>
            <label className="field"><span>Canal</span><select className="text-input" name="channel" required value={channel} onChange={(event) => setChannel(event.target.value as DealChannel)} disabled={submitting}>{dealChannels.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
          </>
        )}
        <div className="modal-actions">
          {step !== 'company' && <button className="button button-secondary" type="button" onClick={goBack} disabled={submitting}>Voltar</button>}
          <button className="button button-secondary" type="button" onClick={onClose} disabled={submitting}>Cancelar</button>
          <button className="button button-primary" type="submit" disabled={submitting}>{submitting ? <><span className="button-spinner" /> {step === 'deal' ? 'Criando…' : 'Avançando…'}</> : <><Icon name="plus" size={15} /> {step === 'deal' ? 'Criar negócio' : 'Avançar'}</>}</button>
        </div>
      </form>
    </Modal>
  );
}
