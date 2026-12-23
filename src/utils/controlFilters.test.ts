import { expect, it } from 'vitest';
import { dropOrphanedFilters } from './controlFilters';
import { ControlFilterState, WidgetState } from './types';

const widgets = [{ id: 'region' }, { id: 'chart' }] as WidgetState[];
const filters = (...ids: string[]) => Object.fromEntries(ids.map(id => [id, { id }])) as unknown as ControlFilterState;

it('drops the filter of a control that is not on the page and keeps the others', () => {
    expect(dropOrphanedFilters(filters('region', 'on another page'), widgets)).toEqual(filters('region'));
    expect(dropOrphanedFilters(filters('deleted'), [])).toEqual({});
});

it('returns the same object when nothing is gone, so nothing is calculated again', () => {
    const current = filters('region');
    expect(dropOrphanedFilters(current, widgets)).toBe(current);
});
