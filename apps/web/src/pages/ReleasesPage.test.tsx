import { renderToStaticMarkup } from 'react-dom/server';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import type { ReleaseFeedDto } from '@avantcrm/contracts';
import { ReleasesContext } from '../releases/releases-context';
import type { ReleasesContextValue } from '../releases/releases-context';
import { ReleasesPage } from './ReleasesPage';
import { ReleaseAnnouncement } from '../components/shell/ReleaseAnnouncement';

const feed: ReleaseFeedDto = {
  currentVersion: '1.2.0',
  unreadCount: 1,
  releases: [
    {
      version: '1.2.0',
      releasedAt: '2026-12-03',
      summary: 'Mais clareza para acompanhar a operação comercial.',
      readAt: null,
      items: [
        { category: 'feature', title: 'Nova visão do funil', description: 'Etapas mais fáceis de comparar.' },
        { category: 'improvement', title: 'Contatos mais rápidos', description: 'Busca com menos espera.' },
        { category: 'fix', title: 'Datas corrigidas', description: 'O calendário respeita o fuso local.' },
        { category: 'security', title: 'Sessão protegida', description: 'Revisão das permissões de acesso.' },
      ],
    },
    {
      version: '1.1.0',
      releasedAt: '2026-11-20',
      summary: 'Uma base mais simples para o time de vendas.',
      readAt: '2026-11-21T10:00:00.000Z',
      items: [{ category: 'feature', title: 'Base comercial', description: 'Cadastros reunidos em um só lugar.' }],
    },
  ],
};

function contextWith(feedValue: ReleaseFeedDto | null): ReleasesContextValue {
  return {
    feed: feedValue,
    loading: false,
    error: null,
    refresh: () => undefined,
    markRead: async () => undefined,
    markAllRead: async () => undefined,
  };
}

describe('ReleasesPage', () => {
  it('apresenta a linha do tempo categorizada e destaca a release do deep link', () => {
    const markup = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/novidades?release=1.1.0']}>
        <ReleasesContext.Provider value={contextWith(feed)}>
          <ReleasesPage />
        </ReleasesContext.Provider>
      </MemoryRouter>,
    );

    expect(markup).toContain('Versão 1.2.0');
    expect(markup).toContain('3 de dezembro de 2026');
    for (const category of ['Novidades', 'Melhorias', 'Correções', 'Segurança']) {
      expect(markup).toContain(category);
    }
    expect(markup).toMatch(/<button[^>]*aria-pressed="true"[^>]*>Todas<\/button>/);
    expect(markup).toMatch(/id="release-1\.1\.0"[^>]*class="[^"]*is-highlighted/);
  });
});

describe('ReleaseAnnouncement', () => {
  it('abre uma minor não lida com no máximo três itens e link para o histórico', () => {
    render(
      <MemoryRouter>
        <ReleasesContext.Provider value={contextWith(feed)}>
          <ReleaseAnnouncement />
        </ReleasesContext.Provider>
      </MemoryRouter>,
    );
    const markup = document.body.innerHTML;

    /* Migrado p/ <Sheet> (2026-12-13): o role="dialog" continua, agora único
       (Sheet); o pin novo é o data-testid + subtítulo do contrato — o
       Drawer legado (Ui.tsx) foi removido, sem re-export. */
    expect(markup).toContain('role="dialog"');
    expect(markup).toContain('data-testid="release-announcement"');
    expect(markup).toContain('Novidades no seu CRM');
    expect(markup).toContain('Versão 1.2.0');
    expect(markup).toContain('Nova visão do funil');
    expect(markup).toContain('Contatos mais rápidos');
    expect(markup).toContain('Datas corrigidas');
    expect(markup).not.toContain('Sessão protegida');
    expect(markup).toContain('Mais 1 mudança no histórico');
    expect(markup).toContain('href="/novidades?release=1.2.0"');
    /* Ações no rodapé fixo do Sheet (fora do scroll), primário à direita:
       Continuar trabalhando (secundário) antes de Ver todas (primário). */
    expect(markup).toContain('class="sheet-footer"');
    expect(markup.indexOf('Continuar trabalhando')).toBeLessThan(markup.indexOf('Ver todas as novidades'));
  });

  it('não abre drawer para patch nem busca uma minor mais antiga', () => {
    const patchFeed: ReleaseFeedDto = {
      ...feed,
      releases: [
        { ...feed.releases[0]!, version: '1.2.1' },
        feed.releases[1]!,
      ],
    };
    const markup = renderToStaticMarkup(
      <MemoryRouter>
        <ReleasesContext.Provider value={contextWith(patchFeed)}>
          <ReleaseAnnouncement />
        </ReleasesContext.Provider>
      </MemoryRouter>,
    );

    expect(markup).toBe('');
  });
});
