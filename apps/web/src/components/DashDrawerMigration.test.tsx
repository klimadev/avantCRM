import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ContactDto, DealDto, FunnelDto, TaskDto } from '@avantcrm/contracts';
import { DealDrawer } from './DealDrawer';
import { TaskDrawer } from './tasks/TaskDrawer';
import { ContactProfileDrawer } from './base/ContactProfileDrawer';

/* Migração Drawer legado → <Sheet> (2026-12-13): os três detalhes que
   consumiam o Drawer de Ui.tsx agora montam o Sheet (role="dialog" único,
   testid preservado, subtítulo no contrato). Foco/Esc/trap são contrato
   do Sheet (Sheet.test.tsx); aqui só o que a migração podia quebrar:
   render do detalhe, Esc fecha (respeitando dismissDisabled em mutação no
   Deal) e o submit/notas seguem chamando os handlers. */

const funnel: FunnelDto = {
  id: 'funnel-1', name: 'Vendas', dot: '#FA541C', openDeals: 1,
  stages: [{ id: 'stage-1', name: 'Qualificação', position: 1, reqs: [] }],
};

const deal = {
  id: 'deal-1', title: 'Negócio teste', valueCents: 10000, status: 'OPEN', finStatus: 'Pago',
  stageId: 'stage-1', funnelId: 'funnel-1', ownerName: 'Ana', stalledDays: 0,
  contactId: 'contact-1',
  contact: { name: 'Carlos Silva', roleTitle: 'Gerente', type: 'Cliente', email: 'carlos@test.com', phone: '11999999999', company: null },
  products: [], notes: [], checklist: [], history: [],
} as unknown as DealDto;

const task = {
  id: 'task-1', title: 'Ligar para o cliente', group: 'Em Execução Hoje', priority: 'Média',
  done: false, runningSince: null, assigneeName: 'Ana', assigneeInitials: 'AN', assigneeColor: '#123456',
  scheduledDate: '2026-12-13', startHour: 9, durationHours: 1, dealTitle: null, notes: '', subtasks: [],
} as unknown as TaskDto;

const contact = {
  id: 'contact-1', name: 'Carlos Silva', roleTitle: 'Gerente', type: 'Cliente',
  email: 'carlos@test.com', phone: '11999999999',
} as unknown as ContactDto;

const noop = async () => undefined;

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { callback(0); return 0; });
  vi.stubGlobal('cancelAnimationFrame', () => undefined);
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderDeal(overrides: Partial<React.ComponentProps<typeof DealDrawer>> = {}) {
  const onClose = vi.fn();
  render(
    <MemoryRouter>
      <DealDrawer deal={deal} funnel={funnel} busy={null} guard={null} mutationError={null}
        canArchive={false} canAddDetails={false} onClose={onClose} onUpdated={vi.fn()}
        onMutationStart={() => true} onMutationEnd={vi.fn()} onMove={noop} onChecklist={noop}
        onOutcome={noop} {...overrides} />
    </MemoryRouter>,
  );
  return onClose;
}

describe('DealDrawer migrado para Sheet', () => {
  it('monta como Sheet md com testid/subtítulo preservados e Esc fecha', () => {
    const onClose = renderDeal();
    const dialog = screen.getByTestId('deal-drawer');
    expect(dialog.getAttribute('role')).toBe('dialog');
    expect(dialog.className).toContain('sheet-width-md');
    expect(screen.getByText(/funnel-1 · Vendas|deal-1 · Vendas/)).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('trava o Esc enquanto há mutação em andamento (dismissDisabled herdado)', () => {
    const onClose = renderDeal({ busy: 'outcome:WON' });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('TaskDrawer migrado para Sheet', () => {
  it('monta como Sheet com subtítulo da tarefa e salvar notas chama o handler', async () => {
    const onSaveNotes = vi.fn(async () => true);
    render(
      <TaskDrawer task={task} now={Date.parse('2026-12-13T12:00:00')} busy={null} canEdit error={null}
        onClose={vi.fn()} onToggleDone={vi.fn()} onToggleTimer={vi.fn()} onToggleSubtask={vi.fn()}
        onEditSubtask={async () => true} onAddSubtask={async () => true} onSaveNotes={onSaveNotes} />,
    );
    const dialog = screen.getByTestId('task-drawer');
    expect(dialog.className).toContain('sheet-panel');
    expect(screen.getByText('Tarefa · Em Execução Hoje')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Descrição e notas da tarefa'), { target: { value: 'Nova nota' } });
    fireEvent.click(screen.getByRole('button', { name: /Salvar notas/ }));
    expect(onSaveNotes).toHaveBeenCalledTimes(1);
  });
});

describe('ContactProfileDrawer migrado para Sheet', () => {
  it('monta como Sheet md com subtítulo "Perfil do contato"', () => {
    render(<ContactProfileDrawer contact={contact} funnels={[funnel]} onClose={vi.fn()} />);
    const dialog = screen.getByTestId('contact-profile-drawer');
    expect(dialog.className).toContain('sheet-width-md');
    expect(screen.getByText('Perfil do contato')).toBeTruthy();
  });
});
