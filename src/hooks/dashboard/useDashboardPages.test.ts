import { expect, it, vi } from 'vitest';
import { useDashboardPages } from './useDashboardPages';

vi.mock('../../services/notificationService', () => ({ notificationService: {} }));

it('only fills a page that has no widgets', () => {
    let workspaces: any = [{ id: 'w', pages: [{ id: 'empty', widgets: [], layouts: {} }, { id: 'used', widgets: [{ id: 'old' }], layouts: {} }] }];
    const nothing = () => {};
    // It uses no React hooks, so it can be called as it is
    const { fillPage } = useDashboardPages(workspaces, update => { workspaces = (update as Function)(workspaces); }, 'w', 'empty', nothing, nothing, nothing);
    const contents = { widgets: [{ id: 'new' }] as any, layouts: {} };
    fillPage('empty', contents);
    fillPage('used', contents);
    const [empty, used] = workspaces[0].pages;
    expect(empty.widgets).toHaveLength(1);
    expect(used.widgets).toEqual([{ id: 'old' }]);
});
