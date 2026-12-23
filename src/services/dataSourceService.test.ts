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
        expect(await refreshApiRows('s1')).toEqual([{ a: 1 }]);
        expect(fetchMock.mock.calls[0][0]).toBe('/api/data-sources/s1/refresh');
        expect(fetchMock.mock.calls[0][1].body).toBeUndefined();
    });

    it('tests a new address with what was typed', async () => {
        const fetchMock = answer('[{"a":1}]');
        await fetchApiRows({ type: 'rest_api', baseUrl: 'https://api.example.com', authMethod: 'bearer', apiKey: 'k' });
        expect(fetchMock.mock.calls[0][0]).toBe('/api/proxy');
        expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ url: 'https://api.example.com', headers: { Authorization: 'Bearer k' } });
    });
});
