import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Sheet } from './Sheet';

describe('Sheet', () => {
  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      callback(0);
      return 1;
    });
    vi.stubGlobal('cancelAnimationFrame', () => undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('hides the drag handle on desktop and shows it on mobile', () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 });
    const { unmount } = render(<Sheet open onClose={() => undefined} title="Conexão"><div>Conteúdo</div></Sheet>);
    expect(screen.queryByTestId('sheet-handle')).toBeNull();
    /* Desktop A flush (2026-12-13, substitui a ilha entre margens
       --sheet-margin): sem height/maxHeight inline — .sheet-panel-desktop
       fixa top/bottom/right 0 + altura 100dvh (radius só à esquerda,
       sombra p/ a esquerda). Motivo: a ilha com margem nos 4 lados lia
       como modal desconexo solto no meio da direita. */
    expect(screen.getByRole('dialog').style.height).toBe('');
    expect(screen.getByRole('dialog').style.maxHeight).toBe('');
    expect(screen.getByRole('dialog').style.transform).not.toContain('translateY(-50%)');
    expect(screen.getByRole('dialog').style.transform).not.toContain('translateY(');
    expect(screen.getByRole('dialog').className).toContain('sheet-panel-desktop');
    expect(screen.getByRole('dialog').className).not.toContain('sheet-panel-mobile');
    unmount();
    /* Contrato mobile único <768px (2026-12-13): 800px já é desktop — o Sheet
       legado usava ≤900px e virava bottom-sheet entre 768-900px enquanto o
       resto da UI já era desktop. Pin corrigido legitimamente pelo contrato. */
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 800 });
    const { unmount: unmount800 } = render(<Sheet open onClose={() => undefined} title="Conexão"><div>Conteúdo</div></Sheet>);
    expect(screen.queryByTestId('sheet-handle')).toBeNull();
    unmount800();
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 375 });
    render(<Sheet open onClose={() => undefined} title="Conexão"><div>Conteúdo</div></Sheet>);
    expect(screen.getByTestId('sheet-handle')).toBeTruthy();
  });

  it('mobile: handle is FIRST (top), header below it — never header above the handle', () => {
    /* Ordem mobile (2026-12-13): a anatomia antiga renderizava o header e
       SÓ DEPOIS a alça — título/X ficavam acima da alça. A regra nova exige
       alça no topo absoluto e header (título + X ≥44px) abaixo dela, em
       todos os portes bottom-sheet (sm/md/lg). */
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
    render(<Sheet open onClose={() => undefined} title="Conexão"><div>Conteúdo</div></Sheet>);
    const handle = screen.getByTestId('sheet-handle');
    const title = screen.getByRole('heading', { name: 'Conexão' });
    // handle precede o título no documento (título o segue).
    expect(handle.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(handle.parentElement?.firstElementChild).toBe(handle);
    expect(handle.getAttribute('aria-hidden')).toBe('true');
    expect(screen.getByLabelText('Fechar')).toBeTruthy();
  });

  it('mobile full porte: full-screen exception — no handle, header on top', () => {
    /* Exceção documentada: Sheet full mobile vira full-screen (lightbox) e
       NÃO tem alça; o header fica no topo. */
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
    render(<Sheet open onClose={() => undefined} title="Foto" width="full"><div>Conteúdo</div></Sheet>);
    expect(screen.queryByTestId('sheet-handle')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Foto' })).toBeTruthy();
  });

  it('expands upward and collapses downward through mobile snap points', () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 375 });
    render(<Sheet open onClose={() => undefined} title="Conexão"><div>Conteúdo</div></Sheet>);
    const dialog = screen.getByRole('dialog');
    const handle = screen.getByTestId('sheet-handle');
    /* Snap em dvh (2026-12-13): vh ignorava a chrome móvel e deixava o
       bottom-sheet curto/vazando; dvh = viewport dinâmico real. */
    expect(dialog.style.height).toBe('70dvh');

    fireEvent.touchStart(handle, { touches: [{ clientY: 500 }] });
    fireEvent.touchMove(handle, { touches: [{ clientY: 400 }] });
    expect(dialog.style.height).toBe('100dvh');

    fireEvent.touchStart(handle, { touches: [{ clientY: 400 }] });
    fireEvent.touchMove(handle, { touches: [{ clientY: 500 }] });
    expect(dialog.style.height).toBe('70dvh');

    fireEvent.touchStart(handle, { touches: [{ clientY: 500 }] });
    fireEvent.touchMove(handle, { touches: [{ clientY: 600 }] });
    expect(dialog.style.height).toBe('40dvh');
  });

  it('animates out before unmounting', async () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 375 });
    const { rerender } = render(<Sheet open onClose={() => undefined} title="Conexão"><div>Conteúdo</div></Sheet>);
    rerender(<Sheet open={false} onClose={() => undefined} title="Conexão"><div>Conteúdo</div></Sheet>);
    expect(screen.getByRole('dialog').style.transform).toBe('translateY(100%)');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), { timeout: 500 });
  });
});
