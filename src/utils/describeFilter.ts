import { FieldType, FilterCondition, Pill } from './types';

const DATE_WORDS: Partial<Record<FilterCondition, string>> = {
    [FilterCondition.GREATER_THAN_OR_EQUAL]: 'is on or after',
    [FilterCondition.LESS_THAN_OR_EQUAL]: 'is on or before',
};

export const conditionLabel = (condition: FilterCondition, type: FieldType): string => (type === FieldType.DATETIME && DATE_WORDS[condition]) || condition;

const isEmpty = (value: any) => value === undefined || value === null || value === '';

/** What a filter keeps, in the same words on every screen. Empty while nothing is filled in. */
export const describeFilter = ({ filter, type }: Pill): string => {
    if (!filter?.values || filter.values.every(isEmpty)) return '';
    const { condition, values } = filter;
    if (condition === FilterCondition.BETWEEN) {
        const [from, to] = values;
        if (isEmpty(from)) return `${conditionLabel(FilterCondition.LESS_THAN_OR_EQUAL, type)} ${to}`;
        if (isEmpty(to)) return `${conditionLabel(FilterCondition.GREATER_THAN_OR_EQUAL, type)} ${from}`;
        return `${condition} ${from} and ${to}`;
    }
    return `${conditionLabel(condition, type)} ${values.length > 2 ? `${values.length} values` : values.join(', ')}`;
};
