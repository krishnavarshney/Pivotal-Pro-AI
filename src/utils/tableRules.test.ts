import { expect, it } from 'vitest';
import { ColourRule, TableRow } from './types';
import { createHighlighter } from './tableRules';

const rows: TableRow[] = [...[-5, 0, 10, 20, 30, 40, 50, 60, 70, 80].map((Sales): TableRow => ({ type: 'data', values: { Sales } })), { type: 'grandtotal', values: { Sales: 355 } }];
const rule = (kind: ColourRule['kind'], value: number, tone: ColourRule['tone'] = 'red'): ColourRule => ({ id: kind, field: 'Sales', kind, value, tone });
const find = (...rules: ColourRule[]) => createHighlighter({ rows, columnOrder: ['Region', 'Sales'] }, rules);

it('marks a cell with a shape and says why', () => {
    expect(find(rule('below', 0))('Sales', -5)).toMatchObject({ tone: 'red', mark: '◆', isStrong: true, reason: 'Below 0' });
    expect(find(rule('below', 0))('Sales', 0)).toBeNull();
});
it('counts the highest 10% over the rows and not the total', () => {
    const top = find(rule('top', 10, 'green'));
    expect(top('Sales', 80)).toMatchObject({ tone: 'green' });
    expect(top('Sales', 70)).toBeNull();
    expect(find(rule('top', 1))('Sales', 80)).not.toBeNull();
});
it('takes the first rule that fits', () => {
    expect(find(rule('above', 70, 'green'), rule('above', 10, 'blue'))('Sales', 80)?.tone).toBe('green');
    expect(find(rule('above', 70, 'green'), rule('above', 10, 'blue'))('Sales', 20)?.tone).toBe('blue');
});
it('shades between the lowest and the highest', () => {
    const scale = find(rule('scale', 0));
    expect(scale('Sales', -5)).toMatchObject({ strength: 0, isStrong: true });
    expect(scale('Sales', 80)).toMatchObject({ strength: 1, reason: 'Highest' });
});
it('covers the columns of a pivot but not their total, and ignores a rule without a number', () => {
    const pivot = createHighlighter({ rows: [{ type: 'data', values: { 'Sales|A': 1, 'Sales|grand_total': 5 } }], columnOrder: ['Sales|A', 'Sales|grand_total'] }, [rule('above', 0)]);
    expect(pivot('Sales|A', 1)).not.toBeNull();
    expect(pivot('Sales|grand_total', 5)).toBeNull();
    expect(find(rule('below', NaN))('Sales', -5)).toBeNull();
});
