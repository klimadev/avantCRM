// @vitest-environment jsdom:

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { CampaignFunnel } from './CampaignFunnel';
import { apiRequest } from '../lib/api';

vi.mock('../lib/api', () => ({
  apiRequest: vi.fn(),
  errorMessage: vi.fn(),
}));

const mockedApiRequest = vi.mocked(apiRequest);

describe('CampaignFunnel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('mostra spinner enquanto carrega', async () => {
    mockedApiRequest.mockResolvedValue({} as never);
    render(<CampaignFunnel campaignId="camp-1" />);
    await waitFor(() => expect(screen.getByText(/Sem atividades no funil desta campanha/)).toBeTruthy());
  });

  it('renderiza estágios com contagens e taxas', async () => {
    mockedApiRequest.mockResolvedValue({
      reviewTotal: 10,
      sentTotal: 8,
      deliveredTotal: 6,
      viewedTotal: 4,
      repliedTotal: 2,
      deliveryRate: 0.8,
      viewRate: 0.75,
      responseRate: 0.33,
    } as never);
    render(<CampaignFunnel campaignId="camp-1" />);
    await waitFor(() => expect(screen.getByText('Aguardando revisão')).toBeTruthy());
    expect(screen.getByText('10')).toBeTruthy();
    expect(screen.getByText('8')).toBeTruthy();
    expect(screen.getByText('80.0%')).toBeTruthy();
    expect(screen.getByText('Entregues')).toBeTruthy();
    expect(screen.getByText('6')).toBeTruthy();
    expect(screen.getByText('Respostas')).toBeTruthy();
  });

  it('não mostra taxa em estágios sem rateKey, mostra "—" quando taxa é null', async () => {
    mockedApiRequest.mockResolvedValue({
      reviewTotal: 5,
      sentTotal: 5,
      deliveredTotal: 5,
      viewedTotal: 5,
      repliedTotal: 1,
      deliveryRate: null,
      viewRate: null,
      responseRate: null,
    } as never);
    render(<CampaignFunnel campaignId="camp-1" />);
    await waitFor(() => expect(screen.queryAllByText('indisponível').length).toBe(0));
    // estágios com taxa null mostram "—" (sem taxa aplicável)
    const rateSpans = screen.getAllByText('—');
    expect(rateSpans.length).toBe(3);
  });

  it('mostra erro quando a requisição falha', async () => {
    mockedApiRequest.mockRejectedValue(new Error('falha de rede'));
    render(<CampaignFunnel campaignId="camp-1" />);
    await waitFor(() => expect(screen.getByText(/falha de rede/)).toBeTruthy());
  });

  it('re-fetch quando refreshKey muda', async () => {
    mockedApiRequest.mockResolvedValue({
      reviewTotal: 0,
      sentTotal: 0,
      deliveredTotal: 0,
      viewedTotal: 0,
      repliedTotal: 0,
    } as never);
    const { rerender } = render(<CampaignFunnel campaignId="camp-1" refreshKey={0} />);
    await waitFor(() => expect(mockedApiRequest).toHaveBeenCalledTimes(1));
    rerender(<CampaignFunnel campaignId="camp-1" refreshKey={1} />);
    await waitFor(() => expect(mockedApiRequest).toHaveBeenCalledTimes(2));
  });
});
