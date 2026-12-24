import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ReactNode, CSSProperties, KeyboardEvent, MouseEvent } from 'react';
import { cn } from '@/lib/utils';
import { Icon } from '../Icon';
import type { IconName } from '../Icon';
import { EmptyState } from '@/components/shared/empty-state';
import { SkeletonTable } from '@/components/shared/skeleton';

export type TableVariant = 'operational' | 'compact' | 'selector';
export type TableDensity = 'comfortable' | 'compact';
export type SortDirection = 'asc' | 'desc' | null;

export interface DataTableColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'center' | 'right' | 'numeric';
  sortable?: boolean;
  sticky?: boolean;
  width?: string | number;
  hidden?: boolean;
  render?: (value: unknown, row: T, rowIndex: number) => ReactNode;
}

export interface DataTableColumnInternal<T> extends DataTableColumn<T> {
  sorted?: boolean;
  sortDirection?: SortDirection;
}

export interface DataTableRowAction<T> {
  key: string;
  label: string;
  ariaLabel?: string | ((row: T) => string);
  icon?: IconName;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  disabled?: (row: T) => boolean;
  hidden?: (row: T) => boolean;
  onClick?: (row: T) => void;
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  rows: T[];
  getRowId: (row: T) => string;
  caption?: string;
  ariaLabel?: string;
  variant?: TableVariant;
  density?: TableDensity;
  stickyHeader?: boolean;
  stickyFirstColumn?: boolean;
  rowClassName?: (row: T, index: number) => string;
  selectedRowIds?: Set<string>;
  onSelectionChange?: (selectedIds: Set<string>) => void;
  sortColumn?: string;
  sortDirection?: SortDirection;
  onSort?: (column: string, direction: SortDirection) => void;
  page?: number;
  pageSize?: number;
  totalPages?: number;
  totalRows?: number;
  onPageChange?: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  showPagination?: boolean;
  showColumnVisibility?: boolean;
  rowActions?: DataTableRowAction<T>[];
  onRowAction?: (actionKey: string, row: T) => void;
  rowActionLabel?: string;
  emptyState?: ReactNode;
  loading?: boolean;
  className?: string;
  style?: CSSProperties;
}

function isInteractiveElement(element: HTMLElement | null): boolean {
  if (!element) return false;
  const tag = element.tagName.toLowerCase();
  if (['button', 'a', 'input', 'select', 'textarea', 'label'].includes(tag)) return true;
  if (element.hasAttribute('role') && ['button', 'link', 'menuitem', 'checkbox', 'radio', 'tab'].includes(element.getAttribute('role') || '')) return true;
  if (element.closest('[role="menu"], [role="dialog"], [role="listbox"], [role="combobox"]')) return true;
  return false;
}

export function DataTable<T>({
  columns,
  rows,
  getRowId,
  caption,
  ariaLabel,
  variant = 'operational',
  density = 'comfortable',
  stickyHeader = false,
  stickyFirstColumn = false,
  rowClassName,
  selectedRowIds = new Set(),
  onSelectionChange,
  sortColumn,
  sortDirection,
  onSort,
  page = 1,
  pageSize = 25,
  totalPages = 1,
  totalRows = rows.length,
  onPageChange,
  onPageSizeChange,
  showPagination = false,
  showColumnVisibility = false,
  rowActions,
  onRowAction,
  rowActionLabel = 'Ações',
  emptyState,
  loading = false,
  className = '',
  style,
}: DataTableProps<T>) {
  const tableId = useId();
  const getRowIdMemo = useCallback((row: T) => getRowId(row), [getRowId]);
  const [focusedRowId, setFocusedRowId] = useState<string | null>(null);
  const [columnVisibilityOpen, setColumnVisibilityOpen] = useState(false);
  const [columnVisibility, setColumnVisibility] = useState<Record<string, boolean>>(
    useMemo(() => Object.fromEntries(columns.map(c => [c.key, !c.hidden])), [columns])
  );
  const selectAllCheckboxRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (selectAllCheckboxRef.current) {
      const someSelected = rows.some(r => selectedRowIds.has(getRowIdMemo(r))) && !rows.every(r => selectedRowIds.has(getRowIdMemo(r)));
      selectAllCheckboxRef.current.indeterminate = someSelected;
    }
  }, [selectedRowIds, rows, getRowIdMemo]);

  const visibleColumns = useMemo(
    () => columns.filter(c => columnVisibility[c.key] !== false),
    [columns, columnVisibility]
  );

  const sortedColumns = useMemo<DataTableColumnInternal<T>[]>(() => {
    if (!sortColumn) return visibleColumns;
    return visibleColumns.map((column) => ({
      ...column,
      sorted: column.key === sortColumn,
      sortDirection: column.key === sortColumn ? sortDirection ?? null : null,
    }));
  }, [visibleColumns, sortColumn, sortDirection]);

  const handleSort = useCallback((columnKey: string) => {
    const column = columns.find((item) => item.key === columnKey);
    if (!column?.sortable) return;

    let newDirection: SortDirection = 'asc';
    if (sortColumn === columnKey) {
      newDirection = sortDirection === 'asc' ? 'desc' : sortDirection === 'desc' ? null : 'asc';
    }
    onSort?.(columnKey, newDirection);
  }, [columns, sortColumn, sortDirection, onSort]);

  const handleSelectionChange = useCallback((rowId: string, checked: boolean) => {
    if (!onSelectionChange) return;
    const newSelection = new Set(selectedRowIds);
    if (checked) newSelection.add(rowId);
    else newSelection.delete(rowId);
    onSelectionChange(newSelection);
  }, [selectedRowIds, onSelectionChange]);

  const handleSelectAll = useCallback((checked: boolean) => {
    if (!onSelectionChange) return;
    if (checked) {
      const allIds = new Set(rows.map(getRowIdMemo));
      onSelectionChange(allIds);
    } else {
      onSelectionChange(new Set());
    }
  }, [rows, getRowIdMemo, onSelectionChange]);

  const handleRowClick = useCallback((row: T, event: MouseEvent<HTMLTableRowElement>) => {
    if (isInteractiveElement(event.target as HTMLElement)) return;
    const target = event.target as HTMLElement;
    if (target.closest('button, a, input, select, textarea, label, [role="button"], [role="link"], [role="menuitem"], [role="checkbox"], [role="radio"]')) return;
    if (rowActions) {
      const primaryAction = rowActions.find(a => !a.hidden?.(row) && !a.disabled?.(row));
      if (primaryAction) {
        onRowAction?.(primaryAction.key, row);
        primaryAction.onClick?.(row);
      }
    }
  }, [rowActions, onRowAction]);

  const handleKeyDown = useCallback((event: KeyboardEvent<HTMLTableRowElement>, row: T) => {
    if (event.key === 'Enter' || event.key === ' ') {
      if (isInteractiveElement(event.target as HTMLElement)) return;
      event.preventDefault();
      handleRowClick(row, event as unknown as MouseEvent<HTMLTableRowElement>);
    }
  }, [handleRowClick]);

  const isRowSelected = useCallback((row: T) => selectedRowIds.has(getRowIdMemo(row)), [selectedRowIds, getRowIdMemo]);
  const isRowFocused = useCallback((row: T) => focusedRowId === getRowIdMemo(row), [focusedRowId, getRowIdMemo]);

  const densityPadding = density === 'compact' ? 'px-2 py-1.5' : 'px-3 py-3';

  const tableClasses = cn(
    'border-collapse border border-border rounded-lg bg-card',
    `datatable--${variant}`,
    `datatable--${density}`,
    density === 'compact' ? 'text-[11px]' : '',
    stickyHeader && 'datatable--sticky-header',
    stickyFirstColumn && 'datatable--sticky-first-col',
    className,
  );
  const wrapperClasses = cn(
    'datatable-wrapper overflow-x-auto',
    variant !== 'selector' && !className?.split(/\s+/).includes('datatable--preserve-table') && 'datatable-wrapper--responsive-cards',
  );

  const rowCount = rows.length;
  const hasSelection = onSelectionChange !== undefined;
  const allSelected = rowCount > 0 && rows.every(r => selectedRowIds.has(getRowIdMemo(r)));
  const someSelected = rowCount > 0 && rows.some(r => selectedRowIds.has(getRowIdMemo(r))) && !allSelected;

  const getColumnWidthStyle = useCallback((column: DataTableColumn<T>) => {
    if (column.width) {
      return { width: typeof column.width === 'number' ? `${column.width}px` : column.width };
    }
    return {};
  }, []);

  const alignClass = (align?: string) => {
    switch (align) {
      case 'center': return 'text-center tabular-nums';
      case 'right': return 'text-right tabular-nums';
      case 'numeric': return 'text-right tabular-nums';
      default: return 'text-left';
    }
  };

  if (loading) {
    return (
      <div style={style}>
        <div className={wrapperClasses} role="region" aria-label={ariaLabel || caption || 'Tabela de dados'} tabIndex={0}>
          <div role="status" aria-label="Tabela carregando" className="flex flex-col items-center justify-center py-8">
            <SkeletonTable rows={5} columns={visibleColumns.length + (hasSelection ? 1 : 0) + (rowActions ? 1 : 0)} />
          </div>
        </div>
      </div>
    );
  }

  if (rowCount === 0) {
    return (
      <div style={style}>
        <div className="flex flex-col items-center justify-center py-8 text-center" role="status" aria-label={ariaLabel || 'Tabela vazia'}>
          {emptyState || (
            <EmptyState message="Nenhum registro encontrado" className="" />
          )}
        </div>
      </div>
    );
  }

  const renderSelectAll = () => hasSelection && (
    <th className={cn('w-12', densityPadding, 'text-left align-middle', 'cursor-pointer select-none')} scope="col">
      <label className="flex items-center justify-center" aria-label={allSelected ? 'Desmarcar todas as linhas' : someSelected ? 'Selecionar ou desmarcar todas as linhas' : 'Selecionar todas as linhas'}>
        <input
          ref={selectAllCheckboxRef}
          type="checkbox"
          checked={allSelected}
          onChange={(e) => handleSelectAll(e.target.checked)}
        />
        <span className="h-4 w-4 rounded border-border" aria-hidden="true" />
      </label>
    </th>
  );

  const renderHeaders = () => sortedColumns.map((column) => (
    <th
      key={column.key}
      className={cn(
        densityPadding,
        'text-left text-[11px] font-medium text-muted-foreground uppercase tracking-wider align-middle',
        column.sortable ? 'datatable-th--sortable cursor-pointer select-none hover:bg-muted' : '',
        column.sorted ? 'bg-accent text-accent-foreground' : '',
        column.key === 'actions' ? 'text-right' : '',
        alignClass(column.align),
        stickyHeader ? 'bg-card' : '',
      )}
      scope="col"
      aria-sort={column.sortable ? (column.sorted ? (column.sortDirection === 'asc' ? 'ascending' : 'descending') : 'none') : undefined}
      onClick={column.sortable ? () => handleSort(column.key) : undefined}
    >
      {column.sortable ? (
        <button
          type="button"
          className="flex items-center gap-1 text-sm text-muted-foreground hover:text-primary transition-colors"
          aria-label={`Ordenar por ${column.header}. Clique para ordenar ${column.sorted && column.sortDirection === 'asc' ? 'decrescente' : 'crescente'}.`}
          onClick={(e) => { e.stopPropagation(); handleSort(column.key); }}
        >
          <span>{column.header}</span>
          <span aria-hidden="true" className="h-4 w-4 text-muted-foreground">
            <Icon name="chevron-down" size={12} style={{ opacity: column.sorted ? 1 : 0.3 }} />
          </span>
        </button>
      ) : (
        <span>{column.header}</span>
      )}
    </th>
  ));

  const renderActionsHeader = () => rowActions && (
    <th className={cn(densityPadding, 'text-left text-[11px] font-medium text-muted-foreground uppercase tracking-wider align-middle text-right', stickyHeader ? 'bg-card' : '')} scope="col">
      <span>{rowActionLabel}</span>
    </th>
  );

  const renderRows = () => rows.map((row, rowIndex) => {
    const rowId = getRowIdMemo(row);
    const selected = isRowSelected(row);
    const focused = isRowFocused(row);
    const customClass = rowClassName?.(row, rowIndex);
    const rowClasses = [
      'datatable-row border-b border-border hover:bg-muted/50',
      selected && 'datatable-row--selected bg-muted/50',
      focused && 'datatable-row--focused ring-1 ring-ring',
      customClass,
    ].filter(Boolean).join(' ');

    return (
      <tr
        key={rowId}
        className={rowClasses}
        onClick={(e) => handleRowClick(row, e)}
        onKeyDown={(e) => handleKeyDown(e, row)}
        onFocus={() => setFocusedRowId(rowId)}
        onBlur={() => setFocusedRowId(null)}
        tabIndex={rowActions ? 0 : -1}
        data-row-id={rowId}
        data-testid={`row-${rowId}`}
        aria-selected={selected}
      >
        {hasSelection && (
          <td className={cn('w-12', densityPadding, 'align-middle')}>

            <label className="flex items-center justify-center" aria-label={selected ? `Desmarcar ${rowId}` : `Marcar ${rowId}`}>
              <input
                type="checkbox"
                checked={selected}
                onChange={(e) => {
                  e.stopPropagation();
                  handleSelectionChange(rowId, e.target.checked);
                }}
              />
              <span className="h-4 w-4 rounded border-border" aria-hidden="true" />
            </label>
          </td>
        )}
        {sortedColumns.map((column, colIndex) => {
          const value = (row as Record<string, unknown>)[column.key];
          const content = column.render ? column.render(value, row, rowIndex) : (value as ReactNode);
          const stickyClasses = column.sticky ? 'sticky left-0 z-20 bg-card' : '';
          const firstStickyClasses = colIndex === 0 && stickyFirstColumn ? 'z-30' : '';
          return (
            <td
              key={column.key}
              data-label={column.header || undefined}
              data-align={column.align}
              className={cn(
                'datatable-td',
                densityPadding,
                'align-middle',
                alignClass(column.align),
                (column.align === 'center' || column.align === 'numeric' || column.align === 'right') && `datatable-td--${column.align}`,
                stickyClasses,
                firstStickyClasses,
              )}
            >
              {content}
            </td>
          );
        })}
        {rowActions && (
          <td className={cn(densityPadding, 'align-middle text-right')}>
            <div className="flex items-center gap-2">
              {rowActions.map((action) => {
                const disabled = action.disabled?.(row);
                const hidden = action.hidden?.(row);
                if (hidden) return null;
                const variantClasses = action.variant === 'primary'
                  ? 'bg-primary text-primary-foreground hover:bg-primary/90'
                  : action.variant === 'danger'
                    ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90'
                    : action.variant === 'ghost'
                      ? 'bg-transparent text-muted-foreground hover:bg-muted hover:text-primary'
                      : 'border-transparent bg-transparent text-muted-foreground hover:bg-muted hover:text-primary';
                return (
                  <button
                    key={action.key}
                    type="button"
                    className={`datatable-action-button--${action.variant ?? 'secondary'} inline-flex items-center justify-center gap-1.5 px-2 py-1 h-[30px] text-[11px] font-medium rounded-md border border-transparent transition-colors disabled:opacity-50 disabled:pointer-events-none ${variantClasses} ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
                    aria-label={typeof action.ariaLabel === 'function' ? action.ariaLabel(row) : action.ariaLabel ?? action.label}
                    aria-disabled={disabled}
                    disabled={disabled}
                    onClick={() => {
                      if (!disabled) {
                        onRowAction?.(action.key, row);
                        action.onClick?.(row);
                      }
                    }}
                  >
                    {action.icon && <Icon name={action.icon} size={14} aria-hidden="true" />}
                    <span>{action.label}</span>
                  </button>
                );
              })}
            </div>
          </td>
        )}
      </tr>
    );
  });

  const renderColumnVisibility = () => showColumnVisibility && (
    <div className="p-2 border border-border rounded-md bg-popover" role="group" aria-label="Visibilidade das colunas">
      <button
        type="button"
        className="inline-flex items-center gap-1.5 px-2 py-1 text-xs font-medium rounded-md border border-border text-muted-foreground hover:bg-muted"
        aria-label="Gerenciar colunas visíveis"
        aria-expanded={columnVisibilityOpen}
        aria-controls={`${tableId}-column-visibility`}
        onClick={() => setColumnVisibilityOpen((open) => !open)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setColumnVisibilityOpen(false);
        }}
      >
        <Icon name="grid" size={15} />
        <span>Colunas</span>
      </button>
      <div
        id={`${tableId}-column-visibility`}
        className="mt-1 p-2 border border-border rounded-md bg-popover shadow-lg"
        role="group"
        aria-label="Colunas"
        hidden={!columnVisibilityOpen}
      >
        {columns.map((column) => (
          <label key={column.key} className="flex items-center gap-2 px-2 py-1 text-xs rounded hover:bg-muted">
            <input type="checkbox" checked={columnVisibility[column.key] !== false} onChange={(e) => setColumnVisibility(prev => ({ ...prev, [column.key]: e.target.checked }))} />
            <span className="text-muted-foreground">{column.header}</span>
          </label>
        ))}
      </div>
    </div>
  );

  const renderPagination = () => showPagination && totalPages > 1 && (
    <div className="flex items-center justify-between px-4 py-3 border-t border-border" role="navigation" aria-label="Paginação da tabela">
      <button
        type="button"
        className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md border border-transparent text-muted-foreground hover:bg-muted hover:text-primary disabled:opacity-50 disabled:pointer-events-none"
        aria-label="Página anterior"
        disabled={page <= 1}
        onClick={() => onPageChange?.(page - 1)}
      >
        <Icon name="chevron-down" size={16} aria-hidden="true" style={{ transform: 'rotate(-90deg)' }} />
      </button>
      <span className="text-xs text-muted-foreground" aria-live="polite">
        Página {page} de {totalPages} ({totalRows} registros)
      </span>
      <button
        type="button"
        className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md border border-transparent text-muted-foreground hover:bg-muted hover:text-primary disabled:opacity-50 disabled:pointer-events-none"
        aria-label="Próxima página"
        disabled={page >= totalPages}
        onClick={() => onPageChange?.(page + 1)}
      >
        <Icon name="chevron-down" size={16} aria-hidden="true" style={{ transform: 'rotate(90deg)' }} />
      </button>
      <div className="flex items-center gap-2" role="group" aria-label="Tamanho da página">
        <label htmlFor={`${tableId}-page-size`} className="text-xs text-muted-foreground">Itens por página</label>
        <select
          id={`${tableId}-page-size`}
          className="text-xs border border-border rounded-md px-1 py-1 bg-card"
          value={pageSize}
          onChange={(e) => onPageSizeChange?.(Number(e.target.value))}
        >
          <option value={10}>10</option>
          <option value={25}>25</option>
          <option value={50}>50</option>
          <option value={100}>100</option>
        </select>
      </div>
    </div>
  );

  const renderSelectionBar = () => someSelected && (
    <div className="border-t border-border bg-card p-2 flex items-center justify-between" role="status" aria-live="polite">
      <span className="text-xs text-muted-foreground">{selectedRowIds.size} linha{selectedRowIds.size !== 1 ? 's' : ''} selecionada{selectedRowIds.size !== 1 ? 's' : ''}</span>
      <button
        type="button"
        className="text-xs text-primary hover:text-primary/80 underline underline-offset-4"
        onClick={() => onSelectionChange?.(new Set())}
        aria-label="Limpar seleção"
      >
        Limpar seleção
      </button>
    </div>
  );

  return (
    <div style={style}>
      {renderColumnVisibility()}
      <div className={wrapperClasses} role="region" aria-label={ariaLabel || caption || 'Tabela de dados'} tabIndex={0}>
        <table className={tableClasses} id={tableId} aria-label={ariaLabel || caption}>
          {caption && <caption className="text-xs font-medium text-muted-foreground mb-2">{caption}</caption>}
          <colgroup>
            {hasSelection && <col className="w-12" style={{ width: '44px' }} />}
            {sortedColumns.map((column) => (
              <col key={column.key} style={getColumnWidthStyle(column)} />
            ))}
            {rowActions && <col className="w-12" style={{ width: '48px' }} />}
          </colgroup>
          <thead className={cn(stickyHeader && 'sticky top-0 z-10')}>
            <tr>
              {renderSelectAll()}
              {renderHeaders()}
              {renderActionsHeader()}
            </tr>
          </thead>
          <tbody>
            {renderRows()}
          </tbody>
        </table>
      </div>
      {renderSelectionBar()}
      {renderPagination()}
    </div>
  );
}
