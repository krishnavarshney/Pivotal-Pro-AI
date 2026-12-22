import { FC, Fragment, lazy, MouseEvent as ReactMouseEvent, Suspense, useEffect, useMemo } from 'react';
import _ from 'lodash';
import { v4 as newId } from 'uuid';
import { Check, ChevronRight, Filter, FilterX, Home, ZoomIn, ZoomOut } from 'lucide-react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { useStableCallback } from '../../hooks/useStableCallback';
import { AggregationType, ChartType, ContextMenuItem, FilterCondition, Pill, ProcessedData, TableRow, WidgetState } from '../../utils/types';
import { formatValue } from '../../utils/dataProcessing/formatting';
import { describeChart } from '../../utils/describeChart';
import { formatPeriod } from '../../utils/dataProcessing/periods';
import { processWidgetData } from '../../utils/dataProcessing/widgetProcessor';
import { Table, TableHeader, TableBody, TableRow as UITableRow, TableHead, TableCell } from '../ui/Table';
import { WidgetSkeleton } from '../ui/WidgetSkeleton';
import { WidgetTable } from './WidgetTable';
import { chartSurface } from '../../utils/theme';

// Each library is large, and a dashboard uses one
const CHARTS = {
    echarts: lazy(() => import('../charts/EChartsComponent').then(m => ({ default: m.EChartsComponent }))),
    recharts: lazy(() => import('../charts/RechartsComponent').then(m => ({ default: m.RechartsComponent }))),
    apexcharts: lazy(() => import('../charts/ApexChartsComponent').then(m => ({ default: m.ApexChartsComponent }))),
};

/** The parts of the widget that change its numbers. Moving a column or renaming the title must not recompute them. */
const RESULT_KEYS = ['id', 'chartType', 'displayMode', 'shelves', 'sort', 'drillPath', 'subtotalSettings', 'tableSettings.pivotMeasureLayout', 'chartSettings'];

const Message: FC<{ children: string }> = ({ children }) => (
    <div className="flex items-center justify-center h-full text-muted-foreground text-center text-sm p-4">{children}</div>
);

const NO_ROWS: string[] = [];

const HeatmapComponent: FC<{ data: ProcessedData, theme: 'light' | 'dark' }> = ({ data, theme }) => {
    if (data.type !== 'heatmap') return null;

    const { rowLabels, colLabels, data: matrix, valuePill } = data;
    
    const allValues = matrix.flat().filter(v => v !== null) as number[];
    const min = _.min(allValues) ?? 0;
    const max = _.max(allValues) ?? 0;

    const getHslColor = (value: number | null) => {
        if (value === null) return 'transparent';
        if (min === max) return theme === 'dark' ? 'hsl(210, 50%, 50%)' : 'hsl(215, 90%, 60%)';

        const percentage = (value - min) / (max - min);
        const hue = theme === 'dark' ? 210 : 215; // Blue
        const saturation = theme === 'dark' ? 60 : 85;
        const lightness = theme === 'dark' ? (15 + percentage * 45) : (95 - percentage * 55);
        return `hsl(${hue}, ${saturation}%, ${lightness}%)`;
    };
    
     const getTextColor = (value: number | null) => {
        if (value === null) return 'inherit';
        if (min === max) return 'white';
        const percentage = (value - min) / (max - min);
        if (theme === 'light') return percentage > 0.6 ? 'white' : 'black';
        return percentage < 0.5 ? 'white' : 'black';
    };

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
                                        style={{ backgroundColor: getHslColor(value), color: getTextColor(value) }}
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

const KpiCard: FC<{ data: ProcessedData }> = ({ data }) => {
    if (data.type !== 'kpi') return null;
    const { primaryValue, secondaryValue } = data;
    
    let comparisonElement = null;
    if (secondaryValue && secondaryValue.value !== null && primaryValue.value !== null) {
        const diff = primaryValue.value - secondaryValue.value;
        const percentChange = secondaryValue.value !== 0 ? (diff / Math.abs(secondaryValue.value)) * 100 : 0;
        const isPositive = diff >= 0;

        comparisonElement = (
            <div className={`text-sm font-medium truncate ${isPositive ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
                {isPositive ? '▲' : '▼'} {formatValue(Math.abs(percentChange), {decimalPlaces: 1, suffix: '%'})} vs {secondaryValue.label}
            </div>
        )
    }

    return (
        <div className="h-full overflow-hidden flex items-center justify-center [container-type:size]">
            <div className="text-center px-4 max-w-full">
                <p className="text-sm text-muted-foreground truncate">{primaryValue.label}</p>
                {/* Sized from the widget and the length of the number, so it always fits */}
                <p className="font-semibold text-foreground tracking-tight tabular-nums leading-tight" style={{ fontSize: `clamp(1rem, min(${150 / Math.max(5, primaryValue.formatted.length)}cqw, 45cqh), 4rem)` }}>{primaryValue.formatted}</p>
                {comparisonElement}
            </div>
        </div>
    );
}

const DrilldownBreadcrumb: FC<{ widget: WidgetState; onDrillUp: (level: number) => void }> = ({ widget, onDrillUp }) => {
    const drillPath = widget.drillPath || [];
    if (drillPath.length === 0) return null;

    return (
        <div className="glass-panel rounded-b-none rounded-t-xl flex items-center gap-1 text-sm text-muted-foreground py-2 px-4 border-b flex-shrink-0">
            <button onClick={() => onDrillUp(-1)} className="p-1.5 rounded-md hover:bg-accent text-primary" title="Drill up to top level">
                <span className="icon-hover-anim inline-block"><Home size={14} /></span>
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

export const DataProcessor: FC<{ widget: WidgetState }> = ({ widget }) => {
    const {
        saveWidget, crossFilter, setCrossFilter, toggleRowCollapse, collapseAllRows, expandAllRows, globalFilters, controlFilters,
        parameters, getWidgetDataset, datasets, isDataSourcesLoading, themeConfig, openContextMenu, chartLibrary, setWidgetPerformance, activePage,
    } = useDashboard();

    const { rows, missing } = getWidgetDataset(widget);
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
                        ? 'This widget uses fields from data sources that are not linked. Link them in the Data Modeler.'
                        : `The data for this widget is gone: ${names.join(', ')}. Add the data source again or edit the widget.`,
                };
            }
            try {
                return processWidgetData(rows, widget, globalFilters, crossFilter, parameters, controlFilters);
            } catch (error) {
                console.error(`Widget "${widget.title}" failed:`, error);
                return { type: 'nodata', message: 'This widget could not be calculated. Check its fields and filters.' };
            }
        };
        return { data: run(), duration: performance.now() - start };
        // resultHash stands for the widget
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [resultHash, rows, missingFields, datasets, globalFilters, crossFilter, parameters, controlFilters]);

    useEffect(() => setWidgetPerformance(widget.id, duration), [widget.id, duration, setWidgetPerformance]);

    const dimensions = [...(widget.shelves.rows || []), ...(widget.shelves.columns || [])];
    const drillDepth = widget.drillPath?.length || 0;
    const canDrill = dimensions.length > drillDepth + 1;

    /** The field and value behind a clicked bar, slice or point. */
    const readPoint = (index: number | null | undefined): { pill: Pill; value: any } | null => {
        if (index == null || data.type !== 'chart') return null;
        const isScatter = widget.chartType === ChartType.SCATTER || widget.chartType === ChartType.BUBBLE;
        const pill = isScatter ? widget.shelves.category?.[0] : dimensions.find(p => p.name === data.axisField) ?? dimensions[drillDepth];
        const value = data.labels[index];
        return pill && value !== undefined ? { pill, value } : null;
    };

    const filterOn = ({ name, simpleName, type }: Pill, condition: FilterCondition, value: any): Pill =>
        ({ id: newId(), name, simpleName, type, aggregation: AggregationType.COUNT, filter: { condition, values: [value] } });

    const toggleCrossFilter = (point: { pill: Pill; value: any } | null) => {
        if (!widget.isCrossFilterSource) return;
        const isOwn = crossFilter?.sourceWidgetId === widget.id;
        if (!point || (isOwn && _.isEqual(crossFilter.filter.filter!.values[0], point.value))) {
            if (isOwn) setCrossFilter(null);
            return;
        }
        setCrossFilter({ sourceWidgetId: widget.id, filter: filterOn(point.pill, FilterCondition.IS_ONE_OF, point.value) });
    };

    const handleRowClick = useStableCallback((row: TableRow) => {
        const pill = widget.shelves.rows?.[row.level ?? 0];
        toggleCrossFilter(pill && row.type === 'data' ? { pill, value: row.values[pill.name] } : null);
    });

    const handleChartClick = useStableCallback((index: number | null) => toggleCrossFilter(readPoint(index)));

    const handleChartContextMenu = useStableCallback((event: MouseEvent, index?: number) => {
        event.preventDefault();
        const point = readPoint(index);
        if (!point) return;
        const { pill, value } = point;
        const shown = data.type === 'chart' && data.hasDates ? formatPeriod(value) : value;
        const addFilter = (condition: FilterCondition) =>
            saveWidget({ ...widget, shelves: { ...widget.shelves, filters: [...(widget.shelves.filters || []), filterOn(pill, condition, value)] } });
        const items: ContextMenuItem[] = [
            {
                label: 'Drill Down', icon: <ZoomIn size={16} />, disabled: !canDrill,
                onClick: () => saveWidget({ ...widget, drillPath: [...(widget.drillPath || []), { fieldName: pill.name, value }] }),
            },
            { label: '---', onClick: () => {} },
            { label: `Keep Only "${shown}"`, icon: <Filter size={16} />, onClick: () => addFilter(FilterCondition.IS_ONE_OF) },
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
            { label: 'Expand All', icon: <ZoomIn size={16} />, onClick: expandAllRows, disabled: expandable.length === 0 },
            { label: 'Collapse All', icon: <ZoomOut size={16} />, onClick: () => collapseAllRows(expandable), disabled: expandable.length === 0 },
            { label: '---', onClick: () => {} },
            toggle('Row Subtotals', 'rows'),
            toggle('Column Totals', 'columns', (widget.shelves.columns || []).length === 0),
            toggle('Grand Totals', 'grandTotal'),
        ]);
    });

    const handleSort = useStableCallback((sort: NonNullable<WidgetState['sort']>[number]) => saveWidget({ ...widget, sort: [sort] }));
    const handleColumnOrder = useStableCallback((columnOrder: string[]) => saveWidget({ ...widget, columnOrder }));
    const handleToggleRow = useStableCallback(toggleRowCollapse);

    const renderContent = () => {
        if (rows.length === 0 && isDataSourcesLoading) return <WidgetSkeleton chartType={widget.chartType} />;
        switch (data.type) {
            case 'nodata': return <Message>{data.message}</Message>;
            case 'kpi': return <KpiCard data={data} />;
            case 'heatmap': return <HeatmapComponent data={data} theme={chartSurface(themeConfig).mode} />;
            case 'table': return (
                <WidgetTable
                    widget={widget} data={data} collapsedRows={activePage?.collapsedRows || NO_ROWS}
                    onSort={handleSort} onColumnOrder={handleColumnOrder} onToggleRow={handleToggleRow}
                    onRowClick={handleRowClick} onHeaderContextMenu={handleHeaderContextMenu}
                />
            );
            case 'chart':
            case 'sankey': {
                if (data.type === 'sankey' && chartLibrary !== 'echarts') return <Message>Sankey charts need ECharts. Choose it in Settings, under Engine.</Message>;
                const Chart = CHARTS[chartLibrary] || CHARTS.echarts;
                return (
                    <Suspense fallback={<WidgetSkeleton chartType={widget.chartType} />}>
                        <div role="figure" aria-label={describeChart(widget, data)} className="h-full w-full">
                            <Chart widget={widget} data={data as any} onElementClick={handleChartClick} onElementContextMenu={handleChartContextMenu} />
                        </div>
                    </Suspense>
                );
            }
            default: return <WidgetSkeleton chartType={widget.chartType} />;
        }
    };

    return (
        <div className="h-full w-full flex flex-col relative">
            <DrilldownBreadcrumb widget={widget} onDrillUp={level => saveWidget({ ...widget, drillPath: widget.drillPath?.slice(0, level + 1) })} />
            <div className="flex-grow min-h-0">{renderContent()}</div>
            {data.type === 'chart' && data.sampledFrom && (
                <p className="px-4 pb-1 text-xs text-muted-foreground text-right">Showing a sample of {data.sampledFrom.toLocaleString()} points</p>
            )}
        </div>
    );
};
