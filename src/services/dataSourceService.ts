import { ConnectionDetails, DataSource, Transformation } from '../utils/types';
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

    update: (id: string, changes: { name?: string; fields?: DataSource['fields']; transformations?: Transformation[] }) =>
        api(`/data-sources/${id}`, { method: 'PATCH', body: changes }),

    remove: (id: string) => api(`/data-sources/${id}`, { method: 'DELETE' }),
};

/** Some APIs answer with the list itself, others wrap it: `{ data: [...] }`. */
const findRows = (body: any): Row[] | null => {
    const lists = [body, ...(body && typeof body === 'object' ? Object.values(body) : [])];
    return lists.find(list => Array.isArray(list) && list.length > 0 && typeof list[0] === 'object' && list[0] !== null) ?? null;
};

const readRows = async (response: Response): Promise<Row[]> => {
    let body: unknown;
    try {
        body = JSON.parse(await response.text());
    } catch {
        throw new Error('The API did not answer with JSON.');
    }
    const rows = findRows(body);
    if (!rows) throw new Error('The API answered, but there is no list of records in it.');
    return rows;
};

/** Reads a REST API through our server, because most APIs do not allow direct calls from a browser. */
export const fetchApiRows = async ({ baseUrl, authMethod, apiKey, apiHeader }: ConnectionDetails): Promise<Row[]> => {
    if (!baseUrl) throw new Error('Enter the URL of the API.');
    const headers: Record<string, string> = {};
    if (authMethod === 'api_key' && apiKey && apiHeader) headers[apiHeader] = apiKey;
    if (authMethod === 'bearer' && apiKey) headers.Authorization = `Bearer ${apiKey}`;

    return readRows(await request('/proxy', { method: 'POST', body: { url: baseUrl, headers } }));
};

/** The server knows the address and the key of a saved source. The browser only has the key masked. */
export const refreshApiRows = async (id: string): Promise<Row[]> => readRows(await request(`/data-sources/${id}/refresh`, { method: 'POST' }));
