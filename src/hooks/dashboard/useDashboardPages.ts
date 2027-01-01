import { SetStateAction } from 'react';
import * as _ from 'lodash-es';
import { v4 as newId } from 'uuid';
import { Bookmark, Workspace, DashboardPage, WidgetLayout, WidgetState, Pill } from '../../utils/types';
import { notificationService } from '../../services/notificationService';

const freshIds = (widgets: WidgetState[] = []) => new Map(widgets.map(widget => [widget.id, newId()]));

/** Copies widgets with fresh ids and points the layouts at them. */
const copyContents = ({ widgets = [], layouts = {} }: Partial<DashboardPage>, pageId: string, ids = freshIds(widgets)): Pick<DashboardPage, 'widgets' | 'layouts'> => ({
    widgets: widgets.map(widget => ({ ..._.cloneDeep(widget), id: ids.get(widget.id)!, pageId })),
    layouts: _.mapValues(layouts, (items): WidgetLayout[] => items.filter(item => ids.has(item.i)).map(item => ({ ...item, i: ids.get(item.i)! }))),
});

/** Points the filters in a bookmark at the copied widgets. */
const copyBookmark = ({ crossFilter, controlFilters, ...bookmark }: Bookmark, ids: Map<string, string>): Bookmark => ({
    ...bookmark,
    crossFilter: crossFilter && ids.has(crossFilter.sourceWidgetId) ? { ...crossFilter, sourceWidgetId: ids.get(crossFilter.sourceWidgetId)! } : null,
    controlFilters: Object.fromEntries(Object.entries(controlFilters ?? {}).filter(([id]) => ids.has(id)).map(([id, filter]) => [ids.get(id)!, { ...filter, id: ids.get(id)! }])),
});

/** All changes here are local. The workspace autosave sends them to the server. */
export const useDashboardPages = (
    workspaces: Workspace[],
    setWorkspaces: (updater: SetStateAction<Workspace[]>) => void,
    activeWorkspaceId: string | null,
    activePageId: string | null,
    setActivePageId: (id: string | null) => void,
    setView: (view: any, options?: any) => void,
    setNewlyAddedPillId: (id: string | null) => void
) => {
    const allPages = workspaces.flatMap(ws => ws.pages);

    const updatePage = (id: string, updater: Partial<DashboardPage> | ((page: DashboardPage) => DashboardPage)) => {
        setWorkspaces(wss => wss.map(ws => ({
            ...ws,
            pages: ws.pages.map(p => (p.id !== id ? p : typeof updater === 'function' ? updater(p) : { ...p, ...updater })),
        })));
    };

    const setGlobalFilters = (updater: SetStateAction<Pill[]>) => {
        if (!activePageId) return;
        updatePage(activePageId, page => ({
            ...page,
            globalFilters: typeof updater === 'function' ? updater(page.globalFilters) : updater,
        }));
    };

    const addGlobalFilter = (pill: Omit<Pill, 'id'>) => {
        const added: Pill = { ...pill, id: newId() };
        setGlobalFilters(current => [...current, added]);
        setNewlyAddedPillId(added.id);
        setTimeout(() => setNewlyAddedPillId(null), 3000);
    };

    const setLayouts = (layouts: DashboardPage['layouts']) => {
        if (activePageId) updatePage(activePageId, { layouts });
    };

    const renamePage = (id: string, name: string) => updatePage(id, { name });

    const addNewPage = (template: Partial<DashboardPage> = {}): string | null => {
        if (!activeWorkspaceId) return null;
        const id = newId();
        const ids = freshIds(template.widgets);
        const page: DashboardPage = {
            id,
            name: template.name || `New page ${allPages.length + 1}`,
            workspaceId: activeWorkspaceId,
            globalFilters: template.globalFilters || [],
            comments: [],
            bookmarks: (template.bookmarks || []).map(view => copyBookmark(view, ids)),
            collapsedRows: [],
            ...copyContents(template, id, ids),
        };
        setWorkspaces(wss => wss.map(ws => (ws.id === activeWorkspaceId ? { ...ws, pages: [...ws.pages, page] } : ws)));
        setActivePageId(id);
        setView('dashboard');
        return id;
    };

    const fillPage = (id: string, contents: Pick<DashboardPage, 'widgets' | 'layouts'>) => {
        // Never replaces widgets that are already there
        updatePage(id, page => (page.widgets.length > 0 ? page : { ...page, ...copyContents(contents, id) }));
        setView('dashboard');
    };

    const removePage = (id: string) => {
        setWorkspaces(wss => wss.map(ws => ({ ...ws, pages: ws.pages.filter(p => p.id !== id) })));
        if (activePageId === id) {
            setActivePageId(null);
            setView('dashboard');
        }
        notificationService.success('Page deleted.');
    };

    const duplicatePage = (pageId: string) => {
        const original = allPages.find(p => p.id === pageId);
        if (!original) return;
        const id = newId();
        const ids = freshIds(original.widgets);
        const copy: DashboardPage = {
            ..._.cloneDeep(original), id, name: `${original.name} (Copy)`,
            // Comments belong to the conversation on the original
            comments: [],
            bookmarks: (original.bookmarks || []).map(bookmark => copyBookmark(bookmark, ids)),
            ...copyContents(original, id, ids),
        };
        setWorkspaces(wss => wss.map(ws => {
            const index = ws.pages.findIndex(p => p.id === pageId);
            return index < 0 ? ws : { ...ws, pages: [...ws.pages.slice(0, index + 1), copy, ...ws.pages.slice(index + 1)] };
        }));
        notificationService.success(`"${original.name}" duplicated.`);
    };

    return {
        updatePage,
        setGlobalFilters,
        addGlobalFilter,
        setLayouts,
        addNewPage,
        fillPage,
        addPage: () => setView('templates'),
        removePage,
        duplicatePage,
        renamePage,
    };
};
