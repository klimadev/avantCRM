import { useState } from 'react';
import type { DashboardDto } from '@avantcrm/contracts';
import { ChannelsDonut, MonthlyChart, PerformanceHeatmap, ScoreGauge } from '../components/Charts';
import { Icon } from '../components/Icon';
import { ColorSwatches } from '../components/design-system/ColorSwatches';
import { Demo, DocSection } from '../components/design-system/DocSection';
import { IconGrid } from '../components/design-system/IconGrid';
import { Drawer, EmptyState, ErrorState, LoadingSkeleton, Modal } from '../components/Ui';
import '../styles/design-system.css';

const sections = [
  ['principles', 'Princípios'],
  ['colors', 'Cores'],
  ['typography', 'Tipografia'],
  ['spacing', 'Espaçamento & raios'],
  ['buttons', 'Botões'],
  ['forms', 'Formulários'],
  ['badges', 'Badges & tags'],
  ['tables', 'Tabelas'],
  ['cards', 'Cards & KPIs'],
  ['overlays', 'Drawer & modal'],
  ['charts', 'Gráficos SVG'],
  ['icons', 'Ícones'],
  ['states', 'Estados'],
  ['accessibility', 'Acessibilidade'],
] as const;

const monthly: DashboardDto['monthly'] = [
  { month: '2026-06', revenueCents: 3_200_000, conversionRate: 18 },
  { month: '2026-07', revenueCents: 4_100_000, conversionRate: 22 },
  { month: '2026-08', revenueCents: 3_800_000, conversionRate: 20 },
  { month: '2026-09', revenueCents: 5_400_000, conversionRate: 27 },
  { month: '2026-10', revenueCents: 6_200_000, conversionRate: 31 },
  { month: '2026-11', revenueCents: 7_100_000, conversionRate: 34 },
];
const channels: DashboardDto['channels'] = [
  { name: 'Indicação', value: 42, percentage: 42 },
  { name: 'Orgânico', value: 31, percentage: 31 },
  { name: 'Outbound', value: 18, percentage: 18 },
  { name: 'Parceiros', value: 9, percentage: 9 },
];

export function DesignSystemPage() {
  const [overlay, setOverlay] = useState<'drawer' | 'modal' | null>(null);

  return (
    <div className="ds-page">
      <div className="ds-layout">
        <nav className="ds-nav" aria-label="Seções do Design System">
          <span className="ds-nav-title">Documentação viva</span>
          {sections.map(([id, label]) => <a className="ds-nav-link" href={`#${id}`} key={id}>{label}</a>)}
        </nav>
        <main className="ds-main">
          <header className="ds-intro">
            <div><span className="ds-intro-badge">avantCRM · Produto</span><h1>Design System</h1><p>Tokens, componentes e padrões usados no produto real. Os exemplos desta página são renderizados pelos mesmos componentes do workspace.</p></div>
            <div className="ds-intro-meta">Plus Jakarta Sans<br />Base de espaço: 4 px<br />Sinal: #FA541C</div>
          </header>

          <DocSection id="principles" tag="01 · Fundação" title="Clareza operacional antes de decoração" description="O sistema reduz ruído, mantém a ação principal evidente e usa movimento apenas para explicar causa e efeito.">
            <div className="ds-grid-3">
              <Demo label="Superfície"><p className="ds-note">Branco e neutros sustentam 90% da interface. Bordas separam sem sombras pesadas.</p></Demo>
              <Demo label="Hierarquia"><p className="ds-note">Títulos compactos, texto secundário discreto e uma ação dominante por contexto.</p></Demo>
              <Demo label="Sinal"><p className="ds-note">Laranja marca foco, seleção e alertas de domínio — nunca preenche grandes áreas.</p></Demo>
            </div>
          </DocSection>

          <DocSection id="colors" tag="02 · Tokens" title="Cores" description="Os mesmos valores estão disponíveis como variáveis CSS em styles.css.">
            <ColorSwatches />
          </DocSection>

          <DocSection id="typography" tag="03 · Tokens" title="Tipografia" description="Plus Jakarta Sans para interface; JetBrains Mono para IDs, tempo e dados tabulares.">
            {[
              ['Título de página', '17px · 800', '17px', 800],
              ['Título de seção', '15px · 800', '15px', 800],
              ['Corpo e controles', '13px · 500', '13px', 500],
              ['Texto auxiliar', '11px · 400', '11px', 400],
              ['Label técnico', '9px · 700', '9px', 700],
            ].map(([sample, meta, size, weight]) => <div className="ds-type-row" key={meta}><span className="ds-type-sample" style={{ fontSize: size, fontWeight: weight }}>{sample}</span><span className="ds-type-meta">{meta}</span></div>)}
          </DocSection>

          <DocSection id="spacing" tag="04 · Tokens" title="Espaçamento e raios" description="Escala de 4 px; raios acompanham a hierarquia do contêiner.">
            {[4, 8, 12, 16, 24, 32].map((space) => <div className="ds-space-row" key={space}><span className="ds-space-token">{space}px</span><span className="ds-space-bar" style={{ width: space * 4 }} /><span className="ds-space-use">{space <= 8 ? 'Controles compactos' : space <= 16 ? 'Cards e campos' : 'Respiro de seção'}</span></div>)}
            <div className="ds-radius-grid">{[6, 9, 12, 18].map((radius) => <div className="ds-radius-box" style={{ borderRadius: radius }} key={radius}>{radius}px<span>{radius <= 9 ? 'Controles e cards' : 'Painéis e overlays'}</span></div>)}</div>
          </DocSection>

          <DocSection id="buttons" tag="05 · Componentes" title="Botões" description="Primário para a ação principal; secundário para alternativas; compacto para barras de ferramentas.">
            <Demo label="Variantes"><div className="ds-demo-row"><button className="button button-primary" type="button">Ação principal</button><button className="button button-secondary" type="button">Ação secundária</button><button className="button button-quiet" type="button">Ação discreta</button><button className="button button-primary" type="button" disabled>Indisponível</button></div></Demo>
            <Demo label="Com ícone e compacto"><div className="ds-demo-row"><button className="button button-primary button-compact" type="button"><Icon name="plus" size={14} />Novo negócio</button><button className="button button-secondary button-compact" type="button"><Icon name="download" size={14} />Exportar</button><span className="button button-primary button-compact"><span className="button-spinner" />Salvando…</span></div></Demo>
          </DocSection>

          <DocSection id="forms" tag="06 · Componentes" title="Formulários" description="Labels persistentes, ajuda contextual e foco visível.">
            <div className="ds-form-demo"><label className="field"><span>Nome do contato</span><input className="text-input" defaultValue="Roberto Prado" /></label><label className="field"><span>E-mail</span><input className="text-input" type="email" defaultValue="roberto@empresa.com.br" /><small className="field-hint">Usado para contato comercial.</small></label><label className="field"><span>Funil</span><select className="text-input" defaultValue="Comercial Região"><option>Comercial Região</option><option>Expansão & Carteira</option></select></label></div>
          </DocSection>

          <DocSection id="badges" tag="07 · Componentes" title="Badges e tags" description="Cor e texto trabalham juntos; significado nunca depende apenas da cor.">
            <div className="ds-badge-row"><span className="finance-badge finance-quente">QUENTE</span><span className="finance-badge finance-morno">MORNO</span><span className="finance-badge finance-em-analise">EM ANÁLISE</span><span className="finance-badge finance-faturado">FATURADO</span><span className="status-badge"><i />OPEN</span><span className="status-badge status-won"><i />WON</span></div>
          </DocSection>

          <DocSection id="tables" tag="08 · Componentes" title="Tabelas" description="Densidade alta com alinhamento consistente e cabeçalhos escaneáveis.">
            <div className="contacts-table-wrap"><table className="contacts-table"><thead><tr><th>Contato</th><th>Empresa</th><th>Tipo</th><th>Responsável</th></tr></thead><tbody><tr><td><span className="contact-person"><span className="contact-initials">RP</span>Roberto Prado</span></td><td>Alpha Logística</td><td><span className="status-badge">Lead</span></td><td>Lucas Ribeiro</td></tr><tr><td><span className="contact-person"><span className="contact-initials">JV</span>Juliana Vaz</span></td><td>Construtora Aliança</td><td><span className="status-badge status-won">Cliente</span></td><td>Rafael Costa</td></tr></tbody></table></div>
          </DocSection>

          <DocSection id="cards" tag="09 · Componentes" title="Cards e KPIs" description="Métricas usam números tabulares e detalhe curto de contexto.">
            <div className="metrics-grid"><article className="metric-card"><header><span>Pipeline aberto</span><span className="metric-icon"><Icon name="funnel" size={14} /></span></header><strong>R$ 24,8 mil</strong><footer><span>6 negócios</span></footer></article><article className="metric-card"><header><span>Conversão</span><span className="metric-icon"><Icon name="target" size={14} /></span></header><strong>34%</strong><footer><span>No período</span></footer></article><article className="metric-card"><header><span>Tarefas</span><span className="metric-icon"><Icon name="task" size={14} /></span></header><strong>12</strong><footer><span>4 concluídas</span></footer></article><article className="metric-card"><header><span>Tempo</span><span className="metric-icon"><Icon name="timer" size={14} /></span></header><strong>06h42</strong><footer><span>Rastreado hoje</span></footer></article></div>
          </DocSection>

          <DocSection id="overlays" tag="10 · Componentes" title="Drawer e modal" description="Overlays reais com foco contido, Escape e retorno de foco.">
            <div className="ds-demo-row"><button className="button button-secondary" type="button" onClick={() => setOverlay('drawer')}><Icon name="external" size={14} />Abrir drawer</button><button className="button button-secondary" type="button" onClick={() => setOverlay('modal')}><Icon name="plus" size={14} />Abrir modal</button></div>
          </DocSection>

          <DocSection id="charts" tag="11 · Componentes" title="Gráficos SVG autorais" description="Gauge em arco, barras hachuradas a 45°, heatmap e donut — todos com alternativa acessível.">
            <div className="ds-chart-grid"><div className="panel"><div className="panel-header"><div><h2>Score comercial</h2><p>Gauge em arco SVG</p></div></div><ScoreGauge score={78} maxScore={100} /></div><div className="panel"><div className="panel-header"><div><h2>Receita mensal</h2><p>Hachura de 45° e seleção</p></div></div><MonthlyChart monthly={monthly} /></div></div>
            <div className="ds-chart-grid-2"><div className="panel"><div className="panel-header"><div><h2>Performance</h2><p>Heatmap comparativo</p></div></div><PerformanceHeatmap monthly={monthly} /></div><div className="panel"><div className="panel-header"><div><h2>Canais</h2><p>Donut sem gradientes</p></div></div><ChannelsDonut channels={channels} totalVisits={100} /></div></div>
          </DocSection>

          <DocSection id="icons" tag="12 · Componentes" title="Ícones" description="SVG puro, traço de 1,8 px, herança de currentColor e nomes semânticos."><IconGrid /></DocSection>

          <DocSection id="states" tag="13 · Componentes" title="Estados de interface" description="Carregamento, erro e vazio são parte do componente — não estados acidentais.">
            <Demo label="Loading"><LoadingSkeleton variant="page" /></Demo><Demo label="Erro"><ErrorState message="Exemplo de falha recuperável na consulta." onRetry={() => undefined} /></Demo><Demo label="Vazio"><EmptyState title="Nenhum registro encontrado" description="Ajuste os filtros ou crie o primeiro registro deste contexto." /></Demo>
          </DocSection>

          <DocSection id="accessibility" tag="14 · Regras" title="Acessibilidade" description="Requisitos aplicados nos componentes reais do produto.">
            <ul className="ds-a11y-list"><li><Icon name="check" size={16} /><span><strong>Teclado:</strong> foco visível, overlays com foco contido, Escape e retorno ao elemento de origem.</span></li><li><Icon name="check" size={16} /><span><strong>Leitores de tela:</strong> nomes acessíveis, roles de diálogo, descrições nos SVGs e alternativas tabulares.</span></li><li><Icon name="check" size={16} /><span><strong>Movimento:</strong> transições curtas e suporte a prefers-reduced-motion.</span></li><li><Icon name="check" size={16} /><span><strong>Contraste e redundância:</strong> texto acompanha cor em status, erros e requisitos.</span></li></ul>
          </DocSection>
        </main>
      </div>
      {overlay === 'drawer' && <Drawer title="Drawer do Design System" eyebrow="Componente vivo" onClose={() => setOverlay(null)}><p className="ds-note">Conteúdo de exemplo dentro do Drawer usado no produto.</p></Drawer>}
      {overlay === 'modal' && <Modal title="Modal do Design System" onClose={() => setOverlay(null)}><p className="ds-note">Conteúdo de exemplo dentro do Modal usado no produto.</p></Modal>}
    </div>
  );
}
