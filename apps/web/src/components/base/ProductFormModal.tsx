import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import type { CreateProductInput, ProductDto } from '@avantcrm/contracts';
import { apiRequest, errorMessage } from '../../lib/api';
import { parseCurrencyToCents } from '../../lib/format';
import { Icon } from '../Icon';
import { Sheet } from '../Sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface ProductFormModalProps {
  product?: ProductDto | undefined;
  onClose: () => void;
  onSaved: (product: ProductDto) => void;
}

export function ProductFormModal({ product, onClose, onSaved }: ProductFormModalProps) {
  const [name, setName] = useState(product?.name ?? '');
  const [price, setPrice] = useState(product ? (product.priceCents / 100).toFixed(2).replace('.', ',') : '');
  const [active, setActive] = useState(product?.active ?? true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const formId = useId();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const priceCents = parseCurrencyToCents(price);
    if (priceCents === null) {
      setError('Informe um preço válido maior ou igual a zero.');
      return;
    }
    const input: CreateProductInput = { name: name.trim(), priceCents, active };
    setSubmitting(true);
    setError(null);
    try {
      const saved = await apiRequest<ProductDto>(product ? `/api/products/${encodeURIComponent(product.id)}` : '/api/products', {
        method: product ? 'PATCH' : 'POST',
        body: input,
      });
      onSaved(saved);
    } catch (reason) {
      setError(errorMessage(reason));
      setSubmitting(false);
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={product ? 'Editar produto' : 'Novo produto'}
      subtitle="Defina o nome, o preço base e a disponibilidade no catálogo."
      width="md"
      dismissDisabled={submitting}
      footer={(
        <>
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>Cancelar</Button>
          <Button type="submit" form={formId} disabled={submitting}>{submitting ? <><span className="animate-spin h-4 w-4 border-2 border-current rounded-full border-b-transparent" aria-hidden="true" />Salvando…</> : <><Icon name="check" size={15} aria-hidden="true" />Salvar produto</>}</Button>
        </>
      )}
    >
      <form id={formId} className="grid grid-cols-1 sm:grid-cols-2 gap-3" onSubmit={(event) => { void handleSubmit(event); }}>
        {error && <div className="sm:col-span-2 flex items-start gap-2 text-destructive text-xs font-medium border border-destructive/20 bg-destructive/5 rounded-md" role="alert"><Icon name="warning" size={17} /><span>{error}</span></div>}
        <div className="flex flex-col gap-1 sm:col-span-2">
          <Label className="text-xs font-medium text-ink-900">Nome do produto ou serviço</Label>
          <Input required minLength={2} maxLength={120} value={name} onChange={(event) => setName(event.target.value)} disabled={submitting} />
        </div>
        <div className="flex flex-col gap-1 sm:col-span-2">
          <Label className="text-xs font-medium text-ink-900">Preço base (R$)</Label>
          <Input required inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} disabled={submitting} placeholder="0,00" />
        </div>
        <div className="flex items-center gap-2 sm:col-span-2">
          <input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} disabled={submitting} /> <span><strong>Produto ativo</strong><small className="text-muted-foreground">Disponível para ser associado a novos negócios.</small></span>
        </div>
      </form>
    </Sheet>
  );
}
