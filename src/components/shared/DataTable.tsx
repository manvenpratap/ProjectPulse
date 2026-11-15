import { useState, useMemo, useEffect, useRef, Fragment } from 'react';
import type { ReactNode, ReactElement, ChangeEvent, MouseEvent as ReactMouseEvent } from 'react';
import { ChevronRight, LayoutList, Table2, SlidersHorizontal, RotateCcw, Inbox, Filter, Rows2, Rows3 } from 'lucide-react';
import clsx from 'clsx';
import TablePagination, { UsePaginationReturn } from './TablePagination';

export type DensityMode = 'comfortable' | 'compact';

export type ColumnPriority = 'essential' | 'high' | 'medium' | 'low';
export type Breakpoint = 'sm' | 'md' | 'lg' | 'xl' | '2xl';

export interface ColumnDef<T> {
  id: string;
  header: ReactNode;
  headerTitle?: string;
  label?: string;
  width?: string;
  align?: 'left' | 'center' | 'right';
  sortable?: boolean;
  sortKey?: string;
  filter?: ReactNode;
  cell: (item: T, index: number, meta?: { density: DensityMode }) => ReactNode;
  className?: string;
  headerClassName?: string;
  onClick?: (item: T, event: ReactMouseEvent) => void;
  hideable?: boolean;
  defaultHidden?: boolean;
  priority?: ColumnPriority;
  minBreakpoint?: Breakpoint;
}

const extractNodeText = (node: ReactNode): string => {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractNodeText).filter(Boolean).join(' ').trim();
  if (typeof node === 'object' && 'props' in node && (node as ReactElement<{ children?: ReactNode }>).props?.children) {
    return extractNodeText((node as ReactElement<{ children?: ReactNode }>).props.children);
  }
  return '';
};

export const getColumnLabel = <T,>(col: ColumnDef<T>): string => {
  if (col.label && col.label.trim()) return col.label.trim();
  if (typeof col.header === 'string' && col.header.trim()) return col.header.trim();
  const extracted = extractNodeText(col.header);
  if (extracted && extracted.trim()) return extracted.trim();
  return col.id
    .replace(/([A-Z])/g, ' $1')
    .replace(/[_-]/g, ' ')
    .trim()
    .toUpperCase();
};

export interface DataTableProps<T> {
  data: T[];
  columns: ColumnDef<T>[];
  keyField?: keyof T | ((item: T) => string);
  density?: DensityMode;
  showInlineFilters?: boolean;
  enableColumnVisibility?: boolean;
  columnVisibilityStorageKey?: string;

  // Viewport bounds & scroll
  maxHeight?: string;
  minWidth?: string;
  containerClassName?: string;
  tableClassName?: string;

  // Sorting
  sortField?: string;
  sortAsc?: boolean;
  onSort?: (field: string) => void;

  // Row Selection & Checkbox Column
  selectable?: boolean;
  selectedIds?: Set<string>;
  onToggleSelect?: (id: string, event: ChangeEvent<HTMLInputElement> | ReactMouseEvent) => void;
  onToggleSelectAll?: () => void;
  isAllSelected?: boolean;

  // Row Numbering (#)
  showRowNumbers?: boolean;
  startIndex?: number;

  // Tree / Sub-rows Expansion
  expandable?: boolean;
  canExpand?: (item: T) => boolean;
  isExpanded?: (item: T) => boolean;
  onToggleExpand?: (item: T, event: ReactMouseEvent) => void;
  renderSubRows?: (item: T, index: number) => ReactNode;

  // Customization
  onRowClick?: (item: T, event: ReactMouseEvent) => void;
  rowClassName?: (item: T, index: number) => string | undefined | false;
  stickyFirstColumn?: boolean;

  // Loading & Skeletons
  isLoading?: boolean;
  skeletonRowCount?: number;

  // Empty State
  emptyTitle?: string;
  emptyMessage?: ReactNode;
  emptyAction?: ReactNode;

  // Responsive Accessibility & Mobile Card Mode (< md)
  tableLabel?: string;
  mobileCardRenderer?: (
    item: T,
    meta: {
      isSelected: boolean;
      onToggleSelect: (event: ChangeEvent<HTMLInputElement> | ReactMouseEvent) => void;
      index: number;
    }
  ) => ReactNode;

  // Consolidated Toolbar Extensions
  toolbarLeft?: ReactNode;
  toolbarRight?: ReactNode;
  onDensityChange?: (density: DensityMode) => void;
  onToggleInlineFilters?: () => void;

  // Optional Integrated Pagination
  pagination?: UsePaginationReturn<T>;
  itemLabel?: string;
  pageSizeOptions?: number[];
}

export function DataTable<T>({
  data,
  columns,
  keyField,
  density = 'comfortable',
  showInlineFilters = true,
  maxHeight = 'max-h-[calc(100vh-280px)]',
  minWidth = 'min-w-full',
  containerClassName,
  tableClassName,
  sortField,
  sortAsc = true,
  onSort,
  selectable = false,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
  isAllSelected = false,
  showRowNumbers = true,
  startIndex: externalStartIndex,
  expandable,
  canExpand,
  isExpanded,
  onToggleExpand,
  renderSubRows,
  onRowClick,
  rowClassName,
  stickyFirstColumn = false,
  isLoading = false,
  skeletonRowCount = 5,
  emptyTitle,
  emptyMessage,
  emptyAction,
  tableLabel,
  mobileCardRenderer,
  pagination,
  itemLabel,
  pageSizeOptions,
  enableColumnVisibility = true,
  columnVisibilityStorageKey,
  toolbarLeft,
  toolbarRight,
  onDensityChange,
  onToggleInlineFilters
}: DataTableProps<T>): ReactElement {
  const [showMatrixOnMobile, setShowMatrixOnMobile] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState<number>(() => {
    if (typeof window === 'undefined') return 1440;
    const winW = window.innerWidth;
    // Estimate container width accounting for navigation rail/sidebar and padding
    return winW >= 1280 ? winW - 290 : winW >= 1024 ? winW - 88 : winW;
  });

  // Monitor container width reactively so tables auto-adjust columns to eliminate side scroll
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const updateWidth = () => {
      if (containerRef.current) {
        const w = containerRef.current.clientWidth;
        if (w > 0) setContainerWidth(w);
      } else {
        const winW = window.innerWidth;
        setContainerWidth(winW >= 1280 ? winW - 290 : winW >= 1024 ? winW - 88 : winW);
      }
    };

    updateWidth();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
      ro = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const w = entry.contentBoxSize?.[0]?.inlineSize ?? entry.contentRect.width;
          if (w > 0) setContainerWidth(w);
        }
      });
      ro.observe(containerRef.current);
    }

    window.addEventListener('resize', updateWidth);
    window.addEventListener('orientationchange', updateWidth);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', updateWidth);
      window.removeEventListener('orientationchange', updateWidth);
    };
  }, []);

  // Determine if a column should be responsive-hidden by default for the current container width
  const isColResponsiveHidden = (col: ColumnDef<T>, index: number, width: number): boolean => {
    if (col.defaultHidden) return true;
    if (col.hideable === false) return false;

    // Resolve priority
    let priority = col.priority;
    if (!priority) {
      if (col.minBreakpoint === '2xl') priority = 'low';
      else if (col.minBreakpoint === 'xl') priority = 'medium';
      else if (col.minBreakpoint === 'lg') priority = 'high';
      else if (col.minBreakpoint === 'md') priority = 'high';
      else if (col.minBreakpoint === 'sm') priority = 'essential';
    }

    if (!priority) {
      const id = col.id.toLowerCase();
      if (id === 'id' || id === 'name' || id === 'title' || id === 'status' || id === 'actions' || id === 'edit') {
        priority = 'essential';
      } else if (index < 2) {
        priority = 'high';
      } else if (index < 4) {
        priority = 'medium';
      } else {
        priority = 'low';
      }
    }

    // Container width responsive thresholds to maintain zero side scroll by default:
    // < 1000px: only essential columns
    if (width < 1000) {
      return priority !== 'essential';
    }
    // 1000px - 1249px: essential + high (fits comfortably within 1000 - 1249px without side scroll)
    if (width < 1250) {
      return priority === 'medium' || priority === 'low';
    }
    // 1250px - 1549px: essential + high + medium (fits comfortably within 1250 - 1549px without side scroll)
    if (width < 1550) {
      return priority === 'low';
    }
    // >= 1550px: all columns fit comfortably
    return false;
  };

  // Column Visibility State & Persistence
  const storageKey = columnVisibilityStorageKey || (tableLabel ? `pp_cols_v2_${tableLabel.replace(/\s+/g, '_').toLowerCase()}` : undefined);
  const [userCustomized, setUserCustomized] = useState<boolean>(() => {
    if (storageKey && typeof window !== 'undefined') {
      try {
        return localStorage.getItem(storageKey) !== null;
      } catch (e) {
        return false;
      }
    }
    return false;
  });

  const [hiddenColumnIds, setHiddenColumnIds] = useState<Set<string>>(() => {
    if (storageKey && typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(storageKey);
        if (saved) return new Set(JSON.parse(saved));
      } catch (e) {
        // ignore
      }
    }
    return new Set();
  });

  // Effective hidden columns: user explicit choices if customized, else responsive screen-size defaults
  const effectiveHiddenColumnIds = useMemo(() => {
    if (userCustomized) {
      return hiddenColumnIds;
    }
    const set = new Set<string>();
    columns.forEach((col, idx) => {
      if (isColResponsiveHidden(col, idx, containerWidth)) {
        set.add(col.id);
      }
    });
    return set;
  }, [userCustomized, hiddenColumnIds, columns, containerWidth]);

  const [isColMenuOpen, setIsColMenuOpen] = useState(false);
  const colMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isColMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (colMenuRef.current && !colMenuRef.current.contains(e.target as Node)) {
        setIsColMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isColMenuOpen]);

  const toggleColumnVisibility = (colId: string) => {
    setUserCustomized(true);
    setHiddenColumnIds(prev => {
      const base = userCustomized ? prev : effectiveHiddenColumnIds;
      const next = new Set(base);
      if (next.has(colId)) next.delete(colId);
      else next.add(colId);

      if (storageKey && typeof window !== 'undefined') {
        try {
          localStorage.setItem(storageKey, JSON.stringify(Array.from(next)));
        } catch (e) {
          // ignore
        }
      }
      return next;
    });
  };

  const showAllColumns = () => {
    setUserCustomized(true);
    setHiddenColumnIds(new Set());
    if (storageKey && typeof window !== 'undefined') {
      try {
        localStorage.setItem(storageKey, JSON.stringify([]));
      } catch (e) {
        // ignore
      }
    }
  };

  const resetToAuto = () => {
    setUserCustomized(false);
    setHiddenColumnIds(new Set());
    if (storageKey && typeof window !== 'undefined') {
      try {
        localStorage.removeItem(storageKey);
      } catch (e) {
        // ignore
      }
    }
  };

  // Filter columns based on visibility
  const visibleColumns = useMemo(() => {
    if (!enableColumnVisibility) return columns;
    return columns.filter(c => !effectiveHiddenColumnIds.has(c.id));
  }, [columns, effectiveHiddenColumnIds, enableColumnVisibility]);

  // Determine if expand slot should be shown
  const hasExpand = expandable ?? (Boolean(canExpand) || Boolean(renderSubRows));
  const hasInlineFilters = showInlineFilters && visibleColumns.some(c => c.filter !== undefined && c.filter !== null);
  
  // Calculate row number offset (derive from pagination if available)
  const baseStartIndex = pagination ? pagination.startIndex : (externalStartIndex ?? 0);

  // Compute items to display (paginatedItems if pagination provided, else data)
  const itemsToRender = pagination ? pagination.paginatedItems : data;

  // Calculate total columns for empty state colSpan
  const totalCols = (selectable ? 1 : 0) + (showRowNumbers ? 1 : 0) + (hasExpand ? 1 : 0) + visibleColumns.length;

  const isCompact = density === 'compact';
  const padY = isCompact ? 'py-1' : 'py-2.5 sm:py-3';
  const headPadY = isCompact ? 'py-1.5' : 'py-2.5';

  const getKey = (item: T, index: number): string => {
    if (typeof keyField === 'function') {
      return keyField(item);
    }
    if (keyField && item && (item as any)[keyField] !== undefined) {
      return String((item as any)[keyField]);
    }
    if (item && typeof item === 'object') {
      if ('id' in item && (item as any).id !== undefined) return String((item as any).id);
      if ('key' in item && (item as any).key !== undefined) return String((item as any).key);
      if ('code' in item && (item as any).code !== undefined) return String((item as any).code);
    }
    return String(index);
  };

  // Calculate sticky left offsets for frozen primary column
  let selOffset = 0;
  if (selectable) selOffset += 40; // w-10 = 40px
  let numOffset = selOffset;
  if (showRowNumbers) numOffset += 44; // w-11 = 44px
  let expOffset = numOffset;
  if (hasExpand) expOffset += 32; // w-8 = 32px
  const col0Offset = expOffset;

  return (
    <div 
      ref={containerRef}
      className={clsx(
        "rounded-2xl border border-[var(--color-divider)] bg-[var(--color-surface)] shadow-xs overflow-hidden",
        isCompact ? "density-compact" : "density-comfortable",
        containerClassName
      )}
      data-density={density}
    >
      {/* Table Utility Bar (Consolidated Toolbar: Scope filters, selection, view switchers, density, filter toggle, column visibility) */}
      {(mobileCardRenderer || enableColumnVisibility || toolbarLeft || toolbarRight || onDensityChange || onToggleInlineFilters) && (
        <div className="px-3 py-1.5 sm:py-2 border-b border-[var(--color-divider)] bg-[var(--color-surface-2)]/60 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 flex-wrap min-w-0">
            {selectable && (
              <label className="inline-flex items-center gap-1.5 cursor-pointer min-h-[28px] text-[var(--color-text-muted)] font-semibold">
                <input
                  type="checkbox"
                  checked={isAllSelected}
                  onChange={onToggleSelectAll}
                  aria-label="Select all rows"
                  className="rounded border-[var(--color-divider)] text-[var(--color-primary-hex)] cursor-pointer"
                />
                <span className="hidden sm:inline">Select all</span>
              </label>
            )}
            <span className="font-mono text-[11px] text-[var(--color-text-faint)] whitespace-nowrap">
              {tableLabel ? <span className="font-semibold text-[var(--color-text-muted)] mr-1.5">{tableLabel} •</span> : null}
              {itemsToRender.length} {itemLabel || 'records'}
            </span>

            {toolbarLeft && (
              <div className="flex items-center gap-1.5 flex-wrap sm:ml-2 sm:pl-2 sm:border-l sm:border-[var(--color-divider)]/70">
                {toolbarLeft}
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 ml-auto shrink-0 flex-wrap">
            {toolbarRight && (
              <div className="flex items-center gap-1">
                {toolbarRight}
              </div>
            )}

            {/* Toggle Inline Filters */}
            {onToggleInlineFilters && (
              <button
                type="button"
                onClick={onToggleInlineFilters}
                className={clsx(
                  "px-2 py-1 min-h-[28px] rounded-lg text-[11px] font-bold flex items-center gap-1.5 border transition-all cursor-pointer",
                  showInlineFilters
                    ? "bg-[var(--color-primary-highlight-hex)] text-[var(--color-primary-hex)] border-[var(--color-primary-hex)]/40 shadow-2xs"
                    : "bg-[var(--color-surface)] text-[var(--color-text-muted)] border-[var(--color-divider)] hover:text-[var(--color-text)]"
                )}
                title={showInlineFilters ? "Hide column filters" : "Show column filters"}
                aria-label="Toggle column header filter row"
                aria-pressed={showInlineFilters}
              >
                <Filter size={12} />
                <span className="hidden lg:inline">{showInlineFilters ? 'Filters' : 'Filters'}</span>
              </button>
            )}

            {/* Table Density Switcher (Compact vs Comfortable) */}
            {onDensityChange && (
              <div className="inline-flex items-center p-0.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-divider)]">
                <button
                  type="button"
                  onClick={() => onDensityChange('compact')}
                  className={clsx(
                    "p-1 min-h-[26px] min-w-[26px] rounded-md text-[11px] font-semibold transition-all cursor-pointer flex items-center justify-center",
                    isCompact ? "bg-[var(--color-primary-highlight-hex)] text-[var(--color-primary-hex)] shadow-2xs font-bold" : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
                  )}
                  title="Compact density"
                  aria-label="Compact density"
                >
                  <Rows2 size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => onDensityChange('comfortable')}
                  className={clsx(
                    "p-1 min-h-[26px] min-w-[26px] rounded-md text-[11px] font-semibold transition-all cursor-pointer flex items-center justify-center",
                    !isCompact ? "bg-[var(--color-primary-highlight-hex)] text-[var(--color-primary-hex)] shadow-2xs font-bold" : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
                  )}
                  title="Comfortable density"
                  aria-label="Comfortable density"
                >
                  <Rows3 size={13} />
                </button>
              </div>
            )}

            {/* Column Visibility Popover Trigger */}
            {enableColumnVisibility && (
              <div className="relative" ref={colMenuRef}>
                <button
                  type="button"
                  onClick={() => setIsColMenuOpen(!isColMenuOpen)}
                  className={clsx(
                    "px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 border transition-all cursor-pointer",
                    isColMenuOpen
                      ? "bg-[var(--color-primary-highlight-hex)] text-[var(--color-primary-hex)] border-[var(--color-primary-hex)]/40 shadow-xs"
                      : "bg-[var(--color-surface)] text-[var(--color-text-muted)] border-[var(--color-divider)] hover:text-[var(--color-text)]"
                  )}
                  title="Toggle visible columns"
                  aria-expanded={isColMenuOpen}
                >
                  <SlidersHorizontal size={12} />
                  <span>Columns</span>
                  <span className="px-1 py-0.2 rounded-full text-[9px] font-mono bg-[var(--color-surface-2)] text-[var(--color-text-faint)]">
                    {visibleColumns.length}/{columns.length}
                  </span>
                </button>

                {/* Popover Dropdown */}
                {isColMenuOpen && (
                  <div className="absolute right-0 top-full mt-1.5 z-40 w-72 min-w-[270px] p-2 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-divider)] shadow-xl space-y-1.5 text-xs animate-in fade-in zoom-in-95 duration-100">
                    <div className="px-2 py-1 flex items-center justify-between border-b border-[var(--color-divider)] text-[11px] font-bold text-[var(--color-text-muted)]">
                      <span>Column Visibility</span>
                      <div className="flex items-center gap-2">
                        {userCustomized && (
                          <button
                            type="button"
                            onClick={resetToAuto}
                            className="text-[10px] text-[var(--color-text-muted)] hover:text-[var(--color-primary-hex)] hover:underline flex items-center gap-1 cursor-pointer font-semibold"
                            title="Reset to automatic screen-size defaults"
                          >
                            <RotateCcw size={10} />
                            <span>Auto</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={showAllColumns}
                          className="text-[10px] text-[var(--color-primary-hex)] hover:underline flex items-center gap-1 cursor-pointer font-semibold"
                        >
                          <span>Show All</span>
                        </button>
                      </div>
                    </div>

                    <div className="max-h-60 overflow-y-auto custom-scroll space-y-0.5 p-0.5">
                      {columns.map(col => {
                        const isVisible = !effectiveHiddenColumnIds.has(col.id);
                        const isLocked = col.hideable === false;
                        const label = getColumnLabel(col);
                        const tooltip = col.headerTitle || label;

                        return (
                          <label
                            key={col.id}
                            title={tooltip}
                            className={clsx(
                              "flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors select-none group",
                              isLocked ? "opacity-60 cursor-not-allowed" : "hover:bg-[var(--color-surface-2)] cursor-pointer"
                            )}
                          >
                            <span className="truncate pr-2 font-medium text-[var(--color-text)] group-hover:text-[var(--color-primary-hex)] transition-colors">
                              {label}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {isLocked && (
                                <span className="text-[9px] uppercase tracking-wider text-[var(--color-text-faint)] font-mono">locked</span>
                              )}
                              <input
                                type="checkbox"
                                checked={isVisible}
                                disabled={isLocked}
                                onChange={() => toggleColumnVisibility(col.id)}
                                className="rounded border-[var(--color-divider)] text-[var(--color-primary-hex)] cursor-pointer focus:ring-0"
                              />
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Mobile Cards vs Matrix Presentation Switcher */}
            {mobileCardRenderer && (
              <div className="md:hidden inline-flex items-center p-0.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-divider)]">
                <button
                  type="button"
                  onClick={() => setShowMatrixOnMobile(false)}
                  className={clsx(
                    "px-2 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer",
                    !showMatrixOnMobile ? "bg-[var(--color-primary-highlight-hex)] text-[var(--color-primary-hex)]" : "text-[var(--color-text-muted)]"
                  )}
                >
                  <LayoutList size={12} aria-hidden="true" />
                  <span>Cards</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowMatrixOnMobile(true)}
                  className={clsx(
                    "px-2 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer",
                    showMatrixOnMobile ? "bg-[var(--color-primary-highlight-hex)] text-[var(--color-primary-hex)]" : "text-[var(--color-text-muted)]"
                  )}
                >
                  <Table2 size={12} aria-hidden="true" />
                  <span>Matrix</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mobile Native Touch Cards (< md) */}
      {mobileCardRenderer && !showMatrixOnMobile && (
        <div className="md:hidden divide-y divide-[var(--color-divider)]/60">
          {isLoading ? (
            Array.from({ length: Math.min(skeletonRowCount, 4) }).map((_, idx) => (
              <div key={`mobile-skeleton-${idx}`} className="p-4 space-y-3 animate-pulse">
                <div className="flex items-center justify-between">
                  <div className="h-4 w-24 bg-[var(--color-surface-2)] rounded" />
                  <div className="h-4 w-16 bg-[var(--color-surface-2)] rounded-full" />
                </div>
                <div className="h-4 w-3/4 bg-[var(--color-surface-2)] rounded" />
                <div className="flex items-center justify-between pt-2 border-t border-[var(--color-divider)]/40">
                  <div className="h-3 w-20 bg-[var(--color-surface-2)] rounded" />
                  <div className="h-3 w-14 bg-[var(--color-surface-2)] rounded" />
                </div>
              </div>
            ))
          ) : (
            itemsToRender.map((item, idx) => {
              const id = getKey(item, idx);
              const isSelected = selectedIds ? selectedIds.has(id) : false;
              return (
                <Fragment key={id}>
                  {mobileCardRenderer(item, {
                    isSelected,
                    onToggleSelect: (e) => onToggleSelect && onToggleSelect(id, e),
                    index: idx,
                  })}
                </Fragment>
              );
            })
          )}
          {!isLoading && itemsToRender.length === 0 && (
            <div className="py-12 px-4 text-center">
              <div className="flex flex-col items-center justify-center max-w-xs mx-auto space-y-2.5">
                <div className="w-10 h-10 rounded-xl bg-[var(--color-surface-2)] border border-[var(--color-divider)] flex items-center justify-center text-[var(--color-text-muted)]">
                  <Inbox size={20} className="opacity-80" />
                </div>
                <div className="text-xs font-bold text-[var(--color-text)]">
                  {emptyTitle || "No records to display"}
                </div>
                <div className="text-[11px] text-[var(--color-text-muted)] leading-relaxed">
                  {emptyMessage || "No data matches your active filter criteria."}
                </div>
                {emptyAction && <div className="pt-1">{emptyAction}</div>}
              </div>
            </div>
          )}
        </div>
      )}

      <div
        role="region"
        aria-label={tableLabel || 'Data table'}
        tabIndex={0}
        className={clsx(
          "overflow-auto custom-scroll relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary-hex)]",
          maxHeight,
          mobileCardRenderer && !showMatrixOnMobile && "hidden md:block"
        )}
      >
        <table 
          data-density={density}
          className={clsx(
            "w-full text-left border-collapse", 
            isCompact ? "density-compact" : "density-comfortable", 
            minWidth, 
            tableClassName
          )}
        >
          <thead className="sticky top-0 z-10 bg-[var(--color-surface)]/90 backdrop-blur-md shadow-[0_1px_0_0_var(--color-divider)]">
            {/* Primary Column Header Row */}
            <tr className={clsx("bg-transparent border-b border-[var(--color-divider)] text-[10px] font-extrabold uppercase tracking-wider text-[var(--color-text-muted)] select-none", headPadY)}>
              {/* Checkbox Header */}
              {selectable && (
                <th 
                  style={{ width: 40, minWidth: 40, maxWidth: 40, ...(stickyFirstColumn ? { position: 'sticky', left: 0, zIndex: 30 } : {}) }}
                  className={clsx("px-2.5 w-10 text-center", headPadY, stickyFirstColumn && "bg-[var(--color-surface)]")}
                >
                  <input
                    type="checkbox"
                    checked={isAllSelected}
                    onChange={onToggleSelectAll}
                    aria-label="Select all rows"
                    className="rounded border-[var(--color-divider)] text-[var(--color-primary-hex)] cursor-pointer"
                  />
                </th>
              )}

              {/* Row Number Header (#) */}
              {showRowNumbers && (
                <th 
                  style={{ width: 44, minWidth: 44, maxWidth: 44, ...(stickyFirstColumn ? { position: 'sticky', left: selOffset, zIndex: 30 } : {}) }}
                  className={clsx("px-2 w-11 text-center td-rn font-mono text-[10px] tabular-nums", headPadY, stickyFirstColumn && "bg-[var(--color-surface)]")} 
                  title="Sequential row index"
                >
                  #
                </th>
              )}

              {/* Expand Toggle Header */}
              {hasExpand && (
                <th 
                  style={{ width: 32, minWidth: 32, maxWidth: 32, ...(stickyFirstColumn ? { position: 'sticky', left: numOffset, zIndex: 30 } : {}) }}
                  className={clsx("px-1 w-8 text-center", headPadY, stickyFirstColumn && "bg-[var(--color-surface)]")} 
                  title="Expand or collapse rows" 
                />
              )}

              {/* Data Columns */}
              {visibleColumns.map((col, cIdx) => {
                const isSorted = sortField && sortField === (col.sortKey || col.id);
                const isFrozenCol = stickyFirstColumn && cIdx === 0;
                const alignClass = 
                  col.align === 'center' ? 'px-2 text-center' :
                  col.align === 'right' ? 'px-3 text-right tabular-nums' :
                  'px-3 text-left';

                const justifyClass =
                  col.align === 'center' ? 'justify-center' :
                  col.align === 'right' ? 'justify-end' :
                  'justify-between';

                return (
                  <th
                    key={col.id}
                    onClick={col.sortable && onSort ? () => onSort(col.sortKey || col.id) : undefined}
                    style={isFrozenCol ? { position: 'sticky', left: col0Offset, zIndex: 30 } : undefined}
                    className={clsx(
                      headPadY,
                      "whitespace-nowrap transition-colors select-none",
                      alignClass,
                      col.width,
                      col.sortable && onSort && "cursor-pointer hover:bg-[var(--color-surface-2)]",
                      isFrozenCol && "bg-[var(--color-surface)] border-r border-[var(--color-divider)] shadow-[3px_0_8px_-3px_rgba(0,0,0,0.12)]",
                      col.headerClassName
                    )}
                    title={col.headerTitle}
                  >
                    <div className={clsx("flex items-center gap-1", justifyClass)}>
                      <span>{col.header}</span>
                      {col.sortable && onSort && (
                        <span className={clsx("text-[9px]", isSorted ? "text-[var(--color-primary-hex)] font-bold" : "opacity-35")}>
                          {isSorted ? (sortAsc ? '↑' : '↓') : '↕'}
                        </span>
                      )}
                    </div>
                  </th>
                );
              })}
            </tr>

            {/* Inline Filter Row (Sticky along with header) */}
            {hasInlineFilters && (
              <tr className="bg-[var(--color-surface-2)] border-b border-[var(--color-divider)] text-xs shadow-xs">
                {selectable && (
                  <th 
                    style={{ width: 40, minWidth: 40, maxWidth: 40, ...(stickyFirstColumn ? { position: 'sticky', left: 0, zIndex: 25 } : {}) }}
                    className={clsx("p-1 w-10", stickyFirstColumn && "bg-[var(--color-surface-2)]")} 
                  />
                )}
                {showRowNumbers && (
                  <th 
                    style={{ width: 44, minWidth: 44, maxWidth: 44, ...(stickyFirstColumn ? { position: 'sticky', left: selOffset, zIndex: 25 } : {}) }}
                    className={clsx("p-1 w-11", stickyFirstColumn && "bg-[var(--color-surface-2)]")} 
                  />
                )}
                {hasExpand && (
                  <th 
                    style={{ width: 32, minWidth: 32, maxWidth: 32, ...(stickyFirstColumn ? { position: 'sticky', left: numOffset, zIndex: 25 } : {}) }}
                    className={clsx("p-1 w-8", stickyFirstColumn && "bg-[var(--color-surface-2)]")} 
                  />
                )}
                {visibleColumns.map((col, cIdx) => {
                  const isFrozenCol = stickyFirstColumn && cIdx === 0;
                  const alignClass = 
                    col.align === 'center' ? 'text-center' :
                    col.align === 'right' ? 'text-right' :
                    'text-left';

                  return (
                    <th 
                      key={`filter-${col.id}`} 
                      style={isFrozenCol ? { position: 'sticky', left: col0Offset, zIndex: 25 } : undefined}
                      className={clsx(
                        "p-1", 
                        alignClass, 
                        isFrozenCol && "bg-[var(--color-surface-2)] border-r border-[var(--color-divider)] shadow-[3px_0_8px_-3px_rgba(0,0,0,0.12)]",
                        col.headerClassName
                      )}
                    >
                      {col.filter ?? null}
                    </th>
                  );
                })}
              </tr>
            )}
          </thead>

          {/* Table Body */}
          <tbody className="divide-y divide-[var(--color-divider)]/40">
            {isLoading ? (
              Array.from({ length: skeletonRowCount }).map((_, rIdx) => (
                <tr
                  key={`skeleton-row-${rIdx}`}
                  data-density={density}
                  className={clsx(
                    "border-b border-[var(--color-divider)]/40 animate-pulse",
                    isCompact ? "h-9" : "h-13"
                  )}
                >
                  {selectable && (
                    <td 
                      style={{ width: 40, minWidth: 40, maxWidth: 40, ...(stickyFirstColumn ? { position: 'sticky', left: 0, zIndex: 10 } : {}) }}
                      className={clsx("px-2.5 w-10 text-center", padY, stickyFirstColumn && "bg-[var(--color-surface)]")}
                    >
                      <div className="w-4 h-4 mx-auto rounded bg-[var(--color-surface-2)]" />
                    </td>
                  )}
                  {showRowNumbers && (
                    <td 
                      style={{ width: 44, minWidth: 44, maxWidth: 44, ...(stickyFirstColumn ? { position: 'sticky', left: selOffset, zIndex: 10 } : {}) }}
                      className={clsx("px-2 w-11 text-center", padY, stickyFirstColumn && "bg-[var(--color-surface)]")}
                    >
                      <div className="w-5 h-3 mx-auto rounded bg-[var(--color-surface-2)]" />
                    </td>
                  )}
                  {hasExpand && (
                    <td 
                      style={{ width: 32, minWidth: 32, maxWidth: 32, ...(stickyFirstColumn ? { position: 'sticky', left: numOffset, zIndex: 10 } : {}) }}
                      className={clsx("px-1 w-8 text-center", padY, stickyFirstColumn && "bg-[var(--color-surface)]")}
                    >
                      <div className="w-3.5 h-3.5 mx-auto rounded bg-[var(--color-surface-2)]" />
                    </td>
                  )}
                  {visibleColumns.map((col, cIdx) => {
                    const isFrozenCol = stickyFirstColumn && cIdx === 0;
                    return (
                      <td 
                        key={`skeleton-col-${col.id}-${cIdx}`} 
                        style={isFrozenCol ? { position: 'sticky', left: col0Offset, zIndex: 10 } : undefined}
                        className={clsx(
                          padY, 
                          "px-3",
                          isFrozenCol && "bg-[var(--color-surface)] border-r border-[var(--color-divider)] shadow-[3px_0_8px_-3px_rgba(0,0,0,0.12)]"
                        )}
                      >
                        <div
                          className={clsx(
                            "h-3.5 rounded-md bg-[var(--color-surface-2)]",
                            cIdx === 0 ? "w-2/3" : cIdx % 2 === 0 ? "w-3/4" : "w-1/2",
                            col.align === 'right' && "ml-auto",
                            col.align === 'center' && "mx-auto"
                          )}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))
            ) : (
              itemsToRender.map((item, idx) => {
                const id = getKey(item, idx);
                const isSelected = selectedIds ? selectedIds.has(id) : false;
                const canItemExpand = canExpand ? canExpand(item) : false;
                const isItemExpanded = isExpanded ? isExpanded(item) : false;
                const customRowClass = rowClassName ? rowClassName(item, idx) : '';

                return (
                  <Fragment key={id}>
                    <tr
                      data-density={density}
                      onClick={onRowClick ? (e) => onRowClick(item, e) : undefined}
                      className={clsx(
                        "group hover:bg-[var(--color-surface-2)]/70 transition-colors duration-75 relative",
                        onRowClick && "cursor-pointer",
                        isSelected && "bg-[var(--color-primary-highlight-hex)]/35",
                        customRowClass
                      )}
                    >
                      {/* Checkbox Cell */}
                      {selectable && (
                        <td 
                          style={{ width: 40, minWidth: 40, maxWidth: 40, ...(stickyFirstColumn ? { position: 'sticky', left: 0, zIndex: 10 } : {}) }}
                          className={clsx(
                            "px-2.5 w-10 text-center", 
                            padY,
                            stickyFirstColumn && "bg-[var(--color-surface)] group-hover:bg-[var(--color-surface-2)]",
                            isSelected && stickyFirstColumn && "bg-[var(--color-primary-highlight-hex)]/40"
                          )} 
                          onClick={e => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={(e) => onToggleSelect && onToggleSelect(id, e)}
                            aria-label={`Select row ${id}`}
                            className="rounded border-[var(--color-divider)] text-[var(--color-primary-hex)] cursor-pointer"
                          />
                        </td>
                      )}

                      {/* Row Number Cell */}
                      {showRowNumbers && (
                        <td 
                          style={{ width: 44, minWidth: 44, maxWidth: 44, ...(stickyFirstColumn ? { position: 'sticky', left: selOffset, zIndex: 10 } : {}) }}
                          className={clsx(
                            "px-2 w-11 text-center td-rn font-mono text-[10px] tabular-nums text-[var(--color-text-faint)]", 
                            padY,
                            stickyFirstColumn && "bg-[var(--color-surface)] group-hover:bg-[var(--color-surface-2)]",
                            isSelected && stickyFirstColumn && "bg-[var(--color-primary-highlight-hex)]/40"
                          )}
                        >
                          {baseStartIndex + idx + 1}
                        </td>
                      )}

                      {/* Expand Button Cell */}
                      {hasExpand && (
                        <td 
                          style={{ width: 32, minWidth: 32, maxWidth: 32, ...(stickyFirstColumn ? { position: 'sticky', left: numOffset, zIndex: 10 } : {}) }}
                          className={clsx(
                            "px-1 w-8 text-center", 
                            padY,
                            stickyFirstColumn && "bg-[var(--color-surface)] group-hover:bg-[var(--color-surface-2)]",
                            isSelected && stickyFirstColumn && "bg-[var(--color-primary-highlight-hex)]/40"
                          )} 
                          onClick={e => e.stopPropagation()}
                        >
                          {canItemExpand ? (
                            <button
                              onClick={(e) => onToggleExpand && onToggleExpand(item, e)}
                              title={`${isItemExpanded ? 'Collapse' : 'Expand'} details`}
                              className="w-5 h-5 inline-flex items-center justify-center rounded-md hover:bg-[var(--color-surface-2)] text-[var(--color-text-muted)] cursor-pointer transition-transform"
                            >
                              <ChevronRight
                                size={13}
                                className={clsx("transition-transform duration-150", isItemExpanded && "rotate-90 text-[var(--color-primary-hex)]")}
                              />
                            </button>
                          ) : null}
                        </td>
                      )}

                      {/* Data Cells */}
                      {visibleColumns.map((col, cIdx) => {
                        const isFrozenCol = stickyFirstColumn && cIdx === 0;
                        const alignClass = 
                          col.align === 'center' ? 'px-2 text-center' :
                          col.align === 'right' ? 'px-3 text-right tabular-nums' :
                          'px-3 text-left';

                        return (
                          <td
                            key={col.id}
                            style={isFrozenCol ? { position: 'sticky', left: col0Offset, zIndex: 10 } : undefined}
                            className={clsx(
                              padY, 
                              alignClass, 
                              col.width,
                              col.className,
                              isFrozenCol && "bg-[var(--color-surface)] group-hover:bg-[var(--color-surface-2)] border-r border-[var(--color-divider)] shadow-[3px_0_8px_-3px_rgba(0,0,0,0.12)]",
                              isSelected && isFrozenCol && "bg-[var(--color-primary-highlight-hex)]/40"
                            )}
                            onClick={col.onClick ? (e) => { e.stopPropagation(); col.onClick!(item, e); } : undefined}
                          >
                            {col.cell(item, idx, { density })}
                          </td>
                        );
                      })}
                    </tr>

                    {/* Sub-rows / Child Hierarchy (e.g. subtasks) */}
                    {isItemExpanded && renderSubRows && renderSubRows(item, idx)}
                  </Fragment>
                );
              })
            )}

            {/* Enhanced Zero-State */}
            {!isLoading && itemsToRender.length === 0 && (
              <tr>
                <td colSpan={totalCols} className="py-16 px-4 text-center">
                  <div className="flex flex-col items-center justify-center max-w-sm mx-auto space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-[var(--color-surface-2)] border border-[var(--color-divider)] flex items-center justify-center text-[var(--color-text-muted)] shadow-xs">
                      <Inbox size={22} className="opacity-80" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-[var(--color-text)]">
                        {emptyTitle || "No records to display"}
                      </h4>
                      <p className="text-xs text-[var(--color-text-muted)] mt-1 leading-relaxed">
                        {emptyMessage || "No data matches your active filter criteria. Try adjusting or resetting filters."}
                      </p>
                    </div>
                    {emptyAction && (
                      <div className="pt-1">
                        {emptyAction}
                      </div>
                    )}
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Optional Integrated Table Pagination */}
      {pagination && (
        <TablePagination
          currentPage={pagination.currentPage}
          totalPages={pagination.totalPages}
          totalItems={pagination.totalItems}
          pageSize={pagination.pageSize}
          onPageChange={pagination.setCurrentPage}
          onPageSizeChange={pagination.setPageSize}
          pageSizeOptions={pageSizeOptions}
          itemLabel={itemLabel}
        />
      )}
    </div>
  );
}

export default DataTable;

