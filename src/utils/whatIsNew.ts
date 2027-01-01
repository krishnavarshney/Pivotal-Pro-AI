import * as _ from 'lodash-es';
import { AggregationType, ChartType, DataSource, Field, FieldType, Pill, WidgetState } from './types';
import { toGroupValue } from './dataProcessing/aggregation';
import { formatValue } from './dataProcessing/formatting';
import { formatPeriod, toPeriod } from './dataProcessing/periods';
import { generateTitle } from './dataProcessing/widgetProcessor';
import { isBlank, isIdentifier } from './importData';
import { isRate } from './insights';

type Row = Record<string, any>;

export interface NewsItem {
    text: string;
    /** Shows what the sentence says */
    widget: WidgetState;
}

const MAX_TOTALS = 3;
const MAX_NAMES = 50;
const MAX_LISTED = 5;
const MAIN_WORDS = ['revenue', 'sales', 'amount', 'total', 'value'];

const count = (amount: number, word: string) => `${amount.toLocaleString()} ${word}${amount === 1 ? '' : 's'}`;
const listNames = (names: string[]) => {
    const shown = names.length > MAX_LISTED ? [...names.slice(0, MAX_LISTED - 1), `${names.length - MAX_LISTED + 1} more`] : names;
    return shown.length < 2 ? shown.join('') : `${shown.slice(0, -1).join(', ')} and ${shown[shown.length - 1]}`;
};
const showDay = (date: string) => formatPeriod(toPeriod(date, 'day'));

const sumOf = (rows: Row[], name: string) => rows.reduce((sum, row) => (Number.isFinite(row[name]) ? sum + row[name] : sum), 0);
const lastOf = (rows: Row[], name: string) => {
    let last = '';
    for (const row of rows) {
        const value = toGroupValue(row[name]);
        if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value) && value > last) last = value;
    }
    return last;
};
/** Null for a field with too many names to list, such as a customer. */
const namesOf = (rows: Row[], name: string): Set<string> | null => {
    const names = new Set<string>();
    for (const row of rows) {
        const value = toGroupValue(row[name]);
        if (isBlank(value)) continue;
        names.add(String(value));
        if (names.size > MAX_NAMES) return null;
    }
    return names;
};

/** Compares a source before and after an update, both with their cleaning steps applied. */
export const findNews = (before: DataSource, after: DataSource): NewsItem[] => {
    const { dimensions, measures } = after.fields;
    const isKnown = (field: Field) => [...before.fields.dimensions, ...before.fields.measures].some(({ name }) => name === field.name);
    const date = dimensions.find(field => field.type === FieldType.DATETIME);
    const totals = measures.filter(field => !isRate(field.simpleName));
    const main = MAIN_WORDS.map(word => totals.find(field => _.words(field.simpleName).some(own => own.toLowerCase() === word))).find(Boolean) ?? totals[0];

    const toPill = (field: Field, aggregation = AggregationType.COUNT): Pill => ({ id: field.name, name: `${after.name}.${field.name}`, simpleName: field.simpleName, type: field.type, aggregation });
    const show = (by: Field | undefined, number: Field | undefined): WidgetState => {
        const value = number ? toPill(number, AggregationType.SUM) : { ...toPill([...dimensions, ...measures].find(field => field !== by) ?? dimensions[0]), id: 'rows', simpleName: 'rows' };
        const chartType = !by ? ChartType.KPI : by.type === FieldType.DATETIME ? ChartType.LINE : ChartType.BAR;
        const widget: WidgetState = {
            id: 'new', title: '', chartType, displayMode: 'chart',
            shelves: { columns: [], rows: by ? [toPill(by)] : [], values: [value], filters: [] },
            subtotalSettings: { rows: false, columns: false, grandTotal: true },
            ...(chartType === ChartType.BAR && { sort: [{ fieldName: value.name, order: 'desc' }] }),
        };
        return { ...widget, title: generateTitle(widget) };
    };

    const news: NewsItem[] = [];
    const difference = after.data.length - before.data.length;
    news.push({
        text: difference === 0 ? `Still ${count(after.data.length, 'row')}.` : `${Math.abs(difference).toLocaleString()} ${difference > 0 ? 'more' : 'fewer'} ${Math.abs(difference) === 1 ? 'row' : 'rows'}, ${after.data.length.toLocaleString()} in total.`,
        widget: show(date, undefined),
    });

    if (date && isKnown(date)) {
        const [was, is] = [lastOf(before.data, date.name), lastOf(after.data, date.name)];
        if (was && is && was.slice(0, 10) !== is.slice(0, 10)) news.push({ text: `${date.simpleName} now runs to ${showDay(is)}. Before, it ended on ${showDay(was)}.`, widget: show(date, main) });
    }

    const moved = totals.filter(isKnown).flatMap(field => {
        const [was, is] = [sumOf(before.data, field.name), sumOf(after.data, field.name)];
        if (Math.abs(is - was) <= 1e-9 * Math.max(Math.abs(is), Math.abs(was))) return [];
        const percent = was > 0 && is >= 0 && (is - was) / was <= 10 ? ` (${is > was ? '+' : ''}${formatValue(((is - was) / was) * 100, { maximumFractionDigits: 1 })}%)` : '';
        return [{ text: `${field.simpleName} went from ${formatValue(was)} to ${formatValue(is)}${percent}.`, field }];
    });
    // The number people look at first comes first
    for (const { text, field } of _.sortBy(moved, ({ field: own }) => own !== main).slice(0, MAX_TOTALS)) news.push({ text, widget: show(date, field) });

    for (const field of dimensions) {
        if (field.type !== FieldType.DIMENSION || isIdentifier(field.simpleName) || !isKnown(field)) continue;
        const [was, is] = [namesOf(before.data, field.name), namesOf(after.data, field.name)];
        if (!was || !is) continue;
        const [fresh, gone] = [[...is].filter(name => !was.has(name)), [...was].filter(name => !is.has(name))];
        if (fresh.length > 0) news.push({ text: `New in ${field.simpleName}: ${listNames(fresh)}.`, widget: show(field, main) });
        if (gone.length > 0) news.push({ text: `No longer in ${field.simpleName}: ${listNames(gone)}.`, widget: show(field, main) });
    }
    return news;
};
