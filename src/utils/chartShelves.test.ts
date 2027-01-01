import { expect, it } from 'vitest';
import { switchChartType } from './chartShelves';
import { AggregationType, ChartType, FieldType, Pill, WidgetState } from './types';

const pill = (name: string, type: FieldType): Pill => ({ id: name, name, simpleName: name, type, aggregation: AggregationType.SUM });
const [region, sales, quantity] = [pill('Region', FieldType.DIMENSION), pill('Sales', FieldType.MEASURE), pill('Quantity', FieldType.MEASURE)];
const bar = { chartType: ChartType.BAR, shelves: { rows: [region], columns: [], values: [sales, quantity], filters: [] } } as unknown as WidgetState;
const names = ({ shelves }: WidgetState) => Object.fromEntries(Object.entries(shelves).map(([shelf, pills]) => [shelf, pills!.map(p => p.name).join()]));

it('puts two measures on the axes of a scatter plot, and back', () => {
    const scatter = switchChartType(bar, ChartType.SCATTER);
    expect(names(scatter)).toMatchObject({ columns: 'Sales', rows: 'Quantity', category: 'Region' });
    expect(names(switchChartType(scatter, ChartType.LINE))).toMatchObject({ columns: '', rows: 'Region', category: '' });
    expect(switchChartType(scatter, ChartType.LINE).shelves.values.map(p => p.name).sort()).toEqual(['Quantity', 'Sales']);
});

it('gives the second measure its own axis, and back', () => {
    const dual = switchChartType(bar, ChartType.DUAL_AXIS);
    expect(names(dual)).toMatchObject({ values: 'Sales', values2: 'Quantity' });
    expect(names(switchChartType(dual, ChartType.BAR))).toMatchObject({ values: 'Sales,Quantity', values2: '' });
});

it('does not turn a count of customers into a group on the way to a scatter plot and back', () => {
    const counted = { ...bar, shelves: { ...bar.shelves, values: [sales, quantity, { ...pill('Customer', FieldType.DIMENSION), aggregation: AggregationType.COUNT_UNIQUE }] } };
    const scatter = switchChartType(counted, ChartType.SCATTER);
    expect(names(scatter)).toMatchObject({ category: 'Region' });
    expect(names(switchChartType(scatter, ChartType.BAR))).toMatchObject({ rows: 'Region' });
});
