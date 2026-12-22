import _ from 'lodash';
import { AggregationType, ChartType, DateGrain, Field, FieldType, Insight, InsightType, Pill, WidgetState } from './types';
import { toGroupValue } from './dataProcessing/aggregation';
import { formatValue } from './dataProcessing/formatting';
import { formatPeriod, toPeriod } from './dataProcessing/periods';
import { findTrend, isRiseGood } from './dataProcessing/trend';
import { generateTitle } from './dataProcessing/widgetProcessor';
import { isIdentifier } from './importData';

type Row = Record<string, any>;

/** Its id stays the same for the same finding, so a saved or dismissed one is recognised next time. */
export type LocalInsight = Pick<Insight, 'id' | 'title' | 'description' | 'type'> & { widget: WidgetState };

const MAX_FINDINGS = 8;
const MAX_GROUPS = 50;
const MIN_ROWS = 20;

const isSame = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b));

const RATE = /^(rates?|ratios?|percent(age)?s?|pct|scores?|ratings?|ranks?|grades?|ages?|temperatures?|average|avg|mean|median|length|width|height|latitude|longitude|per|share|utili[sz]ation|occupancy|efficiency|accuracy|probability|retention|index|bmi|gpa|nps|csat|cp[acm]|ctr|cvr|roi|roas|aov|arpu)$/i;
/** Rates on their own, but "Discount amount" or "Total price" is money that adds up. */
const RATE_UNLESS_AMOUNT = /^(prices?|discounts?|margins?|growth|conversion|yields?)$/i;
const AMOUNT = /^(amounts?|totals?|value|count)$/i;
/** "Unit cost" and "Cost/unit" are for one. "Unit sales" and "Units" count many. */
const FOR_ONE = /(?<!business[ _-]?)\bunit (cost|weight|profit|revenue|value)\b|\/ ?(unit|item|order|click|user|customer|person|hour|day|month|year|kg|km)\b/i;

const AVERAGED = /\b(average|avg|mean|median|per)\b/i;
/** Hold a rate word, but are money. */
const NOT_RATES = /\b(per diem|share capital)\b/i;
/** "Share count" and "Number of ratings" are totals. "Share of total" is not. */
const COUNTED = /^(number|count) of\b|(?<!\bof )\b(amounts?|counts?|totals?|numbers?)$/i;

/** Numbers to average and never to add up. Read from the words of the field name. */
export const isRate = (name: string): boolean => {
    const text = _.words(name).join(' ').replace(NOT_RATES, '');
    const words = _.words(text);
    if (name.includes('%') || FOR_ONE.test(name) || FOR_ONE.test(text) || AVERAGED.test(text)) return true;
    // A year or a currency after the last word says nothing about what is counted
    if (COUNTED.test(text.replace(/( (\d+|usd|eur|gbp|inr))+$/i, ''))) return false;
    return words.some(word => RATE.test(word))
        || (words.some(word => RATE_UNLESS_AMOUNT.test(word)) && !words.some(word => AMOUNT.test(word)));
};

interface NumberColumn {
    field: Field;
    isRate: boolean;
    pill: Pill;
    /** NaN where the cell is empty */
    values: Float64Array;
}

interface Category {
    field: Field;
    /** Position 0 stands for an empty cell */
    names: any[];
    codes: Uint8Array;
}

interface Candidate {
    finding: LocalInsight;
    isRate: boolean;
    /** How striking it is. Only compared within one check. */
    effect: number;
    /** Something that happens all the time. It comes after what does not. */
    isUsual?: boolean;
}

/** Two decimals would turn 0.081 and 0.1 into a change that does not match its percentage, and -0.0002 into 0. */
const show = (value: number) => formatValue(value, { maximumFractionDigits: value === 0 || Math.abs(value) >= 1 ? 2 : _.clamp(Math.ceil(-Math.log10(Math.abs(value))) + 1, 3, 20) });
const showPercent = (fraction: number) => {
    const percent = Math.round(fraction * 100);
    const isRounded = percent === 100 && !isSame(fraction, 1);
    return isRounded ? `over ${fraction < 1 ? 99 : 100}%` : `${formatValue(percent)}%`;
};

const toPill = ({ name, simpleName, type }: Field, aggregation = AggregationType.COUNT): Pill => ({ id: name, name, simpleName, type, aggregation });

const toWidget = (chartType: ChartType, shelves: Partial<WidgetState['shelves']>, sort?: WidgetState['sort']): WidgetState => {
    const widget: WidgetState = {
        id: 'new', title: '', chartType, displayMode: 'chart',
        shelves: { columns: [], rows: [], values: [], filters: [], ...shelves },
        subtotalSettings: { rows: false, columns: false, grandTotal: true },
        ...(sort && { sort }),
    };
    return { ...widget, title: generateTitle(widget) };
};

const readNumbers = (rows: Row[], field: Field): NumberColumn => {
    const rate = isRate(field.simpleName);
    const values = new Float64Array(rows.length);
    for (let i = 0; i < rows.length; i++) {
        const value = rows[i][field.name];
        values[i] = typeof value === 'number' && isFinite(value) ? value : NaN;
    }
    return { field, isRate: rate, pill: toPill(field, rate ? AggregationType.AVERAGE : AggregationType.SUM), values };
};

/** Returns null for a field that does not sort the rows into a few groups. */
const readCategory = (rows: Row[], field: Field): Category | null => {
    if (isIdentifier(field.simpleName)) return null;
    const names: any[] = [null];
    const known = new Map<any, number>([[null, 0], [undefined, 0], ['', 0]]);
    const codes = new Uint8Array(rows.length);
    for (let i = 0; i < rows.length; i++) {
        const value = toGroupValue(rows[i][field.name]);
        let code = known.get(value);
        if (code === undefined) {
            if (names.length > MAX_GROUPS) return null;
            code = names.push(value) - 1;
            known.set(value, code);
        }
        codes[i] = code;
    }
    return names.length > 2 ? { field, names, codes } : null;
};

/** The total of each group, over all rows or only the given ones. */
const totalsOf = ({ values }: NumberColumn, { names, codes }: Pick<Category, 'names' | 'codes'>, members?: number[]): Float64Array => {
    const totals = new Float64Array(names.length);
    const sizes = new Float64Array(names.length);
    const count = members ? members.length : values.length;
    for (let n = 0; n < count; n++) {
        const i = members ? members[n] : n;
        const value = values[i];
        if (value !== value) continue;
        totals[codes[i]] += value;
        sizes[codes[i]] += Math.abs(value);
    }
    // 0.3 - 0.1 - 0.2 leaves a rest of about -0.00000000000000003, which is no loss
    return totals.map((total, code) => (Math.abs(total) <= sizes[code] * 1e-11 ? 0 : total));
};

const correlate = (a: Float64Array, b: Float64Array): { r: number; rows: number } => {
    // Running means keep the precision that plain sums lose on large numbers
    let rows = 0, meanA = 0, meanB = 0, varA = 0, varB = 0, both = 0;
    for (let i = 0; i < a.length; i++) {
        const x = a[i], y = b[i];
        if (x !== x || y !== y) continue;
        rows++;
        const dx = x - meanA, dy = y - meanB;
        meanA += dx / rows;
        meanB += dy / rows;
        varA += dx * (x - meanA);
        varB += dy * (y - meanB);
        both += dx * (y - meanB);
    }
    return { r: varA > 0 && varB > 0 ? both / Math.sqrt(varA * varB) : 0, rows };
};

/** One row per date gives findTrend the same totals from far fewer rows. */
const totalsPerDate = (dates: any[], date: Field, numbers: NumberColumn[]): Row[] => {
    const byDate = new Map<any, Row>();
    for (let i = 0; i < dates.length; i++) {
        let row = byDate.get(dates[i]);
        if (!row) byDate.set(dates[i], (row = { [date.name]: dates[i] }));
        for (const { field, values } of numbers) if (!isNaN(values[i])) row[field.name] = (row[field.name] ?? 0) + values[i];
    }
    return [...byDate.values()];
};

const groupRows = (dates: any[], grain: DateGrain): Map<any, number[]> => {
    const groups = new Map<any, number[]>();
    dates.forEach((date, i) => {
        const period = toPeriod(date, grain);
        const group = groups.get(period);
        if (group) group.push(i);
        else groups.set(period, [i]);
    });
    return groups;
};

const findChanges = (rows: Row[], date: Field, numbers: NumberColumn[], categories: Category[]): Candidate[] => {
    const dates = rows.map(row => toGroupValue(row[date.name]));
    const totals = totalsPerDate(dates, date, numbers.filter(number => !number.isRate));
    const everything = { names: [null], codes: new Uint8Array(rows.length) };
    const byGrain = new Map<DateGrain, Map<any, number[]>>();
    return numbers.flatMap(number => {
        const { field, isRate: rate, pill } = number;
        const trend = findTrend(rate ? rows : totals, date.name, pill);
        if (!trend) return [];
        const { grain, points } = trend;
        // A number that is blank at the end may be compared over longer periods than the others
        const rowsByPeriod = byGrain.get(grain) ?? groupRows(dates, grain);
        byGrain.set(grain, rowsByPeriod);
        const read = ({ period, value }: typeof trend.current) => {
            const members = rowsByPeriod.get(period) ?? [];
            return { period, members, value: totalsOf(number, everything, members)[0] === 0 ? 0 : value };
        };
        const [previous, current] = [read(trend.previous), read(trend.current)];
        // From 0 there is no percentage, but it is a change all the same
        const change = previous.value !== 0 ? (current.value - previous.value) / Math.abs(previous.value) : current.value === 0 ? 0 : Infinity;
        if (Math.abs(change) < 0.1) return [];
        const difference = current.value - previous.value;
        const verb = difference > 0 ? 'rose' : 'fell';
        const label = rate ? `Average ${field.simpleName}` : field.simpleName;

        // Averages do not add up, so no group can be said to explain part of their change
        let driver = '';
        if (!rate) {
            let bestSurprise = -Infinity;
            for (const category of categories) {
                const before = totalsOf(number, category, previous.members);
                const after = totalsOf(number, category, current.members);
                const shares = [...after.map((value, code) => (value - before[code]) / difference)];
                const [first, second] = [...shares].sort((a, b) => b - a);
                const code = shares.indexOf(first);
                // Nobody moved most on a tie, or when it was the rows without a group
                if (first < 1 / 3 || isSame(first, second) || code === 0) continue;
                // A group that always brings in half the sales also explains half of any change. One that moved more than its size says more.
                const surprise = first - (previous.value ? before[code] / previous.value : 0);
                if (surprise <= bestSurprise) continue;
                bestSurprise = surprise;
                driver = ` In ${category.field.simpleName}, ${category.names[code]} ${verb} most, from ${show(before[code])} to ${show(after[code])}.`;
            }
        }

        const last = points.findIndex(({ period }) => period === current.period);
        // An empty month may not have been recorded, so it is no earlier change
        const isKnown = ({ period, value }: typeof points[number]) => value !== null && rowsByPeriod.has(period);
        const steps = points.slice(1, last).flatMap((point, i) => (isKnown(point) && isKnown(points[i]) ? Math.abs(point.value! - points[i].value!) : []));
        const asBig = steps.filter(step => step >= Math.abs(difference) || isSame(step, Math.abs(difference))).length;
        const isUsual = steps.length >= 3 && asBig * 4 >= steps.length;

        const when = (period: string) => `${grain === 'hour' || grain === 'minute' ? 'at' : grain === 'day' ? 'on' : 'in'} ${formatPeriod(period)}`;
        const crosses = current.value * previous.value < 0;
        // A percentage means little from 0 or from a negative number, and nobody can picture 2,275%
        const title = previous.value > 0 && current.value >= 0 && Math.abs(change) <= 10 ? `${label} ${verb} ${showPercent(Math.abs(change))}`
            : crosses ? `${label} ${verb} ${difference > 0 ? 'above' : 'below'} 0`
            : `${label} ${verb} from ${show(previous.value)} to ${show(current.value)}`;
        const isBad = difference > 0 !== isRiseGood(field.simpleName);
        return [{
            isRate: rate, isUsual,
            effect: Math.abs(change) * (isBad ? 1.5 : 1),
            finding: {
                id: `change|${field.name}|${verb}|${current.period}`, type: InsightType.TREND, title,
                description: `${label} went from ${show(previous.value)} ${when(previous.period)} to ${show(current.value)} ${when(current.period)}.${driver}${isUsual ? ` Changes this big are common here: ${asBig} of ${steps.length} earlier ones from ${grain} to ${grain}.` : ''}`,
                widget: toWidget(ChartType.LINE, { rows: [{ ...toPill(date), dateGrain: grain }], values: [pill] }),
            },
        }];
    });
};

const byGroup = (category: Field, { field, pill }: NumberColumn, order: 'asc' | 'desc') =>
    toWidget(ChartType.BAR, { rows: [toPill(category)], values: [pill] }, [{ fieldName: field.name, order }]);

/** Reads the totals per group once for both checks: one group holds much of the total, or groups end below 0. */
const findGroups = (numbers: NumberColumn[], categories: Category[]) => {
    const shares: Candidate[] = [];
    const losses: Candidate[] = [];
    for (const number of numbers.filter(n => !n.isRate)) {
        const { field, values } = number;
        const [shareStart, lossStart] = [shares.length, losses.length];
        const turnover = values.reduce((sum, value) => (value === value ? sum + Math.abs(value) : sum), 0);
        const hasBothSigns = values.some(value => value < 0) && values.some(value => value > 0);
        for (const category of categories) {
            const totals = totalsOf(number, category);
            const named = totals.subarray(1);
            const total = _.sum(totals);
            const [lowest, highest] = [Math.min(...named), Math.max(...named)];
            const namesOf = (value: number) => category.names.slice(1).filter((_name, i) => isSame(named[i], value)).map(String);
            const groups = `${named.length} ${category.field.simpleName} values`;

            if (named.length >= 3 && totals.every(value => value >= 0) && total > 0 && highest / total >= 0.4 && namesOf(highest).length === 1) {
                const [name] = namesOf(highest);
                shares.push({
                    isRate: false, effect: highest / total - 1 / named.length,
                    finding: {
                        id: `share|${field.name}|${category.field.name}|${name}`, type: InsightType.DISTRIBUTION,
                        title: `${name} makes up ${showPercent(highest / total)} of ${field.simpleName}`,
                        description: `That is ${show(highest)} of ${show(total)} in total, the most of ${groups}.`,
                        widget: byGroup(category.field, number, 'desc'),
                    },
                });
            }
            if (hasBothSigns && lowest < 0) {
                const tied = namesOf(lowest);
                const [name] = tied;
                const count = named.filter(value => value < 0).length;
                losses.push({
                    isRate: false, effect: (-lowest / turnover) * (1 - 1 / named.length),
                    finding: {
                        id: `loss|${field.name}|${category.field.name}|${name}`, type: InsightType.ANOMALY,
                        title: `${field.simpleName} is below 0 for ${name}${count > 1 ? ` and ${count - 1} more` : ''}`,
                        description: `${count} of ${groups} ${count > 1 ? 'have' : 'has'} a total ${field.simpleName} below 0. The lowest ${tied.length > 1 ? 'are' : 'is'} ${tied.length > 2 ? `${tied.length} values` : tied.join(' and ')} at ${show(lowest)}.`,
                        widget: byGroup(category.field, number, 'asc'),
                    },
                });
            }
        }
        // The same number seen through one field after another is one finding, told again
        for (const [list, start] of [[shares, shareStart], [losses, lossStart]] as const) {
            const best = _.maxBy(list.slice(start), 'effect');
            list.length = start;
            if (best) list.push(best);
        }
    }
    return { shares, losses };
};

const findOutliers = (numbers: NumberColumn[], categories: Category[]): Candidate[] => numbers.flatMap(({ field, isRate: rate, values }) => {
    const sorted = values.filter(value => value === value).sort();
    if (sorted.length < MIN_ROWS) return [];
    const [low, high] = [sorted[Math.floor(sorted.length / 4)], sorted[Math.floor((sorted.length * 3) / 4)]];
    const range = high - low;
    if (range <= 0) return [];
    const members: number[] = [];
    let extreme = -1;
    const distance = (i: number) => Math.max(low - values[i], values[i] - high);
    for (let i = 0; i < values.length; i++) {
        if (!(distance(i) > 3 * range)) continue;
        members.push(i);
        if (extreme < 0 || distance(i) > distance(extreme)) extreme = i;
    }
    if (extreme < 0) return [];

    const equals = members.filter(i => values[i] === values[extreme]);
    // The group of the extreme row in which such values are most common for its size
    let telling: { category: Category; rate: number } | null = null;
    for (const category of categories) {
        const code = category.codes[extreme];
        // With equal extremes in several groups, naming one would be a guess
        if (code === 0 || equals.some(i => category.codes[i] !== code)) continue;
        let size = 0;
        for (const other of category.codes) if (other === code) size++;
        const share = members.filter(i => category.codes[i] === code).length / size;
        if (!telling || share > telling.rate) telling = { category, rate: share };
    }
    const where = telling && `${telling.category.field.simpleName}: ${telling.category.names[telling.category.codes[extreme]]}`;
    const value = values[extreme];
    const isOne = members.length === 1;
    const isHigh = value > high;
    return [{
        isRate: rate, effect: distance(extreme) / range,
        finding: {
            id: `outlier|${field.name}|${isHigh ? 'high' : 'low'}|${value}`, type: InsightType.OUTLIER,
            title: `${formatValue(members.length)} unusual ${isOne ? 'value' : 'values'} in ${field.simpleName}`,
            description: `${formatValue(members.length)} of ${formatValue(sorted.length)} ${field.simpleName} values ${isOne ? 'is' : 'are'} far outside the usual range. ${isOne ? 'It' : 'The most extreme'} is ${show(value)}${where ? ` (${where})` : ''}. At least half of all values are between ${show(low)} and ${show(high)}.`,
            widget: telling
                ? toWidget(ChartType.BAR, { rows: [toPill(telling.category.field)], values: [toPill(field, isHigh ? AggregationType.MAX : AggregationType.MIN)] }, [{ fieldName: field.name, order: isHigh ? 'desc' : 'asc' }])
                : toWidget(ChartType.BOXPLOT, { values: [toPill(field)] }),
        },
    }];
});

const findRelations = (allNumbers: NumberColumn[]) => {
    const pairs = allNumbers.flatMap((a, i) => allNumbers.slice(i + 1).map(b => ({ a, b, ...correlate(a.values, b.values) }))).filter(pair => pair.rows >= MIN_ROWS);
    // Such as an amount repeated in cents. Every finding about it would be there twice.
    const copies = new Set(pairs.filter(({ r }) => Math.abs(r) > 0.999999).map(({ b }) => b));
    const relations = pairs
        // This close, one was calculated from the other and there is nothing to learn
        .filter(({ a, b, r }) => Math.abs(r) >= 0.7 && Math.abs(r) <= 0.995 && !copies.has(a) && !copies.has(b))
        .map(({ a, b, r, rows }): Candidate => {
            const [x, y] = [a.field.simpleName, b.field.simpleName];
            const isSame = r > 0;
            return {
                isRate: a.isRate && b.isRate, effect: Math.abs(r),
                finding: {
                    id: `relation|${a.field.name}|${b.field.name}|${isSame ? 'same' : 'opposite'}`, type: InsightType.CORRELATION,
                    title: `${x} and ${y} move ${isSame ? 'together' : 'in opposite directions'}`,
                    description: `When ${x} is higher, ${y} is usually ${isSame ? 'higher too' : 'lower'}. The correlation is ${formatValue(r)} over ${formatValue(rows)} rows, where ${isSame ? '1' : '-1'} is a perfect match.`,
                    widget: toWidget(ChartType.SCATTER, { columns: [toPill(a.field)], rows: [toPill(b.field)] }),
                },
            };
        });
    return { relations, numbers: allNumbers.filter(number => !copies.has(number)) };
};

/** The best finding of each check comes before the second of another. Averages come after totals. */
const rank = (checks: [weight: number, found: Candidate[]][]): LocalInsight[] =>
    _.orderBy(checks.flatMap(([weight, found]) =>
        _.orderBy(found, ['isUsual', 'isRate', 'effect'], ['asc', 'asc', 'desc']).map(({ finding, isRate: rate, isUsual }, i) => ({ finding, score: weight - i * 1.5 - (rate ? 1 : 0) - (isUsual ? 2.5 : 0) }))), 'score', 'desc')
        .slice(0, MAX_FINDINGS).map(({ finding }) => finding);

/** What a person would want to know about this data first. Every number in a sentence is counted from all the rows. */
export const findInsights = (rows: Row[], fields: { dimensions: Field[]; measures: Field[] }): LocalInsight[] => {
    if (rows.length === 0) return [];
    const { relations, numbers } = findRelations(fields.measures.map(field => readNumbers(rows, field)));
    const categories = fields.dimensions.filter(field => field.type === FieldType.DIMENSION).flatMap(field => readCategory(rows, field) ?? []);
    const date = fields.dimensions.find(field => field.type === FieldType.DATETIME);
    const { shares, losses } = findGroups(numbers, categories);
    return rank([
        [5, date ? findChanges(rows, date, numbers, categories) : []],
        [4.5, losses],
        [3, shares],
        [2.5, findOutliers(numbers, categories)],
        [2.2, relations],
    ]);
};
