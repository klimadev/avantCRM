import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChannelConnectionDto } from '@avantcrm/contracts';
import { ParearConexaoSheet } from './ParearConexaoSheet';
import { ConexoesPage } from '../pages/ConexoesPage';

const { apiRequestMock } = vi.hoisted(() => ({ apiRequestMock: vi.fn() }));

vi.mock('../lib/api', () => ({
  apiRequest: apiRequestMock,
  apiUrl: (path: string) => path,
  errorMessage: (error: unknown) => (error instanceof Error ? error.message : 'Erro'),
}));

const user = {
  id: 'user-owner', tenantId: 'tenant-1', homeTenantId: 'tenant-1', impersonatedTenantId: null,
  teamId: 'team-1', email: 'not-dev@test.com', name: 'Owner', initials: 'OW', color: '#2563EB', isSuperAdmin: false,
  role: { id: 'role-owner', name: 'Dono', level: 4, dataScope: 'ALL', permissions: ['campaigns.view', 'campaigns.manage'] },
};
vi.mock('../auth/auth-context', () => ({ useAuth: () => ({ user }) }));

const conn: ChannelConnectionDto = {
  id: 'conn-1', name: 'Comercial', instance: 'main', baseUrl: 'https://baileygate.test',
  ownerId: user.id, phone: null, color: '#2563EB', status: 'disconnected', createdAt: '2025-01-01', provider: 'baileygate',
};

// Fakes nomeados dos endpoints internos novos (nunca o Baileygate real).
const QR_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#000"/></svg>';
const QR_SVG2 = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#00f"/></svg>';
const QR_V1 = { status: 'qr', qrSvg: QR_SVG, version: 'v1', rotatedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 25_000).toISOString(), phone: null };
const QR_V2 = { status: 'qr', qrSvg: QR_SVG2, version: 'v2', rotatedAt: new Date(Date.now() + 1_000).toISOString(), expiresAt: new Date(Date.now() + 26_000).toISOString(), phone: null };

const clipboardWriteMock = vi.fn<(text: string) => Promise<void>>(async () => undefined);

function mockPairingApi(opts: {
  qr?: () => unknown;
  status?: () => unknown;
  code?: () => unknown;
  connections?: ChannelConnectionDto[];
  created?: ChannelConnectionDto;
} = {}) {
  const calls: string[] = [];
  apiRequestMock.mockImplementation(async (path: string, options?: { method?: string; body?: unknown }) => {
    calls.push(`${options?.method ?? 'GET'} ${path}`);
    if (path === '/api/conexoes' && options?.method === 'POST') return opts.created ?? conn;
    if (path === '/api/conexoes') return opts.connections ?? [conn];
    if (path === '/api/conexoes/conn-1/qr' && options?.method === 'POST') {
      return (opts.qr ?? (() => ({ ...QR_V1 })))();
    }
    if (path === '/api/conexoes/conn-1/status') {
      return (opts.status ?? (() => ({ status: 'qr', phone: null })))();
    }
    if (path === '/api/conexoes/conn-1/pairing-code' && options?.method === 'POST') {
      return (opts.code ?? (() => ({ status: 'pairing', code: 'ABCD-1234', phone: '5511999999999' })))();
    }
    throw new Error(`Unexpected request: ${options?.method ?? 'GET'} ${path}`);
  });
  return calls;
}

function renderPairar(props: Partial<Parameters<typeof ParearConexaoSheet>[0]> = {}) {
  const onClose = vi.fn();
  const onConnected = vi.fn();
  render(
    <MemoryRouter>
      <ParearConexaoSheet open connection={conn} onClose={onClose} onConnected={onConnected} {...props} />
    </MemoryRouter>,
  );
  return { onClose, onConnected };
}

describe('ParearConexaoSheet (jornada Criar -> Parear)', () => {
  beforeEach(() => { mockPairingApi(); try { window.localStorage.clear(); } catch { /* sem storage no ambiente */ } });
  afterEach(() => { apiRequestMock.mockReset(); vi.useRealTimers(); try { window.localStorage.clear(); } catch { /* sem storage no ambiente */ } });

  it('(b) QR aparece com countdown honesto ancorado na rotação e instrução de 1 linha', async () => {
    renderPairar();
    expect(await screen.findByAltText('QR code do WhatsApp para parear')).toBeTruthy();
    // PAIR-009: nada de "Expira em 1:00" fixo — o texto é a rotação observada.
    expect(screen.queryByText(/Expira em/)).toBeNull();
    expect(screen.getByText(/Atualiza sozinho em/)).toBeTruthy();
    expect(screen.getByText('Escaneie com o WhatsApp do número que vai atender.')).toBeTruthy();
    expect(screen.getByText('Aguardando você escanear…')).toBeTruthy();
  });

  it('(novo-a) QR rotaciona: exibido troca sozinho sem clique quando version muda', async () => {
    let qrCalls = 0;
    mockPairingApi({
      qr: () => {
        qrCalls += 1;
        return qrCalls < 2 ? { ...QR_V1 } : { ...QR_V2 };
      },
    });
    renderPairar();
    const img1 = await screen.findByAltText('QR code do WhatsApp para parear');
    expect(img1.getAttribute('src')).toContain(encodeURIComponent(QR_SVG));
    expect(screen.getByTestId('parear-conexao-sheet').querySelector('[data-version]')?.getAttribute('data-version')).toBe('v1');
    // Refresh silencioso (teto de frescor) busca a próxima versão sem clique.
    await waitFor(() => expect(qrCalls).toBeGreaterThanOrEqual(2), { timeout: 30_000 });
    await waitFor(() => {
      const img = screen.getByAltText('QR code do WhatsApp para parear');
      expect(img.getAttribute('src')).toContain(encodeURIComponent(QR_SVG2));
    });
    expect(screen.queryByText('Expirou')).toBeNull();
  }, 40_000);

  it('(a) criar conexão transiciona sozinho para o passo 2 Parear (sem fechar a jornada)', async () => {
    mockPairingApi({ connections: [] });
    render(<MemoryRouter><ConexoesPage /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: /Nova conexão/ }));
    fireEvent.change(await screen.findByLabelText('Nome da conexão'), { target: { value: 'Comercial' } });
    fireEvent.change(screen.getByLabelText('Instância'), { target: { value: 'main' } });
    fireEvent.submit(screen.getByTestId('nova-conexao-sheet').querySelector('form')!);
    expect(await screen.findByAltText('QR code do WhatsApp para parear')).toBeTruthy();
    expect(screen.getByText('Parear WhatsApp')).toBeTruthy();
    expect(screen.getAllByText('Comercial').length).toBeGreaterThan(0);
  });

  it('(c) teto de frescor zera: refresh silencioso busca o QR de novo (sem overlay, sem recriar)', async () => {
    // Comportamento novo (PAIR-009): em vez do overlay "Expirou" + clique, o
    // Sheet pede o próximo QR sozinho ao zerar o teto (agendado por expiresAt).
    const calls = mockPairingApi({
      qr: () => ({ status: 'qr', qrSvg: QR_SVG, version: 'v1', rotatedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 1_200).toISOString(), phone: null }),
    });
    renderPairar();
    expect(await screen.findByAltText('QR code do WhatsApp para parear')).toBeTruthy();
    await waitFor(() => {
      expect(calls.filter((c) => c.includes('/qr')).length).toBeGreaterThanOrEqual(2);
    }, { timeout: 8_000 });
    expect(screen.queryByText('Expirou')).toBeNull();
    expect(calls).not.toContain('POST /api/conexoes');
  }, 15_000);

  it('(novo-b) transitório retryable: estado "tentando de novo" com contador e recupera sem clique', async () => {
    let qrCalls = 0;
    mockPairingApi({
      qr: () => {
        qrCalls += 1;
        if (qrCalls === 1) return { status: 'error', retryable: true, message: 'O QR ainda não ficou pronto.', expiresAt: null, phone: null };
        if (qrCalls === 2) return { status: 'disconnected', retryable: true, message: 'O QR ainda não ficou pronto.', expiresAt: null, phone: null };
        return { ...QR_V1 };
      },
    });
    renderPairar();
    expect((await screen.findAllByText(/Tentando novamente… 1\/3/)).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).toBeNull();
    expect(await screen.findByAltText('QR code do WhatsApp para parear', undefined, { timeout: 10_000 })).toBeTruthy();
    expect(qrCalls).toBeGreaterThanOrEqual(3);
  }, 20_000);

  it('(novo-c) esgotar retries: banner com "Tentar de novo" reinicia o ciclo sem recriar instância', async () => {
    let qrCalls = 0;
    const calls = mockPairingApi({
      qr: () => {
        qrCalls += 1;
        if (qrCalls <= 4) return { status: 'error', retryable: true, message: 'O WhatsApp não respondeu agora.', expiresAt: null, phone: null };
        return { ...QR_V1 };
      },
    });
    renderPairar();
    // Inicial + 3 retries automáticos (1s→2s→4s ≈ 7s) esgotam: só então o banner.
    expect(await screen.findByRole('button', { name: 'Tentar de novo' }, { timeout: 15_000 })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByAltText('QR code do WhatsApp para parear')).toBeTruthy();
    expect(calls).not.toContain('POST /api/conexoes');
    expect(qrCalls).toBeGreaterThanOrEqual(5);
  }, 25_000);

  it('(d) pairing code: gera, exibe agrupado e copia com "Copiado"', async () => {
    mockPairingApi();
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: clipboardWriteMock }, configurable: true });
    renderPairar();
    fireEvent.click(await screen.findByRole('tab', { name: 'Código de pareamento' }));
    fireEvent.change(screen.getByLabelText('Número do WhatsApp'), { target: { value: '11 99999-9999' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gerar código' }));
    expect(await screen.findByText('ABCD-1234')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Copiar/ }));
    await waitFor(() => expect(screen.getByRole('button', { name: /Copiado/ })).toBeTruthy());
    expect(clipboardWriteMock).toHaveBeenCalledWith('ABCD-1234');
  });

  it('(e) polling vira conectado: sucesso, fecha sozinho após celebração e lista reflete', async () => {
    let statusCalls = 0;
    mockPairingApi({
      status: () => {
        statusCalls += 1;
        return statusCalls < 2 ? { status: 'qr', phone: null } : { status: 'connected', phone: '5511999999999' };
      },
    });
    const { onClose, onConnected } = renderPairar();
    expect(await screen.findByAltText('QR code do WhatsApp para parear')).toBeTruthy();
    await waitFor(() => expect(screen.getAllByText('WhatsApp conectado').length).toBeGreaterThan(0), { timeout: 12_000 });
    expect(screen.getByText('(11) 99999-9999')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Começar a usar' })).toBeTruthy();
    expect(onConnected).toHaveBeenCalledWith(expect.objectContaining({ status: 'connected', phone: '5511999999999' }));
    // PAIR-012: sem foco digitando dentro, fecha sozinho após ~1,2s.
    await waitFor(() => expect(onClose).toHaveBeenCalled(), { timeout: 5_000 });
  }, 20_000);

  it('(novo-d2) sucesso com foco dentro do Sheet: NÃO fecha na cara de quem digita', async () => {
    mockPairingApi({
      status: () => ({ status: 'connected', phone: '5511999999999' }),
    });
    const { onClose } = renderPairar();
    expect(await screen.findByAltText('QR code do WhatsApp para parear')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Código de pareamento' }));
    const input = await screen.findByLabelText('Número do WhatsApp');
    input.focus();
    expect(document.activeElement).toBe(input);
    await waitFor(() => expect(screen.getAllByText('WhatsApp conectado').length).toBeGreaterThan(0), { timeout: 12_000 });
    await act(async () => { await new Promise((r) => setTimeout(r, 2_500)); });
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getAllByText(/Começar a usar/).length).toBeGreaterThan(0);
  }, 20_000);

  it('(novo-e) aba Código pré-preenche telefone conhecido e já abre com o código', async () => {
    const connWithPhone: ChannelConnectionDto = { ...conn, phone: '5511999999999' };
    mockPairingApi();
    render(
      <MemoryRouter>
        <ParearConexaoSheet open connection={connWithPhone} onClose={vi.fn()} onConnected={vi.fn()} />
      </MemoryRouter>,
    );
    expect(await screen.findByAltText('QR code do WhatsApp para parear')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Código de pareamento' }));
    // Código já gerado automaticamente a partir do telefone conhecido (sync).
    expect(await screen.findByText('ABCD-1234')).toBeTruthy();
    expect(screen.getByText(/No aparelho/)).toBeTruthy();
  });

  it('(f) erro não-retryable vira banner imediato + "Tentar de novo" sem recriar a conexão', async () => {
    const calls = mockPairingApi({
      qr: () => ({ status: 'error', retryable: false, message: 'Esta conexão ainda não tem credencial configurada.', expiresAt: null, phone: null }),
    });
    renderPairar();
    expect(await screen.findByText(/credencial configurada/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => {
      expect(calls.filter((c) => c.includes('/qr'))).toHaveLength(2);
    });
    expect(calls).not.toContain('POST /api/conexoes');
  });

  it('(g) fechar no meio mantém a ação "Parear" na lista e reabre no passo 2', async () => {
    mockPairingApi();
    render(<MemoryRouter><ConexoesPage /></MemoryRouter>);
    expect(await screen.findByText('Comercial')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Parear WhatsApp de Comercial' }));
    expect(await screen.findByAltText('QR code do WhatsApp para parear')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Parear depois' }));
    await waitFor(() => expect(screen.queryByAltText('QR code do WhatsApp para parear')).toBeNull());
    expect(screen.getByRole('button', { name: 'Parear WhatsApp de Comercial' })).toBeTruthy();
    expect(screen.getByText('Desconectado')).toBeTruthy();
  });

  it('(h) reduced-motion: sem pulso (estado final direto, sem classe animada ativa)', async () => {
    const originalMatchMedia = window.matchMedia.bind(window);
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: (query: string) => ({
        matches: query.includes('prefers-reduced-motion'),
        media: query, onchange: null,
        addListener: () => undefined, removeListener: () => undefined,
        addEventListener: () => undefined, removeEventListener: () => undefined,
        dispatchEvent: () => false,
      }),
    });
    try {
      renderPairar();
      expect(await screen.findByAltText('QR code do WhatsApp para parear')).toBeTruthy();
      expect(document.querySelector('[data-reduced-motion="true"]')).toBeTruthy();
      expect(document.querySelector('.parear-live-dot-on')).toBeNull();
    } finally {
      Object.defineProperty(window, 'matchMedia', { writable: true, value: originalMatchMedia });
    }
  });
});
