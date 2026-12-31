import _ from 'lodash';
import { AggregationType, DateGrain } from '../types';
import { Accumulator, accumulateField, CountedPill, createAccumulator, resolveAggregate, toGroupValue } from './aggregation';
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
/** How far from usual data may start or end in a period. A grain that is not listed always counts. */
const SLACK: Partial<Record<DateGrain, number>> = { hour: 600_000, day: DAY / 12, week: DAY, month: 2 * DAY, quarter: 2 * DAY, year: 2 * DAY };

/** Long enough to end part way when the dates have no times. */
const IS_LONG = (grain: DateGrain) => grain === 'week' || Boolean(MONTHS[grain]);

/** Without times, a day or an hour has nothing that could be cut off. */
const slackOf = (grain: DateGrain, timed: boolean) => (IS_LONG(grain) || timed ? SLACK[grain] : undefined);

/** Time from the start of the period to the date, in whole days for months and longer. */
const offsetIn = (grain: DateGrain, period: string, date: string) => toTime(toPeriod(date, IS_LONG(grain) ? 'day' : 'minute')) - toTime(period);

type Found = [string, { first: string; last: string }][];

const medianOf = (values: number[]): number => {
    const sorted = _.sortBy(values);
    return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.ceil((sorted.length - 1) / 2)]) / 2;
};

/** Data that starts part way into a period would make the next one look like a jump. */
const startsInTime = (grain: DateGrain, periods: Found, timed: boolean): boolean => {
    const slack = slackOf(grain, timed);
    if (slack === undefined || periods.length < 2) return true;
    const [start, ...later] = periods.map(([period, { first }]) => offsetIn(grain, period, first));
    return start <= medianOf(later) + slack;
};

/** Half a month against a full month looks like a crash, so the last period must reach as far as is usual. */
const isComplete = (grain: DateGrain, periods: Found, timed: boolean): boolean => {
    const slack = slackOf(grain, timed);
    if (slack === undefined || periods.length < 2) return true;
    const offsets = periods.map(([period, { last }]) => offsetIn(grain, period, last));
    const reached = offsets.pop()!;
    let usual = medianOf(offsets);
    const months = MONTHS[grain];
    if (months) {
        const start = toTime(periods[periods.length - 1][0]);
        const end = new Date(start);
        end.setUTCMonth(end.getUTCMonth() + months);
        // February ends before the day other months usually reach
        usual = Math.min(usual, end.getTime() - start - DAY);
    }
    return reached >= usual - slack;
};

/** The first or last period, when the data covers only part of it. Such a period looks lower than it is. */
export const findPartial = (dates: any[], grain: DateGrain): Set<string> => {
    const groups = new Map<string, { first: string; last: string }>();
    let timed = false;
    for (const date of dates) {
        if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(date)) continue;
        timed ||= date.length > 10;
        const period = toPeriod(date, grain);
        const group = groups.get(period);
        if (!group) groups.set(period, { first: date, last: date });
        else if (date < group.first) group.first = date;
        else if (date > group.last) group.last = date;
    }
    const found = _.sortBy(Array.from(groups), ([period]) => period);
    const partial = new Set<string>();
    if (found.length < 2) return partial;
    if (!startsInTime(grain, found, timed)) partial.add(found[0][0]);
    if (!isComplete(grain, found, timed)) partial.add(found[found.length - 1][0]);
    return partial;
};

const GRAINS: DateGrain[] = ['minute', 'hour', 'day', 'month', 'quarter', 'year'];

/** 'longer' when longer periods may still give an answer, null when none would be honest. */
const trendBy = (grain: DateGrain, rows: Row[], dates: any[], value: CountedPill, timed: boolean): Trend | 'longer' | null => {
    const groups = new Map<string, { acc: Accumulator; first: string; last: string }>();
    rows.forEach((row, i) => {
        const date = dates[i];
        if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(date)) return;
        const period = toPeriod(date, grain);
        let group = groups.get(period);
        if (!group) groups.set(period, (group = { acc: createAccumulator(), first: date, last: date }));
        if (date < group.first) group.first = date;
        if (date > group.last) group.last = date;
        accumulateField(group.acc, row, value);
    });

    const found = _.sortBy(Array.from(groups), ([period]) => period);
    const complete = fillPeriods(found.map(([period]) => period), grain)
        .slice(startsInTime(grain, found, timed) ? 0 : 1, isComplete(grain, found, timed) ? undefined : -1);
    // Mostly empty periods, also when they are the last, mean the data is recorded less often than this
    if (complete.filter(period => groups.has(period)).length * 2 < complete.length) return 'longer';

    // No rows can mean a day off or not recorded: a 0 on the line, but never compared
    const periods = _.dropRightWhile(complete, period => !groups.has(period));
    const isSum = value.aggregation === AggregationType.SUM || value.aggregation === AggregationType.COUNT;
    const points = periods.map(period => {
        const group = groups.get(period);
        return { period, value: !group && isSum ? 0 : resolveAggregate(group?.acc, value.aggregation) };
    });

    for (let i = points.length - 1; i > 0; i--) {
        const [previous, current] = [points[i - 1], points[i]];
        // Before the values, so that averages stop at the same gap as sums
        // A longer period would hide a missing month in a smaller total, while a closed day is part of any month
        if (!groups.has(previous.period)) return MONTHS[grain] ? null : 'longer';
        if (previous.value === null || current.value === null) continue;
        return {
            grain, points,
            current: { period: current.period, value: current.value },
            previous: { period: previous.period, value: previous.value },
            change: previous.value === 0 ? null : (current.value - previous.value) / Math.abs(previous.value),
        };
    }
    return 'longer';
};

export const findTrend = (rows: Row[], dateField: string, value: CountedPill): Trend | null => {
    if (value.aggregation === AggregationType.PERCENT_OF_TOTAL) return null;
    const dates = rows.map(row => toGroupValue(row[dateField]));
    const suggested = GRAINS.indexOf(suggestGrain(dates));
    if (suggested < 0) return null;
    // Midnight is stored without a time, so one time anywhere means the dates carry times
    const timed = dates.some(date => typeof date === 'string' && date.length > 10);
    // The length of the data suggests a period. How often it has rows may call for a longer one.
    for (const grain of GRAINS.slice(suggested)) {
        const trend = trendBy(grain, rows, dates, value, timed);
        if (trend !== 'longer') return trend;
    }
    return null;
};

const BAD_WHEN_RISING = /\b(costs?|expenses?|spend(ing)?|refund(s|ed)?|return(s|ed)?(?! on\b)|churn(ed)?|defects?|errors?|delay(s|ed)?|complaints?)\b/i;

/** Read from the words of the field name. The widget can overrule it. */
export const isRiseGood = (name: string): boolean => !BAD_WHEN_RISING.test(_.words(name).join(' '));
