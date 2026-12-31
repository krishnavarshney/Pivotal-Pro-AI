import type { CellObject, WorkSheet } from '@e965/xlsx';
import { grainOf, toTime } from './dataProcessing/periods';
import { Grid, GridColumn, showCell } from './widgetGrid';

type XLSX = typeof import('@e965/xlsx');

const quote = (text: string | undefined) => (text ? `"${text.replace(/"/g, '""')}"` : '');
export const toNumberFormat = ({ format, isPercent }: GridColumn): string => {
    if (isPercent) return '0.00%';
    const decimals = format?.decimalPlaces ?? 0;
    return `${quote(format?.prefix)}#,##0${decimals > 0 ? `.${'0'.repeat(decimals)}` : ''}${quote(format?.suffix)}`;
};

const DATE_FORMATS: Record<string, string> = { month: 'mmm yyyy', day: 'yyyy-mm-dd', hour: 'yyyy-mm-dd hh:mm', minute: 'yyyy-mm-dd hh:mm' };
/** Days since the end of 1899, as Excel counts them. Not a Date, which would move with the time zone. */
const toSerial = (time: number) => time / 86_400_000 + 25_569;

const toCell = (value: string | number | null, column: GridColumn): CellObject | null => {
    if (value === null) return null;
    if (column.isNumber && typeof value === 'number') return isFinite(value) ? { t: 'n', v: value, z: toNumberFormat(column) } : null;
    const format = column.isDate && DATE_FORMATS[grainOf(value) ?? ''];
    if (format) return { t: 'n', v: toSerial(toTime(String(value))), z: format };
    // As text, so that a name that starts with "=" is not run as a formula
    return { t: 's', v: showCell(value, column).slice(0, 32_767) };
};

/** Real numbers and dates with the format of the screen, subtotals included. */
export const toSheet = (XLSX: XLSX, { headers, columns, rows }: Grid): WorkSheet => {
    const top: (CellObject | null)[][] = headers.map(() => []);
    const merges: WorkSheet['!merges'] = [];
    headers.forEach((row, r) => {
        let c = 0;
        for (const { label, colSpan, rowSpan } of row) {
            while (top[r][c] !== undefined) c++;
            for (let i = 0; i < rowSpan && r + i < headers.length; i++) for (let j = 0; j < colSpan; j++) top[r + i][c + j] = null;
            top[r][c] = { t: 's', v: String(label) };
            if (colSpan > 1 || rowSpan > 1) merges.push({ s: { r, c }, e: { r: r + rowSpan - 1, c: c + colSpan - 1 } });
        }
    });
    const body = rows.map(({ cells }) => cells.map((value, i) => toCell(value, columns[i])));
    const sheet = XLSX.utils.aoa_to_sheet([...top, ...body] as any);
    sheet['!merges'] = merges;
    const last = top[top.length - 1];
    sheet['!cols'] = columns.map((column, i) => {
        const header = headers.length === 1 ? String(last[i]?.v ?? '') : i < headers[0].length && headers[0][i].rowSpan > 1 ? headers[0][i].label : String(last[i]?.v ?? '');
        const longest = rows.slice(0, 500).reduce((length, { cells }) => Math.max(length, showCell(cells[i], column).length), header.length);
        return { wch: Math.min(50, longest + 2) };
    });
    return sheet;
};

/** Excel allows 31 characters, no []:*?/\ and no repeated names. */
export const toWorkbook = (XLSX: XLSX, tables: { name: string; grid: Grid }[]) => {
    const workbook = XLSX.utils.book_new();
    tables.forEach(({ name, grid }, i) => {
        XLSX.utils.book_append_sheet(workbook, toSheet(XLSX, grid), `${i + 1} ${name.replace(/[[\]:*?/\\]/g, ' ')}`.slice(0, 31));
    });
    return workbook;
};
