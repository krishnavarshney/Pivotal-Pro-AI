import { AggregationType, Pill } from '../types';
import { quantile } from './shapes';

/** The words for each way to sum up a field: in the menu, and together with the name of the field. */
export const AGGREGATIONS: Record<AggregationType, { menu: string; label: (name: string) => string }> = {
    [AggregationType.SUM]: { menu: 'Total', label: name => `Total ${name}` },
    [AggregationType.AVERAGE]: { menu: 'Average', label: name => `Average ${name}` },
    [AggregationType.MEDIAN]: { menu: 'Median', label: name => `Median ${name}` },
    [AggregationType.COUNT]: { menu: 'Number of rows', label: name => `Rows (${name})` },
    [AggregationType.COUNT_UNIQUE]: { menu: 'Unique values', label: name => `Unique ${name}` },
    [AggregationType.MIN]: { menu: 'Lowest', label: name => `Lowest ${name}` },
    [AggregationType.MAX]: { menu: 'Highest', label: name => `Highest ${name}` },
    [AggregationType.PERCENT_OF_TOTAL]: { menu: 'Share of total', label: name => `Share of ${name}` },
};

/** Counting works on any field. Everything else needs numbers. */
export const isCounting = (aggregation: AggregationType) => aggregation === AggregationType.COUNT || aggregation === AggregationType.COUNT_UNIQUE;

/** Where nothing happened the total is 0, and the average is unknown. */
export const isZeroWhenEmpty = (aggregation: AggregationType) => isCounting(aggregation) || aggregation === AggregationType.SUM || aggregation === AggregationType.PERCENT_OF_TOTAL;

/** Running totals for one group and one measure. Every aggregation falls out of a single pass. */
export interface Accumulator {
    rows: number;
    count: number;
    sum: number;
    min: number;
    max: number;
    /** Source rows counted already. Only kept where a join repeats them. */
    seen?: Set<unknown>;
    /** Only kept for a field that asks for unique values or a median, because they grow with the rows. */
    unique?: Set<unknown>;
    numbers?: number[];
}

/** A field to add up, and how a join treats the source it comes from. */
export type CountedPill = Pill & { rowId?: symbol; isRepeated?: boolean; readFrom?: string };

export const createAccumulator = (): Accumulator => ({ rows: 0, count: 0, sum: 0, min: Infinity, max: -Infinity });

export const accumulate = (acc: Accumulator, value: unknown): void => {
    acc.rows++;
    if (typeof value !== 'number' || !isFinite(value)) return;
    acc.count++;
    acc.sum += value;
    if (value < acc.min) acc.min = value;
    if (value > acc.max) acc.max = value;
};

/** Adds one field of a joined row. A manager with 20 orders is in 20 of them, and their target still counts once. */
export const accumulateField = (acc: Accumulator, row: Record<any, any>, { name, rowId, isRepeated, aggregation, readFrom }: CountedPill): void => {
    if (rowId) {
        const id = row[rowId as any];
        if (id === undefined) return;
        if (isRepeated) {
            if (acc.seen?.has(id)) return;
            (acc.seen ??= new Set()).add(id);
        }
    }
    const value = row[name];
    accumulate(acc, value);
    if (aggregation === AggregationType.COUNT_UNIQUE) {
        // A date on the axis is its period by now, and the days in it are still to be counted
        const own = toGroupValue((readFrom && row[readFrom]) ?? value);
        if (own !== undefined && own !== null && own !== '') (acc.unique ??= new Set()).add(own);
    } else if (aggregation === AggregationType.MEDIAN && typeof value === 'number' && isFinite(value)) {
        (acc.numbers ??= []).push(value);
    }
};

export const resolveAggregate = (acc: Accumulator | undefined, agg: AggregationType, grandTotal = 0): number | null => {
    if (agg === AggregationType.COUNT) return acc?.rows ?? 0;
    if (agg === AggregationType.COUNT_UNIQUE) return acc?.unique?.size ?? 0;
    if (!acc || acc.count === 0) return null;
    switch (agg) {
        case AggregationType.SUM: return acc.sum;
        case AggregationType.AVERAGE: return acc.sum / acc.count;
        case AggregationType.MEDIAN: return acc.numbers ? quantile(Float64Array.from(acc.numbers).sort(), 0.5) : null;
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
