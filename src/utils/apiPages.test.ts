import { describe, expect, it } from 'vitest';
import { ApiPage, loadPages } from './apiPages';

const ORDERS = Array.from({ length: 25 }, (_, id) => ({ id }));
const SITE = 'https://api.example.com/orders';

/** An API with 25 records. `answer` builds one answer from the address. */
const load = async (address: string, answer: (get: (name: string, otherwise: number) => number, url: URL) => unknown, headers = false) => {
    const asked: string[] = [];
    const result = await loadPages(address, async next => {
        const url = new URL(next ?? address);
        asked.push(url.href);
        const made = answer((name, otherwise) => Number(url.searchParams.get(name) ?? otherwise), url);
        return headers ? (made as ApiPage) : { body: made };
    });
    return { ...result, asked, ids: result.rows.map(row => row.id) };
};
const part = (page: number, size = 10) => ORDERS.slice((page - 1) * size, page * size);
const all = ORDERS.map(order => order.id);

describe('loading every page of an API', () => {
    const styles: [string, string, (get: (name: string, otherwise: number) => number, url: URL) => unknown, boolean?][] = [
        ['a link in the header', SITE, get => ({ body: part(get('page', 1)), link: get('page', 1) < 3 ? `${SITE}?page=${get('page', 1) + 1}` : null }), true],
        ['an address in the answer', SITE, get => ({ results: part(get('page', 1)), count: 25, next: get('page', 1) < 3 ? `${SITE}?page=${get('page', 1) + 1}` : null })],
        ['a relative address', SITE, get => ({ items: part(get('page', 1)), _links: get('page', 1) < 3 ? { next: { href: `?page=${get('page', 1) + 1}` } } : {} })],
        ['a cursor', SITE, get => ({ data: part(get('cursor', 1)), response_metadata: { next_cursor: get('cursor', 1) < 3 ? String(get('cursor', 1) + 1) : '' } })],
        ['the last id', SITE, get => ({ object: 'list', data: ORDERS.slice(get('starting_after', -1) + 1).slice(0, 10), has_more: get('starting_after', -1) < 14 })],
        ['the number of the next page', SITE, get => ({ data: part(get('page', 1)), meta: { next_page: get('page', 1) < 3 ? get('page', 1) + 1 : null } })],
        ['an address called next_page, as crates.io has it', SITE, get => ({ crates: part(get('page', 1)), meta: { total: 25, next_page: get('page', 1) < 3 ? `?page=${get('page', 1) + 1}` : null } })],
        ['page and total_pages', SITE, get => ({ page: get('page', 1), total_pages: 3, data: part(get('page', 1)) })],
        ['pages that start at zero', SITE, get => ({ content: part(get('page', 0) + 1), number: get('page', 0), totalPages: 3 })],
        ['skip and total', SITE, get => ({ orders: ORDERS.slice(get('skip', 0), get('skip', 0) + 10), skip: get('skip', 0), limit: 10, total: 25 })],
        ['only an offset in the address', `${SITE}?offset=0`, get => ({ total: 25, rows: ORDERS.slice(get('offset', 0), get('offset', 0) + 10) })],
        ['a bare list with the page in the address', `${SITE}?page=1`, get => part(get('page', 1))],
    ];
    it.each(styles)('follows %s', async (_, address, answer, headers) => {
        const { ids, warning } = await load(address, answer, headers);
        expect(ids).toEqual(all);
        expect(warning).toBeUndefined();
    });

    it('asks once when there is only one page', async () => {
        for (const body of [ORDERS, { total: 25, items: ORDERS }, { items: ORDERS, next: null }, { items: ORDERS, page: 1, pages: 1 }]) {
            expect((await load(SITE, () => body)).asked).toHaveLength(1);
        }
        expect((await load(`${SITE}?limit=30`, () => ORDERS)).asked).toHaveLength(1);
    });

    it('keeps the rest of the address', async () => {
        const { asked } = await load(`${SITE}?status=open&page=2&per_page=10`, get => part(get('page', 1)));
        expect(asked).toEqual([`${SITE}?status=open&page=2&per_page=10`, `${SITE}?status=open&page=3&per_page=10`]);
    });

    it('says so when it cannot get the rest', async () => {
        const warning = async (...args: Parameters<typeof load>) => (await load(...args)).warning;
        expect(await warning(SITE, () => ({ items: part(1), total: 25 }))).toContain('Only the first 10 rows');
        expect(await warning(`${SITE}?limit=10`, () => part(1))).toContain('may have more');
        expect(await warning(SITE, () => ({ items: part(1), page: 1, total: 25 }))).toContain('same page again');
        expect(await warning(SITE, () => ({ items: part(1), next: SITE }))).toContain('same page as the next');
        expect(await warning(SITE, get => ({ items: [{ id: get('page', 1) }], next: `?page=${get('page', 1) + 1}` }))).toContain('100 pages');
        // crates.io counts 1,361 and gives an empty page after 1,000
        const capped = (get: (name: string, otherwise: number) => number) => ({ items: get('page', 1) < 3 ? part(get('page', 1)) : [], meta: { total: 25, next_page: get('page', 1) < 3 ? `?page=${get('page', 1) + 1}` : null } });
        expect(await warning(SITE, capped)).toContain('The API counts 25 and stops here.');
        expect(await warning(`${SITE}?page=2`, capped)).toBeUndefined();
        // An API that stops early and counts more
        expect(await warning(SITE, get => ({ body: { total_count: 25, items: part(get('page', 1)) }, link: get('page', 1) === 1 ? `${SITE}?page=2` : null }), true)).toContain('Only the first 20 rows');
    });

    it('never sends the key to another site, and keeps https', async () => {
        const other = await load(SITE, () => ({ items: part(1), next: 'https://evil.example/?page=2' }));
        expect(other.asked).toHaveLength(1);
        expect(other.warning).toContain('another site');
        const { asked } = await load(SITE, get => ({ items: part(get('page', 1)), next: get('page', 1) < 3 ? `http://api.example.com/orders?page=${get('page', 1) + 1}` : null }));
        expect(asked.every(address => address.startsWith('https://api.example.com/'))).toBe(true);
    });

    it('gives nothing when a page fails, unless the page was only a guess', async () => {
        const failing = (address: string, next: string | null, message: string) => loadPages(address, async page => {
            if (page) throw new Error(message);
            return { body: next ? { items: part(1), next } : part(1) };
        });
        await expect(failing(SITE, '?page=2', 'The API responded with status 404.')).rejects.toThrow('Page 2: The API responded with status 404.');
        await expect(failing(`${SITE}?page=1`, null, 'The API responded with status 500.')).rejects.toThrow('Page 2');
        expect((await failing(`${SITE}?page=1`, null, 'The API responded with status 404.')).rows).toHaveLength(10);
    });

    it('stops after the first page when asked to', async () => {
        const answer = await loadPages(SITE, async () => ({ body: { items: part(1), next: '?page=2' } }), { isFirstOnly: true });
        expect(answer).toEqual({ rows: part(1) });
    });
});
