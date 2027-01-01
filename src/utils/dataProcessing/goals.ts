import { AggregationType, DateGrain, FieldType, Goal, Pill } from '../types';
import { accumulateField, CountedPill, createAccumulator, resolveAggregate, toGroupValue } from './aggregation';
import { hasCondition } from './filtering';
import { formatValue } from './formatting';
import { formatPeriod, toPeriod } from './periods';
import { findPartial } from './trend';

type Row = Record<string, any>;

const MONTHS: Partial<Record<DateGrain, number>> = { month: 1, quarter: 3, year: 12 };

/** A share is stored as a fraction and typed as a percentage. */
const amountOf = ({ value }: Goal, { aggregation }: Pill) => (aggregation === AggregationType.PERCENT_OF_TOTAL ? value / 100 : value);

/** A goal is set for everything the widget shows. Filters from the page leave less, except a choice of dates for a goal per period. */
const isOutOfReach = ({ per }: Goal, pageFilters: Pill[], isDrilled: boolean) =>
    isDrilled || pageFilters.some(pill => hasCondition(pill) && (per === 'total' || pill.type !== FieldType.DATETIME));
const OUT_OF_REACH = 'The goal is for all data, so it is hidden while filters are on.';

/** The height of the line on a chart, or why there is none. */
export const findGoalLine = (goal: Goal | undefined, pill: CountedPill, axis: { grain?: DateGrain; pageFilters: Pill[]; isDrilled: boolean }): { goal?: number; note?: string } => {
    if (!goal || !Number.isFinite(goal.value)) return {};
    if (isOutOfReach(goal, axis.pageFilters, axis.isDrilled)) return { note: OUT_OF_REACH };
    const value = amountOf(goal, pill);
    if (goal.per === 'total') return pill.calculation === 'runningTotal' ? { goal: value } : { note: 'The goal is for the total. Show a running total to see it here.' };
    if (pill.calculation) return { note: `The goal does not apply to "${pill.simpleName}".` };
    if (goal.per === 'group') return axis.grain ? { note: 'Choose if the goal is per month or for another period.' } : { goal: value };
    if (goal.per === axis.grain) return { goal: value };
    const [own, shown] = [MONTHS[goal.per], axis.grain && MONTHS[axis.grain]];
    // Twelve monthly goals make one for the year. An average or a highest value has the same goal over any time.
    // Nobody knows how many of a month's customers come back in the next one
    if (own && shown && shown > own && pill.aggregation !== AggregationType.COUNT_UNIQUE) return { goal: pill.aggregation === AggregationType.SUM || pill.aggregation === AggregationType.COUNT ? (value * shown) / own : value };
    return { note: `The goal is per ${goal.per}, so it does not fit this chart.` };
};

/** What a number card says about its goal. `share` is missing when the two cannot be compared. */
export const compareWithGoal = (
    goal: Goal | undefined, pill: CountedPill, total: number | null, rows: Row[],
    { dateField, pageFilters }: { dateField?: string; pageFilters: Pill[] },
): { share?: number; text: string; title?: string } | undefined => {
    if (!goal || !Number.isFinite(goal.value) || goal.value === 0) return undefined;
    if (isOutOfReach(goal, pageFilters, false)) return { text: 'Goal hidden while filters are on', title: OUT_OF_REACH };
    const target = amountOf(goal, pill);
    const show = (value: number | null) => formatValue(value, pill.formatting, pill.aggregation);
    const compare = (value: number | null, when = '') => {
        if (value === null) return undefined;
        const share = value / target;
        // 99.6% must not read as reached
        const percent = share < 1 ? Math.floor(share * 100) : Math.round(share * 100);
        return { share, text: `${formatValue(percent)}% of goal${when}`, title: `${show(value)} of ${show(target)}${when}` };
    };
    if (goal.per === 'total' || goal.per === 'group') return compare(total);
    if (!dateField) return { text: `Goal per ${goal.per} needs a date` };

    const grain = goal.per;
    const dates = rows.map(row => toGroupValue(row[dateField]));
    const partial = findPartial(dates, grain);
    const periods = dates.map(date => (typeof date === 'string' && /^\d{4}-/.test(date) ? toPeriod(date, grain) as string : ''));
    let latest = '';
    for (const period of periods) if (period > latest && !partial.has(period)) latest = period;
    if (!latest) return { text: `No complete ${grain} to compare with the goal` };
    const acc = createAccumulator();
    rows.forEach((row, i) => { if (periods[i] === latest) accumulateField(acc, row, pill); });
    return compare(resolveAggregate(acc, pill.aggregation, acc.sum), ` in ${formatPeriod(latest)}`);
};
