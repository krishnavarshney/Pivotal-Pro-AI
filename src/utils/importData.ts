import Papa from 'papaparse';
import { DataSource, FieldType } from './types';
import { formatDateKey } from './dataProcessing/aggregation';

type Row = Record<string, any>;
export interface ImportedTable {
    rows: Row[];
    fields: DataSource['fields'];
    /** Something the person should check, because the file does not say how to read it. */
    warning?: string;
}

const NUMBER = /^-?(\d+|\d{1,3}(,\d{3})+)(\.\d+)?(e[-+]?\d+)?$/i;
const CURRENCY = /^(-?)[$€£₹]\s?/;
// Postcodes, phone numbers and ids lose information when read as numbers
const HAS_LEADING_ZERO = /^-?0\d/;

/** Returns the number a piece of text stands for, or null when it is not one. */
export const parseNumber = (text: string): number | null => {
    const plain = text.trim().replace(CURRENCY, '$1');
    if (!NUMBER.test(plain) || HAS_LEADING_ZERO.test(plain)) return null;
    const value = Number(plain.replace(/,/g, ''));
    return plain.replace(/\D/g, '').length > 15 && Number.isInteger(value) ? null : value;
};

// "Row ID", "customerId", "Postal Code": whole numbers that name something, so adding them up means nothing
const IS_LABEL = /(^|[^a-z])(id|ids|zip|zip ?code|post ?code|postal ?code|pin ?code|sku|ean|isbn)$|(^|[^a-z])(phone|mobile|order|invoice|account|customer)[ _-]?(no|number)\.?$|[ _-]code$/i;
const ENDS_IN_ID = /[a-z](Id|ID)$/;
const IS_YEAR = /(^|[ _-])year$/i;

/** Order numbers, postcodes and the like tell rows apart. They do not group them. */
export const isIdentifier = (name: string): boolean => IS_LABEL.test(name) || ENDS_IN_ID.test(name);

/** Whole numbers that are a name or a year belong with the categories. The type can be changed under Clean. */
export const isLabel = (name: string, values: any[]): boolean => {
    const numbers = values.filter(value => value !== null);
    if (!numbers.every(Number.isInteger)) return false;
    return isIdentifier(name) || (IS_YEAR.test(name) && numbers.every(value => value >= 1800 && value <= 2200));
};

export const isBlank = (value: unknown) => value === null || value === undefined || (typeof value === 'string' && value.trim() === '');

const ISO_DATE = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}.*)?$/;
const SLASH_DATE = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/;

/**
 * Returns how to turn a text column into sortable dates, or null when it does not hold dates.
 * 11/8/2016 could be August or November: some row with a number above 12 has to settle it for the whole column.
 */
export const dateReader = (values: unknown[]): ((value: any) => string) | null => {
    if (values.every(v => v instanceof Date)) return formatDateKey;
    if (values.every(v => v instanceof Date || (typeof v === 'string' && ISO_DATE.test(v.trim())))) return v => (v instanceof Date ? formatDateKey(v) : v.trim());

    const parts: number[][] = [];
    for (const value of values) {
        const match = typeof value === 'string' && SLASH_DATE.exec(value.trim());
        if (!match) return null;
        parts.push([Number(match[1]), Number(match[2])]);
    }
    const isDayFirst = parts.some(([first]) => first > 12);
    const isMonthFirst = parts.some(([, second]) => second > 12);
    if (isDayFirst === isMonthFirst) return null;
    return value => {
        const [, first, second, year] = SLASH_DATE.exec(value.trim())!;
        const [day, month] = isDayFirst ? [first, second] : [second, first];
        return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
    };
};

/**
 * Why a column of dates such as 03/04/2024 cannot be read: rows disagree on which number is the day, a value such as
 * 13/25/2024 is no date, or nothing settles the order. Null for any other column.
 */
export const findUnclearDate = (values: unknown[]): { example: string; reason: 'mixed' | 'invalid' | 'undecided' } | null => {
    let isDayFirst = false;
    let isMonthFirst = false;
    let ambiguous = '';
    let invalid = '';
    for (const value of values) {
        const match = typeof value === 'string' && SLASH_DATE.exec(value.trim());
        if (!match) return null;
        const [first, second] = [Number(match[1]) > 12, Number(match[2]) > 12];
        // Neither number can be the month, so it says nothing about the order
        if (first && second) invalid ||= value.trim();
        else if (first) isDayFirst = true;
        else if (second) isMonthFirst = true;
        else ambiguous ||= value.trim();
    }
    if (isDayFirst && isMonthFirst) return { example: ambiguous || String(values[0]).trim(), reason: 'mixed' };
    if (invalid) return { example: invalid, reason: 'invalid' };
    if (values.length === 0 || isDayFirst || isMonthFirst) return null;
    return { example: ambiguous, reason: 'undecided' };
};

const LOOSE_DATE = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:[ T](\d{1,2}:\d{2}(?::\d{2})?))?$/;

const NAMED_DATE = /^(\d{1,2}(st|nd|rd|th)?[ -])?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?[ -](\d{1,2}(st|nd|rd|th)?,? )?\d{4}$/i;

/** Stricter than reading a date: the browser would also find one in "Model 2023". */
export const looksLikeDate = (value: unknown): value is string => typeof value === 'string' && [ISO_DATE, LOOSE_DATE, NAMED_DATE].some(pattern => pattern.test(value.trim()));

/** Whether 03/04/2024 is the 3rd of April in this column. Null when the rows do not settle it. */
export const isDayFirst = (values: unknown[]): boolean | null => {
    const dates = values.flatMap(value => (typeof value === 'string' && LOOSE_DATE.exec(value.trim())) || []) as string[];
    let [day, month] = [false, false];
    for (let i = 0; i < dates.length; i += 5) {
        if (Number(dates[i + 1]) > 12) day = true;
        if (Number(dates[i + 2]) > 12) month = true;
    }
    if (dates.length === 0) return false;
    return day === month ? null : day;
};

/** Reads one cell as a date, in the text form every date has here. Null when it is not a date. */
export const toDateText = (value: unknown, dayFirst: boolean): string | null => {
    if (isBlank(value)) return null;
    if (value instanceof Date) return isNaN(value.getTime()) ? null : formatDateKey(value);
    if (typeof value === 'number' && Number.isInteger(value) && value >= 1800 && value <= 2200) return `${value}-01-01`;
    if (typeof value === 'string') {
        const text = value.trim();
        if (ISO_DATE.test(text)) return text;
        const parts = LOOSE_DATE.exec(text);
        if (parts) {
            const [, first, second, year, time] = parts;
            const [day, month] = dayFirst ? [first, second] : [second, first];
            if (Number(month) < 1 || Number(month) > 12 || Number(day) < 1 || Number(day) > 31) return null;
            return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}${time ? ` ${time.padStart(time.length + (time.indexOf(':') === 1 ? 1 : 0), '0')}` : ''}`;
        }
        // "Jan 5, 2023" is a date. The browser would also find one in "Order 5".
        if (!/\b\d{4}\b/.test(text)) return null;
    }
    const date = new Date(value as string | number);
    return isNaN(date.getTime()) ? null : formatDateKey(date);
};

const isRecord = (value: any): value is Row => typeof value === 'object' && value !== null && !Array.isArray(value) && !(value instanceof Date);

/** Puts what is inside a record into columns of its own: `{ customer: { name } }` becomes `customer.name`. */
export const flatten = (row: Row): Row => {
    if (!Object.values(row).some(value => typeof value === 'object' && value !== null)) return row;
    const flat: Row = {};
    const add = (value: any, name: string) => {
        if (isRecord(value)) for (const key in value) add(value[key], name ? `${name}.${key}` : key);
        else flat[name] = Array.isArray(value) && !value.some(item => typeof item === 'object' && item !== null) ? value.join(', ') : value;
    };
    add(row, '');
    return flat;
};

/** The records in a JSON answer and where they are. Some come as the list itself, others wrap it: `{ result: { items: [...] } }`. The longest list counts, because short ones mostly describe the columns. */
export const findList = (body: unknown): { path: string[]; rows: Row[] } | null => {
    let found: { path: string[]; rows: Row[] } | null = null;
    const search = (value: any, path: string[]) => {
        if (Array.isArray(value)) {
            if (isRecord(value[0]) && value.length > (found?.rows.length ?? 0)) found = { path, rows: value.filter(isRecord) };
        } else if (isRecord(value) && path.length < 5) Object.entries(value).forEach(([key, inner]) => search(inner, [...path, key]));
    };
    search(body, []);
    return found;
};

/** The list at the place where an earlier page had it. */
export const readList = (body: any, path: string[]): Row[] | null => {
    const list = path.reduce((value, key) => value?.[key], body);
    return Array.isArray(list) ? list.filter(isRecord) : null;
};

/**
 * Gives every row the same columns and decides per column, not per cell, whether it is numeric.
 * One stray "N/A" keeps a column as text instead of producing a mix of both.
 */
export const toTable = (source: Row[]): ImportedTable => {
    const columns = new Set<string>();
    for (const row of source) {
        for (const key in row) {
            columns.add(key);
            const value = row[key];
            // The database cannot store NUL. It mostly means UTF-16 without a byte order mark, so dropping it would garble letters such as é.
            if (key.includes('\0') || (typeof value === 'string' && value.includes('\0'))) {
                throw new Error('This data holds characters that cannot be saved. Save the file as "CSV UTF-8" and upload it again.');
            }
        }
    }

    const rows: Row[] = source.map(() => ({}));
    const fields: ImportedTable['fields'] = { dimensions: [], measures: [] };
    let unnamed = 0;

    for (const column of columns) {
        let hasValue = false;
        let isNumeric = true;
        for (const row of source) {
            const value = row[column];
            if (isBlank(value)) continue;
            hasValue = true;
            if (typeof value === 'number' ? Number.isFinite(value) : typeof value === 'string' && parseNumber(value) !== null) continue;
            isNumeric = false;
            break;
        }
        const trimmed = column.trim();
        const isUnnamed = trimmed === '' || trimmed.startsWith('__EMPTY');
        if (isUnnamed && !hasValue) continue;
        const name = isUnnamed ? `Column ${++unnamed}` : trimmed;

        const numeric = hasValue && isNumeric;
        const readDate = hasValue && !isNumeric ? dateReader(source.map(row => row[column]).filter(value => !isBlank(value))) : null;
        source.forEach((row, i) => {
            const value = row[column];
            if (isBlank(value)) rows[i][name] = null;
            else if (numeric) rows[i][name] = typeof value === 'number' ? value : parseNumber(value);
            // Dates become text here, because that is what they are after the first save anyway
            else if (readDate) rows[i][name] = readDate(value);
            else if (value instanceof Date) rows[i][name] = formatDateKey(value);
            else if (typeof value === 'object') rows[i][name] = JSON.stringify(value);
            else rows[i][name] = value;
        });
        const isMeasure = numeric && !isLabel(name, rows.map(row => row[name]));
        fields[isMeasure ? 'measures' : 'dimensions'].push({ name, simpleName: name, type: isMeasure ? FieldType.MEASURE : readDate ? FieldType.DATETIME : FieldType.DIMENSION });
    }
    return { rows, fields };
};

/**
 * Excel's plain "CSV" is not UTF-8 but the old encoding of the computer, where é and € would turn into "�".
 * The file does not name its encoding, so this reads it as the Western European one and says so.
 */
export const detectEncoding = async (file: Blob): Promise<{ encoding?: string; warning?: string }> => {
    const [first, second] = new Uint8Array(await file.slice(0, 2).arrayBuffer());
    if ((first === 0xff && second === 0xfe) || (first === 0xfe && second === 0xff)) return {}; // UTF-16, the browser sees it

    const decoder = new TextDecoder();
    let broken = 0;
    let readable = 0;
    const count = (text: string) => {
        for (const [letters] of text.matchAll(/[^\x00-\x7f]+/g)) {
            for (const letter of letters) letter === '\ufffd' ? broken++ : readable++;
        }
    };
    const PIECE = 4 * 1024 * 1024;
    for (let at = 0; at < file.size; at += PIECE) count(decoder.decode(await file.slice(at, at + PIECE).arrayBuffer(), { stream: true }));
    count(decoder.decode());

    if (broken === 0) return {};
    // A UTF-8 file with a few damaged letters stays UTF-8, or all its other letters would break
    if (readable >= broken) return { warning: 'Some letters in this file are damaged and show as "�".' };
    return {
        encoding: 'windows-1252',
        warning: 'This file does not use UTF-8, so its letters were read as Western European. If names look wrong, save it as "CSV UTF-8" and upload it again.',
    };
};

export const readCsv = (input: File | string, encoding?: string): Promise<Row[]> =>
    new Promise((resolve, reject) => {
        Papa.parse<Row>(input as any, {
            header: true,
            skipEmptyLines: 'greedy',
            encoding,
            // Without an encoding the browser follows a UTF-16 byte order mark. Reading in chunks (step, chunk) would lose it after the first.
            // Keeps the page responsive while a large file is read
            worker: typeof input !== 'string',
            complete: ({ data }) => {
                // Cells beyond the header end up here
                data.forEach(row => delete row.__parsed_extra);
                resolve(data);
            },
            error: reject,
        });
    });

const readExcel = async (file: File): Promise<Row[]> => {
    const XLSX = await import('@e965/xlsx');
    const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
    for (const name of workbook.SheetNames) {
        const rows = XLSX.utils.sheet_to_json<Row>(workbook.Sheets[name], { defval: null });
        if (rows.length > 0) return rows;
    }
    return [];
};

export const readCsvText = async (text: string): Promise<ImportedTable> => toTable(await readCsv(text));

export const readFile = async (file: File): Promise<ImportedTable> => {
    const extension = file.name.split('.').pop()?.toLowerCase();
    let rows: Row[];
    let warning: string | undefined;
    if (extension === 'csv' || extension === 'tsv' || extension === 'txt') {
        const detected = await detectEncoding(file);
        warning = detected.warning;
        rows = await readCsv(file, detected.encoding);
    }
    else if (extension === 'xlsx' || extension === 'xls') rows = await readExcel(file);
    else if (extension === 'json') {
        const found = findList(JSON.parse(await file.text()));
        if (!found) throw new Error('A JSON file must contain a list of records.');
        rows = found.rows.map(flatten);
    } else throw new Error('This file type is not supported. Use CSV, TSV, Excel or JSON.');

    const table = toTable(rows);
    if (table.rows.length === 0 || table.fields.dimensions.length + table.fields.measures.length === 0) {
        throw new Error('There are no rows in this file.');
    }
    return { ...table, warning };
};
