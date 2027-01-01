import { describe, expect, it } from 'vitest';
import { AggregationType, ChartType, DashboardPage, DataSource, Field, FieldType, TransformationType } from './types';
import { Backup, fitViews, PageFile, planRestore, readWorkFile, ViewsFile, writeBackup, writePage, writeViews } from './workFile';

const field = (name: string, type: FieldType): Field => ({ name, simpleName: name, type });
const pill = (name: string, type = FieldType.DIMENSION) => ({ id: `p-${name}`, name: `orders.${name}`, simpleName: name, type, aggregation: AggregationType.SUM });
const east = { ...pill('Region'), filter: { condition: 'is one of', values: ['East'] } };
const page = {
    id: 'page', name: 'Sales', layouts: { lg: [{ i: 'chart', x: 0, y: 0, w: 6, h: 4 }] }, globalFilters: [east], comments: [], collapsedRows: [],
    widgets: [{ id: 'chart', title: 'By region', chartType: ChartType.BAR, displayMode: 'chart', shelves: { columns: [pill('Region')], rows: [], values: [pill('Total', FieldType.MEASURE)], filters: [] }, subtotalSettings: { rows: false, columns: false },
        sort: [{ fieldName: 'orders.Total', order: 'desc' }] }],
    bookmarks: [{ id: 'view', name: 'Only East', globalFilters: [east], crossFilter: { sourceWidgetId: 'chart', filter: east }, controlFilters: {} }],
} as unknown as DashboardPage;
const source = {
    id: 'source', name: 'orders', type: 'api', status: 'connected', data: [{ Region: 'East', Total: 1 }, { Region: 'Wést\n', Total: null }], fields: { dimensions: [field('Region', FieldType.DIMENSION)], measures: [field('Total', FieldType.MEASURE)] },
    transformations: [{ id: 't', type: TransformationType.RENAME_FIELD, payload: { oldName: 'Region', newName: 'Region' } }],
    connectionDetails: { type: 'rest_api', baseUrl: 'https://api.example.com/orders', authMethod: 'bearer', bearerToken: 'very-secret', apiKey: 'very-secret' },
} as unknown as DataSource;
const settings = { relationships: [{ id: 'r', sourceAId: 'source', fieldA: 'Region', sourceBId: 'source', fieldB: 'Region', type: 'inner' }], parameters: [{ id: 'x', name: 'rate', type: 'number', currentValue: 2 }], insights: [], userTemplates: [], predictiveModels: [], dataModelerLayout: { source: { x: 1, y: 2 } }, dataStudioCanvasLayout: {} };
const story = { id: 'story', title: 'Story', pages: [{ id: 's', type: 'insight' as const, widgetId: 'chart' }, { id: 's2', type: 'layout' as const, widgetIds: ['chart'], layoutConfig: { lg: [{ i: 'chart', x: 0, y: 0, w: 1, h: 1 }] } }] };
const backup = async () => await readWorkFile(await writeBackup({ sources: [source], pages: [page], stories: [story], settings })) as Backup;
const packed = (...lines: unknown[]) => new Blob([lines.map(line => JSON.stringify(line)).join('\n')]);

describe('a backup', () => {
    it('comes back as it was, without keys', async () => {
        const file = await writeBackup({ sources: [source], pages: [page], stories: [story], settings });
        const text = await new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).text();
        expect(text).not.toContain('very-secret');
        const { sources, pages } = await backup();
        expect(sources[0].rows).toEqual(source.data);
        expect(sources[0]).toMatchObject({ type: 'file', needsKey: true });
        expect(pages[0]).toMatchObject(JSON.parse(JSON.stringify(page)));
    });
    it('gets new ids everywhere and a free name, and its fields follow', async () => {
        const plan = planRestore(await backup(), { sources: ['orders'], parameters: ['rate'] });
        expect(plan.sources[0].name).toBe('orders (2)');
        const work = plan.finish(new Map([['source', 'new-source']]));
        const text = JSON.stringify(work);
        for (const old of ['"chart":', ':"chart"', '"source"', ':"page"', '"orders.']) expect(text).not.toContain(old);
        const [widget] = work.pages[0].widgets;
        expect(widget.shelves.values![0].name).toBe('orders (2).Total');
        expect(widget.sort![0].fieldName).toBe('orders (2).Total');
        expect(work.pages[0].layouts.lg[0].i).toBe(widget.id);
        expect(work.pages[0].bookmarks[0].crossFilter!.sourceWidgetId).toBe(widget.id);
        expect(work.stories[0].pages.map(slide => slide.widgetId ?? slide.widgetIds![0])).toEqual([widget.id, widget.id]);
        expect(work.settings.relationships[0].sourceAId).toBe('new-source');
        expect(work.settings.dataModelerLayout).toEqual({ 'new-source': { x: 1, y: 2 } });
        expect(work.settings.parameters).toEqual([]);
    });
    it('keeps names when they are free', async () => {
        const plan = planRestore(await backup(), { sources: [], parameters: [] });
        expect(plan.finish(new Map()).pages[0].widgets[0].shelves.values![0].name).toBe('orders.Total');
    });
    it('is refused when it is cut off, not ours or too new', async () => {
        await expect(readWorkFile(new Blob(['Region,Total\nEast,1']))).rejects.toThrow('not made by');
        await expect(readWorkFile(new Blob([]))).rejects.toThrow('not made by');
        await expect(readWorkFile(packed({ app: 'pivotal-pro', version: 99, kind: 'page' }))).rejects.toThrow('newer version');
        await expect(readWorkFile(packed({ app: 'pivotal-pro', version: 1, kind: 'backup', sources: [{ id: 'a' }] }))).rejects.toThrow('not complete');
        const whole = await writeBackup({ sources: [source], pages: [page], stories: [], settings });
        await expect(readWorkFile(whole.slice(0, whole.size - 30))).rejects.toThrow();
    });
    it('survives a file full of wrong shapes', async () => {
        const odd = { app: 'pivotal-pro', version: 1, kind: 'backup', sources: [{ id: 'a', name: 5, fields: 'x', transformations: [{ type: 'nope' }] }], settings: 'x', stories: [{ pages: 3 }], pages: [{ name: {}, widgets: [{ chartType: 'Evil', shelves: 7, sort: 'x' }, null], layouts: { lg: [{ i: 'a', x: 'b' }] }, bookmarks: [{}], globalFilters: [{ name: 1 }] }] };
        const { pages, sources } = await readWorkFile(packed(odd, 'rows')) as Backup;
        expect(pages[0]).toMatchObject({ name: 'Page', globalFilters: [], layouts: { lg: [] }, widgets: [{ chartType: ChartType.BAR, shelves: { columns: [], values: [] } }] });
        expect(sources[0]).toMatchObject({ name: 'Data', rows: [], transformations: [] });
    });
});

it('a page file names its columns and holds no data', async () => {
    const { template } = await readWorkFile(await writePage(page, [])) as PageFile;
    expect(template.requiredFields.map(f => f.id).sort()).toEqual(['orders.Region', 'orders.Total']);
    expect(template.page.bookmarks![0].globalFilters[0].name).toBe('{{orders.Region}}');
    expect(template.page.widgets![0].sort![0].fieldName).toBe('{{orders.Total}}');
});

describe('views', () => {
    const file = async () => await readWorkFile(await writeViews(page)) as ViewsFile;
    const other = { ...page, bookmarks: [], widgets: [{ ...page.widgets[0], id: 'other' }] };
    it('fit another page by column name and chart title', async () => {
        const { views, leftOut } = fitViews(await file(), other, [{ ...field('Region', FieldType.DIMENSION), name: 'sales.Region' }]);
        expect(leftOut).toEqual([]);
        expect(views[0].globalFilters[0]).toMatchObject({ name: 'sales.Region', filter: { values: ['East'] } });
        expect(views[0].crossFilter!.sourceWidgetId).toBe('other');
    });
    it('are left out by name when a column or chart is missing, or could be two', async () => {
        const two = ['a', 'b'].map(table => ({ ...field('Region', FieldType.DIMENSION), name: `${table}.Region` }));
        expect(fitViews(await file(), other, two)).toEqual({ views: [], leftOut: ['Only East'] });
        expect(fitViews(await file(), { ...other, widgets: [] }, two.slice(1)).leftOut).toEqual(['Only East']);
    });
    it('get a free name', async () => {
        const fields = [{ ...field('Region', FieldType.DIMENSION), name: 'orders.Region' }];
        expect(fitViews(await file(), page, fields).views[0].name).toBe('Only East (2)');
    });
});
