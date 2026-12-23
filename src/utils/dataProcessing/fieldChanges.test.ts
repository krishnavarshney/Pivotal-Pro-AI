import { describe, expect, it } from 'vitest';
import { AggregationType, ChartType, DashboardPage, DataSource, FieldType, Pill, PredictiveModelResult, Relationship, Transformation, TransformationType, WidgetState } from '../types';
import { areLinked, buildDatasets, measureJoin } from './blending';
import { createRenamer, findBrokenWidgets, findRenames, invert, renameInModel, withoutStep } from './fieldChanges';
import { applyTransformsToData, applyTransformsToFields } from './transformations';

const { RENAME_FIELD, DELETE_FIELD, CREATE_CALCULATED_FIELD, MERGE_COLUMNS, DUPLICATE_FIELD, SPLIT_COLUMN } = TransformationType;
const step = (id: string, type: TransformationType, payload: any): Transformation => ({ id, type, payload });
const source = (name: string, data: any[]): DataSource => ({
    id: name, name, data, status: 'connected',
    fields: { dimensions: Object.keys(data[0]).map(key => ({ name: key, simpleName: key, type: FieldType.DIMENSION })), measures: [] },
});
const sales = source('sales.csv', [{ Region: 'East', City: 'Pune', Sales: 10 }, { Region: 'West', City: null, Sales: 5 }]);
const pill = (name: string): Pill => ({ id: name, name: `sales.csv.${name}`, simpleName: name, type: FieldType.MEASURE, aggregation: AggregationType.SUM });
const widget = (changes: Partial<WidgetState> = {}): WidgetState => ({
    id: 'w', title: 'Sales by Region', chartType: ChartType.BAR, displayMode: 'chart',
    shelves: { rows: [pill('Region')], columns: [], values: [pill('Sales')], filters: [] }, subtotalSettings: { rows: false, columns: false }, ...changes,
});
const toRevenue = step('r', RENAME_FIELD, { oldName: 'Sales', newName: 'Revenue' });

describe('finding renames', () => {
    const renames = (before: Transformation[], after: Transformation[]) => Object.fromEntries(findRenames(sales, before, after));

    it('sees a rename that is added, removed, or one of several', () => {
        expect(renames([], [toRevenue])).toEqual({ Sales: 'Revenue' });
        expect(renames([toRevenue], [])).toEqual({ Revenue: 'Sales' });
        const twice = [toRevenue, step('r2', RENAME_FIELD, { oldName: 'Revenue', newName: 'Income' })];
        expect(renames([], twice)).toEqual({ Sales: 'Income' });
        expect(renames(twice, [])).toEqual({ Income: 'Sales' });
    });

    it('follows fields that a step made, and does not mistake a new field for an old one', () => {
        const copy = step('d', DUPLICATE_FIELD, { fieldName: 'Sales', newFieldName: 'Copy' });
        expect(renames([copy], [copy, step('r', RENAME_FIELD, { oldName: 'Copy', newName: 'Backup' })])).toEqual({ Copy: 'Backup' });
        expect(renames([], [step('x', DELETE_FIELD, { name: 'Sales' }), step('c', CREATE_CALCULATED_FIELD, { fieldName: 'Total', formula: '1' })])).toEqual({});
    });

    it('swaps two names', () => {
        const swap = [['Region', 'tmp'], ['City', 'Region'], ['tmp', 'City']].map(([oldName, newName], i) => step(`${i}`, RENAME_FIELD, { oldName, newName }));
        expect(renames([], swap)).toEqual({ Region: 'City', City: 'Region' });
    });
});

describe('taking a step out', () => {
    it('gives the steps after a rename the old name back, and leaves the result the same', () => {
        const steps = [
            toRevenue,
            step('c', CREATE_CALCULATED_FIELD, { fieldName: 'Double', formula: 'IF([Revenue] > 0, [Revenue] * 2, "[Revenue]")' }),
            step('m', MERGE_COLUMNS, { newFieldName: 'Both', columnsToMerge: ['Region', 'Revenue'], separator: '-', deleteOriginals: false }),
            step('s', SPLIT_COLUMN, { fieldName: 'Revenue', delimiter: '.', newColumnNames: ['a', 'b'] }),
        ];
        const { steps: left } = withoutStep(steps, 'r');
        expect(left[0].payload.formula).toBe('IF([Sales] > 0, [Sales] * 2, "[Revenue]")');
        const [row] = applyTransformsToData(sales.data, left, []);
        expect(row).toMatchObject({ Sales: 10, Double: 20, Both: 'East-10', a: '10' });
    });

    it('stops at a later rename, where the field has a name of its own', () => {
        const { steps } = withoutStep([toRevenue, step('r2', RENAME_FIELD, { oldName: 'Revenue', newName: 'Income' }), step('x', DELETE_FIELD, { name: 'Income' })], 'r');
        expect(steps.map(({ payload }) => payload)).toEqual([{ oldName: 'Sales', newName: 'Income' }, { name: 'Income' }]);
    });

    it('refuses when another field took the name that would come back', () => {
        const steps = [toRevenue, step('c', CREATE_CALCULATED_FIELD, { fieldName: 'Sales', formula: '1' })];
        expect(withoutStep(steps, 'r')).toEqual({ steps, nameTaken: 'Sales' });
    });
});

describe('renaming on a page', () => {
    const renames = new Map([['Sales', 'Revenue']]);
    const page = {
        id: 'p', name: 'Sales', layouts: {}, comments: [], collapsedRows: [], globalFilters: [pill('Sales')], bookmarks: [],
        widgets: [
            widget({ sort: [{ fieldName: 'sales.csv.Sales', order: 'desc' }], columnOrder: ['sales.csv.Region', 'sales.csv.Sales|East'] }),
            widget({ id: 'own title', title: 'How we did' }),
            widget({ id: 'other', title: 'Region', shelves: { rows: [pill('Region')], columns: [], values: [], filters: [] } }),
        ],
    } as DashboardPage;

    it('changes fields, sorting, pivot cells, filters and titles nobody typed', () => {
        const [first, second] = createRenamer(renames, 'sales.csv')(page).widgets;
        expect(first.shelves.values[0]).toMatchObject({ name: 'sales.csv.Revenue', simpleName: 'Revenue' });
        expect(first).toMatchObject({ title: 'Revenue by Region', sort: [{ fieldName: 'sales.csv.Revenue' }], columnOrder: ['sales.csv.Region', 'sales.csv.Revenue|East'] });
        expect(second.title).toBe('How we did');
        expect(createRenamer(renames, 'sales.csv')(page)).toMatchObject({ name: 'Sales', globalFilters: [{ simpleName: 'Revenue' }] });
    });

    it('keeps what does not change, and going back gives the same page', () => {
        const renamed = createRenamer(renames, 'sales.csv')(page);
        expect(renamed.widgets[2]).toBe(page.widgets[2]);
        expect(createRenamer(invert(renames), 'sales.csv')(renamed)).toEqual(page);
        expect(createRenamer(renames, 'other.csv')(page)).toBe(page);
    });

    it('names widgets that lose a field, and not the ones that follow a rename', () => {
        const after = (steps: Transformation[]) => buildDatasets(new Map([[sales.id, { ...sales, fields: applyTransformsToFields(sales, steps) }]]), []);
        expect(findBrokenWidgets([page], after([]), after([toRevenue]), 'sales.csv', renames)).toEqual([]);
        expect(findBrokenWidgets([page], after([]), after([step('x', DELETE_FIELD, { name: 'Sales' })])).map(({ id }) => id)).toEqual(['w', 'own title']);
    });
});

it('renames inside a saved model of the same data only', () => {
    const model = {
        summary: { targetVariable: 'Sales', featureVariables: ['City'], formula: '1 + 2 * [Sales]', aiSummary: '**Sales** rises' }, coefficients: [{ feature: 'Sales' }], featureImportance: [],
    } as unknown as PredictiveModelResult;
    const renames = new Map([['Sales', 'Revenue']]);
    expect(renameInModel(model, renames, new Set(['Sales', 'City']))).toMatchObject({ summary: { targetVariable: 'Revenue', formula: '1 + 2 * [Revenue]', aiSummary: '**Revenue** rises' }, coefficients: [{ feature: 'Revenue' }] });
    expect(renameInModel(model, renames, new Set(['Sales']))).toBe(model);
});

it('leaves empty cells out of a merged column', () => {
    const merge = step('m', MERGE_COLUMNS, { newFieldName: 'Place', columnsToMerge: ['City', 'Region'], separator: ', ', deleteOriginals: true });
    expect(applyTransformsToData(sales.data, [merge], [])).toEqual([{ Sales: 10, Place: 'Pune, East' }, { Sales: 5, Place: 'West' }]);
});

describe('joins', () => {
    const managers = source('managers.csv', [{ Region: 'East', Manager: 'Li' }, { Region: 'East', Manager: 'Bo' }, { Region: 'North', Manager: 'Al' }]);
    const sources = new Map([sales, managers].map(s => [s.id, s]));

    it('counts the rows a join gives, and says which side is repeated', () => {
        for (const type of ['inner', 'left', 'right', 'full'] as const) {
            const join: Relationship = { id: 'j', sourceAId: sales.id, fieldA: 'Region', sourceBId: managers.id, fieldB: 'Region', type };
            const facts = measureJoin(sales, managers, join);
            expect(facts.rows).toBe(buildDatasets(sources, [join])[0].getRows().length);
            expect(facts).toMatchObject({ matchedA: 1, matchedB: 2, repeatsA: true, repeatsB: false });
        }
    });

    it('ignores a join on a field that is gone, so the widgets of both sources still work', () => {
        expect(buildDatasets(sources, [{ id: 'j', sourceAId: sales.id, fieldA: 'Old', sourceBId: managers.id, fieldB: 'Region', type: 'inner' }])).toHaveLength(2);
    });

    it('knows sources that are linked through a third one', () => {
        const join = (sourceAId: string, sourceBId: string) => ({ sourceAId, sourceBId }) as Relationship;
        expect(areLinked([join('a', 'b'), join('c', 'b')], 'a', 'c')).toBe(true);
        expect(areLinked([join('a', 'b')], 'a', 'c')).toBe(false);
    });
});
