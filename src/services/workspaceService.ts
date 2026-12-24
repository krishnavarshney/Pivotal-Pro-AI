import { DashboardPage, WidgetLayout, WidgetState, Workspace } from '../utils/types';
import { api, ApiError } from './http';

const BREAKPOINTS = ['lg', 'sm', 'xs', 'xxs'];

// Rows written by early versions hold JSON as text
const parse = (value: any) => (typeof value === 'string' ? JSON.parse(value) : value);

const readWidget = (row: any): WidgetState => ({
    ...parse(row.configuration),
    id: row.id,
    pageId: row.pageId,
    title: row.title,
    configuration: {},
    layouts: parse(row.layouts) || {},
});

export const bottomOf = (layout: WidgetLayout[]): number =>
    layout.reduce((bottom, item) => Math.max(bottom, (Number.isFinite(item.y) ? item.y : 0) + item.h), 0);

/** Every widget needs a place in every breakpoint, or the grid shrinks it to one cell. */
const completeLayouts = (layouts: DashboardPage['layouts'], widgets: WidgetState[]): DashboardPage['layouts'] => {
    const complete: DashboardPage['layouts'] = {};
    for (const breakpoint of BREAKPOINTS) {
        const items = (layouts[breakpoint] || []).filter(item => widgets.some(w => w.id === item.i));
        for (const widget of widgets) {
            if (items.some(item => item.i === widget.id)) continue;
            items.push({ i: widget.id, x: 0, y: bottomOf(items), w: 12, h: 8, minW: 2, minH: 2 });
        }
        complete[breakpoint] = items;
    }
    return complete;
};

const readPage = (row: any): DashboardPage => {
    const widgets = (row.widgets || []).map(readWidget);
    const { comments, bookmarks, collapsedRows } = parse(row.configuration) || {};
    return {
        id: row.id,
        name: row.name,
        workspaceId: row.workspaceId,
        widgets,
        layouts: completeLayouts(parse(row.layouts) || {}, widgets),
        globalFilters: parse(row.globalFilters) || [],
        comments: comments || [],
        bookmarks: bookmarks || [],
        collapsedRows: collapsedRows || [],
    };
};

const pageBody = (page: DashboardPage) => ({
    name: page.name.trim() || 'Untitled page',
    layouts: page.layouts,
    globalFilters: page.globalFilters,
    configuration: { comments: page.comments, bookmarks: page.bookmarks, collapsedRows: page.collapsedRows },
});

const widgetBody = ({ id: _id, pageId: _pageId, layouts, configuration: _unused, ...settings }: WidgetState) => ({
    title: settings.title?.trim() || 'Untitled widget',
    layouts: layouts || {},
    configuration: settings,
});

export const loadWorkspaces = async (): Promise<Workspace[]> => {
    const rows = await api<any[]>('/workspaces');
    return rows.map(row => ({ id: row.id, name: row.name, settings: row.settings || {}, pages: (row.pages || []).map(readPage) }));
};

export const createWorkspace = (id: string, name: string) => api('/workspaces', { method: 'POST', body: { id, name } });

export const saveWorkspaceSettings = (id: string, settings: Record<string, unknown>) =>
    api(`/workspaces/${id}`, { method: 'PATCH', body: { settings } });

type Send = typeof api;

/**
 * Keeps the server in step with the pages and widgets in memory by sending only what changed.
 * Working from the difference means undo, bulk edits and retries need no code of their own.
 */
export class WorkspaceSync {
    private pages = new Map<string, DashboardPage>();
    private widgets = new Map<string, WidgetState>();

    constructor(private send: Send = api) {}

    /** Takes the given state as already saved. */
    reset(workspaces: Workspace[]) {
        this.pages = new Map(workspaces.flatMap(w => w.pages).map(page => [page.id, page]));
        this.widgets = new Map([...this.pages.values()].flatMap(p => p.widgets).map(widget => [widget.id, widget]));
    }

    async save(workspaces: Workspace[]): Promise<void> {
        const errors: unknown[] = [];
        const attempt = async (step: () => Promise<void>): Promise<boolean> => {
            try {
                await step();
                return true;
            } catch (error) {
                errors.push(error);
                return false;
            }
        };

        const pages = workspaces.flatMap(workspace => workspace.pages.map(page => ({ ...page, workspaceId: workspace.id })));
        const pageIds = new Set(pages.map(page => page.id));
        const widgetIds = new Set(pages.flatMap(page => page.widgets).map(widget => widget.id));

        for (const id of [...this.pages.keys()]) {
            if (pageIds.has(id)) continue;
            await attempt(async () => {
                await this.remove(`/pages/${id}`);
                this.pages.delete(id);
                // The server deletes a page together with its widgets
                for (const [widgetId, widget] of this.widgets) if (widget.pageId === id) this.widgets.delete(widgetId);
            });
        }
        for (const id of [...this.widgets.keys()]) {
            if (widgetIds.has(id)) continue;
            await attempt(async () => {
                await this.remove(`/widgets/${id}`);
                this.widgets.delete(id);
            });
        }
        for (const page of pages) {
            const saved = await attempt(() => this.put('/pages', this.pages, page, pageBody, { workspaceId: page.workspaceId }));
            if (!saved && !this.pages.has(page.id)) continue;
            for (const widget of page.widgets) {
                const current = widget.pageId === page.id ? widget : { ...widget, pageId: page.id };
                await attempt(() => this.put('/widgets', this.widgets, current, widgetBody, { pageId: page.id }));
            }
        }
        if (errors.length > 0) throw errors[0];
    }

    private async put<T extends { id: string }>(path: string, saved: Map<string, T>, item: T, toBody: (item: T) => object, parent: object) {
        const previous = saved.get(item.id);
        const body = toBody(item);
        if (previous && JSON.stringify(toBody(previous)) === JSON.stringify(body)) {
            saved.set(item.id, item);
            return;
        }
        const create = () => this.send(path, { method: 'POST', body: { id: item.id, ...parent, ...body } });
        const update = () => this.send(`${path}/${item.id}`, { method: 'PATCH', body });
        try {
            await (previous ? update() : create());
        } catch (error) {
            // Another tab got there first, or an earlier answer was lost on the way back
            if (error instanceof ApiError && !previous && error.status === 409) await update();
            else if (error instanceof ApiError && previous && error.status === 404) await create();
            else throw error;
        }
        saved.set(item.id, item);
    }

    private async remove(path: string) {
        try {
            await this.send(path, { method: 'DELETE' });
        } catch (error) {
            if (!(error instanceof ApiError && error.status === 404)) throw error;
        }
    }
}
