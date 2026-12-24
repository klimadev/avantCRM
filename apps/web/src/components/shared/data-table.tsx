"use client";
import * as React from "react";
import { ChevronDown, ChevronUp, ChevronsUpDown, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
  TableCaption,
} from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from "@/components/ui/select";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";

export interface Column<T> {
  key: string;
  header: string;
  width?: string;
  align?: "left" | "center" | "right";
  sortable?: boolean;
  render?: (row: T, index: number) => React.ReactNode;
  className?: string;
}

export interface DataTableProps<T> {
  columns: Column<T>[];
  data: T[];
  keyExtractor: (row: T) => string;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
  onSort?: (key: string, order: "asc" | "desc") => void;
  selectable?: boolean;
  selectedKeys?: Set<string>;
  onSelectionChange?: (keys: Set<string>) => void;
  pagination?: {
    page: number;
    pageSize: number;
    total: number;
    onPageChange: (page: number) => void;
    onPageSizeChange: (pageSize: number) => void;
    pageSizeOptions?: number[];
  };
  loading?: boolean;
  emptyMessage?: string;
  emptyAction?: React.ReactNode;
  caption?: string;
  rowClassName?: (row: T, index: number) => string;
  rowAriaLabel?: (row: T) => string;
  onRowClick?: (row: T) => void;
  stickyHeader?: boolean;
  maxHeight?: string;
}

function SortIcon({
  column,
  sortBy,
  sortOrder,
}: {
  column: Column<any>;
  sortBy: string | undefined;
  sortOrder: "asc" | "desc" | undefined;
}) {
  if (!column.sortable) return null;
  const isActive = sortBy === column.key;
  return (
    <span className={cn("ml-1 flex h-4 w-4 items-center justify-center", isActive ? "text-foreground" : "text-muted-foreground")}>
      {isActive ? (sortOrder === "asc" ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />) : (
        <ChevronsUpDown className="h-3.5 w-3.5" />
      )}
    </span>
  );
}

function SelectAllCheckbox({
  selectedCount,
  totalCount,
  indeterminate,
  onChange,
  disabled,
}: {
  selectedCount: number;
  totalCount: number;
  indeterminate: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <Checkbox
      checked={selectedCount === totalCount && totalCount > 0}
      indeterminate={indeterminate}
      onCheckedChange={onChange}
      disabled={disabled || totalCount === 0}
      className="h-4 w-4"
    />
  );
}

export function DataTable<T extends Record<string, any>>({
  columns,
  data,
  keyExtractor,
  sortBy,
  sortOrder = "asc",
  onSort,
  selectable = false,
  selectedKeys = new Set(),
  onSelectionChange,
  pagination,
  loading = false,
  emptyMessage = "Nenhum registro encontrado",
  emptyAction,
  caption,
  rowClassName,
  rowAriaLabel,
  onRowClick,
  stickyHeader = true,
  maxHeight,
}: DataTableProps<T>) {
  const [sortState, setSortState] = React.useState<{ key: string; order: "asc" | "desc" } | null>(
    sortBy ? { key: sortBy, order: sortOrder } : null
  );

  const handleSort = (key: string) => {
    const column = columns.find((c) => c.key === key);
    if (!column?.sortable || !onSort) return;
    const newOrder = sortState?.key === key && sortState.order === "asc" ? "desc" : "asc";
    setSortState({ key, order: newOrder });
    onSort(key, newOrder);
  };

  const handleSelectAll = (checked: boolean) => {
    if (!onSelectionChange) return;
    const newKeys = new Set(selectedKeys);
    if (checked) {
      data.forEach((row) => newKeys.add(keyExtractor(row)));
    } else {
      data.forEach((row) => newKeys.delete(keyExtractor(row)));
    }
    onSelectionChange(newKeys);
  };

  const selectedCount = data.filter((row) => selectedKeys.has(keyExtractor(row))).length;
  const indeterminate = selectedCount > 0 && selectedCount < data.length;

  if (loading) {
    return (
      <div className="relative" style={{ maxHeight, overflow: "auto" }}>
        <Table>
          <TableHeader>
            <TableRow>
              {selectable && <TableHead className="w-12"><SelectAllCheckbox selectedCount={0} totalCount={0} indeterminate={false} onChange={() => {}} disabled /></TableHead>}
              {columns.map((col) => (
                <TableHead key={col.key} className={cn(col.align === "right" && "text-right", col.align === "center" && "text-center")} style={{ width: col.width }}>
                  {col.header}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {Array.from({ length: 5 }).map((_, i) => (
              <TableRow key={i}>
                {selectable && <TableCell className="w-12"><Checkbox disabled className="h-4 w-4" /></TableCell>}
                {columns.map((col) => (
                  <TableCell key={col.key} className={cn(col.align === "right" && "text-right", col.align === "center" && "text-center")}>
                    <div className="h-4 bg-muted animate-pulse rounded w-3/4" />
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div style={{ maxHeight, overflow: "auto" }}>
        <EmptyState message={emptyMessage} action={emptyAction} className="" />
      </div>
    );
  }

  return (
    <div className="relative" style={{ maxHeight, overflow: "auto" }}>
      <Table>
        {caption && <TableCaption>{caption}</TableCaption>}
        <TableHeader className={cn(stickyHeader && "sticky top-0 z-10 bg-background/95 backdrop-blur-sm")}>
          <TableRow>
            {selectable && (
              <TableHead className="w-12 p-0">
                <div className="flex h-full items-center justify-center px-2">
                  <SelectAllCheckbox
                    selectedCount={selectedCount}
                    totalCount={data.length}
                    indeterminate={indeterminate}
                    onChange={handleSelectAll}
                  />
                </div>
              </TableHead>
            )}
            {columns.map((col) => (
              <TableHead
                key={col.key}
                className={cn(
                  col.sortable && "cursor-pointer select-none",
                  col.align === "right" && "text-right",
                  col.align === "center" && "text-center",
                  col.sortable && "hover:bg-muted"
                )}
                style={{ width: col.width }}
                onClick={col.sortable ? () => handleSort(col.key) : undefined}
              >
                <div className="flex items-center gap-1">
                  {col.header}
                  <SortIcon column={col} sortBy={sortState?.key} sortOrder={sortState?.order} />
                </div>
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.map((row, index) => {
            const key = keyExtractor(row);
            const isSelected = selectedKeys.has(key);
            return (
              <TableRow
                key={key}
                className={cn(
                  "transition-colors",
                  isSelected && "bg-primary/5",
                  rowClassName?.(row, index)
                )}
                aria-label={rowAriaLabel?.(row)}
                onClick={() => onRowClick?.(row)}
              >
                {selectable && (
                  <TableCell className="w-12 p-0">
                    <div className="flex h-full items-center justify-center px-2">
                      <Checkbox
                        checked={isSelected}
                        onCheckedChange={(checked: boolean) => {
                          if (!onSelectionChange) return;
                          const newKeys = new Set(selectedKeys);
                          checked ? newKeys.add(key) : newKeys.delete(key);
                          onSelectionChange(newKeys);
                        }}
                        className="h-4 w-4"
                      />
                    </div>
                  </TableCell>
                )}
                {columns.map((col) => (
                  <TableCell
                    key={col.key}
                    className={cn(
                      col.align === "right" && "text-right",
                      col.align === "center" && "text-center",
                      col.className
                    )}
                  >
                    {col.render ? col.render(row, index) : (row[col.key] ?? "—")}
                  </TableCell>
                ))}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>

      {pagination && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mt-4 px-2">
          <div className="text-sm text-muted-foreground">
            Mostrando <span className="font-medium">{(pagination.page - 1) * pagination.pageSize + 1}</span> a{" "}
            <span className="font-medium">{Math.min(pagination.page * pagination.pageSize, pagination.total)}</span> de{" "}
            <span className="font-medium">{pagination.total}</span> resultados
          </div>
          <div className="flex items-center gap-2">
            <Select value={String(pagination.pageSize)} onValueChange={(v) => pagination.onPageSizeChange(Number(v))}>
              <SelectTrigger className="w-40">
                <SelectValue placeholder="Por página" />
              </SelectTrigger>
              <SelectContent>
                {(pagination.pageSizeOptions || [10, 25, 50, 100]).map((size) => (
                  <SelectItem key={size} value={String(size)}>
                    {size} por página
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="sm"
              onClick={() => pagination.onPageChange(pagination.page - 1)}
              disabled={pagination.page <= 1}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="text-sm text-muted-foreground w-20 text-center">
              Página {pagination.page} de {Math.ceil(pagination.total / pagination.pageSize)}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => pagination.onPageChange(pagination.page + 1)}
              disabled={pagination.page >= Math.ceil(pagination.total / pagination.pageSize)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

