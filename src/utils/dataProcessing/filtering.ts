import { Pill, FilterCondition, FilterConfig, FilterRowsPayload } from '../types';
import { formatDateKey, toGroupValue } from './aggregation';
import { grainOf, toPeriod } from './periods';

type Row = { [key: string]: any };
const isBlank = (value: any) => value === undefined || value === null || value === '';

/** A condition nobody filled in yet filters nothing. */
const isFilledIn = ({ condition, values }: FilterConfig) =>
    condition === FilterCondition.IS_ONE_OF || condition === FilterCondition.IS_NOT_ONE_OF ? values.length > 0 : values.some(v => !isBlank(v));

export const hasCondition = ({ filter }: Pill): boolean => Boolean(filter?.values && isFilledIn(filter));

type Predicate = (value: any) => boolean;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** Dates are text in the rows. A limit that is a day covers that whole day, also when the rows have a time. */
const toComparable = (limit: any): { limit: any; read: (value: any) => any } => {
    const text = limit instanceof Date ? formatDateKey(limit) : limit;
    return { limit: text, read: typeof text === 'string' && DAY.test(text) ? value => (typeof value === 'string' ? value.slice(0, 10) : value) : value => value };
};

/** Matches exact values, and dates against the period they fall in: "2016-03-08" is one of ["2016-03"]. */
const isOneOf = (values: any[]): Predicate => {
    const set = new Set(values.map(toGroupValue));
    const grains = [...new Set(values.map(grainOf))].filter(grain => grain !== null);
    if (grains.length === 0) return value => set.has(value);
    return value => set.has(value) || grains.some(grain => set.has(toPeriod(value, grain)));
};

export const isInGroup = (name: string, value: any): ((row: Row) => boolean) => {
    const matches = isOneOf([value]);
    return row => matches(toGroupValue(row[name]));
};

/** Builds the check once per filter, so the per-row work is a single function call. */
const createPredicate = (condition: FilterCondition, values: any[]): Predicate | null => {
    const first = values[0];
    const text = String(first).toLowerCase();
    const from = toComparable(first);
    switch (condition) {
        case FilterCondition.IS_ONE_OF: return isOneOf(values);
        case FilterCondition.IS_NOT_ONE_OF: {
            const matches = isOneOf(values);
            return v => !matches(v);
        }
        case FilterCondition.EQUALS: return v => v == first;
        case FilterCondition.NOT_EQUALS: return v => v != first;
        case FilterCondition.GREATER_THAN: return v => from.read(v) > from.limit;
        case FilterCondition.LESS_THAN: return v => from.read(v) < from.limit;
        case FilterCondition.GREATER_THAN_OR_EQUAL: return v => from.read(v) >= from.limit;
        case FilterCondition.LESS_THAN_OR_EQUAL: return v => from.read(v) <= from.limit;
        case FilterCondition.BETWEEN: {
            const to = toComparable(values[1]);
            return v => (isBlank(first) || from.read(v) >= from.limit) && (isBlank(values[1]) || to.read(v) <= to.limit);
        }
        case FilterCondition.CONTAINS: return v => String(v).toLowerCase().includes(text);
        case FilterCondition.DOES_NOT_CONTAIN: return v => !String(v).toLowerCase().includes(text);
        case FilterCondition.STARTS_WITH: return v => String(v).toLowerCase().startsWith(text);
        case FilterCondition.ENDS_WITH: return v => String(v).toLowerCase().endsWith(text);
        default: return null;
    }
};

const IS_NEGATIVE = [FilterCondition.NOT_EQUALS, FilterCondition.DOES_NOT_CONTAIN, FilterCondition.IS_NOT_ONE_OF];

/**
 * For the cleaning step that takes rows out. An empty cell is not "Test", so "keep what is not Test" keeps it.
 * A page filter leaves empty cells out instead: that hides rows, this one would lose them.
 */
export const keepsRow = ({ fieldName, mode, condition, values }: FilterRowsPayload): ((row: Row) => boolean) => {
    if (!isFilledIn({ condition, values })) return () => true;
    const matches = createPredicate(condition, values);
    return row => {
        const value = toGroupValue(row[fieldName]);
        const isMatch = isBlank(value) ? IS_NEGATIVE.includes(condition) : !matches || matches(value);
        return isMatch === (mode === 'keep');
    };
};

export const applyFilters = <T extends Row>(data: T[], filters: Pill[]): T[] => {
    const active = filters
        .filter(hasCondition)
        .map(({ name, filter }) => ({
            name,
            matches: createPredicate(filter!.condition, filter!.values),
        }));
    if (active.length === 0) return data;

    return data.filter(row => active.every(({ name, matches }) => {
        const value = toGroupValue(row[name]);
        if (value === undefined || value === null) return false;
        return !matches || matches(value);
    }));
};
