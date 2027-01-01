import { expect, it } from 'vitest';
import { buildDatasets } from './dataProcessing/blending';
import { packPage, unpackPage } from './sharedPage';
import { AggregationType, ChartType, DashboardPage, DataSource, FieldType, Pill, Relationship, WidgetState } from './types';

const field = (name: string, type: FieldType) => ({ name, simpleName: name, type });
const source = (id: string, name: string, columns: [string, FieldType][], data: any[]) => ({
    id, name, type: 'api', status: 'connected', data, rowCount: data.length, transformations: [], connectionDetails: { apiKey: 'secret' },
    fields: { dimensions: columns.filter(([, t]) => t !== FieldType.MEASURE).map(c => field(...c)), measures: columns.filter(([, t]) => t === FieldType.MEASURE).map(c => field(...c)) },
}) as unknown as DataSource;
const { DIMENSION, MEASURE, DATETIME } = FieldType;
const orders = source('o', 'orders', [['Region', DIMENSION], ['Day', DATETIME], ['Sales', MEASURE], ['Salary', MEASURE]], [{ Region: 'East', Day: '2024-01-01', Sales: 1, Salary: 4711 }]);
const managers = source('m', 'managers', [['Region', DIMENSION], ['Manager', DIMENSION], ['Phone', DIMENSION]], [{ Region: 'East', Manager: 'Li', Phone: '555' }]);
const other = source('x', 'other', [['Private', DIMENSION]], [{ Private: 'yes' }]);
const join = { id: 'r', sourceAId: 'o', fieldA: 'Region', sourceBId: 'm', fieldB: 'Region', type: 'left' } as unknown as Relationship;
const pill = (name: string, type: FieldType) => ({ id: name, name, simpleName: name, type, aggregation: AggregationType.SUM }) as Pill;
const page = (widget: Partial<WidgetState>, more: Partial<DashboardPage> = {}) => ({
    id: 'p', name: 'P', layouts: {}, globalFilters: [], comments: [{ messages: [{ author: 'Asha' }] }], bookmarks: [], collapsedRows: [],
    widgets: [{ id: 'w', pageId: 'p', title: 'T', shelves: {}, ...widget }], ...more,
}) as unknown as DashboardPage;
const pack = (p: DashboardPage, links = [join]) => packPage(p, buildDatasets(new Map([orders, managers, other].map(s => [s.id, s])), links), links);
const columns = (shared: ReturnType<typeof pack>) => Object.fromEntries(shared.sources.map(s => [s.id, Object.keys(s.data[0])]));

it('takes along only the columns the page uses, and the ones a join needs', () => {
    const shared = pack(page({ chartType: ChartType.BAR, shelves: { rows: [pill('managers.Manager', DIMENSION)], values: [pill('orders.Sales', MEASURE)] } as any }));
    expect(columns(shared)).toEqual({ o: ['Region', 'Sales'], m: ['Region', 'Manager'] });
    const text = JSON.stringify(shared);
    for (const secret of ['4711', '555', 'secret', 'Asha', 'Private']) expect(text).not.toContain(secret);
});

it('finds fields that are not on a shelf: a control, a page filter, and the date of a number card', () => {
    expect(columns(pack(page({ displayMode: 'control', targetId: 'orders.Region' } as any), []))).toEqual({ o: ['Region'] });
    expect(columns(pack(page({}, { globalFilters: [pill('orders.Region', DIMENSION)] }), []))).toEqual({ o: ['Region'] });
    expect(columns(pack(page({ chartType: ChartType.KPI, shelves: { values: [pill('orders.Sales', MEASURE)] } as any }), []))).toEqual({ o: ['Day', 'Sales'] });
});

it('never opens code that somebody put into a shared page', () => {
    const shared: any = pack(page({ shelves: { rows: [pill('orders.Region', DIMENSION)] } as any }), []);
    shared.sources[0].transformations = [{ type: 'CREATE_CALCULATED_FIELD', payload: { formula: 'alert(1)' } }];
    shared.sources[0].connectionDetails = { baseUrl: 'https://example.com', refreshMinutes: 1 };
    shared.parameters = shared.settings = { predictiveModels: ['alert(1)'] };
    shared.stories = ['alert(1)'];
    const { tables } = unpackPage(shared);
    expect(JSON.stringify(tables)).not.toMatch(/alert|example\.com/);
    expect(tables.sources[0].transformations).toEqual([]);
    expect(Object.keys(tables.workspaces[0].settings)).toEqual(['relationships']);
});
