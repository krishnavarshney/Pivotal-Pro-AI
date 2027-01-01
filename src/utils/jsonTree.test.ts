import { describe, expect, it } from 'vitest';
import { listRows, openTo } from './jsonTree';

const names = (value: unknown, open: string[], pages = {}) => listRows(value, new Set(open), pages).map(row => row.hidden ?? row.name);

describe('the lines of a JSON answer', () => {
    const answer = { meta: { page: 1 }, result: { items: [{ id: 7 }, { id: 8 }] } };

    it('opens the way to the list and its first record, and nothing else', () => {
        expect(names(answer, openTo(['result', 'items']))).toEqual([null, 'meta', 'result', 'items', 0, 'id', 1]);
        expect(names([{ id: 7 }], openTo([]))).toEqual([null, 0, 'id']);
    });

    it('keeps names apart that look like a path', () => {
        const rows = listRows({ 'a.b': { c: 1 }, a: { b: { c: 2 } } }, new Set(['[]', '["a.b"]']), {});
        expect(rows.map(row => row.name)).toEqual([null, 'a.b', 'c', 'a']);
        expect(new Set(rows.map(row => row.id)).size).toBe(rows.length);
    });

    it('lists long parts 50 at a time', () => {
        const list = Array.from({ length: 120 }, (_, i) => i);
        expect(names(list, ['[]'])).toHaveLength(52);
        expect(names(list, ['[]']).at(-1)).toBe(70);
        expect(names(list, ['[]'], { '[]': 3 })).toHaveLength(121);
    });

    it('copes with plain values and empty parts', () => {
        expect(listRows(null, new Set(['[]']), {})).toMatchObject([{ count: null, isOpen: false }]);
        expect(listRows([], new Set(['[]']), {})).toMatchObject([{ count: 0, isOpen: false }]);
    });
});
