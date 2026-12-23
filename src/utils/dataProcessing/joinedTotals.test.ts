import { describe, expect, it } from 'vitest';
import { AggregationType, ChartType, DataSource, Field, FieldType, FilterCondition, Pill, Relationship, WidgetState } from '../types';
import { buildDatasets, Dataset } from './blending';
import { processWidgetData } from './widgetProcessor';

const { SUM, COUNT, AVERAGE, PERCENT_OF_TOTAL } = AggregationType;
const source = (name: string, columns: Record<string, FieldType>, rows: any[][]): DataSource => {
    const fields = Object.entries(columns).map(([column, type]): Field => ({ name: column, simpleName: column, type }));
    return {
        id: name, name, status: 'connected', data: rows.map(row => Object.fromEntries(fields.map((field, i) => [field.name, row[i]]))),
        fields: { dimensions: fields.filter(f => f.type !== FieldType.MEASURE), measures: fields.filter(f => f.type === FieldType.MEASURE) },
    };
};
const { DIMENSION, MEASURE, DATETIME } = FieldType;
const orders = source('orders.csv', { Day: DATETIME, Region: DIMENSION, Product: DIMENSION, Sales: MEASURE }, [
    ['2024-01-05', 'East', 'Lamp', 10], ['2024-02-05', 'East', 'Desk', 30], ['2024-01-09', 'West', 'Lamp', 5], ['2024-02-09', 'West', 'Lamp', 15], ['2024-03-01', 'South', 'Rug', 7],
]);
const managers = source('managers.csv', { Region: DIMENSION, Manager: DIMENSION, Target: MEASURE }, [['East', 'Li', 100], ['West', 'Bo', 200], ['North', 'Al', 400]]);
const offices = source('offices.csv', { Region: DIMENSION, City: DIMENSION, Rent: MEASURE }, [['East', 'Rome', 1], ['East', 'Pisa', 2], ['West', 'Oslo', 4]]);

const link = (a: DataSource, b: DataSource, type: Relationship['type'] = 'inner'): Relationship => ({ id: a.id + b.id, sourceAId: a.id, fieldA: 'Region', sourceBId: b.id, fieldB: 'Region', type });
const join = (sources: DataSource[], links: Relationship[]) => buildDatasets(new Map(sources.map(s => [s.id, s])), links)[0];
const pill = (name: string, aggregation = SUM): Pill => ({ id: name, name, simpleName: name.split('.')[2], type: MEASURE, aggregation });
const calculate = (dataset: Dataset, chartType: ChartType, shelves: Partial<WidgetState['shelves']>, filters: Pill[] = [], dates: string[] = []) => processWidgetData(dataset.getRows(), {
    id: 'w', title: '', chartType, displayMode: 'chart', shelves: { rows: [], columns: [], values: [], filters: [], ...shelves }, subtotalSettings: { rows: true, columns: true, grandTotal: true },
} as WidgetState, filters, null, [], undefined, dates) as any;
const single = (dataset: Dataset, name: string, aggregation = SUM, filters: Pill[] = []) => calculate(dataset, ChartType.KPI, { values: [pill(name, aggregation)] }, filters).primaryValue.value;

describe('totals over a join', () => {
    const dataset = join([orders, managers], [link(orders, managers)]);

    it('counts a repeated row once, for every aggregation, and leaves the other side as it was', () => {
        expect(dataset.getRows()).toHaveLength(4);
        expect(single(dataset, 'managers.csv.Target')).toBe(300);
        expect(single(dataset, 'managers.csv.Target', AVERAGE)).toBe(150);
        expect(single(dataset, 'managers.csv.Manager', COUNT)).toBe(2);
        expect(single(dataset, 'orders.csv.Sales')).toBe(60);
        expect(single(dataset, 'orders.csv.Sales', COUNT)).toBe(4);
    });

    it('gives both sides their own total when both are repeated, also through a third source', () => {
        const all = join([orders, managers, offices], [link(orders, managers), link(orders, offices)]);
        expect(all.getRows()).toHaveLength(6);
        expect([single(all, 'orders.csv.Sales'), single(all, 'managers.csv.Target'), single(all, 'offices.csv.Rent')]).toEqual([60, 300, 7]);
        const viaManagers = join([orders, managers, offices], [link(managers, offices), link(managers, orders)]);
        expect([single(viaManagers, 'orders.csv.Sales'), single(viaManagers, 'managers.csv.Target'), single(viaManagers, 'offices.csv.Rent')]).toEqual([60, 300, 7]);
    });

    it('counts rows without a match on the side that has them, and not on the other', () => {
        const full = join([orders, managers], [link(orders, managers, 'full')]);
        expect(full.getRows()).toHaveLength(6);
        expect([single(full, 'orders.csv.Sales'), single(full, 'orders.csv.Sales', COUNT)]).toEqual([67, 5]);
        expect([single(full, 'managers.csv.Target'), single(full, 'managers.csv.Target', COUNT)]).toEqual([700, 3]);
        const left = join([orders, managers], [link(orders, managers, 'left')]);
        expect(single(left, 'managers.csv.Target', COUNT)).toBe(2);
    });

    it('counts once per group and once in the total of a table, and after a filter', () => {
        const table = calculate(dataset, ChartType.TABLE, { rows: [pill('orders.csv.Product')], columns: [pill('managers.csv.Manager')], values: [pill('managers.csv.Target')] });
        const byProduct = Object.fromEntries(table.rows.map(({ values }: any) => [values['orders.csv.Product'], values['managers.csv.Target|grand_total']]));
        expect(byProduct).toEqual({ Desk: 100, Lamp: 300, 'Grand total': 300 });
        const onlyLamps = { ...pill('orders.csv.Product'), filter: { condition: FilterCondition.IS_ONE_OF, values: ['Desk'] } };
        expect(single(dataset, 'managers.csv.Target', SUM, [onlyLamps])).toBe(100);
    });

    it('gives the same in every chart', () => {
        const [rows, values] = [[pill('managers.csv.Manager')], [pill('managers.csv.Target')]];
        for (const chart of [ChartType.BAR, ChartType.PIE]) expect(calculate(dataset, chart, { rows, values }).datasets[0].data).toEqual([200, 100]);
        expect(calculate(dataset, ChartType.BAR, { rows, columns: [pill('orders.csv.Product')], values }).datasets.map((d: any) => d.data)).toEqual([[null, 100], [200, 100]]);
        expect(calculate(dataset, ChartType.BAR, { rows, values: [pill('managers.csv.Target', PERCENT_OF_TOTAL)] }).datasets[0].data).toEqual([200 / 300, 100 / 300]);
        expect(calculate(dataset, ChartType.TREEMAP, { rows, values }).datasets[0].data.map((d: any) => d.value).sort()).toEqual([100, 200]);
        expect(calculate(dataset, ChartType.HEATMAP, { rows, columns: [pill('orders.csv.Product')], values }).data).toEqual([[null, 200], [100, 100]]);
        expect(calculate(dataset, ChartType.GAUGE, { values }).datasets[0].data).toEqual([300]);
        expect(calculate(dataset, ChartType.BOXPLOT, { values }).datasets[0].data[0]).toMatchObject({ min: 100, median: 150, max: 200 });
        expect(calculate(dataset, ChartType.SCATTER, { columns: values, rows: values }).datasets[0].data).toHaveLength(2);
    });

    it('still counts once when dates are grouped by month', () => {
        const chart = calculate(dataset, ChartType.LINE, { rows: [{ ...pill('orders.csv.Day'), type: DATETIME, dateGrain: 'year' }], values: [pill('managers.csv.Target'), pill('orders.csv.Sales')] });
        expect(chart.datasets.map((d: any) => d.data)).toEqual([[300], [60]]);
    });

    it('shows no trend for a number that the dates do not belong to', () => {
        const trend = (name: string) => calculate(dataset, ChartType.KPI, { values: [pill(name)] }, [], ['orders.csv.Day']).trend;
        expect(trend('managers.csv.Target')).toBeUndefined();
        expect(trend('orders.csv.Sales')).toMatchObject({ previous: { value: 15 }, current: { value: 45 } });
    });

    it('gives findings and models a table without repeats', () => {
        const [main, own] = dataset.getTables();
        expect(main.fields.measures.map(f => f.name)).toEqual(['orders.csv.Sales']);
        expect(own.fields.measures.map(f => f.name)).toEqual(['managers.csv.Target']);
        expect(own.rows.map(row => row['managers.csv.Target'])).toEqual([100, 200]);
        expect(dataset.getTableFor('managers.csv.Target')).toBe(own);
        expect(dataset.getTableFor('orders.csv.Sales')).toBe(main);
    });

    it('stays quick with 100,000 rows', () => {
        const many = source('orders.csv', { Region: DIMENSION, Sales: MEASURE }, Array.from({ length: 100_000 }, (_unused, i) => [`R${i % 500}`, 1]));
        const few = source('managers.csv', { Region: DIMENSION, Target: MEASURE }, Array.from({ length: 500 }, (_unused, i) => [`R${i}`, 10]));
        const big = join([many, few], [link(many, few)]);
        big.getRows();
        const start = performance.now();
        expect([single(big, 'managers.csv.Target'), single(big, 'orders.csv.Sales')]).toEqual([5000, 100_000]);
        expect(performance.now() - start).toBeLessThan(500);
    });
});

describe('fields with the same name', () => {
    const labels = (dataset: Dataset) => [...dataset.fields.dimensions, ...dataset.fields.measures].map(f => f.simpleName);

    it('says the source only where two sources share a name', () => {
        expect(labels(join([orders, managers], [link(orders, managers)]))).toEqual(['Day', 'Region (orders)', 'Product', 'Region (managers)', 'Manager', 'Sales', 'Target']);
        expect(labels(join([orders, managers], []))).toEqual(['Day', 'Region', 'Product', 'Sales']);
    });

    it('keeps the full source name when the short ones are the same', () => {
        const other = { ...managers, id: 'orders.xlsx', name: 'orders.xlsx' };
        expect(labels(join([orders, other], [link(orders, other)]))).toContain('Region (orders.xlsx)');
    });

    it('uses the clear name in a widget made before the join', () => {
        const dataset = join([orders, managers], [link(orders, managers)]);
        const table = calculate(dataset, ChartType.TABLE, { rows: [pill('orders.csv.Region'), pill('managers.csv.Region')], values: [pill('orders.csv.Sales')] });
        expect(table.headerRows[0].map((cell: any) => cell.label)).toEqual(['Region (orders)', 'Region (managers)', 'Sales']);
    });
});
