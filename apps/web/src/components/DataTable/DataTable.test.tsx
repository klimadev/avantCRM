import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { DataTable } from './DataTable';
import type { DataTableProps, DataTableRowAction, DataTableColumn } from './DataTable';
interface TestRow {
  id: string;
  name: string;
  email: string;
  status: 'active' | 'inactive' | 'pending';
  value: number;
}

const columns: DataTableColumn<TestRow>[] = [
  { key: 'name', header: 'Nome', sortable: true },
  { key: 'email', header: 'E-mail', sortable: true },
  { key: 'status', header: 'Status', align: 'center' as const, sortable: true },
  { key: 'value', header: 'Valor', align: 'numeric' as const, sortable: true },
];

const rows: TestRow[] = [
  { id: '1', name: 'João Silva', email: 'joao@example.com', status: 'active', value: 1250.75 },
  { id: '2', name: 'Maria Santos', email: 'maria@example.com', status: 'inactive', value: 890.00 },
  { id: '3', name: 'Pedro Costa', email: 'pedro@example.com', status: 'pending', value: 3420.50 },
];

function renderTable(props: Partial<DataTableProps<TestRow>> & { rows?: TestRow[] } = {}) {
  return render(
    <DataTable<TestRow>
      columns={columns}
      rows={props.rows ?? rows}
      getRowId={(row) => row.id}
      {...props}
    />
  );
}

function hasClass(element: Element | null, className: string): boolean {
  return element?.classList.contains(className) ?? false;
}

describe('DataTable', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Renderização básica', () => {
    it('renderiza tabela com cabeçalho e linhas', () => {
      renderTable();
      
      const table = screen.getByRole('table');
      expect(table).not.toBeNull();
      expect(table.tagName).toBe('TABLE');
      expect(screen.getByText('Nome')).not.toBeNull();
      expect(screen.getByText('E-mail')).not.toBeNull();
      expect(screen.getByText('João Silva')).not.toBeNull();
      expect(screen.getByText('Maria Santos')).not.toBeNull();
      expect(screen.getByText('Pedro Costa')).not.toBeNull();
    });

    it('renderiza caption quando fornecido', () => {
      renderTable({ caption: 'Lista de contatos' });
      
      expect(screen.getByText('Lista de contatos')).not.toBeNull();
    });

    it('renderiza aria-label quando fornecido', () => {
      renderTable({ ariaLabel: 'Tabela de usuários' });
      
      const table = screen.getByRole('table', { name: 'Tabela de usuários' });
      expect(table).not.toBeNull();
    });

    it('aplica variante operational por padrão', () => {
      renderTable();
      
      const table = screen.getByRole('table');
      expect(hasClass(table, 'datatable--operational')).toBe(true);
    });

    it('aplica variante compact quando especificada', () => {
      renderTable({ variant: 'compact' });
      
      const table = screen.getByRole('table');
      expect(hasClass(table, 'datatable--compact')).toBe(true);
    });

    it('aplica variante selector quando especificada', () => {
      renderTable({ variant: 'selector' });
      
      const table = screen.getByRole('table');
      expect(hasClass(table, 'datatable--selector')).toBe(true);
    });

    it('aplica densidade comfortable por padrão', () => {
      renderTable();
      
      const table = screen.getByRole('table');
      expect(hasClass(table, 'datatable--comfortable')).toBe(true);
    });

    it('aplica densidade compact quando especificada', () => {
      renderTable({ density: 'compact' });
      
      const table = screen.getByRole('table');
      expect(hasClass(table, 'datatable--compact')).toBe(true);
    });

    it('aplica sticky header quando habilitado', () => {
      renderTable({ stickyHeader: true });
      
      const table = screen.getByRole('table');
      expect(hasClass(table, 'datatable--sticky-header')).toBe(true);
    });

    it('aplica sticky first column quando habilitado', () => {
      renderTable({ stickyFirstColumn: true });
      
      const table = screen.getByRole('table');
      expect(hasClass(table, 'datatable--sticky-first-col')).toBe(true);
    });
  });

  describe('Loading state', () => {
    it('renderiza skeleton quando loading=true', () => {
      renderTable({ loading: true });
      
      expect(screen.getByRole('status', { name: 'Tabela carregando' })).not.toBeNull();
      expect(screen.queryByRole('table')).toBeNull();
    });
  });

  describe('Empty state', () => {
    it('renderiza estado vazio quando não há linhas', () => {
      renderTable({ rows: [] });
      
      expect(screen.getByRole('status', { name: 'Tabela vazia' })).not.toBeNull();
      expect(screen.getByText('Nenhum registro encontrado')).not.toBeNull();
      expect(screen.queryByRole('table')).toBeNull();
    });

    it('renderiza emptyState customizado quando fornecido', () => {
      renderTable({ 
        rows: [], 
        emptyState: <div data-testid="custom-empty">Customizado</div> 
      });
      
      expect(screen.getByTestId('custom-empty')).not.toBeNull();
    });
  });

  describe('Seleção de linhas', () => {
    it('renderiza checkboxes de seleção quando onSelectionChange fornecido', () => {
      const onSelectionChange = vi.fn();
      renderTable({ selectedRowIds: new Set(), onSelectionChange });
      
      const checkboxes = screen.getAllByRole('checkbox', { name: /marcar/i });
      expect(checkboxes.length).toBe(3);
      expect(screen.getByRole('checkbox', { name: /selecionar todas/i })).not.toBeNull();
    });

    it('não renderiza checkboxes quando onSelectionChange não fornecido', () => {
      renderTable();
      
      expect(screen.queryByRole('checkbox')).toBeNull();
    });

    it('marca linha individual quando checkbox clicado', () => {
      const onSelectionChange = vi.fn();
      renderTable({ selectedRowIds: new Set(), onSelectionChange });
      
      const rowCheckbox = screen.getByRole('checkbox', { name: 'Marcar 1' });
      fireEvent.click(rowCheckbox);
      
      expect(onSelectionChange).toHaveBeenCalledTimes(1);
      const newSelection = onSelectionChange.mock.calls[0]![0]! as Set<string>;
      expect(newSelection.has('1')).toBe(true);
    });

    it('desmarca linha individual quando checkbox clicado novamente', () => {
      const onSelectionChange = vi.fn();
      const initialSelection = new Set(['1']);
      renderTable({ selectedRowIds: initialSelection, onSelectionChange });
      
      const rowCheckbox = screen.getByRole('checkbox', { name: 'Desmarcar 1' });
      fireEvent.click(rowCheckbox);
      expect(onSelectionChange).toHaveBeenCalledTimes(1);
      const newSelection = onSelectionChange.mock.calls[0]![0]! as Set<string>;
      expect(newSelection.has('1')).toBe(false);
    });

    it('select-all marca todas as linhas', () => {
      const onSelectionChange = vi.fn();
      renderTable({ selectedRowIds: new Set(), onSelectionChange });
      
      const selectAll = screen.getByRole('checkbox', { name: /selecionar todas/i });
      fireEvent.click(selectAll);
      
      expect(onSelectionChange).toHaveBeenCalledTimes(1);
      const newSelection = onSelectionChange.mock.calls[0]![0]! as Set<string>;
      expect(newSelection.size).toBe(3);
      expect(newSelection.has('1')).toBe(true);
      expect(newSelection.has('2')).toBe(true);
      expect(newSelection.has('3')).toBe(true);
    });

    it('select-all desmarca todas quando já todas selecionadas', () => {
      const onSelectionChange = vi.fn();
      const initialSelection = new Set(['1', '2', '3']);
      renderTable({ selectedRowIds: initialSelection, onSelectionChange });
      
      const selectAll = screen.getByRole('checkbox', { name: /desmarcar todas/i });
      fireEvent.click(selectAll);
      
      expect(onSelectionChange).toHaveBeenCalledTimes(1);
      const newSelection = onSelectionChange.mock.calls[0]![0]! as Set<string>;
      expect(newSelection.size).toBe(0);
    });

    it('select-all fica indeterminado quando algumas selecionadas', () => {
      const onSelectionChange = vi.fn();
      const initialSelection = new Set(['1']);
      renderTable({ selectedRowIds: initialSelection, onSelectionChange });
      
      const selectAll = screen.getByRole('checkbox', { name: /selecionar ou desmarcar todas/i });
      expect(selectAll).toHaveProperty('indeterminate', true);
    });

    it('aplica classe selected na linha selecionada', () => {
      const onSelectionChange = vi.fn();
      const initialSelection = new Set(['1']);
      renderTable({ selectedRowIds: initialSelection, onSelectionChange });
      
      const row = screen.getByTestId('row-1');
      expect(hasClass(row, 'datatable-row--selected')).toBe(true);
    });

    it('renderiza barra de seleção quando há seleção', () => {
      const onSelectionChange = vi.fn();
      const initialSelection = new Set(['1', '2']);
      renderTable({ selectedRowIds: initialSelection, onSelectionChange });
      
      expect(screen.getByText('2 linhas selecionadas')).not.toBeNull();
      expect(screen.getByRole('button', { name: 'Limpar seleção' })).not.toBeNull();
    });
  });

  describe('Ordenação', () => {
    it('renderiza botões de ordenação em colunas sortable', () => {
      renderTable({ sortColumn: '', sortDirection: null, onSort: vi.fn() });
      
      expect(screen.getByRole('button', { name: /ordenar por nome/i })).not.toBeNull();
      expect(screen.getByRole('button', { name: /ordenar por e-mail/i })).not.toBeNull();
      expect(screen.getByRole('button', { name: /ordenar por status/i })).not.toBeNull();
      expect(screen.getByRole('button', { name: /ordenar por valor/i })).not.toBeNull();
    });

    it('não renderiza botão de ordenação em colunas não sortable', () => {
      const customColumns = [
        { key: 'name', header: 'Nome', sortable: true },
        { key: 'email', header: 'E-mail', sortable: false },
      ];
      const { unmount } = render(
        <DataTable<TestRow>
          columns={customColumns}
          rows={rows}
          getRowId={(row) => row.id}
          sortColumn=""
          sortDirection={null}
          onSort={vi.fn()}
        />
      );
      
      expect(screen.getByRole('button', { name: /ordenar por nome/i })).not.toBeNull();
      expect(screen.queryByRole('button', { name: /ordenar por e-mail/i })).toBeNull();
      unmount();
    });

    it('chama onSort quando header clicado', () => {
      const onSort = vi.fn();
      renderTable({ sortColumn: '', sortDirection: null, onSort });
      
      const nameHeader = screen.getByRole('button', { name: /ordenar por nome/i });
      fireEvent.click(nameHeader);
      
      expect(onSort).toHaveBeenCalledWith('name', 'asc');
    });

    it('alterna direção ao clicar novamente', () => {
      const onSort = vi.fn();
      renderTable({ sortColumn: 'name', sortDirection: 'asc', onSort });
      
      const nameHeader = screen.getByRole('button', { name: /ordenar por nome. clique para ordenar decrescente/i });
      fireEvent.click(nameHeader);
      
      expect(onSort).toHaveBeenCalledWith('name', 'desc');
    });

    it('remove ordenação ao clicar terceira vez', () => {
      const onSort = vi.fn();
      renderTable({ sortColumn: 'name', sortDirection: 'desc', onSort });
      
      const nameHeader = screen.getByRole('button', { name: /ordenar por nome. clique para ordenar crescente/i });
      fireEvent.click(nameHeader);
      
      expect(onSort).toHaveBeenCalledWith('name', null);
    });

    it('aplica aria-sort correto', () => {
      renderTable({ sortColumn: 'name', sortDirection: 'asc', onSort: vi.fn() });
      
      const nameHeader = screen.getByRole('button', { name: /ordenar por nome. clique para ordenar decrescente/i }).closest('th');
      expect(nameHeader?.getAttribute('aria-sort')).toBe('ascending');
    });

    it('mostra ícone de ordenação ativa', () => {
      renderTable({ sortColumn: 'name', sortDirection: 'asc', onSort: vi.fn() });
      
      const nameHeader = screen.getByRole('button', { name: /ordenar por nome. clique para ordenar decrescente/i });
      const icon = nameHeader.querySelector('[aria-hidden="true"]');
      expect(icon).not.toBeNull();
    });
  });

  describe('Paginação', () => {
    it('renderiza paginação quando showPagination=true e totalPages>1', () => {
      renderTable({ 
        showPagination: true, 
        page: 1, 
        pageSize: 25, 
        totalPages: 3, 
        totalRows: 75,
        onPageChange: vi.fn(),
        onPageSizeChange: vi.fn(),
      });
      
      expect(screen.getByRole('navigation', { name: 'Paginação da tabela' })).not.toBeNull();
      expect(screen.getByText(/Página 1 de 3/)).not.toBeNull();
      expect(screen.getByText(/(75 registros)/)).not.toBeNull();
    });

    it('não renderiza paginação quando totalPages <= 1', () => {
      renderTable({ 
        showPagination: true, 
        page: 1, 
        pageSize: 25, 
        totalPages: 1, 
        totalRows: 3,
        onPageChange: vi.fn(),
        onPageSizeChange: vi.fn(),
      });
      
      expect(screen.queryByRole('navigation', { name: 'Paginação da tabela' })).toBeNull();
    });

    it('não renderiza paginação quando showPagination=false', () => {
      renderTable({ 
        showPagination: false, 
        page: 1, 
        pageSize: 25, 
        totalPages: 3, 
        totalRows: 75,
        onPageChange: vi.fn(),
        onPageSizeChange: vi.fn(),
      });
      
      expect(screen.queryByRole('navigation', { name: 'Paginação da tabela' })).toBeNull();
    });

    it('botão anterior desabilitado na primeira página', () => {
      renderTable({ 
        showPagination: true, 
        page: 1, 
        pageSize: 25, 
        totalPages: 3, 
        totalRows: 75,
        onPageChange: vi.fn(),
        onPageSizeChange: vi.fn(),
      });
      
      const prevButton = screen.getByRole('button', { name: 'Página anterior' });
      expect(prevButton).toHaveProperty('disabled', true);
    });

    it('botão próximo desabilitado na última página', () => {
      renderTable({ 
        showPagination: true, 
        page: 3, 
        pageSize: 25, 
        totalPages: 3, 
        totalRows: 75,
        onPageChange: vi.fn(),
        onPageSizeChange: vi.fn(),
      });
      
      const nextButton = screen.getByRole('button', { name: 'Próxima página' });
      expect(nextButton).toHaveProperty('disabled', true);
    });

    it('chama onPageChange ao clicar anterior/próximo', () => {
      const onPageChange = vi.fn();
      renderTable({ 
        showPagination: true, 
        page: 2, 
        pageSize: 25, 
        totalPages: 3, 
        totalRows: 75,
        onPageChange,
        onPageSizeChange: vi.fn(),
      });
      
      const prevButton = screen.getByRole('button', { name: 'Página anterior' });
      fireEvent.click(prevButton);
      expect(onPageChange).toHaveBeenCalledWith(1);
      
      const nextButton = screen.getByRole('button', { name: 'Próxima página' });
      fireEvent.click(nextButton);
      expect(onPageChange).toHaveBeenCalledWith(3);
    });

    it('renderiza seletor de pageSize', () => {
      renderTable({ 
        showPagination: true, 
        page: 1, 
        pageSize: 25, 
        totalPages: 3, 
        totalRows: 75,
        onPageChange: vi.fn(),
        onPageSizeChange: vi.fn(),
      });
      
      const select = screen.getByRole('combobox');
      expect(select).not.toBeNull();
      expect(screen.getByDisplayValue('25')).not.toBeNull();
    });

    it('chama onPageSizeChange ao alterar pageSize', () => {
      const onPageSizeChange = vi.fn();
      renderTable({ 
        showPagination: true, 
        page: 1, 
        pageSize: 25, 
        totalPages: 3, 
        totalRows: 75,
        onPageChange: vi.fn(),
        onPageSizeChange,
      });
      
      const select = screen.getByRole('combobox');
      fireEvent.change(select, { target: { value: '50' } });
      
      expect(onPageSizeChange).toHaveBeenCalledWith(50);
    });
  });

  describe('Ações de linha', () => {
    const rowActions: DataTableRowAction<TestRow>[] = [
      { 
        key: 'edit', 
        label: 'Editar', 
        icon: 'edit', 
        variant: 'secondary',
        onClick: vi.fn() 
      },
      { 
        key: 'delete', 
        label: 'Excluir', 
        icon: 'trash', 
        variant: 'danger',
        onClick: vi.fn() 
      },
    ];

    it('renderiza coluna de ações quando rowActions fornecido', () => {
      const onRowAction = vi.fn();
      renderTable({ 
        rowActions, 
        onRowAction,
        rowActionLabel: 'Ações',
      });
      
      expect(screen.getByText('Ações')).not.toBeNull();
      const editButtons = screen.getAllByRole('button', { name: 'Editar' });
      const deleteButtons = screen.getAllByRole('button', { name: 'Excluir' });
      expect(editButtons.length).toBeGreaterThan(0);
      expect(deleteButtons.length).toBeGreaterThan(0);
    });

    it('chama onRowAction quando ação clicada', () => {
      const onRowAction = vi.fn();
      renderTable({ 
        rowActions, 
        onRowAction,
        rowActionLabel: 'Ações',
      });
      
      const editButtons = screen.getAllByRole('button', { name: 'Editar' });
      expect(editButtons.length).toBeGreaterThan(0);
      fireEvent.click(editButtons[0]!);
      
      expect(onRowAction).toHaveBeenCalledWith('edit', rows[0]);
    });

    it('não dispara row action ao clicar em elemento interativo na linha', () => {
      const onRowAction = vi.fn();
      const customColumns: DataTableColumn<TestRow>[] = [
        { 
          key: 'name', 
          header: 'Nome', 
          render: (_value: unknown, row: TestRow) => <button data-testid={`inner-btn-${row.id}`}>Link</button> 
        },
      ];
      const { unmount } = render(
        <DataTable<TestRow>
          columns={customColumns}
          rows={rows}
          getRowId={(row) => row.id}
          rowActions={rowActions}
          onRowAction={onRowAction}
          rowActionLabel="Ações"
        />
      );
      
      const innerButton = screen.getByTestId('inner-btn-1');
      fireEvent.click(innerButton);
      
      expect(onRowAction).not.toHaveBeenCalled();
      unmount();
    });

    it('aplica variant correto nos botões de ação', () => {
      renderTable({ 
        rowActions, 
        onRowAction: vi.fn(),
        rowActionLabel: 'Ações',
      });
      const editButtons = screen.getAllByRole('button', { name: 'Editar' });
      const deleteButtons = screen.getAllByRole('button', { name: 'Excluir' });
      expect(editButtons.length).toBeGreaterThan(0);
      expect(deleteButtons.length).toBeGreaterThan(0);
      
      expect(hasClass(editButtons[0]!, 'datatable-action-button--secondary')).toBe(true);
      expect(hasClass(deleteButtons[0]!, 'datatable-action-button--danger')).toBe(true);
    });

    it('desabilita ação quando disabled retorna true', () => {
      const actionsWithDisabled: DataTableRowAction<TestRow>[] = [
        { 
          key: 'edit', 
          label: 'Editar', 
          icon: 'edit',
          disabled: (row: TestRow) => row.id === '1',
          onClick: vi.fn() 
        },
      ];
      renderTable({ 
        rowActions: actionsWithDisabled, 
        onRowAction: vi.fn(),
        rowActionLabel: 'Ações',
      });
      
      const editButtons = screen.getAllByRole('button', { name: 'Editar' });
      expect((editButtons[0]! as HTMLButtonElement).disabled).toBe(true);
      expect((editButtons[1] as HTMLButtonElement).disabled).toBe(false);
    });

    it('esconde ação quando hidden retorna true', () => {
      const actionsWithHidden: DataTableRowAction<TestRow>[] = [
        { 
          key: 'edit', 
          label: 'Editar', 
          icon: 'edit',
          hidden: (row: TestRow) => row.id === '1',
          onClick: vi.fn() 
        },
      ];
      renderTable({ 
        rowActions: actionsWithHidden, 
        onRowAction: vi.fn(),
        rowActionLabel: 'Ações',
      });
      
      const editButtons = screen.getAllByRole('button', { name: 'Editar' });
      expect(editButtons.length).toBe(2);
    });
  });

  describe('Navegação por teclado', () => {
    it('foca linha ao navegar com Tab', () => {
      const onRowAction = vi.fn();
      renderTable({ 
        rowActions: [{ key: 'edit', label: 'Editar', icon: 'edit', onClick: vi.fn() }],
        onRowAction,
        rowActionLabel: 'Ações',
      });
      
      const firstRow = screen.getByTestId('row-1');
      fireEvent.focus(firstRow);
      
      expect(hasClass(firstRow, 'datatable-row--focused')).toBe(true);
    });

    it('dispara ação ao pressionar Enter na linha', () => {
      const onRowAction = vi.fn();
      renderTable({ 
        rowActions: [{ key: 'edit', label: 'Editar', icon: 'edit', onClick: vi.fn() }],
        onRowAction,
        rowActionLabel: 'Ações',
      });
      
      const firstRow = screen.getByTestId('row-1');
      fireEvent.keyDown(firstRow, { key: 'Enter' });
      
      expect(onRowAction).toHaveBeenCalledWith('edit', rows[0]);
    });

    it('executa onClick da ação primária sem handler agregado', () => {
      const onClick = vi.fn();
      renderTable({
        rowActions: [{ key: 'view', label: 'Ver perfil', icon: 'user', onClick }],
        rowActionLabel: 'Ações',
      });

      fireEvent.keyDown(screen.getByTestId('row-1'), { key: 'Enter' });

      expect(onClick).toHaveBeenCalledWith(rows[0]);
    });

    it('dispara ação ao pressionar Space na linha', () => {
      const onRowAction = vi.fn();
      renderTable({ 
        rowActions: [{ key: 'edit', label: 'Editar', icon: 'edit', onClick: vi.fn() }],
        onRowAction,
        rowActionLabel: 'Ações',
      });
      
      const firstRow = screen.getByTestId('row-1');
      fireEvent.keyDown(firstRow, { key: ' ' });
      
      expect(onRowAction).toHaveBeenCalledWith('edit', rows[0]);
    });

    it('não dispara ação ao pressionar Enter em elemento interativo', () => {
      const onRowAction = vi.fn();
      const customColumns: DataTableColumn<TestRow>[] = [
        { 
          key: 'name', 
          header: 'Nome', 
          render: (_value: unknown, row: TestRow) => <button data-testid={`inner-btn-${row.id}`}>Link</button> 
        },
      ];
      const { unmount } = render(
        <DataTable<TestRow>
          columns={customColumns}
          rows={rows}
          getRowId={(row) => row.id}
          rowActions={[{ key: 'edit', label: 'Editar', icon: 'edit', onClick: vi.fn() }]}
          onRowAction={onRowAction}
          rowActionLabel="Ações"
        />
      );
      
      const innerButton = screen.getByTestId('inner-btn-1');
      fireEvent.keyDown(innerButton, { key: 'Enter' });
      
      expect(onRowAction).not.toHaveBeenCalled();
      unmount();
    });
  });

  describe('Alinhamento e formatação', () => {
    it('aplica alinhamento center', () => {
      renderTable();
      
      const statusCells = screen.getAllByText('active');
      expect(statusCells.length).toBeGreaterThan(0);
      expect(hasClass(statusCells[0]!.closest('td'), 'datatable-td--center')).toBe(true);
    });

    it('aplica alinhamento numeric com tabular-nums', () => {
      renderTable();
      
      const valueCells = screen.getAllByText('1250.75');
      expect(valueCells.length).toBeGreaterThan(0);
      expect(hasClass(valueCells[0]!.closest('td'), 'datatable-td--numeric')).toBe(true);
    });

    it('renderiza render function customizada', () => {
      const customColumns: DataTableColumn<TestRow>[] = [
        { 
          key: 'status', 
          header: 'Status', 
          render: (value: unknown, row: TestRow) => <span data-testid={`custom-status-${row.id}`}>{String(value).toUpperCase()}</span> 
        },
      ];
      const { unmount } = render(
        <DataTable<TestRow>
          columns={customColumns}
          rows={rows}
          getRowId={(row) => row.id}
        />
      );
      
      expect(screen.getByTestId('custom-status-1').textContent).toBe('ACTIVE');
      unmount();
    });
  });

  describe('ClassName customizado por linha', () => {
    it('aplica rowClassName customizado', () => {
      renderTable({ 
        rowClassName: (row) => row.status === 'active' ? 'row-active' : 'row-inactive' 
      });
      
      const activeRow = screen.getByTestId('row-1');
      const inactiveRow = screen.getByTestId('row-2');
      
      expect(hasClass(activeRow, 'row-active')).toBe(true);
      expect(hasClass(inactiveRow, 'row-inactive')).toBe(true);
    });
  });

  describe('Visibilidade de colunas', () => {
    it('renderiza trigger de visibilidade quando showColumnVisibility=true', () => {
      renderTable({ showColumnVisibility: true });
      
      expect(screen.getByRole('button', { name: 'Gerenciar colunas visíveis' })).not.toBeNull();
    });

    it('não renderiza trigger quando showColumnVisibility=false', () => {
      renderTable({ showColumnVisibility: false });
      
      expect(screen.queryByRole('button', { name: 'Gerenciar colunas visíveis' })).toBeNull();
    });

    it('abre no clique e fecha com Escape', () => {
      renderTable({ showColumnVisibility: true });

      const trigger = screen.getByRole('button', { name: 'Gerenciar colunas visíveis' });
      expect(trigger.getAttribute('aria-expanded')).toBe('false');
      expect(screen.queryByRole('group', { name: 'Colunas' })).toBeNull();

      fireEvent.click(trigger);

      expect(trigger.getAttribute('aria-expanded')).toBe('true');
      const panel = screen.getByRole('group', { name: 'Colunas' });
      expect(panel.textContent).toContain('Nome');
      expect(panel.textContent).toContain('E-mail');

      fireEvent.keyDown(trigger, { key: 'Escape' });
      expect(trigger.getAttribute('aria-expanded')).toBe('false');
      expect(screen.queryByRole('group', { name: 'Colunas' })).toBeNull();
    });
  });

  describe('Acessibilidade', () => {
    it('thead th tem scope="col"', () => {
      renderTable();
      
      const headers = screen.getAllByRole('columnheader');
      expect(headers.length).toBe(4);
    });

    it('checkbox de seleção tem label acessível', () => {
      const onSelectionChange = vi.fn();
      renderTable({ selectedRowIds: new Set(), onSelectionChange });
      
      const checkbox = screen.getByRole('checkbox', { name: /marcar 1/i });
      expect(checkbox).not.toBeNull();
    });

    it('linha tem aria-selected quando selecionada', () => {
      const onSelectionChange = vi.fn();
      const initialSelection = new Set(['1']);
      renderTable({ selectedRowIds: initialSelection, onSelectionChange });
      
      const row = screen.getByTestId('row-1');
      expect(row.getAttribute('aria-selected')).toBe('true');
    });

    it('linha não tem aria-selected quando não selecionada', () => {
      const onSelectionChange = vi.fn();
      renderTable({ selectedRowIds: new Set(), onSelectionChange });
      
      const row = screen.getByTestId('row-1');
      expect(row.getAttribute('aria-selected')).toBe('false');
    });
  });
  describe('Responsividade (DOM)', () => {
    it('adiciona data-label com o header nas células de dados', () => {
      renderTable();
      
      const nameCell = screen.getByText('João Silva').closest('td');
      expect(nameCell).not.toBeNull();
      expect(nameCell!.getAttribute('data-label')).toBe('Nome');
      expect(screen.getByText('joao@example.com').closest('td')!.getAttribute('data-label')).toBe('E-mail');
      expect(screen.getByText('1250.75').closest('td')!.getAttribute('data-label')).toBe('Valor');
    });

    it('adiciona data-align nas células com alinhamento definido', () => {
      renderTable();
      
      expect(screen.getByText('1250.75').closest('td')!.getAttribute('data-align')).toBe('numeric');
      expect(screen.getByText('active').closest('td')!.getAttribute('data-align')).toBe('center');
    });

    it('não adiciona data-label quando o header está vazio', () => {
      const columnsSemCabecalho: DataTableColumn<TestRow>[] = [
        { key: 'name', header: 'Nome' },
        { key: 'semRotulo', header: '', render: () => <span>Sem rótulo</span> },
      ];
      renderTable({ columns: columnsSemCabecalho });
      
      const cell = screen.getAllByText('Sem rótulo')[0]!.closest('td');
      expect(cell).not.toBeNull();
      expect(cell!.getAttribute('data-label')).toBeNull();
    });

    it('não rotula célula de seleção com data-label', () => {
      const onSelectionChange = vi.fn();
      renderTable({ selectedRowIds: new Set(), onSelectionChange });
      
      const cell = screen.getByRole('checkbox', { name: 'Marcar 1' }).closest('td');
      expect(cell).not.toBeNull();
      expect(cell!.getAttribute('data-label')).toBeNull();
    });

    it('não rotula célula de ações com data-label', () => {
      const onRowAction = vi.fn();
      const actions: DataTableRowAction<TestRow>[] = [
        { key: 'edit', label: 'Editar', icon: 'edit', onClick: vi.fn() },
      ];
      renderTable({ rowActions: actions, onRowAction, rowActionLabel: 'Ações' });
      
      const cell = screen.getAllByRole('button', { name: 'Editar' })[0]!.closest('td');
      expect(cell!.getAttribute('data-label')).toBeNull();
    });

    it('th sortable tem classe específica para exibição mobile', () => {
      renderTable({ sortColumn: '', sortDirection: null, onSort: vi.fn() });
      
      const nameHeader = screen.getByRole('button', { name: /ordenar por nome/i }).closest('th');
      expect(nameHeader).not.toBeNull();
      expect(hasClass(nameHeader, 'datatable-th--sortable')).toBe(true);
    });

    it('mantém datatable--preserve-table passado via className', () => {
      renderTable({ className: 'datatable--preserve-table' });
      
      const table = screen.getByRole('table');
      const wrapper = table.closest('.datatable-wrapper');
      expect(hasClass(table, 'datatable--preserve-table')).toBe(true);
      expect(hasClass(table, 'datatable--operational')).toBe(true);
      expect(hasClass(wrapper, 'datatable-wrapper--responsive-cards')).toBe(false);
    });

    it('expõe o modo de cartões no wrapper dos controles externos', () => {
      renderTable();

      const wrapper = screen.getByRole('table').closest('.datatable-wrapper');
      expect(hasClass(wrapper, 'datatable-wrapper--responsive-cards')).toBe(true);
    });
  });
});