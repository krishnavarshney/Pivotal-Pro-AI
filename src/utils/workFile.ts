import * as _ from 'lodash-es';
import { v4 as newId } from 'uuid';
import { applyTransformsToData, applyTransformsToFields } from './dataProcessing/transformations';
import { replaceNames } from './dataProcessing/fieldChanges';
import { formatDateKey } from './dataProcessing/aggregation';
import { WORK_FILE } from './download';
import { extractTemplate } from './templates';
import {
    AggregationType, Bookmark, ChartType, ConnectionDetails, DashboardPage, DataSource, Field, FieldType, Insight, InsightStatus, InsightType, Parameter, Pill, Story, StoryPage, Template, Transformation, TransformationType, WidgetState,
} from './types';

type Row = Record<string, any>;
/** What is stored with a workspace beside its pages. */
export type BackupSettings = Record<'relationships' | 'parameters' | 'insights' | 'userTemplates' | 'predictiveModels', any[]> & Record<'dataModelerLayout' | 'dataStudioCanvasLayout', Row>;
export type BackupSource = Pick<DataSource, 'id' | 'name' | 'type' | 'fields' | 'connectionDetails'> & { transformations: Transformation[]; rows: Row[]; needsKey?: boolean };
export interface Backup { kind: 'backup'; savedAt: string; sources: BackupSource[]; pages: DashboardPage[]; stories: Story[]; settings: BackupSettings }
export interface PageFile { kind: 'page'; savedAt: string; template: Template }
export interface ViewsFile { kind: 'views'; savedAt: string; views: Bookmark[]; /** Names of the charts and filters on the page, by id. */ widgets: Record<string, string> }
export type WorkFile = Backup | PageFile | ViewsFile;

const APP = 'pivotal-pro';
const VERSION = 1;
export const workFileName = (name: string) => `${name.replace(/[\\/:*?"<>|]/g, ' ').trim() || 'Page'} ${formatDateKey(new Date()).slice(0, 10)}${WORK_FILE}`;

// ---------- Writing ----------

/** One line for everything but the rows, and one line with the rows of each source. So no single text holds all data. */
const write = async (head: object, rows: Row[][] = []): Promise<Blob> => {
    const lines = [{ app: APP, version: VERSION, savedAt: new Date().toISOString(), ...head }, ...rows].map(line => `${JSON.stringify(line)}\n`);
    return new Response(new Blob(lines).stream().pipeThrough(new CompressionStream('gzip'))).blob();
};

const withoutKey = ({ type, baseUrl, authMethod, apiHeader, firstPageOnly }: ConnectionDetails) => ({ type, baseUrl, authMethod, apiHeader, firstPageOnly });

export const writeBackup = ({ sources, pages, stories, settings }: Omit<Backup, 'kind' | 'savedAt' | 'sources'> & { sources: DataSource[] }) => write({
    kind: 'backup', pages, stories, settings,
    sources: sources.map(({ id, name, type, fields, transformations, connectionDetails }) => ({ id, name, type, fields, transformations: transformations ?? [], ...(connectionDetails && { connectionDetails: withoutKey(connectionDetails) }) })),
}, sources.map(source => source.data));

export const writePage = (page: DashboardPage, fields: Field[]) => write({ kind: 'page', template: { name: page.name, ...extractTemplate(page, fields) } });

export const writeViews = ({ bookmarks, widgets }: DashboardPage) => write({ kind: 'views', views: bookmarks, widgets: Object.fromEntries(widgets.map(widget => [widget.id, widget.title])) });

// ---------- Reading ----------
// A file can come from anyone and can be damaged. So each part is picked by name and has the shape the app expects.

const isRecord = (value: unknown): value is Row => typeof value === 'object' && value !== null && !Array.isArray(value);
const list = (value: unknown): Row[] => (Array.isArray(value) ? value.filter(isRecord) : []);
const record = (value: unknown): Row => (isRecord(value) ? value : {});
const text = (value: unknown) => (typeof value === 'string' ? value : '');
const oneOf = <T extends string>(all: Record<string, T>, value: unknown, other: T): T => (Object.values(all).includes(value as T) ? value as T : other);
const names = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []);

const toPill = (pill: Row): Pill => ({
    ..._.pick(pill, ['dateGrain', 'calculation']) as Partial<Pill>,
    id: text(pill.id) || newId(), name: text(pill.name), simpleName: text(pill.simpleName) || text(pill.name), type: oneOf(FieldType, pill.type, FieldType.DIMENSION), aggregation: oneOf(AggregationType, pill.aggregation, AggregationType.COUNT),
    ...(isRecord(pill.formatting) && { formatting: pill.formatting as Pill['formatting'] }),
    ...(isRecord(pill.filter) && { filter: { ...pill.filter, condition: pill.filter.condition, values: Array.isArray(pill.filter.values) ? pill.filter.values : [] } }),
});
const toPills = (value: unknown) => list(value).map(toPill).filter(pill => pill.name);

const SHELVES = ['columns', 'rows', 'values', 'filters'] as const;
const MORE_SHELVES = ['values2', 'category', 'bubbleSize'] as const;
const OBJECTS = ['tableSettings', 'chartSettings', 'kpiSettings', 'mapSettings', 'forecasting', 'controlSettings', 'sectionSettings', 'goal'] as const;
const LISTS = ['sort', 'drillPath', 'colourRules'] as const;
const WORDS = ['colorPalette', 'controlType', 'targetType', 'targetId', 'dataSourceId'] as const;
const SWITCHES = ['isCrossFilterSource', 'isStacked'] as const;
const DISPLAY_MODES = { chart: 'chart', table: 'table', section: 'section', control: 'control' } as const;

const toWidget = (widget: Row): WidgetState => {
    const shelves = record(widget.shelves);
    return {
        ..._.pickBy(_.pick(widget, OBJECTS), isRecord), ..._.mapValues(_.pickBy(_.pick(widget, LISTS), Array.isArray), list), ..._.pickBy(_.pick(widget, WORDS), _.isString), ..._.pickBy(_.pick(widget, SWITCHES), _.isBoolean),
        ...(Array.isArray(widget.notes) && { notes: list(widget.notes).map(note => ({ id: text(note.id) || newId(), label: text(note.label), text: text(note.text) })) }),
        ...(isRecord(widget.colours) && { colours: _.pickBy(widget.colours, colour => /^#[\da-f]{6}$/i.test(colour)) }),
        ...(Array.isArray(widget.columnOrder) && { columnOrder: names(widget.columnOrder) }),
        id: text(widget.id) || newId(), title: text(widget.title).slice(0, 500), chartType: oneOf(ChartType, widget.chartType, ChartType.BAR), displayMode: oneOf(DISPLAY_MODES, widget.displayMode, 'chart'),
        shelves: {
            ...Object.fromEntries(SHELVES.map(name => [name, toPills(shelves[name])])) as Record<typeof SHELVES[number], Pill[]>,
            ...Object.fromEntries(MORE_SHELVES.filter(name => Array.isArray(shelves[name])).map(name => [name, toPills(shelves[name])])),
        },
        subtotalSettings: { rows: false, columns: false, ..._.pickBy(_.pick(record(widget.subtotalSettings), ['rows', 'columns', 'grandTotal']), _.isBoolean) },
    };
};

const toLayouts = (value: unknown): DashboardPage['layouts'] => _.mapValues(record(value), items => list(items)
    .filter(item => text(item.i) && [item.x, item.y, item.w, item.h].every(Number.isFinite))
    .map(item => _.pick(item, ['i', 'x', 'y', 'w', 'h', 'minW', 'minH']) as DashboardPage['layouts'][string][number]));

const toView = (view: Row): Bookmark => ({
    id: text(view.id) || newId(), name: text(view.name) || 'View', globalFilters: toPills(view.globalFilters),
    crossFilter: isRecord(view.crossFilter) && isRecord(view.crossFilter.filter) ? { sourceWidgetId: text(view.crossFilter.sourceWidgetId), filter: toPill(view.crossFilter.filter) } : null,
    controlFilters: _.mapValues(_.pickBy(record(view.controlFilters), isRecord), toPill),
});

const toPage = (page: Row): DashboardPage => ({
    id: text(page.id) || newId(), name: text(page.name).slice(0, 200) || 'Page', widgets: list(page.widgets).map(toWidget), layouts: toLayouts(page.layouts), globalFilters: toPills(page.globalFilters),
    comments: list(page.comments).filter(({ position }) => isRecord(position)).map(comment => ({
        id: text(comment.id), widgetId: text(comment.widgetId), position: { x: Number(comment.position.x) || 0, y: Number(comment.position.y) || 0 },
        messages: list(comment.messages).map(message => ({ id: text(message.id), author: text(message.author), text: text(message.text), timestamp: text(message.timestamp) })),
    })),
    bookmarks: list(page.bookmarks).map(toView), collapsedRows: names(page.collapsedRows),
});

const toFields = (value: unknown, types: FieldType[]): Field[] => list(value).filter(field => text(field.name) && types.includes(field.type))
    .map(field => ({ name: field.name, simpleName: text(field.simpleName) || field.name, type: field.type }));

const toSource = (source: Row, rows: unknown): BackupSource => {
    const details = record(source.connectionDetails);
    const needsKey = details.authMethod === 'api_key' || details.authMethod === 'bearer';
    const isAddress = source.type === 'api' && Boolean(text(details.baseUrl));
    const result: BackupSource = {
        id: text(source.id), name: text(source.name).slice(0, 240) || 'Data', needsKey: isAddress && needsKey,
        // Without its key an address answers nothing, so the rows stay and can be updated from a file
        type: isAddress && !needsKey ? 'api' : 'file',
        ...(isAddress && !needsKey && { connectionDetails: { type: 'rest_api', baseUrl: details.baseUrl, authMethod: 'none', firstPageOnly: details.firstPageOnly === true } as ConnectionDetails }),
        fields: { dimensions: toFields(source.fields?.dimensions, [FieldType.DIMENSION, FieldType.DATETIME]), measures: toFields(source.fields?.measures, [FieldType.MEASURE]) },
        transformations: list(source.transformations).filter(step => Object.values(TransformationType).includes(step.type) && isRecord(step.payload)).map(({ type, payload }) => ({ id: newId(), type, payload })),
        rows: list(rows),
    };
    // A step that does not work would stop the whole app each time it opens
    try {
        applyTransformsToFields({ ...result, data: [] } as unknown as DataSource, result.transformations);
        applyTransformsToData(result.rows.slice(0, 20), result.transformations, []);
    } catch {
        throw new Error(`The cleaning steps of "${result.name}" are damaged.`);
    }
    return result;
};

const toBackup = (head: Row, rows: unknown[]): Backup => {
    const settings = record(head.settings);
    return {
        kind: 'backup', savedAt: text(head.savedAt),
        sources: list(head.sources).map((source, i) => toSource(source, rows[i])),
        pages: list(head.pages).map(toPage),
        stories: list(head.stories).map(story => ({ id: text(story.id), title: text(story.title).slice(0, 300) || 'Story', description: text(story.description).slice(0, 5000), author: text(story.author).slice(0, 200), pages: list(story.pages).map(toSlide) })),
        settings: {
            relationships: list(settings.relationships).map(r => ({ id: text(r.id), sourceAId: text(r.sourceAId), fieldA: text(r.fieldA), sourceBId: text(r.sourceBId), fieldB: text(r.fieldB), type: text(r.type) })),
            parameters: list(settings.parameters).filter(parameter => text(parameter.name)), insights: list(settings.insights).map(toInsight), predictiveModels: list(settings.predictiveModels).filter(isModel),
            userTemplates: list(settings.userTemplates).map(toTemplate),
            dataModelerLayout: record(settings.dataModelerLayout), dataStudioCanvasLayout: record(settings.dataStudioCanvasLayout),
        },
    };
};

const toTemplate = (template: Row): Template => {
    const { name, widgets, layouts, globalFilters, bookmarks } = toPage(record(template.page));
    return {
        id: text(template.id) || newId(), name: text(template.name) || name, description: text(template.description), page: { name, widgets, layouts, globalFilters, bookmarks },
        requiredFields: list(template.requiredFields).map(field => ({ id: text(field.id), displayName: text(field.displayName), description: text(field.description), required: true, type: oneOf(FieldType, field.type, FieldType.DIMENSION) })).filter(field => field.id),
    };
};

const toInsight = (insight: Row): Insight => ({
    id: text(insight.id), title: text(insight.title), description: text(insight.description), type: oneOf(InsightType, insight.type, InsightType.TREND), status: oneOf(InsightStatus, insight.status, InsightStatus.NEW),
    dataSource: text(insight.dataSource), timestamp: text(insight.timestamp), ...(text(insight.suggestedChartPrompt) && { suggestedChartPrompt: insight.suggestedChartPrompt }), ...(isRecord(insight.widget) && { widget: toWidget(insight.widget) }),
});

const isModel = (model: Row) => isRecord(model.summary) && ['performanceMetrics', 'featureImportance', 'coefficients', 'predictionVsActuals', 'residuals'].every(part => Array.isArray(model[part]));

const SLIDES = ['title', 'insight', 'text', 'layout'];
const toSlide = (slide: Row): StoryPage => ({
    ..._.pickBy(_.pick(slide, ['title', 'subtitle', 'annotation', 'presenterNotes', 'widgetId', 'insightLayout']), _.isString), id: text(slide.id) || newId(), type: (SLIDES.includes(slide.type) ? slide.type : 'text') as StoryPage['type'],
    ...(Array.isArray(slide.widgetIds) && { widgetIds: names(slide.widgetIds) }), ...(isRecord(slide.layoutConfig) && { layoutConfig: toLayouts(slide.layoutConfig) }),
});

const NOT_OURS = 'This file was not made by Pivotal Pro, or it is damaged.';

const readLines = async (file: Blob): Promise<any[]> => {
    const [first, second] = new Uint8Array(await file.slice(0, 2).arrayBuffer());
    const isPacked = first === 0x1f && second === 0x8b;
    const reader = (isPacked ? file.stream().pipeThrough(new DecompressionStream('gzip')) : file.stream()).pipeThrough(new TextDecoderStream()).getReader();
    const lines: any[] = [];
    let parts: string[] = [];
    for (;;) {
        const { done, value } = await reader.read();
        const pieces = (value ?? '').split('\n');
        parts.push(pieces[0]);
        for (const piece of pieces.slice(1)) {
            lines.push(JSON.parse(parts.join('')));
            parts = [piece];
        }
        if (done) break;
    }
    const rest = parts.join('').trim();
    return rest ? [...lines, JSON.parse(rest)] : lines;
};

export const readWorkFile = async (file: Blob): Promise<WorkFile> => {
    const [head, ...rows] = await readLines(file).catch(() => { throw new Error(NOT_OURS); });
    if (!isRecord(head) || head.app !== APP) throw new Error(NOT_OURS);
    if (!(head.version <= VERSION)) throw new Error('This file is from a newer version of Pivotal Pro. Reload the app and try again.');
    const savedAt = text(head.savedAt);
    if (head.kind === 'backup') {
        if (rows.length < list(head.sources).length) throw new Error('This backup is not complete. The download may have stopped early.');
        return toBackup(head, rows);
    }
    if (head.kind === 'page') return { kind: 'page', savedAt, template: toTemplate(record(head.template)) };
    if (head.kind === 'views') return { kind: 'views', savedAt, views: list(head.views).map(toView), widgets: _.pickBy(record(head.widgets), _.isString) };
    throw new Error(NOT_OURS);
};

// ---------- Putting it back ----------

const uniqueName = (name: string, taken: Set<string>) => {
    let free = name;
    for (let i = 2; taken.has(free); i++) free = `${name} (${i})`;
    taken.add(free);
    return free;
};

/** Exchanges ids wherever they are, also as the key of an object. */
const replaceIds = (value: any, ids: Map<string, string>): any => {
    if (typeof value === 'string') return ids.get(value) ?? value;
    if (Array.isArray(value)) return value.map(item => replaceIds(item, ids));
    return isRecord(value) ? Object.fromEntries(Object.entries(value).map(([key, item]) => [ids.get(key) ?? key, replaceIds(item, ids)])) : value;
};

/**
 * Makes a backup fit beside what is already there. A source whose name is taken gets a new one, and its fields follow, because they carry the name.
 * `finish` gets the ids the server gave the sources. Everything else gets ids of its own, so the same backup can be put back twice.
 */
export const planRestore = ({ sources, pages, stories, settings }: Backup, taken: { sources: string[]; parameters: string[] }) => {
    const takenNames = new Set(taken.sources);
    const renames = new Map<string, string>();
    const renamedSources = sources.map(source => {
        const name = uniqueName(source.name, takenNames);
        if (name !== source.name) {
            const { dimensions, measures } = applyTransformsToFields({ ...source, data: [] } as unknown as DataSource, source.transformations);
            for (const field of [...dimensions, ...measures]) renames.set(`${source.name}.${field.name}`, `${name}.${field.name}`);
        }
        return { ...source, name };
    });
    const kept = {
        pages, stories,
        settings: {
            ...settings,
            // Formulas name a parameter, so the one that is here counts for both
            parameters: settings.parameters.filter(({ name }) => !taken.parameters.includes(name)) as Parameter[],
        },
    };
    const renamed: typeof kept = renames.size === 0 ? kept : replaceNames(kept, renames, new WeakMap());
    return {
        sources: renamedSources,
        finish: (sourceIds: Map<string, string>): typeof kept => {
            const ids = new Map(sourceIds);
            const { relationships, parameters, insights, userTemplates, predictiveModels } = renamed.settings;
            const all = [...renamed.pages, ...renamed.pages.flatMap(page => [...page.widgets, ...page.comments, ...page.bookmarks]), ...renamed.stories, ...relationships, ...parameters, ...insights, ...userTemplates, ...predictiveModels];
            for (const { id } of all) if (id && !ids.has(id)) ids.set(id, newId());
            const moved: typeof kept = replaceIds(renamed, ids);
            return { ...moved, pages: moved.pages.map(page => ({ ...page, widgets: page.widgets.map(widget => ({ ...widget, pageId: page.id })) })) };
        },
    };
};

/** Fits the views of a file to a page: fields by their name, charts and filters by id or else by title. What cannot fit is named. */
export const fitViews = ({ views, widgets }: ViewsFile, page: DashboardPage, fields: Field[]): { views: Bookmark[]; leftOut: string[] } => {
    const findField = (pill: Pill) => {
        const exact = fields.find(field => field.name === pill.name);
        if (exact) return exact;
        const alike = fields.filter(field => field.simpleName === pill.simpleName && field.type === pill.type);
        return alike.length === 1 ? alike[0] : undefined;
    };
    const findWidget = (id: string) => page.widgets.find(widget => widget.id === id) ?? page.widgets.find(widget => widget.title !== '' && widget.title === widgets[id]);
    const fitted: Bookmark[] = [];
    const leftOut: string[] = [];
    const taken = new Set(page.bookmarks.map(view => view.name));
    for (const view of views) {
        let fits = true;
        const fit = (pill: Pill): Pill => {
            const field = findField(pill);
            if (!field) fits = false;
            return field ? { ...pill, name: field.name, simpleName: field.simpleName, type: field.type } : pill;
        };
        const fitId = (id: string) => {
            const widget = findWidget(id);
            if (!widget) fits = false;
            return widget?.id ?? id;
        };
        const next: Bookmark = {
            id: newId(), name: view.name, globalFilters: view.globalFilters.map(fit),
            crossFilter: view.crossFilter && { sourceWidgetId: fitId(view.crossFilter.sourceWidgetId), filter: fit(view.crossFilter.filter) },
            controlFilters: Object.fromEntries(Object.entries(view.controlFilters ?? {}).map(([id, pill]) => [fitId(id), { ...fit(pill), id: fitId(id) }])),
        };
        if (fits) fitted.push({ ...next, name: uniqueName(view.name, taken) });
        else leftOut.push(view.name);
    }
    return { views: fitted, leftOut };
};
