import * as _ from 'lodash-es';
import { AggregationType, ChartType, DashboardPage, DataSource, Field, FieldType, Pill, WidgetLayout, WidgetState } from './types';
import { accumulate, Accumulator, createAccumulator, toGroupValue } from './dataProcessing/aggregation';
import { suggestGrain, toPeriod } from './dataProcessing/periods';
import { generateTitle } from './dataProcessing/widgetProcessor';
import { findUnclearDate, isBlank, isIdentifier, isLabel, parseNumber } from './importData';
import { isRate } from './insights';

type Row = Record<string, any>;

const MAX_NOTES = 5;
const fieldsOf = ({ fields }: DataSource): Field[] => [...fields.dimensions, ...fields.measures];

/** An example of what keeps a column of numbers as text, or null when it is not such a column. */
export const findStrayText = (rows: Row[], { name, simpleName, type }: Field): { example: string; count: number } | null => {
    if (type !== FieldType.DIMENSION || isIdentifier(simpleName)) return null;
    let filled = 0;
    let strays = 0;
    let example: string | null = null;
    for (const row of rows) {
        const value = row[name];
        if (isBlank(value)) continue;
        filled++;
        if (typeof value === 'number' || (typeof value === 'string' && parseNumber(value) !== null)) continue;
        // Only digits, and still not a number: a code such as 007
        if (/^\s*\d+\s*$/.test(value)) return null;
        example ??= String(value).trim();
        // Ordinary text is recognised early
        if (++strays * 5 > rows.length) return null;
    }
    return strays > 0 && strays * 5 <= filled ? { example: example!, count: strays } : null;
};

const findUnclear = (rows: Row[], { name, type }: Field) =>
    type === FieldType.DIMENSION ? findUnclearDate(rows.map(row => row[name]).filter(value => !isBlank(value))) : null;

const findRange = (rows: Row[], { name, simpleName }: Field) => {
    let from = '';
    let to = '';
    for (const row of rows) {
        const date = toGroupValue(row[name]);
        if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(date)) continue;
        if (!from || date < from) from = date;
        if (date > to) to = date;
    }
    return from ? [{ field: simpleName, from, to }] : [];
};

const countRepeats = (rows: Row[], names: string[]): number =>
    rows.length - new Set(rows.map(row => JSON.stringify(names.map(name => row[name])))).size;

const listNames = (names: string[]): string => {
    const shown = names.length > 4 ? [...names.slice(0, 3), `${names.length - 3} more`] : names;
    return shown.length < 2 ? shown.join('') : `${shown.slice(0, -1).join(', ')} and ${shown[shown.length - 1]}`;
};
const showPercent = (fraction: number) => (fraction > 0.99 ? 'over 99%' : `${Math.round(fraction * 100)}%`);

export interface DataSummary {
    rows: number;
    columns: number;
    emptyCells: number;
    dates: { field: string; from: string; to: string }[];
    notes: string[];
}

export const summarize = (source: DataSource): DataSummary => {
    const rows = source.data;
    const fields = fieldsOf(source);
    const columns = fields.map(field => {
        let empty = 0;
        let first: any;
        let isSingle = true;
        for (const row of rows) {
            const value = row[field.name];
            if (isBlank(value)) empty++;
            else if (first === undefined) first = toGroupValue(value);
            else if (isSingle && toGroupValue(value) !== first) isSingle = false;
        }
        return { field, empty, first, isSingle };
    });

    // One note for each kind of problem, the ones that change the numbers first
    const notes: string[] = [];
    if (rows.length > 0) {
        // In a single column, a value that comes back is ordinary
        const repeats = fields.length > 1 ? countRepeats(rows, fields.map(field => field.name)) : 0;
        if (repeats > 0) notes.push(repeats === 1 ? '1 row is an exact copy of an earlier row.' : `${repeats.toLocaleString()} rows are exact copies of an earlier row.`);

        const texts = fields.flatMap(field => {
            const stray = findStrayText(rows, field);
            return stray === null ? [] : [{ name: field.simpleName, example: stray.example }];
        });
        if (texts.length > 0) {
            const where = texts.length > 1 ? ` in ${texts[0].name}` : '';
            notes.push(`${listNames(texts.map(t => t.name))} ${texts.length > 1 ? 'are' : 'is'} read as text because of values that are not numbers, such as "${_.truncate(texts[0].example, { length: 40 })}"${where}.`);
        }

        const unclear = fields.flatMap(field => {
            const found = findUnclear(rows, field);
            return found ? [{ name: field.simpleName, ...found }] : [];
        });
        const [mixed, invalid, undecided] = ['mixed', 'invalid', 'undecided'].map(reason => unclear.filter(c => c.reason === reason));
        const keptAsText = (list: typeof unclear) => `${listNames(list.map(c => c.name))} ${list.length > 1 ? 'are' : 'is'} kept as text because`;
        if (mixed.length > 0) notes.push(`${keptAsText(mixed)} some rows put the day first and others the month.`);
        if (invalid.length > 0) notes.push(`${keptAsText(invalid)} of values that are not dates, such as ${invalid[0].example}.`);
        if (undecided.length > 0) notes.push(`${keptAsText(undecided)} the day and month cannot be told apart, as in ${undecided[0].example}.`);

        const [blank, filled] = _.partition(columns, column => column.empty === rows.length);
        if (blank.length > 0) notes.push(`${listNames(blank.map(c => c.field.simpleName))} ${blank.length > 1 ? 'are' : 'is'} completely empty.`);

        const partly = _.orderBy(filled.filter(column => column.empty / rows.length >= 0.2), 'empty', 'desc');
        if (partly.length === 1) notes.push(`${partly[0].field.simpleName} is ${showPercent(partly[0].empty / rows.length)} empty.`);
        else if (partly.length > 1) notes.push(`${partly.length} columns have many empty cells: ${listNames(partly.map(c => `${c.field.simpleName} (${showPercent(c.empty / rows.length)})`))}.`);

        const single = rows.length > 1 ? filled.filter(column => column.isSingle) : [];
        if (single.length === 1) notes.push(`${single[0].field.simpleName} only holds the value "${_.truncate(String(single[0].first), { length: 40 })}".`);
        else if (single.length > 1) notes.push(`${listNames(single.map(c => c.field.simpleName))} each hold only one value.`);

        const labels = filled.filter(({ field, first }) => field.type === FieldType.DIMENSION && typeof first === 'number' && isLabel(field.simpleName, rows.map(row => row[field.name] ?? null)));
        if (labels.length > 0) notes.push(`${listNames(labels.map(c => c.field.simpleName))} ${labels.length > 1 ? 'hold numbers but are used as categories, because they are ids or years' : 'holds numbers but is used as a category, because it is an id or a year'}.`);
    }

    return {
        rows: rows.length,
        columns: fields.length,
        emptyCells: _.sumBy(columns, 'empty'),
        dates: source.fields.dimensions.filter(field => field.type === FieldType.DATETIME).flatMap(field => findRange(rows, field)),
        notes: notes.slice(0, MAX_NOTES),
    };
};

export const MAIN_WORDS = ['sales', 'revenue', 'amount', 'total', 'value'];
const MAX_BARS = 12;
/** More slices or layers than this are hard to tell apart. */
const MAX_PARTS = 5;
/** With fewer rows, a stacked area is mostly gaps and a plain page reads better. */
const ROWS_FOR_SHAPES = 50;

interface Group {
    field: Field;
    /** How many different values it has. Above MAX_BARS only a table is readable. */
    size: number;
    isUnique: boolean;
}

const readGroup = (rows: Row[], field: Field): Group[] => {
    if (field.type !== FieldType.DIMENSION || isIdentifier(field.simpleName) || findStrayText(rows, field) !== null || findUnclear(rows, field)) return [];
    const values = new Set<any>();
    let filled = 0;
    for (const row of rows) {
        const value = row[field.name];
        if (isBlank(value)) continue;
        filled++;
        values.add(toGroupValue(value));
    }
    // Mostly empty, it would describe only a few of the rows
    if (values.size < 2 || filled * 2 < rows.length) return [];
    return [{ field, size: values.size, isUnique: values.size === filled }];
};

const groupTotals = (rows: Row[], group: string, number: string): Map<any, Accumulator> => {
    const totals = new Map<any, Accumulator>();
    for (const row of rows) {
        const key = toGroupValue(row[group]);
        if (isBlank(key)) continue;
        let total = totals.get(key);
        if (!total) totals.set(key, (total = createAccumulator()));
        accumulate(total, row[number]);
    }
    return totals;
};

/** The part of the differences in a number that a category explains, corrected for having many groups. */
const explains = (rows: Row[], group: string, number: string): number => {
    const overall = createAccumulator();
    let squares = 0;
    for (const row of rows) {
        const value = row[number];
        if (isBlank(row[group]) || typeof value !== 'number' || !isFinite(value)) continue;
        accumulate(overall, value);
        squares += value * value;
    }
    const groups = [...groupTotals(rows, group, number).values()].filter(total => total.count > 0);
    const base = (overall.sum * overall.sum) / overall.count;
    const spread = squares - base;
    if (overall.count <= groups.length || !(spread > 0)) return -Infinity;
    const within = squares - _.sumBy(groups, total => (total.sum * total.sum) / total.count);
    return 1 - (within / (overall.count - groups.length)) / (spread / (overall.count - 1));
};

/** A first page from the data alone. Every widget on it can be drawn. */
export const suggestPage = (source: DataSource): Pick<DashboardPage, 'name' | 'widgets' | 'layouts'> => {
    const rows = source.data;
    const name = source.name.replace(/\.(csv|tsv|txt|xlsx?|json)(?=$| \(\d+\)$)/i, '');
    if (rows.length === 0) return { name, widgets: [], layouts: {} };

    const fields = fieldsOf(source);
    // On a page, fields carry the name of their source
    const toPill = (field: Field, aggregation = AggregationType.COUNT): Pill => ({ id: field.name, name: `${source.name}.${field.name}`, simpleName: field.simpleName, type: field.type, aggregation });
    const kpis: WidgetState[] = [];
    const charts: WidgetState[] = [];
    const add = (list: WidgetState[], chartType: ChartType, shelves: Partial<WidgetState['shelves']>, extra: Partial<WidgetState> = {}) => {
        const widget: WidgetState = {
            id: `w${kpis.length + charts.length + 1}`, title: '', chartType, displayMode: chartType === ChartType.TABLE ? 'table' : 'chart',
            shelves: { columns: [], rows: [], values: [], filters: [], ...shelves },
            subtotalSettings: { rows: false, columns: false, grandTotal: true },
            // A click filters the page. A line has no points to click, and a number has no parts
            ...(chartType !== ChartType.LINE && chartType !== ChartType.AREA && chartType !== ChartType.KPI && { isCrossFilterSource: true }),
            ...extra,
        };
        list.push({ ...widget, title: generateTitle(widget) });
    };

    // --- What to measure ---
    const ranged = source.fields.measures.map(field => {
        const range = createAccumulator();
        for (const row of rows) accumulate(range, row[field.name]);
        return { field, range };
    }).filter(({ range }) => range.count > 0);
    const varied = ranged.filter(({ range }) => range.min < range.max);
    const numbers = (varied.length > 0 ? varied : ranged).map(({ field }) => field);
    const isTotal = (field: Field) => !isRate(field.simpleName);
    const named = (word: string) => numbers.find(field => isTotal(field) && _.words(field.simpleName).some(own => own.toLowerCase() === word));
    const main: Field | undefined = MAIN_WORDS.map(named).find(Boolean) ?? numbers[0];
    const others = numbers.filter(field => field !== main);
    const second = others.find(isTotal) ?? others[0];
    /** Without a number, counts rows. A table keeps its columns by field, so the count needs another field than the group. */
    const measure = (number: Field | undefined, group?: Field): Pill => number
        ? toPill(number, isTotal(number) ? AggregationType.SUM : AggregationType.AVERAGE)
        : { ...toPill(fields.find(field => field !== group) ?? fields[0]), id: 'rows', simpleName: 'rows' };

    // --- What to split it by ---
    const dates = source.fields.dimensions.filter(field => field.type === FieldType.DATETIME);
    const date = dates.find(field => findRange(rows, field).some(({ from, to }) => {
        const grain = suggestGrain([from, to]);
        return toPeriod(from, grain) !== toPeriod(to, grain);
    }));
    // Counting rows that are all different says nothing
    const groups = source.fields.dimensions.flatMap(field => readGroup(rows, field)).filter(group => main || !group.isUnique);
    const [few, many] = _.partition(groups, group => group.size <= MAX_BARS);

    for (const number of _.compact([main, second])) {
        add(kpis, ChartType.KPI, { values: [measure(number)] }, date && { kpiSettings: { dateField: toPill(date).name } });
    }
    // More rows are neither good nor bad
    if (!main) add(kpis, ChartType.KPI, { values: [measure(undefined)] }, { kpiSettings: { riseIs: 'neutral', ...(date && { dateField: toPill(date).name }) } });

    /** Shares and layers only add up for totals without a minus. */
    const hasParts = (number: Field | undefined) => rows.length >= ROWS_FOR_SHAPES && (!number || (isTotal(number) && ranged.some(({ field, range }) => field === number && range.min >= 0)));
    const findBest = (number: Field | undefined, options: Group[]): Group | undefined =>
        (number && _.maxBy(options, ({ field }) => explains(rows, field.name, number.name))) || options[0];

    // Each category once, as long as there is another
    const first = findBest(main, few);
    const rest = few.filter(group => group !== first);
    const next = rest.length > 0 ? { group: findBest(second ?? main, rest)!, number: second ?? main } : first && second ? { group: first, number: second } : undefined;
    const third = hasParts(main) ? findBest(main, rest.filter(group => group !== next?.group)) : undefined;

    const layers = hasParts(main) ? [next?.group, first].find(group => group && group.size <= MAX_PARTS) : undefined;
    if (date) add(charts, layers ? ChartType.AREA : ChartType.LINE, { rows: [toPill(date)], columns: layers ? [toPill(layers.field)] : [], values: [measure(main, date)] });

    const addGroup = (chartType: ChartType, number: Field | undefined, { field }: Group) => {
        const value = measure(number, field);
        // Years and other numbers keep their own order
        const isOrdered = typeof rows.find(row => !isBlank(row[field.name]))![field.name] === 'number';
        add(charts, chartType, { rows: [toPill(field)], values: [value] }, isOrdered ? {} : { sort: [{ fieldName: value.name, order: 'desc' }] });
    };
    if (first) {
        // Not every question is a row of bars: shares as a ring, a ranking as bars, a third category as areas
        addGroup(next && next.group !== first && hasParts(main) && first.size <= MAX_PARTS ? ChartType.PIE : ChartType.BAR, main, first);
        if (next) addGroup(ChartType.BAR, next.number, next.group);
        if (third) addGroup(ChartType.TREEMAP, main, third);
    } else if (many.length > 0 && fields.length > 1) {
        const { field } = _.minBy(many, 'size')!;
        const value = measure(main, field);
        // The whole list, so that the largest stay on top when the data changes
        add(charts, ChartType.TABLE, { rows: [toPill(field)], values: [value] }, { sort: [{ fieldName: value.name, order: 'desc' }] });
    }

    return { name, widgets: [...kpis, ...charts], layouts: arrange(kpis, charts) };
};

/** The numbers stand beside the first chart, the other charts below. Narrow screens put everything in one column. */
const arrange = (kpis: WidgetState[], charts: WidgetState[]): DashboardPage['layouts'] => {
    // Tall enough for a table to show ten rows and the total
    const heightOf = (list: WidgetState[]) => (list.some(widget => widget.chartType === ChartType.TABLE) ? 14 : 8);
    const row = (list: WidgetState[], cols: number, y: number, h: number, left = 0): WidgetLayout[] =>
        list.map((widget, i) => ({ i: widget.id, x: left + (i * cols) / list.length, y, w: cols / list.length, h }));

    const [first, ...rest] = charts;
    const top = first ? heightOf([first]) : 4;
    const lg = first ? [
        ...kpis.map(({ id }, i) => ({ i: id, x: 0, y: (i * top) / kpis.length, w: 6, h: top / kpis.length })),
        ...row([first], 18, 0, top, 6),
        ...row(rest, 24, top, heightOf(rest)),
    ] : row(kpis, 24, 0, top);

    const narrow = (cols: number) => {
        let y = 4;
        return [...row(kpis, cols, 0, 4), ...charts.flatMap(chart => {
            const h = heightOf([chart]);
            y += h;
            return row([chart], cols, y - h, h);
        })];
    };
    return { lg, sm: narrow(12), xs: narrow(8), xxs: narrow(4) };
};
