import { useState } from 'react';
import type { FormEvent } from 'react';
import type { CompanyDto, CreateCompanyInput } from '@avantcrm/contracts';
import { apiRequest, errorMessage } from '../../lib/api';
import { Icon } from '../Icon';
import { Modal } from '../Ui';

interface CompanyFormModalProps {
  onClose: () => void;
  onSaved: (company: CompanyDto) => void;
}

export function CompanyFormModal({ onClose, onSaved }: CompanyFormModalProps) {
  const [razao, setRazao] = useState('');
  const [cnpj, setCnpj] = useState('');
  const [segment, setSegment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
        <label className="field"><span>CNPJ</span><input className="text-input" required minLength={11} maxLength={18} inputMode="numeric" value={cnpj} onChange={(event) => setCnpj(event.target.value)} disabled={submitting} placeholder="00.000.000/0000-00" /></label>
        <label className="field"><span>Segmento</span><input className="text-input" required minLength={2} maxLength={80} value={segment} onChange={(event) => setSegment(event.target.value)} disabled={submitting} /></label>
        <div className="modal-actions"><button className="button button-secondary" type="button" onClick={onClose} disabled={submitting}>Cancelar</button><button className="button button-primary" type="submit" disabled={submitting}>{submitting ? <><span className="button-spinner" /> Salvando…</> : <><Icon name="plus" size={15} /> Criar empresa</>}</button></div>
      </form>
    </Modal>
  );
}
