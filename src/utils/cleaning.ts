import * as _ from 'lodash-es';
import { DataSource, Field, FieldType, TransformationType } from './types';
import { findStrayText } from './dataSummary';
import { findPeriodColumns } from './periodColumns';
import { isBlank, isDayFirst, isIdentifier, looksLikeDate, toDateText } from './importData';

type Row = Record<string, any>;

export interface CleaningOption {
    label: string;
    payload: Record<string, any>;
    examples: { before: string; after: string }[];
    /** What is lost by it */
    note?: string;
}

/** A problem that was found, with one or two steps that would fix it. Finding it changes nothing. */
export interface CleaningSuggestion {
    id: string;
    title: string;
    type: TransformationType;
    options: CleaningOption[];
}

const MAX_NAMES = 500;
const MAX_EXAMPLES = 3;
const MAX_TYPOS = 5;
/** A spelling is a likely mistake when it is this much rarer than one that is a letter away */
const RARE = 10;

const count = (amount: number, word: string) => `${amount.toLocaleString()} ${word}${amount === 1 ? '' : 's'}`;
/** Spaces at the ends are what the suggestion is about, so they are made visible */
const show = (value: unknown) => _.truncate(String(value), { length: 40 }).replace(/^\s+|\s+$/g, spaces => '␣'.repeat(spaces.length));
const simplify = (text: string) => text.trim().replace(/\s+/g, ' ').toLowerCase();

/** One letter added, left out, changed or swapped with the next one. */
export const isOneLetterOff = (a: string, b: string): boolean => {
    if (a === b || Math.abs(a.length - b.length) > 1) return false;
    let start = 0;
    while (start < a.length && a[start] === b[start]) start++;
    const rest = (text: string, from: number) => text.slice(from);
    if (a.length > b.length) return rest(a, start + 1) === rest(b, start);
    if (a.length < b.length) return rest(a, start) === rest(b, start + 1);
    return rest(a, start + 1) === rest(b, start + 1) || (a[start] === b[start + 1] && a[start + 1] === b[start] && rest(a, start + 2) === rest(b, start + 2));
};

const findSpellings = (rows: Row[], { name, simpleName }: Field): CleaningSuggestion[] => {
    const counts = new Map<string, number>();
    for (const row of rows) {
        const value = row[name];
        if (typeof value !== 'string' || isBlank(value)) continue;
        counts.set(value, (counts.get(value) ?? 0) + 1);
        if (counts.size > MAX_NAMES) return [];
    }
    const suggestions: CleaningSuggestion[] = [];
    const groups = Object.entries(_.groupBy(Array.from(counts.keys()), simplify));
    /** The usual spelling of each name, and how often the name is there in any spelling */
    const names = groups.map(([key, spellings]) => {
        // The tidier one when two are used equally often
        const [usual] = _.orderBy(spellings, [spelling => counts.get(spelling), spelling => spelling === spelling.trim()], ['desc', 'desc']);
        return { key, to: usual.trim().replace(/\s+/g, ' '), spellings, uses: _.sumBy(spellings, spelling => counts.get(spelling)!) };
    });
    const replacements = names.flatMap(({ to, spellings }) => spellings.filter(spelling => spelling !== to).map(from => ({ from, to })));
    const cells = (list: { from: string }[]) => count(_.sumBy(list, ({ from }) => counts.get(from)!), 'cell');
    const toExamples = (list: { from: string; to: string }[]) => list.slice(0, MAX_EXAMPLES).map(({ from, to }) => ({ before: show(from), after: show(to) }));
    if (replacements.length > 0) {
        suggestions.push({
            id: `${name}:spelling:${JSON.stringify(replacements)}`, type: TransformationType.REPLACE_VALUES,
            title: `${simpleName}: ${cells(replacements)} differ only in capitals or spaces`,
            options: [{ label: 'Use one spelling', payload: { fieldName: name, replacements }, examples: toExamples(replacements) }],
        });
    }
    // "Store 1" and "Store 2" are a letter apart and both right
    const words = _.orderBy(names.filter(({ key }) => key.length >= 5 && !/\d/.test(key)), 'uses', 'desc');
    let typos = 0;
    for (let i = words.length - 1; i > 0 && typos < MAX_TYPOS; i--) {
        const rare = words[i];
        const right = words.find(word => word.uses >= rare.uses * RARE && isOneLetterOff(word.key, rare.key));
        if (!right) continue;
        const wrong = rare.spellings.map(from => ({ from, to: right.to }));
        typos++;
        suggestions.push({
            id: `${name}:typo:${rare.key}:${right.key}`, type: TransformationType.REPLACE_VALUES,
            title: `${simpleName}: is "${rare.to}" a typing mistake?`,
            options: [{ label: `Change to "${_.truncate(right.to, { length: 24 })}"`, payload: { fieldName: name, replacements: wrong }, examples: toExamples(wrong), note: `"${rare.to}" is in ${cells(wrong)}, "${right.to}" in ${right.uses.toLocaleString()}.` }],
        });
    }
    return suggestions;
};

const findNumbers = (rows: Row[], field: Field): CleaningSuggestion[] => {
    const stray = findStrayText(rows, field);
    if (!stray) return [];
    return [{
        id: `${field.name}:number`, type: TransformationType.CHANGE_TYPE, title: `${field.simpleName}: numbers saved as text`,
        options: [{
            label: 'Make them numbers', payload: { name: field.name, to: FieldType.MEASURE }, examples: [{ before: show(stray.example), after: 'empty' }],
            note: `${count(stray.count, 'cell')} ${stray.count === 1 ? 'is' : 'are'} no number and will be empty.`,
        }],
    }];
};

const findDates = (rows: Row[], { name, simpleName }: Field): CleaningSuggestion[] => {
    const values: string[] = [];
    let others = 0;
    for (const row of rows) {
        const value = row[name];
        if (isBlank(value)) continue;
        if (looksLikeDate(value)) values.push(value);
        // Ordinary text is recognised early
        else if (++others * 5 > rows.length) return [];
    }
    if (values.length === 0 || others * 5 > values.length) return [];
    const dayFirst = isDayFirst(values);
    // Only dates that would change, and with a choice only those where it matters
    const telling = values.filter(value => (dayFirst === null ? toDateText(value, true) !== toDateText(value, false) : toDateText(value, dayFirst) !== value));
    // One example of each way of writing
    const examples = _.uniqBy(telling, value => value.trim().replace(/\d+/g, '0').replace(/[a-z]+/gi, 'a'));
    const toOption = (isDay: boolean, label: string): CleaningOption => {
        const lost = others + values.filter(value => toDateText(value, isDay) === null).length;
        return {
            label, payload: { fieldName: name, dayFirst: isDay }, examples: examples.slice(0, MAX_EXAMPLES).map(before => ({ before: show(before), after: toDateText(before, isDay) ?? 'empty' })),
            ...(lost > 0 && { note: `${count(lost, 'cell')} cannot be read this way and will be empty.` }),
        };
    };
    return [{
        id: `${name}:date`, type: TransformationType.CONVERT_TO_DATETIME,
        title: dayFirst === null ? `${simpleName}: dates saved as text. Which number is the day?` : `${simpleName}: dates saved as text`,
        options: dayFirst === null ? [toOption(true, 'The first is the day'), toOption(false, 'The second is the day')] : [toOption(dayFirst, 'Make them dates')],
    }];
};

const findRepeats = (rows: Row[], fields: Field[]): CleaningSuggestion[] => {
    if (fields.length < 2) return [];
    const seen = new Set<string>();
    let repeats = 0;
    let example: Row | undefined;
    for (const row of rows) {
        const key = JSON.stringify(fields.map(({ name }) => row[name] ?? null));
        if (!seen.has(key)) { seen.add(key); continue; }
        repeats++;
        example ??= row;
    }
    if (!example) return [];
    const text = fields.map(({ name }) => example![name]).filter(value => !isBlank(value)).slice(0, 4).join(', ');
    return [{
        id: 'repeats', type: TransformationType.REMOVE_DUPLICATES, title: `${count(repeats, 'row')} ${repeats === 1 ? 'is an exact copy' : 'are exact copies'} of an earlier row`,
        options: [{ label: repeats === 1 ? 'Remove the copy' : 'Remove the copies', payload: {}, examples: [{ before: show(text), after: 'there once' }], note: 'Leave them if the same thing can really happen twice, such as two equal sales on one day.' }],
    }];
};

const findWide = (rows: Row[], fields: Field[]): CleaningSuggestion[] => {
    const columns = findPeriodColumns(fields.map(field => field.name));
    if (columns.length === 0 || rows.length === 0) return [];
    const list = `${columns[0]} to ${columns.at(-1)}`;
    return [{
        id: `wide:${columns.join('|')}`, type: TransformationType.UNPIVOT, title: `${list} are ${columns.length} columns. Charts need them as rows.`,
        // The names and the year are asked for first
        options: [{ label: 'Turn them into rows', payload: { columns }, examples: [{ before: `${columns.length} columns`, after: 'a date column and a value column' }] }],
    }];
};

/** Reads rows after the cleaning steps, so that a suggestion goes away once its step is there. */
export const findCleaning = (rows: Row[], { dimensions, measures }: DataSource['fields']): CleaningSuggestion[] => {
    const columns = dimensions.filter(field => field.type === FieldType.DIMENSION && !field.isCalculated).flatMap(field => {
        const dates = findDates(rows, field);
        if (dates.length > 0) return dates;
        const numbers = findNumbers(rows, field);
        return numbers.length > 0 || isIdentifier(field.simpleName) ? numbers : findSpellings(rows, field);
    });
    return [...findWide(rows, [...dimensions, ...measures]), ...columns, ...findRepeats(rows, [...dimensions, ...measures])];
};
