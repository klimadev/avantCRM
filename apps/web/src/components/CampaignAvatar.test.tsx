// @vitest-environment jsdom

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CampaignAvatar } from './CampaignAvatar';

vi.mock('../lib/api', () => ({
  apiRequest: vi.fn(),
  errorMessage: vi.fn(),
}));

describe('CampaignAvatar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renderiza iniciais quando não há avatarUrl', () => {
    render(<CampaignAvatar name="Fabiano Souza" />);
    expect(screen.getByText(/FS/)).toBeTruthy();
  });

  it('usa iniciais fallback enquanto a foto está carregando (avatarUrl)', () => {
    render(<CampaignAvatar name="Fabiano" avatarUrl="https://media.example/pic.jpg" />);
    expect(screen.getByText(/^F$/)).toBeTruthy();
  });

  it('usa iniciais fallback quando nome está vazio', () => {
    render(<CampaignAvatar name="" />);
    expect(screen.getByText('?')).toBeTruthy();
  });

  it('aplica o tamanho lg (classe + estilo inline)', () => {
    const { container } = render(<CampaignAvatar name="Ana" size="lg" />);
    const root = container.firstChild as HTMLElement;
    expect(root.className).toContain('campaign-avatar-lg');
    expect(root.style.width).toBe('40px');
    expect(root.style.height).toBe('40px');
  });
});
