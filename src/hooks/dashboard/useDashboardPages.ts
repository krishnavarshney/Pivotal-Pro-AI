import { SetStateAction } from 'react';
import _ from 'lodash';
import { v4 as newId } from 'uuid';
import { Workspace, DashboardPage, WidgetLayout, Pill } from '../../utils/types';
import { notificationService } from '../../services/notificationService';

/** Copies widgets with fresh ids and points the layouts at them. */
const copyContents = ({ widgets = [], layouts = {} }: Partial<DashboardPage>, pageId: string): Pick<DashboardPage, 'widgets' | 'layouts'> => {
    const ids = new Map(widgets.map(widget => [widget.id, newId()]));
    return {
        widgets: widgets.map(widget => ({ ..._.cloneDeep(widget), id: ids.get(widget.id)!, pageId })),
        layouts: _.mapValues(layouts, (items): WidgetLayout[] => items.filter(item => ids.has(item.i)).map(item => ({ ...item, i: ids.get(item.i)! }))),
    };
};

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
        const page: DashboardPage = {
            id,
            name: template.name || `New page ${allPages.length + 1}`,
            workspaceId: activeWorkspaceId,
            globalFilters: template.globalFilters || [],
            comments: [],
            bookmarks: [],
            collapsedRows: [],
            ...copyContents(template, id),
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
        // Comments belong to the conversation on the original
        const copy: DashboardPage = { ..._.cloneDeep(original), id, name: `${original.name} (Copy)`, comments: [], ...copyContents(original, id) };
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
