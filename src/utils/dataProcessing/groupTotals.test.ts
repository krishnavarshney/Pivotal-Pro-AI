import { describe, expect, it } from 'vitest';
import { evaluateFormula } from './formulaEngine';

const rows = [
    { customer: 'A', qty: 2, price: 10, date: '2024-01-05' },
    { customer: 'A', qty: 1, price: 30, date: '2025-02-01' },
    { customer: 'B', qty: 4, price: 5, date: '2024-03-01' },
    { customer: '', qty: null, price: 7, date: '2024-04-01' },
];
const out = (formula: string, data: any[] = rows, parameters: any[] = []) => evaluateFormula(formula, data, parameters);

describe('totals per group', () => {
    it('gives each row its share of the group', () => {
        expect(out('[qty] / GROUP_SUM([qty], [customer])')).toEqual([2 / 3, 1 / 3, 1, null]);
    });
    it('takes all rows without a group, and formulas as arguments', () => {
        expect(out('group_sum([qty] * [price])')).toEqual([70, 70, 70, 70]);
        expect(out('GROUP_SUM([qty], YEAR([date]))')).toEqual([6, 1, 6, 6]);
        expect(out('GROUP_SUM([qty], [customer], YEAR([date]))')).toEqual([2, 1, 4, null]);
    });
    it('works inside another group function and inside other functions', () => {
        expect(out('GROUP_MAX(GROUP_SUM([qty], [customer]))')).toEqual([4, 4, 4, 4]);
        expect(out('IF([qty] = GROUP_MAX([qty], [customer]), "most", "")').slice(0, 3)).toEqual(['most', '', 'most']);
    });
    it('leaves empty cells out of averages and counts', () => {
        const data = [{ g: 1, v: 10 }, { g: 1, v: null }, { g: 1, v: 20 }, { g: 2, v: '' }];
        expect(out('GROUP_AVERAGE([v], [g])', data)).toEqual([15, 15, 15, null]);
        expect(out('GROUP_COUNT([v], [g])', data)).toEqual([2, 2, 2, 0]);
        expect(out('GROUP_MIN([v], [g])', data)).toEqual([10, 10, 10, null]);
    });
    it('keeps 1 and "1" apart', () => {
        expect(out('GROUP_SUM([v], [g])', [{ g: 1, v: 1 }, { g: '1', v: 2 }])).toEqual([1, 2]);
    });
    it('says what is wrong', () => {
        expect(out('GROUP_SUM([qty]')[0]).toMatch(/^#ERROR: A "\)" is missing/);
        expect(out('GROUP_SUM()')[0]).toMatch(/^#ERROR/);
    });
    it('goes over half a million rows in one pass', () => {
        const many = Array.from({ length: 500_000 }, (_unused, i) => ({ g: i % 1000, v: 1 }));
        const start = performance.now();
        expect(out('GROUP_SUM([v], [g])', many)[0]).toBe(500);
        expect(performance.now() - start).toBeLessThan(4000);
    });
});

describe('formulas from someone else', () => {
    it.each([
        'fetch("https://example.com")', 'window', 'document.cookie', '(() => 1)()', '[qty].constructor', '"".constructor', 'IF.constructor("return 1")()', 'field("qty")', 'group(0)',
        'globalThis', 'new Date()', '`${1}`', '1; alert(1)', '{}', '[][0]', 'this', 'IF["constructor"]', 'return 1', '1 /* */', 'a => a', 'IF', '\\u0061lert(1)',
    ])('refuses %s', formula => {
        expect(out(formula)[0]).toMatch(/^#ERROR/);
    });
    it('keeps text as text, whatever is in it', () => {
        expect(out('"\\" & "x"')[0]).toMatch(/^#ERROR/);
        expect(out('CONCAT("\\", \'"); alert(1); ("\')')[0]).toBe('\\"); alert(1); ("');
        expect(out('[a"] + 1', [{ 'a"': 1 }])).toEqual([2]);
    });
    it('still reads what people write', () => {
        expect(out('1.5 + .5 * 2 - -1')[0]).toBe(3.5);
        expect(out('[qty] >= 2 && [price] <> 5 || false')).toEqual([true, false, false, false]);
        expect(out('[qty] > 1 ? "many" : "few"')[0]).toBe('many');
        expect(out('2 ^ 3')[0]).toBe(8);
        expect(out('MAX([qty], [price]) - MIN([qty], [price])')[0]).toBe(8);
        expect(out('IF(TRUE, 1, NULL)')[0]).toBe(1);
        expect(out('[rate] * 2', rows, [{ name: 'rate', currentValue: 3 }])[0]).toBe(6);
    });
});
