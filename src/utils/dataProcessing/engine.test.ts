import { describe, expect, it } from 'vitest';
import { AggregationType, ChartType, DataSource, DateGrain, FieldType, FilterCondition, Pill, Relationship, TransformationType, WidgetState } from '../types';
import { buildDatasets } from './blending';
import { applyFilters } from './filtering';
import { formatCompact } from './formatting';
import { fillPeriods } from './periods';
import { applyTransformsToData, namesAddedBy } from './transformations';
import { findTrend, isRiseGood } from './trend';
import { generateTitle, processWidgetData } from './widgetProcessor';

const rows = [
    { region: 'East', year: 2023, sales: 10, cost: 4 },
    { region: 'East', year: 2024, sales: 30, cost: 6 },
    { region: 'West', year: 2023, sales: 5, cost: null },
    { region: 'West', year: 2023, sales: 15, cost: 5 },
];
const pill = (name: string, aggregation = AggregationType.SUM): Pill => ({ id: name, name, simpleName: name, type: FieldType.MEASURE, aggregation });
const widget = (chartType: ChartType, shelves: Partial<WidgetState['shelves']>) => ({
    id: '1', title: '', chartType, displayMode: 'chart',
    shelves: { rows: [], columns: [], values: [], filters: [], ...shelves },
    subtotalSettings: { rows: false, columns: false, grandTotal: true },
}) as unknown as WidgetState;
const run = (w: WidgetState) => processWidgetData(rows, w, [], null, []) as any;

it('aggregates per group, and an average ignores empty cells', () => {
    const chart = run(widget(ChartType.BAR, { rows: [pill('region')], values: [pill('sales'), pill('cost', AggregationType.AVERAGE)] }));
    expect(chart.labels).toEqual(['East', 'West']);
    expect(chart.datasets.map((d: any) => d.data)).toEqual([[40, 20], [5, 5]]);
});

it('pivots rows against columns with a grand total', () => {
    const table = run(widget(ChartType.TABLE, { rows: [pill('region')], columns: [pill('year')], values: [pill('sales')] }));
    const numbers = table.rows.map((row: any) => Object.values(row.values).filter(v => typeof v === 'number'));
    expect(numbers[0]).toEqual(expect.arrayContaining([10, 30]));
    expect(table.rows.at(-1)).toMatchObject({ type: 'grandtotal', values: { 'sales|2023': 30, 'sales|2024': 30 } });
});

it('calculates a field from a formula', () => {
    const step = { id: 't', type: 'Create Calculated Field', payload: { fieldName: 'margin', formula: 'if([sales] > 9, [sales] - [cost], 0)' } } as any;
    expect(applyTransformsToData(rows, [step], []).map(row => row.margin)).toEqual([6, 24, 0, 10]);
});

it('joins sources and keeps unmatched rows only where asked', () => {
    const source = (id: string, data: any[]) => ({ id, name: id, data, status: 'connected', fields: { dimensions: Object.keys(data[0]).map(name => ({ name: `${id}.${name}`, simpleName: name, type: FieldType.DIMENSION })), measures: [] } }) as unknown as DataSource;
    const sources = new Map([source('A', [{ k: 1 }, { k: 2 }, { k: null }]), source('B', [{ k: 1, n: 'one' }, { k: 1, n: 'uno' }, { k: 3, n: 'three' }])].map(s => [s.id, s]));
    const count = (type: string) => {
        const [dataset, ...others] = buildDatasets(sources, [{ id: 'r', sourceAId: 'A', fieldA: 'k', sourceBId: 'B', fieldB: 'k', type } as Relationship]);
        expect(others).toEqual([]);
        return dataset.getRows().length;
    };
    expect(['inner', 'left', 'right', 'full'].map(count)).toEqual([2, 4, 3, 5]);
});

describe('dates', () => {
    const date = (dateGrain?: DateGrain): Pill => ({ ...pill('day'), type: FieldType.DATETIME, dateGrain });
    const days = [
        { day: '2023-01-05', region: 'East', sales: 1 }, { day: '2023-01-20', region: 'West', sales: 2 },
        { day: '2023-04-02', region: 'East', sales: 4 }, { day: '2023-12-31', region: 'East', sales: 8 },
    ];
    const chart = (w: WidgetState, data = days) => processWidgetData(data, w, [], null, []) as any;

    it('groups by month and keeps the months without rows on the axis', () => {
        const result = chart(widget(ChartType.LINE, { columns: [date()], values: [pill('sales'), pill('sales', AggregationType.AVERAGE)] }));
        expect(result.labels).toHaveLength(12);
        expect(result.labels.slice(0, 4)).toEqual(['2023-01', '2023-02', '2023-03', '2023-04']);
        expect(result.datasets[0].data.slice(0, 4)).toEqual([3, 0, 0, 4]);
        expect(result.datasets[1].data.slice(0, 4)).toEqual([1.5, null, null, 4]);
    });

    it('follows the chosen period, also with a second field', () => {
        const result = chart(widget(ChartType.BAR, { rows: [date('quarter')], columns: [pill('region')], values: [pill('sales')] }));
        expect(result.labels).toEqual(['2023-Q1', '2023-Q2', '2023-Q3', '2023-Q4']);
        expect(result.datasets.map((d: any) => d.data)).toEqual([[1, 4, 0, 8], [2, 0, 0, 0]]);
    });

    it('puts time on the axis and drills from there into the other field', () => {
        const shelves = { rows: [pill('region')], columns: [date()], values: [pill('sales')] };
        const result = chart(widget(ChartType.BAR, shelves));
        expect(result.datasets.map((d: any) => d.label)).toEqual(['East', 'West']);
        expect([result.labels.length, result.axisField]).toEqual([12, 'day']);
        expect(chart({ ...widget(ChartType.BAR, shelves), drillPath: [{ fieldName: 'day', value: '2023-01' }] }).labels).toEqual(['East', 'West']);
    });

    it('steps over month ends, leap days and midnight', () => {
        expect(fillPeriods(['2024-02-28', '2024-03-01'], 'day')).toEqual(['2024-02-28', '2024-02-29', '2024-03-01']);
        expect(fillPeriods(['2023-Q4', '2024-Q2'], 'quarter')).toEqual(['2023-Q4', '2024-Q1', '2024-Q2']);
        expect(fillPeriods(['2023-12-31 23', '2024-01-01 01'], 'hour')).toEqual(['2023-12-31 23', '2024-01-01 00', '2024-01-01 01']);
        const hourly = ['2024-01-01', '2024-01-01 02:30:00'].map(day => ({ day, region: '', sales: 1 }));
        expect(chart(widget(ChartType.BAR, { rows: [date('hour')], values: [pill('sales')] }), hourly).datasets[0].data).toEqual([1, 0, 1]);
        expect(fillPeriods(['0201-01-01', '2024-01-01'], 'day')).toEqual(['0201-01-01', '2024-01-01']);
    });

    it('shows every date in a table until a period is chosen', () => {
        const count = (grain?: DateGrain) => chart(widget(ChartType.TABLE, { rows: [date(grain)], values: [pill('sales')] })).rows.length - 1;
        expect([count(), count('month'), count('year')]).toEqual([4, 3, 1]);
    });

    it('drills into and filters on a period', () => {
        const drilled = chart({ ...widget(ChartType.BAR, { rows: [date(), pill('region')], values: [pill('sales')] }), drillPath: [{ fieldName: 'day', value: '2023-01' }] });
        expect(drilled.datasets[0].data).toEqual([1, 2]);
        const filter = { ...date(), filter: { condition: FilterCondition.IS_NOT_ONE_OF, values: ['2023-Q1'] } };
        expect(applyFilters(days, [filter]).map(row => row.sales)).toEqual([4, 8]);
    });
});

describe('KPI trend', () => {
    const on = (day: string, sales: number | null) => ({ day, sales });
    const trend = (data: ReturnType<typeof on>[], aggregation = AggregationType.SUM) => findTrend(data, 'day', pill('sales', aggregation));
    // Over three months of data, so it is grouped by month
    const twoMonths = [on('2022-10-31', 10), on('2023-01-10', 100), on('2023-01-31', 100), on('2023-02-03', 100), on('2023-02-28', 50)];

    // Ends on the last day of February, which is earlier in the month than other months end
    it('compares the last two months', () => {
        expect(trend(twoMonths)).toMatchObject({
            grain: 'month', current: { period: '2023-02', value: 150 }, previous: { period: '2023-01', value: 200 }, change: -0.25,
        });
        expect(trend(twoMonths, AggregationType.PERCENT_OF_TOTAL)).toBeNull();
    });

    it('leaves out a last month that is not over yet', () => {
        const result = trend([...twoMonths, on('2023-03-30', 300), on('2023-04-05', 1)])!;
        expect(result.points.at(-1)).toEqual({ period: '2023-03', value: 300 });
        expect(result.current).toEqual({ period: '2023-03', value: 300 });
    });

    it('counts months dated on their first day', () => {
        const result = trend(['01', '02', '03', '04', '05'].map((month, i) => on(`2023-${month}-01`, [10, 20, 30, 40, 60][i])))!;
        expect([result.current.period, result.change]).toEqual(['2023-05', 0.5]);
    });

    it('counts an empty month as 0 for a sum and unknown for an average', () => {
        const data = [on('2023-01-31', 10), on('2023-03-31', 20), on('2023-04-30', 30), on('2023-05-31', 40)];
        expect(trend(data)!.points.map(p => p.value)).toEqual([10, 0, 20, 30, 40]);
        expect(trend(data, AggregationType.AVERAGE)!.points.map(p => p.value)).toEqual([10, null, 20, 30, 40]);
        expect(trend([data[0], data[3]], AggregationType.AVERAGE)!.grain).toBe('quarter');
    });

    it('has no percentage for a change from 0', () => {
        expect(trend([on('2023-01-31', 0), on('2023-04-30', 5), on('2023-05-31', 0), on('2023-06-30', 5)])!.change).toBeNull();
    });

    // An incomplete April makes the data long enough to be grouped by month
    it('leaves out a first month that had already started', () => {
        const data = [on('2023-01-20', 500), on('2023-02-01', 10), on('2023-02-28', 10), on('2023-03-02', 15), on('2023-03-31', 15), on('2023-04-25', 1)];
        const result = trend(data)!;
        expect(result.points.map(p => p.period)).toEqual(['2023-02', '2023-03']);
        expect([result.current.value, result.previous.value]).toEqual([30, 20]);
    });

    it('has no trend when only one whole month follows a partial first one', () => {
        // March and April have no rows, so their average is unknown, and May is not over
        const data = [on('2023-01-20', 500), on('2023-02-01', 10), on('2023-02-28', 10), on('2023-05-02', 1)];
        expect(trend(data, AggregationType.AVERAGE)).toBeNull();
    });

    /** Every date from the first to the last, 10 each. */
    const each = (from: string, to: string, keep: (weekday: number, day: string) => boolean = () => true) => {
        const data = [];
        for (const time = new Date(from); time <= new Date(to); time.setUTCDate(time.getUTCDate() + 1)) {
            const day = time.toISOString().slice(0, 10);
            if (keep(time.getUTCDay(), day)) data.push(on(day, 10));
        }
        return data;
    };
    const compared = (data: ReturnType<typeof on>[]) => {
        const result = trend(data);
        return result && [result.grain, result.current.period, result.current.value, result.previous.period, result.previous.value];
    };

    it('compares months when there are only a few monthly rows', () => {
        const monthly = [on('2023-01-01', 10), on('2023-02-01', 20), on('2023-03-01', 30), on('2023-04-01', 40)];
        expect(compared(monthly.slice(0, 3))).toEqual(['month', '2023-03', 30, '2023-02', 20]);
        expect(compared(monthly)).toEqual(['month', '2023-04', 40, '2023-03', 30]);
    });

    it('does not compare weekly rows day by day', () => {
        const mondays = each('2023-01-02', '2023-02-27', weekday => weekday === 1);
        expect(compared(mondays)).toEqual(['month', '2023-02', 40, '2023-01', 50]);
    });

    // There is no week period, so the step after days is months
    it('does not compare a Monday with an empty Sunday', () => {
        const weekdays = (to: string) => each('2023-01-02', to, weekday => weekday > 0 && weekday < 6);
        expect(compared(weekdays('2023-03-06'))).toEqual(['month', '2023-02', 200, '2023-01', 220]);
        expect(compared(weekdays('2023-01-16'))).toBeNull();
    });

    it('compares years for year-end figures', () => {
        const yearEnd = [2018, 2019, 2020, 2021, 2022, 2023].map(year => on(`${year}-12-31`, year - 2000));
        expect(compared(yearEnd)).toEqual(['year', '2023', 23, '2022', 22]);
    });

    it('still compares days when yesterday has rows', () => {
        expect(compared(each('2023-01-01', '2023-03-13'))).toEqual(['day', '2023-03-13', 10, '2023-03-12', 10]);
        expect(compared(each('2023-01-01', '2023-03-13', (_weekday, day) => day !== '2023-03-12'))![0]).toBe('month');
    });

    it('does not compare a month, quarter or year with an empty one', () => {
        const months = (...numbers: number[]) => numbers.map(n => on(`2023-${String(n).padStart(2, '0')}-01`, 10));
        for (const aggregation of [AggregationType.SUM, AggregationType.AVERAGE]) {
            expect(trend(months(1, 2, 3, 5), aggregation)).toBeNull();
            expect(trend([2018, 2019, 2020, 2021, 2023].map(year => on(`${year}-12-31`, 10)), aggregation)).toBeNull();
        }
        // By quarter or year, the missing one would only show as a smaller total
        expect(trend(months(1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12))).toBeNull();
        const quarters = [2019, 2020, 2021, 2022, 2023].flatMap(year => ['03-31', '06-30', '09-30', '12-31'].map(day => on(`${year}-${day}`, 10)));
        expect(compared(quarters)).toEqual(['quarter', '2023-Q4', 10, '2023-Q3', 10]);
        expect(trend(quarters.filter(({ day }) => day !== '2023-09-30'))).toBeNull();
    });

    it('compares with a month whose rows add up to 0', () => {
        const data = [on('2023-01-01', 5), on('2023-02-01', 5), on('2023-03-01', 5), on('2023-04-01', 0), on('2023-05-01', 10)];
        expect(compared(data)).toEqual(['month', '2023-05', 10, '2023-04', 0]);
    });

    /** One row an hour, both ends included. */
    const hourly = (day: string, from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => on(`${day} ${String(from + i).padStart(2, '0')}:00:00`, 10));
    const days = (...numbers: number[]) => numbers.map(n => `2023-03-0${n}`);

    it('does not compare a day that is not over with a whole one', () => {
        expect(trend([...hourly('2023-03-06', 9, 17), on('2023-03-07 09:00:00', 10), on('2023-03-07 11:00:00', 10)])).toBeNull();
        const sixDays = days(1, 2, 3, 4, 5, 6).flatMap(day => hourly(day, 8, day.endsWith('6') ? 10 : 17));
        expect(compared(sixDays)).toEqual(['day', '2023-03-05', 100, '2023-03-04', 100]);
    });

    it('does not compare a day that had already started when the data begins', () => {
        const data = days(1, 2, 3, 4, 5).flatMap(day => hourly(day, day.endsWith('1') ? 15 : 8, 17));
        expect(trend(data)!.points.map(p => p.period)).toEqual(days(2, 3, 4, 5));
    });

    it('does not compare an hour that is not over', () => {
        const data = ['09', '10', '11', '12'].flatMap(hour => (hour === '12' ? ['00', '15'] : ['00', '15', '30', '45', '55']).map(minute => on(`2023-03-06 ${hour}:${minute}:00`, 10)));
        expect(compared(data)).toEqual(['hour', '2023-03-06 11', 50, '2023-03-06 10', 50]);
    });

    it('compares the same days for averages as for sums', () => {
        const weekdays = each('2023-01-02', '2023-03-06', weekday => weekday > 0 && weekday < 6);
        expect(trend(weekdays, AggregationType.AVERAGE)!.grain).toBe('month');
    });

    /** Every way the compared pair of days, hours or minutes can come out wrong. 1 March 2023 is a Wednesday. */
    describe('the pair of days, hours or minutes', () => {
        const open = (...numbers: number[]) => days(...numbers).flatMap(day => hourly(day, 8, 17));
        const late = (number: number) => hourly(days(number)[0], 15, 17);
        const early = (number: number) => hourly(days(number)[0], 8, 10);
        const pair = (data: ReturnType<typeof on>[]) => compared(data)?.filter((_, i) => i === 1 || i === 3) ?? null;

        it('cut last after a closed Sunday: Saturday against Friday, not Sunday against Saturday', () => {
            expect(compared([...open(1, 2, 3, 4), ...early(6)])).toEqual(['day', '2023-03-04', 100, '2023-03-03', 100]);
        });

        it('cut last after a closed weekend: Friday against Thursday', () => {
            expect(pair([...open(1, 2, 3), ...early(6)])).toEqual(['2023-03-03', '2023-03-02']);
        });

        it('cut last after empty hours: the last two hours with rows', () => {
            const rows = Array.from({ length: 21 }, (_, hour) => String(hour).padStart(2, '0'))
                .flatMap(hour => ['00', '55'].map(minute => on(`2023-03-06 ${hour}:${minute}:00`, 10)));
            expect(compared([...rows, on('2023-03-07 00:05:00', 10)])).toEqual(['hour', '2023-03-06 20', 20, '2023-03-06 19', 20]);
        });

        it('cut first: the day after it can be compared, but not with it', () => {
            expect(pair([...late(1), ...open(2, 3, 4, 5)])).toEqual(['2023-03-05', '2023-03-04']);
            // What is left before the last day is empty
            expect(pair([...late(1), ...open(2, 4)])).toBeNull();
        });

        it('cut first and last: only the whole days between', () => {
            expect(pair([...late(1), ...open(2, 3, 4), ...early(5)])).toEqual(['2023-03-04', '2023-03-03']);
            expect(pair([...late(1), ...open(2), ...early(5)])).toBeNull();
        });

        it('a last day with rows but no numbers is not a 0', () => {
            const data = [...each('2023-03-01', '2023-03-04'), on('2023-03-05', null)];
            expect(pair(data)).toEqual(['2023-03-04', '2023-03-03']);
        });

        it('an empty previous day or minute is not compared', () => {
            expect(pair([...open(1, 2, 3, 4), ...open(6)])).toBeNull();
            expect(pair(['00', '01', '02', '04'].map(minute => on(`2023-03-06 09:${minute}:00`, 10)))).toBeNull();
        });

        it('a single day: nothing for one date or one time, hours for a day of hourly rows', () => {
            expect(pair([on('2023-03-01', 10), on('2023-03-01', 20)])).toBeNull();
            expect(pair(early(1).slice(0, 1))).toBeNull();
            expect(pair(open(1))).toEqual(['2023-03-01 17', '2023-03-01 16']);
        });
    });

    describe('mostly empty periods call for a longer one, also when they are the last', () => {
        /** A row every 10 minutes from 9:00 until 17:50, with its value by hour. */
        const shop = (day: string, sales: (hour: number) => number) => Array.from({ length: 54 }, (_, i) => {
            const hour = 9 + Math.floor(i / 6);
            return on(`${day} ${String(hour).padStart(2, '0')}:${i % 6}0:00`, sales(hour));
        });
        const monday = shop('2023-03-06', () => 10);
        const tuesday = shop('2023-03-07', hour => (hour === 17 ? 5 : 20));

        it('two shop days and the next morning: Tuesday against Monday, not its last two hours', () => {
            expect(compared([...monday, ...tuesday, on('2023-03-08 09:00:00', 10)])).toEqual(['day', '2023-03-07', 990, '2023-03-06', 540]);
        });

        it('one shop day and the next morning: nothing to compare', () => {
            expect(compared([...monday, on('2023-03-07 09:00:00', 10)])).toBeNull();
        });

        it('whole days in June and one morning in August: nothing to compare, July is empty', () => {
            const june = each('2023-06-03', '2023-06-22').flatMap(({ day }) => hourly(day, 8, 17));
            expect(compared([...june, on('2023-08-25 08:00:00', 10)])).toBeNull();
        });
    });

    it('stops at a day without rows for averages as well as sums', () => {
        const data = [...each('2023-03-01', '2023-03-04', (_weekday, day) => day !== '2023-03-03'), on('2023-03-05', null)];
        expect(trend(data)).toBeNull();
        expect(trend(data, AggregationType.AVERAGE)).toBeNull();
    });

    it('passes over an empty month before an unfinished one', () => {
        const data = ['01-01', '01-31', '02-01', '02-28', '04-02'].map(day => on(`2023-${day}`, 10));
        expect(compared(data)).toEqual(['month', '2023-02', 20, '2023-01', 20]);
    });

    it('needs two periods', () => {
        expect(trend([on('2023-01-05', 1)])).toBeNull();
        expect(trend([on('', 1)])).toBeNull();
    });

    it('reaches the KPI after filters, from the chosen or the first date field', () => {
        const kpi = (kpiSettings?: WidgetState['kpiSettings'], dateFields = ['other', 'day'], filters: Pill[] = []) =>
            processWidgetData(twoMonths, { ...widget(ChartType.KPI, { values: [pill('sales')], filters }), kpiSettings }, [], null, [], undefined, dateFields) as any;
        expect(kpi().trend.change).toBe(-0.25);
        expect(kpi({ dateField: 'day' }, []).trend.change).toBe(-0.25);
        expect(kpi({ dateField: 'none' }).trend).toBeUndefined();
        // A saved template names the date field of the file it was made from
        expect(kpi({ dateField: 'old.csv.day' }).trend.change).toBe(-0.25);
        const onlyFifty = { ...pill('sales'), filter: { condition: FilterCondition.IS_ONE_OF, values: [50] } };
        expect(kpi(undefined, ['day'], [onlyFifty]).trend).toBeUndefined();
    });

    it('knows when a rise is bad', () => {
        expect(['Cost', 'shipping_costs', 'TotalExpenses', 'Ad Spend', 'Returns', 'Churn Rate', 'Error count', 'Delay (days)'].filter(isRiseGood)).toEqual([]);
        expect(['Sales', 'Profit', 'Customers', 'Returning visitors', 'Return on Investment', 'return_on_assets'].every(isRiseGood)).toBe(true);
    });
});

it('shortens large numbers and keeps the chosen format', () => {
    expect([15_900, 1_200_000, 3_400_000_000, 999_999, -15_900, 9_999.5].map(v => formatCompact(v))).toEqual(['15.9K', '1.2M', '3.4B', '1M', '-15.9K', '9,999.5']);
    expect(formatCompact(20_000, { prefix: '$', suffix: ' net' })).toBe('$20K net');
    expect(formatCompact(15_900, { decimalPlaces: 0 })).toBe('15,900');
    expect(formatCompact(0.5, undefined, AggregationType.PERCENT_OF_TOTAL)).toBe('50.00%');
    expect(formatCompact(null)).toBe('-');
});

describe('formulas', () => {
    const data = [{ City: 'Pune', Qty: 4, Day: '2023-01-01' }, { City: 'Goa', Qty: null, Day: '' }];
    const calculate = (formula: string, parameters: any[] = []) =>
        applyTransformsToData(data, [{ id: 't', type: TransformationType.CREATE_CALCULATED_FIELD, payload: { fieldName: 'out', formula } }], parameters);
    const out = (formula: string, parameters?: any[]) => calculate(formula, parameters).map(row => row.out);

    it('compares with one =, and never changes the data it reads', () => {
        const rows = calculate("IF([City]='Pune', 1, 0)");
        expect(rows.map(row => row.out)).toEqual([1, 0]);
        expect(rows.map(row => row.City)).toEqual(['Pune', 'Goa']);
        expect(out("IF([Qty] <> 4, 'other', 'a=b [x]')")).toEqual(['a=b [x]', 'other']);
        expect(out('IF([Qty] >= 4, 1, 0)')).toEqual([1, 0]);
    });

    it('keeps a blank blank instead of counting it as 0', () => {
        expect(out('[Qty] + 1')).toEqual([5, null]);
        expect(out('AVERAGE([Qty], 2)')).toEqual([3, 2]);
        expect(out('IF([Qty] < 5, 1, 0)')).toEqual([1, 0]);
        expect(out('1 / ([Qty] - 4)')).toEqual([null, null]);
    });

    it('reads a date as it is written, in every time zone', () => {
        expect(out('YEAR([Day])')).toEqual([2023, null]);
        expect(out('MONTH([Day])')).toEqual([1, null]);
        expect(out('DAY([Day])')).toEqual([1, null]);
        expect(out("DATEDIFF([Day], '2023-03-31', 'day')")).toEqual([89, null]);
        expect(out('DATE(2024, 2, 29)')[0]).toBe('2024-02-29');
    });

    it('uses a parameter, unless a field has that name', () => {
        const parameter = (name: string) => ({ id: name, name, type: 'number', currentValue: 10 });
        expect(out('[Qty] * [Rate]', [parameter('Rate'), parameter('Qty')])).toEqual([40, null]);
    });
});

describe('cleaning steps', () => {
    const apply = (data: any[], type: TransformationType, payload: any) => applyTransformsToData(data, [{ id: 't', type, payload }], []);

    it('reads prices as numbers and leaves blanks blank', () => {
        const data = ['$1,200', ' ', 'N/A', '007', 5].map(Price => ({ Price }));
        expect(apply(data, TransformationType.CHANGE_TYPE, { name: 'Price', to: FieldType.MEASURE }).map(r => r.Price)).toEqual([1200, null, null, 7, 5]);
    });

    it('fills a number column with a number', () => {
        expect(apply([{ q: 1 }, { q: null }], TransformationType.HANDLE_NULLS, { fieldName: 'q', strategy: 'value', value: '0' })).toEqual([{ q: 1 }, { q: 0 }]);
    });

    it('settles day and month for the whole column', () => {
        const convert = (values: any[], payload = {}) => apply(values.map(d => ({ d })), TransformationType.CONVERT_TO_DATETIME, { fieldName: 'd', ...payload }).map(r => r.d);
        expect(convert(['02/05/2023', '13/05/2023', 'unknown', null])).toEqual(['2023-05-02', '2023-05-13', null, null]);
        expect(convert(['2023-01-01', 'Jan 5, 2023', '5/1/2023 9:30'])).toEqual(['2023-01-01', '2023-01-05', '2023-05-01 09:30']);
        expect(convert(['02/05/2023'], { dayFirst: true })).toEqual(['2023-05-02']);
    });

    it('matches a typed list in a rule', () => {
        const rules = [{ id: 'r', sourceField: 'c', condition: FilterCondition.IS_ONE_OF, value: 'Pune, Goa', output: 'yes' }];
        expect(apply([{ c: 'Goa' }, { c: 'Delhi' }], TransformationType.CREATE_CATEGORICAL_COLUMN, { newFieldName: 'n', rules, defaultValue: 'no' }).map(r => r.n)).toEqual(['yes', 'no']);
    });

    it('knows which names a step would overwrite', () => {
        expect(namesAddedBy(TransformationType.RENAME_FIELD, { oldName: 'a', newName: 'b' })).toEqual(['b']);
        expect(namesAddedBy(TransformationType.RENAME_FIELD, { oldName: 'a', newName: 'a' })).toEqual([]);
        expect(namesAddedBy(TransformationType.SPLIT_COLUMN, { newColumnNames: ['a 1', 'a 2'] })).toEqual(['a 1', 'a 2']);
    });
});

it('filters dates between two days, both included', () => {
    const data = ['2023-12-31', '2024-01-01', '2024-01-31 18:30:00', '2024-02-01'].map(day => ({ day }));
    const keep = (condition: FilterCondition, values: any[]) => applyFilters(data, [{ ...pill('day'), filter: { condition, values } }]).map(r => r.day);
    expect(keep(FilterCondition.BETWEEN, ['2024-01-01', '2024-01-31'])).toEqual(['2024-01-01', '2024-01-31 18:30:00']);
    expect(keep(FilterCondition.GREATER_THAN, ['2024-01-31'])).toEqual(['2024-02-01']);
});

describe('charts with two category fields', () => {
    const shelves = { rows: [pill('region')], columns: [pill('year')], values: [pill('sales')] };

    it('shows whole totals in a pie, not the first year only', () => {
        const chart = run(widget(ChartType.PIE, shelves));
        expect(chart.datasets.map((d: any) => d.data)).toEqual([[40, 20]]);
        expect(generateTitle(widget(ChartType.PIE, shelves))).toBe('sales by region');
    });

    it('takes the second field from Columns in a sankey and a treemap', () => {
        expect(run(widget(ChartType.SANKEY, shelves)).links).toHaveLength(3);
        expect(run(widget(ChartType.TREEMAP, shelves)).datasets[0].data[0]).toMatchObject({ name: 'East', value: 40, children: [{ name: '2023' }, { name: '2024' }] });
    });

    it('puts the median between the two middle values', () => {
        expect(run(widget(ChartType.BOXPLOT, { values: [pill('sales')] })).datasets[0].data[0]).toEqual({ min: 5, q1: 8.75, median: 12.5, q3: 18.75, max: 30 });
    });
});

it('a chart that filters the page keeps all of its own groups', () => {
    const bars = { ...widget(ChartType.BAR, { rows: [pill('region')], values: [pill('sales')] }), id: 'bars' };
    const filter = { ...pill('region'), filter: { condition: FilterCondition.IS_ONE_OF, values: ['East'] } } as Pill;
    const labels = (sourceWidgetId: string) => (processWidgetData(rows, bars, [], { sourceWidgetId, filter }, []) as any).labels;
    expect(labels('another')).toEqual(['East']);
    expect(labels('bars').length).toBeGreaterThan(1);
});

describe('unique values and median', () => {
    const orders = [
        { day: '2024-01-03', customer: 'Ann', amount: 1 }, { day: '2024-01-03', customer: 'Bo', amount: 2 },
        { day: '2024-01-09', customer: 'Ann', amount: 90 }, { day: '2024-03-01', customer: '', amount: 4 }, { day: '2024-03-02', customer: null, amount: null },
    ];
    const date: Pill = { ...pill('day'), type: FieldType.DATETIME, dateGrain: 'month' };
    const unique = (name: string): Pill => ({ ...pill(name, AggregationType.COUNT_UNIQUE), type: FieldType.DIMENSION });
    const show = (w: WidgetState) => processWidgetData(orders, w, [], null, []) as any;

    it('counts each customer once, in a group and in the total, and never an empty cell', () => {
        const table = show(widget(ChartType.TABLE, { rows: [date], values: [unique('customer'), pill('amount', AggregationType.MEDIAN)] }));
        expect(table.rows.map((row: any) => [row.values.customer, row.values.amount])).toEqual([[2, 2], [0, 4], [2, 3]]);
        expect(show(widget(ChartType.KPI, { values: [unique('customer')] })).primaryValue).toMatchObject({ value: 2, label: 'Unique customer' });
    });

    it('is 0 in a month without rows, where a median is unknown', () => {
        const chart = show(widget(ChartType.LINE, { rows: [date], values: [unique('customer'), pill('amount', AggregationType.MEDIAN)] }));
        expect(chart.datasets.map((d: any) => d.data)).toEqual([[2, 0, 0], [2, null, 4]]);
    });

    it('counts the days in a month, not the month itself', () => {
        expect(show(widget(ChartType.BAR, { rows: [date], values: [{ ...unique('day'), type: FieldType.DATETIME }] })).datasets[0].data).toEqual([2, 0, 2]);
    });
});

describe('filter rows', () => {
    const data = [{ status: 'Paid', qty: 5 }, { status: 'Test', qty: 0 }, { status: null, qty: null }, { status: '', qty: 9 }];
    const left = (payload: any, from: any[] = data) => applyTransformsToData(from, [{ id: 't', type: TransformationType.FILTER_ROWS, payload: { fieldName: 'status', fieldType: FieldType.DIMENSION, ...payload } }], []).map(row => from.findIndex(other => JSON.stringify(other) === JSON.stringify(row)));

    it('does not lose rows with an empty cell, unless they match', () => {
        const isTest = { condition: FilterCondition.IS_ONE_OF, values: ['Test'] };
        expect(left({ mode: 'remove', ...isTest })).toEqual([0, 2, 3]);
        expect(left({ mode: 'keep', ...isTest })).toEqual([1]);
        const isNotTest = { condition: FilterCondition.NOT_EQUALS, values: ['Test'] };
        expect(left({ mode: 'keep', ...isNotTest })).toEqual([0, 2, 3]);
        expect(left({ mode: 'remove', ...isNotTest })).toEqual([1]);
        expect(left({ mode: 'remove', fieldName: 'qty', condition: FilterCondition.LESS_THAN, values: [5] })).toEqual([0, 2, 3]);
    });

    it('leaves the rows alone when the column is gone or nothing is filled in', () => {
        expect(left({ mode: 'keep', fieldName: 'state', condition: FilterCondition.EQUALS, values: ['Paid'] })).toHaveLength(4);
        expect(left({ mode: 'keep', condition: FilterCondition.IS_ONE_OF, values: [] })).toHaveLength(4);
    });
});
