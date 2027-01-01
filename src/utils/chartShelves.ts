import _ from 'lodash';
import { ChartType, FieldType, Pill, WidgetState } from './types';

/** What people can pick. A map was only ever drawn as bars, so it is not offered. Widgets saved as one keep working. */
export const CHART_CHOICES = Object.values(ChartType).filter(type => type !== ChartType.CONTROL && type !== ChartType.MAP);

const isPoints = (type: ChartType) => type === ChartType.SCATTER || type === ChartType.BUBBLE;

/** These draw every single number, so a count has nothing to show. */
export const needsNumbers = (type: ChartType) => isPoints(type) || type === ChartType.BOXPLOT || type === ChartType.RIDGELINE;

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
