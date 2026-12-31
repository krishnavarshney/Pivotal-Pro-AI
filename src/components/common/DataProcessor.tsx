import { FC, Fragment, lazy, MouseEvent as ReactMouseEvent, Suspense, useEffect, useDeferredValue, useMemo } from 'react';
import _ from 'lodash';
import { v4 as newId } from 'uuid';
import { Check, ChevronRight, Filter, FilterX, Home, TrendingUp, ZoomIn, ZoomOut } from 'lucide-react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { useStableCallback } from '../../hooks/useStableCallback';
import { AggregationType, ChartType, ContextMenuItem, FieldType, FilterCondition, Pill, ProcessedData, TableRow, WidgetState } from '../../utils/types';
import { formatValue } from '../../utils/dataProcessing/formatting';
import { describeChart } from '../../utils/describeChart';
import { ExplainRequest, findExplainable } from '../../utils/dataProcessing/explain';
import { formatPeriod, previousPeriod } from '../../utils/dataProcessing/periods';
import { showValues } from '../../utils/dataProcessing/calculations';
import { processWidgetData } from '../../utils/dataProcessing/widgetProcessor';
import { Table, TableHeader, TableBody, TableRow as UITableRow, TableHead, TableCell } from '../ui/Table';
import { WidgetSkeleton } from '../ui/WidgetSkeleton';
import { WidgetTable } from './WidgetTable';
import { KpiCard } from './KpiCard';
import { getPalette } from '../../utils/chartColors';
import { chartSurface, mix, textOn } from '../../utils/theme';

// Each library is large, and a dashboard uses one
const CHARTS = {
    echarts: lazy(() => import('../charts/EChartsComponent').then(m => ({ default: m.EChartsComponent }))),
    recharts: lazy(() => import('../charts/RechartsComponent').then(m => ({ default: m.RechartsComponent }))),
    apexcharts: lazy(() => import('../charts/ApexChartsComponent').then(m => ({ default: m.ApexChartsComponent }))),
};

/** What the two smaller libraries draw well. ECharts draws the rest, whichever library is chosen. */
const DRAWN_BY_EVERY_LIBRARY = [ChartType.BAR, ChartType.LINE, ChartType.AREA, ChartType.PIE, ChartType.SCATTER, ChartType.BUBBLE, ChartType.RADAR];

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
            <button onClick={() => onDrillUp(-1)} className="p-1.5 rounded-md hover:bg-accent text-primary" title="Drill up to top level">
                <Home size={14} />
            </button>
            {drillPath.map((level, i) => {
                const name = [...(widget.shelves.rows || []), ...(widget.shelves.columns || [])].find(p => p.name === level.fieldName)?.simpleName || level.fieldName;
                return (
                    <Fragment key={i}>
                        <ChevronRight size={12} />
                        <button onClick={() => onDrillUp(i)} className="px-2 py-1 rounded-md hover:bg-accent text-primary" title={`Drill up to ${name}`}>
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
        parameters, getWidgetDataset, datasets, isDataSourcesLoading, themeConfig, openContextMenu, chartLibrary, setWidgetPerformance, activePage, currentView, setExplainRequest, setFocusedWidgetId,
    } = useDashboard();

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
    const canExplainHere = currentView === 'dashboard' && findExplainable(widget).length > 0;

    const handleChartClick = useStableCallback((index: number | null) => toggleCrossFilter(readPoint(index)));

    const handleChartContextMenu = useStableCallback((event: MouseEvent, index?: number) => {
        event.preventDefault();
        const point = readPoint(index);
        if (!point) return;
        const { pill, value } = point;
        const shown = data.type === 'chart' && data.hasDates ? formatPeriod(value) : value;
        const before = data.type === 'chart' && data.hasDates ? previousPeriod(value) : null;
        const addFilter = (condition: FilterCondition) =>
            saveWidget({ ...widget, shelves: { ...widget.shelves, filters: [...(widget.shelves.filters || []), filterOn(pill, condition, value)] } });
        const items: ContextMenuItem[] = [
            {
                label: 'Drill down', icon: <ZoomIn size={16} />, disabled: !canDrill,
                onClick: () => saveWidget({ ...widget, drillPath: [...(widget.drillPath || []), { fieldName: pill.name, value }] }),
            },
            ...(canExplainHere && before && data.type === 'chart' && data.labels.includes(before) ? [{ label: `Explain change from ${formatPeriod(before)}`, icon: <TrendingUp size={16} />, onClick: () => explain({ dateField: pill.name, from: before, to: value }) }] : []),
            ...(canExplainHere && data.type === 'chart' && data.periods ? [{ label: `Explain change from ${formatPeriod(data.periods.from)}`, icon: <TrendingUp size={16} />, onClick: () => explain({ dateField: data.periods!.field, from: data.periods!.from, to: data.periods!.to }) }] : []),
            { label: '---', onClick: () => {} },
            { label: `Keep only "${shown}"`, icon: <Filter size={16} />, onClick: () => addFilter(FilterCondition.IS_ONE_OF) },
            { label: `Exclude "${shown}"`, icon: <FilterX size={16} />, onClick: () => addFilter(FilterCondition.IS_NOT_ONE_OF) },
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
            case 'sankey': {
                const Chart = (DRAWN_BY_EVERY_LIBRARY.includes(widget.chartType) && !(data.type === 'chart' && data.goal !== undefined) && CHARTS[chartLibrary]) || CHARTS.echarts;
                return (
                    <Suspense fallback={<WidgetSkeleton />}>
                        <div role="figure" aria-label={describeChart(shown, data)} className="h-full w-full">
                            <Chart widget={shown} data={data as any} selected={selected} onElementClick={handleChartClick} onElementContextMenu={handleChartContextMenu} />
                        </div>
                    </Suspense>
                );
            }
            default: return <WidgetSkeleton />;
        }
    };

    return (
        <div className="h-full w-full flex flex-col relative">
            <DrilldownBreadcrumb widget={widget} onDrillUp={level => saveWidget({ ...widget, drillPath: widget.drillPath?.slice(0, level + 1) })} />
            <div className="flex-grow min-h-0">{renderContent()}</div>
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
