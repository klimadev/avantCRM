import type { ReactNode } from 'react';

export function DocSection({ id, tag, title, description, children }: {
  id: string;
  tag: string;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="ds-section" aria-labelledby={`${id}-title`}>
      <div className="ds-section-tag">{tag}</div>
      <h2 id={`${id}-title`} className="ds-section-title">{title}</h2>
      {description && <p className="ds-section-desc">{description}</p>}
      <div className="ds-section-body">{children}</div>
    </section>
  );
}

export function Demo({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="ds-demo">
      <span className="ds-demo-label">{label}</span>
      {children}
    </div>
  );
}
