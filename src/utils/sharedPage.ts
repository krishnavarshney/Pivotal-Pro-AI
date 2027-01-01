import { LocalTables } from '../services/localServer';
import { Dataset } from './dataProcessing/blending';
import { ChartType, DashboardPage, DataSource, Field, FieldType, Relationship } from './types';

type Row = Record<string, any>;
type SharedField = Pick<Field, 'name' | 'simpleName' | 'type'>;
interface SharedSource { id: string; name: string; fields: { dimensions: SharedField[]; measures: SharedField[] }; data: Row[] }

export interface SharedPage {
    savedAt: string;
    page: Pick<DashboardPage, 'id' | 'name' | 'widgets' | 'layouts' | 'globalFilters' | 'collapsedRows'>;
    sources: SharedSource[];
    relationships: Pick<Relationship, 'id' | 'sourceAId' | 'fieldA' | 'sourceBId' | 'fieldB' | 'type'>[];
}

const allFields = ({ fields }: { fields: { dimensions: Field[]; measures: Field[] } }) => [...fields.dimensions, ...fields.measures];

/** Every field a page names, wherever it does: on a shelf, in a filter, a goal or a colour rule. */
export const findFields = (value: unknown, known: Set<string>, found = new Set<string>()): Set<string> => {
    if (typeof value === 'string') {
        if (known.has(value)) found.add(value);
    } else if (value && typeof value === 'object') Object.values(value).forEach(part => findFields(part, known, found));
    return found;
};

/**
 * A copy of a page with the columns it uses and no others. The rows go along, because a visitor's browser does the calculating.
 * Comments, bookmarks, cleaning steps and the addresses and keys of sources stay behind.
 */
export const packPage = (page: DashboardPage, datasets: Dataset[], relationships: Relationship[]): SharedPage => {
    const widgets = page.widgets.map(({ pageId: _pageId, ...widget }) => widget);
    const used = findFields([widgets, page.globalFilters], new Set(datasets.flatMap(d => [...d.fieldNames])));
    for (const widget of widgets) {
        // Without a choice, a number card compares over the first date it finds
        if (widget.chartType !== ChartType.KPI || widget.kpiSettings?.dateField) continue;
        const names = new Set((widget.shelves.values || []).map(pill => pill.name));
        datasets.filter(d => [...names].some(name => d.fieldNames.has(name)))
            .forEach(d => d.fields.dimensions.filter(f => f.type === FieldType.DATETIME).forEach(f => used.add(f.name)));
    }
    const sources: SharedSource[] = [];
    for (const dataset of datasets) {
        if (![...used].some(name => dataset.fieldNames.has(name))) continue;
        // A source with no column on the page stays when it is joined: it decides which rows there are
        for (const source of dataset.sources) {
            const keys = relationships.flatMap(r => [r.sourceAId === source.id ? r.fieldA : '', r.sourceBId === source.id ? r.fieldB : '']);
            const isShared = ({ name }: Field) => used.has(`${source.name}.${name}`) || keys.includes(name);
            const slim = (fields: Field[]) => fields.filter(isShared).map(({ name, simpleName, type }) => ({ name, simpleName, type }));
            const fields = { dimensions: slim(source.fields.dimensions), measures: slim(source.fields.measures) };
            const names = allFields({ fields }).map(f => f.name);
            sources.push({ id: source.id, name: source.name, fields, data: source.data.map(row => Object.fromEntries(names.map(name => [name, row[name]]))) });
        }
    }
    const ids = new Set(sources.map(s => s.id));
    const { id, name, layouts, globalFilters, collapsedRows } = page;
    return {
        savedAt: new Date().toISOString(),
        page: { id, name, widgets, layouts, globalFilters, collapsedRows },
        sources,
        relationships: relationships.filter(r => ids.has(r.sourceAId) && ids.has(r.sourceBId)),
    };
};

const list = (value: unknown): any[] => (Array.isArray(value) ? value : []);
const text = (value: unknown) => (typeof value === 'string' ? value : '');

/**
 * Turns a shared page into tables for the local server. Anyone can send anything to the address a page is shared at, and a visitor may be signed in here.
 * So each part is picked by name. Above all there are never cleaning steps: a calculated field is code.
 */
export const unpackPage = (shared: SharedPage): { tables: LocalTables; rows: Map<string, Row[]> } => {
    const workspaceId = 'shared';
    const page = shared.page;
    const fields = (value: unknown): SharedField[] => list(value)
        .filter(f => Object.values(FieldType).includes(f?.type))
        .map(f => ({ name: text(f.name), simpleName: text(f.simpleName), type: f.type }));
    const sources = list(shared.sources).map(s => ({
        id: text(s.id), name: text(s.name), type: 'file', status: 'connected', transformations: [], byteSize: 0,
        fields: { dimensions: fields(s.fields?.dimensions), measures: fields(s.fields?.measures) },
    } satisfies Partial<DataSource>));
    const relationships = list(shared.relationships).map(r => ({ id: text(r.id), sourceAId: text(r.sourceAId), fieldA: text(r.fieldA), sourceBId: text(r.sourceBId), fieldB: text(r.fieldB), type: text(r.type) }));
    return {
        tables: {
            workspaces: [{ id: workspaceId, name: 'Shared page', settings: { relationships } }],
            pages: [{ id: text(page.id), workspaceId, name: text(page.name), layouts: page.layouts ?? {}, globalFilters: list(page.globalFilters), configuration: { collapsedRows: list(page.collapsedRows) } }],
            widgets: list(page.widgets).map(({ id, title, layouts, ...configuration }) => ({ id, pageId: page.id, title: text(title), layouts, configuration })),
            sources,
            stories: [],
        },
        rows: new Map(list(shared.sources).map(s => [text(s.id), list(s.data)])),
    };
};
