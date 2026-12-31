import { describe, expect, it } from 'vitest';
import { placeOf, readNumberRange, valueAt } from './numberRange';

describe('the range of a number filter', () => {
    it('reaches both ends exactly, whatever the numbers', () => {
        for (const values of [[0.1, 0.7], [-3.337, 1204.59], [0.00012, 0.00093], [1, 5], [12, 9_876_543]]) {
            const range = readNumberRange(values)!;
            expect([valueAt(range, 0), valueAt(range, range.places)]).toEqual(values);
            expect(values.map(value => placeOf(range, value))).toEqual([0, range.places]);
        }
    });

    it('keeps every place in order and finds it again', () => {
        const range = readNumberRange([0, 0.3])!;
        const values = Array.from({ length: range.places + 1 }, (_, place) => valueAt(range, place));
        expect(values).toEqual([...values].sort((a, b) => a - b));
        expect(new Set(values).size).toBe(values.length);
        values.forEach((value, place) => expect(placeOf(range, value)).toBe(place));
    });

    it('gives a few whole numbers a bar each', () => {
        expect(readNumberRange([1, 1, 3, 5, null, 'x'])).toMatchObject({ min: 1, max: 5, bars: [2, 0, 1, 0, 1], isDiscrete: true, places: 4 });
    });

    it('counts every row once, and copes with one value or none', () => {
        expect(readNumberRange(Array.from({ length: 200_000 }, (_, i) => i / 7))!.bars.reduce((sum, bar) => sum + bar)).toBe(200_000);
        const single = readNumberRange([2.5, 2.5])!;
        expect(single).toMatchObject({ min: 2.5, max: 2.5 });
        expect(single.bars.reduce((sum, bar) => sum + bar)).toBe(2);
        expect([valueAt(single, 0), placeOf(single, 2.5)]).toEqual([2.5, 0]);
        expect(readNumberRange([null, 'n/a'])).toBeNull();
    });
});
