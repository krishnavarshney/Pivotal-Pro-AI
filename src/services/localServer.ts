import { v4 as newId } from 'uuid';
import { ApiError, RequestOptions } from './http';

type Row = Record<string, any>;
export interface LocalTables { workspaces: Row[]; pages: Row[]; widgets: Row[]; sources: Row[]; stories: Row[] }
export const emptyTables = (): LocalTables => ({ workspaces: [], pages: [], widgets: [], sources: [], stories: [] });

/** Where a local server keeps things. `change` runs one piece of work at a time and keeps nothing when it throws. */
export interface LocalStore {
    change: <T>(work: (tables: LocalTables) => T) => Promise<T>;
    getRows: (sourceId: string) => Promise<Blob | undefined>;
    setRows: (sourceId: string, rows: Blob | null) => Promise<void>;
}

export interface Limits { dataset: number; user: number }

const NEEDS_ACCOUNT = 'This needs an account, because it runs on our server.';
const inMb = (bytes: number) => Math.round(bytes / 1024 ** 2);

const find = (rows: Row[], id: string): Row => {
    const row = rows.find(r => r.id === id);
    if (!row) throw new ApiError('Not found.', 404);
    return row;
};
const add = (rows: Row[], row: Row): Row => {
    if (rows.some(r => r.id === row.id)) throw new ApiError('This already exists.', 409);
    rows.push(row);
    return row;
};
const drop = (rows: Row[], id: string) => { rows.splice(rows.indexOf(find(rows, id)), 1); };

/** Does for one person in this browser what the API does for an account, under the same paths, so the app needs no second way to save. */
export const createLocalServer = (store: LocalStore, limits?: Limits) => async (path: string, { method, body }: RequestOptions): Promise<Response> => {
    const [url] = path.split('?');
    const [table, id, part] = url.slice(1).split('/');
    const json = (value: unknown) => new Response(JSON.stringify(value ?? null));
    const change = async (work: (tables: LocalTables) => unknown) => json(await store.change(work));
    const sent = body instanceof Blob ? {} : (body ?? {}) as Row;

    if (url === '/ai/config' && method === 'GET') return json({});
    if (part === 'stories') {
        if (method === 'GET') return change(t => t.stories.filter(s => s.workspaceId === id));
        return change(t => add(t.stories, { ...sent, id: newId(), workspaceId: id }));
    }
    if (table === 'stories') return change(t => (method === 'DELETE' ? drop(t.stories, id) : Object.assign(find(t.stories, id), sent)));

    if (table === 'data-sources' && part === 'data') {
        if (method === 'GET') {
            const rows = await store.getRows(id);
            return rows ? new Response(rows.stream().pipeThrough(new DecompressionStream('gzip'))) : json([]);
        }
        const rows = body as Blob;
        const used = await store.change(t => t.sources.reduce((sum, s) => sum + (s.id === id ? 0 : s.byteSize), JSON.stringify(t).length));
        if (limits && rows.size > limits.dataset) throw new ApiError('This is too large.', 413);
        if (limits && used + rows.size > limits.user) throw new ApiError(`This would be more than the ${inMb(limits.user)} MB an account can hold. Remove a data source and try again.`, 400);
        await store.setRows(id, rows);
        return change(t => Object.assign(find(t.sources, id), { rowCount: Number(new URLSearchParams(path.split('?')[1]).get('rows')), byteSize: rows.size, status: 'connected', lastSync: new Date().toISOString() }));
    }
    if (table === 'data-sources' && !part) {
        if (method === 'GET') return change(t => t.sources);
        if (method === 'POST') return change(t => add(t.sources, { ...sent, id: newId(), status: 'connected', transformations: [], rowCount: 0, byteSize: 0 }));
        if (method === 'PATCH') return change(t => Object.assign(find(t.sources, id), sent));
        const answer = await change(t => drop(t.sources, id));
        await store.setRows(id, null);
        return answer;
    }
    if (table === 'workspaces') {
        if (method === 'GET') return change(t => t.workspaces.map(w => ({ ...w, pages: t.pages.filter(p => p.workspaceId === w.id).map(p => ({ ...p, widgets: t.widgets.filter(x => x.pageId === p.id) })) })));
        if (method === 'POST') return change(t => add(t.workspaces, { ...sent, settings: {} }));
        return change(t => { const workspace = find(t.workspaces, id); workspace.settings = { ...workspace.settings, ...sent.settings }; });
    }
    if (table === 'pages' && !part) {
        if (method === 'POST') return change(t => add(t.pages, sent));
        if (method === 'PATCH') return change(t => Object.assign(find(t.pages, id), sent));
        return change(t => { drop(t.pages, id); t.widgets = t.widgets.filter(w => w.pageId !== id); });
    }
    if (table === 'widgets') {
        if (method === 'POST') return change(t => add(t.widgets, sent));
        return change(t => (method === 'DELETE' ? drop(t.widgets, id) : Object.assign(find(t.widgets, id), sent)));
    }
    throw new ApiError(NEEDS_ACCOUNT, 403);
};

/** Gone when the tab closes. */
export const memoryStore = (tables: LocalTables = emptyTables(), rows = new Map<string, Blob>()): LocalStore => ({
    change: async work => {
        const next = structuredClone(tables);
        const result = structuredClone(work(next));
        tables = next;
        return result;
    },
    getRows: async id => rows.get(id),
    setRows: async (id, blob) => void (blob ? rows.set(id, blob) : rows.delete(id)),
});
