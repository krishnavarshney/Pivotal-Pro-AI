import _ from 'lodash';
import { AggregationType, DateGrain, FieldType, WidgetState, Pill, TableRow, ProcessedData, Parameter, ChartType, CrossFilterState, HeaderCell, ControlFilterState } from '../types';
import { Accumulator, accumulateField, CountedPill, createAccumulator, resolveAggregate, toGroupValue } from './aggregation';
import { getFieldFacts } from './blending';
import { calculate, CALCULATIONS, canCalculate, describePartial, findCalculationProblem, keyOf, nameValues } from './calculations';
import { applyFilters, isInGroup } from './filtering';
import { formatValue } from './formatting';
import { fillPeriods, formatPeriod, suggestGrain, toPeriod } from './periods';
import { compareWithGoal, findGoalLine } from './goals';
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

const HAS_TIME_AXIS = [ChartType.BAR, ChartType.LINE, ChartType.AREA, ChartType.DUAL_AXIS];

/** The date fields of a widget and the period each one is grouped by. */
const findGrains = (rows: Row[], { shelves }: WidgetState, chartType: ChartType): Map<string, DateGrain> => {
    const grains = new Map<string, DateGrain>();
    if (chartType === ChartType.SCATTER || chartType === ChartType.BUBBLE) return grains;
    for (const pill of [...(shelves.rows || []), ...(shelves.columns || [])]) {
        if (pill.type !== FieldType.DATETIME) continue;
        const chosen = pill.dateGrain ?? 'exact';
        const grain = chosen === 'exact' && chartType !== ChartType.TABLE ? suggestGrain(rows.map(row => toGroupValue(row[pill.name]))) : chosen;
        if (grain !== 'exact') grains.set(pill.name, grain);
    }
    return grains;
};

/** Replaces dates by their period. Only the fields the widget reads are copied. */
const groupDates = (rows: Row[], { shelves }: WidgetState, grains: Map<string, DateGrain>): Row[] => {
    if (grains.size === 0) return rows;
    const names = _.uniq(Object.values(shelves).flatMap(shelf => (Array.isArray(shelf) ? shelf.flatMap(({ name, rowId }: CountedPill) => (rowId ? [name, rowId] : [name])) : []))) as string[];
    return rows.map(row => {
        const copy: Row = {};
        for (const name of names) copy[name] = row[name];
        grains.forEach((grain, name) => { copy[name] = toPeriod(toGroupValue(row[name]), grain); });
        return copy;
    });
};

/** One ring or one funnel has room for a single field. */
const HAS_ONE_FIELD = [ChartType.PIE, ChartType.FUNNEL, ChartType.BOXPLOT];

/** Ticking fields fills Rows first and then Columns. These charts take the fields in that order. */
const fieldsInOrder = ({ shelves }: WidgetState): Pill[] => [...(shelves.rows || []), ...(shelves.columns || [])];

const AGGREGATION_WORDS: Partial<Record<AggregationType, string>> = { [AggregationType.SUM]: '', [AggregationType.COUNT]: 'Number of ', [AggregationType.AVERAGE]: 'Average ' };

export const generateTitle = ({ chartType, displayMode, shelves }: WidgetState): string => {
    const nameOf = (pill: Pill) => (pill.calculation && canCalculate({ displayMode, chartType }) ? CALCULATIONS[pill.calculation].label(pill.simpleName) : `${AGGREGATION_WORDS[pill.aggregation] ?? `${_.capitalize(pill.aggregation)} of `}${pill.simpleName}`);
    const values = [...(shelves.values || []), ...(shelves.values2 || [])].map(nameOf).join(' and ');
    const all = [...(shelves.rows || []), ...(shelves.columns || [])];
    const dimensions = HAS_ONE_FIELD.includes(chartType) ? all.slice(0, 1) : all;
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

const processBoxPlot = (rows: Row[], widget: WidgetState, chartType: ChartType): ProcessedData => {
    const catPill = fieldsInOrder(widget)[0];
    const valuePill = widget.shelves.values?.[0];
    if (!valuePill) return nodata('A box plot needs a number field on Values.');
    const groups = catPill ? groupRows(rows, row => row[catPill.name]) : new Map<any, Row[]>([[valuePill.simpleName, rows]]);
    const labels = _.sortBy(Array.from(groups.keys()));
    const data = labels.map(label => {
        const sorted = onlyOnce(groups.get(label)!, [valuePill]).map(row => row[valuePill.name]).filter(v => typeof v === 'number' && isFinite(v)).sort((a, b) => a - b);
        if (sorted.length === 0) return null;
        // Between two values, as spreadsheets do: the median of 1, 2, 3 and 4 is 2.5
        const at = (fraction: number) => {
            const position = (sorted.length - 1) * fraction;
            const below = sorted[Math.floor(position)];
            return below + (sorted[Math.ceil(position)] - below) * (position % 1);
        };
        return { min: sorted[0], q1: at(0.25), median: at(0.5), q3: at(0.75), max: sorted[sorted.length - 1] };
    });
    return { type: 'chart', labels, datasets: [{ label: valuePill.simpleName, data, valuePillName: valuePill.name }], chartType };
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
    return {
        type: 'chart',
        labels: [],
        datasets: [{ label: valuePill.simpleName, data: nest(rows, 0), valuePillName: valuePill.name }],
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
    const EMPTY_IS_ZERO = [AggregationType.SUM, AggregationType.COUNT, AggregationType.PERCENT_OF_TOTAL];
    const resolveCell = (acc: Accumulator | undefined, v: number) => (!acc && hasDates && EMPTY_IS_ZERO.includes(valuePills[v].aggregation) ? 0 : resolve(acc, v));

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
    const { rows: filtered, widget, facts, pageFilters } = selectRows(data, savedWidget, globalFilters, crossFilter, controlFilters);

    const chartType = widget.displayMode === 'table' ? ChartType.TABLE : widget.chartType;
    if (filtered.length === 0) return nodata('No data matches the current filters.');
    const origin: Origin = { rows: filtered, pageFilters };
    const grains = findGrains(filtered, widget, chartType);
    const rows = groupDates(filtered, widget, grains);

    const values = widget.shelves.values || [];
    const first: CountedPill | undefined = values[0];
    switch (chartType) {
        case ChartType.TABLE: return processTable(rows, widget, grains, origin);
        case ChartType.TREEMAP: return processTreemap(rows, widget);
        case ChartType.GAUGE: {
            if (!first) return nodata('Please add a measure to the Gauge chart.');
            const acc = accumulateRows(rows, first);
            const datasets = [{ label: first.simpleName, data: [resolveAggregate(acc, first.aggregation, acc.sum)], valuePillName: first.name }];
            return { type: 'chart', labels: [first.simpleName], datasets, chartType };
        }
        case ChartType.KPI: {
            if (!first) return nodata('Please add a measure to the KPI.');
            const acc = accumulateRows(rows, first);
            const value = resolveAggregate(acc, first.aggregation, acc.sum);
            const label = `${first.aggregation}(${first.simpleName})`;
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
            if (valuePills.length === 0) return nodata('Add a number field to Values.');
            if (chartType === ChartType.BOXPLOT) return processBoxPlot(rows, widget, chartType);
            return processSeries(rows, widget, chartType, valuePills, grains, origin);
        }
    }
};
