import { describe, expect, it } from 'vitest';
import { processWidgetData } from './dataProcessing/widgetProcessor';
import { findInsights, isRate } from './insights';
import { AggregationType, ChartType, Field, FieldType, InsightType } from './types';

type Row = Record<string, any>;

/** Fields carry their source in `name`, as in the app, so a sentence that shows `name` by mistake fails. */
const setup = (rows: Row[], dates: string[], categories: string[], numbers: string[]) => {
    const field = (type: FieldType) => (name: string): Field => ({ name: `f.csv.${name}`, simpleName: name, type });
    const fields = { dimensions: [...dates.map(field(FieldType.DATETIME)), ...categories.map(field(FieldType.DIMENSION))], measures: numbers.map(field(FieldType.MEASURE)) };
    const prefixed = rows.map(row => Object.fromEntries(Object.entries(row).map(([key, value]) => [`f.csv.${key}`, value])));
    return { rows: prefixed, found: findInsights(prefixed, fields) };
};
const ofType = (found: ReturnType<typeof findInsights>, type: InsightType) => found.filter(insight => insight.type === type);
/** Repeatable numbers between 0 and 1 */
const randomizer = (seed = 1) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const DAYS = ['01', '15', '28'];
/** The values are for January 2024 and later. The three months before are like January, so that the data covers enough time to group by month. */
const monthly = (perMonth: Record<string, number[]>, field = 'Sales') => Object.entries(perMonth).flatMap(([region, values]) =>
    [values[0], values[0], values[0], ...values].flatMap((value, i) => DAYS.map(day => ({ Day: `${new Date(Date.UTC(2023, 9 + i)).toISOString().slice(0, 7)}-${day}`, Region: region, [field]: value }))));

describe('findInsights', () => {
    it('reports a change against the last period and who moved most', () => {
        const { found } = setup(monthly({ North: [100, 100, 100], South: [100, 100, 95], West: [100, 100, 45] }), ['Day'], ['Region'], ['Sales']);
        const [change] = ofType(found, InsightType.TREND);
        expect(change.title).toBe('Sales fell 20%');
        expect(change.description).toBe('Sales went from 900 in Feb 2024 to 720 in Mar 2024. In Region, West fell most, from 300 to 135.');
        expect(change.widget).toMatchObject({ id: 'new', title: 'Sales by Day', chartType: ChartType.LINE, shelves: { rows: [{ name: 'f.csv.Day', dateGrain: 'month' }], values: [{ name: 'f.csv.Sales', aggregation: AggregationType.SUM }] } });
        // The change spread evenly over four regions has nobody to name
        const even = setup(monthly({ A: [100, 80], B: [100, 80], C: [100, 80], D: [100, 80] }), ['Day'], ['Region'], ['Sales']).found;
        expect(ofType(even, InsightType.TREND)[0].description).toBe('Sales went from 1,200 in Jan 2024 to 960 in Feb 2024.');
        // Sales that jump up and down every month have not changed in a way that stands out
        const wild = setup(monthly({ A: [100, 40, 100, 40, 90, 35], B: [10, 10, 10, 10, 10, 10], C: [-5, -5, 3, 2, 1, 2] }), ['Day'], ['Region'], ['Sales']).found;
        expect(wild.map(f => f.type)).toEqual([InsightType.ANOMALY]);
        expect(ofType(setup(monthly({ A: [100, 95] }), ['Day'], ['Region'], ['Sales']).found, InsightType.TREND)).toEqual([]);
    });

    it('shows both values where a percentage says little', () => {
        const titleOf = (values: number[]) => ofType(setup(monthly({ A: values }), ['Day'], ['Region'], ['Sales']).found, InsightType.TREND)[0]?.title;
        expect(titleOf([2, 40])).toBe('Sales rose from 6 to 120');
        expect(titleOf([5, 0, 20])).toBe('Sales rose from 0 to 60');
        expect(titleOf([-20, -5])).toBe('Sales rose from -60 to -15');
        expect(titleOf([0, 0])).toBeUndefined();
    });

    it('finds a change by month next to one by day', () => {
        // No rows on 29 March and no Cost on 31 March: Sales has two days to compare, Cost only months
        const rows = Array.from({ length: 90 }, (_unused, i) => new Date(Date.UTC(2023, 0, 1 + i)).toISOString().slice(0, 10)).filter(day => day !== '2023-03-29')
            .map(Day => ({ Day, Region: 'A', Sales: Day === '2023-03-31' ? 40 : 10, Cost: Day === '2023-03-31' ? null : { '2023-02-01': 90, '2023-03-01': 220 }[Day] ?? 0 }));
        const changes = (numbers: string[]) => ofType(setup(rows, ['Day'], ['Region'], numbers).found, InsightType.TREND).map(f => f.title).sort();
        expect(changes(['Cost'])).toEqual(['Cost rose 144%']);
        expect(changes(['Sales', 'Cost'])).toEqual(['Cost rose 144%', 'Sales rose 300%']);
    });

    it('does not count months without rows among the earlier changes', () => {
        const rows = [1, 3, 5, 7, 8, 9].map(month => ({ Day: `2023-0${month}-01`, Region: 'A', Sales: month === 9 ? 60 : 30 }));
        expect(ofType(setup(rows, ['Day'], ['Region'], ['Sales']).found, InsightType.TREND)[0].description).toBe('Sales went from 30 in Aug 2023 to 60 in Sep 2023.');
    });

    it('takes amounts that cancel out as 0', () => {
        // 0.3 - 0.1 - 0.2 leaves -0.00000000000000003
        const rest = [0.3, -0.1, -0.2];
        const groups = [...rest.map(Profit => ({ Kind: 'A', Profit })), { Kind: 'B', Profit: 5 }, { Kind: 'C', Profit: -4 }];
        expect(ofType(setup(groups, [], ['Kind'], ['Profit']).found, InsightType.ANOMALY).map(f => [f.title, f.description])).toEqual([['Profit is below 0 for C', '1 of 3 Kind values has a total Profit below 0. The lowest is C at -4.']]);
        expect(ofType(setup(groups.slice(0, 4), [], ['Kind'], ['Profit']).found, InsightType.ANOMALY)).toEqual([]);
        // A real loss can be small
        expect(setup([{ Kind: 'A', Profit: -0.0002 }, { Kind: 'B', Profit: 5 }], [], ['Kind'], ['Profit']).found[0].description).toMatch(/A at -0\.0002\.$/);

        const months = (last: number[]) => [...monthly({ A: [20, 20] }, 'Profit'), ...last.map(Profit => ({ Day: '2024-03-28', Region: 'A', Profit }))];
        const [toZero] = ofType(setup(months(rest), ['Day'], ['Region'], ['Profit']).found, InsightType.TREND);
        expect(toZero.title).toBe('Profit fell 100%');
        expect(toZero.description).toBe('Profit went from 60 in Feb 2024 to 0 in Mar 2024.');
    });

    it('never rounds to 100% what is not', () => {
        const shares = (big: number) => setup([['Lamp', big], ['Rug', 3], ['Chair', 1]].map(([Product, Sales]) => ({ Product, Sales })), [], ['Product'], ['Sales']).found[0].title;
        expect(shares(996)).toBe('Lamp makes up over 99% of Sales');
        expect(shares(96)).toBe('Lamp makes up 96% of Sales');
        const change = (last: number) => ofType(setup(monthly({ A: [1000, last] }), ['Day'], ['Region'], ['Sales']).found, InsightType.TREND)[0].title;
        expect([change(4), change(0), change(2000), change(2004)]).toEqual(['Sales fell over 99%', 'Sales fell 100%', 'Sales rose 100%', 'Sales rose over 100%']);
    });

    it('names nobody as the most where two are tied', () => {
        const table = (rows: [string | null, number][]) => setup(rows.map(([Kind, Sales]) => ({ Kind, Sales })), [], ['Kind'], ['Sales']).found;
        expect(table([['A', 45], ['B', 45], ['C', 10]])).toEqual([]);
        expect(table([['A', -45], ['B', -45], ['C', 10]])[0].description).toBe('2 of 3 Kind values have a total Sales below 0. The lowest are A and B at -45.');
        // Two equal extremes in two shops: the sentence cannot point at one of them
        const rows = Array.from({ length: 40 }, (_unused, i) => ({ Shop: i % 2 ? 'Oslo' : 'Rome', Sales: 100 + (i % 10) }));
        rows[7].Sales = rows[8].Sales = 5000;
        expect(ofType(setup(rows, [], ['Shop'], ['Sales']).found, InsightType.OUTLIER)[0].description).toContain('The most extreme is 5,000. At least');
    });

    it('names no group where the rows without one changed more', () => {
        const rows = monthly({ West: [100, 40], Empty: [100, 10] }).map(row => ({ ...row, Region: row.Region === 'Empty' ? null : row.Region }));
        const { found } = setup([...rows, ...monthly({ East: [10, 10] })], ['Day'], ['Region'], ['Sales']);
        expect(ofType(found, InsightType.TREND)[0].description).toBe('Sales went from 630 in Jan 2024 to 180 in Feb 2024.');
    });

    it('gives the opposite finding another id', () => {
        const idOf = (last: number) => ofType(setup(monthly({ A: [100, last] }), ['Day'], ['Region'], ['Sales']).found, InsightType.TREND)[0].id;
        expect(idOf(80)).toBe(idOf(70));
        expect(idOf(80)).not.toBe(idOf(180));
        const outlier = (usual: number) => ofType(setup([...Array.from({ length: 40 }, (_unused, i) => ({ Sales: usual + (i % 10) })), { Sales: 500 }], [], [], ['Sales']).found, InsightType.OUTLIER)[0].id;
        expect(outlier(100)).not.toBe(outlier(1000));
    });

    it('averages a price, and leaves out a percentage that means nothing', () => {
        const price = ofType(setup(monthly({ A: [10, 15], B: [10, 15] }, 'Price'), ['Day'], ['Region'], ['Price']).found, InsightType.TREND)[0];
        expect(price.title).toBe('Average Price rose 50%');
        expect(price.description).toBe('Average Price went from 10 in Jan 2024 to 15 in Feb 2024.');
        expect(price.widget.shelves.values[0].aggregation).toBe(AggregationType.AVERAGE);
        const profit = ofType(setup(monthly({ A: [20, -10] }, 'Profit'), ['Day'], ['Region'], ['Profit']).found, InsightType.TREND)[0];
        expect(profit.title).toBe('Profit fell below 0');
        expect(profit.description).toBe('Profit went from 60 in Jan 2024 to -30 in Feb 2024.');
    });

    it('reports one group that holds much of the total', () => {
        const rows = [['Lamp', 50], ['Rug', 30], ['Chair', 20]].map(([Product, Sales]) => ({ Product, Sales, Price: Sales, 'Order ID': Product }));
        const { found } = setup(rows, [], ['Product', 'Order ID'], ['Sales', 'Price']);
        expect(found.map(f => [f.title, f.description])).toEqual([['Lamp makes up 50% of Sales', 'That is 50 of 100 in total, the most of 3 Product values.']]);
        // A share of a total only makes sense when nothing is negative
        expect(setup([...rows, { Product: 'Sofa', Sales: -5 }], [], ['Product'], ['Sales']).found.filter(f => f.title.includes('makes up'))).toEqual([]);
        // Two values: one of them always holds half
        expect(setup(rows.slice(0, 2), [], ['Product'], ['Sales']).found).toEqual([]);
    });

    it('reports groups that lose money, worst first', () => {
        const rows = [['Tables', -80], ['Tables', 10], ['Maps', -20], ['Phones', 200], ['Paper', 60]].map(([Kind, Profit]) => ({ Kind, Profit }));
        const { found } = setup(rows, [], ['Kind'], ['Profit']);
        expect(found[0].title).toBe('Profit is below 0 for Tables and 1 more');
        expect(found[0].description).toBe('2 of 4 Kind values have a total Profit below 0. The lowest is Tables at -70.');
        expect(found[0].widget.sort).toEqual([{ fieldName: 'f.csv.Profit', order: 'asc' }]);
    });

    it('reports values far outside the usual range', () => {
        const rows = Array.from({ length: 40 }, (_unused, i) => ({ Shop: i % 2 ? 'Oslo' : 'Rome', Sales: 100 + (i % 10) }));
        rows[7].Sales = 5000;
        const [outlier, ...others] = ofType(setup(rows, [], ['Shop'], ['Sales']).found, InsightType.OUTLIER);
        expect(others).toEqual([]);
        expect(outlier.title).toBe('1 unusual value in Sales');
        expect(outlier.description).toBe('1 of 40 Sales values is far outside the usual range. It is 5,000 (Shop: Oslo). At least half of all values are between 102 and 107.');
        expect(ofType(setup(rows.slice(0, 19), [], ['Shop'], ['Sales']).found, InsightType.OUTLIER)).toEqual([]);
    });

    it('reports numbers that move together, but not a copy of the same number', () => {
        const next = randomizer();
        const rows = Array.from({ length: 200 }, () => {
            const Visits = next() * 100;
            return { Visits, Orders: Visits + next() * 40, Waiting: -Visits + next() * 40, Copy: Visits, 'In cents': Visits * 100 };
        });
        const together = ofType(setup(rows, [], [], ['Visits', 'Orders']).found, InsightType.CORRELATION);
        expect(together.map(f => f.title)).toEqual(['Visits and Orders move together']);
        expect(together[0].description).toMatch(/^When Visits is higher, Orders is usually higher too\. The correlation is 0\.\d+ over 200 rows, where 1 is a perfect match\.$/);
        expect(together[0].widget).toMatchObject({ chartType: ChartType.SCATTER, shelves: { columns: [{ name: 'f.csv.Visits' }], rows: [{ name: 'f.csv.Orders' }] } });
        expect(ofType(setup(rows, [], [], ['Visits', 'Waiting']).found, InsightType.CORRELATION)[0].title).toBe('Visits and Waiting move in opposite directions');
        expect(setup(rows, [], [], ['Visits', 'Copy', 'In cents']).found).toEqual([]);
        expect(setup(rows.slice(0, 19), [], [], ['Visits', 'Orders']).found).toEqual([]);
    });

    it('finds nothing where nothing stands out', () => {
        const next = randomizer();
        const rows = monthly({ A: [100, 101, 100], B: [101, 100, 101], C: [100, 100, 100] }).map(row => ({ ...row, Quantity: 5 + next() }));
        expect(setup(rows, ['Day'], ['Region'], ['Sales', 'Quantity']).found).toEqual([]);
        expect(setup([], ['Day'], ['Region'], ['Sales']).found).toEqual([]);
        expect(setup([{ Region: null, Sales: null }], [], ['Region'], ['Sales']).found).toEqual([]);
    });

    it('keeps the list short, varied, stable, and every chart can be drawn', () => {
        const { rows, found } = big(3000);
        expect(found.length).toBeGreaterThan(4);
        expect(found.length).toBeLessThanOrEqual(8);
        expect(new Set(found.map(f => f.id)).size).toBe(found.length);
        expect(new Set(found.slice(0, 4).map(f => f.type)).size).toBeGreaterThan(2);
        expect(big(3000).found).toEqual(found);
        for (const { widget } of found) expect(processWidgetData(rows, widget, [], null, []).type).toBe('chart');
    });

    it('reads 100,000 rows and 10 fields in under half a second', () => {
        const data = big(100_000, false);
        // Processor time, best of three: the clock would also count the time other programs were running
        const took = Math.min(...[1, 2, 3].map(() => {
            const start = process.cpuUsage();
            findInsights(data.rows, data.fields);
            const { user, system } = process.cpuUsage(start);
            return (user + system) / 1000;
        }));
        expect(took).toBeLessThan(500);
    });
});

const big = (count: number, search = true) => {
    const next = randomizer(7);
    const rows = Array.from({ length: count }, (_unused, i) => {
        const Sales = next() ** 4 * 1000;
        return {
            Day: new Date(Date.UTC(2023, 0, 1 + Math.floor((i / count) * 730))).toISOString().slice(0, 10),
            Region: ['North', 'East', 'South', 'West'][Math.floor(next() ** 2 * 4)], City: `City ${Math.floor(next() * 40)}`, Product: `P${Math.floor(next() * 5000)}`,
            Sales: i > count * 0.96 ? Sales / 3 : Sales, Quantity: 1 + Math.floor(next() * 9), Discount: Math.floor(next() * 4) / 10,
            Profit: Sales * (next() - 0.4), Cost: Sales * (0.5 + next() * 0.4), Price: 5 + next() * 50,
        };
    });
    const names = Object.keys(rows[0]);
    const toFields = (list: string[], type: FieldType): Field[] => list.map(name => ({ name, simpleName: name, type }));
    const fields = { dimensions: [...toFields(names.slice(0, 1), FieldType.DATETIME), ...toFields(names.slice(1, 4), FieldType.DIMENSION)], measures: toFields(names.slice(4), FieldType.MEASURE) };
    return { rows: rows as Row[], fields, found: search ? findInsights(rows, fields) : [] };
};

it('knows which numbers must not be added up', () => {
    expect(['Price', 'unit_price', 'Conversion Rate', 'Profit ratio', 'Discount', 'percentComplete', 'Margin %', 'Customer Age', 'Review scores', 'Temperature', 'petal.length',
        'Profit Margin', 'gross_margin', 'Growth', 'Sales growth', 'Conversion', 'Unit Cost', 'unitCost', 'Cost per Click', 'Revenue Per User', 'Cost/Unit', 'Market Share', 'Utilisation', 'Utilization', 'Yield', 'Price Index', 'BMI', 'CTR', 'avgCPC', 'Occupancy', 'Rank'].filter(name => !isRate(name))).toEqual([]);
    expect(['Sales', 'Storage', 'Pages', 'Quantity', 'Packages', 'Operating cost',
        'Conversions', 'Units', 'Units Sold', 'Unit Sales', 'Shares', 'Profit', 'Cost', 'Discount Amount', 'Total Price', 'Conversion Value', 'Margin Amount', 'Tax/Fees', 'Person Hours', 'Percussion'].filter(isRate)).toEqual([]);
});

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
    'January', 'February', 'March', 'April', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

it.each<[kind: string, expected: boolean, names: string[]]>([
    ['months', false, MONTHS.flatMap(month => [month, month.toUpperCase(), `${month} Sales`, `Sales ${month}`, `${month} 2024`, `${month}-24`])],
    ['words with a second meaning', false, ['Business Unit Revenue', 'Business Unit Cost', 'business_unit_revenue', 'businessUnitCost', 'Per Diem', 'Share Capital', 'Shares', 'Shares sold', 'Units', 'Conversions']],
    ['totals that hold a rate word', false, ['Share Count', 'Retention Amount', 'Index-free amounts', 'Rating Count', 'Total number', 'Retention Amount (USD)', 'Share Count 2024', 'Number of Ratings', 'Count of scores', 'Margin amount', 'Total margin']],
    ['rates', true, ['Margin', 'Profit Margin', 'Unit Cost', 'Conversion Rate', 'Share', 'Market Share', 'Retention', 'Price Index', 'Average Order Count', 'Avg Amount', 'Orders per Customer Total', 'Cost/Unit', 'Share of Total', 'Percent of Total', 'Discount Amount %', 'Percent of Grand Total', 'Percentage of Total Amount', 'Share of Total Amount', 'Percent Total', 'Rank Number', 'Rate of Total', 'Business Unit Unit Cost']],
])('tells rates from totals: %s', (_kind, expected, names) => {
    expect(names.filter(name => isRate(name) !== expected)).toEqual([]);
});
