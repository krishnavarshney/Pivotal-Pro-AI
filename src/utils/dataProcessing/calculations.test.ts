import { describe, expect, it } from 'vitest';
import { AggregationType, Calculation, ChartType, FieldType, FilterCondition, Goal, Pill, ProcessedData, WidgetState } from '../types';
import { formatPeriod, grainOf, previousPeriod, toPeriod, toTime } from './periods';
import { showValues } from './calculations';
import { processWidgetData } from './widgetProcessor';

const day = (date: string, Sales: number, Region = 'East') => ({ Day: date, Region, Sales });
/** Two rows in each month, on its first and last days */
const months = (values: number[], year = 2024) => values.flatMap((value, i) => {
    const month = String(i + 1).padStart(2, '0');
    return [day(`${year}-${month}-01`, value / 2), day(`${year}-${month}-28`, value / 2)];
});
const pill = (name: string, extra: Partial<Pill> = {}): Pill => ({
    id: name, name, simpleName: name, type: name === 'Day' ? FieldType.DATETIME : name === 'Sales' ? FieldType.MEASURE : FieldType.DIMENSION,
    aggregation: name === 'Sales' ? AggregationType.SUM : AggregationType.COUNT, ...extra,
});
const widget = (chartType: ChartType, rows: Pill[], values: Pill[], extra: Partial<WidgetState> = {}): WidgetState => ({
    id: 'w', title: '', chartType, displayMode: chartType === ChartType.TABLE ? 'table' : 'chart',
    shelves: { columns: [], rows, values, filters: [] }, subtotalSettings: { rows: false, columns: false, grandTotal: true }, ...extra,
});
const run = (rows: any[], w: WidgetState, filters: Pill[] = []) => processWidgetData(rows, w, filters, null, [], {}, ['Day']);
const chart = (data: ProcessedData) => { if (data.type !== 'chart') throw new Error(JSON.stringify(data)); return data; };
const line = (rows: any[], calculation: Calculation, dateGrain: Pill['dateGrain'] = 'month') =>
    chart(run(rows, widget(ChartType.LINE, [pill('Day', { dateGrain })], [pill('Sales', { calculation })])));

describe('weeks', () => {
    it.each([['2024-01-01', '2024-W01'], ['2023-01-01', '2022-W52'], ['2020-12-31', '2020-W53'], ['2021-01-03', '2020-W53'], ['2021-01-04', '2021-W01'], ['2016-02-29 14:30', '2016-W09']])('puts %s in %s', (date, week) => {
        expect(toPeriod(date, 'week')).toBe(week);
        expect(grainOf(week)).toBe('week');
        expect(toPeriod(new Date(toTime(week)).toISOString(), 'week')).toBe(week);
    });
    it('goes back over the turn of the year', () => {
        expect(previousPeriod('2021-W01')).toBe('2020-W53');
        expect(formatPeriod('2016-W09')).toBe('W9 2016');
    });
    it('keeps an empty week on the axis, and a click on a week finds its rows', () => {
        const rows = [day('2024-01-02', 1), day('2024-01-16', 2)];
        const data = chart(run(rows, widget(ChartType.BAR, [pill('Day', { dateGrain: 'week' })], [pill('Sales')])));
        expect(data.labels).toEqual(['2024-W01', '2024-W02', '2024-W03']);
        const kept = run(rows, widget(ChartType.KPI, [], [pill('Sales')]), [pill('Day', { filter: { condition: FilterCondition.IS_ONE_OF, values: ['2024-W03'] } })]);
        expect(kept).toMatchObject({ primaryValue: { value: 2 } });
    });
});

describe('quick calculations', () => {
    it('adds up along the time, also when the newest is on top', () => {
        expect(line(months([10, 20, 30]), 'runningTotal').datasets[0].data).toEqual([10, 30, 60]);
        const newestFirst = run(months([10, 20, 30]), widget(ChartType.TABLE, [pill('Day', { dateGrain: 'month' })], [pill('Sales', { calculation: 'runningTotal' })], { sort: [{ fieldName: 'Day', order: 'desc' }] }));
        expect(newestFirst).toMatchObject({ rows: [{ values: { 'Sales#runningTotal': 60 } }, { values: { 'Sales#runningTotal': 30 } }, { values: { 'Sales#runningTotal': 10 } }, { type: 'grandtotal', values: { 'Sales#runningTotal': null } }] });
    });
    it('compares with the month before and the year before', () => {
        expect(line(months([10, 20, 15]), 'change').datasets[0].data).toEqual([null, 10, -5]);
        expect(line(months([10, 20, 15]), 'changePercent').datasets[0].data).toEqual([null, 1, -0.25]);
        const years = line([...months([10, 20], 2023), ...months([15, 10], 2024)], 'yearChange');
        expect(years.datasets[0].data[years.labels.indexOf('2024-01')]).toBe(5);
        expect(years.datasets[0].data[years.labels.indexOf('2023-01')]).toBeNull();
    });
    it('does not compare across a month without rows', () => {
        const rows = months([10, 20, 30, 40]).filter(row => !row.Day.startsWith('2024-02'));
        const data = line(rows, 'change');
        expect(data.labels).toHaveLength(4);
        expect(data.datasets[0].data).toEqual([null, null, null, 10]);
    });
    it('leaves an unfinished last month out and says so', () => {
        const data = line([...months([10, 20, 30]), day('2024-04-02', 1)], 'change');
        expect(data.datasets[0].data).toEqual([null, 10, 10, null]);
        expect(data.notes).toEqual([expect.stringContaining('Apr 2024 is not complete')]);
    });
    it('averages only when there is enough history', () => {
        expect(line(months([3, 6, 9, 12]), 'average3').datasets[0].data).toEqual([null, null, 6, 9]);
    });
    it('ranks, and gives equal values the same place', () => {
        const rows = [day('2024-01-01', 5, 'A'), day('2024-01-01', 9, 'B'), day('2024-01-01', 5, 'C')];
        expect(chart(run(rows, widget(ChartType.BAR, [pill('Region')], [pill('Sales', { calculation: 'rank' })]))).datasets[0].data).toEqual([2, 1, 2]);
    });
    it('shows a field beside its own calculation, and starts again for each group', () => {
        const rows = [...months([10, 20]), ...months([1, 2]).map(row => ({ ...row, Region: 'West' }))];
        const w = widget(ChartType.TABLE, [pill('Region'), pill('Day', { dateGrain: 'month' })], [pill('Sales'), pill('Sales', { id: 'again', calculation: 'runningTotal' })]);
        const data = run(rows, w);
        if (data.type !== 'table') throw new Error();
        expect(data.columnOrder).toEqual(['Region', 'Day', 'Sales', 'Sales#runningTotal']);
        expect(data.rows.filter(row => row.type === 'data').map(row => [row.values.Sales, row.values['Sales#runningTotal']])).toEqual([[10, 10], [20, 30], [1, 1], [2, 3]]);
        expect(showValues(w).shelves.values.map(p => p.name)).toEqual(['Sales', 'Sales#runningTotal']);
    });
    it('says why it cannot compare without a date or add up averages', () => {
        expect(run(months([1, 2]), widget(ChartType.BAR, [pill('Region')], [pill('Sales', { calculation: 'change' })]))).toMatchObject({ type: 'nodata', message: expect.stringContaining('needs a date') });
        expect(run(months([1, 2]), widget(ChartType.BAR, [pill('Region')], [pill('Sales', { calculation: 'runningTotal', aggregation: AggregationType.AVERAGE })]))).toMatchObject({ type: 'nodata', message: expect.stringContaining('do not add up') });
    });
    it('is left out where one number is shown', () => {
        expect(run(months([1, 2]), widget(ChartType.KPI, [], [pill('Sales', { calculation: 'change' })]))).toMatchObject({ primaryValue: { value: 3 } });
    });
});

describe('goals', () => {
    const rows = [...months([10, 20, 30]), day('2024-04-02', 1)];
    const card = (goal: Goal, filters: Pill[] = []) => {
        const data = run(rows, widget(ChartType.KPI, [], [pill('Sales')], { goal }), filters);
        return data.type === 'kpi' ? data.goal : undefined;
    };
    const region = pill('Region', { filter: { condition: FilterCondition.IS_ONE_OF, values: ['East'] } });
    const spring = pill('Day', { filter: { condition: FilterCondition.IS_ONE_OF, values: ['2024-02'] } });

    it('compares the total, or the last complete month', () => {
        expect(card({ value: 100, per: 'total' })?.text).toBe('61% of goal');
        expect(card({ value: 40, per: 'month' })?.text).toBe('75% of goal in Mar 2024');
        expect(card({ value: 61.2, per: 'total' })?.text).toBe('99% of goal');
    });
    it('is hidden by page filters, except by dates for a goal per month', () => {
        expect(card({ value: 100, per: 'total' }, [region])).toMatchObject({ text: 'Goal hidden while filters are on' });
        expect(card({ value: 100, per: 'total' }, [spring])?.share).toBeUndefined();
        expect(card({ value: 40, per: 'month' }, [spring])?.text).toBe('50% of goal in Feb 2024');
        expect(card({ value: 100, per: 'total' }, [pill('Region')])?.text).toBe('61% of goal');
    });
    it('draws a line where it fits the chart, and explains where it does not', () => {
        const at = (goal: Goal, dateGrain: Pill['dateGrain'], filters: Pill[] = []) => chart(run(rows, widget(ChartType.LINE, [pill('Day', { dateGrain })], [pill('Sales')], { goal }), filters));
        expect(at({ value: 20, per: 'month' }, 'month').goal).toBe(20);
        expect(at({ value: 20, per: 'month' }, 'quarter').goal).toBe(60);
        expect(at({ value: 20, per: 'month' }, 'week')).toMatchObject({ notes: [expect.stringContaining('does not fit')] });
        expect(at({ value: 20, per: 'month' }, 'month', [region]).goal).toBeUndefined();
        expect(at({ value: 20, per: 'total' }, 'month').goal).toBeUndefined();
    });
});
