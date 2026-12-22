import { AggregationType } from '../types';

/** Running totals for one group and one measure. Every aggregation falls out of a single pass. */
export interface Accumulator {
    rows: number;
    count: number;
    sum: number;
    min: number;
    max: number;
}

export const createAccumulator = (): Accumulator => ({ rows: 0, count: 0, sum: 0, min: Infinity, max: -Infinity });

export const accumulate = (acc: Accumulator, value: unknown): void => {
    acc.rows++;
    if (typeof value !== 'number' || !isFinite(value)) return;
    acc.count++;
    acc.sum += value;
    if (value < acc.min) acc.min = value;
    if (value > acc.max) acc.max = value;
};

export const resolveAggregate = (acc: Accumulator | undefined, agg: AggregationType, grandTotal = 0): number | null => {
    if (agg === AggregationType.COUNT) return acc?.rows ?? 0;
    if (!acc || acc.count === 0) return null;
    switch (agg) {
        case AggregationType.SUM: return acc.sum;
        case AggregationType.AVERAGE: return acc.sum / acc.count;
        case AggregationType.MIN: return acc.min;
        case AggregationType.MAX: return acc.max;
        case AggregationType.PERCENT_OF_TOTAL: return grandTotal ? acc.sum / grandTotal : null;
        default: return null;
    }
};

const pad = (n: number) => String(n).padStart(2, '0');

/** Dates are compared by identity in JS, so they need a plain value before they can be grouped or matched. */
export const formatDateKey = (date: Date): string => {
    if (isNaN(date.getTime())) return 'Invalid date';
    const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    const hasTime = date.getHours() || date.getMinutes() || date.getSeconds();
    return hasTime ? `${day} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}` : day;
};

export const toGroupValue = (value: any): any => (value instanceof Date ? formatDateKey(value) : value);
