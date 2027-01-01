import * as _ from 'lodash-es';
import { AggregationType, DateGrain, FieldType, WidgetState, Pill, TableRow, ProcessedData, Parameter, ChartType, CrossFilterState, HeaderCell, ControlFilterState } from '../types';
import { Accumulator, AGGREGATIONS, accumulateField, CountedPill, createAccumulator, isZeroWhenEmpty, resolveAggregate, toGroupValue } from './aggregation';
import { getFieldFacts } from './blending';
import { calculate, CALCULATIONS, canCalculate, canRun, describePartial, findCalculationProblem, keyOf, nameValues } from './calculations';
import { applyFilters, isInGroup } from './filtering';
import { formatValue } from './formatting';
import { fillPeriods, formatPeriod, grainOf, suggestGrain, toPeriod } from './periods';
import { compareWithGoal, findGoalLine } from './goals';
import { quantile, toRidge } from './shapes';
import { findPartial, findTrend } from './trend';

type Row = Record<string, any>;

/** Beyond this many points a scatter plot is a solid blob and the browser stalls. */
const MAX_SCATTER_POINTS = 5000;

/** Joins the group values in `TableRow.path`. A character that never appears in real data. */
export const PATH_SEPARATOR = '\u001f';

const nodata = (message: string): ProcessedData => ({ type: 'nodata', message });

/** Groups rows by a value. Rows without a value are left out, as in the rest of the app. */
function groupRows<T>(rows: readonly T[], keyOf: (row: T) => any): Map<any, T[]> {
    const groups = new Map<any, T[]>();
    for (const row of rows) {
        const key = toGroupValue(keyOf(row));
        if (key === undefined || key === null) continue;
        const group = groups.get(key);
        if (group) group.push(row);
        else groups.set(key, [row]);
    }
    return groups;
}

const accumulateRows = (rows: readonly Row[], pill: Pill): Accumulator => {
    const acc = createAccumulator();
    for (const row of rows) accumulateField(acc, row, pill);
    return acc;
};

/** One point per source row when all fields come from a source that a join repeats. */
const onlyOnce = (rows: Row[], pills: CountedPill[]): Row[] => {
    const [{ rowId, isRepeated }] = pills;
    if (!rowId || !isRepeated || pills.some(pill => pill.rowId !== rowId)) return rows;
    return _.uniqBy(rows.filter(row => row[rowId as any] !== undefined), rowId as any);
};

/** Names and origins come from the data as it is now, not from when the widget was made. */
const withFacts = (widget: WidgetState, facts: ReturnType<typeof getFieldFacts>): WidgetState => (facts ? {
    ...widget,
    shelves: _.mapValues(widget.shelves, shelf => shelf?.map(pill => {
        const { label = pill.simpleName, rowId, isRepeated } = facts.get(pill.name) ?? {};
        return { ...pill, simpleName: label, rowId, isRepeated };
    })) as WidgetState['shelves'],
} : widget);

/** What the periods of a widget are worked out from, before the dates are replaced by their period. */
interface Origin {
    rows: Row[];
    pageFilters: Pill[];
}

/** Periods the data only partly covers, when a calculation compares periods. */
const findPartialFor = (pills: Pill[], axis: Pill | undefined, grain: DateGrain, rows: Row[]) =>
    (axis && pills.some(pill => pill.calculation && CALCULATIONS[pill.calculation].needsDates) ? findPartial(rows.map(row => toGroupValue(row[axis.name])), grain) : new Set<string>());

/** The two ends of a slope: the first and the last complete period. */
const findEnds = (dates: any[], grain: DateGrain) => {
    const all = _.sortBy(_.uniq(dates.map(date => toPeriod(date, grain))).filter(period => grainOf(period) === grain));
    const partial = findPartial(dates, grain);
    const complete = all.filter(period => !partial.has(period));
    return { all, partial, complete };
};

/** Years when there are two of them, so that a slope does not compare a January with a December. */
const suggestSlopeGrain = (dates: any[]): DateGrain => {
    const known = _.uniq(dates);
    return (['year', 'quarter', 'month', 'week'] as const).find(grain => findEnds(known, grain).complete.length > 1) ?? suggestGrain(known);
};

const HAS_TIME_AXIS = [ChartType.BAR, ChartType.LINE, ChartType.AREA, ChartType.DUAL_AXIS];

/** The date fields of a widget and the period each one is grouped by. */
const findGrains = (rows: Row[], { shelves }: WidgetState, chartType: ChartType): Map<string, DateGrain> => {
    const grains = new Map<string, DateGrain>();
    if (chartType === ChartType.SCATTER || chartType === ChartType.BUBBLE) return grains;
    for (const pill of [...(shelves.rows || []), ...(shelves.columns || [])]) {
        if (pill.type !== FieldType.DATETIME) continue;
        if (chartType === ChartType.CALENDAR) {
            grains.set(pill.name, 'day');
            continue;
        }
        const chosen = pill.dateGrain ?? 'exact';
        const suggest = chartType === ChartType.SLOPE ? suggestSlopeGrain : suggestGrain;
        const grain = chosen === 'exact' && chartType !== ChartType.TABLE ? suggest(rows.map(row => toGroupValue(row[pill.name]))) : chosen;
        if (grain !== 'exact') grains.set(pill.name, grain);
    }
    return grains;
};

/** Where a date stays readable after its period took its place. */
const ungrouped = (name: string) => `${name}\u001fexact`;
const readUngrouped = (widget: WidgetState, grains: Map<string, DateGrain>): WidgetState => (grains.size === 0 ? widget : {
    ...widget,
    shelves: _.mapValues(widget.shelves, shelf => shelf?.map(pill => (grains.has(pill.name) ? { ...pill, readFrom: ungrouped(pill.name) } : pill))) as WidgetState['shelves'],
});

/** Replaces dates by their period. Only the fields the widget reads are copied. */
const groupDates = (rows: Row[], { shelves }: WidgetState, grains: Map<string, DateGrain>): Row[] => {
    if (grains.size === 0) return rows;
    const names = _.uniq(Object.values(shelves).flatMap(shelf => (Array.isArray(shelf) ? shelf.flatMap(({ name, rowId }: CountedPill) => (rowId ? [name, rowId] : [name])) : []))) as string[];
    return rows.map(row => {
        const copy: Row = {};
        for (const name of names) copy[name] = row[name];
        grains.forEach((grain, name) => {
            copy[ungrouped(name)] = row[name];
            copy[name] = toPeriod(toGroupValue(row[name]), grain);
        });
        return copy;
    });
};

/** One ring or one funnel has room for a single field. */
const HAS_ONE_FIELD = [ChartType.PIE, ChartType.FUNNEL, ChartType.BOXPLOT, ChartType.RIDGELINE, ChartType.WAFFLE];

/** Ticking fields fills Rows first and then Columns. These charts take the fields in that order. */
const fieldsInOrder = ({ shelves }: WidgetState): Pill[] => [...(shelves.rows || []), ...(shelves.columns || [])];

const AGGREGATION_WORDS: Partial<Record<AggregationType, string>> = { [AggregationType.SUM]: '', [AggregationType.COUNT]: 'Number of ', [AggregationType.COUNT_UNIQUE]: 'Unique ', [AggregationType.AVERAGE]: 'Average ', [AggregationType.MEDIAN]: 'Median ' };

export const generateTitle = ({ chartType, displayMode, shelves }: WidgetState): string => {
    const nameOf = (pill: Pill) => (pill.calculation && canCalculate({ displayMode, chartType }) ? CALCULATIONS[pill.calculation].label(pill.simpleName) : `${AGGREGATION_WORDS[pill.aggregation] ?? `${_.capitalize(pill.aggregation)} of `}${pill.simpleName}`);
    const values = [...(shelves.values || []), ...(shelves.values2 || [])].map(nameOf).join(' and ');
    const all = [...(shelves.rows || []), ...(shelves.columns || [])];
    const dimensions = chartType === ChartType.CALENDAR ? all.filter(pill => pill.type === FieldType.DATETIME).slice(0, 1) : HAS_ONE_FIELD.includes(chartType) ? all.slice(0, 1) : all;
    if (chartType === ChartType.SCATTER || chartType === ChartType.BUBBLE) return dimensions.map(p => p.simpleName).join(' against ') || chartType;
    return [values, dimensions.map(p => p.simpleName).join(' and ')].filter(Boolean).join(' by ') || chartType;
};

/** Tells apart values that would look the same once joined, such as 1 and "1". */
const tupleKey = (values: any[]) => (values.length === 1 ? values[0] : JSON.stringify(values));

interface PivotColumns {
    /** Distinct column value combinations, one array per column of the pivot. */
    tuples: any[][];
    indexOf: (row: Row) => number;
}

const findPivotColumns = (rows: Row[], pills: Pill[], sorted: boolean): PivotColumns => {
    const read = (row: Row) => pills.map(p => toGroupValue(row[p.name]));
    const found = new Map<any, any[]>();
    for (const row of rows) {
        const tuple = read(row);
        const key = tupleKey(tuple);
        if (!found.has(key)) found.set(key, tuple);
    }
    let entries = Array.from(found.entries());
    if (sorted) entries = _.orderBy(entries, pills.map((_pill, i) => ([, tuple]: [any, any[]]) => tuple[i]));
    const positions = new Map(entries.map(([key], i) => [key, i]));
    return { tuples: entries.map(([, tuple]) => tuple), indexOf: row => positions.get(tupleKey(read(row)))! };
};

/** One pass over a group fills every pivot cell and the row total. */
const accumulateCells = (rows: Row[], valuePills: Pill[], columns: PivotColumns | null) => {
    const totals = valuePills.map(createAccumulator);
    const cells: Accumulator[][] | null = columns && columns.tuples.map(() => []);
    for (const row of rows) {
        const cell = cells && cells[columns!.indexOf(row)];
        for (let v = 0; v < valuePills.length; v++) {
            accumulateField(totals[v], row, valuePills[v]);
            if (cell) accumulateField((cell[v] ??= createAccumulator()), row, valuePills[v]);
        }
    }
    return { totals, cells };
};

const processTable = (rows: Row[], widget: WidgetState, grains: Map<string, DateGrain>, origin: Origin): ProcessedData => {
    const rowPills = widget.shelves.rows || [];
    const colPills = widget.shelves.columns || [];
    const isVertical = widget.tableSettings?.pivotMeasureLayout === 'vertical' && colPills.length > 0;
    const valuePills = [...(widget.shelves.values || []), ...(isVertical ? widget.shelves.values2 || [] : [])];
    const subtotals = widget.subtotalSettings || { rows: false, columns: false };

    if (rowPills.length === 0 && valuePills.length === 0) return nodata('Add at least one field to Rows or Values.');

    const axis = rowPills[rowPills.length - 1];
    const problem = findCalculationProblem(valuePills, axis);
    if (problem) return nodata(problem);
    const calculated = valuePills.filter(pill => pill.calculation);
    const partial = findPartialFor(calculated, axis, grains.get(axis?.name) ?? 'day', origin.rows);

    const columns = colPills.length > 0 ? findPivotColumns(rows, colPills, !isVertical) : null;
    const isPivot = columns !== null && valuePills.length > 0;
    const showColumnTotals = isPivot && subtotals.columns !== false;
    const separator = isVertical ? ' - ' : '|';
    const totalKey = isVertical ? 'row_total' : 'grand_total';
    const columnLabels = columns?.tuples.map(tuple => tuple.map((value, i) => (grains.has(colPills[i].name) ? formatPeriod(value) : value)).join(' - ')) ?? [];
    const columnKeys = columns?.tuples.map(tuple => tuple.join(separator)) ?? [];
    const cellKey = (pill: Pill, column: string) => `${keyOf(pill)}|${column}`;

    // --- Headers ---
    const top: HeaderCell[] = rowPills.map(p => ({ label: p.simpleName, key: p.name, rowSpan: isPivot || isVertical ? 2 : 1, colSpan: 1 }));
    const bottom: HeaderCell[] = [];
    const leaf = (label: string, key: string, rowSpan = 1): HeaderCell => ({ label, key, rowSpan, colSpan: 1 });
    if (!isPivot) {
        top.push(...valuePills.map(p => leaf(p.simpleName, keyOf(p))));
    } else if (isVertical || valuePills.length === 1) {
        valuePills.forEach(p => {
            top.push({ label: p.simpleName, key: `group-${keyOf(p)}`, rowSpan: 1, colSpan: columnKeys.length + (isVertical && showColumnTotals ? 1 : 0), isMeasureGroup: true });
            columnKeys.forEach((key, i) => bottom.push(leaf(columnLabels[i], cellKey(p, key))));
            if (isVertical && showColumnTotals) bottom.push(leaf('Total', cellKey(p, totalKey)));
        });
        if (!isVertical && showColumnTotals) top.push(leaf('Grand total', cellKey(valuePills[0], totalKey), 2));
    } else {
        columnKeys.forEach((key, i) => {
            top.push({ label: columnLabels[i], key: `group-${columnLabels[i]}`, colSpan: valuePills.length, rowSpan: 1, isMeasureGroup: true });
            valuePills.forEach(p => bottom.push(leaf(p.simpleName, cellKey(p, key))));
        });
        if (showColumnTotals) {
            top.push({ label: 'Grand total', key: 'grand_total_header', rowSpan: 1, colSpan: valuePills.length, isMeasureGroup: true });
            valuePills.forEach(p => bottom.push(leaf(p.simpleName, cellKey(p, totalKey))));
        }
    }
    const headerRows = isPivot || isVertical ? [top, bottom] : [top];

    const valueColumns = !columns
        ? valuePills.map(keyOf)
        : isVertical
            ? valuePills.flatMap(p => [...columnKeys.map(key => cellKey(p, key)), ...(showColumnTotals ? [cellKey(p, totalKey)] : [])])
            : [
                ...columnKeys.flatMap(key => valuePills.map(p => cellKey(p, key))),
                ...(showColumnTotals ? valuePills.map(p => cellKey(p, totalKey)) : []),
            ];
    const columnOrder = [...rowPills.map(p => p.name), ...valueColumns];

    // --- Body ---
    const overall = accumulateCells(rows, valuePills, columns);
    const grandTotals = overall.totals.map(acc => acc.sum);
    const fillValues = (values: Row, { totals, cells }: ReturnType<typeof accumulateCells>) => {
        valuePills.forEach((p, v) => {
            const resolve = (acc: Accumulator | undefined) => resolveAggregate(acc, p.aggregation, grandTotals[v]);
            if (!cells) {
                values[keyOf(p)] = resolve(totals[v]);
                return;
            }
            columnKeys.forEach((key, c) => { values[cellKey(p, key)] = resolve(cells[c][v]); });
            if (showColumnTotals) values[cellKey(p, totalKey)] = resolve(totals[v]);
        });
    };

    const sort = widget.sort?.[0];
    const output: TableRow[] = [];

    const calculatedColumns = calculated.flatMap(pill => (columns
        ? [...columnKeys, ...(showColumnTotals ? [totalKey] : [])].map(column => cellKey(pill, column)) : [keyOf(pill)]).map(key => ({ key, calculation: pill.calculation! })));
    /** A running total of names follows the order of the rows, so it can only start once they are sorted. */
    const calculateRows = (entries: { key: any; values: Row }[], isSorted: boolean) => {
        for (const { key, calculation } of calculatedColumns) {
            if ((calculation === 'runningTotal') !== isSorted) continue;
            calculate(calculation, entries.map(entry => entry.key), entries.map(entry => entry.values[key]), { partial }).forEach((value, i) => { entries[i].values[key] = value; });
        }
    };
    /** What a calculation adds up to over several rows has no meaning. */
    const withoutCalculated = (values: Row) => { for (const { key } of calculatedColumns) values[key] = null; };

    const addGroup = (groupRowsAtLevel: Row[], level: number, parents: any[]) => {
        const isLeaf = level === rowPills.length - 1;
        const groups = groupRows(groupRowsAtLevel, row => row[rowPills[level].name]);
        let entries = _.sortBy(Array.from(groups.keys())).map(key => {
            const members = groups.get(key)!;
            const values: Row = {};
            const path = [...parents, key];
            if (isLeaf) rowPills.forEach((p, i) => { values[p.name] = String(path[i]); });
            else rowPills.forEach((p, i) => { values[p.name] = i === level ? key : null; });
            if (isLeaf || subtotals.rows || sort) fillValues(values, accumulateCells(members, valuePills, columns));
            return { key, members, path, values };
        });

        if (isLeaf) calculateRows(entries, false);

        if (sort && valueColumns.includes(sort.fieldName)) {
            entries = _.orderBy(entries, [entry => entry.values[sort.fieldName] ?? -Infinity], [sort.order]);
        } else if (sort?.order === 'desc' && sort.fieldName === rowPills[level].name) {
            entries.reverse();
        }

        if (isLeaf) calculateRows(entries, true);

        for (const { members, path, values } of entries) {
            const pathKey = path.join(PATH_SEPARATOR);
            if (isLeaf) {
                output.push({ type: 'data', values, level, path: pathKey });
                continue;
            }
            withoutCalculated(values);
            if (subtotals.rows) output.push({ type: 'subtotal', values, level, path: pathKey, isExpandable: true });
            addGroup(members, level + 1, path);
        }
    };

    if (rowPills.length > 0) {
        addGroup(rows, 0, []);
    } else {
        const values: Row = {};
        fillValues(values, overall);
        output.push({ type: 'data', values, level: 0, path: 'all' });
    }

    if (subtotals.grandTotal !== false) {
        const values: Row = {};
        if (rowPills.length > 0) rowPills.forEach((p, i) => { values[p.name] = i === 0 ? 'Grand total' : null; });
        fillValues(values, overall);
        withoutCalculated(values);
        output.push({ type: 'grandtotal', values });
    }

    return { type: 'table', headerRows, rows: output, columnOrder, ...(partial.size > 0 && { notes: describePartial(partial, 'compared') }) };
};

const processSankey = (rows: Row[], pills: Pill[], valuePill: Pill): ProcessedData => {
    const isBlank = (value: any) => value === null || value === undefined || value === '';
    const names = new Set<string>();
    const links = new Map<string, Map<string, number>>();
    for (const pill of pills) {
        for (const row of rows) if (!isBlank(row[pill.name])) names.add(String(toGroupValue(row[pill.name])));
    }
    for (let i = 0; i < pills.length - 1; i++) {
        const groups = groupRows(rows.filter(row => !isBlank(row[pills[i].name]) && !isBlank(row[pills[i + 1].name])), row => row[pills[i].name]);
        groups.forEach((members, source) => {
            groupRows(members, row => row[pills[i + 1].name]).forEach((group, target) => {
                const value = resolveAggregate(accumulateRows(group, valuePill), valuePill.aggregation);
                if (value === null) return;
                const targets = links.get(String(source)) ?? new Map<string, number>();
                targets.set(String(target), (targets.get(String(target)) ?? 0) + value);
                links.set(String(source), targets);
            });
        });
    }
    return {
        type: 'sankey',
        nodes: Array.from(names, name => ({ name })),
        links: Array.from(links, ([source, targets]) => Array.from(targets, ([target, value]) => ({ source, target, value }))).flat(),
    };
};

const processScatter = (rows: Row[], widget: WidgetState, chartType: ChartType): ProcessedData => {
    const isBubble = chartType === ChartType.BUBBLE;
    const xPill = widget.shelves.columns?.[0];
    const yPill = widget.shelves.rows?.[0];
    const sizePill = widget.shelves.values?.[0] ?? widget.shelves.bubbleSize?.[0];
    const catPill = widget.shelves.category?.[0];
    if (!xPill || !yPill || (isBubble && !sizePill)) {
        return nodata(isBubble ? 'A bubble chart needs a number field on X, one on Y and one on Values for the size.' : 'A scatter plot needs a number field on X and one on Y.');
    }

    const usable = onlyOnce(rows, [xPill, yPill, ...(isBubble ? [sizePill!] : []), ...(catPill ? [catPill] : [])]).filter(row => row[xPill.name] != null && row[yPill.name] != null);
    // Every n-th row keeps the overall shape and always picks the same points
    const step = Math.max(1, usable.length / MAX_SCATTER_POINTS);
    const points = step === 1 ? usable : Array.from({ length: MAX_SCATTER_POINTS }, (_unused, i) => usable[Math.floor(i * step)]);

    const labels = catPill ? _.uniq(rows.map(row => toGroupValue(row[catPill.name]))) : ['All'];
    const byLabel = new Map<any, any[]>(labels.map(label => [label, []]));
    for (const row of points) {
        const category = catPill ? toGroupValue(row[catPill.name]) : 'All';
        byLabel.get(category)!.push({ x: row[xPill.name], y: row[yPill.name], r: isBubble ? row[sizePill!.name] : 5, category });
    }
    return {
        type: 'chart',
        labels,
        datasets: labels.map(label => ({ label: String(label), data: byLabel.get(label)! })),
        chartType,
        ...(points.length < usable.length && { sampledFrom: usable.length }),
    };
};

const toQuarters = (sorted: ArrayLike<number>) => ({ min: sorted[0], q1: quantile(sorted, 0.25), median: quantile(sorted, 0.5), q3: quantile(sorted, 0.75), max: sorted[sorted.length - 1] });

const processBoxPlot = (rows: Row[], widget: WidgetState, chartType: ChartType): ProcessedData => {
    const catPill = fieldsInOrder(widget)[0];
    const valuePill = widget.shelves.values?.[0];
    if (!valuePill) return nodata('A box plot needs a number field on Values.');
    const groups = catPill ? groupRows(rows, row => row[catPill.name]) : new Map<any, Row[]>([[valuePill.simpleName, rows]]);
    const labels = _.sortBy(Array.from(groups.keys()));
    const data = labels.map(label => {
        const sorted = onlyOnce(groups.get(label)!, [valuePill]).map(row => row[valuePill.name]).filter(v => typeof v === 'number' && isFinite(v)).sort((a, b) => a - b);
        if (sorted.length === 0) return null;
        return toQuarters(sorted);
    });
    return { type: 'chart', labels, datasets: [{ label: valuePill.simpleName, data, valuePillName: valuePill.name }], chartType };
};

/** The fields that are left after the opened levels. The last one stays when all are open. */
const undrilledFields = (widget: WidgetState): Pill[] => {
    const all = fieldsInOrder(widget);
    const left = all.filter(pill => !widget.drillPath?.some(level => level.fieldName === pill.name));
    return left.length > 0 ? left : all.slice(-1);
};

const MAX_SLOPES = 12;
const MAX_RIDGES = 15;
const MAX_CALENDARS = 3;
/** More colours than this are hard to tell apart */
const MAX_WAFFLE_GROUPS = 7;

const processSlope = (rows: Row[], widget: WidgetState, grains: Map<string, DateGrain>, origin: Origin): ProcessedData => {
    const pills = undrilledFields(widget);
    const date = pills.find(pill => grains.has(pill.name));
    const category = pills.find(pill => pill.type !== FieldType.DATETIME);
    const valuePill = widget.shelves.values?.[0];
    if (!date || !category || !valuePill) return nodata('A slope chart needs a date field, a field with groups and a number field on Values.');
    const { all, partial, complete } = findEnds(origin.rows.map(row => toGroupValue(row[date.name])), grains.get(date.name)!);
    const usable = complete.length > 1 ? complete : all;
    if (usable.length < 2) return nodata('There is only one period in this data, so there is nothing to compare it with.');
    const ends = [usable[0], usable[usable.length - 1]];

    const totals = ends.map(createAccumulator);
    const groups = new Map<any, Accumulator[]>();
    for (const row of rows) {
        const end = ends.indexOf(row[date.name]);
        const key = toGroupValue(row[category.name]);
        if (end < 0 || key === undefined || key === null) continue;
        let accs = groups.get(key);
        if (!accs) groups.set(key, (accs = ends.map(createAccumulator)));
        accumulateField(accs[end], row, valuePill);
        accumulateField(totals[end], row, valuePill);
    }
    // A group without rows in a period sold nothing. Its average is unknown.
    const isEmptyZero = isZeroWhenEmpty(valuePill.aggregation);
    const found = Array.from(groups, ([label, accs]) => ({ label, values: accs.map((acc, i) => (acc.rows === 0 && isEmptyZero ? 0 : resolveAggregate(acc, valuePill.aggregation, totals[i].sum))) }))
        .filter(({ values }) => values.some(value => value !== null));
    const shown = _.orderBy(found, ({ values }) => Math.max(...values.map(value => Math.abs(value ?? 0))), 'desc').slice(0, MAX_SLOPES);
    const cut = ends.filter(period => partial.has(period));
    return {
        type: 'chart', chartType: ChartType.SLOPE, axisField: category.name,
        labels: shown.map(({ label }) => label),
        datasets: ends.map((period, i) => ({ label: formatPeriod(period), data: shown.map(({ values }) => values[i]), valuePillName: valuePill.name })),
        periods: { field: date.name, from: ends[0], to: ends[1] },
        notes: [
            ...(found.length > shown.length ? [`The ${shown.length} largest of ${found.length.toLocaleString()} groups.`] : []),
            ...(cut.length > 0 ? [`${cut.map(formatPeriod).join(' and ')} ${cut.length > 1 ? 'are' : 'is'} not complete, so part of the change is only missing days.`] : []),
        ],
    };
};

const processCalendar = (rows: Row[], widget: WidgetState, grains: Map<string, DateGrain>): ProcessedData => {
    const date = fieldsInOrder(widget).find(pill => grains.has(pill.name));
    const valuePill = widget.shelves.values?.[0];
    if (!date || !valuePill) return nodata('A calendar needs a date field and a number field on Values.');
    const groups = groupRows(rows.filter(row => grainOf(row[date.name]) === 'day'), row => row[date.name]);
    if (groups.size === 0) return nodata('There are no dates in this field.');
    const days: string[] = _.sortBy(Array.from(groups.keys()));
    const total = accumulateRows(rows, valuePill).sum;
    // Counted from the last year back. A date typed wrong would otherwise ask for a thousand calendars.
    const lastYear = Number(days[days.length - 1].slice(0, 4));
    const shown = days.filter(day => Number(day.slice(0, 4)) > lastYear - MAX_CALENDARS);
    return {
        type: 'chart', chartType: ChartType.CALENDAR, axisField: date.name, hasDates: true, labels: shown,
        datasets: [{ label: valuePill.simpleName, data: shown.map(day => resolveAggregate(accumulateRows(groups.get(day)!, valuePill), valuePill.aggregation, total)), valuePillName: valuePill.name }],
        notes: shown.length < days.length ? [`The last ${MAX_CALENDARS} years. The data starts in ${days[0].slice(0, 4)}.`] : [],
    };
};

const processRidgeline = (rows: Row[], widget: WidgetState, grains: Map<string, DateGrain>): ProcessedData => {
    const category = undrilledFields(widget)[0];
    const valuePill = widget.shelves.values?.[0];
    if (!valuePill) return nodata('A ridgeline needs a number field on Values.');
    const groups = category ? groupRows(rows, row => row[category.name]) : new Map<any, Row[]>([[valuePill.simpleName, rows]]);
    const found = Array.from(groups, ([label, members]) => ({ label, values: Float64Array.from(onlyOnce(members, [valuePill]).map(row => row[valuePill.name]).filter(value => typeof value === 'number' && isFinite(value))).sort() }))
        .filter(({ values }) => values.length > 0);
    if (found.length === 0) return nodata('There are no numbers in this field.');
    const shown = _.sortBy(_.orderBy(found, ({ values }) => values.length, 'desc').slice(0, MAX_RIDGES), 'label');

    const all = new Float64Array(_.sumBy(shown, ({ values }) => values.length));
    shown.reduce((at, { values }) => { all.set(values, at); return at + values.length; }, 0);
    all.sort();
    let range: [number, number] = [all[0], all[all.length - 1]];
    const usual: [number, number] = [quantile(all, 0.01), quantile(all, 0.99)];
    // One huge value would press all hills against the edge
    const isCut = usual[1] > usual[0] && range[1] - range[0] > 3 * (usual[1] - usual[0]);
    if (isCut) range = usual;
    if (range[0] === range[1]) range = [range[0] - 1, range[1] + 1];
    return {
        type: 'chart', chartType: ChartType.RIDGELINE, axisField: category?.name, hasDates: Boolean(category && grains.has(category.name)), range,
        labels: shown.map(({ label }) => label),
        datasets: [{ label: valuePill.simpleName, valuePillName: valuePill.name, data: shown.map(({ values }) => ({ ...toQuarters(values), count: values.length, shape: toRidge(values, ...range) })) }],
        notes: [
            ...(found.length > shown.length ? [`The ${shown.length} groups with the most rows, of ${found.length.toLocaleString()}.`] : []),
            ...(isCut ? ['The lowest and highest 1% are far away and not drawn.'] : []),
        ],
    };
};

const processWaffle = (rows: Row[], widget: WidgetState, grains: Map<string, DateGrain>): ProcessedData => {
    const category = undrilledFields(widget)[0];
    const valuePill = widget.shelves.values?.[0];
    if (!category || !valuePill) return nodata('A waffle needs a field with groups and a number field on Values.');
    if (!canRun(valuePill.aggregation)) return nodata('A waffle shows the parts of a whole, and averages, unique values and the like have none. Use the total or the number of rows.');
    const total = accumulateRows(rows, valuePill).sum;
    const found = _.orderBy(Array.from(groupRows(rows, row => row[category.name]), ([label, members]) => ({ label, value: resolveAggregate(accumulateRows(members, valuePill), valuePill.aggregation, total) ?? 0 })), 'value', 'desc');
    if (found.some(({ value }) => value < 0)) return nodata('A waffle cannot show groups below 0. Use a bar chart.');
    if (!found.some(({ value }) => value > 0)) return nodata('All groups are 0, so there are no parts to show.');
    const hasRest = found.length > MAX_WAFFLE_GROUPS;
    const shown = hasRest ? found.slice(0, MAX_WAFFLE_GROUPS - 1) : found;
    const rest = found.slice(shown.length);
    return {
        type: 'chart', chartType: ChartType.WAFFLE, axisField: category.name, hasDates: grains.has(category.name),
        labels: [...shown.map(({ label }) => label), ...(hasRest ? [`${rest.length.toLocaleString()} others`] : [])],
        datasets: [{ label: valuePill.simpleName, data: [...shown.map(({ value }) => value), ...(hasRest ? [_.sumBy(rest, 'value')] : [])], valuePillName: valuePill.name }],
        ...(hasRest && { restIndex: shown.length }),
    };
};

const processTreemap = (rows: Row[], widget: WidgetState): ProcessedData => {
    const pills = fieldsInOrder(widget);
    const valuePill = widget.shelves.values?.[0];
    if (pills.length === 0 || !valuePill) return nodata('A treemap needs at least one category field and a number field on Values.');
    const total = accumulateRows(rows, valuePill).sum;
    const nest = (members: Row[], level: number): any[] =>
        Array.from(groupRows(members, row => row[pills[level].name]), ([name, group]) => {
            const children = level + 1 < pills.length ? nest(group, level + 1) : [];
            return {
                name: String(name),
                value: resolveAggregate(accumulateRows(group, valuePill), valuePill.aggregation, total) || 0,
                ...(children.length > 0 && { children }),
            };
        });
    const tiles = nest(rows, 0);
    return {
        type: 'chart',
        // With one field a tile is one group, so a click on it can filter
        ...(pills.length === 1 ? { labels: [...groupRows(rows, row => row[pills[0].name]).keys()], axisField: pills[0].name } : { labels: [] }),
        datasets: [{ label: valuePill.simpleName, data: pills.length === 1 ? tiles.map((tile, index) => ({ ...tile, index })) : tiles, valuePillName: valuePill.name }],
        chartType: ChartType.TREEMAP,
    };
};

/** Bar, line, area, pie and the other charts that plot measures against dimensions. */
const processSeries = (rows: Row[], widget: WidgetState, chartType: ChartType, valuePills: Pill[], grains: Map<string, DateGrain>, origin: Origin): ProcessedData => {
    const depth = widget.drillPath?.length ?? 0;
    const allPills = [...(widget.shelves.rows || []), ...(widget.shelves.columns || [])];
    // Each drill step has already filtered by one dimension, so plot the next one
    const undrilled = allPills.filter(pill => !widget.drillPath?.some(level => level.fieldName === pill.name));
    let rowPills = depth > 0 ? (undrilled.length > 0 ? undrilled : allPills.slice(-1)) : widget.shelves.rows || [];
    let colPills = depth > 0 ? [] : widget.shelves.columns || [];
    // Splitting by a second field would draw only its first value, and call that the total
    if (HAS_ONE_FIELD.includes(chartType) && rowPills.length > 0) colPills = [];
    // Time belongs on the axis. As a series, every month would need a colour of its own.
    if (HAS_TIME_AXIS.includes(chartType) && colPills.length === 1 && grains.has(colPills[0].name) && rowPills.length > 0 && !rowPills.some(pill => grains.has(pill.name))) {
        [rowPills, colPills] = [colPills, rowPills];
    }
    const { totals } = accumulateCells(rows, valuePills, null);
    const resolve = (acc: Accumulator | undefined, v: number) => resolveAggregate(acc, valuePills[v].aggregation, totals[v].sum);

    /** A chart axis shows every period. Nothing happened in an empty one, so a sum or count of it is 0 and an average is unknown. */
    const axisPills = rowPills.length > 0 ? rowPills : colPills;
    const grain = rowPills.length <= 1 || colPills.length === 0 ? grains.get(axisPills[0]?.name) : undefined;
    const hasDates = grain !== undefined;
    // Several fields on the axis are one name together, such as "East | Lamp"
    const axis: Pill | undefined = grain || rowPills.length <= 1 ? axisPills[0] : { ...axisPills[0], type: FieldType.DIMENSION };
    const problem = findCalculationProblem(valuePills, axis);
    if (problem) return nodata(problem);
    const partial = findPartialFor(valuePills, axis, grain ?? 'day', origin.rows);
    const line = findGoalLine(widget.goal, valuePills[0], { grain, pageFilters: origin.pageFilters, isDrilled: depth > 0 });
    const extras = { hasDates, ...(line.goal !== undefined && { goal: line.goal }), notes: [...describePartial(partial, 'compared'), ...(line.note ? [line.note] : [])] };
    const calculateLine = (labels: any[], v: number, values: (number | null)[], isKnown: (label: any) => boolean) => {
        const { calculation } = valuePills[v];
        return calculation ? calculate(calculation, labels, values, { isKnown, partial }) : values;
    };
    const withGaps = (labels: any[]) => (grain && HAS_TIME_AXIS.includes(chartType) ? fillPeriods(labels, grain) : labels);
    const resolveCell = (acc: Accumulator | undefined, v: number) => (!acc && hasDates && isZeroWhenEmpty(valuePills[v].aggregation) ? 0 : resolve(acc, v));

    if (rowPills.length === 0 && colPills.length === 0) {
        const data = valuePills.map((_pill, v) => resolve(totals[v], v));
        return { type: 'chart', labels: valuePills.map(p => p.simpleName), datasets: [{ label: 'Total', data, valuePillName: keyOf(valuePills[0]) }], chartType };
    }

    if (rowPills.length > 0 && colPills.length > 0) {
        const joinValues = (pills: Pill[]) => (row: Row) => pills.map(p => toGroupValue(row[p.name])).join(' | ');
        const [rowKey, colKey] = [joinValues(rowPills), joinValues(colPills)];
        const cells = new Map<string, Map<string, Accumulator[]>>();
        const colKeys = new Set<string>();
        for (const row of rows) {
            const r = rowKey(row);
            const c = colKey(row);
            colKeys.add(c);
            let line = cells.get(r);
            if (!line) cells.set(r, (line = new Map()));
            let accs = line.get(c);
            if (!accs) line.set(c, (accs = valuePills.map(createAccumulator)));
            for (let v = 0; v < valuePills.length; v++) accumulateField(accs[v], row, valuePills[v]);
        }
        const labels = withGaps(_.sortBy(Array.from(cells.keys())));
        const showColumn = (key: string) => (colPills.length === 1 && grains.has(colPills[0].name) ? formatPeriod(key) : key.replace(/ \| /g, ' - '));
        const datasets = valuePills.flatMap((pill, v) => _.sortBy(Array.from(colKeys)).map(col => {
            const colLabel = showColumn(col);
            return {
                label: valuePills.length > 1 ? `${pill.simpleName} - ${colLabel}` : colLabel,
                data: calculateLine(labels, v, labels.map(label => resolveCell(cells.get(label)?.get(col)?.[v], v)), label => cells.has(label)),
                valuePillName: keyOf(pill),
            };
        }));
        return { type: 'chart', labels, datasets, chartType, ...extras, axisField: axisPills[0].name };
    }

    const dimension = (rowPills.length > 0 ? rowPills : colPills)[0];
    const groups = new Map<any, Accumulator[]>();
    for (const row of rows) {
        const key = toGroupValue(row[dimension.name]);
        if (key === undefined || key === null) continue;
        let accs = groups.get(key);
        if (!accs) groups.set(key, (accs = valuePills.map(createAccumulator)));
        for (let v = 0; v < valuePills.length; v++) accumulateField(accs[v], row, valuePills[v]);
    }
    let labels = withGaps(_.sortBy(Array.from(groups.keys())));
    const sort = widget.sort?.[0];
    if (sort) {
        const v = valuePills.findIndex(p => keyOf(p) === sort.fieldName || p.simpleName === sort.fieldName);
        if (v >= 0) labels = _.orderBy(labels, [label => resolveCell(groups.get(label)?.[v], v)], [sort.order]);
        else if (sort.fieldName === dimension.name && sort.order === 'desc') labels.reverse();
    }
    const datasets = valuePills.map((pill, v) => ({
        label: pill.simpleName,
        data: calculateLine(labels, v, labels.map(label => resolveCell(groups.get(label)?.[v], v)), label => groups.has(label)),
        valuePillName: keyOf(pill),
    }));
    return { type: 'chart', labels, datasets, chartType, ...extras, axisField: axisPills[0].name };
};

/** The rows a widget counts: its own filters, the opened level and every page filter that fits its data. */
export const selectRows = (data: Row[], savedWidget: WidgetState, globalFilters: Pill[], crossFilter: CrossFilterState, controlFilters?: ControlFilterState) => {
    const facts = getFieldFacts(data);
    const widget = nameValues(withFacts(savedWidget, facts));
    // Page-wide filters may come from another dataset. Those do not apply here.
    const pageFilters = data.length === 0 ? [] : [
        ...globalFilters,
        // A chart that filters the page keeps all of its own groups, so the next one is a click away
        ...(crossFilter && crossFilter.sourceWidgetId !== widget.id ? [crossFilter.filter] : []),
        ...(controlFilters ? Object.entries(controlFilters).filter(([id]) => id !== widget.id).map(([, pill]) => pill) : []),
    ].filter(pill => pill.name in data[0]);
    let rows: Row[] = applyFilters(data, [...pageFilters, ...(widget.shelves.filters || [])]);
    for (const level of widget.drillPath ?? []) rows = rows.filter(isInGroup(level.fieldName, level.value));
    return { rows, widget, facts, pageFilters };
};

export const processWidgetData = (
    data: any[],
    savedWidget: WidgetState,
    globalFilters: Pill[],
    crossFilter: CrossFilterState,
    _parameters: Parameter[],
    controlFilters?: ControlFilterState,
    dateFields: string[] = []
): ProcessedData => {
    if (!savedWidget.shelves) return nodata('Widget is not configured properly.');
    if (data.length === 0) return nodata('No data available.');
    const { rows: filtered, widget: selected, facts, pageFilters } = selectRows(data, savedWidget, globalFilters, crossFilter, controlFilters);

    const chartType = selected.displayMode === 'table' ? ChartType.TABLE : selected.chartType;
    if (filtered.length === 0) return nodata('No data matches the current filters.');
    const origin: Origin = { rows: filtered, pageFilters };
    const grains = findGrains(filtered, selected, chartType);
    const widget = readUngrouped(selected, grains);
    const rows = groupDates(filtered, widget, grains);

    const values = widget.shelves.values || [];
    const first: CountedPill | undefined = values[0];
    switch (chartType) {
        case ChartType.TABLE: return processTable(rows, widget, grains, origin);
        case ChartType.TREEMAP: return processTreemap(rows, widget);
        case ChartType.SLOPE: return processSlope(rows, widget, grains, origin);
        case ChartType.CALENDAR: return processCalendar(rows, widget, grains);
        case ChartType.RIDGELINE: return processRidgeline(rows, widget, grains);
        case ChartType.WAFFLE: return processWaffle(rows, widget, grains);
        case ChartType.GAUGE: {
            if (!first) return nodata('Please add a measure to the Gauge chart.');
            const acc = accumulateRows(rows, first);
            const datasets = [{ label: first.simpleName, data: [resolveAggregate(acc, first.aggregation, acc.sum)], valuePillName: first.name }];
            return { type: 'chart', labels: [first.simpleName], datasets, chartType };
        }
        case ChartType.KPI: {
            if (!first) return nodata('Add a field to Values.');
            const acc = accumulateRows(rows, first);
            const value = resolveAggregate(acc, first.aggregation, acc.sum);
            const label = AGGREGATIONS[first.aggregation].label(first.simpleName);
            const chosen = widget.kpiSettings?.dateField;
            // A saved template can name a field that this data does not have
            // The months of the orders say nothing about the target of a manager
            const ownDates = first.isRepeated ? dateFields.filter(name => facts?.get(name)?.rowId === first.rowId) : dateFields;
            const dateField = chosen === 'none' ? undefined : [chosen, ...ownDates].find(name => name && name in filtered[0]);
            const trend = dateField ? findTrend(filtered, dateField, first) : null;
            const goal = compareWithGoal(widget.goal, first, value, filtered, { dateField, pageFilters });
            return { type: 'kpi', primaryValue: { value, label, formatted: formatValue(value, first.formatting, first.aggregation) }, ...(trend && { trend, dateField }), ...(goal && { goal }) };
        }
        case ChartType.SCATTER:
        case ChartType.BUBBLE:
            return processScatter(rows, widget, chartType);
        case ChartType.SANKEY: {
            const pills = fieldsInOrder(widget);
            if (pills.length < 2 || !first) return nodata('A Sankey chart needs at least two category fields and a number field on Values.');
            return processSankey(rows, pills, first);
        }
        case ChartType.HEATMAP: {
            const rowPill = widget.shelves.rows?.[0];
            const colPill = widget.shelves.columns?.[0];
            if (!rowPill || !colPill || !first) return nodata('A heatmap needs a field on Rows, one on Columns and a number field on Values.');
            const columns = findPivotColumns(rows, [colPill], true);
            const total = accumulateRows(rows, first).sum;
            const groups = groupRows(rows, row => row[rowPill.name] ?? 'null');
            const rowLabels = _.sortBy(Array.from(groups.keys()));
            const matrix = rowLabels.map(label => {
                const { cells } = accumulateCells(groups.get(label)!, [first], columns);
                return cells!.map(cell => (cell[0] ? resolveAggregate(cell[0], first.aggregation, total) : null));
            });
            return { type: 'heatmap', rowLabels, colLabels: columns.tuples.map(([value]) => value), data: matrix, valuePill: first };
        }
        default: {
            const valuePills = [...values, ...(widget.shelves.values2 || [])];
            if (valuePills.length === 0) return nodata('Add a number to Values, or click a category and count its unique values.');
            if (chartType === ChartType.BOXPLOT) return processBoxPlot(rows, widget, chartType);
            return processSeries(rows, widget, chartType, valuePills, grains, origin);
        }
    }
};
