import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type {
  CompanyDto,
  ContactDto,
  CreateCompanyInput,
  CreateContactInput,
  CreateDealInput,
  DealDto,
  FunnelDto,
  StageDto,
} from '@avantcrm/contracts';
import { dealChannels } from '@avantcrm/contracts';
import { apiRequest, errorMessage } from '../lib/api';
import { formatCurrency, parseCurrencyToCents } from '../lib/format';
import '../styles/create-deal.css';
import { Icon } from './Icon';
import { Sheet } from './Sheet';
type Step = 'company' | 'contact' | 'deal';
type Mode = 'existing' | 'create' | 'none';
type DealChannel = NonNullable<CreateDealInput['channel']>;

function formatCompanyDocument(company: CompanyDto): string {
  if (company.documentType === 'CNPJ' && company.cnpj) {
    const digits = company.cnpj.replace(/\D/g, '');
    return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12, 14)}`;
  }
  if (company.documentType === 'CPF' && company.cpf) {
    const digits = company.cpf.replace(/\D/g, '');
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9, 11)}`;
  }
  return '';
}

const steps: { id: Step; label: string }[] = [
  { id: 'company', label: 'Contratante' },
  { id: 'contact', label: 'Contato' },
  { id: 'deal', label: 'Negócio' },
];

function sortedStages(funnel: FunnelDto): StageDto[] {
  return [...funnel.stages].sort((a, b) => a.position - b.position);
}

interface CreateDealDrawerProps {
  companies: CompanyDto[];
  contacts: ContactDto[];
  funnels: FunnelDto[];
  onClose: () => void;
  onCreated: (deal: DealDto) => void;
  onCompanyCreated?: (company: CompanyDto) => void;
  onContactCreated?: (contact: ContactDto) => void;
  onFunnelCreated?: (funnel: FunnelDto) => void;
}

export function CreateDealDrawer({
  companies,
  contacts,
  funnels,
  onClose,
  onCreated,
  onCompanyCreated,
  onContactCreated,
  onFunnelCreated,
}: CreateDealDrawerProps) {
  const [companyList, setCompanyList] = useState(companies);
  const [contactList, setContactList] = useState(contacts);
  const [funnelList, setFunnelList] = useState(funnels);
  const [defaultFunnelDraftId, setDefaultFunnelDraftId] = useState<string | null>(null);
  const defaultFunnelDraft = funnelList.find((funnel) => funnel.id === defaultFunnelDraftId) ?? null;
  const availableFunnels = funnelList.filter((funnel) => funnel.stages.length > 0 && funnel.id !== defaultFunnelDraftId);
  const [step, setStep] = useState<Step>('company');
  const [companyMode, setCompanyMode] = useState<Mode>(companies.length ? 'existing' : 'create');
  const [contactMode, setContactMode] = useState<Mode>(contacts.length ? 'existing' : 'create');
  const [companyId, setCompanyId] = useState('');
  const [contactId, setContactId] = useState('');
  const [companyQuery, setCompanyQuery] = useState('');
  const [contactQuery, setContactQuery] = useState('');
  const [funnelId, setFunnelId] = useState('');
  const [companyForm, setCompanyForm] = useState({ razao: '', documentType: 'CNPJ' as 'CNPJ' | 'CPF', document: '', segment: '' });
  const [contactForm, setContactForm] = useState<{ name: string; roleTitle: string; email: string; phone: string; type: CreateContactInput['type']; documentType: 'CNPJ' | 'CPF' | null; document: string; companyPjId: string | null }>({
    name: '', roleTitle: '', email: '', phone: '', type: 'Lead', documentType: null, document: '', companyPjId: null,
  });
  const [stageId, setStageId] = useState(() => availableFunnels[0] ? sortedStages(availableFunnels[0])[0]?.id ?? '' : '');
  const [title, setTitle] = useState('');
  const [value, setValue] = useState('');
  const [channel, setChannel] = useState<DealChannel>('Direto');
  const [submitting, setSubmitting] = useState(false);
  const [creatingDefaultFunnel, setCreatingDefaultFunnel] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestInFlight = useRef(false);
  const selectedCompany = companyList.find((company) => company.id === companyId) ?? null;
  const selectedContact = contactList.find((contact) => contact.id === contactId) ?? null;
  const companyContacts = useMemo(
    () => {
      if (companyMode === 'none') {
        return contactList.filter((contact) => contact.companyPjId === null).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
      }
      return contactList.filter((contact) => contact.companyPjId === companyId).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    },
    [companyMode, companyId, contactList],
  );
  const filteredCompanies = useMemo(() => {
    const query = companyQuery.trim().toLocaleLowerCase('pt-BR');
    if (!query) return companyList;
    return companyList.filter((company) => [company.razao, formatCompanyDocument(company), company.segment]
      .some((text) => text.toLocaleLowerCase('pt-BR').includes(query)));
  }, [companyList, companyQuery]);
  const filteredContacts = useMemo(() => {
    const query = contactQuery.trim().toLocaleLowerCase('pt-BR');
    if (!query) return companyContacts;
    return companyContacts.filter((contact) => [contact.name, contact.roleTitle, contact.email]
      .some((text) => text.toLocaleLowerCase('pt-BR').includes(query)));
  }, [companyContacts, contactQuery]);
  const selectedFunnelId = availableFunnels.some((funnel) => funnel.id === funnelId) ? funnelId : availableFunnels[0]?.id ?? '';
  const selectedFunnel = availableFunnels.find((funnel) => funnel.id === selectedFunnelId) ?? null;
  const initialStages = selectedFunnel ? sortedStages(selectedFunnel) : [];
  const selectedStageId = initialStages.some((stage) => stage.id === stageId) ? stageId : initialStages[0]?.id ?? '';
  const stepIndex = steps.findIndex((item) => item.id === step);
  /* Variante B: direção da troca de etapa, posta nos handlers de
     avançar/voltar (sem ler ref no render — react-hooks/refs). */
  const [stepDir, setStepDir] = useState<'next' | 'back'>('next');
  const goStep = (next: Step) => {
    setStepDir(steps.findIndex((s) => s.id === next) < stepIndex ? 'back' : 'next');
    setStep(next);
  };
  const formId = useId();
  const stepIntroRef = useRef<HTMLParagraphElement>(null);
  const hasMounted = useRef(false);

  useEffect(() => {
    if (!hasMounted.current) {
      hasMounted.current = true;
      return;
    }
    stepIntroRef.current?.focus();
  }, [step]);

  const requestClose = useCallback(() => {
    if (!requestInFlight.current) onClose();
  }, [onClose]);

  function beginRequest(): boolean {
    if (requestInFlight.current) return false;
    requestInFlight.current = true;
    setSubmitting(true);
    return true;
  }

  function endRequest() {
    requestInFlight.current = false;
    setSubmitting(false);
  }

  function selectCompany(id: string) {
    setCompanyMode('existing');
    setCompanyId(id);
    setContactId((current) => contactList.find((contact) => contact.id === current)?.companyPjId === id ? current : '');
    setContactMode(contactList.some((contact) => contact.companyPjId === id) ? 'existing' : 'create');
    setError(null);
  }

  function contactBelongs(contact: ContactDto | null): boolean {
    if (!contact) return false;
    return contact.companyPjId === companyId || (companyMode === 'none' && contact.companyPjId === null);
  }

  function updateValue(raw: string) {
    const digits = raw.replace(/\D/g, '');
    if (!digits) { setValue(''); return; }
    const padded = digits.padStart(3, '0');
    const cents = parseCurrencyToCents(`${padded.slice(0, -2)},${padded.slice(-2)}`);
    if (cents !== null) setValue(formatCurrency(cents, true));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (requestInFlight.current) return;
    setError(null);

    if (step === 'company') {
      if (companyMode === 'existing') {
        if (!selectedCompany) { setError('Selecione uma empresa.'); return; }
        if (!contactBelongs(selectedContact)) {
          setContactId('');
          setContactMode(companyContacts.length ? 'existing' : 'create');
        }
        goStep('contact');
        return;
      }
      if (companyMode === 'none') {
        setContactId('');
        setContactForm((current) => ({ ...current, companyPjId: null }));
        setContactMode(companyContacts.length ? 'existing' : 'create');
        goStep('contact');
        return;
      }
      const input: CreateCompanyInput = {
        razao: companyForm.razao.trim(),
        document: { type: companyForm.documentType, value: companyForm.document.trim() },
        segment: companyForm.segment.trim(),
      };
      if (!beginRequest()) return;
      try {
        const company = await apiRequest<CompanyDto>('/api/companies', { method: 'POST', body: input });
        setCompanyList((current) => [...current, company]);
        setCompanyId(company.id);
        setCompanyMode('existing');
        setContactId('');
        setContactMode('create');
        onCompanyCreated?.(company);
        goStep('contact');
      } catch (reason) {
        setError(errorMessage(reason));
      } finally {
        endRequest();
      }
      return;
    }

    if (step === 'contact') {
      if (contactMode === 'existing') {
        if (!selectedContact || !contactBelongs(selectedContact)) {
          setError('Selecione um contato da empresa.');
          return;
        }
        goStep('deal');
        return;
      }
      if (companyMode !== 'none' && !companyId) { setError('Selecione uma empresa antes de cadastrar o contato.'); return; }
      const input: CreateContactInput = {
        name: contactForm.name.trim(),
        roleTitle: contactForm.roleTitle.trim(),
        email: contactForm.email.trim(),
        phone: contactForm.phone.trim(),
        type: contactForm.type,
        companyPjId:
          contactForm.documentType === 'CNPJ'
            ? (contactForm.companyPjId || companyId || undefined)
            : companyMode === 'none'
              ? undefined
              : contactForm.companyPjId ?? companyId ?? undefined,
        ...(contactForm.documentType && contactForm.document ? { document: { type: contactForm.documentType, value: contactForm.document.trim() } } : {}),
      };
      if (!beginRequest()) return;
      try {
        const contact = await apiRequest<ContactDto>('/api/contacts', { method: 'POST', body: input });
        setContactList((current) => [...current, contact]);
        setContactId(contact.id);
        setContactMode('existing');
        onContactCreated?.(contact);
        goStep('deal');
      } catch (reason) {
        setError(errorMessage(reason));
      } finally {
        endRequest();
      }
      return;
    }

    const valueCents = parseCurrencyToCents(value);
    if (valueCents === null || valueCents > 1_000_000_000_000) {
      setError('Informe um valor entre R$ 0,00 e R$ 10.000.000.000,00.');
      return;
    }
    if (title.trim().length < 3) { setError('Informe um nome de negócio com ao menos 3 caracteres.'); return; }
    if (!selectedContact || !contactBelongs(selectedContact)) { setError('Selecione um contato da empresa.'); return; }
    if (!selectedFunnelId || !selectedStageId) { setError('Selecione um funil e uma etapa inicial.'); return; }
    const input: CreateDealInput = {
      title: title.trim(),
      valueCents,
      contactId,
      funnelId: selectedFunnelId,
      stageId: selectedStageId,
      channel,
    };
    if (!beginRequest()) return;
    try {
      const deal = await apiRequest<DealDto>('/api/deals', { method: 'POST', body: input });
      onCreated(deal);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      endRequest();
    }
  }

  async function createDefaultFunnel() {
    if (!beginRequest()) return;
    setCreatingDefaultFunnel(true);
    setError(null);
    const saveFunnel = (funnel: FunnelDto) => {
      setFunnelList((current) => current.some((item) => item.id === funnel.id)
        ? current.map((item) => item.id === funnel.id ? funnel : item)
        : [...current, funnel]);
      onFunnelCreated?.(funnel);
    };
    try {
      let created = defaultFunnelDraft ?? await apiRequest<FunnelDto>('/api/funnels', {
        method: 'POST',
        body: { name: 'Funil padrão', dot: '#FA541C' },
      });
      if (!defaultFunnelDraft) {
        setDefaultFunnelDraftId(created.id);
        saveFunnel(created);
      }
      const names = ['Prospecção', 'Diagnóstico', 'Proposta Enviada', 'Fechamento'];
      for (let index = created.stages.length; index < names.length; index++) {
        const stage = await apiRequest<StageDto>(`/api/funnels/${encodeURIComponent(created.id)}/stages`, {
          method: 'POST',
          body: { name: names[index], position: index, reqs: [] },
        });
        created = { ...created, stages: [...created.stages, stage] };
        saveFunnel(created);
      }
      setDefaultFunnelDraftId(null);
      setFunnelId(created.id);
      setStageId(sortedStages(created)[0]?.id ?? '');
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setCreatingDefaultFunnel(false);
      endRequest();
    }
  }

  const loadingLabel = creatingDefaultFunnel ? 'Criando funil padrão…' : step === 'company' ? 'Cadastrando empresa…' : step === 'contact' ? 'Cadastrando contato…' : 'Criando negócio…';
  const submitLabel = step === 'company' ? 'Avançar para Contato →' : step === 'contact' ? 'Avançar para Negócio →' : 'Criar negócio';

  return (
    <Sheet open onClose={requestClose} title="Novo negócio" testId="create-deal-drawer" width="lg" dismissDisabled={submitting} initialSnap="full" footer={<>{step === 'company' ? <button className="button button-secondary" type="button" onClick={requestClose} disabled={submitting}>Cancelar</button> : <button className="button button-secondary" type="button" onClick={() => { setError(null); goStep(step === 'deal' ? 'contact' : 'company'); }} disabled={submitting}>← Voltar</button>}<button className="button button-primary create-deal-primary" type="submit" form={formId} disabled={submitting}>{submitting ? loadingLabel : submitLabel}</button></>}>
      <span className="sr-only" role="status" aria-live="polite">{submitting ? loadingLabel : ''}</span>
      <div className="create-deal-wizard">
        <ol className="create-deal-stepper" aria-label="Etapas do novo negócio">
          {steps.map((item, index) => {
            const state = index < stepIndex ? 'complete' : index === stepIndex ? 'current' : 'future';
            return (
              <li key={item.id} className={state} aria-current={state === 'current' ? 'step' : undefined}>
                <span className="create-deal-step-marker">{state === 'complete' ? <Icon name="check" size={13} /> : index + 1}</span>
                <span>{item.label}</span>
                <span className="sr-only">{state === 'complete' ? ' (concluído)' : state === 'current' ? ' (atual)' : ' (pendente)'}</span>
              </li>
            );
          })}
        </ol>
        <form id={formId} className="create-deal-form" aria-busy={submitting} onSubmit={(event) => { void handleSubmit(event); }}>
          {error && <div className="form-error" role="alert"><Icon name="warning" size={17} /><span>{error}</span></div>}
          <fieldset key={step} className={`create-deal-step-fields sheet-step-enter${stepDir === 'back' ? ' sheet-step-enter--back' : ''}`} disabled={submitting}>
            {step === 'company' && (
              <>
                <p className="create-deal-intro" ref={stepIntroRef} tabIndex={-1}>Passo 1 de 3 · Quem é o contratante?</p>
                <div className="create-deal-mode" role="group" aria-label="Origem da empresa">
                  <button type="button" aria-pressed={companyMode === 'existing'} className={companyMode === 'existing' ? 'active' : ''} onClick={() => { setCompanyMode('existing'); setError(null); }} disabled={!companyList.length}>Selecionar existente</button>
                  <button type="button" aria-pressed={companyMode === 'create'} className={companyMode === 'create' ? 'active' : ''} onClick={() => { setCompanyMode('create'); setError(null); }}>Cadastrar nova empresa</button>
                  <button type="button" aria-pressed={companyMode === 'none'} className={companyMode === 'none' ? 'active' : ''} onClick={() => { setCompanyMode('none'); setContactId(''); setContactForm((current) => ({ ...current, companyPjId: null })); setError(null); }}>Pessoa física (sem empresa)</button>
                </div>
                {companyMode === 'existing' ? (
                  <>
                    <label className="create-deal-search"><span className="sr-only">Buscar empresa</span><Icon name="search" size={16} /><input className="text-input" type="search" value={companyQuery} onChange={(event) => setCompanyQuery(event.target.value)} placeholder="Buscar por razão social, documento ou segmento" /></label>
                    <ul className="create-deal-choices" aria-label="Empresas encontradas">
                      {filteredCompanies.map((company) => (
                        <li key={company.id}><button type="button" className={company.id === companyId ? 'selected' : ''} aria-pressed={company.id === companyId} onClick={() => selectCompany(company.id)}><span><strong>{company.razao}</strong><small>{company.segment} · {formatCompanyDocument(company)}</small></span>{company.id === companyId && <Icon name="check" size={17} />}</button></li>
                      ))}
                      {!filteredCompanies.length && <li className="create-deal-empty">Nenhuma empresa encontrada. Ajuste a busca ou cadastre uma nova.</li>}
                    </ul>
                  </>
                ) : companyMode === 'create' ? (
                  <div className="create-deal-fields-grid">
                    <p className="field-hint">Os dados fiscais identificam a empresa em contatos e negócios.</p>
                    <label className="field"><span>Razão social</span><input className="text-input" required minLength={2} maxLength={160} value={companyForm.razao} onChange={(event) => setCompanyForm((current) => ({ ...current, razao: event.target.value }))} /></label>
                    <div className="field-row">
                      <label className="field field-half"><span>Tipo de documento</span>
                        <select className="text-input" value={companyForm.documentType} onChange={(event) => setCompanyForm((current) => ({ ...current, documentType: event.target.value as 'CNPJ' | 'CPF' }))}>
                          <option value="CNPJ">CNPJ</option>
                          <option value="CPF">CPF</option>
                        </select>
                      </label>
                      <label className="field field-half"><span>{companyForm.documentType}</span>
                        <input
                          className="text-input"
                          required
                          minLength={companyForm.documentType === 'CNPJ' ? 14 : 11}
                          maxLength={companyForm.documentType === 'CNPJ' ? 18 : 14}
                          inputMode="numeric"
                          placeholder={companyForm.documentType === 'CNPJ' ? '00.000.000/0000-00' : '000.000.000-00'}
                          value={companyForm.document}
                          onChange={(event) => setCompanyForm((current) => ({ ...current, document: event.target.value.replace(/\D/g, '') }))}
                        />
                      </label>
                    </div>
                    <label className="field"><span>Segmento</span><input className="text-input" required minLength={2} maxLength={80} value={companyForm.segment} onChange={(event) => setCompanyForm((current) => ({ ...current, segment: event.target.value }))} /></label>
                  </div>
                ) : (
                  <p className="field-hint">O negócio será fechado diretamente com a pessoa física, sem empresa vinculada.</p>
                )}
              </>
            )}
            {step === 'contact' && (
              <>
                <p className="create-deal-intro" ref={stepIntroRef} tabIndex={-1}>{companyMode === 'none' ? 'Passo 2 de 3 · Quem é o contato?' : 'Passo 2 de 3 · Quem representa essa empresa?'}</p>
                <div className="create-deal-context"><Icon name="building" size={17} /><span>{companyMode === 'none' ? 'Contato direto (pessoa física, sem empresa)' : <><>Vinculado a </><strong>{selectedCompany?.razao}</strong></>}</span></div>
                <div className="create-deal-mode" role="group" aria-label="Origem do contato">
                  <button type="button" aria-pressed={contactMode === 'existing'} className={contactMode === 'existing' ? 'active' : ''} onClick={() => { setContactMode('existing'); setError(null); }} disabled={!companyContacts.length}>Selecionar existente</button>
                  <button type="button" aria-pressed={contactMode === 'create'} className={contactMode === 'create' ? 'active' : ''} onClick={() => { setContactMode('create'); setError(null); }}>Cadastrar novo contato</button>
                </div>
                {contactMode === 'existing' ? (
                  <>
                    <label className="create-deal-search"><span className="sr-only">Buscar contato</span><Icon name="search" size={16} /><input className="text-input" type="search" value={contactQuery} onChange={(event) => setContactQuery(event.target.value)} placeholder={`Buscar contato${companyMode === 'none' ? ' (sem empresa)' : ` de ${selectedCompany?.razao ?? 'empresa'}`}`} /></label>
                    <ul className="create-deal-choices" aria-label="Contatos da empresa">
                      {filteredContacts.map((contact) => (
                        <li key={contact.id}><button type="button" className={contact.id === contactId ? 'selected' : ''} aria-pressed={contact.id === contactId} onClick={() => { setContactId(contact.id); setError(null); }}><span><strong>{contact.name}</strong><small>{contact.roleTitle} · {contact.email}</small></span>{contact.id === contactId && <Icon name="check" size={17} />}</button></li>
                      ))}
                      {!filteredContacts.length && <li className="create-deal-empty">Nenhum contato encontrado para esta empresa.</li>}
                    </ul>
                  </>
                ) : (
                  <div className="create-deal-fields-grid">
                    <p className="field-hint">{companyMode === 'none' ? 'O contato será cadastrado como pessoa física, sem empresa vinculada.' : `O contato será vinculado automaticamente a ${selectedCompany?.razao}.`}</p>
                    <label className="field"><span>Nome</span><input className="text-input" required minLength={2} maxLength={160} value={contactForm.name} onChange={(event) => setContactForm((current) => ({ ...current, name: event.target.value }))} /></label>
                    <label className="field"><span>Cargo</span><input className="text-input" required minLength={2} maxLength={120} value={contactForm.roleTitle} onChange={(event) => setContactForm((current) => ({ ...current, roleTitle: event.target.value }))} /></label>
                    <label className="field"><span>E-mail (opcional)</span><input className="text-input" type="email" maxLength={254} value={contactForm.email} onChange={(event) => setContactForm((current) => ({ ...current, email: event.target.value }))} /></label>
                    <label className="field"><span>Telefone</span><input className="text-input" required minLength={8} maxLength={32} value={contactForm.phone} onChange={(event) => setContactForm((current) => ({ ...current, phone: event.target.value }))} /></label>
                    <label className="field"><span>Tipo</span><select className="text-input" required value={contactForm.type} onChange={(event) => setContactForm((current) => ({ ...current, type: event.target.value as CreateContactInput['type'] }))}><option value="Lead">Lead</option><option value="Cliente">Cliente</option></select></label>
                    <div className="field-row">
                      <label className="field field-half"><span>Tipo de documento</span>
                        <select className="text-input" value={contactForm.documentType ?? ''} onChange={(event) => setContactForm((current) => ({ ...current, documentType: event.target.value as 'CNPJ' | 'CPF' | null }))}>
                          <option value="">Nenhum</option>
                          <option value="CNPJ">CNPJ</option>
                          <option value="CPF">CPF</option>
                        </select>
                      </label>
                      <label className="field field-half"><span>{contactForm.documentType ?? 'Documento'}</span>
                        <input
                          className="text-input"
                          minLength={contactForm.documentType === 'CNPJ' ? 14 : contactForm.documentType === 'CPF' ? 11 : 0}
                          maxLength={contactForm.documentType === 'CNPJ' ? 18 : contactForm.documentType === 'CPF' ? 14 : 0}
                          inputMode="numeric"
                          placeholder={contactForm.documentType === 'CNPJ' ? '00.000.000/0000-00' : contactForm.documentType === 'CPF' ? '000.000.000-00' : 'Opcional'}
                          value={contactForm.document}
                          onChange={(event) => setContactForm((current) => ({ ...current, document: event.target.value.replace(/\D/g, '') }))}
                        />
                      </label>
                    </div>
                    {contactForm.documentType === 'CNPJ' ? (
                      <>
                        <label className="field"><span>Empresa (obrigatório para CNPJ)</span>
                          <select className="text-input" required value={contactForm.companyPjId ?? ''} onChange={(event) => setContactForm((current) => ({ ...current, companyPjId: event.target.value }))}>
                            <option value="">Selecione a empresa</option>
                            {companyList.filter((c) => c.documentType === 'CNPJ').map((c) => <option key={c.id} value={c.id}>{c.razao}</option>)}
                          </select>
                        </label>
                        <p className="field-hint">Cadastre a empresa com CNPJ para vincular; cadastros por CPF ficam disponíveis em Contatos.</p>
                      </>
                    ) : (
                      <input type="hidden" value={contactForm.companyPjId ?? ''} onChange={(event) => setContactForm((current) => ({ ...current, companyPjId: event.target.value }))} />
                    )}
                  </div>
                )}
              </>
            )}
            {step === 'deal' && (
              <>
                <p className="create-deal-intro" ref={stepIntroRef} tabIndex={-1}>Passo 3 de 3 · Qual é a oportunidade comercial?</p>
                <div className="create-deal-summary">{selectedCompany ? <span><Icon name="building" size={15} />{selectedCompany.razao}</span> : null}<span><Icon name="user" size={15} />{selectedContact?.name}</span></div>
                <div className="create-deal-fields-grid">
                  <label className="field"><span>Funil</span>{availableFunnels.length ? (
                    <select className="text-input" required value={selectedFunnelId} onChange={(event) => {
                      const next = availableFunnels.find((funnel) => funnel.id === event.target.value);
                      setFunnelId(event.target.value);
                      setStageId(next ? sortedStages(next)[0]?.id ?? '' : '');
                    }}>{availableFunnels.map((funnel) => <option key={funnel.id} value={funnel.id}>{funnel.name}</option>)}</select>
                  ) : <span className="field-hint">Nenhum funil pronto para receber negócios.</span>}</label>
                  {(!availableFunnels.length || defaultFunnelDraft) && <button className="button button-secondary" type="button" onClick={() => { void createDefaultFunnel(); }}>{creatingDefaultFunnel ? 'Criando funil padrão…' : defaultFunnelDraft ? 'Continuar criando funil padrão' : 'Criar funil padrão'}</button>}
                  {defaultFunnelDraft ? <p className="field-hint">O funil padrão está incompleto. Continue para criar somente as etapas restantes.</p> : !availableFunnels.length && <p className="field-hint">Não há funis com etapas. Crie o funil padrão para escolher a etapa inicial.</p>}
                  {availableFunnels.length > 0 && <label className="field"><span>Etapa inicial</span><select className="text-input" required value={selectedStageId} onChange={(event) => setStageId(event.target.value)}>{initialStages.map((stage) => <option key={stage.id} value={stage.id}>{stage.name}</option>)}</select></label>}
                  <label className="field"><span>Nome do negócio</span><input className="text-input" required minLength={3} maxLength={160} placeholder="Ex.: Implantação para matriz" value={title} onChange={(event) => setTitle(event.target.value)} /></label>
                  <label className="field"><span>Valor</span><input className="text-input create-deal-currency" required inputMode="decimal" placeholder="R$ 0,00" value={value} onChange={(event) => updateValue(event.target.value)} /></label>
                  <label className="field"><span>Canal</span><select className="text-input" required value={channel} onChange={(event) => setChannel(event.target.value as DealChannel)}>{dealChannels.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
                </div>
              </>
            )}
          </fieldset>
        </form>
      </div>
    </Sheet>
  );
}