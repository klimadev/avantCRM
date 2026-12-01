import { useState } from 'react';
import type { FocusEvent, FormEvent } from 'react';
import type { CompanyDto, CreateCompanyInput } from '@avantcrm/contracts';
import { apiRequest, errorMessage } from '../../lib/api';
import { Icon } from '../Icon';
import { Modal } from '../Ui';

interface CompanyFormModalProps {
  onClose: () => void;
  onSaved: (company: CompanyDto) => void;
}

interface BrasilApiCompany {
  nome?: string | null;
  cnae_fiscal_descricao?: string | null;
}

const BRASIL_API_CNPJ = (digits: string) => `https://brasilapi.com.br/api/cnpj/v1/${digits}`;

export function CompanyFormModal({ onClose, onSaved }: CompanyFormModalProps) {
  const [razao, setRazao] = useState('');
  const [cnpj, setCnpj] = useState('');
  const [segment, setSegment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [lookuping, setLookuping] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCnpjBlur(event: FocusEvent<HTMLInputElement>) {
    const digits = event.target.value.replace(/\D/g, '');
    if (digits.length !== 14) return;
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
    const input: CreateCompanyInput = { razao: razao.trim(), cnpj: cnpj.trim(), segment: segment.trim() };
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

  return (
    <Modal title="Nova empresa PJ" onClose={onClose} dismissDisabled={submitting}>
      <form className="create-deal-form" onSubmit={(event) => { void handleSubmit(event); }}>
        <p className="modal-intro">Cadastre os dados fiscais e o segmento da empresa.</p>
        {error && <div className="form-error" role="alert"><Icon name="warning" size={17} /><span>{error}</span></div>}
        <label className="field"><span>Razão social</span><input className="text-input" required minLength={2} maxLength={160} value={razao} onChange={(event) => setRazao(event.target.value)} disabled={submitting} /></label>
        <label className="field"><span>CNPJ</span><input className="text-input" required minLength={11} maxLength={18} inputMode="numeric" value={cnpj} onChange={(event) => setCnpj(event.target.value)} onBlur={(event) => { void handleCnpjBlur(event); }} disabled={submitting || lookuping} aria-busy={lookuping} placeholder="00.000.000/0000-00" />{lookuping && <span className="field-hint"><span className="button-spinner" aria-hidden="true" /> Consultando CNPJ…</span>}</label>
        <label className="field"><span>Segmento</span><input className="text-input" required minLength={2} maxLength={80} value={segment} onChange={(event) => setSegment(event.target.value)} disabled={submitting} /></label>
        <div className="modal-actions"><button className="button button-secondary" type="button" onClick={onClose} disabled={submitting}>Cancelar</button><button className="button button-primary" type="submit" disabled={submitting}>{submitting ? <><span className="button-spinner" /> Salvando…</> : <><Icon name="plus" size={15} /> Criar empresa</>}</button></div>
      </form>
    </Modal>
  );
}
