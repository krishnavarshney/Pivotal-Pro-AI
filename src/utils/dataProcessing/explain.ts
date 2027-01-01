import * as _ from 'lodash-es';
import { AggregationType, ChartType, DateGrain, Field, FieldType, Pill, WidgetState } from '../types';
import { isIdentifier } from '../importData';
import { isRate } from '../insights';
import { Accumulator, accumulateField, CountedPill, createAccumulator, resolveAggregate, toGroupValue } from './aggregation';
import { getFieldFacts } from './blending';
import { fillPeriods, formatPeriod, grainOf, suggestGrain, toPeriod } from './periods';
import { findPartial, findTrend } from './trend';

type Row = Record<string, any>;

/** What to explain. The rest is worked out from the rows, so a changed filter changes the answer too. */
export interface ExplainRequest {
    widget: WidgetState;
    dateField?: string;
    from?: string;
    to?: string;
}

/** `null` stands for rows without a value. */
export interface PathStep { name: string; label: string; value: string | number | boolean | null }

export interface Step {
    label: string;
    /** Missing for "3 others", which cannot be opened */
    value?: PathStep['value'];
    from: number;
    to: number;
    change: number;
}

export interface Explanation {
    from: number;
    to: number;
    change: number;
    /** The fields the change can be split by, and the one in use */
    fields: { name: string; label: string }[];
    splitBy: string | null;
    steps: Step[];
}

const MAX_STEPS = 7;
/** Beyond this a field holds names of single things, and every step would be tiny */
const MAX_GROUPS = 200;
const EMPTY = '(empty)';

const ADDS_UP = [AggregationType.SUM, AggregationType.COUNT];
const HAS_OWN_VALUE = [undefined, 'change', 'changePercent', 'yearChange', 'yearChangePercent'];

/** Only what adds up can be split. The parts of an average do not add up to the average. */
export const canExplain = (pill: Pill): boolean =>
    ADDS_UP.includes(pill.aggregation) && HAS_OWN_VALUE.includes(pill.calculation) && !(pill.aggregation === AggregationType.SUM && isRate(pill.simpleName));

export const findExplainable = ({ shelves, displayMode, chartType }: WidgetState): Pill[] =>
    (displayMode === 'chart' && chartType === ChartType.KPI ? (shelves.values || []).slice(0, 1) : [...(shelves.values || []), ...(shelves.values2 || [])]).filter(canExplain);

const read = (row: Row, name: string): PathStep['value'] => {
    const value = toGroupValue(row[name]);
    return value === undefined || value === '' ? null : value;
};

export interface Periods {
    dateField: string;
    all: string[];
    partial: Set<string>;
    from: string;
    to: string;
}

/** The two periods to compare: the asked ones, else the ones the card shows, else the last two complete ones. */
export const findPeriods = (rows: Row[], value: CountedPill, dateFields: string[], { widget, dateField: asked, from, to }: ExplainRequest): Periods | null => {
    const axis = [...(widget.shelves.rows || []), ...(widget.shelves.columns || [])].find(pill => pill.type === FieldType.DATETIME);
    const dateField = [asked, axis?.name, ...dateFields].find(name => name && dateFields.includes(name));
    if (!dateField) return null;
    const dates = rows.map(row => toGroupValue(row[dateField]));
    const trend = to || axis ? null : findTrend(rows, dateField, value);
    const chosen = axis?.dateGrain && axis.dateGrain !== 'exact' ? axis.dateGrain : undefined;
    const grain: DateGrain = grainOf(to) ?? trend?.grain ?? chosen ?? suggestGrain(dates);
    if (grain === 'exact') return null;
    const all = fillPeriods(_.sortBy([...new Set(dates.map(date => toPeriod(date, grain)))].filter(period => grainOf(period) === grain)), grain);
    if (all.length < 2) return null;
    const partial = findPartial(dates, grain);
    const complete = all.filter(period => !partial.has(period));
    const usable = complete.length > 1 ? complete : all;
    const last = to && all.includes(to) ? to : trend?.current.period ?? usable[usable.length - 1];
    const before = all[all.indexOf(last) - 1];
    const first = from && all.includes(from) ? from : trend?.previous.period ?? before ?? usable[0];
    return { dateField, all, partial, from: first, to: last };
};

/** Fields whose groups add up to the whole. A joined field repeats the rows of the other source, so its groups would overlap. */
const findFields = (fields: Field[], value: CountedPill, facts: ReturnType<typeof getFieldFacts>, path: PathStep[]) => fields.filter(field =>
    field.type === FieldType.DIMENSION && !isIdentifier(field.columnName ?? field.simpleName) && !path.some(({ name }) => name === field.name)
    && (!value.isRepeated || facts?.get(field.name)?.rowId === value.rowId));

/** Splits the change between two periods into the part of each group. The parts always add up to the change. */
export const explainChange = (
    rows: Row[], value: CountedPill, { dateField, from, to }: Pick<Periods, 'dateField' | 'from' | 'to'>, dimensions: Field[],
    facts: ReturnType<typeof getFieldFacts>, path: PathStep[] = [], splitBy?: string,
): Explanation => {
    const grain = grainOf(to)!;
    const [before, after] = [[] as Row[], [] as Row[]];
    for (const row of rows) {
        const period = toPeriod(toGroupValue(row[dateField]), grain);
        if ((period !== from && period !== to) || path.some(({ name, value: wanted }) => read(row, name) !== wanted)) continue;
        if (period === from) before.push(row);
        if (period === to) after.push(row);
    }
    const resolve = (acc: Accumulator | undefined) => resolveAggregate(acc, value.aggregation) ?? 0;
    const total = (part: Row[]) => {
        const acc = createAccumulator();
        for (const row of part) accumulateField(acc, row, value);
        return resolve(acc);
    };
    const [was, is] = [total(before), total(after)];

    const splits = findFields(dimensions, value, facts, path).flatMap(field => {
        const groups = new Map<PathStep['value'], [Accumulator, Accumulator]>();
        for (const [side, part] of [before, after].entries()) {
            for (const row of part) {
                const key = read(row, field.name);
                let pair = groups.get(key);
                if (!pair) {
                    if (groups.size >= MAX_GROUPS) return [];
                    groups.set(key, (pair = [createAccumulator(), createAccumulator()]));
                }
                accumulateField(pair[side], row, value);
            }
        }
        if (groups.size < 2) return [];
        const steps = Array.from(groups, ([key, [a, b]]): Step => ({ value: key, label: key === null ? EMPTY : String(key), from: resolve(a), to: resolve(b), change: resolve(b) - resolve(a) }));
        const moves = steps.map(({ change }) => Math.abs(change));
        const sum = _.sum(moves);
        // How much more the largest step moved than it would if all moved alike
        const tells = sum === 0 ? 0 : Math.max(...moves) / sum - 1 / steps.length;
        return [{ field, steps, tells }];
    });
    const chosen = splits.find(({ field }) => field.name === splitBy) ?? _.maxBy(splits, 'tells');

    let steps: Step[] = [];
    if (chosen) {
        const sorted = _.orderBy(chosen.steps, [({ change }) => Math.abs(change)], ['desc']);
        const count = sorted.length > MAX_STEPS + 1 ? MAX_STEPS : sorted.length;
        steps = sorted.slice(0, count);
        const rest = sorted.slice(count);
        if (rest.length > 0) steps.push({ label: `${rest.length} others`, from: _.sumBy(rest, 'from'), to: _.sumBy(rest, 'to'), change: _.sumBy(rest, 'change') });
    }
    return {
        from: was, to: is, change: is - was, steps, splitBy: chosen?.field.name ?? null,
        fields: splits.map(({ field }) => ({ name: field.name, label: field.simpleName })),
    };
};

/** One sentence that says what the chart shows. */
export const describeExplanation = ({ from, to, change, steps }: Explanation, name: string, periods: Pick<Periods, 'from' | 'to'>, format: (value: number) => string): string => {
    const span = `from ${formatPeriod(periods.from)} to ${formatPeriod(periods.to)}`;
    if (change === 0) return `${name} did not change ${span}. It stayed at ${format(to)}.`;
    const percent = from > 0 && Math.abs(change / from) <= 10 ? ` (${change > 0 ? '+' : '-'}${Math.abs((change / from) * 100).toLocaleString(undefined, { maximumFractionDigits: 1 })}%)` : '';
    const main = steps.find(step => step.value !== undefined && Math.sign(step.change) === Math.sign(change));
    const part = main && ` The largest part is ${main.label} with ${main.change > 0 ? '+' : '-'}${format(Math.abs(main.change))}.`;
    return `${name} went ${change > 0 ? 'up' : 'down'} by ${format(Math.abs(change))}${percent} ${span}.${part ?? ''}`;
};
