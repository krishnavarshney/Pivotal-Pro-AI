/** Days as text, `2025-03-09`, the way filters keep them. All steps are in UTC, so no clock change moves a day. */
const toDate = (day: string) => new Date(`${day}T00:00:00Z`);
const toDay = (date: Date) => date.toISOString().slice(0, 10);

export const addDays = (day: string, count: number): string => {
    const date = toDate(day);
    date.setUTCDate(date.getUTCDate() + count);
    return toDay(date);
};

/** The same day some months later, or the last one of a shorter month. */
export const addMonths = (day: string, count: number): string => {
    const date = toDate(`${day.slice(0, 7)}-01`);
    date.setUTCMonth(date.getUTCMonth() + count);
    const end = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
    date.setUTCDate(Math.min(Number(day.slice(8)), end));
    return toDay(date);
};

export const countDays = (from: string, to: string): number => Math.round((toDate(to).getTime() - toDate(from).getTime()) / 86_400_000) + 1;

export const formatDay = (day: string, options: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }): string => new Intl.DateTimeFormat(undefined, { ...options, timeZone: 'UTC' }).format(toDate(day));
export const formatRange = (from: string, to: string): string => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' }).formatRange(toDate(from), toDate(to));

/** The first and the last day of a month from its Monday on, as whole weeks. Days of other months are null. */
export const weeksOf = (month: string): (string | null)[][] => {
    const first = `${month}-01`;
    const start = addDays(first, -((toDate(first).getUTCDay() + 6) % 7));
    const weeks: (string | null)[][] = [];
    for (let monday = start; monday.slice(0, 7) <= month; monday = addDays(monday, 7)) {
        weeks.push(Array.from({ length: 7 }, (_, i) => addDays(monday, i)).map(day => (day.startsWith(month) ? day : null)));
    }
    return weeks;
};

export const monthsBetween = (first: string, last: string): string[] => {
    const months: string[] = [];
    for (let month = `${first.slice(0, 7)}-01`; month <= last; month = addMonths(month, 1)) months.push(month.slice(0, 7));
    return months;
};

/** Ranges worth one click. They count from the last day in the data, because a file from last year has nothing in "the last 7 days" of today. */
export const rangePresets = (first: string, last: string): { label: string; from: string; to: string }[] => {
    const year = Number(last.slice(0, 4));
    const years = first.slice(0, 4) === last.slice(0, 4) ? [] : [year, year - 1, year - 2].map(String).filter(name => name >= first.slice(0, 4));
    return [
        { label: 'Last 7 days', from: addDays(last, -6), to: last },
        { label: 'Last 30 days', from: addDays(last, -29), to: last },
        { label: 'Last 3 months', from: addDays(addMonths(last, -3), 1), to: last },
        { label: 'Last 12 months', from: addDays(addMonths(last, -12), 1), to: last },
    ].filter(preset => preset.from > first).concat(years.map(name => ({
        label: name, from: `${name}-01-01` > first ? `${name}-01-01` : first, to: `${name}-12-31` < last ? `${name}-12-31` : last,
    })));
};

/** The first and the last day among values, or null when none is a date. */
export const dayExtent = (values: Iterable<unknown>): [string, string] | null => {
    let extent: [string, string] | null = null;
    for (const value of values) {
        const day = String(value).slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
        if (!extent) extent = [day, day];
        else if (day < extent[0]) extent[0] = day;
        else if (day > extent[1]) extent[1] = day;
    }
    return extent;
};
