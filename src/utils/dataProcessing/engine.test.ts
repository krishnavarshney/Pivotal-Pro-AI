import { describe, expect, it } from 'vitest';
import { AggregationType, ChartType, DataSource, DateGrain, FieldType, FilterCondition, Pill, Relationship, WidgetState } from '../types';
import { buildDatasets } from './blending';
import { applyFilters } from './filtering';
import { fillPeriods } from './periods';
import { applyTransformsToData } from './transformations';
import { processWidgetData } from './widgetProcessor';

const rows = [
    { region: 'East', year: 2023, sales: 10, cost: 4 },
    { region: 'East', year: 2024, sales: 30, cost: 6 },
    { region: 'West', year: 2023, sales: 5, cost: null },
    { region: 'West', year: 2023, sales: 15, cost: 5 },
];
const pill = (name: string, aggregation = AggregationType.SUM): Pill => ({ id: name, name, simpleName: name, type: FieldType.MEASURE, aggregation });
const widget = (chartType: ChartType, shelves: Partial<WidgetState['shelves']>) => ({
    id: '1', title: '', chartType, displayMode: 'chart',
    shelves: { rows: [], columns: [], values: [], filters: [], ...shelves },
    subtotalSettings: { rows: false, columns: false, grandTotal: true },
}) as unknown as WidgetState;
const run = (w: WidgetState) => processWidgetData(rows, w, [], null, []) as any;

it('aggregates per group, and an average ignores empty cells', () => {
    const chart = run(widget(ChartType.BAR, { rows: [pill('region')], values: [pill('sales'), pill('cost', AggregationType.AVERAGE)] }));
    expect(chart.labels).toEqual(['East', 'West']);
    expect(chart.datasets.map((d: any) => d.data)).toEqual([[40, 20], [5, 5]]);
});

it('pivots rows against columns with a grand total', () => {
    const table = run(widget(ChartType.TABLE, { rows: [pill('region')], columns: [pill('year')], values: [pill('sales')] }));
    const numbers = table.rows.map((row: any) => Object.values(row.values).filter(v => typeof v === 'number'));
    expect(numbers[0]).toEqual(expect.arrayContaining([10, 30]));
    expect(table.rows.at(-1)).toMatchObject({ type: 'grandtotal', values: { 'sales|2023': 30, 'sales|2024': 30 } });
});

it('calculates a field from a formula', () => {
    const step = { id: 't', type: 'Create Calculated Field', payload: { fieldName: 'margin', formula: 'if([sales] > 9, [sales] - [cost], 0)' } } as any;
    expect(applyTransformsToData(rows, [step], []).map(row => row.margin)).toEqual([6, 24, 0, 10]);
});

it('joins sources and keeps unmatched rows only where asked', () => {
    const source = (id: string, data: any[]) => ({ id, name: id, data, status: 'connected', fields: { dimensions: Object.keys(data[0]).map(name => ({ name: `${id}.${name}`, simpleName: name, type: FieldType.DIMENSION })), measures: [] } }) as unknown as DataSource;
    const sources = new Map([source('A', [{ k: 1 }, { k: 2 }, { k: null }]), source('B', [{ k: 1, n: 'one' }, { k: 1, n: 'uno' }, { k: 3, n: 'three' }])].map(s => [s.id, s]));
    const count = (type: string) => {
        const [dataset, ...others] = buildDatasets(sources, [{ id: 'r', sourceAId: 'A', fieldA: 'k', sourceBId: 'B', fieldB: 'k', type } as Relationship]);
        expect(others).toEqual([]);
        return dataset.getRows().length;
    };
    expect(['inner', 'left', 'right', 'full'].map(count)).toEqual([2, 4, 3, 5]);
});

describe('dates', () => {
    const date = (dateGrain?: DateGrain): Pill => ({ ...pill('day'), type: FieldType.DATETIME, dateGrain });
    const days = [
        { day: '2023-01-05', region: 'East', sales: 1 }, { day: '2023-01-20', region: 'West', sales: 2 },
        { day: '2023-04-02', region: 'East', sales: 4 }, { day: '2023-12-31', region: 'East', sales: 8 },
    ];
    const chart = (w: WidgetState, data = days) => processWidgetData(data, w, [], null, []) as any;

    it('groups by month and keeps the months without rows on the axis', () => {
        const result = chart(widget(ChartType.LINE, { columns: [date()], values: [pill('sales'), pill('sales', AggregationType.AVERAGE)] }));
        expect(result.labels).toHaveLength(12);
        expect(result.labels.slice(0, 4)).toEqual(['2023-01', '2023-02', '2023-03', '2023-04']);
        expect(result.datasets[0].data.slice(0, 4)).toEqual([3, 0, 0, 4]);
        expect(result.datasets[1].data.slice(0, 4)).toEqual([1.5, null, null, 4]);
    });

    it('follows the chosen period, also with a second field', () => {
        const result = chart(widget(ChartType.BAR, { rows: [date('quarter')], columns: [pill('region')], values: [pill('sales')] }));
        expect(result.labels).toEqual(['2023-Q1', '2023-Q2', '2023-Q3', '2023-Q4']);
        expect(result.datasets.map((d: any) => d.data)).toEqual([[1, 4, 0, 8], [2, 0, 0, 0]]);
    });

    it('puts time on the axis and drills from there into the other field', () => {
        const shelves = { rows: [pill('region')], columns: [date()], values: [pill('sales')] };
        const result = chart(widget(ChartType.BAR, shelves));
        expect(result.datasets.map((d: any) => d.label)).toEqual(['East', 'West']);
        expect([result.labels.length, result.axisField]).toEqual([12, 'day']);
        expect(chart({ ...widget(ChartType.BAR, shelves), drillPath: [{ fieldName: 'day', value: '2023-01' }] }).labels).toEqual(['East', 'West']);
    });

    it('steps over month ends, leap days and midnight', () => {
        expect(fillPeriods(['2024-02-28', '2024-03-01'], 'day')).toEqual(['2024-02-28', '2024-02-29', '2024-03-01']);
        expect(fillPeriods(['2023-Q4', '2024-Q2'], 'quarter')).toEqual(['2023-Q4', '2024-Q1', '2024-Q2']);
        expect(fillPeriods(['2023-12-31 23', '2024-01-01 01'], 'hour')).toEqual(['2023-12-31 23', '2024-01-01 00', '2024-01-01 01']);
        const hourly = ['2024-01-01', '2024-01-01 02:30:00'].map(day => ({ day, region: '', sales: 1 }));
        expect(chart(widget(ChartType.BAR, { rows: [date('hour')], values: [pill('sales')] }), hourly).datasets[0].data).toEqual([1, 0, 1]);
        expect(fillPeriods(['0201-01-01', '2024-01-01'], 'day')).toEqual(['0201-01-01', '2024-01-01']);
    });

    it('shows every date in a table until a period is chosen', () => {
        const count = (grain?: DateGrain) => chart(widget(ChartType.TABLE, { rows: [date(grain)], values: [pill('sales')] })).rows.length - 1;
        expect([count(), count('month'), count('year')]).toEqual([4, 3, 1]);
    });

    it('drills into and filters on a period', () => {
        const drilled = chart({ ...widget(ChartType.BAR, { rows: [date(), pill('region')], values: [pill('sales')] }), drillPath: [{ fieldName: 'day', value: '2023-01' }] });
        expect(drilled.datasets[0].data).toEqual([1, 2]);
        const filter = { ...date(), filter: { condition: FilterCondition.IS_NOT_ONE_OF, values: ['2023-Q1'] } };
        expect(applyFilters(days, [filter]).map(row => row.sales)).toEqual([4, 8]);
    });
});
