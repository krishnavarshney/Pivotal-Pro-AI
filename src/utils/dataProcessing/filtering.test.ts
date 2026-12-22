import { expect, it } from 'vitest';
import { AggregationType, FieldType, FilterCondition, Pill } from '../types';
import { applyFilters } from './filtering';

const rows = [{ n: 1, t: 'Ann' }, { n: 5, t: 'Bo' }, { n: null, t: 'Cy' }];
const count = (name: string, condition: FilterCondition, values: any[]) => {
    const pill: Pill = { id: '1', name, simpleName: name, type: FieldType.MEASURE, aggregation: AggregationType.SUM, filter: { condition, values } };
    return applyFilters(rows, [pill]).length;
};

it('filters nothing until the condition is filled in', () => {
    expect(count('n', FilterCondition.GREATER_THAN, [undefined])).toBe(3);
    expect(count('t', FilterCondition.CONTAINS, [''])).toBe(3);
    expect(count('t', FilterCondition.IS_ONE_OF, [])).toBe(3);
});

it('leaves a missing end of a range open, and accepts zero', () => {
    expect(count('n', FilterCondition.BETWEEN, [2, undefined])).toBe(1);
    expect(count('n', FilterCondition.BETWEEN, [undefined, 2])).toBe(1);
    expect(count('n', FilterCondition.GREATER_THAN, [0])).toBe(2);
    expect(count('t', FilterCondition.IS_ONE_OF, ['Bo', 'Cy'])).toBe(2);
});
