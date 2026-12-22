import { Pill, FilterCondition, FilterConfig } from '../types';
import { toGroupValue } from './aggregation';
import { grainOf, toPeriod } from './periods';

type Row = { [key: string]: any };
const isBlank = (value: any) => value === undefined || value === null || value === '';

/** A condition nobody filled in yet filters nothing. */
const isFilledIn = ({ condition, values }: FilterConfig) =>
    condition === FilterCondition.IS_ONE_OF || condition === FilterCondition.IS_NOT_ONE_OF ? values.length > 0 : values.some(v => !isBlank(v));

type Predicate = (value: any) => boolean;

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
    switch (condition) {
        case FilterCondition.IS_ONE_OF: return isOneOf(values);
        case FilterCondition.IS_NOT_ONE_OF: {
            const matches = isOneOf(values);
            return v => !matches(v);
        }
        case FilterCondition.EQUALS: return v => v == first;
        case FilterCondition.NOT_EQUALS: return v => v != first;
        case FilterCondition.GREATER_THAN: return v => v > first;
        case FilterCondition.LESS_THAN: return v => v < first;
        case FilterCondition.GREATER_THAN_OR_EQUAL: return v => v >= first;
        case FilterCondition.LESS_THAN_OR_EQUAL: return v => v <= first;
        case FilterCondition.BETWEEN: return v => (isBlank(first) || v >= first) && (isBlank(values[1]) || v <= values[1]);
        case FilterCondition.CONTAINS: return v => String(v).toLowerCase().includes(text);
        case FilterCondition.DOES_NOT_CONTAIN: return v => !String(v).toLowerCase().includes(text);
        case FilterCondition.STARTS_WITH: return v => String(v).toLowerCase().startsWith(text);
        case FilterCondition.ENDS_WITH: return v => String(v).toLowerCase().endsWith(text);
        default: return null;
    }
};

/** Date columns are compared on a timeline for ranges, and by their displayed text for everything else. */
const createDatePredicate = (condition: FilterCondition, values: any[]): ((value: Date) => boolean) => {
    const start = new Date(values[0]).getTime();
    switch (condition) {
        case FilterCondition.BETWEEN: {
            const end = new Date(values[1]).getTime();
            if (isBlank(values[0])) return v => v.getTime() <= end;
            if (isBlank(values[1])) return v => v.getTime() >= start;
            return v => v.getTime() >= start && v.getTime() <= end;
        }
        case FilterCondition.GREATER_THAN: return v => v.getTime() > start;
        case FilterCondition.LESS_THAN: return v => v.getTime() < start;
        case FilterCondition.GREATER_THAN_OR_EQUAL: return v => v.getTime() >= start;
        case FilterCondition.LESS_THAN_OR_EQUAL: return v => v.getTime() <= start;
        default: {
            const matches = createPredicate(condition, values);
            return v => !matches || matches(toGroupValue(v));
        }
    }
};

export const applyFilters = <T extends Row>(data: T[], filters: Pill[]): T[] => {
    const active = filters
        .filter(pill => pill.filter?.values && isFilledIn(pill.filter))
        .map(({ name, filter }) => ({
            name,
            matches: createPredicate(filter!.condition, filter!.values),
            matchesDate: createDatePredicate(filter!.condition, filter!.values),
        }));
    if (active.length === 0) return data;

    return data.filter(row => active.every(({ name, matches, matchesDate }) => {
        const value = row[name];
        if (value === undefined || value === null) return false;
        if (value instanceof Date) return matchesDate(value);
        return !matches || matches(value);
    }));
};
