import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchApiRows, refreshApiRows } from './dataSourceService';

const answer = (body: string) => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(body));
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
};
afterEach(() => vi.unstubAllGlobals());

describe('reading a connected address', () => {
    it('refreshes by id only, because the server has the address and the key', async () => {
        const fetchMock = answer('{"data":[{"a":1}]}');
        expect(await refreshApiRows('s1')).toEqual({ rows: [{ a: 1 }], warning: undefined });
        expect(fetchMock.mock.calls[0][0]).toBe('/api/data-sources/s1/refresh');
        expect(fetchMock.mock.calls[0][1].body).toBeUndefined();
    });

    it('finds the records wherever they are, and takes nested values apart', async () => {
        answer('{"columns":[{"name":"id"}],"result":{"items":[{"id":1,"customer":{"name":"Asha","home":{"city":"Pune"}},"tags":["a","b"]},{"id":2,"customer":null}]}}');
        expect((await refreshApiRows('s1')).rows).toEqual([{ id: 1, 'customer.name': 'Asha', 'customer.home.city': 'Pune', tags: 'a, b' }, { id: 2, customer: null }]);
    });

    it('says when an answer is only one page', async () => {
        for (const extra of ['"next":"https://api.example.com/?page=2"', '"meta":{"total":50}', '"has_more":true']) {
            answer(`{"items":[{"a":1}],${extra}}`);
            expect((await refreshApiRows('s1')).warning).toContain('Only the first page is loaded');
        }
        answer('{"items":[{"a":1}],"next":null,"total":1}');
        expect((await refreshApiRows('s1')).warning).toBeUndefined();
        answer('[]');
        await expect(refreshApiRows('s1')).rejects.toThrow('empty list');
    });

    it('tests a new address with what was typed', async () => {
        const fetchMock = answer('[{"a":1}]');
        await fetchApiRows({ type: 'rest_api', baseUrl: 'https://api.example.com', authMethod: 'bearer', apiKey: 'k' });
        expect(fetchMock.mock.calls[0][0]).toBe('/api/proxy');
        expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ url: 'https://api.example.com', headers: { Authorization: 'Bearer k' } });
    });
});
