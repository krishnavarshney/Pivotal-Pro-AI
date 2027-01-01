import { expect, it } from 'vitest';
import { suggestCharts } from './chartShelves';
import { ChartType, FieldType, WidgetState } from './types';

const { DIMENSION: name, MEASURE: number, DATETIME: date } = FieldType;
const suggest = (shelves: Record<string, FieldType[]>) =>
    suggestCharts({ shelves: Object.fromEntries(Object.entries(shelves).map(([id, types]) => [id, types.map((type, i) => ({ type, name: `${id}${i}` }))])) } as unknown as WidgetState);

it.each([
    [{ values: [number] }, ChartType.KPI],
    [{ rows: [name] }, ChartType.TABLE],
    [{ rows: [name], values: [number] }, ChartType.BAR],
    [{ rows: [name], values: [name] }, ChartType.BAR],
    [{ columns: [date], values: [number] }, ChartType.LINE],
    [{ rows: [name], filters: [date] }, ChartType.TABLE],
])('puts the chart that fits %j first: %s', (shelves, best) => {
    expect(suggest(shelves as any)[0]).toBe(best);
    expect(suggest(shelves as any).length).toBeLessThanOrEqual(4);
});
