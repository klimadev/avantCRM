import { useCallback, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { formatFileSize } from '../lib/format';
import { Button } from '@/components/ui/button';

/** Página isolada do componente InboxComposer para revisão visual de variantes.
 * Renderiza apenas o composer, com recursos reais (mesmos hooks/estilos da produção),
 * e um switch de variantes para comparar diferentes apresentações do anexo.
 */
export function ComposerSandboxPage() {
  const navigate = useNavigate();
  const [variant, setVariant] = useState<Variant>('default');
  const [draft] = useState('');
  const [attachments, setAttachments] = useState<File[]>([]);
  const [quotedReply] = useState<{ messageId: string; senderName: string | null; text: string | null; mediaKind?: string } | null>(null);
  const variantCfg = useMemo(() => VARIANTS[variant], [variant]);

  const handleRemove = useCallback((idx: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== idx));
  }, []);

  const canSend = draft.trim().length > 0 || attachments.length > 0;

  const variantButtons = VARIANT_ORDER.map((v) => {
    const cfg = VARIANTS[v];
    return (
      <Button
        key={v}
        type="button"
        size="sm"
        className={variant === v ? 'is-active' : ''}
        onClick={() => setVariant(v)}
        title={cfg.label}
      >
        {cfg.label}
      </Button>
    );
  });

  // Aplica a variante: define anexos iniciais, citação e draft de exemplo.
  const demoAttachments = useMemo(() => {
    if (variantCfg.attachments === 'none') return [];
    const files: File[] = [];
    if (variantCfg.attachments === 'image' || variantCfg.attachments === 'mixed') {
      files.push(new File(['fake-image-content'], 'image.png', { type: 'image/png' }));
    }
    if (variantCfg.attachments === 'video' || variantCfg.attachments === 'mixed') {
      files.push(new File(['fake-video-content'], 'video.mp4', { type: 'video/mp4' }));
    }
    if (variantCfg.attachments === 'document' || variantCfg.attachments === 'mixed') {
      files.push(new File(['fake-doc-content'], 'documento.pdf', { type: 'application/pdf' }));
    }
    return files;
  }, [variantCfg.attachments]);

  // Sincroniza anexos demo quando a variante muda.
  useMemo(() => {
    setAttachments(demoAttachments);
  }, [demoAttachments]);

  return (
    <section className="flex flex-col h-[100dvh] min-h-[100dvh] max-h-[100dvh] bg-background text-foreground text-[14px] leading-[1.5] overflow-hidden" aria-label="Sandbox do compositor">
      <header className="flex items-center justify-between gap-2 px-4 py-3 border-b border-border shrink-0">
        <Button asChild variant="ghost" onClick={() => navigate('/')}>
          <Link to="/">
            <Icon name="chevron-left" size={16} aria-hidden="true" /> Voltar
          </Link>
        </Button>
        <div className="flex gap-1" role="radiogroup" aria-label="Variantes do composer">
          {variantButtons}
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-4">
        <div className="flex flex-col gap-3 border border-border rounded-lg p-4">
          <div className="wf-quoted">
            {variantCfg.quotedReply ? 'Cotação: Cliente — Olá, preciso de ajuda…' : '—'}
          </div>
          {variantCfg.warning && <div className="wf-warning">⚠ Anexo excede o limite de 25 MB.</div>}
          <div className="wf-attachments">
            {attachments.length === 0 && <span className="wf-empty">sem anexos</span>}
            {attachments.map((f, i) => (
              <div key={i} className="wf-attachment">
                <span className="wf-thumb" />
                <span className="wf-name">{f.name}</span>
                <span className="wf-size">{formatFileSize(f.size)}</span>
                <button type="button" className="wf-remove" onClick={() => handleRemove(i)}>×</button>
              </div>
            ))}
          </div>
          <div className="wf-textarea">{draft || 'Escreva sua mensagem…'}</div>
          <div className="wf-bar">
            <button type="button" className="wf-btn">📎</button>
            <button type="button" className="wf-btn">😊</button>
            <button type="button" className="wf-send" disabled={!canSend}>Enviar</button>
          </div>
        </div>
          <div className="mt-4 border-t border-border pt-4 space-y-2">
            <h3>Estado atual</h3>
            <ul>
              <li>Variante: <strong>{variantCfg.label}</strong></li>
              <li>Anexos: {attachments.length} ({attachments.map((f) => `${f.name} (${formatFileSize(f.size)})`).join(', ') || 'nenhum'})</li>
              <li>Draft: {draft.length} caracteres</li>
              <li>Citação: {quotedReply ? 'ativa' : 'inativa'}</li>
              <li>Aviso de anexo: {variantCfg.warning ? 'ativo' : 'inativo'}</li>
            </ul>
          </div>
        </div>
    </section>
  );
}

type Variant = 'default' | 'compact' | 'wide' | 'image' | 'document' | 'warning' | 'quoted';

interface VariantCfg {
  label: string;
  attachments: 'none' | 'image' | 'video' | 'document' | 'mixed';
  quotedReply: boolean;
  warning: boolean;
}

const VARIANT_ORDER: Variant[] = ['default', 'compact', 'wide', 'image', 'document', 'warning', 'quoted'];

const VARIANTS: Record<Variant, VariantCfg> = {
  default: { label: 'Padrão', attachments: 'none', quotedReply: false, warning: false },
  compact: { label: 'Compacto', attachments: 'none', quotedReply: false, warning: false },
  wide: { label: 'Largo', attachments: 'none', quotedReply: false, warning: false },
  image: { label: 'Com imagem', attachments: 'image', quotedReply: false, warning: false },
  document: { label: 'Com documento', attachments: 'document', quotedReply: false, warning: false },
  warning: { label: 'Com aviso', attachments: 'none', quotedReply: false, warning: true },
  quoted: { label: 'Com citação', attachments: 'none', quotedReply: true, warning: false },
};
