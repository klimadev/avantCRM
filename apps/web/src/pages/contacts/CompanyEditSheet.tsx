import { useState } from 'react';
import type { CompanyDto, DocumentType, UpdateCompanyInput } from '@avantcrm/contracts';
import { formatDocument } from '@avantcrm/contracts';
import { Icon } from '../../components/Icon';
import { Sheet } from '../../components/Sheet';
import { apiRequest, errorMessage } from '../../lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

/**
 * Editar empresa (extraído de ContactsPage na rodada 15): razão social por
 * tipo de documento (PJ/PF), troca de documento opcional (vazio mantém).
 * Documento formatado via contracts — mesma fonte da página.
 */

function companyDocText(company: CompanyDto): string {
  if (company.documentType === 'CNPJ' && company.cnpj) return formatDocument('CNPJ', company.cnpj);
  if (company.documentType === 'CPF' && company.cpf) return formatDocument('CPF', company.cpf);
  return company.cnpj ?? company.cpf ?? '';
}

export function CompanyEditSheet({ company, onClose, onSaved }: { company: CompanyDto; onClose: () => void; onSaved: (company: CompanyDto) => void }) {
  const [razao, setRazao] = useState(company.razao);
  const [segment, setSegment] = useState(company.segment);
  const [documentType, setDocumentType] = useState<DocumentType>(company.documentType);
  const [document, setDocument] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const currentDoc = companyDocText(company);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const wire: Record<string, unknown> = {};
    if (razao.trim() !== company.razao) wire.razaoSocial = razao.trim();
    if (segment.trim() !== company.segment) wire.segmento = segment.trim();
    const input = wire as UpdateCompanyInput;
    const rawDoc = document.trim();
    if (rawDoc) input.document = { type: documentType, value: rawDoc };
    if (Object.keys(input).length === 0) { onClose(); return; }
    setSubmitting(true); setError(null);
    try { onSaved(await apiRequest<CompanyDto>(`/api/companies/${encodeURIComponent(company.id)}`, { method: 'PATCH', body: input })); }
    catch (reason) { setError(errorMessage(reason)); setSubmitting(false); }
  }

  return (
    <Sheet open title="Editar empresa" subtitle={company.razao} width="md" dismissDisabled={submitting} onClose={onClose}
      footer={<>
        <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>Cancelar</Button>
        <Button type="submit" form="contacts-company-edit-form" disabled={submitting}>{submitting ? 'Salvando…' : 'Salvar alterações'}</Button>
      </>}>
      <form id="contacts-company-edit-form" className="grid grid-cols-1 sm:grid-cols-2 gap-3" onSubmit={(e) => { void handleSubmit(e); }}>
        <div className={`min-h-[20px] flex items-center gap-2 text-destructive text-xs font-semibold ${!error ? 'hidden' : ''}`} role="alert" aria-live="polite">{error && <><Icon name="warning" size={15} /><span>{error}</span></>}</div>
        <div className="flex flex-col gap-1">
          <Label className="text-xs font-medium text-ink-900">{documentType === 'CPF' ? 'Nome do autônomo' : 'Razão social'}</Label>
          <Input required minLength={2} maxLength={160} value={razao} onChange={(e) => setRazao(e.target.value)} disabled={submitting} />
        </div>
        <div className="flex flex-col gap-1">
          <Label className="text-xs font-medium text-ink-900">Tipo de documento</Label>
          <Select value={documentType} onValueChange={(v) => setDocumentType(v as DocumentType)} disabled={submitting}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="CNPJ">CNPJ</SelectItem>
              <SelectItem value="CPF">CPF</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1 sm:col-span-2">
          <Label className="text-xs font-medium text-ink-900">{documentType}{currentDoc ? ` (atual: ${currentDoc})` : ''}</Label>
          <Input inputMode="numeric" maxLength={18} value={document} onChange={(e) => setDocument(e.target.value)} disabled={submitting} placeholder={currentDoc || (documentType === 'CNPJ' ? '00.000.000/0001-00' : '000.000.000-00')} className="tabular-nums" />
          <p className="text-[11px] text-muted-foreground">Deixe o documento vazio para manter o atual.</p>
        </div>
        <div className="flex flex-col gap-1 sm:col-span-2">
          <Label className="text-xs font-medium text-ink-900">Segmento</Label>
          <Input required minLength={2} maxLength={80} value={segment} onChange={(e) => setSegment(e.target.value)} disabled={submitting} />
        </div>
      </form>
    </Sheet>
  );
}
