import { CSSProperties, FC, memo, MouseEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import _ from 'lodash';
import { useDrag, useDrop } from 'react-dnd';
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, GripVertical } from 'lucide-react';
import { DND_ITEM_TYPE, HeaderCell, Pill, ProcessedData, SortConfig, TableRow, WidgetState } from '../../utils/types';
import { formatValue } from '../../utils/dataProcessing/formatting';
import { formatPeriod } from '../../utils/dataProcessing/periods';
import { PATH_SEPARATOR } from '../../utils/dataProcessing/widgetProcessor';
import { createHighlighter, opacityOf, TONES } from '../../utils/tableRules';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow as UITableRow } from '../ui/Table';
import { cn } from '../ui/utils';

/** More rows are added while scrolling, so a table of 50,000 rows opens as fast as one of 50. */
const ROWS_PER_STEP = 200;
const MAX_COLUMNS = 150;

const HEADER_THEMES: Record<string, string> = {
    default: 'bg-card font-semibold border-b-2 border-border',
    minimal: 'bg-card font-semibold border-b border-border',
    modern: 'bg-background font-semibold border-b border-primary',
    condensed: 'bg-card font-semibold border-b border-border text-xs',
    'bold-header': 'bg-secondary text-secondary-foreground font-bold uppercase tracking-wider text-xs border-b-2 border-border',
};

const DraggableHeader: FC<{
    header: HeaderCell;
    isDimension: boolean;
    sortState?: SortConfig;
    onSort: () => void;
    onMove: (dragKey: string, dropKey: string) => void;
    onContextMenu: (e: MouseEvent) => void;
    stickyLeft?: number;
    showGrid: boolean;
    themeClasses: string;
    style?: CSSProperties;
}> = ({ header, isDimension, sortState, onSort, onMove, onContextMenu, stickyLeft, showGrid, themeClasses, style }) => {
    const ref = useRef<HTMLTableCellElement>(null);
    const [{ isDragging }, drag] = useDrag({
        type: DND_ITEM_TYPE.TABLE_COLUMN,
        item: { key: header.key },
        collect: monitor => ({ isDragging: monitor.isDragging() }),
    });
    const [{ isOver }, drop] = useDrop({
        accept: DND_ITEM_TYPE.TABLE_COLUMN,
        drop: (item: { key: string }) => onMove(item.key, header.key),
        collect: monitor => ({ isOver: monitor.isOver() }),
    });
    drag(drop(ref));

    const isSortable = !header.isMeasureGroup && header.key;
    return (
        <TableHead
            ref={ref}
            colSpan={header.colSpan}
            rowSpan={header.rowSpan}
            onContextMenu={onContextMenu}
            aria-sort={sortState ? (sortState.order === 'asc' ? 'ascending' : 'descending') : undefined}
            style={{
                position: stickyLeft !== undefined ? 'sticky' : undefined,
                left: stickyLeft,
                zIndex: stickyLeft !== undefined ? 35 : undefined,
                opacity: isDragging ? 0.5 : 1,
                ...style,
            }}
            className={cn(
                'p-0 text-left group/header cursor-grab active:cursor-grabbing',
                themeClasses,
                header.isMeasureGroup && 'border-b-0',
                showGrid && 'border-r last:border-r-0',
                isOver && 'bg-accent',
            )}
        >
            <div
                className={cn(
                    'flex items-center px-4 py-2 h-full gap-2',
                    isSortable && 'hover:bg-accent',
                    isDimension ? 'justify-start' : header.isMeasureGroup ? 'justify-center' : 'justify-end',
                    header.isMeasureGroup && 'border-b-2 border-border',
                )}
                onClick={() => isSortable && onSort()}
            >
                <GripVertical size={16} className="text-muted-foreground opacity-0 group-hover/header:opacity-100 transition-opacity flex-shrink-0 -ml-2" />
                <span>{header.label}</span>
                {sortState && (sortState.order === 'asc' ? <ArrowUp size={14} className="text-primary" /> : <ArrowDown size={14} className="text-primary" />)}
            </div>
        </TableHead>
    );
};

/** Finds the header above every column, so that moved columns keep the right group header. */
const indexHeaders = (headerRows: HeaderCell[][]) => {
    const byKey = new Map<string, HeaderCell>();
    const parentOf = new Map<string, string>();
    const grid: HeaderCell[][] = headerRows.map(() => []);
    headerRows.forEach((row, r) => {
        let c = 0;
        for (const header of row) {
            byKey.set(header.key, header);
            while (grid[r][c]) c++;
            for (let i = 0; i < header.rowSpan && r + i < grid.length; i++) {
                for (let j = 0; j < header.colSpan; j++) grid[r + i][c + j] = header;
            }
        }
    });
    for (let r = 1; r < grid.length; r++) {
        grid[r].forEach((header, c) => {
            const parent = grid[r - 1][c];
            if (parent && parent.key !== header.key) parentOf.set(header.key, parent.key);
        });
    }
    return { byKey, parentOf };
};

interface WidgetTableProps {
    widget: WidgetState;
    data: Extract<ProcessedData, { type: 'table' }>;
    /** The filter set by a click on a row of this table. */
    selected: Pill | null;
    collapsedRows: string[];
    onSort: (sort: SortConfig) => void;
    onColumnOrder: (order: string[]) => void;
    onToggleRow: (path: string) => void;
    onRowClick: (row: TableRow) => void;
    onHeaderContextMenu: (e: MouseEvent) => void;
}

export const WidgetTable: FC<WidgetTableProps> = memo(({ widget, data, selected, collapsedRows, onSort, onColumnOrder, onToggleRow, onRowClick, onHeaderContextMenu }) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const [stickyLefts, setStickyLefts] = useState<number[]>([]);
    const [visibleRows, setVisibleRows] = useState(ROWS_PER_STEP);

    const rowPills = widget.shelves.rows || [];
    const stickyCount = rowPills.length;
    const settings = { theme: 'modern', striped: true, showGrid: false, ...widget.tableSettings };
    const { showGrid } = settings;

    // A saved order can miss new columns, and hold ones that are gone
    const columnOrder = useMemo(() => {
        const saved = widget.columnOrder || [];
        const existing = new Set(data.columnOrder);
        return [...saved.filter(key => existing.has(key)), ..._.difference(data.columnOrder, saved)];
    }, [widget.columnOrder, data]);
    const shownColumns = columnOrder.slice(0, MAX_COLUMNS);

    const { byKey, parentOf } = useMemo(() => indexHeaders(data.headerRows), [data]);

    const { bodyRows, totals } = useMemo(() => {
        const collapsed = new Set(collapsedRows);
        const isHidden = (path: string) => {
            for (let end = path.indexOf(PATH_SEPARATOR); end >= 0; end = path.indexOf(PATH_SEPARATOR, end + 1)) {
                if (collapsed.has(path.slice(0, end))) return true;
            }
            return false;
        };
        const [total, body] = _.partition(data.rows, row => row.type === 'grandtotal');
        return { totals: total, bodyRows: collapsed.size === 0 ? body : body.filter(row => !row.path || !isHidden(row.path)) };
    }, [data, collapsedRows]);

    useEffect(() => {
        setVisibleRows(ROWS_PER_STEP);
        containerRef.current?.scrollTo({ top: 0 });
    }, [data]);

    const handleScroll = () => {
        const { scrollTop, clientHeight, scrollHeight } = containerRef.current!;
        if (visibleRows < bodyRows.length && scrollTop + clientHeight * 3 > scrollHeight) setVisibleRows(count => count + ROWS_PER_STEP);
    };

    // The fixed columns need to know the width of the ones before them
    useLayoutEffect(() => {
        const container = containerRef.current;
        if (!container || stickyCount === 0) return;
        const measure = () => {
            const cells = Array.from(container.querySelector('tbody tr')?.children || []).slice(0, stickyCount) as HTMLElement[];
            let left = 0;
            const lefts = cells.map(cell => {
                const current = left;
                left += cell.offsetWidth;
                return current;
            });
            setStickyLefts(previous => (_.isEqual(previous, lefts) ? previous : lefts));
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(container.querySelector('table')!);
        return () => observer.disconnect();
    }, [stickyCount, data, columnOrder]);

    const pillsByName = useMemo(() => {
        const pills = [...(widget.shelves.values || []), ...(widget.shelves.values2 || [])];
        return new Map<string, Pill>(pills.flatMap(pill => [[pill.id, pill], [pill.name, pill]]));
    }, [widget.shelves]);
    const pillOf = (key: string) => pillsByName.get(key) ?? pillsByName.get(key.slice(0, key.indexOf('|')));

    // Every number in a measure gets the same decimals, so that digits line up
    const formats = useMemo(() => {
        const decimals = new Map<Pill, number>();
        for (const row of data.rows) {
            for (const key in row.values) {
                const value = row.values[key];
                const pill = pillsByName.get(key) ?? pillsByName.get(key.slice(0, key.indexOf('|')));
                if (!pill || typeof value !== 'number' || !isFinite(value) || decimals.get(pill) === 2) continue;
                const needed = Math.round(value * 100) % 100 === 0 ? 0 : Math.round(value * 100) % 10 === 0 ? 1 : 2;
                decimals.set(pill, Math.max(needed, decimals.get(pill) ?? 0));
            }
        }
        return new Map([...decimals].map(([pill, decimalPlaces]) => [pill, { ...pill.formatting, decimalPlaces: pill.formatting?.decimalPlaces ?? decimalPlaces }]));
    }, [data, pillsByName]);
    const show = (value: any, pill: Pill | undefined) => formatValue(value, pill && (formats.get(pill) ?? pill.formatting), pill?.aggregation);
    const showDimension = (value: any, pill: Pill | undefined) => (pill?.dateGrain && pill.dateGrain !== 'exact' ? formatPeriod(value) : String(value));

    const findHighlight = useMemo(() => createHighlighter(data, widget.colourRules), [data, widget.colourRules]);

    const gridStyle: CSSProperties = showGrid
        ? { borderRightStyle: settings.gridStyle || 'solid', borderBottomStyle: settings.gridStyle || 'solid', borderRightColor: settings.gridColor, borderBottomColor: settings.gridColor }
        : {};
    const stickyStyle = (column: number): CSSProperties => (column < stickyCount ? { position: 'sticky', left: stickyLefts[column] || 0, zIndex: 20 } : {});
    const headerStyle: CSSProperties = {
        backgroundColor: settings.headerBackgroundColor,
        color: settings.headerFontColor,
        fontSize: settings.headerFontSize ? `${settings.headerFontSize}px` : undefined,
        borderBottomColor: settings.headerBorderColor,
        borderRightColor: showGrid ? settings.headerBorderColor : undefined,
    };

    const moveColumn = (dragKey: string, dropKey: string) => {
        const from = columnOrder.indexOf(dragKey);
        const to = columnOrder.indexOf(dropKey);
        if (from < 0 || to < 0 || from === to) return;
        const order = columnOrder.filter(key => key !== dragKey);
        order.splice(to, 0, dragKey);
        onColumnOrder(order);
    };

    const renderHeaderRow = (rowIndex: number) => {
        const rendered = new Set<string>();
        return shownColumns.map((key, column) => {
            const chain: HeaderCell[] = [];
            for (let current: string | undefined = key; current; current = parentOf.get(current)) {
                const found = byKey.get(current);
                if (found) chain.unshift(found);
            }
            const header = chain[rowIndex];
            if (!header || rendered.has(header.key)) return null;
            rendered.add(header.key);
            const sortState = widget.sort?.find(s => s.fieldName === header.key);
            return (
                <DraggableHeader
                    key={header.key}
                    header={header}
                    isDimension={column < stickyCount}
                    sortState={sortState}
                    onSort={() => onSort({ fieldName: header.key, order: sortState?.order === 'asc' ? 'desc' : 'asc' })}
                    onMove={moveColumn}
                    onContextMenu={onHeaderContextMenu}
                    stickyLeft={column < stickyCount ? stickyLefts[column] : undefined}
                    showGrid={showGrid}
                    themeClasses={HEADER_THEMES[settings.theme] || HEADER_THEMES.default}
                    style={headerStyle}
                />
            );
        });
    };

    const renderRow = (row: TableRow, rowIndex: number) => {
        const isSubtotal = row.type === 'subtotal';
        const ownPill = rowPills[row.level || 0]?.name;
        const isClickable = row.isExpandable || (widget.isCrossFilterSource && row.type === 'data');
        const isSelected = selected && row.type === 'data' ? _.isEqual(row.values[selected.name], selected.filter!.values[0]) : undefined;
        const isStriped = settings.striped && !isSubtotal && rowIndex % 2 === 1;
        return (
            <UITableRow
                key={`${row.type}${row.path ?? rowIndex}`}
                className={cn('transition-colors', isSubtotal && 'bg-secondary font-bold', isClickable && 'cursor-pointer hover:bg-accent', isSelected === false && 'opacity-40')}
                aria-current={isSelected || undefined}
                onClick={() => (row.isExpandable && row.path ? onToggleRow(row.path) : isClickable && onRowClick(row))}
            >
                {shownColumns.map((key, column) => {
                    const isDimension = column < stickyCount;
                    const pill = isDimension ? undefined : pillOf(key);
                    const value = row.values[key];
                    const isEmpty = value === null || value === undefined;
                    const isOwnCell = isDimension && ownPill === key;
                    let content = isEmpty ? (isSubtotal && isDimension ? '' : '-') : isDimension ? showDimension(value, rowPills.find(p => p.name === key)) : show(value, pill);
                    if (isSubtotal && isOwnCell) content += ' Total';
                    const highlight = row.type === 'data' && !isDimension ? findHighlight(key, value) : null;
                    // A layer over the row colour, so that the stripe and the text stay as they are
                    const tint = highlight && `rgba(${TONES[highlight.tone].rgb}, ${opacityOf(highlight)})`;
                    return (
                        <TableCell
                            key={key}
                            style={{ ...stickyStyle(column), ...(tint && { backgroundImage: `linear-gradient(${tint}, ${tint})` }), ...gridStyle }}
                            title={highlight?.reason}
                            className={cn(
                                'whitespace-nowrap px-4 border-b border-border',
                                settings.theme === 'condensed' ? 'py-1 text-xs' : 'py-2',
                                isDimension ? 'text-left' : 'text-right tabular-nums',
                                isSubtotal ? 'bg-secondary' : isStriped ? 'bg-muted' : 'bg-card',
                                highlight?.isStrong && 'font-semibold',
                                showGrid && 'border-r',
                            )}
                        >
                            {isDimension ? (
                                <div className="flex items-center" style={{ paddingLeft: isSubtotal || !isOwnCell ? 0 : `${(row.level || 0) * 1.25}rem` }}>
                                    {row.isExpandable && isOwnCell && (
                                        <span className="p-1 mr-1">{collapsedRows.includes(row.path!) ? <ChevronRight size={16} /> : <ChevronDown size={16} />}</span>
                                    )}
                                    {content}
                                </div>
                            ) : highlight?.mark ? <><span aria-hidden className="mr-1.5 text-[0.7em]" style={{ color: `rgb(${TONES[highlight.tone].rgb})` }}>{highlight.mark}</span>{content}<span className="sr-only"> ({highlight.reason})</span></> : content}
                        </TableCell>
                    );
                })}
            </UITableRow>
        );
    };

    return (
        <div ref={containerRef} className="h-full overflow-auto" onScroll={handleScroll} tabIndex={0} role="region" aria-label={widget.title}>
            {columnOrder.length > MAX_COLUMNS && (
                <p className="sticky left-0 px-4 py-2 text-xs text-muted-foreground">
                    Showing the first {MAX_COLUMNS} of {columnOrder.length.toLocaleString()} columns. Filter the data or use a field with fewer values to see the rest.
                </p>
            )}
            <Table className="min-w-full border-collapse">
                <TableHeader className="sticky top-0 z-30">
                    {data.headerRows.map((_row, rowIndex) => <UITableRow key={rowIndex}>{renderHeaderRow(rowIndex)}</UITableRow>)}
                </TableHeader>
                <TableBody>{bodyRows.slice(0, visibleRows).map(renderRow)}</TableBody>
                <TableFooter className="sticky bottom-0 z-30 bg-secondary">
                    {totals.map((row, rowIndex) => (
                        <UITableRow key={rowIndex} className="bg-secondary font-bold">
                            {shownColumns.map((key, column) => {
                                const pill = pillOf(key);
                                return (
                                    <TableCell
                                        key={key}
                                        style={{ ...stickyStyle(column), ...gridStyle }}
                                        className={cn(
                                            'whitespace-nowrap px-4 py-2 border-t-2 border-border bg-secondary',
                                            column < stickyCount ? 'text-left' : 'text-right tabular-nums',
                                            showGrid && 'border-r',
                                        )}
                                    >
                                        {column < stickyCount ? row.values[key] ?? '' : show(row.values[key], pill)}
                                    </TableCell>
                                );
                            })}
                        </UITableRow>
                    ))}
                </TableFooter>
            </Table>
        </div>
    );
});
