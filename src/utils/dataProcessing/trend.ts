import _ from 'lodash';
import { AggregationType, DateGrain, Pill } from '../types';
import { Accumulator, accumulate, createAccumulator, resolveAggregate, toGroupValue } from './aggregation';
import { fillPeriods, suggestGrain, toPeriod, toTime } from './periods';

type Row = Record<string, any>;

export interface Trend {
    grain: DateGrain;
    points: { period: string; value: number | null }[];   // complete periods only, oldest first, gaps filled
    current: { period: string; value: number };
    previous: { period: string; value: number };
    /** (current - previous) / |previous|, or null when previous is 0 */
    change: number | null;
}

const DAY = 86_400_000;
const MONTHS: Partial<Record<DateGrain, number>> = { month: 1, quarter: 3, year: 12 };

/** Days from the start of the period to the date. */
const dayOf = (period: string, date: string) => (toTime(toPeriod(date, 'day')) - toTime(period)) / DAY;

type Found = [string, { first: string; last: string }][];

const medianOf = (values: number[]): number => {
    const sorted = _.sortBy(values);
    return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.ceil((sorted.length - 1) / 2)]) / 2;
};

/** Data that starts part way into a period would make the next one look like a jump. */
const startsInTime = (grain: DateGrain, periods: Found): boolean => {
    if (!MONTHS[grain] || periods.length < 2) return true;
    const [start, ...later] = periods.map(([period, { first }]) => dayOf(period, first));
    return start <= medianOf(later) + 2;
};

/** Half a month against a full month looks like a crash, so the last period must reach as far as is usual. */
const isComplete = (grain: DateGrain, periods: Found): boolean => {
    const months = MONTHS[grain];
    if (!months || periods.length < 2) return true;
    const offsets = periods.map(([period, { last }]) => dayOf(period, last));
    const reached = offsets.pop()!;
    const start = toTime(periods[periods.length - 1][0]);
    const end = new Date(start);
    end.setUTCMonth(end.getUTCMonth() + months);
    // February ends before the day other months usually reach
    return reached >= Math.min(medianOf(offsets), (end.getTime() - start) / DAY - 1) - 2;
};

const GRAINS: DateGrain[] = ['minute', 'hour', 'day', 'month', 'quarter', 'year'];

const trendBy = (grain: DateGrain, rows: Row[], dates: any[], value: Pill): Trend | null => {
    const groups = new Map<string, { acc: Accumulator; first: string; last: string }>();
    rows.forEach((row, i) => {
        const date = dates[i];
        if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(date)) return;
        const period = toPeriod(date, grain);
        let group = groups.get(period);
        if (!group) groups.set(period, (group = { acc: createAccumulator(), first: date, last: date }));
        if (date < group.first) group.first = date;
        if (date > group.last) group.last = date;
        accumulate(group.acc, row[value.name]);
    });

    const found = _.sortBy(Array.from(groups), ([period]) => period);
    let periods = fillPeriods(found.map(([period]) => period), grain);
    if (!isComplete(grain, found)) periods = periods.slice(0, periods.indexOf(found[found.length - 1][0]));
    if (!startsInTime(grain, found)) periods = periods.slice(1);
    // Mostly empty periods mean the data is recorded less often than this
    if (periods.filter(period => groups.has(period)).length * 2 < periods.length) return null;

    const isSum = value.aggregation === AggregationType.SUM || value.aggregation === AggregationType.COUNT;
    const points = periods.map(period => {
        const group = groups.get(period);
        return { period, value: !group && isSum ? 0 : resolveAggregate(group?.acc, value.aggregation) };
    });

    for (let i = points.length - 1; i > 0; i--) {
        const [previous, current] = [points[i - 1], points[i]];
        if (previous.value === null || current.value === null) continue;
        // A day or less without rows is a day off or a gap, not a 0 to rise from
        if (!MONTHS[grain] && !groups.has(previous.period)) return null;
        return {
            grain, points,
            current: { period: current.period, value: current.value },
            previous: { period: previous.period, value: previous.value },
            change: previous.value === 0 ? null : (current.value - previous.value) / Math.abs(previous.value),
        };
    }
    return null;
};

export const findTrend = (rows: Row[], dateField: string, value: Pill): Trend | null => {
    if (value.aggregation === AggregationType.PERCENT_OF_TOTAL) return null;
    const dates = rows.map(row => toGroupValue(row[dateField]));
    const suggested = GRAINS.indexOf(suggestGrain(dates));
    if (suggested < 0) return null;
    // The length of the data suggests a period. How often it has rows may call for a longer one.
    for (const grain of GRAINS.slice(suggested)) {
        const trend = trendBy(grain, rows, dates, value);
        if (trend) return trend;
    }
    return null;
};

const BAD_WHEN_RISING = /\b(costs?|expenses?|spend(ing)?|refund(s|ed)?|return(s|ed)?(?! on\b)|churn(ed)?|defects?|errors?|delay(s|ed)?|complaints?)\b/i;

/** Read from the words of the field name. The widget can overrule it. */
export const isRiseGood = (name: string): boolean => !BAD_WHEN_RISING.test(_.words(name).join(' '));
