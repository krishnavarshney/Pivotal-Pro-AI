import { FC, memo, useEffect, useMemo, useRef } from 'react';
import * as _ from 'lodash-es';
import * as echarts from 'echarts/core';
import { BarChart, BoxplotChart, CustomChart, FunnelChart, GaugeChart, HeatmapChart, LineChart, PieChart, RadarChart, SankeyChart, ScatterChart, TreemapChart } from 'echarts/charts';
import { CalendarComponent, DataZoomComponent, GridComponent, LegendComponent, MarkLineComponent, MarkPointComponent, RadarComponent, TooltipComponent, VisualMapContinuousComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { useDashboard } from '../../contexts/DashboardProvider';
import { getPalette } from '../../utils/chartColors';
import { formatValue } from '../../utils/dataProcessing/formatting';
import { formatPeriod } from '../../utils/dataProcessing/periods';
import { isHorizontalBar } from '../../utils/chartShelves';
import { fadeOthers } from '../../utils/chartSelection';
import { useStableCallback } from '../../hooks/useStableCallback';
import { canHaveColours, canHaveNotes, placeNotes, seriesKey } from '../../utils/markUp';
import { chartSurface, textOn } from '../../utils/theme';
import { ChartType, ProcessedData, ThemeConfig, WidgetState } from '../../utils/types';
import { drawExtra, EXTRA_CHARTS } from './extraCharts';

echarts.use([
    BarChart, BoxplotChart, CustomChart, FunnelChart, GaugeChart, HeatmapChart, LineChart, PieChart, RadarChart, SankeyChart, ScatterChart, TreemapChart,
    CalendarComponent, DataZoomComponent, GridComponent, LegendComponent, MarkLineComponent, MarkPointComponent, RadarComponent, TooltipComponent, VisualMapContinuousComponent, CanvasRenderer,
]);

interface ChartProps {
    widget: WidgetState;
    data: Extract<ProcessedData, { type: 'chart' | 'sankey' }>;
    /** The clicked item, which filters the page. -1 when there is none. */
    selected?: number;
    onElementClick: (index: number | null) => void;
    onElementContextMenu: (event: globalThis.MouseEvent, index?: number, seriesIndex?: number) => void;
}

const WITHOUT_AXES = [ChartType.PIE, ChartType.TREEMAP, ChartType.FUNNEL, ChartType.SANKEY, ChartType.GAUGE, ChartType.RADAR];
const MAX_VISIBLE_LABELS = 20;
/** A period needs less room than a name, and hiding part of the time is misleading. */
const MAX_VISIBLE_PERIODS = 80;
const SHORT_NUMBER = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 2 });

/** A canvas cannot read CSS variables, so these repeat the light and dark theme. */
const LIGHT = { text: '#334155', muted: '#4a5568', line: '#e2e8f0', panel: '#ffffff' };
const DARK = { text: '#eef1f7', muted: '#a5afc0', line: 'rgba(140, 152, 180, 0.25)', panel: '#1a202c' };

/** A label inside a mark. The edge of the letters has the mark's colour, for a mark that is smaller than its label. */
const labelOn = (color: string) => ({ color: textOn(color), textBorderColor: color, textBorderWidth: 3 });
/** Each tile with a label that reads on it. Inner tiles have the colour of the one around them. */
const labelTile = (tile: any, color: string): any => ({ ...tile, label: { color: textOn(color) }, ...(tile.children && { children: tile.children.map((inner: any) => labelTile(inner, color)) }) });

// Labels come from uploaded files, and tooltips are HTML
const safe = (value: unknown) => echarts.format.encodeHTML(String(value ?? ''));

/** The next number with two digits, such as 42,000 for 41,300. */
const roundUp = (value: number) => {
    const step = 10 ** (Math.floor(Math.log10(value)) - 1);
    return (Math.floor((value * 1.02) / step) + 1) * step;
};

/**
 * `isAlone`: a picture without the page around it, so the notes stand in the chart instead of below it.
 * `places`: which colour each name had before. With it, a filter does not give South the colour of East.
 */
export const buildOption = (widget: WidgetState, data: ChartProps['data'], themeConfig: ThemeConfig, { isAlone = false, places = new Map() }: { isAlone?: boolean; places?: Map<string, number> } = {}) => {
    const { mode, colors } = chartSurface(themeConfig);
    const isDark = mode === 'dark';
    const { chartType, chartSettings, shelves } = widget;
    const theme = colors ?? (isDark ? DARK : LIGHT);
    const base = {
        color: getPalette(widget.colorPalette, themeConfig),
        animation: chartSettings?.animation !== false && !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        animationDuration: 300,
        textStyle: { color: theme.text, fontFamily: 'Inter, system-ui, sans-serif' },
        tooltip: { show: chartSettings?.showTooltip !== false, confine: true, backgroundColor: theme.panel, borderColor: theme.line, textStyle: { color: theme.text } },
    };
    const colourOf = (name: string) => {
        if (!places.has(name)) places.set(name, places.size);
        return base.color[places.get(name)! % base.color.length];
    };
    if (data.type === 'sankey') {
        return { ...base, series: [{ type: 'sankey', data: data.nodes.map(node => ({ ...node, itemStyle: { color: colourOf(node.name) } })), links: data.links, emphasis: { focus: 'adjacency' }, label: { color: theme.text }, lineStyle: { color: 'gradient', curveness: 0.5 } }] };
    }

    const { hasDates, goal } = data;
    const labels = hasDates ? data.labels.map(formatPeriod) : data.labels;
    const maxVisible = hasDates ? MAX_VISIBLE_PERIODS : MAX_VISIBLE_LABELS;
    // These show one measure
    const datasets = [ChartType.PIE, ChartType.FUNNEL, ChartType.GAUGE].includes(chartType) ? data.datasets.slice(0, 1) : data.datasets;
    const pills = [...(shelves.values || []), ...(shelves.values2 || [])];
    const isPoints = chartType === ChartType.SCATTER || chartType === ChartType.BUBBLE;
    const isHorizontal = isHorizontalBar(widget, Boolean(hasDates));
    const hasAxes = !WITHOUT_AXES.includes(chartType);
    const isStacked = (widget.isStacked ?? chartType === ChartType.AREA) && datasets.length > 1;
    const showLabels = Boolean(chartSettings?.showLabels);
    const formatFor = (index: number) => {
        const pill = pills.find(p => p.name === datasets[index]?.valuePillName) || pills[0];
        return (value: any) => formatValue(value, pill?.formatting || { decimalPlaces: 0 }, pill?.aggregation);
    };

    const itemsWithLegend = [ChartType.PIE, ChartType.FUNNEL, ChartType.WAFFLE].includes(chartType);
    const hasLegend = chartSettings?.showLegend !== false && chartType !== ChartType.TREEMAP && chartType !== ChartType.GAUGE && (datasets.length > 1 || itemsWithLegend);
    const position = chartSettings?.legendPosition || 'bottom';
    const hasZoom = hasAxes && !isPoints && labels.length > maxVisible;
    // A line stays readable with many points, bars do not
    const isLine = chartType === ChartType.LINE || chartType === ChartType.AREA;
    // A long line gets a small copy of itself, to pick a part from. Of several lines it would show only one.
    const stripHeight = isLine && !isHorizontal ? 32 : 16;
    const legend = {
        show: hasLegend,
        type: 'scroll', icon: 'circle', itemWidth: 10, itemHeight: 10,
        textStyle: { color: theme.text },
        ...(position === 'top' && { top: 0, left: 'center' }),
        ...(position === 'bottom' && { bottom: 0, left: 'center' }),
        ...(position === 'left' && { left: 0, top: 'middle', orient: 'vertical' }),
        ...(position === 'right' && { right: 0, top: 'middle', orient: 'vertical' }),
    };
    const legendSpace = (side: string) => (hasLegend && position === side ? (side === 'left' || side === 'right' ? 130 : chartType === ChartType.WAFFLE ? 48 : 30) : 0);

    if (EXTRA_CHARTS.includes(chartType)) {
        const extra = drawExtra({ data, palette: base.color, theme, format: formatFor(0), hasLegend: chartSettings?.showLegend !== false, legendSpace, safe });
        return { ...base, ...extra, tooltip: { ...base.tooltip, trigger: 'item', ...extra.tooltip }, legend: { ...legend, ...extra.legend, show: hasLegend && Boolean(extra.legend) } };
    }

    const axisText = { color: theme.muted, hideOverlap: true };
    const splitLine = { show: chartSettings?.showGrid !== false, lineStyle: { color: theme.line } };
    const measureAxis = (pillIndex: number, pillShelf = shelves.values) => ({
        type: 'value',
        axisLabel: { ...axisText, formatter: (value: number) => (pillShelf?.[pillIndex]?.formatting ? formatValue(value, pillShelf[pillIndex].formatting) : SHORT_NUMBER.format(value)) },
        splitLine,
        // A goal nothing has reached yet must still be on the chart
        ...(goal !== undefined && pillShelf === shelves.values && {
            max: (range: { max: number }) => (goal > range.max ? roundUp(goal) : null), min: (range: { min: number }) => (goal < 0 && goal < range.min ? -roundUp(-goal) : null),
        }),
    });
    const categoryAxis = { type: 'category', data: labels, axisLabel: { ...axisText, width: 140, overflow: 'truncate', rotate: !isHorizontal && !hasDates && labels.length > 6 ? 30 : 0 }, ...(isHorizontal && { inverse: true }) };

    let axes = {};
    if (isPoints) {
        const pointAxis = (name?: string) => ({ type: 'value', scale: true, name, nameLocation: 'middle', nameGap: 30, nameTextStyle: { color: theme.muted }, axisLabel: axisText, splitLine });
        axes = { xAxis: pointAxis(shelves.columns?.[0]?.simpleName), yAxis: { ...pointAxis(shelves.rows?.[0]?.simpleName), nameGap: 55 } };
    } else if (hasAxes) {
        const hasSecondAxis = chartType === ChartType.DUAL_AXIS && Boolean(shelves.values2?.length);
        const measures = hasSecondAxis ? [measureAxis(0), { ...measureAxis(0, shelves.values2), splitLine: { show: false } }] : measureAxis(0);
        axes = isHorizontal ? { xAxis: measures, yAxis: categoryAxis } : { xAxis: categoryAxis, yAxis: measures };
    }

    const largest = _.max(datasets.flatMap(ds => ds.data.map((d: any) => (typeof d === 'number' ? d : d?.r)))) || 1;
    const colours = widget.colours ?? {};
    const withColour = (item: object, key: string, usual?: string) => (colours[key] ?? usual ? { ...item, itemStyle: { color: colours[key] ?? usual } } : item);
    const named = (values: any[]) => labels.map((name, i) => withColour({ name: String(name), value: values[i] }, String(data.labels[i]), colourOf(String(data.labels[i]))));
    const isSplit = Boolean(shelves.columns?.length);
    const barColour = (index: number) => (canHaveColours(widget) && (colours[seriesKey(datasets[index].label)] || (isSplit && colourOf(datasets[index].label)))) || base.color[index % base.color.length];
    const series = datasets.map((ds, index) => {
        const format = formatFor(index);
        const common = { name: ds.label, emphasis: { focus: 'series' }, ...(isStacked && { stack: 'total' }), label: { show: showLabels, color: theme.text, formatter: (p: any) => format(p.value) } };
        // A gap in time stays a gap, and dots keep the points between two gaps visible
        const hasGaps = hasDates && ds.data.includes(null);
        const line = { ...common, type: 'line', data: ds.data, showSymbol: labels.length === 1 || showLabels || hasGaps, connectNulls: !hasDates, sampling: 'lttb' };
        switch (chartType) {
            case ChartType.LINE: return line;
            case ChartType.AREA: return { ...line, areaStyle: { opacity: 0.3 }, ...(isStacked && { data: ds.data.map((v: any) => v ?? 0) }) };
            case ChartType.DUAL_AXIS: return index < (shelves.values || []).length ? { ...common, stack: undefined, type: 'bar', label: { ...common.label, ...labelOn(barColour(index)) }, data: ds.data } : { ...line, stack: undefined, yAxisIndex: 1 };
            case ChartType.SCATTER:
            case ChartType.BUBBLE:
                return {
                    name: ds.label, type: 'scatter', data: ds.data.map((d: any) => [d.x, d.y, d.r]), itemStyle: { opacity: 0.7 },
                    symbolSize: chartType === ChartType.BUBBLE ? (value: number[]) => 5 + 35 * Math.sqrt(Math.max(0, value[2]) / largest) : 8,
                };
            case ChartType.PIE: return { name: ds.label, type: 'pie', radius: ['40%', '70%'], label: { show: showLabels, color: theme.text }, data: named(ds.data) };
            case ChartType.FUNNEL: return { name: ds.label, type: 'funnel', left: '10%', width: '80%', top: 10, bottom: 40, max: largest, label: { position: 'inside', formatter: (p: any) => `${p.name}: ${format(p.value)}` }, data: named(ds.data).map((item: any) => ({
                ...item,
                // A narrow slice has no room for its own name
                label: item.value < largest * 0.4 ? { position: 'right', color: theme.text } : labelOn(item.itemStyle.color),
            })) };
            case ChartType.TREEMAP: return { name: ds.label, type: 'treemap', roam: false, label: { formatter: '{b}' }, itemStyle: { borderColor: theme.panel, gapWidth: 1 }, left: 12, right: 12, top: 4, fadedText: theme.text,
                // One level has nothing to open, and so no way back to show
                ...(shelves.rows.length + (shelves.columns?.length ?? 0) > 1 ? { upperLabel: { show: true, height: 20, color: theme.text }, bottom: 32 } : { nodeClick: false, breadcrumb: { show: false }, bottom: 12 }),
                data: ds.data.map((tile: any) => ({ ...labelTile(tile, colourOf(tile.name)), itemStyle: { color: colourOf(tile.name) } })),
            };
            case ChartType.BOXPLOT: return { name: ds.label, type: 'boxplot', data: ds.data.map((d: any) => (d ? [d.min, d.q1, d.median, d.q3, d.max] : [])) };
            case ChartType.GAUGE: {
                // Room above the value, at a round number
                const value = ds.data[0] || 0;
                const step = 10 ** Math.floor(Math.log10(Math.abs(value) || 1));
                return {
                    type: 'gauge', min: 0, max: Math.ceil((Math.abs(value) * 1.2) / step) * step, data: [{ value, name: ds.label }],
                    detail: { formatter: format, fontSize: 22, color: theme.text }, title: { offsetCenter: [0, '80%'], color: theme.muted },
                    progress: { show: true, width: 16 }, axisLine: { lineStyle: { width: 16, color: [[1, theme.line]] } },
                    axisTick: { show: false }, splitLine: { show: false }, axisLabel: { show: false }, pointer: { show: false },
                };
            }
            default: return { ...common, type: 'bar', label: { ...common.label, ...labelOn(barColour(index)) }, data: datasets.length > 1 ? ds.data : ds.data.map((value: any, i: number) => { const own = colours[String(data.labels[i])]; return own ? { value, itemStyle: { color: own }, ...(showLabels && { label: labelOn(own) }) } : value; }), barMaxWidth: 60 };
        }
    }).map((one, index) => (canHaveColours(widget) ? withColour(one, seriesKey(datasets[index].label), isSplit && chartType !== ChartType.PIE && chartType !== ChartType.FUNNEL ? colourOf(datasets[index].label) : undefined) : one));

    const notes = canHaveNotes(widget) ? placeNotes(widget.notes, data) : [];
    if (notes.length > 0 && series[0]) {
        // Of a chart with two axes, the pin goes by the first one
        const onFirstAxis = chartType === ChartType.DUAL_AXIS ? datasets.slice(0, (shelves.values || []).length) : datasets;
        const top = (index: number) => {
            const values = onFirstAxis.map(ds => Number(ds.data[index]) || 0);
            return isStacked ? _.sum(values.filter(value => value > 0)) : Math.max(...values);
        };
        const atPlace = _.groupBy(notes, 'index');
        Object.assign(series[0], {
            markPoint: {
                silent: true, animation: false, symbol: 'circle', symbolSize: 18, symbolOffset: isHorizontal ? [14, 0] : [0, -14], itemStyle: { color: theme.text, opacity: 1 },
                data: Object.values(atPlace).map(([{ index, number, text }, ...others]) => ({
                    coord: isHorizontal ? [top(index), index] : [index, top(index)],
                    label: isAlone ? { position: 'right', color: theme.text, formatter: _.truncate([text, ...others.map(note => note.text)].join(', '), { length: 40 }) } : { color: theme.panel, fontSize: 11, fontWeight: 600, formatter: others.length > 0 ? `${number}+` : String(number) },
                })),
            },
        });
    }

    if (goal !== undefined && hasAxes && !isPoints && series[0]) {
        Object.assign(series[0], {
            markLine: {
                symbol: 'none', silent: true, animation: false, lineStyle: { color: theme.text, type: 'dashed', width: 1.5 },
                label: { position: 'insideEndTop', color: theme.text, formatter: `Goal ${formatFor(0)(goal)}` },
                data: [isHorizontal ? { xAxis: goal } : { yAxis: goal }],
            },
        });
    }

    const isShared = hasAxes && !isPoints && chartType !== ChartType.BOXPLOT;
    const describe = (p: any): string => {
        const format = formatFor(chartType === ChartType.RADAR ? p.dataIndex : p.seriesIndex);
        if (isPoints) return [shelves.columns?.[0], shelves.rows?.[0], chartType === ChartType.BUBBLE && shelves.values?.[0]].map((pill, i) => (pill ? `${safe(pill.simpleName)}: <strong>${safe(formatValue(p.value[i], pill.formatting))}</strong>` : '')).filter(Boolean).join('<br/>');
        if (chartType === ChartType.BOXPLOT) return ['Lowest', 'Lower quarter', 'Middle', 'Upper quarter', 'Highest'].map((name, i) => `${name}: <strong>${safe(format(p.value[i + 1]))}</strong>`).join('<br/>');
        if (chartType === ChartType.RADAR) return labels.map((label, i) => `${safe(label)}: <strong>${safe(format(p.value[i]))}</strong>`).join('<br/>');
        const name = chartType === ChartType.TREEMAP || itemsWithLegend ? p.name : p.seriesName;
        return `${p.marker || ''}${safe(name)}: <strong>${safe(format(p.value))}</strong>`;
    };
    const tooltip = {
        ...base.tooltip,
        trigger: isShared ? 'axis' : 'item',
        axisPointer: { type: chartType === ChartType.BAR ? 'shadow' : 'line' },
        formatter: (params: any) => {
            const items = (Array.isArray(params) ? params : [params]).filter((p: any) => p.value != null);
            if (items.length === 0) return '';
            const title = items[0].axisValueLabel ?? (isPoints || chartType === ChartType.RADAR ? items[0].name || items[0].seriesName : chartType === ChartType.BOXPLOT ? items[0].name : '');
            return (title ? `<strong>${safe(title)}</strong><br/>` : '') + items.map(describe).join('<br/>');
        },
    };

    if (chartType === ChartType.RADAR) {
        return {
            ...base, tooltip, legend,
            radar: { indicator: labels.map(name => ({ name: String(name), max: largest * 1.1 })), axisName: { color: theme.muted } },
            series: [{ type: 'radar', data: datasets.map(ds => ({ name: ds.label, value: ds.data })), areaStyle: { opacity: 0.2 } }],
        };
    }
    return {
        ...base, tooltip, legend, ...axes, series,
        ...(hasAxes && {
            grid: { top: 16 + (notes.length > 0 && !isHorizontal ? 14 : 0) + legendSpace('top'), right: 16 + (notes.length > 0 && isHorizontal ? 14 : 0) + legendSpace('right') + (hasZoom && isHorizontal ? 24 : 0), left: 8 + legendSpace('left') + (isPoints ? 24 : 0), bottom: 8 + legendSpace('bottom') + (hasZoom && !isHorizontal ? stripHeight + 14 : 0) + (isPoints ? 24 : 0), containLabel: true },
        }),
        ...(hasZoom && {
            dataZoom: [{
                type: 'slider', ...(hasDates && !isLine ? { start: 100 - (maxVisible / labels.length) * 100, end: 100 } : { start: 0, end: isLine ? 100 : (maxVisible / labels.length) * 100 }), brushSelect: isLine, showDetail: false, borderColor: theme.line,
                ...(isLine && {
                    showDataShadow: datasets.length === 1, dataBackground: { lineStyle: { color: theme.muted, opacity: 0.6 }, areaStyle: { color: theme.muted, opacity: 0.15 } },
                    selectedDataBackground: { lineStyle: { color: base.color[0], opacity: 1 }, areaStyle: { color: base.color[0], opacity: 0.25 } }, fillerColor: 'rgba(125, 140, 170, 0.12)',
                    moveHandleSize: 5, moveHandleStyle: { color: theme.muted, opacity: 0.35 }, emphasis: { moveHandleStyle: { color: theme.muted, opacity: 0.7 } }, handleStyle: { color: theme.panel, borderColor: theme.muted },
                }),
                ...(isHorizontal ? { yAxisIndex: 0, right: legendSpace('right'), width: 16 } : { xAxisIndex: 0, bottom: (isLine ? 10 : 4) + legendSpace('bottom'), height: stripHeight }),
            }],
        }),
    };
};

/** The chart as a sharp PNG on white, drawn outside the page. */
export const drawPicture = (widget: WidgetState, data: ChartProps['data'], themeConfig: ThemeConfig, width: number, height: number): string => {
    const chart = echarts.init(document.createElement('div'), null, { width, height });
    try {
        chart.setOption({ ...buildOption(widget, data, themeConfig, { isAlone: true }), animation: false } as any);
        return chart.getDataURL({ type: 'png', pixelRatio: 3, backgroundColor: '#ffffff' });
    } finally {
        chart.dispose();
    }
};

/** A chart for the card of a page: on no background, and without what is too small to read there. */
export const drawPreview = (widget: WidgetState, data: ChartProps['data'], themeConfig: ThemeConfig, width: number, height: number): string => {
    const chart = echarts.init(document.createElement('div'), null, { width, height });
    try {
        const chartSettings = { ...widget.chartSettings, showLegend: false, showLabels: false };
        chart.setOption({ ...buildOption({ ...widget, chartSettings, notes: [] }, data, themeConfig), animation: false } as any);
        return chart.getDataURL({ type: 'png', pixelRatio: 1 });
    } finally {
        chart.dispose();
    }
};

export const EChartsComponent: FC<ChartProps> = memo(({ widget, data, selected = -1, onElementClick, onElementContextMenu }) => {
    const { themeConfig } = useDashboard();

    const fields = [...(widget.shelves.rows ?? []), ...(widget.shelves.columns ?? [])].map(pill => pill.name).join('|');
    // Other fields bring other names, which start again at the first colour
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const places = useMemo(() => new Map<string, number>(), [fields, widget.chartType]);
    const option = useMemo(() => buildOption(widget, data, themeConfig, { places }), [widget, data, themeConfig, places]);

    const handledEvent = useRef<unknown>(null);
    const indexOf = (params: any): number | null => {
        // One shape per measure, so a click does not say which category
        if (widget.chartType === ChartType.RADAR) return null;
        // Points and squares have one series per category, every other chart has one item per category
        if ([ChartType.SCATTER, ChartType.BUBBLE, ChartType.WAFFLE].includes(widget.chartType)) return params.seriesIndex;
        // The days of a calendar are spread over its years
        return params.data?.index ?? params.dataIndex;
    };
    const onClick = useStableCallback((params: any) => onElementClick(indexOf(params)));
    const onContextMenu = useStableCallback((params: any) => {
        const index = indexOf(params) ?? undefined;
        // On a line between two points: the handler below finds the nearest
        if (index === undefined) return;
        params.event.event.preventDefault();
        handledEvent.current = params.event.event;
        onElementContextMenu(params.event.event, index, params.seriesIndex);
    });

    /** Beside a bar or a line, the menu is about the date or the group at that place. */
    const openNearest = useStableCallback((instance: echarts.ECharts, { offsetX, offsetY, event }: { offsetX: number; offsetY: number; event: unknown }) => {
        if (handledEvent.current === event || !canHaveNotes(widget) || !instance.containPixel('grid', [offsetX, offsetY])) return;
        const [x, y] = instance.convertFromPixel('grid', [offsetX, offsetY]);
        const isHorizontal = (instance.getOption() as any).yAxis[0].type === 'category';
        (event as globalThis.MouseEvent).preventDefault();
        onElementContextMenu(event as globalThis.MouseEvent, Math.round(isHorizontal ? y : x));
    });

    const box = useRef<HTMLDivElement>(null);
    const chart = useRef<echarts.ECharts | null>(null);
    useEffect(() => {
        const element = box.current!;
        const instance = echarts.init(element);
        chart.current = instance;
        instance.on('click', onClick);
        instance.on('contextmenu', onContextMenu);
        instance.getZr().on('contextmenu', (event: any) => openNearest(instance, event));
        // Only on a real change, because a resize cuts off the first movement
        const observer = new ResizeObserver(() => {
            if (element.clientWidth !== instance.getWidth() || element.clientHeight !== instance.getHeight()) instance.resize();
        });
        observer.observe(element);
        return () => {
            observer.disconnect();
            instance.dispose();
            chart.current = null;
        };
    }, [onClick, onContextMenu, openNearest]);
    useEffect(() => { chart.current?.setOption(option as any, { notMerge: true }); }, [option]);
    // Changes only the series, so the chart stays where it was scrolled to
    useEffect(() => { chart.current?.setOption({ series: fadeOthers(option.series, selected) } as any); }, [option, selected]);

    return <div ref={box} className="h-full w-full" />;
});
