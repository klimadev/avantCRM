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
  ownerId: user.id, phone: null, color: '#2563EB', status: 'disconnected', createdAt: '2025-01-01',
};

// Fakes nomeados dos endpoints internos novos (nunca o Baileygate real).
const QR_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#000"/></svg>';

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
      return (opts.qr ?? (() => ({ status: 'qr', qrSvg: QR_SVG, expiresAt: new Date(Date.now() + 60_000).toISOString(), phone: null })))();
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
  beforeEach(() => { mockPairingApi(); });
  afterEach(() => { apiRequestMock.mockReset(); vi.useRealTimers(); });

  it('(b) QR aparece com countdown e instrução de 1 linha', async () => {
    renderPairar();
    expect(await screen.findByAltText('QR code do WhatsApp para parear')).toBeTruthy();
    expect(screen.getByText(/Expira em/)).toBeTruthy();
    expect(screen.getByText('Escaneie com o WhatsApp do número que vai atender.')).toBeTruthy();
    expect(screen.getByText('Aguardando você escanear…')).toBeTruthy();
  });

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

  it('(c) expirado esmaece com overlay "Expirou" e "Gerar novo QR" repetindo só o pedido do QR', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const calls = mockPairingApi({
      qr: () => ({ status: 'qr', qrSvg: QR_SVG, expiresAt: new Date(Date.now() + 1500).toISOString(), phone: null }),
    });
    renderPairar();
    expect(await screen.findByAltText('QR code do WhatsApp para parear')).toBeTruthy();
    await act(async () => { vi.advanceTimersByTime(2500); });
    expect(await screen.findByText('Expirou')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Gerar novo QR' })[0]!);
    await waitFor(() => {
      expect(calls.filter((c) => c.includes('/qr'))).toHaveLength(2);
    });
    expect(calls).not.toContain('POST /api/conexoes');
  });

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

  it('(e) polling vira conectado: sucesso + "Começar a usar" + onConnected com telefone', async () => {
    let statusCalls = 0;
    mockPairingApi({
      status: () => {
        statusCalls += 1;
        return statusCalls < 2 ? { status: 'qr', phone: null } : { status: 'connected', phone: '5511999999999' };
      },
    });
    const { onConnected } = renderPairar();
    expect(await screen.findByAltText('QR code do WhatsApp para parear')).toBeTruthy();
    await waitFor(() => expect(screen.getAllByText('WhatsApp conectado').length).toBeGreaterThan(0), { timeout: 12_000 });
    expect(screen.getByText('(11) 99999-9999')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Começar a usar' })).toBeTruthy();
    expect(onConnected).toHaveBeenCalledWith(expect.objectContaining({ status: 'connected', phone: '5511999999999' }));
  }, 20_000);

  it('(f) erro do fornecedor vira banner legível + "Tentar de novo" sem recriar a conexão', async () => {
    const calls = mockPairingApi({
      qr: () => ({ status: 'error', message: 'O WhatsApp não respondeu agora. Aguarde alguns segundos e tente de novo.', expiresAt: null, phone: null }),
    });
    renderPairar();
    expect(await screen.findByText(/O WhatsApp não respondeu agora/)).toBeTruthy();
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
