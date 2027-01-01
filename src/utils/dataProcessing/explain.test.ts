import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as _ from 'lodash-es';
import { readCsvText } from '../importData';
import { AggregationType, ChartType, DataSource, FieldType, Pill, WidgetState } from '../types';
import { buildDatasets } from './blending';
import { describeExplanation, canExplain, explainChange, findPeriods } from './explain';
import { selectRows } from './widgetProcessor';

const source = async (id: string, csv: string): Promise<DataSource> => {
    const { rows, fields } = await readCsvText(csv);
    return { id, name: id, status: 'connected', data: rows, fields };
};
const card = (name: string, extra: Partial<Pill> = {}): WidgetState => ({
    id: 'w', title: '', chartType: ChartType.KPI, displayMode: 'chart', subtotalSettings: { rows: false, columns: false, grandTotal: true },
    shelves: { columns: [], rows: [], filters: [], values: [{ id: 'v', name, simpleName: name, type: FieldType.MEASURE, aggregation: AggregationType.SUM, ...extra }] },
});
const setUp = (sources: DataSource[], widget: WidgetState, joins: any[] = []) => {
    const [dataset] = buildDatasets(new Map(sources.map(s => [s.id, s])), joins);
    const { rows, facts, widget: named } = selectRows(dataset.getRows(), widget, [], null);
    const value = named.shelves.values![0];
    const { dimensions } = dataset.fields;
    const periods = findPeriods(rows, value, dimensions.filter(f => f.type === FieldType.DATETIME).map(f => f.name), { widget })!;
    return { periods, explain: (path: any[] = [], splitBy?: string) => explainChange(rows, value, periods, dimensions, facts, path, splitBy) };
};
const addsUp = ({ steps, change }: ReturnType<typeof explainChange>) => expect(_.sumBy(steps, 'change')).toBeCloseTo(change, 6);

describe('explain the change', () => {
    it('finds the South behind the fall of the sample, and goes deeper', async () => {
        const { periods, explain } = setUp([await source('orders', readFileSync('site/coffee-orders.csv', 'utf8'))], card('orders.Revenue'));
        expect(periods).toMatchObject({ from: '2025-11', to: '2025-12' });
        const all = explain();
        expect(all).toMatchObject({ from: 42190, to: 26905, change: -15285, splitBy: 'orders.Region' });
        expect(all.steps[0]).toMatchObject({ label: 'South', change: -15803 });
        addsUp(all);
        expect(describeExplanation(all, 'Revenue', periods, String)).toBe('Revenue went down by 15285 (-36.2%) from Nov 2025 to Dec 2025. The largest part is South with -15803.');
        const south = explain([{ name: 'orders.Region', label: 'Region', value: 'South' }]);
        expect(south).toMatchObject({ from: 19436, to: 3633, change: -15803 });
        expect(south.fields.map(f => f.name)).toEqual(['orders.Product', 'orders.Channel']);
        addsUp(south);
    });
    it('keeps rows without a value, and puts small groups together', async () => {
        const names = 'ABCDEFGHIJKL'.split('');
        const csv = ['Day,Kind,Sales', ...names.flatMap((name, i) => [`2024-01-01,${name},${i + 1}`, `2024-01-31,${name},0`, `2024-02-01,${name},${3 * i}`]), '2024-02-29,,100'].join('\n');
        const { explain } = setUp([await source('s', csv)], card('s.Sales'));
        const result = explain();
        expect(result.steps[0]).toMatchObject({ label: '(empty)', value: null, change: 100 });
        expect(result.steps.at(-1)).toMatchObject({ label: '6 others' });
        expect(result.steps.at(-1)!.value).toBeUndefined();
        addsUp(result);
        expect(explain([{ name: 's.Kind', label: 'Kind', value: null }])).toMatchObject({ from: 0, to: 100, steps: [], splitBy: null });
    });
    it('adds up with joined files, where a join repeats rows', async () => {
        const orders = await source('orders', 'Ref,Day,Region,Sales\nA,2024-01-01,East,10\nB,2024-01-31,West,20\nA,2024-02-01,East,30\nB,2024-02-29,West,5\n');
        const visits = await source('visits', 'Ref,Channel\nA,Web\nA,Shop\nB,Web\nB,Shop\nB,Phone\n');
        const joins = [{ id: 'j', sourceAId: 'orders', sourceBId: 'visits', fieldA: 'Ref', fieldB: 'Ref', type: 'left' }];
        const result = setUp([orders, visits], card('orders.Sales'), joins).explain();
        expect(result).toMatchObject({ from: 30, to: 35 });
        expect(result.fields.map(f => f.name)).not.toContain('visits.Channel');
        addsUp(result);
    });
    it('leaves averages and rates out', () => {
        const pill = card('Sales').shelves.values![0];
        expect(canExplain(pill)).toBe(true);
        expect(canExplain({ ...pill, aggregation: AggregationType.AVERAGE })).toBe(false);
        expect(canExplain({ ...pill, simpleName: 'Discount rate' })).toBe(false);
        expect(canExplain({ ...pill, calculation: 'runningTotal' })).toBe(false);
        expect(canExplain({ ...pill, calculation: 'change' })).toBe(true);
    });
});
