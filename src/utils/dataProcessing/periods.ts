import { DateGrain } from '../types';

/**
 * Dates are stored as text such as "2016-03-08" or "2016-03-08 14:30", so a period is the start of that text.
 * Quarters and weeks need a form of their own: "2016-Q1" and "2016-W09".
 */
const LENGTHS: Record<Exclude<DateGrain, 'exact' | 'quarter' | 'week'>, number> = { year: 4, month: 7, day: 10, hour: 13, minute: 16 };
const DATE = /^\d{4}-\d{2}-\d{2}/;
const HOURS = 3_600_000;
/** A date typed wrong, such as the year 0201, would otherwise ask for a million empty days. */
const MAX_PERIODS = 20_000;

const DAY = 24 * HOURS;

/** Weeks start on Monday, and the first one of a year is the one with its first Thursday (ISO 8601). */
const findWeek = (day: string): string => {
    const time = Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)));
    const thursday = new Date(time + (3 - ((new Date(time).getUTCDay() + 6) % 7)) * DAY);
    const year = thursday.getUTCFullYear();
    return `${year}-W${String(Math.floor((thursday.getTime() - Date.UTC(year, 0, 1)) / (7 * DAY)) + 1).padStart(2, '0')}`;
};
/** Many rows share a day, and working out its week is slow compared with cutting a text. */
const weeks = new Map<string, string>();
const toWeek = (value: string): string => {
    const day = value.slice(0, 10);
    let week = weeks.get(day);
    if (week === undefined) {
        if (weeks.size > MAX_PERIODS) weeks.clear();
        weeks.set(day, (week = findWeek(day)));
    }
    return week;
};

export const toPeriod = (value: any, grain: DateGrain): any => {
    if (grain === 'exact' || typeof value !== 'string' || !DATE.test(value)) return value;
    if (grain === 'quarter') return `${value.slice(0, 4)}-Q${Math.ceil(Number(value.slice(5, 7)) / 3)}`;
    if (grain === 'week') return toWeek(value);
    // Runs for every row, so the common ones come first
    if (grain === 'month' || grain === 'day' || grain === 'year') return value.slice(0, LENGTHS[grain]);
    // Midnight is stored without a time
    return (value.length === 10 ? `${value} 00:00` : value).slice(0, LENGTHS[grain]).replace('T', ' ');
};

/** Tells which period a value such as "2016-03" stands for. */
export const grainOf = (period: unknown): DateGrain | null => {
    if (typeof period !== 'string') return null;
    if (/^\d{4}-Q[1-4]$/.test(period)) return 'quarter';
    if (/^\d{4}-W\d{2}$/.test(period)) return 'week';
    if (!/^\d{4}(-\d{2}(-\d{2}( \d{2}(:\d{2})?)?)?)?$/.test(period)) return null;
    return (Object.keys(LENGTHS) as (keyof typeof LENGTHS)[]).find(grain => LENGTHS[grain] === period.length) ?? null;
};

export const toTime = (period: string): number => {
    const quarter = /^(\d{4})-Q(\d)$/.exec(period);
    if (quarter) return Date.UTC(Number(quarter[1]), (Number(quarter[2]) - 1) * 3);
    const week = /^(\d{4})-W(\d{2})$/.exec(period);
    if (week) {
        // 4 January is always in the first week
        const start = Date.UTC(Number(week[1]), 0, 4);
        return start - ((new Date(start).getUTCDay() + 6) % 7) * DAY + (Number(week[2]) - 1) * 7 * DAY;
    }
    const [year, month = 1, day = 1, hour = 0, minute = 0] = period.split(/[- :]/).map(Number);
    return Date.UTC(year, month - 1, day, hour, minute);
};

/** Picks the period that gives a readable number of points for the time the data covers. */
export const suggestGrain = (values: Iterable<unknown>): DateGrain => {
    let first = '';
    let last = '';
    for (const value of values) {
        if (typeof value !== 'string' || !DATE.test(value)) continue;
        if (!first || value < first) first = value;
        if (value > last) last = value;
    }
    if (!first) return 'exact';
    const days = (toTime(toPeriod(last, 'minute')) - toTime(toPeriod(first, 'minute'))) / DAY;
    if (first.length > 10 || last.length > 10) {
        if (days <= 0.25) return 'minute';
        if (days <= 3) return 'hour';
    }
    if (days <= 92) return 'day';
    if (days <= 6 * 366) return 'month';
    return days <= 20 * 366 ? 'quarter' : 'year';
};

/** Lists every period from the first to the last, so that empty ones keep their place on the axis. */
export const fillPeriods = (periods: string[], grain: DateGrain): string[] => {
    const known = [...periods].sort();
    if (known.length < 2 || known.some(period => grainOf(period) !== grain)) return periods;
    const end = known[known.length - 1];
    const all: string[] = [];
    const time = new Date(toTime(known[0]));
    for (let current = known[0]; current <= end; current = toPeriod(time.toISOString(), grain)) {
        all.push(current);
        if (all.length > MAX_PERIODS) return periods;
        if (grain === 'year') time.setUTCFullYear(time.getUTCFullYear() + 1);
        else if (grain === 'quarter') time.setUTCMonth(time.getUTCMonth() + 3);
        else if (grain === 'month') time.setUTCMonth(time.getUTCMonth() + 1);
        else time.setTime(time.getTime() + (grain === 'week' ? 7 * DAY : grain === 'day' ? DAY : grain === 'hour' ? HOURS : HOURS / 60));
    }
    return all;
};

/** The period right before this one, whether there are rows in it or not. */
export const previousPeriod = (period: string): string | null => {
    const grain = grainOf(period);
    return grain && toPeriod(new Date(toTime(period) - 1).toISOString(), grain);
};

/** The same period one year earlier: "2015-03" for "2016-03". */
export const yearBefore = (period: string): string => `${Number(period.slice(0, 4)) - 1}${period.slice(4)}`;

const FORMATS: Partial<Record<DateGrain, Intl.DateTimeFormat>> = {
    month: new Intl.DateTimeFormat(undefined, { month: 'short', year: 'numeric', timeZone: 'UTC' }),
    day: new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }),
};

export const formatPeriod = (period: any): string => {
    const grain = grainOf(period);
    if (grain === 'quarter') return `Q${period.slice(-1)} ${period.slice(0, 4)}`;
    if (grain === 'week') return `W${Number(period.slice(-2))} ${period.slice(0, 4)}`;
    if (grain === 'hour') return `${period}:00`;
    const format = grain && FORMATS[grain];
    return format ? format.format(toTime(period)) : String(period);
};
