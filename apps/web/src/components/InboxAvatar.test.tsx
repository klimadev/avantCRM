import { render, fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { InboxAvatar } from './InboxAvatar';

describe('InboxAvatar', () => {
  it('não esconde a imagem seguinte por causa de um erro antigo (reset ao mudar URL)', () => {
    const { rerender, container } = render(
      <InboxAvatar name="João Silva" avatarUrl="https://example.com/foto1.jpg" />,
    );
    const img = container.querySelector('img')!;
    fireEvent.error(img);
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText(/JS/)).toBeTruthy(); // iniciais visíveis após erro

    rerender(<InboxAvatar name="João Silva" avatarUrl="https://example.com/foto2.jpg" />);
    expect(container.querySelector('img')!.getAttribute('src')).toBe('https://example.com/foto2.jpg');
    expect(screen.queryByText(/JS/)).toBeNull(); // iniciais sumiram, foto está de volta
  });

  it('apenas iniciais quando não há avatarUrl', () => {
    render(<InboxAvatar name="João Silva" />);
    expect(screen.getByText(/JS/)).toBeTruthy();
    expect(document.querySelector('img')).toBeNull();
  });
});
