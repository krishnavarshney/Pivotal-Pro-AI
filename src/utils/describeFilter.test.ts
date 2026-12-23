import { expect, it } from 'vitest';
import { describeFilter } from './describeFilter';
import { FieldType, FilterCondition, Pill } from './types';

const words = (type: FieldType, condition: FilterCondition, values: any[]) => describeFilter({ type, filter: { condition, values } } as Pill);

it('says what a filter keeps, also when one side is open', () => {
    expect(words(FieldType.DATETIME, FilterCondition.BETWEEN, ['2024-01-01', '2024-03-31'])).toBe('is between 2024-01-01 and 2024-03-31');
    expect(words(FieldType.DATETIME, FilterCondition.BETWEEN, ['2024-01-01', null])).toBe('is on or after 2024-01-01');
    expect(words(FieldType.MEASURE, FilterCondition.BETWEEN, [null, 0])).toBe('<= 0');
    expect(words(FieldType.DIMENSION, FilterCondition.IS_ONE_OF, ['a', 'b', 'c'])).toBe('is one of 3 values');
    expect(words(FieldType.DIMENSION, FilterCondition.CONTAINS, [''])).toBe('');
});
