import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchApiRows, refreshApiRows, testApi } from './dataSourceService';

const source = { id: 's1', connectionDetails: { type: 'rest_api' as const, baseUrl: 'https://api.example.com/' } };

const answer = (body: string) => {
    const fetchMock = vi.fn().mockImplementation(async () => new Response(body));
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
};
afterEach(() => vi.unstubAllGlobals());

describe('reading a connected address', () => {
    it('refreshes by id only, because the server has the address and the key', async () => {
        const fetchMock = answer('{"data":[{"a":1}]}');
        expect(await refreshApiRows(source)).toEqual({ rows: [{ a: 1 }] });
        expect(fetchMock.mock.calls[0][0]).toBe('/api/data-sources/s1/refresh');
        expect(fetchMock.mock.calls[0][1].body).toBeUndefined();
    });

    it('finds the records wherever they are, and takes nested values apart', async () => {
        answer('{"columns":[{"name":"id"}],"result":{"items":[{"id":1,"customer":{"name":"Asha","home":{"city":"Pune"}},"tags":["a","b"]},{"id":2,"customer":null}]}}');
        expect((await refreshApiRows(source)).rows).toEqual([{ id: 1, 'customer.name': 'Asha', 'customer.home.city': 'Pune', tags: 'a, b' }, { id: 2, customer: null }]);
    });

    it('sends the next page to the server as an address, without a key', async () => {
        const fetchMock = vi.fn()
            .mockResolvedValueOnce(new Response('[{"a":1}]', { headers: { 'x-next-page': 'https://api.example.com/?page=2' } }))
            .mockResolvedValueOnce(new Response('[{"a":2}]'));
        vi.stubGlobal('fetch', fetchMock);
        expect(await refreshApiRows(source)).toEqual({ rows: [{ a: 1 }, { a: 2 }] });
        expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ page: 'https://api.example.com/?page=2' });
    });

    it('tests a new address with one request, and says when there are more pages', async () => {
        const fetchMock = answer('{"items":[{"a":1}],"next":"/?page=2"}');
        expect(await testApi(source.connectionDetails)).toMatchObject({ rows: 1, hasMore: true });
        expect(await testApi({ ...source.connectionDetails, firstPageOnly: true })).toMatchObject({ rows: 1, hasMore: false });
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('reads a new address with what was typed', async () => {
        const fetchMock = answer('[{"a":1}]');
        await fetchApiRows({ type: 'rest_api', baseUrl: 'https://api.example.com', authMethod: 'bearer', apiKey: 'k' });
        expect(fetchMock.mock.calls[0][0]).toBe('/api/proxy');
        expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ url: 'https://api.example.com', headers: { Authorization: 'Bearer k' } });
    });
});
