import { expect, it, vi } from 'vitest';
import { useDashboardPages } from './useDashboardPages';

vi.mock('../../services/notificationService', () => ({ notificationService: { success: () => {} } }));

it('points the bookmarks of a duplicated page at the widgets of the copy', () => {
    const page = {
        id: 'p', name: 'Page', widgets: [{ id: 'control' }, { id: 'chart' }], layouts: {},
        bookmarks: [{ id: 'b', name: 'East', globalFilters: [], crossFilter: { sourceWidgetId: 'chart', filter: { name: 'x' } }, controlFilters: { control: { id: 'control', name: 'region' }, deleted: { id: 'deleted' } } }],
    };
    let workspaces: any = [{ id: 'w', pages: [page] }];
    const nothing = () => {};
    useDashboardPages(workspaces, update => { workspaces = (update as Function)(workspaces); }, 'w', 'p', nothing, nothing, nothing).duplicatePage('p');
    const [original, copy] = workspaces[0].pages;
    expect(original).toEqual(page);
    const [control, chart] = copy.widgets.map((widget: any) => widget.id);
    expect(copy.bookmarks[0].crossFilter.sourceWidgetId).toBe(chart);
    expect(copy.bookmarks[0].controlFilters).toEqual({ [control]: { id: control, name: 'region' } });
});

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
