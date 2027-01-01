import * as _ from 'lodash-es';
import { formatPeriod } from '../../utils/dataProcessing/periods';
import { RIDGE_POINTS, spread, toSquares } from '../../utils/dataProcessing/shapes';
import { mix } from '../../utils/theme';
import { ChartType, ProcessedData } from '../../utils/types';

interface Look {
    data: Extract<ProcessedData, { type: 'chart' }>;
    palette: string[];
    theme: { text: string; muted: string; line: string; panel: string };
    format: (value: any) => string;
    hasLegend: boolean;
    legendSpace: (side: string) => number;
    safe: (value: unknown) => string;
}

/** Charts ECharts has no type for. Each group is one item, so a click, fading and the tooltip work as in any other chart. */
const showLabels = (data: Look['data']) => data.labels.map(label => (data.hasDates ? formatPeriod(label) : String(label)));
export const EXTRA_CHARTS = [ChartType.SLOPE, ChartType.CALENDAR, ChartType.RIDGELINE, ChartType.WAFFLE];

const FONT = '12px Inter, system-ui, sans-serif';
/** Set when another item is selected */
const opacityOf = (api: any): number => api.style().opacity ?? 1;
const bold = (safe: Look['safe'], pairs: [string, unknown][]) => pairs.map(([name, value]) => `${safe(name)}: <strong>${safe(value)}</strong>`).join('<br/>');
const named = (safe: Look['safe'], name: unknown, text: string) => `<strong>${safe(name)}</strong><br/>${text}`;

const slope = ({ data, palette, theme, format, safe }: Look) => {
    const [from, to] = data.datasets;
    const known = [...from.data, ...to.data].filter(_.isNumber);
    const [low, high] = [_.min(known) ?? 0, _.max(known) ?? 0];
    const room = (high - low || Math.abs(high) || 1) * 0.06;
    const colorOf = (i: number) => (from.data[i] === null || to.data[i] === null || from.data[i] === to.data[i] ? theme.muted : to.data[i] > from.data[i] ? palette[0] : palette[1 % palette.length]);
    const change = (i: number) => {
        const [a, b] = [from.data[i], to.data[i]];
        if (a === null || b === null) return 'not known';
        return `${b > a ? '+' : ''}${format(b - a)}${a === 0 ? '' : ` (${b > a ? '+' : ''}${(((b - a) / Math.abs(a)) * 100).toFixed(1)}%)`}`;
    };
    return {
        grid: { left: '16%', right: '34%', top: 32, bottom: 12 },
        xAxis: { type: 'category', data: [from.label, to.label], boundaryGap: false, position: 'top', axisTick: { show: false }, axisLine: { show: false }, axisLabel: { color: theme.muted }, splitLine: { show: true, lineStyle: { color: theme.line } } },
        yAxis: { type: 'value', show: false, min: low - room, max: high + room },
        tooltip: { formatter: ({ dataIndex: i }: any) => named(safe, data.labels[i], bold(safe, [[from.label, format(from.data[i])], [to.label, format(to.data[i])], ['Change', change(i)]])) },
        series: [{
            type: 'custom', encode: { y: [1, 2] }, data: data.labels.map((_label, i) => [i, from.data[i], to.data[i]]),
            renderItem: (params: any, api: any) => {
                const i = params.dataIndex;
                const { x: left, y: top, width, height } = params.coordSys;
                const placeAll = (list: any[]) => {
                    const shown = list.map((value, n) => ({ n, value })).filter(({ value }) => value !== null);
                    const ys = shown.map(({ value }) => api.coord([0, value])[1]);
                    const placed = spread(ys, 16, top, top + height);
                    return new Map(shown.map(({ n }, k) => [n, { y: ys[k], text: placed[k] }]));
                };
                const [start, end] = [placeAll(from.data).get(i), placeAll(to.data).get(i)];
                const opacity = opacityOf(api);
                const stroke = colorOf(i);
                const text = (x: number, y: number, value: string, align: string, room: number) => ({ type: 'text', style: { x, y, text: value, textAlign: align, textVerticalAlign: 'middle', font: FONT, fill: theme.text, opacity, width: room, overflow: 'truncate' } });
                const dot = (cx: number, cy: number) => ({ type: 'circle', shape: { cx, cy, r: 4 }, style: { fill: stroke, opacity } });
                return {
                    type: 'group',
                    children: [
                        // The second line cannot be seen. A finger or a mouse hits it more easily.
                        ...(start && end ? [2, 14].map(lineWidth => ({ type: 'line', shape: { x1: left, y1: start.y, x2: left + width, y2: end.y }, style: { stroke: lineWidth === 2 ? stroke : 'transparent', lineWidth, opacity } })) : []),
                        ...(start ? [dot(left, start.y), text(left - 10, start.text, format(from.data[i]), 'right', left - 14)] : []),
                        ...(end ? [dot(left + width, end.y)] : []),
                        // The name goes where the line ends, or where it stopped
                        text(left + width + 10, (end ?? start)?.text ?? top, `${end ? `${format(to.data[i])}  ` : ''}${data.labels[i]}`, 'left', api.getWidth() - left - width - 14),
                    ],
                };
            },
        }],
    };
};

const endOfMonth = (day: string) => new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 0)).toISOString().slice(0, 10);

const calendar = ({ data, palette, theme, format, hasLegend, safe }: Look) => {
    const days = data.labels as string[];
    const values = data.datasets[0].data;
    const [first, last] = [days[0], days[days.length - 1]];
    const months = (Number(last.slice(0, 4)) - Number(first.slice(0, 4))) * 12 + Number(last.slice(5, 7)) - Number(first.slice(5, 7)) + 1;
    // Up to a year fits in one strip, also when it goes over New Year
    const ranges = months <= 12 ? [[`${first.slice(0, 7)}-01`, endOfMonth(last)]] : _.range(Number(first.slice(0, 4)), Number(last.slice(0, 4)) + 1).map(year => [`${year}-01-01`, `${year}-12-31`]);
    const known = values.filter(_.isNumber);
    const [low, high] = [_.min(known) ?? 0, _.max(known) ?? 0];
    // The names of the months are on top of the first year and count for all
    const share = (hasLegend ? 78 : 88) / ranges.length;
    return {
        calendar: ranges.map((range, i) => ({
            range, top: `${10 + i * share}%`, height: `${share * 0.92}%`, left: 60, right: 16, cellSize: ['auto', 'auto'],
            itemStyle: { color: 'transparent', borderColor: theme.line, borderWidth: 1 }, splitLine: { lineStyle: { color: mix(theme.muted, theme.panel, 0.6), width: 1 } },
            dayLabel: { firstDay: 1, color: theme.muted, fontSize: 10, nameMap: ['', 'Mon', '', 'Wed', '', 'Fri', ''] }, monthLabel: { show: i === 0, color: theme.muted, fontSize: 11 },
            yearLabel: { show: ranges.length > 1, color: theme.muted, fontSize: 13, margin: 36 },
        })),
        visualMap: {
            type: 'continuous', show: hasLegend, min: low === high ? low - 1 : low, max: high, dimension: 1, orient: 'horizontal', left: 'center', bottom: 0, itemWidth: 10, itemHeight: 120, calculable: false, hoverLink: false,
            text: [format(high), format(low)], textStyle: { color: theme.muted }, inRange: { color: [mix(palette[0], theme.panel, 0.15), palette[0]] },
        },
        tooltip: { formatter: ({ value }: any) => named(safe, formatPeriod(value[0]), format(value[1])) },
        series: ranges.map((range, calendarIndex) => ({
            type: 'heatmap', coordinateSystem: 'calendar', calendarIndex,
            data: days.flatMap((day, index) => (values[index] !== null && day >= range[0] && day <= range[1] ? [{ value: [day, values[index]], index }] : [])),
        })),
    };
};

const ridgeline = ({ data, palette, theme, format, safe }: Look) => {
    const groups = data.datasets[0].data;
    const [from, to] = data.range!;
    const labels = showLabels(data);
    // Hills reach into the row above, so the first one needs an empty row
    const extra = groups.length > 1 ? 1 : 0;
    return {
        grid: { left: 8, right: 24, top: 4, bottom: 8, containLabel: true },
        xAxis: { type: 'value', min: from, max: to, axisLabel: { color: theme.muted, hideOverlap: true, formatter: format, showMinLabel: false, showMaxLabel: false }, splitLine: { lineStyle: { color: theme.line } } },
        yAxis: { type: 'category', inverse: true, data: [...(extra ? [''] : []), ...labels], axisTick: { show: false }, axisLine: { show: false }, axisLabel: { color: theme.muted, width: 140, overflow: 'truncate', interval: 0, verticalAlign: 'top' } },
        tooltip: {
            formatter: ({ dataIndex: i }: any) => {
                const { min, q1, median, q3, max, count } = groups[i];
                return named(safe, labels[i], bold(safe, [['Lowest', format(min)], ['Half lie between', `${format(q1)} and ${format(q3)}`], ['Middle', format(median)], ['Highest', format(max)], ['Values', count.toLocaleString()]]));
            },
        },
        series: [{
            type: 'custom', encode: { y: 0 }, data: groups.map((_group, i) => [i + extra]),
            renderItem: (params: any, api: any) => {
                const { shape, median } = groups[params.dataIndex];
                const { x: left, width } = params.coordSys;
                const band = api.size([0, 1])[1];
                const base = api.coord([from, params.dataIndex + extra])[1] + band * 0.45;
                const at = (i: number) => [left + (i / (RIDGE_POINTS - 1)) * width, base - shape[i] * band * (extra ? 1.5 : 0.85)];
                const line = shape.map((_height: number, i: number) => at(i));
                const opacity = opacityOf(api);
                const middle = ((median - from) / (to - from)) * (RIDGE_POINTS - 1);
                const isInside = middle >= 0 && middle <= RIDGE_POINTS - 1;
                const [x, y] = isInside ? [left + (middle / (RIDGE_POINTS - 1)) * width, at(Math.round(middle))[1]] : [0, 0];
                return {
                    type: 'group',
                    children: [
                        { type: 'polygon', shape: { points: [[left, base], ...line, [left + width, base]] }, style: { fill: mix(palette[0], theme.panel, 0.35), opacity: opacity * 0.9 } },
                        { type: 'polyline', shape: { points: line }, style: { fill: 'none', stroke: palette[0], lineWidth: 1.5, opacity } },
                        ...(isInside ? [{ type: 'line', shape: { x1: x, y1: base, x2: x, y2: y }, style: { stroke: palette[0], lineWidth: 1.5, opacity } }] : []),
                    ],
                };
            },
        }],
    };
};

const waffle = ({ data, palette, theme, format, legendSpace, safe }: Look) => {
    const values = data.datasets[0].data as number[];
    const total = _.sum(values);
    const squares = toSquares(values);
    const percent = (i: number) => { const share = (values[i] / total) * 100; return share > 0 && share < 1 ? 'under 1%' : `${Math.round(share)}%`; };
    // Everything that is not a group of its own is grey
    const colorOf = (i: number) => (i === data.restIndex ? mix(theme.muted, theme.panel, 0.55) : palette[i % palette.length]);
    const labels = showLabels(data);
    const indexOf = new Map(labels.map((label, i) => [label, i]));
    return {
        legend: { type: 'plain', selectedMode: false, itemGap: 14, formatter: (name: string) => `${name}  ${percent(indexOf.get(name)!)}` },
        tooltip: { formatter: ({ seriesIndex: i }: any) => named(safe, labels[i], `${safe(format(values[i]))}, ${percent(i)}`) },
        series: labels.map((name, i) => ({
            type: 'custom', coordinateSystem: 'none', name, isOneItem: true, itemStyle: { color: colorOf(i) }, data: [[i]],
            renderItem: (_params: any, api: any) => {
                const [left, top] = [legendSpace('left') + 12, legendSpace('top') + 8];
                const [width, height] = [api.getWidth() - left - legendSpace('right') - 12, api.getHeight() - top - legendSpace('bottom') - 12];
                const columns = width > height * 2 ? 20 : 10;
                const rows = 100 / columns;
                const cell = Math.max(2, Math.min(width / columns, height / rows));
                const start = _.sum(squares.slice(0, i));
                const [x0, y0] = [left + (width - cell * columns) / 2, top + (height - cell * rows) / 2];
                return {
                    type: 'group',
                    // Column by column, so that a group stays in one piece
                    children: _.range(start, start + squares[i]).map(n => ({
                        type: 'rect', shape: { x: x0 + Math.floor(n / rows) * cell, y: y0 + (n % rows) * cell, width: cell * 0.88, height: cell * 0.88, r: Math.min(3, cell * 0.15) },
                        style: { fill: colorOf(i), opacity: opacityOf(api) },
                    })),
                };
            },
        })),
    };
};

const DRAW: Partial<Record<ChartType, (look: Look) => Record<string, any>>> = { [ChartType.SLOPE]: slope, [ChartType.CALENDAR]: calendar, [ChartType.RIDGELINE]: ridgeline, [ChartType.WAFFLE]: waffle };

export const drawExtra = (look: Look) : { series: any[]; [key: string]: any } => DRAW[look.data.chartType]!(look) as any;
