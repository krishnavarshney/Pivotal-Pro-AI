import { expect, it } from 'vitest';
import { dropOrphanedFilters } from './controlFilters';
import { ControlFilterState, Workspace } from './types';

const workspaces = [{ id: 'w', pages: [{ id: 'p1', widgets: [{ id: 'region' }] }, { id: 'p2', widgets: [{ id: 'chart' }] }] }, { id: 'new' }] as unknown as Workspace[];
const filters = (...ids: string[]) => Object.fromEntries(ids.map(id => [id, { id }])) as unknown as ControlFilterState;

it('drops the filter of a deleted control and keeps the others', () => {
    expect(dropOrphanedFilters(filters('region', 'deleted'), workspaces)).toEqual(filters('region'));
    expect(dropOrphanedFilters(filters('deleted'), [])).toEqual({});
});

it('returns the same object when nothing is gone, so nothing is calculated again', () => {
    const current = filters('region');
    expect(dropOrphanedFilters(current, workspaces)).toBe(current);
});
