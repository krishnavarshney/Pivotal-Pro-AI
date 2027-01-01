import { FC, Fragment, lazy, MouseEvent as ReactMouseEvent, Suspense, useEffect, useDeferredValue, useMemo } from 'react';
import * as _ from 'lodash-es';
import { v4 as newId } from 'uuid';
import { ArrowDownWideNarrow, ArrowUpNarrowWide, Check, ChevronRight, Filter, FilterX, Home, MessageSquarePlus, Palette, TrendingUp, ZoomIn, ZoomOut } from 'lucide-react';
import { useAuth } from '../../contexts/AuthProvider';
import { useDashboard } from '../../contexts/DashboardProvider';
import { useStableCallback } from '../../hooks/useStableCallback';
import { AggregationType, ChartType, ContextMenuItem, FieldType, FilterCondition, Pill, ProcessedData, TableRow, WidgetState } from '../../utils/types';
import { formatValue } from '../../utils/dataProcessing/formatting';
import { describeChart } from '../../utils/describeChart';
import { ExplainRequest, findExplainable } from '../../utils/dataProcessing/explain';
import { formatPeriod, previousPeriod } from '../../utils/dataProcessing/periods';
import { canHaveColours, canHaveNotes, findColourParts, placeNotes, seriesKey } from '../../utils/markUp';
import { showValues } from '../../utils/dataProcessing/calculations';
import { processWidgetData } from '../../utils/dataProcessing/widgetProcessor';
import { Table, TableHeader, TableBody, TableRow as UITableRow, TableHead, TableCell } from '../ui/Table';
import { WidgetSkeleton } from '../ui/WidgetSkeleton';
import { WidgetTable } from './WidgetTable';
import { KpiCard } from './KpiCard';
import { getPalette } from '../../utils/chartColors';
import { chartSurface, mix, textOn } from '../../utils/theme';

// The library is large, so it loads with the first chart
const Chart = lazy(() => import('../charts/EChartsComponent').then(m => ({ default: m.EChartsComponent })));

/** The parts of the widget that change its numbers. Moving a column or renaming the title must not recompute them. */
const RESULT_KEYS = ['id', 'chartType', 'displayMode', 'shelves', 'sort', 'drillPath', 'subtotalSettings', 'tableSettings.pivotMeasureLayout', 'chartSettings', 'kpiSettings', 'goal'];

const Message: FC<{ children: string }> = ({ children }) => (
    <div className="flex items-center justify-center h-full text-muted-foreground text-center text-sm p-4">{children}</div>
);

const NO_ROWS: string[] = [];

const HeatmapComponent: FC<{ data: ProcessedData, strongest: string, card: string }> = ({ data, strongest, card }) => {
    if (data.type !== 'heatmap') return null;

    const { rowLabels, colLabels, data: matrix, valuePill } = data;
    
    const allValues = matrix.flat().filter(v => v !== null) as number[];
    const min = _.min(allValues) ?? 0;
    const max = _.max(allValues) ?? 0;

    // One hue, stronger for more. The chart's first colour over the card it sits on.
    const getColor = (value: number) => mix(strongest, card, min === max ? 1 : 0.1 + 0.9 * (value - min) / (max - min));

    return (
        <div className="overflow-auto h-full p-4" tabIndex={0} role="region" aria-label="Heatmap">
            <Table>
                <TableHeader>
                    <UITableRow>
                        <TableHead className="sticky left-0 bg-card"></TableHead>
                        {colLabels.map(label => (
                            <TableHead key={label} className="text-center">{label}</TableHead>
                        ))}
                    </UITableRow>
                </TableHeader>
                <TableBody>
                    {rowLabels.map((label, rowIndex) => (
                        <UITableRow key={label}>
                            <TableHead className="sticky left-0 bg-card">{label}</TableHead>
                            {colLabels.map((_, colIndex) => {
                                const value = matrix[rowIndex][colIndex];
                                return (
                                    <TableCell 
                                        key={colIndex}
                                        style={{ backgroundColor: value === null ? undefined : getColor(value), color: value === null ? undefined : textOn(getColor(value)) }}
                                        className="text-center font-medium"
                                        title={`${label} - ${colLabels[colIndex]}: ${formatValue(value, valuePill.formatting, valuePill.aggregation)}`}
                                    >
                                        {formatValue(value, valuePill.formatting, valuePill.aggregation)}
                                    </TableCell>
                                );
                            })}
                        </UITableRow>
                    ))}
                </TableBody>
            </Table>
        </div>
    );
};

const DrilldownBreadcrumb: FC<{ widget: WidgetState; onDrillUp: (level: number) => void }> = ({ widget, onDrillUp }) => {
    const drillPath = widget.drillPath || [];
    if (drillPath.length === 0) return null;

    return (
        <div className="flex items-center gap-1 text-sm text-muted-foreground py-2 px-4 flex-shrink-0">
            <button onClick={() => onDrillUp(-1)} className="p-1.5 rounded-md hover:bg-accent text-primary" title="Back to all groups">
                <Home size={14} />
            </button>
            {drillPath.map((level, i) => {
                const name = [...(widget.shelves.rows || []), ...(widget.shelves.columns || [])].find(p => p.name === level.fieldName)?.simpleName || level.fieldName;
                return (
                    <Fragment key={i}>
                        <ChevronRight size={12} />
                        <button onClick={() => onDrillUp(i)} className="px-2 py-1 rounded-md hover:bg-accent text-primary" title={`Back to ${name}`}>
                            {name}: <span className="font-semibold text-foreground">{formatPeriod(level.value)}</span>
                        </button>
                    </Fragment>
                );
            })}
        </div>
    );
}

const CalculatedWidget: FC<{ widget: WidgetState }> = ({ widget }) => {
    const {
        saveWidget, crossFilter, setCrossFilter, toggleRowCollapse, collapseAllRows, expandAllRows, globalFilters, controlFilters,
        parameters, getWidgetDataset, datasets, isDataSourcesLoading, themeConfig, openContextMenu, setWidgetPerformance, activePage, currentView, setExplainRequest, setMarkUpRequest, setFocusedWidgetId,
    } = useDashboard();

    const isVisitor = useAuth().user?.kind === 'visitor';

    // The page filter that a click on this widget set. It marks the clicked part here, and filters every other widget
    const ownFilter = crossFilter?.sourceWidgetId === widget.id ? crossFilter.filter : null;
    const pageFilter = ownFilter ? null : crossFilter;

    const { dataset, rows, missing } = getWidgetDataset(widget);
    const missingFields = missing.join('|');
    const resultHash = JSON.stringify(_.pick(widget, RESULT_KEYS));

    const { data, duration } = useMemo((): { data: ProcessedData; duration: number } => {
        const start = performance.now();
        const run = (): ProcessedData => {
            if (missingFields) {
                const names = missingFields.split('|');
                const exists = names.every(name => datasets.some(d => d.fieldNames.has(name)));
                return {
                    type: 'nodata',
                    message: exists
                        ? 'This widget uses fields from sources that are not joined. Open Data, then Join, to join them.'
                        : `The data for this widget is gone: ${names.join(', ')}. Add the data again or edit the widget.`,
                };
            }
            try {
                const dateFields = dataset?.fields.dimensions.filter(f => f.type === FieldType.DATETIME).map(f => f.name);
                return processWidgetData(rows, widget, globalFilters, pageFilter, parameters, controlFilters, dateFields);
            } catch (error) {
                console.error(`Widget "${widget.title}" failed:`, error);
                return { type: 'nodata', message: 'This widget could not be calculated. Check its fields and filters.' };
            }
        };
        return { data: run(), duration: performance.now() - start };
        // resultHash stands for the widget
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [resultHash, rows, missingFields, datasets, globalFilters, pageFilter, parameters, controlFilters]);

    useEffect(() => setWidgetPerformance(widget.id, duration), [widget.id, duration, setWidgetPerformance]);

    const dimensions = [...(widget.shelves.rows || []), ...(widget.shelves.columns || [])];
    const drillDepth = widget.drillPath?.length || 0;
    // A slope and a calendar need their date, so opening a level must leave it
    const drillable = widget.chartType === ChartType.CALENDAR ? [] : widget.chartType === ChartType.SLOPE ? dimensions.filter(p => p.type !== FieldType.DATETIME) : dimensions;
    const canDrill = drillable.length > drillDepth + 1;

    /** The field and value behind a clicked bar, slice or point. */
    const readPoint = (index: number | null | undefined): { pill: Pill; value: any } | null => {
        if (index == null || data.type !== 'chart' || index === data.restIndex) return null;
        const isScatter = widget.chartType === ChartType.SCATTER || widget.chartType === ChartType.BUBBLE;
        const pill = isScatter ? widget.shelves.category?.[0] : dimensions.find(p => p.name === data.axisField) ?? dimensions[drillDepth];
        const value = data.labels[index];
        return pill && value !== undefined ? { pill, value } : null;
    };

    const isSelected = (point: { pill: Pill; value: any } | null) =>
        Boolean(ownFilter && point && point.pill.name === ownFilter.name && _.isEqual(ownFilter.filter!.values[0], point.value));
    const selected = ownFilter && data.type === 'chart' ? data.labels.findIndex((_label, index) => isSelected(readPoint(index))) : -1;

    const filterOn = ({ name, simpleName, type }: Pill, condition: FilterCondition, value: any): Pill =>
        ({ id: newId(), name, simpleName, type, aggregation: AggregationType.COUNT, filter: { condition, values: [value] } });

    const toggleCrossFilter = (point: { pill: Pill; value: any } | null) => {
        if (!widget.isCrossFilterSource) return;
        if (!point || isSelected(point)) {
            if (ownFilter) setCrossFilter(null);
            return;
        }
        setCrossFilter({ sourceWidgetId: widget.id, filter: filterOn(point.pill, FilterCondition.IS_ONE_OF, point.value) });
    };

    const handleRowClick = useStableCallback((row: TableRow) => {
        const pill = widget.shelves.rows?.[row.level ?? 0];
        toggleCrossFilter(pill && row.type === 'data' ? { pill, value: row.values[pill.name] } : null);
    });

    /** Only on a page: in a story or a preview the window would open behind it. */
    const explain = (request: Omit<ExplainRequest, 'widget'>) => {
        setFocusedWidgetId(null);
        setExplainRequest({ widget, ...request });
    };
    const isOnPage = currentView === 'dashboard' && !isVisitor;
    const canExplainHere = isOnPage && findExplainable(widget).length > 0;

    const handleChartClick = useStableCallback((index: number | null) => toggleCrossFilter(readPoint(index)));

    const handleChartContextMenu = useStableCallback((event: MouseEvent, index?: number, seriesIndex?: number) => {
        event.preventDefault();
        const point = readPoint(index);
        if (!point) return;
        const { pill, value } = point;
        const shown = data.type === 'chart' && data.hasDates ? formatPeriod(value) : value;
        const before = data.type === 'chart' && data.hasDates ? previousPeriod(value) : null;
        const markUp = (colourKey?: string) => { setFocusedWidgetId(null); setMarkUpRequest({ widgetId: widget.id, label: String(value), colourKey }); };
        const series = data.type === 'chart' && seriesIndex !== undefined ? data.datasets[seriesIndex] : undefined;
        const colourKey = data.type === 'chart' ? findColourParts(widget, data).find(({ key }) => key === String(value) || (series && key === seriesKey(series.label) && data.datasets.length > 1))?.key : undefined;
        const canSort = data.type === 'chart' && !data.hasDates && canHaveColours(widget) && dimensions.length - drillDepth === 1 && data.datasets.length === 1;
        const sortBy = (fieldName: string, order: 'asc' | 'desc') => saveWidget({ ...widget, sort: [{ fieldName, order }] });
        const addFilter = (condition: FilterCondition) =>
            saveWidget({ ...widget, shelves: { ...widget.shelves, filters: [...(widget.shelves.filters || []), filterOn(pill, condition, value)] } });
        const items: ContextMenuItem[] = [
            {
                label: `Look inside "${shown}"`, icon: <ZoomIn size={16} />, disabled: !canDrill,
                onClick: () => saveWidget({ ...widget, drillPath: [...(widget.drillPath || []), { fieldName: pill.name, value }] }),
            },
            ...(canExplainHere && before && data.type === 'chart' && data.labels.includes(before) ? [{ label: `Explain change from ${formatPeriod(before)}`, icon: <TrendingUp size={16} />, onClick: () => explain({ dateField: pill.name, from: before, to: value }) }] : []),
            ...(canExplainHere && data.type === 'chart' && data.periods ? [{ label: `Explain change from ${formatPeriod(data.periods.from)}`, icon: <TrendingUp size={16} />, onClick: () => explain({ dateField: data.periods!.field, from: data.periods!.from, to: data.periods!.to }) }] : []),
            // A visitor has no editor to take these out again
            ...(isVisitor ? [] : [
            ...(isOnPage && (canHaveNotes(widget) || colourKey) ? [{ label: '---', onClick: () => {} }] : []),
            ...(isOnPage && canHaveNotes(widget) ? [{ label: `Add a note to "${shown}"`, icon: <MessageSquarePlus size={16} />, onClick: () => markUp(colourKey) }] : []),
            ...(isOnPage && colourKey ? [{ label: 'Change the colour', icon: <Palette size={16} />, onClick: () => markUp(colourKey) }] : []),
            ...(canSort ? [
                { label: 'Largest first', icon: <ArrowDownWideNarrow size={16} />, onClick: () => sortBy(data.datasets[0].label, 'desc') },
                { label: 'Smallest first', icon: <ArrowUpNarrowWide size={16} />, onClick: () => sortBy(data.datasets[0].label, 'asc') },
            ] : []),
            { label: '---', onClick: () => {} },
            { label: `Keep only "${shown}"`, icon: <Filter size={16} />, onClick: () => addFilter(FilterCondition.IS_ONE_OF) },
            { label: `Exclude "${shown}"`, icon: <FilterX size={16} />, onClick: () => addFilter(FilterCondition.IS_NOT_ONE_OF) }]),
        ];
        openContextMenu(event.clientX, event.clientY, items);
    });

    const handleHeaderContextMenu = useStableCallback((e: ReactMouseEvent) => {
        e.preventDefault();
        if (data.type !== 'table') return;
        const expandable = data.rows.filter(r => r.isExpandable && r.path).map(r => r.path!);
        const totals = { ...widget.subtotalSettings };
        const toggle = (label: string, key: keyof typeof totals, disabled = false): ContextMenuItem => ({
            label, disabled,
            icon: totals[key] ? <Check size={16} /> : <div className="w-4" />,
            onClick: () => saveWidget({ ...widget, subtotalSettings: { ...totals, [key]: !totals[key] } }),
        });
        openContextMenu(e.clientX, e.clientY, [
            { label: 'Expand all', icon: <ZoomIn size={16} />, onClick: expandAllRows, disabled: expandable.length === 0 },
            { label: 'Collapse all', icon: <ZoomOut size={16} />, onClick: () => collapseAllRows(expandable), disabled: expandable.length === 0 },
            { label: '---', onClick: () => {} },
            toggle('Row subtotals', 'rows'),
            toggle('Column totals', 'columns', (widget.shelves.columns || []).length === 0),
            toggle('Grand totals', 'grandTotal'),
        ]);
    });

    const handleSort = useStableCallback((sort: NonNullable<WidgetState['sort']>[number]) => saveWidget({ ...widget, sort: [sort] }));
    const handleColumnOrder = useStableCallback((columnOrder: string[]) => saveWidget({ ...widget, columnOrder }));
    const handleToggleRow = useStableCallback(toggleRowCollapse);

    // Values under their own key and name, so that drawing does not need to know about calculations
    const shown = useMemo(() => showValues(widget), [widget]);

    const placedNotes = data.type === 'chart' && canHaveNotes(widget) ? placeNotes(widget.notes, data) : [];

    const renderContent = () => {
        if (rows.length === 0 && isDataSourcesLoading) return <WidgetSkeleton />;
        switch (data.type) {
            case 'nodata': return <Message>{data.message}</Message>;
            case 'kpi': return <KpiCard data={data} widget={shown} onExplain={canExplainHere && data.trend ? () => explain({ dateField: data.dateField, from: data.trend!.previous.period, to: data.trend!.current.period }) : undefined} />;
            case 'heatmap': {
                const { mode, colors } = chartSurface(themeConfig);
                return <HeatmapComponent data={data} strongest={getPalette(widget.colorPalette, themeConfig)[0]} card={colors?.panel ?? (mode === 'dark' ? '#1a202c' : '#ffffff')} />;
            }
            case 'table': return (
                <WidgetTable
                    widget={shown} data={data} selected={ownFilter} collapsedRows={activePage?.collapsedRows || NO_ROWS}
                    onSort={handleSort} onColumnOrder={handleColumnOrder} onToggleRow={handleToggleRow}
                    onRowClick={handleRowClick} onHeaderContextMenu={handleHeaderContextMenu}
                />
            );
            case 'chart':
            case 'sankey':
                return (
                    <Suspense fallback={<WidgetSkeleton />}>
                        <div role="figure" aria-label={describeChart(shown, data)} className="h-full w-full">
                            <Chart widget={shown} data={data as any} selected={selected} onElementClick={handleChartClick} onElementContextMenu={handleChartContextMenu} />
                        </div>
                    </Suspense>
                );
            default: return <WidgetSkeleton />;
        }
    };

    return (
        <div className="h-full w-full flex flex-col relative">
            <DrilldownBreadcrumb widget={widget} onDrillUp={level => saveWidget({ ...widget, drillPath: widget.drillPath?.slice(0, level + 1) })} />
            <div className="flex-grow min-h-0">{renderContent()}</div>
            {placedNotes.length > 0 && (
                <ol aria-label="Notes" className="max-h-16 flex-shrink-0 overflow-y-auto px-4 pb-1 text-xs">
                    {placedNotes.map(note => <li key={note.id}><span className="tabular-nums">{note.number}</span> <strong>{data.type === 'chart' && data.hasDates ? formatPeriod(note.label) : note.label}</strong> {note.text}</li>)}
                </ol>
            )}
            {'notes' in data && data.notes?.map(note => <p key={note} className="px-4 pb-1 text-xs text-muted-foreground">{note}</p>)}
            {data.type === 'chart' && data.sampledFrom && (
                <p className="px-4 pb-1 text-xs text-muted-foreground text-right">Showing a sample of {data.sampledFrom.toLocaleString()} points</p>
            )}
        </div>
    );
};

/** With more rows than this, all charts of a page together take long enough to notice. */
const MANY_ROWS = 100_000;

export const DataProcessor: FC<{ widget: WidgetState }> = ({ widget }) => {
    const { getWidgetDataset } = useDashboard();
    // The first drawing is then deferred, so the page shows at once and answers between two charts
    const isReady = useDeferredValue(true, getWidgetDataset(widget).rows.length <= MANY_ROWS);
    return isReady ? <CalculatedWidget widget={widget} /> : <WidgetSkeleton />;
};
