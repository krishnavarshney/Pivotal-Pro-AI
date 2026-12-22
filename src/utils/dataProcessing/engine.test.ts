import { expect, it } from 'vitest';
import { AggregationType, ChartType, DataSource, FieldType, Pill, Relationship, WidgetState } from '../types';
import { buildDatasets } from './blending';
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
