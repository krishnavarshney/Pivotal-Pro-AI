import { isBlank, looksLikeDate, toDateText } from './importData';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const NAME = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const ONLY_MONTH = new RegExp(`^${NAME}$`, 'i');
const MONTH_YEAR = new RegExp(`^${NAME}[ \\-/'_]*(\\d{4}|\\d{2})$`, 'i');
const YEAR_MONTH = new RegExp(`^(\\d{4})[ \\-/_]*${NAME}$`, 'i');

const toDay = (year: number, month: number) => (month >= 1 && month <= 12 && year >= 1800 && year <= 2200 ? `${year}-${String(month).padStart(2, '0')}-01` : null);
const monthOf = (name: string) => MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1;

/** Reads the name of a column as a month, a quarter, a year or a day. The first day of it, or null when it is none. */
export const readPeriod = (column: string, year?: number): string | null => {
    const text = column.trim();
    const only = ONLY_MONTH.exec(text);
    if (only) return year === undefined ? null : toDay(year, monthOf(only[1]));
    const named = MONTH_YEAR.exec(text);
    if (named) return toDay(named[2].length === 2 ? 2000 + Number(named[2]) : Number(named[2]), monthOf(named[1]));
    const turned = YEAR_MONTH.exec(text);
    if (turned) return toDay(Number(turned[1]), monthOf(turned[2]));
    const numbers = /^(\d{4})[-/.](\d{1,2})$/.exec(text);
    if (numbers) return toDay(Number(numbers[1]), Number(numbers[2]));
    const numbersTurned = /^(\d{1,2})[-/.](\d{4})$/.exec(text);
    if (numbersTurned) return toDay(Number(numbersTurned[2]), Number(numbersTurned[1]));
    const quarter = /^q([1-4])[ \-/']*(\d{4})$/i.exec(text) ?? /^(\d{4})[ \-/]*q([1-4])$/i.exec(text)?.map((part, i, all) => (i === 1 ? all[2] : i === 2 ? all[1] : part));
    if (quarter) return toDay(Number(quarter[2]), Number(quarter[1]) * 3 - 2);
    if (/^(1[89]|20|21)\d{2}$/.test(text)) return `${text}-01-01`;
    return looksLikeDate(text) ? toDateText(text, false) : null;
};

/** "Jan" needs someone to say of which year. */
export const lacksYear = (column: string) => ONLY_MONTH.test(column.trim());

/** Columns that are one thing spread over time. Fewer than three can be chance. */
export const findPeriodColumns = (columns: string[]): string[] => {
    const found = columns.filter(column => !isBlank(column) && (lacksYear(column) || readPeriod(column) !== null));
    // A mix of "Jan" and "2023" is not one row of months
    const [without, withYear] = [found.filter(lacksYear), found.filter(column => !lacksYear(column))];
    const chosen = without.length > withYear.length ? without : withYear;
    return chosen.length >= 3 ? chosen : [];
};
