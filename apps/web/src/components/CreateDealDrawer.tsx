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
import { Icon } from './Icon';
import { Sheet } from './Sheet';
import { Button } from './ui/button';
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
  const goStep = (next: Step) => {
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
        body: { name: 'Funil padrão', dot: '#FF6A2B' },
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
    <Sheet open onClose={requestClose} title="Novo negócio" testId="create-deal-drawer" width="lg" dismissDisabled={submitting} initialSnap="full" footer={<>{step === 'company' ? <Button variant="outline" type="button" onClick={requestClose} disabled={submitting}>Cancelar</Button> : <Button variant="outline" type="button" onClick={() => { setError(null); goStep(step === 'deal' ? 'contact' : 'company'); }} disabled={submitting}>← Voltar</Button>}<Button type="submit" form={formId} disabled={submitting}>{submitting ? loadingLabel : submitLabel}</Button></>}>
      <span className="sr-only" role="status" aria-live="polite">{submitting ? loadingLabel : ''}</span>
      <div className="min-h-full flex flex-col">
        <ol className="grid grid-cols-3 gap-1 mb-5" aria-label="Etapas do novo negócio">
          {steps.map((item, index) => {
            const state = index < stepIndex ? 'complete' : index === stepIndex ? 'current' : 'future';
            return (
              <li key={item.id} className={`relative flex min-w-0 items-center gap-[7px] px-2 py-[7px] text-xs font-bold transition-colors duration-180 border-b-2 ${state === 'complete' ? 'text-success border-success' : state === 'current' ? 'text-orange-700 border-orange-500' : 'text-ink-500 border-border'}`} aria-current={state === 'current' ? 'step' : undefined}>
                <span className="inline-grid size-5 place-items-center text-ink-700 bg-subtle border border-border-strong rounded-full text-xs">{state === 'complete' ? <Icon name="check" size={13} /> : index + 1}</span>
                <span>{item.label}</span>
                <span className="sr-only">{state === 'complete' ? ' (concluído)' : state === 'current' ? ' (atual)' : ' (pendente)'}</span>
              </li>
            );
          })}
        </ol>
        <form id={formId} className="flex min-h-[calc(100%-48px)] flex-col gap-4" aria-busy={submitting} onSubmit={(event) => { void handleSubmit(event); }}>
          {error && <div className="flex items-start gap-[7px] px-2.5 py-2 rounded-md border border-orange-200 bg-orange-100 text-orange-700 text-[11px]" role="alert"><Icon name="warning" size={17} /><span>{error}</span></div>}
          <fieldset key={step} className="grid min-w-0 gap-[14px] m-0 p-0 border-0" disabled={submitting}>
            {step === 'company' && (
              <>
                <p className="text-ink-700 text-[12px] font-semibold leading-[1.5]" ref={stepIntroRef} tabIndex={-1}>Passo 1 de 3 · Quem é o contratante?</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-1 p-1 bg-subtle rounded-lg" role="group" aria-label="Origem da empresa">
                  <button type="button" aria-pressed={companyMode === 'existing'} className={`min-h-8 px-2.5 text-ink-700 bg-transparent border border-transparent rounded-md text-xs font-bold transition-colors duration-150 ${companyMode === 'existing' ? 'text-orange-700 bg-card border-orange-200 shadow-xs' : ''}`} onClick={() => { setCompanyMode('existing'); setError(null); }} disabled={!companyList.length}>Selecionar existente</button>
                  <button type="button" aria-pressed={companyMode === 'create'} className={`min-h-8 px-2.5 text-ink-700 bg-transparent border border-transparent rounded-md text-xs font-bold transition-colors duration-150 ${companyMode === 'create' ? 'text-orange-700 bg-card border-orange-200 shadow-xs' : ''}`} onClick={() => { setCompanyMode('create'); setError(null); }}>Cadastrar nova empresa</button>
                  <button type="button" aria-pressed={companyMode === 'none'} className={`min-h-8 px-2.5 text-ink-700 bg-transparent border border-transparent rounded-md text-xs font-bold transition-colors duration-150 ${companyMode === 'none' ? 'text-orange-700 bg-card border-orange-200 shadow-xs' : ''}`} onClick={() => { setCompanyMode('none'); setContactId(''); setContactForm((current) => ({ ...current, companyPjId: null })); setError(null); }}>Pessoa física (sem empresa)</button>
                </div>
                {companyMode === 'existing' ? (
                  <>
                    <label className="relative block"><span className="sr-only">Buscar empresa</span><Icon name="search" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-500 pointer-events-none" /><input className="w-full h-9 px-9 pl-10 bg-input border border-border rounded-md text-[12px] placeholder:text-ink-400 focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 disabled:bg-subtle disabled:text-ink-500" type="search" value={companyQuery} onChange={(event) => setCompanyQuery(event.target.value)} placeholder="Buscar por razão social, documento ou segmento" /></label>
                    <ul className="grid max-h-[260px] gap-[6px] m-0 p-0 overflow-y-auto list-none" aria-label="Empresas encontradas">
                      {filteredCompanies.map((company) => (
                        <li key={company.id}><button type="button" className={`w-full min-h-[52px] flex items-center justify-between gap-3 px-[11px] py-[9px] text-ink-700 text-left bg-card border border-border rounded-[9px] transition-colors duration-150 ${company.id === companyId ? 'text-ink-950 bg-orange-100 border-orange-500' : ''}`} aria-pressed={company.id === companyId} onClick={() => selectCompany(company.id)}><span><strong>{company.razao}</strong><small className="block text-[11px] text-ink-500">{company.segment} · {formatCompanyDocument(company)}</small></span>{company.id === companyId && <Icon name="check" size={17} />}</button></li>
                      ))}
                      {!filteredCompanies.length && <li className="px-3 py-4 text-center text-ink-500 bg-sidebar rounded-[9px] text-[10px] leading-normal">Nenhuma empresa encontrada. Ajuste a busca ou cadastre uma nova.</li>}
                    </ul>
                  </>
                ) : companyMode === 'create' ? (
                  <div className="grid gap-3">
                    <p className="text-ink-500 text-[11px] font-normal leading-[1.45]">Os dados fiscais identificam a empresa em contatos e negócios.</p>
                    <label className="grid gap-[5px] text-ink-700 text-[11px] font-semibold"><span>Razão social</span><input className="w-full h-9 px-3 bg-input border border-border rounded-md text-[12px] placeholder:text-ink-400 focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 disabled:bg-subtle disabled:text-ink-500" required minLength={2} maxLength={160} value={companyForm.razao} onChange={(event) => setCompanyForm((current) => ({ ...current, razao: event.target.value }))} /></label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="grid gap-[5px] text-ink-700 text-[11px] font-semibold"><span>Tipo de documento</span><select className="w-full h-9 px-3 bg-input border border-border rounded-md text-[12px] placeholder:text-ink-400 focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 disabled:bg-subtle disabled:text-ink-500" value={companyForm.documentType} onChange={(event) => setCompanyForm((current) => ({ ...current, documentType: event.target.value as 'CNPJ' | 'CPF' }))}>
                          <option value="CNPJ">CNPJ</option>
                          <option value="CPF">CPF</option>
                        </select>
                      </label>
                      <label className="grid gap-[5px] text-ink-700 text-[11px] font-semibold"><span>{companyForm.documentType}</span>
                        <input
                          className="w-full h-9 px-3 bg-input border border-border rounded-md text-[12px] placeholder:text-ink-400 focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 disabled:bg-subtle disabled:text-ink-500"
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
                    <label className="grid gap-[5px] text-ink-700 text-[11px] font-semibold"><span>Segmento</span><input className="w-full h-9 px-3 bg-input border border-border rounded-md text-[12px] placeholder:text-ink-400 focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 disabled:bg-subtle disabled:text-ink-500" required minLength={2} maxLength={80} value={companyForm.segment} onChange={(event) => setCompanyForm((current) => ({ ...current, segment: event.target.value }))} /></label>
                  </div>
                ) : (
                  <p className="text-ink-500 text-[11px] font-normal leading-[1.45]">O negócio será fechado diretamente com a pessoa física, sem empresa vinculada.</p>
                )}
              </>
            )}
            {step === 'contact' && (
              <>
                <p className="text-ink-700 text-[12px] font-semibold leading-[1.5]" ref={stepIntroRef} tabIndex={-1}>{companyMode === 'none' ? 'Passo 2 de 3 · Quem é o contato?' : 'Passo 2 de 3 · Quem representa essa empresa?'}</p>
                <div className="flex items-center gap-[9px] px-3 py-[10px] text-orange-700 bg-orange-100 border border-orange-200 rounded-[9px]"><Icon name="building" size={17} /><span>{companyMode === 'none' ? 'Contato direto (pessoa física, sem empresa)' : <><>Vinculado a </><strong>{selectedCompany?.razao}</strong></>}</span></div>
                <div className="grid grid-cols-2 gap-1 p-1 bg-subtle rounded-lg" role="group" aria-label="Origem do contato">
                  <button type="button" aria-pressed={contactMode === 'existing'} className={`min-h-8 px-2.5 text-ink-700 bg-transparent border border-transparent rounded-md text-[10px] font-bold transition-colors duration-150 ${contactMode === 'existing' ? 'text-orange-700 bg-card border-orange-200 shadow-xs' : ''}`} onClick={() => { setContactMode('existing'); setError(null); }} disabled={!companyContacts.length}>Selecionar existente</button>
                  <button type="button" aria-pressed={contactMode === 'create'} className={`min-h-8 px-2.5 text-ink-700 bg-transparent border border-transparent rounded-md text-[10px] font-bold transition-colors duration-150 ${contactMode === 'create' ? 'text-orange-700 bg-card border-orange-200 shadow-xs' : ''}`} onClick={() => { setContactMode('create'); setError(null); }}>Cadastrar novo contato</button>
                </div>
                {contactMode === 'existing' ? (
                  <>
                    <label className="relative block"><span className="sr-only">Buscar contato</span><Icon name="search" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-500 pointer-events-none" /><input className="w-full h-9 px-9 pl-10 bg-input border border-border rounded-md text-[12px] placeholder:text-ink-400 focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 disabled:bg-subtle disabled:text-ink-500" type="search" value={contactQuery} onChange={(event) => setContactQuery(event.target.value)} placeholder={`Buscar contato${companyMode === 'none' ? ' (sem empresa)' : ` de ${selectedCompany?.razao ?? 'empresa'}`}`} /></label>
                    <ul className="grid max-h-[260px] gap-[6px] m-0 p-0 overflow-y-auto list-none" aria-label="Contatos da empresa">
                      {filteredContacts.map((contact) => (
                        <li key={contact.id}><button type="button" className={`w-full min-h-[52px] flex items-center justify-between gap-3 px-[11px] py-[9px] text-ink-700 text-left bg-card border border-border rounded-[9px] transition-colors duration-150 ${contact.id === contactId ? 'text-ink-950 bg-orange-100 border-orange-500' : ''}`} aria-pressed={contact.id === contactId} onClick={() => { setContactId(contact.id); setError(null); }}><span><strong>{contact.name}</strong><small className="block text-[11px] text-ink-500">{contact.roleTitle} · {contact.email}</small></span>{contact.id === contactId && <Icon name="check" size={17} />}</button></li>
                      ))}
                      {!filteredContacts.length && <li className="px-3 py-4 text-center text-ink-500 bg-sidebar rounded-[9px] text-[10px] leading-normal">Nenhum contato encontrado para esta empresa.</li>}
                    </ul>
                  </>
                ) : (
                  <div className="grid gap-3">
                    <p className="text-ink-500 text-[11px] font-normal leading-[1.45]">{companyMode === 'none' ? 'O contato será cadastrado como pessoa física, sem empresa vinculada.' : `O contato será vinculado automaticamente a ${selectedCompany?.razao}.`}</p>
                    <label className="grid gap-[5px] text-ink-700 text-[11px] font-semibold"><span>Nome</span><input className="w-full h-9 px-3 bg-input border border-border rounded-md text-[12px] placeholder:text-ink-400 focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 disabled:bg-subtle disabled:text-ink-500" required minLength={2} maxLength={160} value={contactForm.name} onChange={(event) => setContactForm((current) => ({ ...current, name: event.target.value }))} /></label>
                    <label className="grid gap-[5px] text-ink-700 text-[11px] font-semibold"><span>Cargo</span><input className="w-full h-9 px-3 bg-input border border-border rounded-md text-[12px] placeholder:text-ink-400 focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 disabled:bg-subtle disabled:text-ink-500" required minLength={2} maxLength={120} value={contactForm.roleTitle} onChange={(event) => setContactForm((current) => ({ ...current, roleTitle: event.target.value }))} /></label>
                    <label className="grid gap-[5px] text-ink-700 text-[11px] font-semibold"><span>E-mail (opcional)</span><input className="w-full h-9 px-3 bg-input border border-border rounded-md text-[12px] placeholder:text-ink-400 focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 disabled:bg-subtle disabled:text-ink-500" type="email" maxLength={254} value={contactForm.email} onChange={(event) => setContactForm((current) => ({ ...current, email: event.target.value }))} /></label>
                    <label className="grid gap-[5px] text-ink-700 text-[11px] font-semibold"><span>Telefone</span><input className="w-full h-9 px-3 bg-input border border-border rounded-md text-[12px] placeholder:text-ink-400 focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 disabled:bg-subtle disabled:text-ink-500" required minLength={8} maxLength={32} value={contactForm.phone} onChange={(event) => setContactForm((current) => ({ ...current, phone: event.target.value }))} /></label>
                    <label className="grid gap-[5px] text-ink-700 text-[11px] font-semibold"><span>Tipo</span><select className="w-full h-9 px-3 bg-input border border-border rounded-md text-[12px] placeholder:text-ink-400 focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 disabled:bg-subtle disabled:text-ink-500" required value={contactForm.type} onChange={(event) => setContactForm((current) => ({ ...current, type: event.target.value as CreateContactInput['type'] }))}><option value="Lead">Lead</option><option value="Cliente">Cliente</option></select></label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="grid gap-[5px] text-ink-700 text-[11px] font-semibold"><span>Tipo de documento</span>
                        <select className="w-full h-9 px-3 bg-input border border-border rounded-md text-[12px] placeholder:text-ink-400 focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 disabled:bg-subtle disabled:text-ink-500" value={contactForm.documentType ?? ''} onChange={(event) => setContactForm((current) => ({ ...current, documentType: event.target.value as 'CNPJ' | 'CPF' | null }))}>
                          <option value="">Nenhum</option>
                          <option value="CNPJ">CNPJ</option>
                          <option value="CPF">CPF</option>
                        </select>
                      </label>
                      <label className="grid gap-[5px] text-ink-700 text-[11px] font-semibold"><span>{contactForm.documentType ?? 'Documento'}</span>
                        <input
                          className="w-full h-9 px-3 bg-input border border-border rounded-md text-[12px] placeholder:text-ink-400 focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 disabled:bg-subtle disabled:text-ink-500"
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
                        <label className="grid gap-[5px] text-ink-700 text-[11px] font-semibold"><span>Empresa (obrigatório para CNPJ)</span>
                          <select className="w-full h-9 px-3 bg-input border border-border rounded-md text-[12px] placeholder:text-ink-400 focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 disabled:bg-subtle disabled:text-ink-500" required value={contactForm.companyPjId ?? ''} onChange={(event) => setContactForm((current) => ({ ...current, companyPjId: event.target.value }))}>
                            <option value="">Selecione a empresa</option>
                            {companyList.filter((c) => c.documentType === 'CNPJ').map((c) => <option key={c.id} value={c.id}>{c.razao}</option>)}
                          </select>
                        </label>
                        <p className="text-ink-500 text-[11px] font-normal leading-[1.45]">Cadastre a empresa com CNPJ para vincular; cadastros por CPF ficam disponíveis em Contatos.</p>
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
                <p className="text-ink-700 text-[12px] font-semibold leading-[1.5]" ref={stepIntroRef} tabIndex={-1}>Passo 3 de 3 · Qual é a oportunidade comercial?</p>
                <div className="flex flex-wrap gap-x-4 gap-y-2 py-2.5 text-ink-700 border-t border-border border-b border-border text-[10px]">{selectedCompany ? <span className="inline-flex min-w-0 items-center gap-[6px]"><Icon name="building" size={15} />{selectedCompany.razao}</span> : null}<span className="inline-flex min-w-0 items-center gap-[6px]"><Icon name="user" size={15} />{selectedContact?.name}</span></div>
                <div className="grid gap-3">
                  <label className="grid gap-[5px] text-ink-700 text-[11px] font-semibold"><span>Funil</span>{availableFunnels.length ? (
                    <select className="w-full h-9 px-3 bg-input border border-border rounded-md text-[12px] placeholder:text-ink-400 focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 disabled:bg-subtle disabled:text-ink-500" required value={selectedFunnelId} onChange={(event) => {
                      const next = availableFunnels.find((funnel) => funnel.id === event.target.value);
                      setFunnelId(event.target.value);
                      setStageId(next ? sortedStages(next)[0]?.id ?? '' : '');
                    }}>{availableFunnels.map((funnel) => <option key={funnel.id} value={funnel.id}>{funnel.name}</option>)}</select>
                  ) : <span className="text-ink-500 text-[11px] font-normal leading-[1.45]">Nenhum funil pronto para receber negócios.</span>}</label>
                  {(!availableFunnels.length || defaultFunnelDraft) && <Button variant="outline" type="button" onClick={() => { void createDefaultFunnel(); }}>{creatingDefaultFunnel ? 'Criando funil padrão…' : defaultFunnelDraft ? 'Continuar criando funil padrão' : 'Criar funil padrão'}</Button>}
                  {defaultFunnelDraft ? <p className="text-ink-500 text-[11px] font-normal leading-[1.45]">O funil padrão está incompleto. Continue para criar somente as etapas restantes.</p> : !availableFunnels.length && <p className="text-ink-500 text-[11px] font-normal leading-[1.45]">Não há funis com etapas. Crie o funil padrão para escolher a etapa inicial.</p>}
                  {availableFunnels.length > 0 && <label className="grid gap-[5px] text-ink-700 text-[11px] font-semibold"><span>Etapa inicial</span><select className="w-full h-9 px-3 bg-input border border-border rounded-md text-[12px] placeholder:text-ink-400 focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 disabled:bg-subtle disabled:text-ink-500" required value={selectedStageId} onChange={(event) => setStageId(event.target.value)}>{initialStages.map((stage) => <option key={stage.id} value={stage.id}>{stage.name}</option>)}</select></label>}
                  <label className="grid gap-[5px] text-ink-700 text-[11px] font-semibold"><span>Nome do negócio</span><input className="w-full h-9 px-3 bg-input border border-border rounded-md text-[12px] placeholder:text-ink-400 focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 disabled:bg-subtle disabled:text-ink-500" required minLength={3} maxLength={160} placeholder="Ex.: Implantação para matriz" value={title} onChange={(event) => setTitle(event.target.value)} /></label>
                  <label className="grid gap-[5px] text-ink-700 text-[11px] font-semibold"><span>Valor</span><input className="w-full h-9 px-3 bg-input border border-border rounded-md text-[12px] placeholder:text-ink-400 focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 disabled:bg-subtle disabled:text-ink-500 tabular" required inputMode="decimal" placeholder="R$ 0,00" value={value} onChange={(event) => updateValue(event.target.value)} /></label>
                  <label className="grid gap-[5px] text-ink-700 text-[11px] font-semibold"><span>Canal</span><select className="w-full h-9 px-3 bg-input border border-border rounded-md text-[12px] placeholder:text-ink-400 focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 disabled:bg-subtle disabled:text-ink-500" required value={channel} onChange={(event) => setChannel(event.target.value as DealChannel)}>{dealChannels.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
                </div>
              </>
            )}
          </fieldset>
        </form>
      </div>
    </Sheet>
  );
}