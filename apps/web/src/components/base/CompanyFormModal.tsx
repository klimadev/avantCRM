import { useId, useRef, useState } from 'react';
import type { FocusEvent, FormEvent } from 'react';
import type { CompanyDto, CreateCompanyInput, DocumentType } from '@avantcrm/contracts';
import { apiRequest, errorMessage } from '../../lib/api';
import { Icon } from '../Icon';
import { Sheet } from '../Sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface CompanyFormModalProps {
  onClose: () => void;
  onSaved: (company: CompanyDto) => void;
}

interface BrasilApiCompany {
  nome?: string | null;
  cnae_fiscal_descricao?: string | null;
}

const BRASIL_API_CNPJ = (digits: string) => `https://brasilapi.com.br/api/cnpj/v1/${digits}`;

function formatDocument(type: DocumentType, value: string): string {
  const digits = value.replace(/\D/g, '');
  if (type === 'CNPJ' && digits.length === 14) {
    return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12, 14)}`;
  }
  if (type === 'CPF' && digits.length === 11) {
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9, 11)}`;
  }
  return value;
}

function getPlaceholder(type: DocumentType): string {
  return type === 'CNPJ' ? '00.000.000/0000-00' : '000.000.000-00';
}

function getMinLength(type: DocumentType): number {
  return type === 'CNPJ' ? 14 : 11;
}

function getMaxLength(type: DocumentType): number {
  return type === 'CNPJ' ? 18 : 14;
}

export function CompanyFormModal({ onClose, onSaved }: CompanyFormModalProps) {
  const [razao, setRazao] = useState('');
  const [documentType, setDocumentType] = useState<DocumentType>('CNPJ');
  const [document, setDocument] = useState('');
  const [segment, setSegment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [lookuping, setLookuping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const formId = useId();

  async function handleDocumentBlur(event: FocusEvent<HTMLInputElement>) {
    const digits = event.target.value.replace(/\D/g, '');
    const expectedLength = documentType === 'CNPJ' ? 14 : 11;
    if (digits.length !== expectedLength) return;
    if (documentType === 'CPF') return; // No external API for CPF

    setLookuping(true);
    setError(null);
    try {
      const response = await fetch(BRASIL_API_CNPJ(digits));
      if (!response.ok) throw new Error('Não foi possível consultar o CNPJ. Preencha os campos manualmente.');
      const payload = (await response.json()) as BrasilApiCompany;
      if (payload.nome) setRazao(payload.nome.trim());
      if (payload.cnae_fiscal_descricao) setSegment(payload.cnae_fiscal_descricao.trim());
    } catch {
      // Consulta externa falhou: não bloqueia o cadastro, deixa preenchimento manual livre.
    } finally {
      setLookuping(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input: CreateCompanyInput = {
      razao: razao.trim(),
      document: { type: documentType, value: document.trim() },
      segment: segment.trim(),
    };
    setSubmitting(true);
    setError(null);
    try {
      const company = await apiRequest<CompanyDto>('/api/companies', { method: 'POST', body: input });
      onSaved(company);
    } catch (reason) {
      setError(errorMessage(reason));
      setSubmitting(false);
    }
  }

  const formattedDocument = formatDocument(documentType, document);

  return (
    <Sheet
      open
      onClose={onClose}
      title={documentType === 'CPF' ? 'Novo cadastro PF' : 'Nova empresa'}
      subtitle={documentType === 'CPF' ? 'Cadastre a pessoa física (autônomo) e o segmento.' : 'Cadastre os dados fiscais e o segmento da empresa.'}
      width="md"
      dismissDisabled={submitting}
      footer={(
        <>
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>Cancelar</Button>
          <Button type="submit" form={formId} disabled={submitting}>{submitting ? <><span className="animate-spin h-4 w-4 border-2 border-current rounded-full border-b-transparent" aria-hidden="true" />Salvando…</> : <><Icon name="plus" size={15} aria-hidden="true" />{documentType === 'CPF' ? 'Criar cadastro PF' : 'Criar empresa'}</>}</Button>
        </>
      )}
    >
      <form ref={formRef} id={formId} className="flex flex-col min-h-[calc(100%-48px)] gap-4" onSubmit={(event) => { void handleSubmit(event); }}>
        {error && <div className="flex items-start gap-2 text-destructive text-xs font-medium border border-destructive/20 bg-destructive/5 rounded-md" role="alert"><Icon name="warning" size={17} /><span>{error}</span></div>}
        <div className="flex flex-col gap-1">
          <Label className="text-xs font-medium text-ink-900">{documentType === 'CPF' ? 'Nome do autônomo' : 'Razão social'}</Label>
          <Input required minLength={2} maxLength={160} value={razao} onChange={(event) => setRazao(event.target.value)} disabled={submitting} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="flex flex-col gap-1"><label className="text-xs font-medium text-ink-900">Tipo de documento</label>
            <Select value={documentType} onValueChange={(v) => setDocumentType(v as DocumentType)} disabled={submitting}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="CNPJ">CNPJ</SelectItem>
                <SelectItem value="CPF">CPF</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="sr-only">{documentType}</label>
            <input
              className="tabular-nums"
              required
              minLength={getMinLength(documentType)}
              maxLength={getMaxLength(documentType)}
              inputMode="numeric"
              value={formattedDocument}
              onChange={(event) => setDocument(event.target.value.replace(/\D/g, ''))}
              onBlur={(event) => { void handleDocumentBlur(event); }}
              disabled={submitting || lookuping}
              aria-busy={lookuping}
              placeholder={getPlaceholder(documentType)}
            />
            {lookuping && <span className="text-ink-950 text-[11px] font-medium"><span className="size-4 rounded-full border-2 border-current border-r-transparent animate-spin" aria-hidden="true" /> Consultando CNPJ…</span>}
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <Label className="text-xs font-medium text-ink-900">Segmento</Label>
          <Input required minLength={2} maxLength={80} value={segment} onChange={(event) => setSegment(event.target.value)} disabled={submitting} />
        </div>
      </form>
    </Sheet>
  );
}