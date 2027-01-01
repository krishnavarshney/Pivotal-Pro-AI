import { DataSource, Field, FieldType } from './types';
import { ImportedTable, isBlank, isDayFirst, parseNumber, toDateText } from './importData';

type Row = Record<string, any>;
export type UpdateMode = 'replace' | 'append';

export interface UpdatePlan {
    table: Pick<ImportedTable, 'rows' | 'fields'>;
    /** Rows that come from the file, without the skipped ones */
    fromFile: number;
    /** Columns the source has and the file does not, and the other way round */
    missing: string[];
    added: string[];
    /** Rows of the file that the source already has */
    repeated: number;
    notes: string[];
    /** Dates such as 03/04/2024, where the file does not say which number is the day */
    unclearDate?: { field: string; example: string };
    /** Why this file cannot be used */
    problem?: string;
}

const count = (amount: number, word: string) => `${amount.toLocaleString()} ${word}${amount === 1 ? '' : 's'}`;
const listOf = ({ dimensions, measures }: DataSource['fields']) => [...dimensions, ...measures];
const simplify = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();

/** The column of the file for each field, by name. A different case or extra spaces still match when only one column does. */
const matchColumns = (fields: Field[], columns: string[]): Map<string, string> => {
    const free = new Set(columns);
    const matches = new Map<string, string>();
    for (const { name } of fields) if (free.delete(name)) matches.set(name, name);
    for (const { name } of fields) {
        if (matches.has(name)) continue;
        const similar = [...free].filter(column => simplify(column) === simplify(name));
        if (similar.length !== 1) continue;
        matches.set(name, similar[0]);
        free.delete(similar[0]);
    }
    return matches;
};

/**
 * Works out what a source looks like with the rows of a file, and changes nothing.
 * A field keeps the type it has, because charts and cleaning steps count on it. What cannot be read that way becomes empty and is counted.
 */
export const planUpdate = (
    source: Pick<DataSource, 'data' | 'fields'>, file: Pick<ImportedTable, 'rows' | 'fields'>, mode: UpdateMode,
    { skipRepeated = true, dayFirst }: { skipRepeated?: boolean; dayFirst?: boolean } = {},
): UpdatePlan => {
    const own = listOf(source.fields);
    const theirs = listOf(file.fields);
    const matches = matchColumns(own, theirs.map(field => field.name));
    const used = new Set(matches.values());
    const added = theirs.filter(field => !used.has(field.name));
    const missing = own.filter(field => !matches.has(field.name)).map(field => field.name);
    const notes: string[] = [];
    const result = { table: { rows: source.data, fields: source.fields }, fromFile: 0, missing, added: added.map(field => field.name), repeated: 0, notes };
    if (matches.size === 0) return { ...result, problem: 'No column of this file has the name of a column you have. Add it as new data instead.' };

    const rows: Row[] = file.rows.map(() => ({}));
    const types = new Map<string, Field>();
    /** Text columns that hold numbers on one side only */
    const asText: string[] = [];
    let unclearDate: UpdatePlan['unclearDate'];

    for (const field of own) {
        const column = matches.get(field.name);
        if (column === undefined) {
            if (mode === 'append') rows.forEach(row => { row[field.name] = null; });
            continue;
        }
        const values = file.rows.map(row => row[column]);
        const hadValues = source.data.some(row => !isBlank(row[field.name]));
        if (!hadValues) {
            const { type } = theirs.find(({ name }) => name === column)!;
            types.set(field.name, { ...field, type });
            rows.forEach((row, i) => { row[field.name] = values[i] ?? null; });
            continue;
        }

        let read = (value: any): any => value;
        if (field.type === FieldType.MEASURE) read = value => (typeof value === 'number' ? value : typeof value === 'string' ? parseNumber(value) : null);
        else if (field.type === FieldType.DATETIME) {
            const found = isDayFirst(values);
            if (found === null) {
                const example = values.find(value => typeof value === 'string' && /^\d{1,2}[/.-]\d{1,2}[/.-]\d{4}/.test(value.trim()));
                unclearDate ??= { field: field.simpleName, example: String(example).trim() };
            }
            const isDayBeforeMonth = found ?? dayFirst ?? false;
            read = value => toDateText(value, isDayBeforeMonth);
        }
        let filled = 0;
        let unreadable = 0;
        let example = '';
        rows.forEach((row, i) => {
            const value = values[i];
            const isEmpty = isBlank(value);
            row[field.name] = isEmpty ? null : read(value);
            if (isEmpty) return;
            filled++;
            if (row[field.name] !== null) return;
            unreadable++;
            example ||= String(value).trim();
        });
        const kind = field.type === FieldType.MEASURE ? 'number' : 'date';
        if (unreadable * 2 > filled) return { ...result, problem: `"${field.simpleName}" holds ${kind}s, but in this file it has text such as "${example}".` };
        if (unreadable > 0) notes.push(`${count(unreadable, 'cell')} of ${field.simpleName} ${unreadable === 1 ? 'is' : 'are'} not a ${kind}, such as "${example}", and will be empty.`);
        if (field.type === FieldType.DIMENSION && mode === 'append') {
            const isText = (row: Row) => typeof row[field.name] === 'string';
            const [here, there] = [source.data.some(isText), rows.some(isText)];
            if (here !== there) asText.push(field.name);
        }
    }
    added.forEach(({ name }) => rows.forEach((row, i) => { row[name] = file.rows[i][name] ?? null; }));

    const kept = own.filter(field => mode === 'append' || matches.has(field.name)).map(field => types.get(field.name) ?? field);
    const isMeasure = (field: Field) => field.type === FieldType.MEASURE;
    const all = [...kept, ...added];
    const fields = { dimensions: all.filter(field => !isMeasure(field)), measures: all.filter(isMeasure) };
    const done = { ...result, unclearDate };
    if (mode === 'replace') return { ...done, table: { rows, fields }, fromFile: rows.length };

    // 7 in one file and "7" in the other are the same shop
    const toText = (row: Row) => { for (const name of asText) if (typeof row[name] === 'number') row[name] = String(row[name]); return row; };
    rows.forEach(toText);
    const before = asText.length > 0 || added.length > 0
        ? source.data.map(row => toText({ ...row, ...Object.fromEntries(added.map(({ name }) => [name, null])) })) : source.data;
    const names = all.map(field => field.name);
    // Compared without the columns that are new here, which the older rows cannot have
    const compared = [...matches.keys()];
    const keyOf = (row: Row) => JSON.stringify(compared.map(name => row[name] ?? null));
    const known = new Set(before.map(keyOf));
    const isRepeated = rows.map(row => known.has(keyOf(row)));
    const repeated = isRepeated.filter(Boolean).length;
    const fresh = skipRepeated ? rows.filter((_row, i) => !isRepeated[i]) : rows;
    return { ...done, repeated, fromFile: fresh.length, table: { rows: [...before, ...fresh].map(row => (names.every(name => name in row) ? row : { ...Object.fromEntries(names.map(name => [name, null])), ...row })), fields } };
};
