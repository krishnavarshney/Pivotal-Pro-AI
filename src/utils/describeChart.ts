import * as _ from 'lodash-es';
import { ProcessedData, WidgetState } from './types';
import { formatPeriod } from './dataProcessing/periods';
import { formatValue } from './dataProcessing/formatting';

/** Says in words what a chart shows, for people who cannot see it. */
export const describeChart = (widget: WidgetState, data: ProcessedData): string => {
    const name = `${widget.title}, ${widget.chartType.toLowerCase()} chart`;
    if (data.type !== 'chart') return name;
    const goal = data.goal === undefined ? '' : ` Goal: ${formatValue(data.goal, widget.shelves.values?.[0]?.formatting, widget.shelves.values?.[0]?.aggregation)}.`;
    const show = (label: string | number) => (data.hasDates ? formatPeriod(label) : String(label));
    const [first, ...others] = data.datasets;
    const points = (first?.data ?? []).map((value, i) => ({ value, label: data.labels[i] })).filter(p => typeof p.value === 'number' && p.label !== undefined);
    if (data.periods) {
        const pill = widget.shelves.values?.[0];
        const lines = data.labels.map((label, i) => `${label} from ${formatValue(first.data[i], pill?.formatting, pill?.aggregation)} to ${formatValue(others[0].data[i], pill?.formatting, pill?.aggregation)}`);
        return `${name}. ${first.label} to ${others[0].label}: ${_.take(lines, 8).join(', ')}${lines.length > 8 ? ' and more' : ''}.`;
    }
    if (others.length > 0) return `${name}. ${data.datasets.length} series: ${_.take(data.datasets, 8).map(d => d.label).join(', ')}${data.datasets.length > 8 ? ' and more' : ''}.${goal}`;
    if (points.length === 0) return name;
    const pill = widget.shelves.values?.find(p => p.name === first.valuePillName);
    const read = (point: (typeof points)[number]) => `${show(point.label)}, ${formatValue(point.value, pill?.formatting, pill?.aggregation)}`;
    if (points.length === 1) return `${name}. ${read(points[0])}.`;
    return `${name}. ${points.length} points. Highest: ${read(_.maxBy(points, 'value')!)}. Lowest: ${read(_.minBy(points, 'value')!)}.${goal}`;
};
