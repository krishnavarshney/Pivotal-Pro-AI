import { describe, expect, it } from 'vitest';
import { AggregationType, ChartType, FieldType, Pill, WidgetState } from '../types';
import { toGrid } from '../widgetGrid';
import { quantile, RIDGE_POINTS, spread, toRidge, toSquares } from './shapes';
import { generateTitle, processWidgetData } from './widgetProcessor';

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

describe('shapes', () => {
    it('always fills 100 squares, and leaves none for a group of 0', () => {
        expect(toSquares([1, 1, 1])).toEqual([34, 33, 33]);
        expect(toSquares([999, 1, 0])).toEqual([100, 0, 0]);
        for (let n = 1; n < 40; n++) expect(sum(toSquares(Array.from({ length: n }, (_, i) => i * 1.7 + 0.3)))).toBe(100);
    });

    it('puts a hill where the values are', () => {
        const hill = toRidge([1, 2, 2, 2, 3, 9], 0, 10);
        expect(hill).toHaveLength(RIDGE_POINTS);
        expect(Math.max(...hill)).toBe(1);
        expect(hill.indexOf(1) / (RIDGE_POINTS - 1) * 10).toBeCloseTo(2, 0);
        expect(toRidge([5], 4, 6).every(height => height >= 0 && height <= 1)).toBe(true);
        expect(quantile([1, 2, 3, 4], 0.5)).toBe(2.5);
    });

    it('moves labels apart, inside the chart and in their order', () => {
        expect(spread([50, 50, 10], 16, 0, 100)).toEqual([50, 66, 10]);
        expect(spread([98, 99], 16, 0, 100)).toEqual([84, 100]);
        const tight = spread([5, 5, 5, 5], 16, 0, 30);
        expect(Math.min(...tight)).toBeGreaterThanOrEqual(0);
        expect(Math.max(...tight)).toBeLessThanOrEqual(30);
        expect(tight).toEqual([...tight].sort((a, b) => a - b));
    });
});

const field = (name: string, type: FieldType, aggregation = AggregationType.SUM): Pill => ({ id: name, name, simpleName: name, type, aggregation });
const [day, region, sales] = [field('Day', FieldType.DATETIME), field('Region', FieldType.DIMENSION), field('Sales', FieldType.MEASURE)];
const average = field('Sales', FieldType.MEASURE, AggregationType.AVERAGE);
const make = (chartType: ChartType, rows: Pill[], values = [sales]) => ({ id: '1', title: '', chartType, displayMode: 'chart', shelves: { rows, columns: [], values, filters: [] }, subtotalSettings: {} }) as unknown as WidgetState;
const run = (data: any[], widget: WidgetState) => processWidgetData(data, widget, [], null, []) as any;
const on = (Day: string, Region: string, Sales: number | null) => ({ Day, Region, Sales });
/** Every month of these years, for each group a number per year */
const years = (from: number, amounts: Record<string, number[]>) => Object.entries(amounts).flatMap(([Region, list]) => list.flatMap((amount, y) => Array.from({ length: 12 }, (_, m) => ['01', '28'].map(d => on(`${from + y}-${String(m + 1).padStart(2, '0')}-${d}`, Region, amount))).flat()));

describe('slope', () => {
    it('compares the first and the last complete year, whichever field comes first', () => {
        const data = [...years(2021, { East: [1, 5, 2], West: [3, 5, 1] }), on('2024-01-03', 'East', 900)];
        for (const rows of [[day, region], [region, day]]) {
            const chart = run(data, make(ChartType.SLOPE, rows));
            expect(chart.periods).toEqual({ field: 'Day', from: '2021', to: '2023' });
            expect(chart.labels).toEqual(['West', 'East']);
            expect(chart.datasets.map((d: any) => [d.label, d.data])).toEqual([['2021', [72, 24]], ['2023', [24, 48]]]);
            expect(chart.axisField).toBe('Region');
        }
    });

    it('takes months when there are not two complete years', () => {
        const data = years(2023, { East: [1] }).filter(row => row.Day < '2023-04');
        expect(run(data, make(ChartType.SLOPE, [day, region])).periods).toMatchObject({ from: '2023-01', to: '2023-03' });
        expect(run(data, make(ChartType.SLOPE, [{ ...day, dateGrain: 'day' }, region])).periods).toMatchObject({ from: '2023-01-01', to: '2023-03-28' });
    });

    it('counts a missing group as 0, but does not invent its average', () => {
        const data = [...years(2021, { East: [1, 1] }), on('2022-05-05', 'New', 7)];
        const read = (widget: WidgetState) => { const chart = run(data, widget); return chart.datasets.map((d: any) => d.data[chart.labels.indexOf('New')]); };
        expect(read(make(ChartType.SLOPE, [day, region]))).toEqual([0, 7]);
        expect(read(make(ChartType.SLOPE, [day, region], [average]))).toEqual([null, 7]);
    });

    it('says what is missing, and how many groups it left out', () => {
        const data = years(2021, Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`R${i}`, [i + 1, i + 2]])));
        const chart = run(data, make(ChartType.SLOPE, [day, region]));
        expect(chart.labels).toHaveLength(12);
        expect(chart.notes).toEqual(['The 12 largest of 20 groups.']);
        expect(run(data, make(ChartType.SLOPE, [region])).message).toContain('needs a date field');
        expect(run([on('2023-01-01', 'East', 1)], make(ChartType.SLOPE, [day, region])).message).toContain('only one period');
    });

    it('exports the names before the years', () => {
        const widget = make(ChartType.SLOPE, [day, region]);
        expect(toGrid(run(years(2021, { East: [1, 2] }), widget), widget)).toMatchObject({ headers: [[{ label: 'Category' }, { label: '2021' }, { label: '2022' }]], rows: [{ cells: ['East', 24, 48] }] });
    });
});

describe('calendar', () => {
    it('adds up each day, leaves out days without rows, and keeps the last three years', () => {
        const data = [on('2019-03-01', 'East', 1), on('2022-01-05', 'East', 2), on('2022-01-05 14:30', 'West', 3), on('2024-02-01', 'East', 4), { Day: 'later', Region: 'East', Sales: 9 }];
        const chart = run(data, make(ChartType.CALENDAR, [region, day]));
        expect(chart).toMatchObject({ labels: ['2022-01-05', '2024-02-01'], axisField: 'Day', hasDates: true, notes: ['The last 3 years. The data starts in 2019.'] });
        expect(chart.datasets[0].data).toEqual([5, 4]);
        expect(generateTitle(make(ChartType.CALENDAR, [region, day]))).toBe('Sales by Day');
    });
});

describe('ridgeline', () => {
    it('has a shape and the quarters of each group, and keeps the shape out of files', () => {
        const widget = make(ChartType.RIDGELINE, [region]);
        const chart = run([1, 2, 3, 4].map(value => on('2023-01-01', 'East', value)).concat(on('2023-01-01', 'West', null)), widget);
        expect(chart).toMatchObject({ labels: ['East'], range: [1, 4], notes: [] });
        expect(chart.datasets[0].data[0]).toMatchObject({ min: 1, median: 2.5, max: 4, count: 4 });
        expect(toGrid(chart, widget)!.headers[0].map(({ label }) => label)).toEqual(['Category', 'min', 'q1', 'median', 'q3', 'max', 'count']);
    });

    it('does not let one huge value press the hills flat, and says so', () => {
        const chart = run([...Array.from({ length: 500 }, (_, i) => on('2023-01-01', 'East', i % 100)), on('2023-01-01', 'East', 1e6)], make(ChartType.RIDGELINE, [region]));
        expect(chart.range[1]).toBeLessThan(101);
        expect(chart.notes).toHaveLength(1);
        expect(chart.datasets[0].data[0].max).toBe(1e6);
    });

    it('draws a group whose values are all the same', () => {
        const chart = run([on('2023-01-01', 'East', 5), on('2023-01-01', 'East', 5)], make(ChartType.RIDGELINE, [region]));
        expect(chart.range).toEqual([4, 6]);
        expect(chart.datasets[0].data[0].shape.every(Number.isFinite)).toBe(true);
    });
});

describe('waffle', () => {
    it('keeps six groups and puts the rest together', () => {
        const chart = run(Array.from({ length: 9 }, (_, i) => on('2023-01-01', `R${i}`, 9 - i)), make(ChartType.WAFFLE, [region]));
        expect(chart).toMatchObject({ labels: ['R0', 'R1', 'R2', 'R3', 'R4', 'R5', '3 others'], restIndex: 6 });
        expect(chart.datasets[0].data).toEqual([9, 8, 7, 6, 5, 4, 6]);
    });

    it('refuses what has no parts', () => {
        const data = [on('2023-01-01', 'East', 5), on('2023-01-01', 'West', -5)];
        expect(run(data, make(ChartType.WAFFLE, [region])).message).toContain('below 0');
        expect(run(data, make(ChartType.WAFFLE, [region], [average])).message).toContain('parts of a whole');
        expect(run([on('2023-01-01', 'East', 0)], make(ChartType.WAFFLE, [region])).message).toContain('All groups are 0');
    });
});
