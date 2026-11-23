interface Swatch {
  hex: string;
  name: string;
  cssVar: string;
  role: string;
  dark?: boolean;
}

const NEUTRALS: Swatch[] = [
  { hex: '#FFFFFF', name: 'Canvas', cssVar: '--bg-canvas', role: 'Superfície principal (90%)' },
  { hex: '#FAFBFC', name: 'Página', cssVar: 'página doc', role: 'Fundo da página de documentação' },
  { hex: '#F7F8FA', name: 'Sidebar / Shell', cssVar: '--bg-sidebar', role: 'Hierarquia estrutural' },
  { hex: '#F2F4F7', name: 'Subtle', cssVar: '--bg-subtle', role: 'Chips, estados quentes, skeletons' },
  { hex: '#E8EBF0', name: 'Border', cssVar: '--border', role: 'Hairline — separação sem sombra' },
  { hex: '#D3D8E2', name: 'Border Strong', cssVar: '--border-strong', role: 'Bordas de botões e inputs' },
  { hex: '#9CA3AF', name: 'Ink 400', cssVar: '--ink-400', role: 'Texto desabilitado, labels de eixo' },
  { hex: '#6B7280', name: 'Ink 500', cssVar: '--ink-500', role: 'Texto secundário' },
  { hex: '#374151', name: 'Ink 700', cssVar: '--ink-700', role: 'Texto de apoio' },
  { hex: '#16181B', name: 'Ink 900', cssVar: '--ink-900', role: 'Títulos secundários', dark: true },
  { hex: '#111315', name: 'Ink 950', cssVar: '--ink-950', role: 'Texto principal, CTAs (8%)', dark: true },
];

const ACCENTS: Swatch[] = [
  { hex: '#FA541C', name: 'Signal Orange', cssVar: '--orange-500', role: 'Foco e sinal (2%)', dark: true },
  { hex: '#E0430E', name: 'Orange 600', cssVar: '--orange-600', role: 'Hover, eyebrow, erro', dark: true },
  { hex: '#FFD0BF', name: 'Orange 200', cssVar: '--orange-200', role: 'Borda de alerta' },
  { hex: '#FFF0EB', name: 'Orange Tint', cssVar: '--orange-100', role: 'Fundo de guards e seleção' },
  { hex: '#0F8A4F', name: 'Success', cssVar: '--success', role: 'Ganho, status positivo', dark: true },
  { hex: '#B55D05', name: 'Warning', cssVar: '--warning', role: 'Atenção, negócio morno', dark: true },
  { hex: '#1D4ED8', name: 'Info', cssVar: '--info', role: 'Links e estados informativos', dark: true },
];

function SwatchGrid({ swatches }: { swatches: Swatch[] }) {
  return (
    <div className="ds-grid-6">
      {swatches.map((swatch) => (
        <div className="ds-swatch" key={swatch.cssVar}>
          <div className="ds-swatch-chip" style={{ backgroundColor: swatch.hex, color: swatch.dark ? '#FFFFFF' : '#111315' }}>{swatch.hex}</div>
          <div className="ds-swatch-meta">
            <span className="ds-swatch-name">{swatch.name}</span>
            <span className="ds-swatch-var">{swatch.cssVar}</span>
            <span className="ds-swatch-role">{swatch.role}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

export function ColorSwatches() {
  return (
    <>
      <div>
        <h3 className="ds-subhead">Neutros (90% da superfície)</h3>
        <SwatchGrid swatches={NEUTRALS} />
      </div>
      <div>
        <h3 className="ds-subhead">Acentos (8% texto / 2% sinal)</h3>
        <SwatchGrid swatches={ACCENTS} />
      </div>
    </>
  );
}
