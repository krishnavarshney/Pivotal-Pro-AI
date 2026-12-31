import { ConnectionDetails, DataSource, Transformation } from '../utils/types';
import { ApiAnswer, ApiPage, loadPages } from '../utils/apiPages';
import { findList } from '../utils/importData';
import { api, ApiError, request } from './http';

type Row = Record<string, any>;
type NewSource = Pick<DataSource, 'name' | 'type' | 'fields' | 'connectionDetails'>;

/** Rows travel and are stored gzipped, which is 5 to 10 times smaller for typical tables. */
const compress = (rows: Row[]): Promise<Blob> =>
    new Response(new Blob([JSON.stringify(rows)]).stream().pipeThrough(new CompressionStream('gzip'))).blob();

const saveRows = async (id: string, rows: Row[]): Promise<DataSource> => {
    const body = await compress(rows);
    const response = await request(`/data-sources/${id}/data?rows=${rows.length}`, {
        method: 'PUT', body, headers: { 'Content-Type': 'application/gzip' },
    }).catch(error => {
        if (!(error instanceof ApiError) || error.status !== 413) throw error;
        throw new ApiError(`These ${rows.length.toLocaleString()} rows are too much to save, ${(body.size / 1024 ** 2).toFixed(1)} MB after compression. Remove columns you do not need, such as order numbers, or split the file.`, 413);
    });
    return { ...(await response.json()), data: rows };
};

export const dataSourceService = {
    /** Loads every source of a workspace with its rows. One broken source does not hide the others. */
    loadAll: async (workspaceId: string): Promise<DataSource[]> => {
        const sources = await api<DataSource[]>(`/data-sources?workspaceId=${workspaceId}`);
        return Promise.all(sources.map(async source => {
            const complete = { ...source, fields: source.fields || { dimensions: [], measures: [] } };
            try {
                return { ...complete, data: await api<Row[]>(`/data-sources/${source.id}/data`) };
            } catch (error) {
                console.error(`Could not load rows of "${source.name}":`, error);
                return { ...complete, data: [], status: 'error' as const };
            }
        }));
    },

    create: async (workspaceId: string, source: NewSource, rows: Row[]): Promise<DataSource> => {
        const created = await api<DataSource>('/data-sources', { method: 'POST', body: { workspaceId, ...source } });
        try {
            return await saveRows(created.id, rows);
        } catch (error) {
            // Too big, for example. An entry without rows would only confuse.
            await api(`/data-sources/${created.id}`, { method: 'DELETE' }).catch(() => undefined);
            throw error;
        }
    },

    saveRows,

    update: (id: string, changes: { name?: string; refreshMinutes?: number; fields?: DataSource['fields']; transformations?: Transformation[] }) =>
        api(`/data-sources/${id}`, { method: 'PATCH', body: changes }),

    remove: (id: string) => api(`/data-sources/${id}`, { method: 'DELETE' }),
};

const readPage = async (response: Response): Promise<ApiPage> => {
    try {
        return { body: JSON.parse(await response.text()), link: response.headers.get('x-next-page') };
    } catch {
        throw new Error('The API did not answer with JSON.');
    }
};

/** Reads a REST API through our server, because most APIs do not allow direct calls from a browser. */
const connectionPage = ({ baseUrl, authMethod, apiKey, apiHeader }: ConnectionDetails) => {
    if (!baseUrl) throw new Error('Enter the URL of the API.');
    const headers: Record<string, string> = {};
    if (authMethod === 'api_key' && apiKey && apiHeader) headers[apiHeader] = apiKey;
    if (authMethod === 'bearer' && apiKey) headers.Authorization = `Bearer ${apiKey}`;
    return async (next?: string) => readPage(await request('/proxy', { method: 'POST', body: { url: next ?? baseUrl, headers } }));
};

export const fetchApiRows = async (details: ConnectionDetails, onProgress?: (rows: number) => void): Promise<ApiAnswer> => {
    const fetchPage = connectionPage(details);
    return loadPages(details.baseUrl!, fetchPage, { isFirstOnly: details.firstPageOnly, onProgress });
};

/** The answer itself and what the app makes of it. `path` is where its rows are, null when it has none. */
export interface ApiTest { body: unknown; path: string[] | null; rows: number; hasMore: boolean; warning?: string }

/** Asks for the first page only, to see that it works. */
export const testApi = async (details: ConnectionDetails): Promise<ApiTest> => {
    const page = await connectionPage(details)();
    const list = findList(page.body);
    if (!list) return { body: page.body, path: null, rows: 0, hasMore: false };
    // The second request is answered here with an empty page, so nothing more is fetched
    let hasMore = false;
    const { rows, warning } = await loadPages(details.baseUrl!, async next => {
        if (!next) return page;
        hasMore = true;
        return { body: list.path.reduceRight<any>((inner, key) => ({ [key]: inner }), []) };
    }, { isFirstOnly: details.firstPageOnly });
    return { body: page.body, path: list.path, rows: rows.length, hasMore, warning };
};

/** The server knows the address and the key of a saved source. The browser only has the key masked, and names the next page. */
export const refreshApiRows = async ({ id, connectionDetails }: Pick<DataSource, 'id' | 'connectionDetails'>, onProgress?: (rows: number) => void): Promise<ApiAnswer> =>
    loadPages(connectionDetails!.baseUrl!, async next => readPage(await request(`/data-sources/${id}/refresh`, { method: 'POST', ...(next && { body: { page: next } }) })), { isFirstOnly: connectionDetails!.firstPageOnly, onProgress });
