import { useState } from 'react';
import type { CompanyDto, ContactDto, CreateContactInput, DocumentType } from '@avantcrm/contracts';
import { contactOrigins, createContactSchema } from '@avantcrm/contracts';
import { Icon } from '../../components/Icon';
import { Sheet } from '../../components/Sheet';
import { FieldError, validateForm } from '../../components/FieldErrors';
import { apiRequest, errorMessage, fieldErrorsOf } from '../../lib/api';

/**
 * Novo contato (extraído de ContactsPage na rodada 15): três modos
 * (PF sem empresa, PF vinculada, PJ com CNPJ); validação pelo mesmo schema
 * do backend (contracts) com feedback por campo.
 */

type Kind = 'PF' | 'PF_EMPRESA' | 'PJ_EMPRESA';

export function ContactCreateSheet({ companies, onClose, onSaved }: { companies: CompanyDto[]; onClose: () => void; onSaved: (contact: ContactDto) => void }) {
  const [name, setName] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [type, setType] = useState<ContactDto['type']>('Lead');
  const [origin, setOrigin] = useState<string>('Direto');
  const [kind, setKind] = useState<Kind>('PF');
  const [companyPjId, setCompanyPjId] = useState('');
  const [document, setDocument] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const companyRequired = kind !== 'PF';
  const documentType: DocumentType = kind === 'PJ_EMPRESA' ? 'CNPJ' : 'CPF';
  const eligibleCompanies = kind === 'PJ_EMPRESA' ? companies.filter((c) => c.documentType === 'CNPJ') : companies;
  const submitDisabled = submitting || (companyRequired && !eligibleCompanies.length);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const input: CreateContactInput = { name: name.trim(), roleTitle: roleTitle.trim(), email: email.trim(), phone: phone.trim(), type, origin: origin as CreateContactInput['origin'] };
    const value = document.trim();
    if (value) input.document = { type: documentType, value };
    if (companyRequired && companyPjId) input.companyPjId = companyPjId;
    // Mesmo schema do backend (contracts): valida aqui, feedback por campo.
    const check = validateForm(createContactSchema, input);
    setFieldErrors(check.fieldErrors);
    if (check.message) { setError(check.message); return; }
    setSubmitting(true); setError(null);
    try { onSaved(await apiRequest<ContactDto>('/api/contacts', { method: 'POST', body: check.data ?? input })); }
    catch (reason) { setFieldErrors(fieldErrorsOf(reason)); setError(errorMessage(reason)); setSubmitting(false); }
  }

  return (
    <Sheet open title="Novo contato" subtitle="Escolha o modo — o documento muda junto." width="md" dismissDisabled={submitting} onClose={onClose}
      footer={<>
        <button type="button" className="button button-secondary" onClick={onClose} disabled={submitting}>Cancelar</button>
        <button type="submit" form="contacts-create-form" className="button button-primary" disabled={submitDisabled}>{submitting ? 'Criando…' : 'Salvar contato'}</button>
      </>}>
      <form id="contacts-create-form" className="contacts-createform" onSubmit={(e) => { void handleSubmit(e); }}>
        <div className="contacts-form-err" role="alert" aria-live="polite">{error && <><Icon name="warning" size={15} /><span>{error}</span></>}</div>
        <div className="contacts-mode-row" role="radiogroup" aria-label="Tipo de contato">
          {([
            ['PF', 'PF sem empresa', 'CPF, sem vínculo.'],
            ['PF_EMPRESA', 'PF vinculada', 'CPF e empresa existente.'],
            ['PJ_EMPRESA', 'PJ com CNPJ', 'Empresa é o próprio contato.'],
          ] as [Kind, string, string][]).map(([value, title, desc]) => (
            <button key={value} type="button" role="radio" aria-checked={kind === value} className="contacts-mode-card"
              onClick={() => { setKind(value); setCompanyPjId(''); setDocument(''); }}>
              <span className="contacts-mode-t">{title}</span>
              <span className="contacts-mode-d">{desc}</span>
            </button>
          ))}
        </div>
        <label className="field"><span>Nome</span><input className="text-input" required value={name} onChange={(e) => setName(e.target.value)} disabled={submitting} placeholder="Nome completo" aria-invalid={!!fieldErrors.name} /><FieldError errors={fieldErrors} field="name" /></label>
        <label className="field"><span>Cargo</span><input className="text-input" required value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} disabled={submitting} placeholder="Cargo / função" aria-invalid={!!fieldErrors.roleTitle} /><FieldError errors={fieldErrors} field="roleTitle" /></label>
        <label className="field"><span>E-mail</span><input className="text-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} disabled={submitting} placeholder="nome@empresa.com.br" aria-invalid={!!fieldErrors.email} /><FieldError errors={fieldErrors} field="email" /></label>
        <label className="field"><span>Telefone / WhatsApp</span><input className="text-input tabular-nums" required type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} disabled={submitting} placeholder="(11) 90000-0000" aria-invalid={!!fieldErrors.phone} /><FieldError errors={fieldErrors} field="phone" /></label>
        <label className="field"><span>{documentType}{companyRequired ? '' : ' (opcional)'}</span>
          <input className="text-input tabular-nums" required={companyRequired} inputMode="numeric" maxLength={18} value={document} onChange={(e) => setDocument(e.target.value)} disabled={submitting} placeholder={documentType === 'CNPJ' ? '00.000.000/0001-00' : '000.000.000-00'} aria-invalid={!!(fieldErrors.document || fieldErrors['document.value'])} /><FieldError errors={fieldErrors} field={fieldErrors['document.value'] ? 'document.value' : 'document'} /></label>
        <label className="field"><span>Tipo</span>
          <select className="text-input" value={type} onChange={(e) => setType(e.target.value as ContactDto['type'])} disabled={submitting}>
            <option value="Lead">Lead</option><option value="Cliente">Cliente</option>
          </select></label>
        <label className="field"><span>Origem</span>
          <select className="text-input" value={origin} onChange={(e) => setOrigin(e.target.value)} disabled={submitting}>
            {contactOrigins.map((o) => <option key={o} value={o}>{o}</option>)}
          </select></label>
        {companyRequired && (
          <label className="field"><span>Empresa</span>
            <select className="text-input" required value={companyPjId} onChange={(e) => setCompanyPjId(e.target.value)} disabled={submitting || !eligibleCompanies.length}>
              <option value="">Selecione uma empresa</option>
              {eligibleCompanies.map((c) => <option key={c.id} value={c.id}>{c.razao}</option>)}
            </select>
            {!eligibleCompanies.length && <span className="field-hint">Cadastre uma empresa antes na seção Empresas.</span>}
          </label>
        )}
        {kind === 'PJ_EMPRESA' && (
          <p className="contacts-consequence">Modo PJ: a empresa terá a <strong>mesma razão social e o mesmo CNPJ</strong> informados.</p>
        )}
      </form>
    </Sheet>
  );
}
