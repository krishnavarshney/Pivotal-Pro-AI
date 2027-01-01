import { AggregationType, Calculation, ChartType, FieldType, Pill, WidgetState } from '../types';
import { AGGREGATIONS, CountedPill } from './aggregation';
import { formatPeriod, grainOf, previousPeriod, yearBefore } from './periods';

interface Kind {
    /** In the field menu */
    menu: string;
    /** As a column or line, for a field called Revenue */
    label: (name: string) => string;
    /** Compares periods, so it needs a date */
    needsDates?: boolean;
    isPercent?: boolean;
}

export const CALCULATIONS: Record<Calculation, Kind> = {
    runningTotal: { menu: 'Running total', label: name => `Running total of ${name}` },
    change: { menu: 'Change from previous period', label: name => `Change in ${name}`, needsDates: true },
    changePercent: { menu: 'Change from previous period, %', label: name => `Change in ${name}, %`, needsDates: true, isPercent: true },
    yearChange: { menu: 'Change from last year', label: name => `Change in ${name} from last year`, needsDates: true },
    yearChangePercent: { menu: 'Change from last year, %', label: name => `Change in ${name} from last year, %`, needsDates: true, isPercent: true },
    average3: { menu: 'Average of the last 3 periods', label: name => `${name}, average of 3`, needsDates: true },
    average7: { menu: 'Average of the last 7 periods', label: name => `${name}, average of 7`, needsDates: true },
    rank: { menu: 'Rank, highest first', label: name => `Rank of ${name}` },
};

const HAS_CALCULATIONS = [ChartType.TABLE, ChartType.BAR, ChartType.LINE, ChartType.AREA, ChartType.DUAL_AXIS];
/** One number or one ring has nothing before or after it. */
export const canCalculate = ({ displayMode, chartType }: Pick<WidgetState, 'displayMode' | 'chartType'>) => displayMode === 'table' || HAS_CALCULATIONS.includes(chartType);

/** Averages, lowest and highest values cannot be added up one after another. */
export const canRun = (aggregation: AggregationType) => [AggregationType.SUM, AggregationType.COUNT, AggregationType.PERCENT_OF_TOTAL].includes(aggregation);

/** The same field can be there twice, as it is and as a running total. Each gets a key of its own and a readable name. */
export const nameValues = (widget: WidgetState): WidgetState => {
    const taken = new Set<string>();
    const isAllowed = canCalculate(widget);
    const name = (pill: Pill): Pill => {
        const calculation = isAllowed ? pill.calculation : undefined;
        const base = calculation ? `${pill.name}#${calculation}` : pill.name;
        let key = base;
        for (let i = 2; taken.has(key); i++) key = `${base}#${i}`;
        taken.add(key);
        const simpleName = calculation ? CALCULATIONS[calculation].label(pill.simpleName) : key === base ? pill.simpleName : `${pill.simpleName} (${AGGREGATIONS[pill.aggregation].menu.toLowerCase()})`;
        return { ...pill, calculation, key, simpleName };
    };
    const { shelves } = widget;
    return { ...widget, shelves: { ...shelves, values: (shelves.values || []).map(name), ...(shelves.values2 && { values2: shelves.values2.map(name) }) } };
};

export const keyOf = (pill: Pill): string => pill.key ?? pill.name;

/** For drawing: values are known by their key, and written the way their calculation needs. */
export const showValues = (widget: WidgetState): WidgetState => {
    if (!widget.shelves) return widget;
    const named = nameValues(widget);
    const show = (pill: Pill): Pill => {
        const shown = { ...pill, name: keyOf(pill) };
        if (!pill.calculation) return shown;
        if (pill.calculation === 'rank') return { ...shown, aggregation: AggregationType.COUNT, formatting: { decimalPlaces: 0 } };
        return CALCULATIONS[pill.calculation].isPercent ? { ...shown, aggregation: AggregationType.PERCENT_OF_TOTAL, formatting: undefined } : shown;
    };
    return { ...named, shelves: { ...named.shelves, values: named.shelves.values.map(show), ...(named.shelves.values2 && { values2: named.shelves.values2.map(show) }) } };
};

/** Why a calculation cannot be shown, or null. `axis` is the field the values follow each other along. */
export const findCalculationProblem = (pills: CountedPill[], axis: Pill | undefined): string | null => {
    for (const { calculation, simpleName, aggregation, isRepeated } of pills) {
        if (!calculation) continue;
        if (!axis) return `"${simpleName}" needs a field on Rows.`;
        if (CALCULATIONS[calculation].needsDates && axis.type !== FieldType.DATETIME) return `"${simpleName}" compares periods, so it needs a date as the last field on Rows.`;
        if (calculation !== 'runningTotal') continue;
        if (!canRun(aggregation)) return `"${simpleName}" cannot be shown, because averages, lowest and highest values do not add up.`;
        // The same source row can be in several groups, and would be added again in each
        if (isRepeated) return `"${simpleName}" cannot be shown, because the join puts the same rows in more than one group.`;
    }
    return null;
};

const rank = (values: (number | null)[]): (number | null)[] => {
    const sorted = values.filter((value): value is number => value !== null).sort((a, b) => b - a);
    const places = new Map<number, number>();
    sorted.forEach((value, i) => { if (!places.has(value)) places.set(value, i + 1); });
    return values.map(value => (value === null ? null : places.get(value)!));
};

/**
 * Turns the values of one line or column into the calculated ones.
 * `isKnown` tells a period with rows from an empty one: nothing recorded is not the same as 0, so it is never compared.
 */
export const calculate = (
    calculation: Calculation, labels: any[], values: (number | null)[],
    { isKnown = () => true, partial = new Set() }: { isKnown?: (label: any) => boolean; partial?: Set<string> } = {},
): (number | null)[] => {
    if (calculation === 'rank') return rank(values);
    const isTime = labels.length > 0 && labels.every(label => grainOf(label) !== null);
    if (calculation === 'runningTotal') {
        const order = labels.map((_label, i) => i);
        // In time, also when the newest is shown first
        if (isTime) order.sort((a, b) => (labels[a] < labels[b] ? -1 : 1));
        const result: (number | null)[] = [];
        let total: number | null = null;
        for (const i of order) {
            if (values[i] !== null) total = (total ?? 0) + values[i]!;
            result[i] = total;
        }
        return result;
    }

    const known = new Map<string, number>();
    labels.forEach((label, i) => { if (values[i] !== null && isKnown(label) && !partial.has(label)) known.set(label, values[i]!); });
    if (calculation === 'average3' || calculation === 'average7') {
        const size = calculation === 'average3' ? 3 : 7;
        const first = [...known.keys()].reduce((a, b) => (a < b ? a : b), '\uffff');
        return labels.map(label => {
            if (!known.has(label)) return null;
            let period = label;
            const found = [known.get(label)!];
            for (let i = 1; i < size; i++) {
                period = previousPeriod(period);
                if (!period || period < first) return null;
                if (known.has(period)) found.push(known.get(period)!);
            }
            // A closed day may be missing, but mostly empty periods say nothing about a usual one
            return found.length * 2 > size ? found.reduce((sum, value) => sum + value, 0) / found.length : null;
        });
    }
    const before = calculation === 'yearChange' || calculation === 'yearChangePercent' ? yearBefore : previousPeriod;
    return labels.map(label => {
        const [current, previous] = [known.get(label), grainOf(label) ? known.get(before(label)!) : undefined];
        if (current === undefined || previous === undefined) return null;
        const change = current - previous;
        if (!CALCULATIONS[calculation].isPercent) return change;
        return previous === 0 ? null : change / Math.abs(previous);
    });
};

export const describePartial = (partial: Set<string>, verb: string): string[] =>
    (partial.size === 0 ? [] : [`${[...partial].map(formatPeriod).join(' and ')} ${partial.size > 1 ? 'are' : 'is'} not complete, so ${partial.size > 1 ? 'they are' : 'it is'} not ${verb}.`]);
