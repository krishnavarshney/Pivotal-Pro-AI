import * as _ from 'lodash-es';
import { AggregationType, HeaderCell, Pill, ProcessedData, TableRow, ValueFormat, WidgetState } from './types';
import { showValues } from './dataProcessing/calculations';
import { formatValue } from './dataProcessing/formatting';
import { formatPeriod } from './dataProcessing/periods';

/** Every number in a measure gets the same decimals, so that digits line up. */
export const createCellFormat = (rows: TableRow[], { shelves }: WidgetState) => {
    const pills = [...(shelves.values || []), ...(shelves.values2 || [])];
    const byName = new Map<string, Pill>(pills.flatMap(pill => [[pill.id, pill], [pill.name, pill]]));
    const pillOf = (key: string) => byName.get(key) ?? byName.get(key.slice(0, key.indexOf('|')));
    const decimals = new Map<Pill, number>();
    for (const row of rows) {
        for (const key in row.values) {
            const value = row.values[key];
            const pill = pillOf(key);
            if (!pill || typeof value !== 'number' || !isFinite(value) || decimals.get(pill) === 2) continue;
            const needed = Math.round(value * 100) % 100 === 0 ? 0 : Math.round(value * 100) % 10 === 0 ? 1 : 2;
            decimals.set(pill, Math.max(needed, decimals.get(pill) ?? 0));
        }
    }
    const formats = new Map([...decimals].map(([pill, decimalPlaces]): [Pill, ValueFormat] => [pill, { ...pill.formatting, decimalPlaces: pill.formatting?.decimalPlaces ?? decimalPlaces }]));
    const formatOf = (pill: Pill | undefined) => pill && (formats.get(pill) ?? pill.formatting);
    return { pillOf, formatOf };
};

export interface GridColumn {
    /** Missing for a name or a date */
    format?: ValueFormat;
    isPercent?: boolean;
    isNumber: boolean;
    isDate: boolean;
}
export interface Grid {
    headers: Pick<HeaderCell, 'label' | 'colSpan' | 'rowSpan'>[][];
    columns: GridColumn[];
    rows: { type: TableRow['type']; cells: (string | number | null)[] }[];
}

export const showCell = (value: string | number | null, { isNumber, isDate, format, isPercent }: GridColumn): string => {
    if (value === null) return isNumber ? '-' : '';
    if (isDate) return formatPeriod(value);
    return isNumber ? formatValue(value, format, isPercent ? AggregationType.PERCENT_OF_TOTAL : undefined) : String(value);
};

const tableToGrid = (data: Extract<ProcessedData, { type: 'table' }>, widget: WidgetState): Grid => {
    const { pillOf, formatOf } = createCellFormat(data.rows, widget);
    const rowPills = widget.shelves.rows || [];
    const dimensions = new Map(rowPills.map(pill => [pill.name, pill]));
    // Moved columns would leave the group headers above others
    const saved = data.headerRows.length === 1 ? (widget.columnOrder || []).filter(key => data.columnOrder.includes(key)) : [];
    const order = [...saved, ..._.difference(data.columnOrder, saved)];
    const labels = new Map(data.headerRows.flat().map(header => [header.key, header.label]));
    return {
        headers: data.headerRows.length === 1 ? [order.map(key => ({ label: labels.get(key) ?? key, colSpan: 1, rowSpan: 1 }))] : data.headerRows,
        columns: order.map(key => {
            const dimension = dimensions.get(key);
            const pill = dimension ? undefined : pillOf(key);
            return { isNumber: !dimension, isDate: Boolean(dimension?.dateGrain && dimension.dateGrain !== 'exact') || dimension?.type === 'datetime' as any, format: formatOf(pill), isPercent: pill?.aggregation === AggregationType.PERCENT_OF_TOTAL };
        }),
        rows: data.rows.map(({ type, values, level }) => ({
            type,
            cells: order.map(key => {
                const value = values[key] ?? null;
                return type === 'subtotal' && value !== null && key === rowPills[level ?? 0]?.name ? `${dimensions.get(key)!.dateGrain ? formatPeriod(value) : value} Total` : value;
            }),
        })),
    };
};

/** One row per line of a chart, with readable column names. */
const toRecords = (data: ProcessedData): Record<string, any>[] => {
    if (data.type === 'kpi') return [{ [data.primaryValue.label]: data.primaryValue.value }];
    if (data.type === 'heatmap') {
        return data.rowLabels.map((label, r) => ({ Category: label, ...Object.fromEntries(data.colLabels.map((column, c) => [column, data.data[r][c]])) }));
    }
    if (data.type === 'sankey') return data.links;
    if (data.type !== 'chart') return [];
    const points = data.datasets.flatMap(ds => (ds.data[0] && 'x' in Object(ds.data[0]) ? ds.data : []));
    if (points.length > 0) return points.map(({ x, y, category }) => ({ Category: category, x, y }));
    if (data.labels.length === 0) return (data.datasets[0]?.data || []).map(({ name, value }) => ({ Category: name, value }));
    return data.labels.map((label, i) => {
        const row: Record<string, any> = { Category: label };
        for (const ds of data.datasets) {
            const value = ds.data[i];
            if (value && typeof value === 'object') Object.assign(row, _.omit(value, 'shape'));
            else row[ds.label] = value;
        }
        return row;
    });
};

/** What a widget shows as rows and columns, for files. Null when there is nothing to show. */
export const toGrid = (data: ProcessedData, saved: WidgetState): Grid | null => {
    const widget = showValues(saved);
    if (data.type === 'table') return data.rows.length > 0 ? tableToGrid(data, widget) : null;
    const records = toRecords(data);
    if (records.length === 0) return null;
    const found = [...new Set(records.flatMap(record => Object.keys(record)))];
    // A column called 2024 would otherwise come before the names
    const names = 'Category' in records[0] ? ['Category', ..._.without(found, 'Category')] : found;
    const pills = [...(widget.shelves.values || []), ...(widget.shelves.values2 || [])];
    return {
        headers: [names.map(label => ({ label, colSpan: 1, rowSpan: 1 }))],
        columns: names.map(name => {
            const isNumber = name !== 'Category' && records.some(record => typeof record[name] === 'number');
            const source = data.type === 'chart' ? data.datasets.find(({ label }) => label === name)?.valuePillName : undefined;
            const pill = pills.find(p => p.name === source) ?? pills[0];
            const isWhole = records.every(record => typeof record[name] !== 'number' || Math.round(record[name] * 100) % 100 === 0);
            return {
                isNumber, isDate: name === 'Category' && data.type === 'chart' && Boolean(data.hasDates),
                ...(isNumber && pill && { format: { ...pill.formatting, decimalPlaces: pill.formatting?.decimalPlaces ?? (isWhole ? 0 : 2) }, isPercent: pill.aggregation === AggregationType.PERCENT_OF_TOTAL }),
            };
        }),
        rows: records.map(record => ({ type: 'data', cells: names.map(name => record[name] ?? null) })),
    };
};
