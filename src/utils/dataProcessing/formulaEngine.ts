import { Parameter } from '../types';
import { formatDateKey } from './aggregation';

const isBlank = (value: any) => value === undefined || value === null || value === '';
/** Blank cells are unknown, not zero. */
const numbersIn = (args: any[]) => args.filter(arg => !isBlank(arg)).map(Number);

/**
 * Reads the date as it is written. `new Date('2023-01-01')` means midnight in London, which is still 2022 in New York.
 * The parts are kept in UTC, so that every day has 24 hours.
 */
const readDate = (value: any): Date | null => {
    if (isBlank(value)) return null;
    const written = typeof value === 'string' ? /^\s*(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(value) : null;
    if (written) {
        const [year, month, day, hour = 0, minute = 0] = written.slice(1).map(part => (part === undefined ? undefined : Number(part)));
        return new Date(Date.UTC(year!, month! - 1, day, hour, minute));
    }
    const date = new Date(value);
    if (isNaN(date.getTime())) return null;
    return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours(), date.getMinutes()));
};

const variance = (args: any[]): number | null => {
    const numbers = numbersIn(args);
    if (numbers.length < 2) return null;
    const mean = numbers.reduce((a, b) => a + b, 0) / numbers.length;
    return numbers.reduce((sum, x) => sum + (x - mean) ** 2, 0) / (numbers.length - 1);
};

interface Total { sum: number; count: number; min: number; max: number }
const readTotal = (read: (total: Total) => number) => (total: Total | undefined) => (total ? read(total) : null);
const PER_GROUP = 'Per group';

/** `implementation` gets the values of one row. For a function with `isGroup` it gets the total of all rows in the group instead. */
interface FunctionDefinition { description: string; syntax: string; implementation: (...args: any[]) => any; category: string; isGroup?: boolean }

// --- FORMULA ENGINE ---
export const FORMULA_FUNCTION_DEFINITIONS: { [key: string]: FunctionDefinition } = {
    // Per group. Over all rows of the source, because page filters come later.
    GROUP_SUM: {
        description: 'Adds a number over all rows of the same group. Without a group, over all rows.', syntax: 'GROUP_SUM(number, [group1], ...)', category: PER_GROUP, isGroup: true,
        implementation: readTotal(t => t.sum),
    },
    GROUP_AVERAGE: {
        description: 'The average of a number over all rows of the same group.', syntax: 'GROUP_AVERAGE(number, [group1], ...)', category: PER_GROUP, isGroup: true,
        implementation: readTotal(t => t.sum / t.count),
    },
    GROUP_MIN: {
        description: 'The smallest number in the same group.', syntax: 'GROUP_MIN(number, [group1], ...)', category: PER_GROUP, isGroup: true,
        implementation: readTotal(t => t.min),
    },
    GROUP_MAX: {
        description: 'The largest number in the same group.', syntax: 'GROUP_MAX(number, [group1], ...)', category: PER_GROUP, isGroup: true,
        implementation: readTotal(t => t.max),
    },
    GROUP_COUNT: {
        description: 'Counts the rows of the same group where the value is not empty.', syntax: 'GROUP_COUNT(value, [group1], ...)', category: PER_GROUP, isGroup: true,
        implementation: (total: Total | undefined) => total?.count ?? 0,
    },

    // Text
    UPPER: {
        description: 'Converts a string to uppercase.', syntax: 'UPPER(text)', category: 'Text',
        implementation: (str: string) => (typeof str === 'string' ? str.toUpperCase() : str),
    },
    LOWER: {
        description: 'Converts a string to lowercase.', syntax: 'LOWER(text)', category: 'Text',
        implementation: (str: string) => (typeof str === 'string' ? str.toLowerCase() : str),
    },
    CONCAT: {
        description: 'Joins several text strings into one.', syntax: 'CONCAT(text1, [text2], ...)', category: 'Text',
        implementation: (...args: any[]) => args.join(''),
    },
    LEN: {
        description: 'Returns the number of characters in a text string.', syntax: 'LEN(text)', category: 'Text',
        implementation: (str: string) => (typeof str === 'string' ? str.length : 0),
    },
    TRIM: {
        description: 'Removes leading/trailing spaces from text.', syntax: 'TRIM(text)', category: 'Text',
        implementation: (str: string) => (typeof str === 'string' ? str.trim() : str),
    },
    LEFT: {
        description: 'Returns characters from the start of a string.', syntax: 'LEFT(text, num_chars)', category: 'Text',
        implementation: (str: string, count: number) => (typeof str === 'string' ? str.substring(0, count) : str),
    },
    RIGHT: {
        description: 'Returns characters from the end of a string.', syntax: 'RIGHT(text, num_chars)', category: 'Text',
        implementation: (str: string, count: number) => (typeof str === 'string' ? str.substring(str.length - count) : str),
    },
    MID: {
        description: 'Returns characters from the middle of a string.', syntax: 'MID(text, start_num, num_chars)', category: 'Text',
        implementation: (str: string, start: number, count: number) => (typeof str === 'string' ? str.substring(start - 1, start - 1 + count) : str),
    },

    // Numeric
    SUM: {
        description: 'Adds all the numbers in a range of cells.', syntax: 'SUM(number1, [number2], ...)', category: 'Numeric',
        implementation: (...args: number[]) => args.reduce((a, b) => a + (Number(b) || 0), 0),
    },
    AVERAGE: {
        description: 'Returns the average of its arguments.', syntax: 'AVERAGE(number1, [number2], ...)', category: 'Numeric',
        implementation: (...args: number[]) => {
            const numbers = numbersIn(args);
            return numbers.length === 0 ? null : numbers.reduce((a, b) => a + b, 0) / numbers.length;
        },
    },
    MIN: {
        description: 'Returns the smallest of its arguments.', syntax: 'MIN(number1, [number2], ...)', category: 'Numeric',
        implementation: (...args: number[]) => { const numbers = numbersIn(args); return numbers.length === 0 ? null : Math.min(...numbers); },
    },
    MAX: {
        description: 'Returns the largest of its arguments.', syntax: 'MAX(number1, [number2], ...)', category: 'Numeric',
        implementation: (...args: number[]) => { const numbers = numbersIn(args); return numbers.length === 0 ? null : Math.max(...numbers); },
    },
    ROUND: {
        description: 'Rounds a number to a specified number of digits.', syntax: 'ROUND(number, num_digits)', category: 'Numeric',
        implementation: (num: number, decimals = 0) => {
            if (typeof num !== 'number') return num;
            const factor = Math.pow(10, decimals);
            return Math.round(num * factor) / factor;
        },
    },
    ABS: {
        description: 'Returns the absolute value of a number.', syntax: 'ABS(number)', category: 'Numeric',
        implementation: (num: number) => Math.abs(num),
    },
    POWER: {
        description: 'Returns the result of a number raised to a power.', syntax: 'POWER(number, power)', category: 'Numeric',
        implementation: (base: number, exp: number) => Math.pow(base, exp),
    },
    SQRT: {
        description: 'Returns a positive square root.', syntax: 'SQRT(number)', category: 'Numeric',
        implementation: (num: number) => Math.sqrt(num),
    },
    STDEV: {
        description: 'Estimates standard deviation based on a sample.', syntax: 'STDEV(number1, [number2], ...)', category: 'Statistical',
        implementation: (...args: number[]) => {
            const spread = variance(args);
            return spread === null ? null : Math.sqrt(spread);
        },
    },
    VARIANCE: {
        description: 'Estimates variance based on a sample.', syntax: 'VARIANCE(number1, [number2], ...)', category: 'Statistical',
        implementation: (...args: number[]) => variance(args),
    },

    // Logical
    IF: {
        description: 'Specifies a logical test to perform.', syntax: 'IF(logical_test, value_if_true, value_if_false)', category: 'Logical',
        implementation: (condition: any, thenVal: any, elseVal: any) => (condition ? thenVal : elseVal),
    },
    AND: {
        description: 'Returns TRUE if all its arguments are TRUE.', syntax: 'AND(logical1, [logical2], ...)', category: 'Logical',
        implementation: (...args: any[]) => args.every(Boolean),
    },
    OR: {
        description: 'Returns TRUE if any argument is TRUE.', syntax: 'OR(logical1, [logical2], ...)', category: 'Logical',
        implementation: (...args: any[]) => args.some(Boolean),
    },
    NOT: {
        description: 'Reverses the logic of its argument.', syntax: 'NOT(logical)', category: 'Logical',
        implementation: (arg: any) => !arg,
    },
    SWITCH: {
        description: 'Evaluates an expression against a list of values and returns the result corresponding to the first matching value.', syntax: 'SWITCH(expression, value1, result1, [default])', category: 'Logical',
        implementation: (expression: any, ...args: any[]) => {
            for (let i = 0; i < args.length - 1; i += 2) {
                if (expression === args[i]) {
                    return args[i+1];
                }
            }
            // Handle default case if it exists
            if (args.length % 2 === 1) {
                return args[args.length - 1];
            }
            return null;
        }
    },

    // Date
    TODAY: {
        description: 'Returns the current date.', syntax: 'TODAY()', category: 'Date',
        implementation: () => formatDateKey(new Date()).slice(0, 10),
    },
    YEAR: {
        description: 'Returns the year of a date.', syntax: 'YEAR(date)', category: 'Date',
        implementation: (dateStr: string | number) => readDate(dateStr)?.getUTCFullYear() ?? null,
    },
    MONTH: {
        description: 'Returns the month of a date, from 1 to 12.', syntax: 'MONTH(date)', category: 'Date',
        implementation: (dateStr: string | number) => {
            const date = readDate(dateStr);
            return date && date.getUTCMonth() + 1;
        },
    },
    DAY: {
        description: 'Returns the day of the month.', syntax: 'DAY(date)', category: 'Date',
        implementation: (dateStr: string | number) => readDate(dateStr)?.getUTCDate() ?? null,
    },
    DATE: {
        description: 'Makes a date from a year, a month and a day.', syntax: 'DATE(year, month, day)', category: 'Date',
        implementation: (year: number, month: number, day: number) => ([year, month, day].some(isBlank) ? null : formatDateKey(new Date(year, month - 1, day))),
    },
    DATEDIFF: {
        description: 'Calculates the number of days, months, or years between two dates.', syntax: 'DATEDIFF(start_date, end_date, unit)', category: 'Date',
        implementation: (start_date: string | number, end_date: string | number, unit: 'day' | 'month' | 'year') => {
            const startDate = readDate(start_date);
            const endDate = readDate(end_date);
            if (!startDate || !endDate) return null;
            const msPerDay = 1000 * 60 * 60 * 24;
            const diffTime = Math.abs(endDate.getTime() - startDate.getTime());
            
            switch(unit?.toLowerCase()){
                case 'year': return endDate.getUTCFullYear() - startDate.getUTCFullYear();
                case 'month': return (endDate.getUTCFullYear() - startDate.getUTCFullYear()) * 12 + (endDate.getUTCMonth() - startDate.getUTCMonth());
                case 'day':
                default:
                    return Math.ceil(diffTime / msPerDay);
            }
        },
    },
};

export const FORMULA_FUNCTIONS = Object.fromEntries(
    Object.entries(FORMULA_FUNCTION_DEFINITIONS).map(([name, def]) => [name, def.implementation])
);

type ReadField = (name: string) => any;

const FUNCTION_NAMES = Object.keys(FORMULA_FUNCTIONS);
const TEXT_OR_FIELD = /("[^"]*"|'[^']*'|\[[^\]]+\])/;

/** Leaves text such as "[Sales]" alone. */
export const renameInFormula = (formula: string, from: string, to: string): string =>
    formula.split(TEXT_OR_FIELD).map(part => (part === `[${from}]` ? `[${to}]` : part)).join('');

const TOKEN = /\s+|"[^"]*"|'[^']*'|\[[^\]]+\]|(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?|[a-z_]\w*|&&|\|\||<>|[=!]==?|[<>]=?|[-+*/%^(),?:=!]/giy;
const CONSTANTS = ['true', 'false', 'null'];

/**
 * A formula becomes code, and it can come from someone else, in a backup or an imported file.
 * So only what is listed here gets in: numbers, text, fields, operators and our own functions.
 */
const readTokens = (formula: string): string[] => {
    const tokens: string[] = [];
    TOKEN.lastIndex = 0;
    while (TOKEN.lastIndex < formula.length) {
        const from = TOKEN.lastIndex;
        const token = TOKEN.exec(formula)?.[0];
        if (!token) throw new Error(`"${formula.slice(from, from + 12)}" cannot be read.`);
        if (token.trim()) tokens.push(token);
    }
    return tokens.map((token, i) => {
        if (/^["']/.test(token)) return JSON.stringify(token.slice(1, -1));
        if (/^[a-z_]/i.test(token)) {
            // Case-insensitive, so `if(...)` works and does not collide with the JS keyword
            const name = token.toUpperCase();
            if (tokens[i + 1] === '(' && FUNCTION_NAMES.includes(name)) return name;
            if (CONSTANTS.includes(token.toLowerCase())) return token.toLowerCase();
            throw new Error(tokens[i + 1] === '(' ? `There is no function called ${token}.` : `"${token}" is not known. Put field names in [brackets].`);
        }
        // As in a spreadsheet, one = compares
        return { '<>': '!=', '=': '==', '^': '**' }[token] ?? token;
    });
};

/** One call of a function that looks at a whole group. Its arguments are formulas themselves. */
interface GroupCall { name: string; value: string; keys: string }

/** Takes the group functions out, innermost first, and leaves `group(0)`, `group(1)` in their place. */
const takeGroups = (tokens: string[], calls: GroupCall[]): string => {
    const code: string[] = [];
    for (let i = 0; i < tokens.length; i++) {
        const token = tokens[i];
        if (token.startsWith('[')) { code.push(`field(${JSON.stringify(token.slice(1, -1))})`); continue; }
        if (!FORMULA_FUNCTION_DEFINITIONS[token]?.isGroup) { code.push(token); continue; }
        const args: string[][] = [[]];
        let depth = 1;
        for (i += 2; i < tokens.length; i++) {
            if (tokens[i] === '(') depth++;
            if (tokens[i] === ')' && --depth === 0) break;
            if (tokens[i] === ',' && depth === 1) args.push([]);
            else args.at(-1)!.push(tokens[i]);
        }
        if (depth > 0) throw new Error('A ")" is missing.');
        const [value, ...keys] = args.map(arg => takeGroups(arg, calls));
        if (!value) throw new Error(`${token} needs a number to work with.`);
        calls.push({ name: token, value, keys: `[${keys.join(', ')}]` });
        code.push(`group(${calls.length - 1})`);
    }
    return code.join(' ');
};

export const evaluateFormula = (formula: string, rows: any[], parameters: Parameter[]): any[] => {
    // What the browser says about its own code would only confuse
    const fail = (error: unknown) => `#ERROR: ${error instanceof SyntaxError ? 'This formula cannot be read. Check the signs, quotes and commas.' : (error as Error).message}`;
    const parameterValues = new Map(parameters.map(p => [p.name, p.currentValue]));
    const implementations = FUNCTION_NAMES.map(name => FORMULA_FUNCTIONS[name]);
    /** For each group call, its answer in each row. */
    const answers: any[][] = [];
    /** Compile once, then call it for each row. */
    const compile = (code: string) => {
        const run = new Function(...FUNCTION_NAMES, 'field', 'group', `return ${code};`);
        return (row: any, index: number) => {
            const field: ReadField = name => {
                const value = name in row ? row[name] : parameterValues.get(name);
                // Unlike null, undefined does not count as 0 in a calculation
                return isBlank(value) ? undefined : value;
            };
            return run(...implementations, field, (call: number) => answers[call][index]);
        };
    };
    try {
        const calls: GroupCall[] = [];
        const main = compile(takeGroups(readTokens(formula), calls));
        for (const { name, value, keys } of calls) {
            const [readValue, readKeys] = [compile(value), compile(keys)];
            const totals = new Map<string, Total>();
            const groups = rows.map((row, index) => {
                const key = JSON.stringify(readKeys(row, index));
                const cell = readValue(row, index);
                const number = Number(cell);
                // Counting works on any value, adding only on numbers
                if (isBlank(cell) || (name !== 'GROUP_COUNT' && !Number.isFinite(number))) return key;
                const total = totals.get(key);
                if (!total) totals.set(key, { sum: number, count: 1, min: number, max: number });
                else {
                    total.sum += number;
                    total.count++;
                    if (number < total.min) total.min = number;
                    if (number > total.max) total.max = number;
                }
                return key;
            });
            answers.push(groups.map(key => FORMULA_FUNCTIONS[name](totals.get(key))));
        }
        return rows.map((row, index) => {
            try {
                const result = main(row, index);
                return result === undefined || (typeof result === 'number' && !Number.isFinite(result)) ? null : result;
            } catch (error) {
                return fail(error);
            }
        });
    } catch (error) {
        return rows.map(() => fail(error));
    }
};
