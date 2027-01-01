import * as _ from 'lodash-es';
import { ChartType, FieldType, Pill, WidgetState } from './types';

/** What people can pick. A map was only ever drawn as bars, so it is not offered. Widgets saved as one keep working. */
export const CHART_CHOICES = Object.values(ChartType).filter(type => type !== ChartType.CONTROL && type !== ChartType.MAP);

const isPoints = (type: ChartType) => type === ChartType.SCATTER || type === ChartType.BUBBLE;

/** These draw every single number, so a count has nothing to show. */
export const needsNumbers = (type: ChartType) => isPoints(type) || type === ChartType.BOXPLOT || type === ChartType.RIDGELINE;

const pillsOf = ({ shelves }: WidgetState) => Object.entries(shelves).filter(([id]) => id !== 'filters').flatMap(([, pills]) => pills ?? []);

/** Nothing to draw and nothing to set before the first field. */
export const hasFields = (widget: WidgetState) => pillsOf(widget).length > 0;

/** The charts that say something about the chosen fields, the best one first. */
export const suggestCharts = (widget: WidgetState): ChartType[] => {
    const count = (type: FieldType) => new Set(pillsOf(widget).filter(pill => pill.type === type).map(pill => pill.name)).size;
    const [dates, names, numbers] = [count(FieldType.DATETIME), count(FieldType.DIMENSION), count(FieldType.MEASURE)];
    // A name on Values is counted, and a count is a number too
    const isCounted = [...(widget.shelves.values || []), ...(widget.shelves.values2 || [])].some(pill => pill.type !== FieldType.MEASURE);
    if (numbers === 0 && !isCounted) return [ChartType.TABLE];
    if (dates + names === 0) return [ChartType.KPI, ChartType.TABLE, ...(numbers > 1 ? [ChartType.SCATTER] : [])];
    if (dates > 0) return [ChartType.LINE, ChartType.BAR, ...(names > 0 ? [ChartType.HEATMAP] : numbers > 1 ? [ChartType.DUAL_AXIS] : [ChartType.CALENDAR]), ChartType.TABLE];
    if (names > 1) return [ChartType.BAR, ChartType.HEATMAP, ChartType.SANKEY, ChartType.TABLE];
    return [ChartType.BAR, ...(numbers > 1 ? [ChartType.DUAL_AXIS, ChartType.SCATTER] : [ChartType.PIE, ChartType.TREEMAP]), ChartType.TABLE];
};

/** Switches the chart type and moves the fields to where that type looks for them. */
export const switchChartType = (widget: WidgetState, chartType: ChartType): WidgetState => {
    const { shelves } = widget;
    const next = { ...widget, chartType, displayMode: chartType === ChartType.TABLE ? 'table' : 'chart' } as WidgetState;
    const isMeasure = (pill: Pill) => pill.type === FieldType.MEASURE;
    const groups = [...(shelves.rows || []), ...(shelves.columns || []), ...(shelves.category || [])];
    const unique = (pills: Pill[]) => _.uniqBy(pills, pill => `${pill.name}|${pill.aggregation}`);
    const measures = unique([...groups, ...(shelves.values || []), ...(shelves.values2 || [])].filter(isMeasure));
    // A category on Values is a count, and that has no place on a scatter plot
    const dimensions = unique(groups.filter(pill => !isMeasure(pill)));

    if (isPoints(chartType)) {
        if (measures.length < 2) return next;
        if (isPoints(widget.chartType)) {
            const needsSize = chartType === ChartType.BUBBLE && !shelves.values?.length && shelves.rows?.length;
            return needsSize ? { ...next, shelves: { ...shelves, values: shelves.rows.slice(0, 1) } } : next;
        }
        const [x, y, size = y] = measures;
        return { ...next, shelves: { ...shelves, columns: [x], rows: [y], values: chartType === ChartType.BUBBLE ? [size] : measures.slice(2), values2: [], category: dimensions.slice(0, 1) } };
    }
    if (isPoints(widget.chartType)) return switchChartType({ ...next, chartType: ChartType.BAR, shelves: { ...shelves, columns: [], rows: dimensions, values: measures, values2: [], category: [] } }, chartType);
    if (chartType === ChartType.DUAL_AXIS && !shelves.values2?.length && shelves.values?.length > 1) {
        return { ...next, shelves: { ...shelves, values: shelves.values.slice(0, 1), values2: shelves.values.slice(1) } };
    }
    if (widget.chartType === ChartType.DUAL_AXIS && shelves.values2?.length) {
        return { ...next, shelves: { ...shelves, values: [...(shelves.values || []), ...shelves.values2], values2: [] } };
    }
    if (chartType === ChartType.HEATMAP && !shelves.columns?.length && shelves.rows?.length > 1) {
        return { ...next, shelves: { ...shelves, rows: shelves.rows.slice(0, 1), columns: shelves.rows.slice(1, 2) } };
    }
    return next;
};

/** Names read best beside a bar, so a chart with only rows lies on its side. Time always runs from left to right. */
export const isHorizontalBar = ({ chartType, shelves }: WidgetState, hasDates: boolean): boolean =>
    chartType === ChartType.BAR && Boolean(shelves.rows?.length) && !shelves.columns?.length && !hasDates;
