import { describe, expect, it } from 'vitest';
import { buildDatasets } from './dataProcessing/blending';
import { processWidgetData } from './dataProcessing/widgetProcessor';
import { suggestPage, summarize } from './dataSummary';
import { readCsvText, toTable } from './importData';
import { AggregationType, ChartType, DataSource, FieldType, WidgetState } from './types';

const toSource = (table: Awaited<ReturnType<typeof readCsvText>>, name = 'f.csv'): DataSource => ({ id: 's', name, status: 'connected', data: table.rows, fields: table.fields });
const fromCsv = async (text: string, name?: string) => toSource(await readCsvText(text), name);
const fromRows = (rows: Record<string, any>[]) => toSource(toTable(rows));
/** What the page would show, calculated the way the app does it */
const draw = (source: DataSource, widget: WidgetState) => {
    const [dataset] = buildDatasets(new Map([[source.id, source]]), []);
    return processWidgetData(dataset.getRows(), widget, [], null, [], {}, dataset.fields.dimensions.filter(f => f.type === FieldType.DATETIME).map(f => f.name)) as any;
};
const titles = (source: DataSource) => suggestPage(source).widgets.map(widget => widget.title);
const expectSound = (source: DataSource) => {
    const { widgets, layouts } = suggestPage(source);
    for (const [breakpoint, cols] of Object.entries({ lg: 24, sm: 12, xs: 8, xxs: 4 })) {
        const items = layouts[breakpoint];
        expect(items.map(item => item.i)).toEqual(widgets.map(widget => widget.id));
        const taken = new Set<string>();
        for (const { x, y, w, h } of items) {
            expect(x >= 0 && x + w <= cols).toBe(true);
            for (let i = x; i < x + w; i++) for (let j = y; j < y + h; j++) {
                expect(taken.has(`${i},${j}`)).toBe(false);
                taken.add(`${i},${j}`);
            }
        }
    }
    for (const widget of widgets) expect(draw(source, widget).type).not.toBe('nodata');
};

const ORDERS = 'Day,Region,Product,Sales,Quantity\n2024-01-05,East,Lamp,10,1\n2024-02-05,East,Desk,30,2\n2024-05-01,West,Lamp,5,1\n2024-06-30,West,Rug,15,\n';

describe('summarize', () => {
    it('counts rows, columns and empty cells, and finds the range of each date field', async () => {
        const summary = summarize(await fromCsv(ORDERS));
        expect(summary).toEqual({ rows: 4, columns: 5, emptyCells: 1, dates: [{ field: 'Day', from: '2024-01-05', to: '2024-06-30' }], notes: ['Quantity is 25% empty.'] });
    });

    it('has nothing to say about a tidy file, and no dates when there are none', async () => {
        expect(summarize(await fromCsv('Region,Sales\nEast,1\nWest,2\n'))).toEqual({ rows: 2, columns: 2, emptyCells: 0, dates: [], notes: [] });
    });

    it('names empty, partly empty and single value columns', () => {
        const rows = Array.from({ length: 10 }, (_v, i) => ({ Id: `a${i}`, Fax: null, Notes: '', Phone: i < 3 ? null : `+${i}`, City: i < 1 ? null : `c${i}`, Country: 'India' }));
        const { notes, emptyCells } = summarize(fromRows(rows));
        expect(notes).toEqual(['Fax and Notes are completely empty.', 'Phone is 30% empty.', 'Country only holds the value "India".']);
        expect(emptyCells).toBe(24);
    });

    it('never rounds a column up to completely empty', () => {
        const rows = Array.from({ length: 1000 }, (_v, i) => ({ Id: `a${i}`, Note: i ? null : 'x' }));
        expect(summarize(fromRows(rows)).notes[0]).toBe('Note is over 99% empty.');
    });

    it('shows a value that keeps a number column as text', () => {
        const price = (i: number) => (i === 7 ? 'n/a' : `${i}.5`);
        const { notes } = summarize(fromRows(Array.from({ length: 10 }, (_v, i) => ({ Item: `i${i}`, Price: price(i), Mixed: i < 7 ? `${i}` : `x${i}` }))));
        expect(notes).toEqual(['Price is read as text because of values that are not numbers, such as "n/a".']);
    });

    it('does not call a code with leading zeros a broken number', () => {
        const rows = Array.from({ length: 10 }, (_v, i) => ({ Item: `i${i}`, Branch: i ? `${100 + i}` : '007' }));
        expect(summarize(fromRows(rows)).notes).toEqual([]);
    });

    it('reports dates it could not read', async () => {
        const { notes, dates } = summarize(await fromCsv('Due,Sales\n03/04/2024,1\n05/06/2024,2\n'));
        expect(dates).toEqual([]);
        expect(notes).toEqual(['Due is kept as text because the day and month cannot be told apart, as in 03/04/2024.']);
    });

    it('counts the rows that repeat an earlier one', () => {
        const [a, b] = [{ A: 'x', B: 1 }, { A: 'y', B: 1.5 }];
        expect(summarize(fromRows([a, b, a, a])).notes).toEqual(['2 rows are exact copies of an earlier row.']);
        expect(summarize(fromRows([a, b, a])).notes).toEqual(['1 row is an exact copy of an earlier row.']);
        expect(summarize({ ...fromRows([a]), data: [{ A: '1', B: 'a' }, { A: 1, B: 'a' }] }).notes).not.toContain('1 row is an exact copy of an earlier row.');
    });

    it('does not call repeated values in a single column copies', async () => {
        expect(summarize(await fromCsv('City\nA\nB\nA\n')).notes).toEqual([]);
    });

    it('explains why ids and years are not numbers', async () => {
        const { notes } = summarize(await fromCsv('Order ID,Year,Sales\n1,2023,5\n2,2024,6\n'));
        expect(notes).toEqual(['Order ID and Year hold numbers but are used as categories, because they are ids or years.']);
    });

    it('stops at five notes', () => {
        const rows = Array.from({ length: 10 }, (_v, i) => ({ 'Row ID': 1, Fax: null, Phone: i < 3 ? null : `+${i}`, Country: 'India', Price: i ? i + 0.5 : '-', Due: '03/04/2024' }));
        rows.push({ ...rows[9] });
        expect(summarize(fromRows(rows)).notes).toHaveLength(5);
    });
});

describe('suggestPage', () => {
    it('makes two numbers, a trend and two different breakdowns', async () => {
        const source = await fromCsv(ORDERS, 'orders.csv');
        const page = suggestPage(source);
        expect(page.name).toBe('orders');
        expect(page.widgets.map(w => w.chartType)).toEqual([ChartType.KPI, ChartType.KPI, ChartType.LINE, ChartType.BAR, ChartType.BAR]);
        expect(page.widgets.map(w => w.title)).toEqual(['Sales', 'Quantity', 'Sales by Day', 'Sales by Product', 'Quantity by Region']);
        expect(page.widgets[0].shelves.values[0].name).toBe('orders.csv.Sales');
        expect(draw(source, page.widgets[0]).primaryValue.value).toBe(60);
        expectSound(source);
    });

    it('draws different questions as different charts when there are enough rows', async () => {
        const rows = Array.from({ length: 120 }, (_v, i) => `2024-${String((i % 12) + 1).padStart(2, '0')}-05,${['East', 'West', 'North'][i % 3]},${['Lamp', 'Desk'][i % 2]},${['A', 'B', 'C', 'D'][i % 4]},${i + 0.5},${i % 7}`).join('\n');
        const source = await fromCsv(`Day,Region,Product,Team,Sales,Quantity\n${rows}\n`, 'orders.csv');
        expect(suggestPage(source).widgets.map(w => w.chartType)).toEqual([ChartType.KPI, ChartType.KPI, ChartType.AREA, ChartType.PIE, ChartType.BAR, ChartType.TREEMAP]);
        expectSound(source);
        // Shares of a total with a minus in it do not exist
        const refunds = await fromCsv(`Day,Region,Product,Team,Sales,Quantity\n${rows}\n2024-12-06,East,Lamp,A,-5.5,1\n`, 'orders.csv');
        expect(suggestPage(refunds).widgets.slice(2).map(w => w.chartType)).toEqual([ChartType.LINE, ChartType.BAR, ChartType.BAR]);
        expectSound(refunds);
    });

    it('lets a click on a bar or a table row filter the page', async () => {
        const filters = (source: DataSource) => suggestPage(source).widgets.filter(w => w.isCrossFilterSource).map(w => w.chartType);
        expect(filters(await fromCsv(ORDERS, 'orders.csv'))).toEqual([ChartType.BAR, ChartType.BAR]);
        const names = Array.from({ length: 60 }, (_, i) => `Name ${i % 30},${i}`).join('\n');
        expect(filters(await fromCsv(`Customer,Sales\n${names}\n`, 'customers.csv'))).toEqual([ChartType.TABLE]);
    });

    it('picks the category that tells the main number apart best', async () => {
        const rows = Array.from({ length: 40 }, (_v, i) => ({ Even: i % 4 < 2 ? 'a' : 'b', Telling: i % 2 ? 'high' : 'low', Sales: i % 2 ? 100.5 : 1 }));
        expect(titles(fromRows(rows))).toEqual(['Sales', 'Sales by Telling', 'Sales by Even']);
    });

    it('chooses the main number by name, and averages rates', async () => {
        const source = await fromCsv('City,Discount,Total Tax Rate,Net Revenue\nA,0.1,2,5\nB,0.3,4,6\n');
        const [main, second] = suggestPage(source).widgets;
        expect(main.title).toBe('Net Revenue');
        expect(second.title).toBe('Average Discount');
        expect(second.shelves.values[0].aggregation).toBe(AggregationType.AVERAGE);
        expect(draw(source, second).primaryValue.value).toBeCloseTo(0.2);
        expectSound(source);
    });

    it('lists a category with many values from the largest down, also after the data changes', () => {
        const cities = (sales: (city: number) => number) => fromRows(Array.from({ length: 60 }, (_v, i) => ({ City: `c${i % 30}`, Sales: sales(i % 30) + 0.5 })));
        const source = cities(i => i);
        const table = suggestPage(source).widgets.find(w => w.chartType === ChartType.TABLE)!;
        expect(table.title).toBe('Sales by City');
        const names = (from: DataSource) => draw(from, table).rows.filter((row: any) => row.type === 'data').map((row: any) => row.values['f.csv.City']);
        expect(names(source)).toHaveLength(30);
        expect(names(source).slice(0, 3)).toEqual(['c29', 'c28', 'c27']);
        expect(names(cities(i => 100 - i)).slice(0, 3)).toEqual(['c0', 'c1', 'c2']);
        expectSound(source);
    });

    it('finds the main number in names written as one word', () => {
        expect(titles(fromRows([{ quantity: 1, unitPrice: 2.5, totalAmount: 3 }, { quantity: 2, unitPrice: 3.5, totalAmount: 7 }]))[0]).toBe('totalAmount');
    });

    it('never adds up margins or unit costs', () => {
        const page = titles(fromRows([{ Shop: 'A', 'Profit Margin': 0.2, 'Unit Cost': 3 }, { Shop: 'B', 'Profit Margin': 0.3, 'Unit Cost': 4 }]));
        expect(page.slice(0, 2)).toEqual(['Average Profit Margin', 'Average Unit Cost']);
    });

    it('never groups by a column that mixes two ways to write a date', async () => {
        for (const text of ['25/12/2024,1\n12/25/2024,2\n01/02/2024,3', '01/02/2024,3\n25/12/2024,1\n12/25/2024,2']) {
            const source = await fromCsv(`Due,Sales\n${text}\n`);
            expect(titles(source)).toEqual(['Sales']);
            expect(summarize(source).notes).toEqual(['Due is kept as text because some rows put the day first and others the month.']);
        }
    });

    it('names a date that does not exist, not two ways to write one', async () => {
        for (const dates of [['25/12/2024', '13/25/2024'], ['01/02/2024', '13/25/2024']]) {
            const source = await fromCsv(`Due,Sales\n${dates[0]},1\n${dates[1]},2\n`);
            expect(titles(source)).toEqual(['Sales']);
            expect(summarize(source).notes).toEqual(['Due is kept as text because of values that are not dates, such as 13/25/2024.']);
        }
    });

    it('counts rows when there are no numbers', async () => {
        const source = await fromCsv('Region,Status\nEast,Open\nWest,Open\nEast,Done\n');
        const { widgets } = suggestPage(source);
        expect(widgets.map(w => w.title)).toEqual(['Number of rows', 'Number of rows by Region', 'Number of rows by Status']);
        expect(draw(source, widgets[0]).primaryValue.value).toBe(3);
        expect(draw(source, widgets[1])).toMatchObject({ labels: ['East', 'West'], datasets: [{ data: [2, 1] }] });
        expectSound(source);
    });

    it('counts rows for a table of many names without mixing up its two columns', () => {
        const source = fromRows(Array.from({ length: 41 }, (_v, i) => ({ Name: `n${i % 20}`, Note: 'same' })));
        const [, table] = suggestPage(source).widgets;
        expect(table.title).toBe('Number of rows by Name');
        expect(Object.values(draw(source, table).rows[0].values)).toEqual(['n0', 3]);
        expectSound(source);
    });

    it('never groups by ids, unreadable dates or broken numbers', async () => {
        const ids = await fromCsv('Order ID,Customer ID\n1,7\n2,7\n3,8\n');
        expect(titles(ids)).toEqual(['Number of rows']);
        expectSound(ids);
        const rows = Array.from({ length: 10 }, (_v, i) => ({ Due: i % 2 ? '03/04/2024' : '05/06/2024', Price: i ? `${i % 3}` : 'n/a', Sales: i + 0.5 }));
        expect(titles(fromRows(rows))).toEqual(['Sales']);
    });

    it('leaves out a trend over a single day', async () => {
        const source = await fromCsv('Day,Sales\n2024-01-01,1\n2024-01-01,2\n');
        expect(titles(source)).toEqual(['Sales']);
        expectSound(source);
    });

    it.each([['number', 'Sales\n1\n2\n', ['Sales']], ['category', 'City\nA\nB\nA\n', ['Number of rows', 'Number of rows by City']], ['date', 'Day\n2024-01-01\n2024-01-03\n', ['Number of rows', 'Number of rows by Day']]])('copes with a single %s column', async (_type, text, expected) => {
        const source = await fromCsv(text);
        expect(titles(source)).toEqual(expected);
        expectSound(source);
    });

    it('has nothing to suggest without rows', () => {
        const source: DataSource = { id: 's', name: 'f', status: 'connected', data: [], fields: { dimensions: [], measures: [] } };
        expect(suggestPage(source).widgets).toEqual([]);
        expect(summarize(source)).toEqual({ rows: 0, columns: 0, emptyCells: 0, dates: [], notes: [] });
    });
});

it('takes time in step with the number of rows', () => {
    const measure = (count: number) => {
        const source = fromRows(Array.from({ length: count }, (_v, i) => ({
            'Row ID': i, 'Order ID': `CA-${i >> 1}`, 'Order Date': new Date(Date.UTC(2020, 0, 1 + (i % 1500))).toISOString().slice(0, 10), Region: `r${i % 4}`, Segment: `s${i % 3}`,
            City: `c${i % 500}`, Customer: `name ${i % 9000}`, Product: `product number ${i % 2000}`, Note: i % 3 ? null : `text ${i}`, Sales: (i % 977) + 0.25, Quantity: i % 9, Discount: (i % 5) / 10, Profit: (i % 311) - 40.5,
        })));
        // Processor time, best of three: the clock would also count the time other programs were running
        return Math.min(...[1, 2, 3].map(() => {
            const start = process.cpuUsage();
            summarize(source);
            suggestPage(source);
            const { user, system } = process.cpuUsage(start);
            return user + system;
        }));
    };
    measure(10_000); // The first run also compiles the code
    // A fixed limit in milliseconds failed on slow machines. Work that grows with the square of the rows would take 100 times as long.
    expect(measure(100_000) / measure(10_000)).toBeLessThan(35);
    // Beside other programs the clock runs on, which says nothing about the work
}, 60_000);
