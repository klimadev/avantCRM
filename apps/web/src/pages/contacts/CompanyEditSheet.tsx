import { useState } from 'react';
import type { CompanyDto, DocumentType, UpdateCompanyInput } from '@avantcrm/contracts';
import { formatDocument } from '@avantcrm/contracts';
import { Icon } from '../../components/Icon';
import { Sheet } from '../../components/Sheet';
import { apiRequest, errorMessage } from '../../lib/api';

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
        <button type="button" className="button button-secondary" onClick={onClose} disabled={submitting}>Cancelar</button>
        <button type="submit" form="contacts-company-edit-form" className="button button-primary" disabled={submitting}>{submitting ? 'Salvando…' : 'Salvar alterações'}</button>
      </>}>
      <form id="contacts-company-edit-form" className="contacts-createform" onSubmit={(e) => { void handleSubmit(e); }}>
        <div className="contacts-form-err" role="alert" aria-live="polite">{error && <><Icon name="warning" size={15} /><span>{error}</span></>}</div>
        <label className="field"><span>{documentType === 'CPF' ? 'Nome do autônomo' : 'Razão social'}</span>
          <input className="text-input" required minLength={2} maxLength={160} value={razao} onChange={(e) => setRazao(e.target.value)} disabled={submitting} /></label>
        <div className="field-row">
          <label className="field field-half"><span>Tipo de documento</span>
            <select className="text-input" value={documentType} onChange={(e) => setDocumentType(e.target.value as DocumentType)} disabled={submitting}>
              <option value="CNPJ">CNPJ</option><option value="CPF">CPF</option>
            </select></label>
          <label className="field field-half"><span>{documentType}{currentDoc ? ` (atual: ${currentDoc})` : ''}</span>
            <input className="text-input tabular-nums" inputMode="numeric" maxLength={18} value={document} onChange={(e) => setDocument(e.target.value)} disabled={submitting} placeholder={currentDoc || (documentType === 'CNPJ' ? '00.000.000/0001-00' : '000.000.000-00')} /></label>
        </div>
        <label className="field"><span>Segmento</span>
          <input className="text-input" required minLength={2} maxLength={80} value={segment} onChange={(e) => setSegment(e.target.value)} disabled={submitting} /></label>
        <p className="field-hint">Deixe o documento vazio para manter o atual.</p>
      </form>
    </Sheet>
  );
}
