import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ReactNode, CSSProperties, KeyboardEvent, MouseEvent } from 'react';
import { Icon } from '../Icon';
import type { IconName } from '../Icon';
import '../../styles/table.css';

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
  const selectAllCheckboxRef = useRef<HTMLInputElement>(null);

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

  const tableClasses = useMemo(() => [
    'datatable',
    `datatable--${variant}`,
    `datatable--${density}`,
    stickyHeader && 'datatable--sticky-header',
    stickyFirstColumn && 'datatable--sticky-first-col',
    className,
  ].filter(Boolean).join(' '), [variant, density, stickyHeader, stickyFirstColumn, className]);
  const wrapperClasses = [
    'datatable-wrapper',
    variant !== 'selector' && !className?.split(/\s+/).includes('datatable--preserve-table') && 'datatable-wrapper--responsive-cards',
  ].filter(Boolean).join(' ');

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

  const getCellAlignStyle = useCallback((align?: string) => {
    switch (align) {
      case 'center': return { textAlign: 'center' as const };
      case 'right': return { textAlign: 'right' as const, fontVariantNumeric: 'tabular-nums' as const };
      case 'numeric': return { textAlign: 'right' as const, fontVariantNumeric: 'tabular-nums' as const };
      default: return { textAlign: 'left' as const };
    }
  }, []);

  if (loading) {
    return (
      <div className={wrapperClasses} style={style}>
        <div className="datatable-scroll" role="region" aria-label={ariaLabel || caption || 'Tabela de dados'} tabIndex={0}>
          <div role="status" aria-label="Tabela carregando" className="datatable-loading">
            <div className="datatable-skeleton-row" />
            <div className="datatable-skeleton-row" />
            <div className="datatable-skeleton-row" />
            <div className="datatable-skeleton-row" />
            <div className="datatable-skeleton-row" />
          </div>
        </div>
      </div>
    );
  }

  if (rowCount === 0) {
    return (
      <div className={wrapperClasses} style={style}>
        <div className="datatable-empty" role="status" aria-label={ariaLabel || 'Tabela vazia'}>
          {emptyState || (
            <>
              <Icon name="archive" size={48} className="datatable-empty-icon" />
              <p className="datatable-empty-text">Nenhum registro encontrado</p>
            </>
          )}
        </div>
      </div>
    );
  }

  const renderSelectAll = () => hasSelection && (
    <th className="datatable-th datatable-th--select" scope="col">
      <label className="datatable-select-all" aria-label={allSelected ? 'Desmarcar todas as linhas' : someSelected ? 'Selecionar ou desmarcar todas as linhas' : 'Selecionar todas as linhas'}>
        <input
          ref={selectAllCheckboxRef}
          type="checkbox"
          checked={allSelected}
          onChange={(e) => handleSelectAll(e.target.checked)}
        />
        <span className="datatable-checkbox-indicator" aria-hidden="true" />
      </label>
    </th>
  );

  const renderHeaders = () => sortedColumns.map((column) => (
    <th
      key={column.key}
      className={`datatable-th ${column.align ? `datatable-th--${column.align}` : ''} ${column.sortable ? 'datatable-th--sortable' : ''} ${column.sorted ? `datatable-th--sorted-${column.sortDirection}` : ''}`}
      scope="col"
      aria-sort={column.sortable ? (column.sorted ? (column.sortDirection === 'asc' ? 'ascending' : 'descending') : 'none') : undefined}
      style={getCellAlignStyle(column.align)}
    >
      {column.sortable ? (
        <button
          type="button"
          className="datatable-sort-button"
          aria-label={`Ordenar por ${column.header}. Clique para ordenar ${column.sorted && column.sortDirection === 'asc' ? 'decrescente' : 'crescente'}.`}
          onClick={() => handleSort(column.key)}
        >
          <span className="datatable-sort-label">{column.header}</span>
          <span aria-hidden="true" className="datatable-sort-icon">
            <Icon name="chevron-down" size={12} style={{ opacity: column.sorted ? 1 : 0.3 }} />
          </span>
        </button>
      ) : (
        <span className="datatable-th-label">{column.header}</span>
      )}
    </th>
  ));

  const renderActionsHeader = () => rowActions && (
    <th className="datatable-th datatable-th--actions" scope="col">
      <span className="datatable-th-label">{rowActionLabel}</span>
    </th>
  );

  const renderRows = () => rows.map((row, rowIndex) => {
    const rowId = getRowIdMemo(row);
    const selected = isRowSelected(row);
    const focused = isRowFocused(row);
    const customClass = rowClassName?.(row, rowIndex);
    const rowClasses = [
      'datatable-body-row',
      selected && 'datatable-row--selected',
      focused && 'datatable-row--focused',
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
          <td className="datatable-td datatable-td--select">
            <label className="datatable-row-select" aria-label={selected ? `Desmarcar ${rowId}` : `Marcar ${rowId}`}>
              <input
                type="checkbox"
                checked={selected}
                onChange={(e) => {
                  e.stopPropagation();
                  handleSelectionChange(rowId, e.target.checked);
                }}
              />
              <span className="datatable-checkbox-indicator" aria-hidden="true" />
            </label>
          </td>
        )}
        {sortedColumns.map((column, colIndex) => {
          const value = (row as Record<string, unknown>)[column.key];
          const content = column.render ? column.render(value, row, rowIndex) : (value as ReactNode);
          return (
            <td
              key={column.key}
              data-label={column.header || undefined}
              data-align={column.align}
              className={`datatable-td ${column.align ? `datatable-td--${column.align}` : ''} ${column.sticky ? 'datatable-td--sticky' : ''} ${colIndex === 0 && stickyFirstColumn ? 'datatable-td--first-sticky' : ''}`}
              style={getCellAlignStyle(column.align)}
            >
              {content}
            </td>
          );
        })}
        {rowActions && (
          <td className="datatable-td datatable-td--actions">
            <div className="datatable-actions">
              {rowActions.map((action) => {
                const disabled = action.disabled?.(row);
                const hidden = action.hidden?.(row);
                if (hidden) return null;
                return (
                  <button
                    key={action.key}
                    type="button"
                    className={`datatable-action-button datatable-action-button--${action.variant || 'secondary'} ${disabled ? 'datatable-action-button--disabled' : ''}`}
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
                    <span className="datatable-action-label">{action.label}</span>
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
    <div className="datatable-column-visibility" role="group" aria-label="Visibilidade das colunas">
      <button
        type="button"
        className="datatable-col-vis-trigger"
        aria-label="Gerenciar colunas visíveis"
        aria-expanded={columnVisibilityOpen}
        aria-controls={`${tableId}-column-visibility`}
        onClick={() => setColumnVisibilityOpen((open) => !open)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setColumnVisibilityOpen(false);
        }}
      >
        <Icon name="grid" size={15} />
        <span className="datatable-col-vis-trigger-label">Colunas</span>
      </button>
      <div
        id={`${tableId}-column-visibility`}
        className="datatable-col-vis-panel"
        role="group"
        aria-label="Colunas"
        hidden={!columnVisibilityOpen}
      >
        {columns.map((column) => (
          <label key={column.key} className="datatable-col-vis-item">
            <input type="checkbox" checked={columnVisibility[column.key] !== false} onChange={(e) => setColumnVisibility(prev => ({ ...prev, [column.key]: e.target.checked }))} />
            <span className="datatable-col-vis-label">{column.header}</span>
          </label>
        ))}
      </div>
    </div>
  );

  const renderPagination = () => showPagination && totalPages > 1 && (
    <div className="datatable-pagination" role="navigation" aria-label="Paginação da tabela">
      <button
        type="button"
        className="datatable-page-btn"
        aria-label="Página anterior"
        disabled={page <= 1}
        onClick={() => onPageChange?.(page - 1)}
      >
        <Icon name="chevron-down" size={16} aria-hidden="true" style={{ transform: 'rotate(-90deg)' }} />
      </button>
      <span className="datatable-page-info" aria-live="polite">
        Página {page} de {totalPages} ({totalRows} registros)
      </span>
      <button
        type="button"
        className="datatable-page-btn"
        aria-label="Próxima página"
        disabled={page >= totalPages}
        onClick={() => onPageChange?.(page + 1)}
      >
        <Icon name="chevron-down" size={16} aria-hidden="true" style={{ transform: 'rotate(90deg)' }} />
      </button>
      <div className="datatable-page-size" role="group" aria-label="Tamanho da página">
        <label htmlFor={`${tableId}-page-size`} className="datatable-page-size-label">Itens por página</label>
        <select
          id={`${tableId}-page-size`}
          className="datatable-page-size-select"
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
    <div className="datatable-selection-bar" role="status" aria-live="polite">
      <span className="datatable-selection-count">{selectedRowIds.size} linha{selectedRowIds.size !== 1 ? 's' : ''} selecionada{selectedRowIds.size !== 1 ? 's' : ''}</span>
      <button
        type="button"
        className="datatable-selection-clear"
        onClick={() => onSelectionChange?.(new Set())}
        aria-label="Limpar seleção"
      >
        Limpar seleção
      </button>
    </div>
  );

  return (
    <div className={wrapperClasses} style={style}>
      {renderColumnVisibility()}
      <div className="datatable-scroll" role="region" aria-label={ariaLabel || caption || 'Tabela de dados'} tabIndex={0}>
        <table className={tableClasses} id={tableId} aria-label={ariaLabel || caption}>
          {caption && <caption className="datatable-caption">{caption}</caption>}
          <colgroup>
            {hasSelection && <col className="datatable-col-select" style={{ width: '44px' }} />}
            {sortedColumns.map((column, index) => (
              <col
                key={column.key}
                className={`datatable-col ${column.sticky ? 'datatable-col--sticky' : ''} ${index === 0 && stickyFirstColumn ? 'datatable-col--first-sticky' : ''}`}
                style={getColumnWidthStyle(column)}
              />
            ))}
            {rowActions && <col className="datatable-col-actions" style={{ width: '48px' }} />}
          </colgroup>
          <thead className="datatable-head">
            <tr className="datatable-header-row">
              {renderSelectAll()}
              {renderHeaders()}
              {renderActionsHeader()}
            </tr>
          </thead>
          <tbody className="datatable-body">
            {renderRows()}
          </tbody>
        </table>
      </div>
      {renderSelectionBar()}
      {renderPagination()}
    </div>
  );
}