import { expect, it } from 'vitest';
import { createLocalServer, emptyTables, memoryStore } from './localServer';
import { ApiError, RequestOptions } from './http';
import { moveTrial } from './trial';

const filled = async () => {
    const store = memoryStore();
    const server = createLocalServer(store);
    const post = async (path: string, body: object) => (await server(path, { method: 'POST', body })).json();
    await post('/workspaces', { id: 'ws', name: 'W' });
    const a = await post('/data-sources', { workspaceId: 'ws', name: 'a.csv', type: 'file', fields: {} });
    const b = await post('/data-sources', { workspaceId: 'ws', name: 'b.csv', type: 'file', fields: {} });
    for (const { id } of [a, b]) await server(`/data-sources/${id}/data?rows=2`, { method: 'PUT', body: new Blob(['rows']) });
    await server('/workspaces/ws', { method: 'PATCH', body: { settings: { relationships: [{ sourceAId: a.id, sourceBId: b.id }] } } });
    await post('/pages', { id: 'p', workspaceId: 'ws', name: 'P' });
    await post('/widgets', { id: 'w', pageId: 'p', title: 'T' });
    await post('/workspaces/ws/stories', { title: 'S', pages: [{ source: b.id }] });
    return { store, a, b };
};

/** An account that gives its own ids, and breaks once at the given call. */
const account = (breaksAt?: string) => {
    const calls: { call: string; body: any }[] = [];
    const made = new Set<string>();
    let count = 0;
    const send = async (path: string, { method, body }: RequestOptions = {}) => {
        const call = `${method} ${path}`;
        if (call === breaksAt) { breaksAt = undefined; throw new ApiError('broken', 500); }
        const id = (body as any)?.id;
        if (method === 'POST' && id && made.has(id)) throw new ApiError('there', 409);
        if (id) made.add(id);
        calls.push({ call, body });
        return new Response(JSON.stringify({ id: `new-${++count}` }));
    };
    return { calls, send };
};

it.each([undefined, 'PUT /data-sources/new-4/data?rows=2', 'POST /widgets', 'POST /workspaces/ws/stories'])('moves everything once, also when it breaks at %s', async breaksAt => {
    const { store, a, b } = await filled();
    const { calls, send } = account(breaksAt);
    if (breaksAt) await expect(moveTrial('me', store, send)).rejects.toThrow('broken');
    await moveTrial('me', store, send);

    const named = (name: string) => calls.filter(({ call, body }) => call === 'POST /data-sources' && body.name === name);
    // A source whose rows did not arrive is taken back, and then sent again
    expect(named('a.csv')).toHaveLength(1);
    expect(named('b.csv').length - calls.filter(({ call }) => call.startsWith('DELETE')).length).toBe(1);
    for (const call of ['POST /workspaces', 'POST /pages', 'POST /widgets', 'POST /workspaces/ws/stories']) expect(calls.filter(c => c.call === call)).toHaveLength(1);
    const sent = JSON.stringify(calls.map(c => c.body));
    expect(sent).not.toContain(a.id);
    expect(sent).not.toContain(b.id);
    const ids = calls.filter(({ call }) => call.startsWith('PUT')).map(({ call }) => call.split('/')[2]);
    const [join] = calls.filter(({ call }) => call === 'PATCH /workspaces/ws').at(-1)!.body.settings.relationships;
    expect(ids).toEqual(expect.arrayContaining([join.sourceAId, join.sourceBId]));
});

it('keeps the same limits as an account, and keeps nothing of a refused request', async () => {
    const store = memoryStore(emptyTables());
    const server = createLocalServer(store, { dataset: 100, user: 1000 });
    const { id } = await (await server('/data-sources', { method: 'POST', body: { name: 'a' } })).json();
    await expect(server(`/data-sources/${id}/data?rows=1`, { method: 'PUT', body: new Blob(['x'.repeat(101)]) })).rejects.toMatchObject({ status: 413 });
    await expect(server('/pages/none', { method: 'PATCH', body: {} })).rejects.toMatchObject({ status: 404 });
    await expect(server('/proxy', { method: 'POST', body: {} })).rejects.toThrow('needs an account');
    expect(await (await server('/data-sources', { method: 'GET' })).json()).toMatchObject([{ id, rowCount: 0 }]);
});
