import { useState } from 'react';
import type { CompanyDto, ContactDto, CreateContactInput, DocumentType } from '@avantcrm/contracts';
import { contactOrigins, createContactSchema } from '@avantcrm/contracts';
import { Icon } from '../../components/Icon';
import { Sheet } from '../../components/Sheet';
import { FieldError, validateForm } from '../../components/FieldErrors';
import { apiRequest, errorMessage, fieldErrorsOf } from '../../lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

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
        <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>Cancelar</Button>
        <Button type="submit" form="contacts-create-form" disabled={submitDisabled}>{submitting ? 'Criando…' : 'Salvar contato'}</Button>
      </>}>
      <form id="contacts-create-form" className="space-y-3" onSubmit={(e) => { void handleSubmit(e); }}>
        <div className="flex items-start gap-2 text-destructive text-xs font-medium border border-destructive/20 bg-destructive/5 px-2 py-1 rounded-md" role="alert" aria-live="polite">{error && <><Icon name="warning" size={15} /><span>{error}</span></>}</div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2" role="radiogroup" aria-label="Tipo de contato">
          {([
            ['PF', 'PF sem empresa', 'CPF, sem vínculo.'],
            ['PF_EMPRESA', 'PF vinculada', 'CPF e empresa existente.'],
            ['PJ_EMPRESA', 'PJ com CNPJ', 'Empresa é o próprio contato.'],
          ] as [Kind, string, string][]).map(([value, title, desc]) => (
            <button key={value} type="button" role="radio" aria-checked={kind === value} className={`flex flex-col items-start gap-1 px-3 py-2 rounded-lg border border-border text-sm transition-all ${kind === value ? 'bg-primary text-primary-foreground border-primary' : 'text-muted-foreground hover:bg-muted hover:text-primary'}`}
              onClick={() => { setKind(value); setCompanyPjId(''); setDocument(''); }}>
              <span className="font-medium">{title}</span>
              <span className="text-xs">{desc}</span>
            </button>
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <Label className="text-xs font-medium text-ink-900">Nome</Label>
            <Input required value={name} onChange={(e) => setName(e.target.value)} disabled={submitting} placeholder="Nome completo" aria-invalid={!!fieldErrors.name} />
            <FieldError errors={fieldErrors} field="name" />
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-xs font-medium text-ink-900">Cargo</Label>
            <Input required value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} disabled={submitting} placeholder="Cargo / função" aria-invalid={!!fieldErrors.roleTitle} />
            <FieldError errors={fieldErrors} field="roleTitle" />
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-xs font-medium text-ink-900">E-mail</Label>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} disabled={submitting} placeholder="nome@empresa.com.br" aria-invalid={!!fieldErrors.email} />
            <FieldError errors={fieldErrors} field="email" />
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-xs font-medium text-ink-900">Telefone / WhatsApp</Label>
            <Input required type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} disabled={submitting} placeholder="(11) 90000-0000" aria-invalid={!!fieldErrors.phone} className="tabular-nums" />
            <FieldError errors={fieldErrors} field="phone" />
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-xs font-medium text-ink-900">{documentType}{companyRequired ? '' : ' (opcional)'}</Label>
            <Input required={companyRequired} inputMode="numeric" maxLength={18} value={document} onChange={(e) => setDocument(e.target.value)} disabled={submitting} placeholder={documentType === 'CNPJ' ? '00.000.000/0001-00' : '000.000.000-00'} aria-invalid={!!(fieldErrors.document || fieldErrors['document.value'])} className="tabular-nums" />
            <FieldError errors={fieldErrors} field={fieldErrors['document.value'] ? 'document.value' : 'document'} />
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-xs font-medium text-ink-900">Tipo</Label>
            <Select value={type} onValueChange={(v) => setType(v as ContactDto['type'])} disabled={submitting}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Lead">Lead</SelectItem>
                <SelectItem value="Cliente">Cliente</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-xs font-medium text-ink-900">Origem</Label>
            <Select value={origin} onValueChange={(v) => setOrigin(v)} disabled={submitting}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {contactOrigins.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {companyRequired && (
            <div className="flex flex-col gap-1">
              <Label className="text-xs font-medium text-ink-900">Empresa</Label>
              <select className="border border-border rounded-lg px-3 py-2 bg-background" required value={companyPjId} onChange={(e) => setCompanyPjId(e.target.value)} disabled={submitting || !eligibleCompanies.length}>
                <option value="">Selecione uma empresa</option>
                {eligibleCompanies.map((c) => <option key={c.id} value={c.id}>{c.razao}</option>)}
              </select>
              {!eligibleCompanies.length && <span className="text-xs text-muted-foreground">Cadastre uma empresa antes na seção Empresas.</span>}
            </div>
          )}
        </div>
        {kind === 'PJ_EMPRESA' && (
          <p className="text-xs text-muted-foreground">Modo PJ: a empresa terá a <strong>mesma razão social e o mesmo CNPJ</strong> informados.</p>
        )}
      </form>
    </Sheet>
  );
}
