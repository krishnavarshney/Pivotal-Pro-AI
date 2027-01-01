import { api, ApiError, request, setLocalServer } from './http';
import { createLocalServer, emptyTables, Limits, LocalStore, LocalTables } from './localServer';

/** 'on' while the trial is used, also after a reload, and 'paused' after leaving it. Its work stays in the browser either way. */
const STATE = 'pivotalProTrial';
const TABLES = 'tables';

interface TrialTables extends LocalTables {
    /** The account this is on its way into, with the new ids of the sources that arrived. */
    move?: { userId: string; ids: Record<string, string> };
}

const run = <T>(request: IDBRequest<T>): Promise<T> => new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
});

let opened: Promise<IDBDatabase> | null = null;
const open = () => (opened ??= (() => {
    const opening = indexedDB.open('pivotal-pro-trial', 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore('store');
    return run(opening).catch(() => {
        opened = null;
        throw new ApiError('This browser does not let the app keep your work. A private window can be the reason.', 0);
    });
})());

const within = async <T>(work: (store: IDBObjectStore) => Promise<T>): Promise<T> => {
    const transaction = (await open()).transaction('store', 'readwrite');
    const isDone = new Promise<void>((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onabort = () => reject(new ApiError('This browser has no room left for your work.', 0));
    });
    try {
        const result = await work(transaction.objectStore('store'));
        await isDone;
        return result;
    } catch (error) {
        isDone.catch(() => undefined);
        // It has ended by itself when the browser refused the write
        try { transaction.abort(); } catch { /* ended */ }
        throw error;
    }
};

/** Read and written in one transaction, so two tabs do not overwrite each other. */
const store: LocalStore = {
    change: work => within(async db => {
        const tables = (await run(db.get(TABLES))) as TrialTables | undefined ?? emptyTables();
        const result = work(tables);
        await run(db.put(tables, TABLES));
        return result;
    }),
    getRows: id => within(db => run(db.get(id))),
    setRows: (id, rows) => within(async db => { await run(rows ? db.put(rows, id) as IDBRequest<unknown> : db.delete(id) as IDBRequest<unknown>); }),
};
const changeTrial = store.change as <T>(work: (tables: TrialTables) => T) => Promise<T>;

export const isTrialOn = () => localStorage.getItem(STATE) === 'on';

export const startTrial = async () => {
    await open();
    const { limits } = await api<{ limits?: Limits }>('/config').catch(() => ({ limits: undefined }));
    setLocalServer(createLocalServer(store, limits));
    localStorage.setItem(STATE, 'on');
};

export const pauseTrial = () => {
    if (isTrialOn()) localStorage.setItem(STATE, 'paused');
    setLocalServer(null);
};

/** What is waiting in this browser. Null when there is nothing worth keeping. */
export const findTrial = async () => {
    if (localStorage.getItem(STATE) === null) return null;
    try {
        return await changeTrial(({ pages, sources, move }) => (pages.length + sources.length > 0 ? { pages: pages.length, sources: sources.length, movesTo: move?.userId } : null));
    } catch {
        return null;
    }
};

export const deleteTrial = async () => {
    await within(async db => { await run(db.clear()); });
    localStorage.removeItem(STATE);
};

export const cancelMove = () => changeTrial(tables => { delete tables.move; });

const unlessThere = (error: unknown) => {
    if (!(error instanceof ApiError) || error.status !== 409) throw error;
};

/** Sends everything to the signed-in account. Can be called again after a failure: what has arrived is not sent twice. Nothing is deleted here before all of it is there. */
export const moveTrial = async (userId: string, from: Pick<LocalStore, 'change' | 'getRows'> = store, send: typeof request = request) => {
    const change = from.change as typeof changeTrial;
    const tables = await change(t => {
        if (t.move?.userId !== userId) t.move = { userId, ids: {} };
        return structuredClone(t);
    });
    const post = (path: string, body: object) => send(path, { method: 'POST', body });
    const ids = tables.move!.ids;

    for (const { id, name } of tables.workspaces) await post('/workspaces', { id, name }).catch(unlessThere);
    const workspaceId = tables.workspaces[0]?.id;
    for (const { id, name, type, fields, transformations, rowCount } of tables.sources) {
        if (ids[id]) continue;
        const rows = await from.getRows(id);
        const created = await (await post('/data-sources', { workspaceId, name, type, fields })).json();
        try {
            if (rows) await send(`/data-sources/${created.id}/data?rows=${rowCount}`, { method: 'PUT', body: rows, headers: { 'Content-Type': 'application/gzip' } });
            if (transformations.length > 0) await send(`/data-sources/${created.id}`, { method: 'PATCH', body: { transformations } });
        } catch (error) {
            await send(`/data-sources/${created.id}`, { method: 'DELETE' }).catch(() => undefined);
            throw error;
        }
        ids[id] = created.id;
        await change(t => { t.move!.ids[id] = created.id; });
    }

    // The server gives sources ids of its own, and joins, pages and stories name them
    const moved: TrialTables = JSON.parse(Object.entries(ids).reduce((text, [before, after]) => text.replaceAll(before, after), JSON.stringify(tables)));
    for (const { id, settings } of moved.workspaces) await send(`/workspaces/${id}`, { method: 'PATCH', body: { settings } });
    for (const page of moved.pages) await post('/pages', page).catch(unlessThere);
    for (const widget of moved.widgets) await post('/widgets', widget).catch(unlessThere);
    for (const { id, title, description, author, pages } of moved.stories) {
        if (ids[id]) continue;
        await post(`/workspaces/${workspaceId}/stories`, { title, description, author, pages });
        ids[id] = id;
        await change(t => { t.move!.ids[id] = id; });
    }
};

/** Moves the trial into an account that was just made, or into the one where an earlier move was cut off. Two tabs take turns. */
export const finishTrial = async (userId: string, isNew: boolean) => {
    if (!await findTrial()) return;
    const move = async () => {
        const waiting = await findTrial();
        if (!waiting || (!isNew && waiting.movesTo !== userId)) return;
        await moveTrial(userId);
        await deleteTrial();
    };
    // Browsers have locks only on https and localhost
    await (navigator.locks ? navigator.locks.request('pivotal-pro-trial', move) : move());
};
