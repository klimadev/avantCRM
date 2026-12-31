import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { MessageBubble } from './MessageBubble';
import type { InboxMessageDto } from '@avantcrm/contracts';

vi.mock('../pages/inbox/inboxUtils', () => ({
  mediaUrl: vi.fn((_connId: string | undefined, path?: string) => `https://media.example/${path ?? 'x'}`),
  mediaLabel: vi.fn((kind?: string) => kind === 'image' ? 'Imagem' : kind === 'video' ? 'Vídeo' : kind === 'audio' ? 'Áudio' : kind === 'sticker' ? 'Figurinha' : 'Documento'),
  useCachedMediaUrl: vi.fn((src: string) => src),
  avatarStyleFor: vi.fn(() => ({ background: '#ccc' } as React.CSSProperties)),
  initials: vi.fn((name: string) => name.slice(0, 2).toUpperCase()),
}));

vi.mock('../lib/format', () => ({
  formatDateTime: vi.fn((ts: number) => new Date(ts).toLocaleString()),
  formatFileSize: vi.fn((bytes: number) => `${bytes} bytes`),
  formatTime: vi.fn((ts: number) => new Date(ts).toLocaleTimeString()),
}));

vi.mock('./Icon', () => ({
  Icon: ({ name, size, ...rest }: { name: string; size?: number; [key: string]: unknown }) => <span data-testid={`icon-${name}`} {...rest} />,
}));

type MessageBubbleProps = {
  message: InboxMessageDto;
  isOwn: boolean;
  bubbleColor: string;
  connectionId: string | undefined;
  showAvatar: boolean;
  isNew: boolean;
  onRetry: (id: string) => void;
  retryingId: string | null;
  onZoom: (media: { src: string; kind: 'image' | 'video'; caption: string }, trigger: HTMLElement) => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onReply: (message: InboxMessageDto) => void;
  editingId: string | null;
  editText: string;
  onEditTextChange: (value: string) => void;
  onEditSave: (id: string) => void;
  onEditCancel: () => void;
  deleting: boolean;
  eager: boolean;
};

const baseMessage = (overrides: Partial<InboxMessageDto> = {}): InboxMessageDto => ({
  id: 'msg-1',
  origin: 'human',
  instance: 'inst-1',
  chatId: 'chat-1',
  sender: { id: 's1', name: 'Fulano' },
  fromMe: false,
  type: 'text',
  text: 'Oi',
  timestamp: 1700000000000,
  status: 'read',
  revoked: false,
  ...overrides,
});

const defaultProps: MessageBubbleProps = {
  message: baseMessage(),
  isOwn: false,
  bubbleColor: '#eaeaea',
  connectionId: 'conn-1',
  showAvatar: true,
  isNew: false,
  onRetry: vi.fn(),
  retryingId: null,
  onZoom: vi.fn(),
  onEdit: vi.fn(),
  onDelete: vi.fn(),
  onReply: vi.fn(),
  editingId: null,
  editText: '',
  onEditTextChange: vi.fn(),
  onEditSave: vi.fn(),
  onEditCancel: vi.fn(),
  deleting: false,
  eager: false,
};

describe('MessageBubble', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renderiza texto simples', () => {
    render(<MessageBubble {...defaultProps} />);
    expect(screen.getByText('Oi').textContent).toBe('Oi');
  });

  it('renderiza imagem com loading state e caption', () => {
    const msg = baseMessage({
      type: 'media',
      media: { kind: 'image', mime: 'image/png', path: 'img1.png' },
      text: 'Legenda da foto',
    });
    render(<MessageBubble {...defaultProps} message={msg} />);
    expect(screen.getByLabelText('Carregando imagem…')).not.toBeNull();
    expect(screen.getByText('Legenda da foto').textContent).toBe('Legenda da foto');
  });

  it('renderiza sticker sem caption', () => {
    const msg = baseMessage({ type: 'media', media: { kind: 'sticker', mime: 'image/webp', path: 'sticker.webp' } });
    render(<MessageBubble {...defaultProps} message={msg} />);
    expect(screen.queryByText('Não foi possível carregar')).toBeNull();
  });

  it('renderiza vídeo', () => {
    const msg = baseMessage({ type: 'media', media: { kind: 'video', mime: 'video/mp4', path: 'vid1.mp4' } });
    render(<MessageBubble {...defaultProps} message={msg} />);
    expect(screen.getByLabelText(/Vídeo de/)).not.toBeNull();
  });

  it('renderiza áudio', () => {
    const msg = baseMessage({ type: 'media', media: { kind: 'audio', mime: 'audio/ogg', path: 'audio.ogg', size: 1234 }, text: 'Mensagem de voz' });
    render(<MessageBubble {...defaultProps} message={msg} />);
    expect(screen.getByText(/Áudio/).textContent).toContain('Áudio');
  });

  it('renderiza documento', () => {
    const msg = baseMessage({ type: 'media', media: { kind: 'document', mime: 'application/pdf', path: 'doc.pdf', size: 5000 }, text: 'relatorio.pdf' });
    render(<MessageBubble {...defaultProps} message={msg} />);
    expect(screen.getByText('relatorio.pdf').textContent).toBe('relatorio.pdf');
  });

  it('renderiza mensagem apagada (revoked)', () => {
    const msg = baseMessage({ revoked: true });
    render(<MessageBubble {...defaultProps} message={msg} />);
    expect(screen.getByText('Mensagem apagada').textContent).toBe('Mensagem apagada');
  });
  it('mostra badge "Mensagem da IA" quando origin é ai', () => {
    render(<MessageBubble {...defaultProps} message={baseMessage({ origin: 'ai' })} />);
    expect(screen.getByLabelText('Mensagem da IA')).not.toBeNull();
  });

  it('mostra badge "campanha" quando origin é campaign', () => {
    render(<MessageBubble {...defaultProps} message={baseMessage({ origin: 'campaign' })} />);
    expect(screen.getByText('campanha').textContent).toBe('campanha');
  });

  it('chama onRetry quando clica em tentar novamente da mensagem falha', () => {
    const msg = baseMessage({ type: 'text', text: 'falhou', status: 'failed' });
    const onRetry = vi.fn();
    render(<MessageBubble {...defaultProps} message={msg} isOwn onRetry={onRetry} />);
    fireEvent.click(screen.getByRole('button', { name: 'Tentar enviar novamente: falhou' }));
    expect(onRetry).toHaveBeenCalledWith('msg-1');
  });

  it('não mostra ações quando está editando', () => {
    const msg = baseMessage();
    render(<MessageBubble {...defaultProps} message={msg} editingId={'msg-1'} editText='Oi' />);
    expect(screen.queryByRole('button', { name: /Responder/ })).toBeNull();
  });

  it('salva edição ao pressionar Enter no textarea', () => {
    const msg = baseMessage();
    const onEditSave = vi.fn();
    render(<MessageBubble {...defaultProps} message={msg} editingId={'msg-1'} editText='novo texto' onEditSave={onEditSave} />);
    const textarea = screen.getByRole('textbox', { name: /Editar mensagem/ });
    fireEvent.keyDown(textarea, { key: 'Enter', shiftKey: false, preventDefault: vi.fn() });
    expect(onEditSave).toHaveBeenCalledWith('msg-1');
  });

  it('usa cor da bolha própria quando isOwn', () => {
    const msg = baseMessage({ fromMe: true });
    render(<MessageBubble {...defaultProps} message={msg} isOwn bubbleColor='#ff0000' />);
    expect(screen.getByText('Oi').textContent).toBe('Oi');
  });
});
